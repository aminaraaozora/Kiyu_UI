import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { moderateMember } from '../../services/moderation/moderate.js';
import { caseCard } from '../../services/moderation/moderationService.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setDescription('Ban a member')
    .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason'))
    .addIntegerOption((o) =>
      o
        .setName('delete_days')
        .setDescription('Delete message history (days, 0-7)')
        .setMinValue(0)
        .setMaxValue(7),
    ),
  cooldownSeconds: 3,
  aliases: ['bn', 'bam'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.BanMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const reason = interaction.options.getString('reason') ?? '';
    const deleteDays = interaction.options.getInteger('delete_days') ?? 0;
    const { modCase, locale } = await moderateMember(interaction, {
      type: 'ban',
      permission: PermissionFlagsBits.BanMembers,
      reason,
      action: async (target) => {
        await interaction.guild?.members.ban(target.id, {
          reason: `${interaction.user.username}: ${reason || 'no reason'}`,
          deleteMessageSeconds: deleteDays * 86_400,
        });
      },
    });
    await interaction.editReply(caseCard(modCase, locale));
  },
} satisfies Command;
