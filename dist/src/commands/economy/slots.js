import { SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { playSlots } from '../../services/gambling/gamblingService.js';
import { stopFrames } from '../../services/gambling/slots/animation.js';
import { parseBet } from '../../services/gambling/bets.js';
import { slotFrame, slotsCard } from '../../ui/cards.js';
import { displayNameOf, gid, localeOf } from '../../core/cmdHelpers.js';
import { t } from '../../core/i18n.js';
/** Reel 1 lands first, then reel 3, then the middle reel — OwO's stop order. */ const REEL_DELAYS_MS = [
    650,
    500
];
const sleep = (ms)=>new Promise((resolve)=>setTimeout(resolve, ms));
export default {
    data: new SlashCommandBuilder().setName('slots').setDescription('Quay máy đánh bạc').addStringOption((o)=>o.setName('bet').setDescription('Số kcoin cược, "all" hoặc "half"').setRequired(true)),
    cooldownSeconds: 5,
    aliases: [
        's',
        'slot'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const config = await getConfig(guildId);
        const balance = await getBalance(guildId, interaction.user.id);
        const bet = parseBet(interaction.options.getString('bet', true), balance, config.economy);
        const { result, balance: after } = await playSlots(guildId, interaction.user.id, bet);
        const displayName = displayNameOf(interaction);
        const frames = stopFrames(result.reels);
        const spinning = t(locale, 'gambling.slots.spinning');
        await interaction.editReply({
            content: slotFrame(frames[0], spinning)
        });
        for(let i = 1; i < frames.length; i++){
            await sleep(REEL_DELAYS_MS[i - 1] ?? 500);
            await interaction.editReply({
                content: slotFrame(frames[i], spinning)
            });
        }
        await sleep(REEL_DELAYS_MS[frames.length - 1] ?? 500);
        await interaction.editReply(slotsCard({
            locale,
            result,
            bet,
            balance: after,
            displayName
        }));
    }
};
