import {
  ChannelType,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
  type GuildTextBasedChannel,
} from 'discord.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { parseDuration } from '../../services/moderation/duration.js';
import {
  GIVEAWAY_MAX_MS,
  attachGiveawayMessage,
  createGiveaway,
  endGiveaway,
  findGiveawayByRef,
  isValidGiveawayDuration,
  listActiveGiveaways,
  rerollGiveaway,
} from '../../services/giveaway/giveawayService.js';
import { giveawayCard } from '../../ui/cards.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { sanitizeUserText, truncate } from '../../ui/sanitize.js';
import { Colors } from '../../ui/theme.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Create and run giveaways')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('Start a giveaway')
        .addStringOption((o) =>
          o.setName('prize').setDescription('What is being given away').setRequired(true).setMaxLength(200),
        )
        .addStringOption((o) =>
          o.setName('duration').setDescription('e.g. 30m, 2h, 1d').setRequired(true),
        )
        .addIntegerOption((o) =>
          o.setName('winners').setDescription('How many winners (default 1)').setMinValue(1).setMaxValue(20),
        )
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Channel to post in (default: here)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('end')
        .setDescription('End a giveaway now')
        .addStringOption((o) =>
          o.setName('id').setDescription('Giveaway message id or link id').setRequired(true),
        ),
    )
    .addSubcommand((sub) =>
      sub
        .setName('reroll')
        .setDescription('Draw new winners for an ended giveaway')
        .addStringOption((o) =>
          o.setName('id').setDescription('Giveaway message id or link id').setRequired(true),
        ),
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List running giveaways')),
  cooldownSeconds: 5,
  aliases: ['gw', 'gv'],
  async execute(interaction) {
    const locale = await localeOf(interaction);
    const guildId = gid(interaction);
    const sub = interaction.options.getSubcommand();

    if (sub !== 'list' && !(await can(interaction, PermissionFlagsBits.ManageGuild))) {
      throw new UserError('common.error.permission');
    }

    if (sub === 'create') {
      const prize = sanitizeUserText(interaction.options.getString('prize', true).trim(), 200);
      const durationMs = parseDuration(interaction.options.getString('duration', true));
      if (!isValidGiveawayDuration(durationMs)) throw new UserError('giveaway.error.duration');

      const winners = interaction.options.getInteger('winners') ?? 1;
      const target = interaction.options.getChannel('channel') ?? interaction.channel;
      if (!target || (target.type !== ChannelType.GuildText && target.type !== ChannelType.GuildAnnouncement)) {
        throw new UserError('giveaway.error.channel');
      }
      const channel = target as GuildTextBasedChannel;
      const me = interaction.guild?.members.me;
      if (me && !channel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) {
        throw new UserError('giveaway.error.botPermission');
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const giveaway = await createGiveaway({
        guildId,
        channelId: channel.id,
        hostId: interaction.user.id,
        prize,
        winnerCount: winners,
        durationMs,
      });

      const message = await channel.send(
        giveawayCard({
          locale,
          giveawayId: giveaway.giveawayId,
          prize,
          hostId: interaction.user.id,
          winnerCount: winners,
          endsAt: giveaway.endsAt.getTime(),
          entries: 0,
        }),
      );
      await attachGiveawayMessage(giveaway.giveawayId, message.id);

      await interaction.editReply(
        card({
          title: `${emo('gift')} ${t(locale, 'giveaway.create.title')}`,
          color: Colors.win,
          lines: [
            t(locale, 'giveaway.create.body', {
              prize,
              time: `<t:${Math.floor(giveaway.endsAt.getTime() / 1000)}:R>`,
              url: message.url,
            }),
          ],
        }),
      );
      return;
    }

    if (sub === 'end') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const giveaway = await findGiveawayByRef(guildId, interaction.options.getString('id', true).trim());
      if (!giveaway) throw new UserError('giveaway.error.missing');
      if (giveaway.status === 'ended') throw new UserError('giveaway.error.alreadyEnded');

      const ended = await endGiveaway(giveaway.giveawayId, 'manual');
      if (!ended) throw new UserError('giveaway.error.missing');

      await interaction.editReply(
        card({
          title: `${emo('party_face')} ${t(locale, 'giveaway.end.title')}`,
          color: Colors.win,
          lines: [
            t(locale, 'giveaway.end.body', {
              prize: truncate(ended.prize, 100),
              winners:
                ended.winnerIds.length > 0
                  ? ended.winnerIds.map((id) => `<@${id}>`).join(', ')
                  : t(locale, 'giveaway.card.noEntries'),
            }),
          ],
        }),
      );
      return;
    }

    if (sub === 'reroll') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const giveaway = await findGiveawayByRef(guildId, interaction.options.getString('id', true).trim());
      if (!giveaway) throw new UserError('giveaway.error.missing');

      const outcome = await rerollGiveaway(giveaway.giveawayId);
      if (!outcome.ok) {
        throw new UserError(
          outcome.reason === 'active'
            ? 'giveaway.error.stillRunning'
            : outcome.reason === 'empty'
              ? 'giveaway.error.empty'
              : 'giveaway.error.missing',
        );
      }

      await interaction.editReply(
        card({
          title: `${emo('sparkles')} ${t(locale, 'giveaway.reroll.title')}`,
          color: Colors.economy,
          lines: [
            t(locale, 'giveaway.reroll.body', {
              prize: truncate(outcome.prize, 100),
              winners: outcome.winnerIds.map((id) => `<@${id}>`).join(', '),
            }),
          ],
        }),
      );
      return;
    }

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const active = await listActiveGiveaways(guildId);
    const lines =
      active.length === 0
        ? [t(locale, 'giveaway.list.empty')]
        : active.map((giveaway) =>
            t(locale, 'giveaway.list.line', {
              prize: truncate(giveaway.prize, 80),
              entries: giveaway.entries.length,
              time: `<t:${Math.floor(giveaway.endsAt.getTime() / 1000)}:R>`,
              url: giveaway.messageId
                ? `https://discord.com/channels/${guildId}/${giveaway.channelId}/${giveaway.messageId}`
                : `https://discord.com/channels/${guildId}/${giveaway.channelId}`,
            }),
          );

    await interaction.editReply(
      card({
        title: `${emo('ticket')} ${t(locale, 'giveaway.list.title')}`,
        color: Colors.economy,
        lines,
        footer: t(locale, 'giveaway.list.footer', { max: Math.round(GIVEAWAY_MAX_MS / 86_400_000) }),
      }),
    );
  },
} satisfies Command;
