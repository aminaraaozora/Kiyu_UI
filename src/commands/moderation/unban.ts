import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { createCase } from '../../db/repositories/modCaseRepo.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { caseCard, postModlog } from '../../services/moderation/moderationService.js';
import { guildOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user id')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption((o) =>
      o.setName('user_id').setDescription('User id to unban').setRequired(true),
    )
    .addStringOption((o) => o.setName('reason').setDescription('Reason')),
  aliases: ['ub', 'unb'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.BanMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guild = guildOf(interaction);
    const config = await getConfig(guild.id);
    const userId = interaction.options.getString('user_id', true).trim();
    const reason = interaction.options.getString('reason') ?? '';

    await guild.bans.remove(userId, `${interaction.user.username}: ${reason || 'no reason'}`);

    const modCase = await createCase({
      guildId: guild.id,
      type: 'unban',
      targetId: userId,
      moderatorId: interaction.user.id,
      reason,
    });
    await postModlog(interaction.client, guild.id, modCase);
    await interaction.editReply(caseCard(modCase, config.locale));
  },
} satisfies Command;
