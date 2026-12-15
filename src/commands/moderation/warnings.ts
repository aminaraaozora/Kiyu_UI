import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { listWarns } from '../../db/repositories/modCaseRepo.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { sanitizeUserText } from '../../ui/sanitize.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('List warnings for a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
    .addIntegerOption((o) =>
      o.setName('page').setDescription('Page number').setMinValue(1),
    ),
  aliases: ['ws', 'wn'],
  async execute(interaction) {
    if (!(await can(interaction, PermissionFlagsBits.ModerateMembers))) throw new UserError('common.error.permission');
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const target = interaction.options.getUser('user', true);
    const page = interaction.options.getInteger('page') ?? 1;

    const { rows, total } = await listWarns(guildId, target.id, page);
    const lines =
      rows.length === 0
        ? [t(locale, 'mod.warnings.empty')]
        : rows.map(
            (r) =>
              `**#${r.caseId}** • <t:${Math.floor(r.createdAt.getTime() / 1000)}:d> • ${sanitizeUserText(r.reason || '—', 200)}`,
          );

    await interaction.editReply(
      card({
        title: `${emo('warning')} ${t(locale, 'mod.warnings.title', { user: target.displayName })}`,
        color: Colors.mod,
        lines,
        footer: t(locale, 'mod.warnings.footer', { total }),
      }),
    );
  },
} satisfies Command;
