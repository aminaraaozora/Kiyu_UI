import { SlashCommandBuilder } from 'discord.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder().setName('ping').setDescription('Check bot latency'),
  aliases: ['p', 'pong'],
  async execute(interaction) {
    await interaction.deferReply();
    const locale = await localeOf(interaction);
    const api = Date.now() - interaction.createdTimestamp;
    const ws = Math.round(interaction.client.ws.ping);
    await interaction.editReply(
      card({
        title: `${emo('battery')} ${t(locale, 'utility.ping.title')}`,
        color: api < 250 ? Colors.win : Colors.mod,
        lines: [
          kv(t(locale, 'utility.ping.api'), `${api} ms`),
          kv(t(locale, 'utility.ping.ws'), `${ws} ms`),
        ],
      }),
    );
  },
} satisfies Command;
