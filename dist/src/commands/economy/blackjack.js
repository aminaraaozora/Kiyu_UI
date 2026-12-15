import { SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { parseBet } from '../../services/gambling/bets.js';
import { actBlackjack, startBlackjack } from '../../services/gambling/gamblingService.js';
import { blackjackStore } from '../../services/gambling/blackjack/store.js';
import { blackjackMessage } from '../../ui/cards.js';
import { displayNameOf, gid, localeOf } from '../../core/cmdHelpers.js';
const TURN_TIMEOUT_MS = 90_000;
export default {
    data: new SlashCommandBuilder().setName('blackjack').setDescription('Play blackjack against the dealer').addStringOption((o)=>o.setName('bet').setDescription('Bet amount, "all" or "half"').setRequired(true)),
    cooldownSeconds: 5,
    aliases: [
        'bj',
        'blk'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const config = await getConfig(guildId);
        const displayName = displayNameOf(interaction);
        const balance = await getBalance(guildId, interaction.user.id);
        const bet = parseBet(interaction.options.getString('bet', true), balance, config.economy);
        const outcome = await startBlackjack({
            guildId,
            channelId: interaction.channelId,
            userId: interaction.user.id,
            bet
        });
        const message = await interaction.editReply(blackjackMessage({
            locale,
            game: outcome.game,
            settlement: outcome.settlement,
            balance: outcome.balance,
            displayName
        }));
        if (outcome.settlement) return;
        const gameId = outcome.game.id;
        const userId = interaction.user.id;
        const timer = setTimeout(()=>{
            void (async ()=>{
                const game = blackjackStore.get(gameId);
                if (!game || game.status !== 'awaiting') return;
                try {
                    const result = await actBlackjack(gameId, userId, 'stand');
                    await message.edit(blackjackMessage({
                        locale,
                        game: result.game,
                        settlement: result.settlement,
                        balance: result.balance,
                        displayName
                    }));
                } catch  {
                // game already settled by a button click
                }
            })();
        }, TURN_TIMEOUT_MS);
        timer.unref?.();
    }
};
