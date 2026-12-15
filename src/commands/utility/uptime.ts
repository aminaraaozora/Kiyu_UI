import { SlashCommandBuilder } from 'discord.js';
import { formatDuration } from '../../services/moderation/duration.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder().setName('uptime').setDescription('Show bot uptime'),
  aliases: ['up', 'upt'],
  async execute(interaction) {
    await interaction.deferReply();
    const locale = await localeOf(interaction);
    const uptime = Math.floor(process.uptime() * 1000);
    await interaction.editReply(
      card({
        title: `${emo('hourglass')} ${t(locale, 'utility.uptime.title')}`,
        color: Colors.neutral,
        lines: [
          kv(t(locale, 'utility.uptime.process'), formatDuration(uptime)),
          kv(t(locale, 'utility.uptime.memory'), `${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB`),
        ],
      }),
    );
  },
} satisfies Command;
