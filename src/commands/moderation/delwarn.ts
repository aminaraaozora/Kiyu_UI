import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { deleteCase, getCase } from '../../db/repositories/modCaseRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { UserError } from '../../types/errors.js';
import { can } from '../../core/permissions.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('delwarn')
    .setDescription('Remove a warning by case id')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addIntegerOption((o) =>
      o.setName('case_id').setDescription('Warning case id').setRequired(true).setMinValue(1),
    ),
  aliases: ['dw', 'rmw'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ModerateMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const caseId = interaction.options.getInteger('case_id', true);

    const modCase = await getCase(guildId, caseId);
    if (!modCase || modCase.type !== 'warn') throw new UserError('mod.error.warnNotFound');

    await deleteCase(guildId, caseId);
    await interaction.editReply(
      card({
        title: `${emo('check')} ${t(locale, 'mod.unwarn.title')}`,
        color: Colors.win,
        lines: [kv(t(locale, 'mod.card.caseId'), `#${caseId}`)],
      }),
    );
  },
} satisfies Command;
