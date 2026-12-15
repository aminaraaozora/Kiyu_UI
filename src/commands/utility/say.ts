import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder, type Channel } from 'discord.js';
import { can } from '../../core/permissions.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { t } from '../../core/i18n.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

interface SendableChannel {
  id: string;
  send(payload: { content: string; allowedMentions: { parse: [] } }): Promise<unknown>;
}

function asSendable(channel: Channel | null | undefined): SendableChannel | null {
  if (!channel || !('isSendable' in channel)) return null;
  const candidate = channel as unknown as SendableChannel & { isSendable(): boolean };
  return candidate.isSendable() ? candidate : null;
}

export default {
  data: new SlashCommandBuilder()
    .setName('say')
    .setDescription('Bot gửi tin nhắn thay bạn')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o.setName('text').setDescription('Nội dung tin nhắn').setRequired(true).setMaxLength(2000),
    )
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Kênh đích (mặc định kênh hiện tại)').setRequired(false),
    ),
  aliases: ['sy', 'echo'],
  async execute(interaction) {
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const locale = await localeOf(interaction);
    if (!(await can(interaction, PermissionFlagsBits.ManageGuild))) {
      throw new UserError('common.error.permission');
    }

    const content = interaction.options.getString('text', true);
    const target = asSendable(
      (interaction.options.getChannel('channel') ?? interaction.channel) as Channel | null,
    );
    if (!target) throw new UserError('say.error.channel');

    await target.send({ content, allowedMentions: { parse: [] } });

    await interaction.editReply(
      card({
        title: `${emo('sparkles')} ${t(locale, 'say.title')}`,
        color: Colors.win,
        lines: [
          kv(t(locale, 'say.channel'), `<#${target.id}>`),
          kv(t(locale, 'say.length'), `${content.length}`),
        ],
      }),
    );
  },
} satisfies Command;
