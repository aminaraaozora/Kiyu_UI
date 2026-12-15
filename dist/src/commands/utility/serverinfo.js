import { SlashCommandBuilder } from 'discord.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { guildOf, localeOf } from '../../core/cmdHelpers.js';
export default {
    data: new SlashCommandBuilder().setName('serverinfo').setDescription('Show server information'),
    aliases: [
        'si',
        'sv'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const guild = guildOf(interaction);
        await interaction.editReply(card({
            title: `${emo('chart')} ${guild.name}`,
            color: Colors.neutral,
            lines: [
                kv(t(locale, 'utility.server.owner'), `<@${guild.ownerId}>`),
                kv(t(locale, 'utility.server.members'), guild.memberCount.toLocaleString()),
                kv(t(locale, 'utility.server.channels'), String(guild.channels.cache.size)),
                kv(t(locale, 'utility.server.roles'), String(guild.roles.cache.size)),
                kv(t(locale, 'utility.server.boosts'), String(guild.premiumSubscriptionCount ?? 0)),
                kv(t(locale, 'utility.server.created'), `<t:${Math.floor(guild.createdTimestamp / 1000)}:D>`)
            ]
        }));
    }
};
