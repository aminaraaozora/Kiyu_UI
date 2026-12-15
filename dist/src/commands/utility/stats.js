import { SlashCommandBuilder, version as djsVersion } from 'discord.js';
import { card, kv } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { metricsSnapshot } from '../../core/metrics.js';
import { formatDuration } from '../../services/moderation/duration.js';
export default {
    data: new SlashCommandBuilder().setName('stats').setDescription('Runtime and usage statistics'),
    cooldownSeconds: 10,
    aliases: [
        'st',
        'sts'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const client = interaction.client;
        const snapshot = metricsSnapshot();
        const members = client.guilds.cache.reduce((sum, guild)=>sum + (guild.memberCount ?? 0), 0);
        const memoryMb = process.memoryUsage().rss / 1024 / 1024;
        await interaction.editReply(card({
            title: `${emo('chart')} ${t(locale, 'utility.stats.title')}`,
            color: Colors.neutral,
            lines: [
                kv(t(locale, 'utility.stats.uptime'), formatDuration(client.uptime ?? 0)),
                kv(t(locale, 'utility.stats.guilds'), String(client.guilds.cache.size)),
                kv(t(locale, 'utility.stats.members'), members.toLocaleString()),
                kv(t(locale, 'utility.stats.memory'), `${memoryMb.toFixed(1)} MB`),
                kv(t(locale, 'utility.stats.commands'), String(snapshot.commands)),
                kv(t(locale, 'utility.stats.ai'), String(snapshot.aiReplies)),
                kv(t(locale, 'utility.stats.versions'), `Node ${process.version} • discord.js ${djsVersion}`)
            ]
        }));
    }
};
