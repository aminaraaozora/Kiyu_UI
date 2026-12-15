import { SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { claimDaily } from '../../services/economy/economyService.js';
import { card, kv } from '../../ui/cv2.js';
import { emo, money } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('daily').setDescription('Claim your daily kcoin'),
    cooldownSeconds: 5,
    aliases: [
        'd',
        'day'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const config = await getConfig(guildId);
        const result = await claimDaily(guildId, interaction.user.id, config.economy);
        await interaction.editReply(card({
            title: `${emo('money_bag')} ${t(locale, 'economy.daily.title')}`,
            color: Colors.win,
            lines: [
                t(locale, 'economy.daily.body', {
                    amount: result.amount.toLocaleString(),
                    streak: result.streak
                }),
                kv(t(locale, 'economy.balance'), money(result.balance, locale)),
                t(locale, 'economy.daily.next', {
                    time: `<t:${Math.floor(result.nextAt / 1000)}:R>`
                })
            ]
        }));
    }
};
