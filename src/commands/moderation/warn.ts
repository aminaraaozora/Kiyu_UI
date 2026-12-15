import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { moderateMember } from '../../services/moderation/moderate.js';
import { caseCard } from '../../services/moderation/moderationService.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setDescription('Warn a member')
    .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  cooldownSeconds: 3,
  aliases: ['w', 'wr'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ModerateMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const reason = interaction.options.getString('reason') ?? '';
    const { modCase, locale } = await moderateMember(interaction, {
      type: 'warn',
      permission: PermissionFlagsBits.ModerateMembers,
      reason,
      action: async () => undefined,
    });
    await interaction.editReply(caseCard(modCase, locale));
  },
} satisfies Command;
