import { ActionRowBuilder, SlashCommandBuilder, StringSelectMenuBuilder } from 'discord.js';
import { helpCard } from '../../ui/cards.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { truncate } from '../../ui/sanitize.js';
const GROUPS = [
    {
        module: 'economy',
        key: 'help.group.economy',
        commands: [
            'balance',
            'daily',
            'give',
            'leaderboard',
            'slots',
            'coinflip',
            'blackjack',
            'profile',
            'add-kcoin'
        ]
    },
    {
        module: 'leveling',
        key: 'help.group.leveling',
        commands: [
            'level',
            'levels'
        ]
    },
    {
        module: 'moderation',
        key: 'help.group.moderation',
        commands: [
            'warn',
            'warnings',
            'delwarn',
            'kick',
            'ban',
            'unban',
            'timeout',
            'untimeout',
            'purge',
            'lock',
            'unlock',
            'slowmode',
            'modlog',
            'case'
        ]
    },
    {
        module: 'ai',
        key: 'help.group.ai',
        commands: [
            'ai'
        ]
    },
    {
        module: 'config',
        key: 'help.group.config',
        commands: [
            'config',
            'setup'
        ]
    },
    {
        module: 'admin',
        key: 'help.group.admin',
        commands: [
            'add-admin',
            'remove-admin',
            'list-admins'
        ]
    },
    {
        module: 'utility',
        key: 'help.group.utility',
        commands: [
            'help',
            'info',
            'ping',
            'stats',
            'uptime',
            'serverinfo',
            'userinfo',
            'avatar',
            'giveaway'
        ]
    }
];
/** Build the /help card, optionally filtered to one module, with an invoker-locked select. */ export function buildHelpCard(client, locale, userId, module) {
    const groups = GROUPS.filter((g)=>!module || g.module === module).map((group)=>({
            title: t(locale, group.key),
            items: group.commands.map((name)=>client.commands.get(name)).filter((c)=>Boolean(c)).map((c)=>({
                    name: c.data.name,
                    aliases: c.aliases ?? [],
                    description: c.data.description ?? ''
                }))
        })).filter((g)=>g.items.length > 0);
    const select = new StringSelectMenuBuilder().setCustomId(`help:${userId}`).setPlaceholder(t(locale, 'help.select.placeholder')).addOptions(GROUPS.map((group)=>({
            label: truncate(t(locale, group.key), 90),
            value: group.module,
            default: group.module === module
        })));
    return helpCard({
        locale,
        groups,
        selectRow: new ActionRowBuilder().addComponents(select)
    });
}
export default {
    data: new SlashCommandBuilder().setName('help').setDescription('List Kiyu UI commands'),
    cooldownSeconds: 5,
    aliases: [
        'h',
        'cmd'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        await interaction.editReply(buildHelpCard(interaction.client, locale, interaction.user.id));
    }
};
