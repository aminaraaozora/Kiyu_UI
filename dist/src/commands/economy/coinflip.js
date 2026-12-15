import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { playCoinflip } from '../../services/gambling/gamblingService.js';
import { parseBet } from '../../services/gambling/bets.js';
import { coinflipCard, coinflipSpinCard } from '../../ui/cards.js';
import { displayNameOf, gid, localeOf } from '../../core/cmdHelpers.js';
const TOSS_GIF = join(process.cwd(), 'assets', 'coin', 'toss.gif');
const TOSS_GIF_NAME = 'coin-toss.gif';
const TOSS_GIF_MS = 1150;
const sleep = (ms)=>new Promise((resolve)=>setTimeout(resolve, ms));
let cachedToss;
function loadTossGif() {
    cachedToss ??= readFile(TOSS_GIF);
    return cachedToss;
}
export default {
    data: new SlashCommandBuilder().setName('coinflip').setDescription('Bet on a coin flip').addStringOption((o)=>o.setName('side').setDescription('heads or tails').setRequired(true).addChoices({
            name: 'heads',
            value: 'heads'
        }, {
            name: 'tails',
            value: 'tails'
        })).addStringOption((o)=>o.setName('bet').setDescription('Bet amount, "all" or "half"').setRequired(true)),
    cooldownSeconds: 5,
    aliases: [
        'cf',
        'flip'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const config = await getConfig(guildId);
        const balance = await getBalance(guildId, interaction.user.id);
        const bet = parseBet(interaction.options.getString('bet', true), balance, config.economy);
        const side = interaction.options.getString('side', true) === 'heads' ? 'heads' : 'tails';
        const { result, balance: after } = await playCoinflip(guildId, interaction.user.id, bet, side);
        const displayName = displayNameOf(interaction);
        const finalCard = coinflipCard({
            locale,
            result,
            balance: after,
            displayName
        });
        const gif = await loadTossGif().catch(()=>null);
        if (!gif) {
            await interaction.editReply(finalCard);
            return;
        }
        await interaction.editReply({
            ...coinflipSpinCard({
                locale,
                pick: side,
                bet,
                displayName,
                frame: 0,
                gifUrl: `attachment://${TOSS_GIF_NAME}`
            }),
            files: [
                new AttachmentBuilder(gif, {
                    name: TOSS_GIF_NAME
                })
            ]
        });
        await sleep(TOSS_GIF_MS);
        await interaction.editReply({
            ...finalCard,
            attachments: []
        });
    }
};
