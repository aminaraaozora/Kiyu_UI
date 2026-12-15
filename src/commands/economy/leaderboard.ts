import { SlashCommandBuilder } from 'discord.js';
import { leaderboard } from '../../db/repositories/economyRepo.js';
import { economyLeaderboardCard } from '../../ui/cards.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Top 10 richest members')
    .addIntegerOption((o) =>
      o.setName('page').setDescription('Page number (10 per page)').setMinValue(1),
    ),
  aliases: ['lb', 'top'],
  async execute(interaction) {
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const page = interaction.options.getInteger('page') ?? 1;

    const rows = await leaderboard(guildId, page);
    await interaction.editReply(economyLeaderboardCard({ locale, rows, page }));
  },
} satisfies Command;
