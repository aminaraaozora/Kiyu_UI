import { ChannelType, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { getConfig, updateConfig } from '../../db/repositories/guildConfigRepo.js';
import { card, kv } from '../../ui/cv2.js';
import { emo, money } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { resolveModel } from '../../config/aiModels.js';
import { env } from '../../config/env.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { can } from '../../core/permissions.js';
import { UserError } from '../../types/errors.js';
export default {
    data: new SlashCommandBuilder().setName('config').setDescription('Server configuration').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addSubcommand((s)=>s.setName('view').setDescription('Show current settings')).addSubcommand((s)=>s.setName('locale').setDescription('Set response language').addStringOption((o)=>o.setName('value').setDescription('Language').setRequired(true).addChoices({
                name: 'Tiếng Việt',
                value: 'vi'
            }, {
                name: 'English',
                value: 'en'
            }))).addSubcommand((s)=>s.setName('leveling').setDescription('Leveling tuning').addIntegerOption((o)=>o.setName('xp_min').setDescription('Min XP per message').setMinValue(1).setMaxValue(100)).addIntegerOption((o)=>o.setName('xp_max').setDescription('Max XP per message').setMinValue(1).setMaxValue(100)).addIntegerOption((o)=>o.setName('cooldown').setDescription('Seconds between XP gains').setMinValue(0).setMaxValue(3600)).addIntegerOption((o)=>o.setName('min_chars').setDescription('Min message length for XP').setMinValue(0).setMaxValue(500))).addSubcommand((s)=>s.setName('economy').setDescription('Economy tuning').addIntegerOption((o)=>o.setName('min_bet').setDescription('Minimum bet').setMinValue(1)).addIntegerOption((o)=>o.setName('max_bet').setDescription('Maximum bet').setMinValue(1)).addIntegerOption((o)=>o.setName('daily_base').setDescription('Base daily reward').setMinValue(1)).addIntegerOption((o)=>o.setName('tax').setDescription('Transfer tax percent').setMinValue(0).setMaxValue(50))).addSubcommand((s)=>s.setName('reward-add').setDescription('Grant a role at a level').addIntegerOption((o)=>o.setName('level').setDescription('Level').setRequired(true).setMinValue(1)).addRoleOption((o)=>o.setName('role').setDescription('Role').setRequired(true))).addSubcommand((s)=>s.setName('reward-remove').setDescription('Remove the role reward for a level').addIntegerOption((o)=>o.setName('level').setDescription('Level').setRequired(true).setMinValue(1))).addSubcommand((s)=>s.setName('multiplier-add').setDescription('XP multiplier for a role').addRoleOption((o)=>o.setName('role').setDescription('Role').setRequired(true)).addNumberOption((o)=>o.setName('multiplier').setDescription('e.g. 1.5').setRequired(true).setMinValue(0.1).setMaxValue(5))).addSubcommand((s)=>s.setName('multiplier-remove').setDescription('Remove a role XP multiplier').addRoleOption((o)=>o.setName('role').setDescription('Role').setRequired(true))).addSubcommand((s)=>s.setName('ignore-channel').setDescription('Toggle a channel out of leveling').addChannelOption((o)=>o.setName('channel').setDescription('Channel').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))).addSubcommand((s)=>s.setName('ignore-role').setDescription('Toggle a role out of leveling').addRoleOption((o)=>o.setName('role').setDescription('Role').setRequired(true))),
    aliases: [
        'cfg',
        'conf'
    ],
    async execute (interaction) {
        if (!await can(interaction, PermissionFlagsBits.ManageGuild)) throw new UserError('common.error.permission');
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const sub = interaction.options.getSubcommand();
        const config = await getConfig(guildId);
        const L = config.leveling;
        if (sub === 'locale') {
            const value = interaction.options.getString('value', true);
            await updateConfig(guildId, {
                locale: value
            });
        } else if (sub === 'leveling') {
            const patch = {};
            const xpMin = interaction.options.getInteger('xp_min');
            const xpMax = interaction.options.getInteger('xp_max');
            const cooldown = interaction.options.getInteger('cooldown');
            const minChars = interaction.options.getInteger('min_chars');
            if (xpMin !== null) patch['leveling.xpMin'] = xpMin;
            if (xpMax !== null) patch['leveling.xpMax'] = xpMax;
            if (cooldown !== null) patch['leveling.cooldownSeconds'] = cooldown;
            if (minChars !== null) patch['leveling.minMessageChars'] = minChars;
            if (Object.keys(patch).length > 0) await updateConfig(guildId, patch);
        } else if (sub === 'economy') {
            const patch = {};
            const minBet = interaction.options.getInteger('min_bet');
            const maxBet = interaction.options.getInteger('max_bet');
            const daily = interaction.options.getInteger('daily_base');
            const tax = interaction.options.getInteger('tax');
            if (minBet !== null) patch['economy.minBet'] = minBet;
            if (maxBet !== null) patch['economy.maxBet'] = Math.max(maxBet, minBet ?? config.economy.minBet);
            if (daily !== null) patch['economy.dailyBase'] = daily;
            if (tax !== null) patch['economy.giveTaxPercent'] = tax;
            if (Object.keys(patch).length > 0) await updateConfig(guildId, patch);
        } else if (sub === 'reward-add') {
            const level = interaction.options.getInteger('level', true);
            const role = interaction.options.getRole('role', true);
            const roleRewards = L.roleRewards.filter((r)=>r.level !== level);
            roleRewards.push({
                level,
                roleId: role.id
            });
            roleRewards.sort((a, b)=>a.level - b.level);
            await updateConfig(guildId, {
                'leveling.roleRewards': roleRewards
            });
        } else if (sub === 'reward-remove') {
            const level = interaction.options.getInteger('level', true);
            await updateConfig(guildId, {
                'leveling.roleRewards': L.roleRewards.filter((r)=>r.level !== level)
            });
        } else if (sub === 'multiplier-add') {
            const role = interaction.options.getRole('role', true);
            const multiplier = interaction.options.getNumber('multiplier', true);
            const multipliers = L.roleMultipliers.filter((m)=>m.roleId !== role.id);
            multipliers.push({
                roleId: role.id,
                multiplier
            });
            await updateConfig(guildId, {
                'leveling.roleMultipliers': multipliers
            });
        } else if (sub === 'multiplier-remove') {
            const role = interaction.options.getRole('role', true);
            await updateConfig(guildId, {
                'leveling.roleMultipliers': L.roleMultipliers.filter((m)=>m.roleId !== role.id)
            });
        } else if (sub === 'ignore-channel') {
            const channel = interaction.options.getChannel('channel', true);
            const ignored = L.ignoredChannelIds.includes(channel.id) ? L.ignoredChannelIds.filter((id)=>id !== channel.id) : [
                ...L.ignoredChannelIds,
                channel.id
            ];
            await updateConfig(guildId, {
                'leveling.ignoredChannelIds': ignored
            });
        } else if (sub === 'ignore-role') {
            const role = interaction.options.getRole('role', true);
            const ignored = L.ignoredRoleIds.includes(role.id) ? L.ignoredRoleIds.filter((id)=>id !== role.id) : [
                ...L.ignoredRoleIds,
                role.id
            ];
            await updateConfig(guildId, {
                'leveling.ignoredRoleIds': ignored
            });
        }
        if (sub === 'view') {
            await interaction.editReply(card({
                title: `${emo('wrench')} ${t(locale, 'config.view.title')}`,
                color: Colors.neutral,
                lines: [
                    kv(t(locale, 'config.locale'), config.locale),
                    kv(t(locale, 'config.prefix'), `\`${config.prefix}\``),
                    kv(t(locale, 'config.aiEnabled'), String(config.ai.enabled)),
                    kv(t(locale, 'ai.stats.model'), resolveModel(config.ai.model, env.GEMINI_MODEL)),
                    kv(t(locale, 'config.xpRange'), `${L.xpMin} - ${L.xpMax}`),
                    kv(t(locale, 'config.cooldown'), `${L.cooldownSeconds}s`),
                    kv(t(locale, 'config.betRange'), `${config.economy.minBet} - ${config.economy.maxBet}`),
                    kv(t(locale, 'config.daily'), money(config.economy.dailyBase, locale)),
                    kv(t(locale, 'config.tax'), `${config.economy.giveTaxPercent}%`),
                    kv(t(locale, 'config.rewards'), String(L.roleRewards.length)),
                    kv(t(locale, 'config.multipliers'), String(L.roleMultipliers.length))
                ]
            }));
            return;
        }
        await interaction.editReply(card({
            title: `${emo('check')} ${t(locale, 'config.saved.title')}`,
            color: Colors.win,
            lines: [
                t(locale, 'config.saved.body', {
                    key: sub
                })
            ]
        }));
    }
};
