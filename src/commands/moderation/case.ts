import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getCase } from '../../db/repositories/modCaseRepo.js';
import { caseCard } from '../../services/moderation/moderationService.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { UserError } from '../../types/errors.js';
import { can } from '../../core/permissions.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('case')
    .setDescription('View a moderation case')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addIntegerOption((o) =>
      o.setName('case_id').setDescription('Case id').setRequired(true).setMinValue(1),
    ),
  aliases: ['cs', 'cse'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ModerateMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const caseId = interaction.options.getInteger('case_id', true);

    const modCase = await getCase(guildId, caseId);
    if (!modCase) throw new UserError('mod.error.caseNotFound');

    await interaction.editReply(caseCard(modCase, locale));
  },
} satisfies Command;
