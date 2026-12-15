import { MessageFlags, SlashCommandBuilder } from 'discord.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getBalance } from '../../db/repositories/economyRepo.js';
import { give } from '../../services/economy/economyService.js';
import { payStore } from '../../services/economy/payConfirm.js';
import { parseBet } from '../../services/gambling/bets.js';
import { LIMITS } from '../../config/defaults.js';
import { payConfirmCard, payResultCard } from '../../ui/cards.js';
import { UserError } from '../../types/errors.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('give').setDescription('Give kcoin to another member').addUserOption((o)=>o.setName('user').setDescription('Recipient').setRequired(true)).addStringOption((o)=>o.setName('amount').setDescription('Amount, or "all" / "half"').setRequired(true)),
    cooldownSeconds: 10,
    aliases: [
        'g',
        'pay'
    ],
    async execute (interaction) {
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const config = await getConfig(guildId);
        const target = interaction.options.getUser('user', true);
        if (target.bot) throw new UserError('economy.pay.error.bot');
        if (target.id === interaction.user.id) throw new UserError('economy.pay.error.self');
        const balance = await getBalance(guildId, interaction.user.id);
        const amount = parseBet(interaction.options.getString('amount', true), balance, {
            minBet: 10,
            maxBet: LIMITS.maxBetCap
        });
        const tax = Math.floor(amount * config.economy.giveTaxPercent / 100);
        const received = amount - tax;
        const needsConfirm = amount >= Math.floor(balance / 2);
        if (needsConfirm) {
            const pending = payStore.create({
                guildId,
                userId: interaction.user.id,
                targetId: target.id,
                amount
            });
            const payload = payConfirmCard({
                locale,
                amount,
                received,
                tax,
                targetId: target.id,
                id: pending.id
            });
            await interaction.reply({
                ...payload,
                flags: [
                    MessageFlags.IsComponentsV2,
                    MessageFlags.Ephemeral
                ]
            });
            return;
        }
        await interaction.deferReply();
        const result = await give(guildId, interaction.user.id, target.id, amount, config.economy.giveTaxPercent);
        await interaction.editReply(payResultCard({
            locale,
            amount,
            received: result.received,
            tax: result.tax,
            targetId: target.id,
            balance: result.balance
        }));
    }
};
