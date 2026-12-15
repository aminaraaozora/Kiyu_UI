import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { moderateMember } from '../../services/moderation/moderate.js';
import { caseCard } from '../../services/moderation/moderationService.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setDescription('Kick a member')
    .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  cooldownSeconds: 3,
  aliases: ['kc', 'kk'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.KickMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const reason = interaction.options.getString('reason') ?? '';
    const { modCase, locale } = await moderateMember(interaction, {
      type: 'kick',
      permission: PermissionFlagsBits.KickMembers,
      reason,
      action: async (target) => {
        await target.kick(`${interaction.user.username}: ${reason || 'no reason'}`);
      },
    });
    await interaction.editReply(caseCard(modCase, locale));
  },
} satisfies Command;
