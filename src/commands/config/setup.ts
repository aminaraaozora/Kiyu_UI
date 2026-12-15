import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getConfig, updateConfig } from '../../db/repositories/guildConfigRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Quick server setup')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) =>
      s
        .setName('ai-channel')
        .setDescription('Set the AI auto-reply channel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Channel')
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('modlog')
        .setDescription('Set the moderation log channel')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Channel')
            .setRequired(true)
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        ),
    )
    .addSubcommand((s) =>
      s
        .setName('level-announce')
        .setDescription('Where level-up messages go')
        .addStringOption((o) =>
          o
            .setName('mode')
            .setDescription('current, channel, or off')
            .setRequired(true)
            .addChoices(
              { name: 'current', value: 'current' },
              { name: 'channel', value: 'channel' },
              { name: 'off', value: 'off' },
            ),
        )
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Target channel (required for "channel")')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
        ),
    ),
  aliases: ['su', 'stp'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ManageGuild))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const sub = interaction.options.getSubcommand();

    if (sub === 'ai-channel') {
      const channel = interaction.options.getChannel('channel', true);
      await updateConfig(guildId, { 'ai.channelId': channel.id });
    } else if (sub === 'modlog') {
      const channel = interaction.options.getChannel('channel', true);
      await updateConfig(guildId, { 'logs.modlogChannelId': channel.id });
    } else {
      const mode = interaction.options.getString('mode', true);
      const channel = interaction.options.getChannel('channel');
      await updateConfig(guildId, {
        'leveling.announce': mode,
        'leveling.announceChannelId': channel?.id ?? null,
      });
    }

    const config = await getConfig(guildId);
    await interaction.editReply(
      card({
        title: `${emo('wrench')} ${t(locale, 'setup.title')}`,
        color: Colors.win,
        lines: [
          kv(t(locale, 'setup.aiChannel'), config.ai.channelId ? `<#${config.ai.channelId}>` : t(locale, 'common.none')),
          kv(t(locale, 'setup.modlog'), config.logs.modlogChannelId ? `<#${config.logs.modlogChannelId}>` : t(locale, 'common.none')),
          kv(t(locale, 'setup.announce'), config.leveling.announce),
        ],
      }),
    );
  },
} satisfies Command;
