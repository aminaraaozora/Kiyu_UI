import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { adminAdjustXp, levelsLeaderboard, type XpAction } from '../../services/leveling/levelingService.js';
import { levelLeaderboardCard } from '../../ui/cards.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import type { Command } from '../../types/index.js';

const ACTIONS: XpAction[] = ['add', 'remove', 'set', 'reset'];

export default {
  data: new SlashCommandBuilder()
    .setName('levels')
    .setDescription('Level leaderboard and admin XP controls')
    .addSubcommand((s) =>
      s
        .setName('leaderboard')
        .setDescription('Top members by XP')
        .addIntegerOption((o) =>
          o.setName('page').setDescription('Page number (10 per page)').setMinValue(1),
        ),
    )
    .addSubcommandGroup((g) =>
      g
        .setName('admin')
        .setDescription('Manage member XP')
        .addSubcommand((s) =>
          s
            .setName('add')
            .setDescription('Give XP')
            .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
            .addIntegerOption((o) =>
              o.setName('amount').setDescription('XP amount').setRequired(true).setMinValue(1),
            ),
        )
        .addSubcommand((s) =>
          s
            .setName('remove')
            .setDescription('Remove XP')
            .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
            .addIntegerOption((o) =>
              o.setName('amount').setDescription('XP amount').setRequired(true).setMinValue(1),
            ),
        )
        .addSubcommand((s) =>
          s
            .setName('set')
            .setDescription('Set total XP')
            .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true))
            .addIntegerOption((o) =>
              o.setName('amount').setDescription('Total XP').setRequired(true).setMinValue(0),
            ),
        )
        .addSubcommand((s) =>
          s
            .setName('reset')
            .setDescription('Reset a member XP')
            .addUserOption((o) => o.setName('user').setDescription('Member').setRequired(true)),
        ),
    ),
  aliases: ['lv', 'lvs'],
  async execute(interaction) {
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);

    if (interaction.options.getSubcommandGroup(false) === 'admin') {
      if (!(await can(interaction, PermissionFlagsBits.ManageGuild))) {
        throw new Error('missing ManageGuild permission');
      }
      await interaction.deferReply();
      const target = interaction.options.getUser('user', true);
      const sub = interaction.options.getSubcommand() as XpAction;
      if (!ACTIONS.includes(sub)) return;

      const amount = interaction.options.getInteger('amount') ?? 0;
      const total = await adminAdjustXp(guildId, target.id, interaction.user.id, sub, amount);

      await interaction.editReply(
        card({
          title: `${emo('chart')} ${t(locale, 'level.admin.title')}`,
          color: Colors.leveling,
          lines: [
            t(locale, 'level.admin.body', { user: `<@${target.id}>`, action: sub }),
            kv(t(locale, 'level.xp'), total.toLocaleString()),
          ],
        }),
      );
      return;
    }

    await interaction.deferReply();
    const page = interaction.options.getInteger('page') ?? 1;
    const rows = await levelsLeaderboard(guildId, page);
    await interaction.editReply(levelLeaderboardCard({ locale, rows, page }));
  },
} satisfies Command;
