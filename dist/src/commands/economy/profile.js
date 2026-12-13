import { SlashCommandBuilder } from 'discord.js';
import { getMember } from '../../db/repositories/economyRepo.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { card, kv, progressBar } from '../../ui/cv2.js';
import { emo, money } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('profile').setDescription('Show a member profile card').addUserOption((o)=>o.setName('user').setDescription('Member to inspect')),
    aliases: [
        'pr'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const [member, level] = await Promise.all([
            getMember(guildId, target.id),
            rankInfo(guildId, target.id)
        ]);
        await interaction.editReply(card({
            title: `${emo('robot')} ${target.displayName}`,
            color: Colors.ai,
            lines: [
                kv(t(locale, 'economy.balance'), money(member?.economy.balance ?? 0, locale)),
                kv(t(locale, 'level.level'), String(level.level)),
                kv(t(locale, 'level.rank'), `#${level.rank}`),
                `${progressBar(level.intoLevel, level.needed)} ${level.intoLevel.toLocaleString()}/${level.needed.toLocaleString()} XP`,
                kv(t(locale, 'economy.games'), String(member?.economy.gamesPlayed ?? 0)),
                kv(t(locale, 'economy.streak'), String(member?.economy.dailyStreak ?? 0))
            ]
        }));
    }
};
