import { SlashCommandBuilder } from 'discord.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import type { Command } from '../../types/index.js';

export default {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Show member information')
    .addUserOption((o) => o.setName('user').setDescription('Member to inspect')),
  aliases: ['ui', 'who'],
  async execute(interaction) {
    await interaction.deferReply();
    const guildId = gid(interaction);
    const locale = await localeOf(interaction);
    const target = interaction.options.getUser('user') ?? interaction.user;
    const member = await interaction.guild?.members.fetch(target.id).catch(() => null);

    const lines = [
      kv(t(locale, 'utility.user.id'), target.id),
      kv(t(locale, 'utility.user.created'), `<t:${Math.floor(target.createdTimestamp / 1000)}:D>`),
    ];
    if (member) {
      lines.push(
        kv(t(locale, 'utility.user.joined'), `<t:${Math.floor((member.joinedTimestamp ?? 0) / 1000)}:D>`),
        kv(t(locale, 'utility.user.roles'), String(Math.max(0, member.roles.cache.size - 1))),
        kv(t(locale, 'utility.user.topRole'), member.roles.highest.name),
      );
    }

    await interaction.editReply(
      card({
        title: `${emo('robot')} ${target.displayName}`,
        color: Colors.ai,
        lines,
        footer: `Guild ${guildId}`,
      }),
    );
  },
} satisfies Command;
