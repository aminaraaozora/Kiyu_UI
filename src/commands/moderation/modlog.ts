import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { updateConfig } from '../../db/repositories/guildConfigRepo.js';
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
    .setName('modlog')
    .setDescription('Set the moderation log channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Channel for case cards')
        .setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    ),
  aliases: ['ml', 'log'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ManageGuild))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const channel = interaction.options.getChannel('channel', true);

    await updateConfig(guildId, { 'logs.modlogChannelId': channel.id });
    await interaction.editReply(
      card({
        title: `${emo('hammer')} ${t(locale, 'mod.modlog.title')}`,
        color: Colors.mod,
        lines: [kv(t(locale, 'mod.modlog.channel'), `<#${channel.id}>`)],
      }),
    );
  },
} satisfies Command;
