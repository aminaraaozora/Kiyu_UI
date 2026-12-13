import { cpus, loadavg, totalmem } from 'node:os';
import { SlashCommandBuilder, version as djsVersion } from 'discord.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { CHANGELOG } from '../../config/changelog.js';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** "2 giờ trước" / "3 days ago" without pulling in a date library. */ export function timeAgo(ms, locale, now = Date.now()) {
    const elapsed = Math.max(0, now - ms);
    if (elapsed < MINUTE) return t(locale, 'info.ago.justNow');
    if (elapsed < HOUR) return t(locale, 'info.ago.minutes', {
        n: Math.floor(elapsed / MINUTE)
    });
    if (elapsed < DAY) return t(locale, 'info.ago.hours', {
        n: Math.floor(elapsed / HOUR)
    });
    return t(locale, 'info.ago.days', {
        n: Math.floor(elapsed / DAY)
    });
}
function cpuPercent() {
    const cores = cpus().length || 1;
    return Math.min(100, Math.round(loadavg()[0] / cores * 100));
}
function inviteUrl(clientId) {
    return `https://discord.com/oauth2/authorize?client_id=${clientId}&scope=bot%20applications.commands&permissions=1101659111510`;
}
export default {
    data: new SlashCommandBuilder().setName('info').setDescription('Thông tin về Kiyu UI: uptime, thống kê, hệ thống, cập nhật'),
    cooldownSeconds: 5,
    aliases: [
        'i',
        'inf'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const client = interaction.client;
        const prefix = (await getConfig(interaction.guildId ?? '0')).prefix;
        const members = [
            ...client.guilds.cache.values()
        ].reduce((sum, guild)=>sum + (guild.memberCount ?? 0), 0);
        const commandCount = new Set([
            ...client.commands.values()
        ].map((command)=>command.data.name)).size;
        const emojiCount = client.application?.emojis.cache.size ?? 0;
        const rss = process.memoryUsage().rss;
        const totalRam = totalmem();
        const shards = client.shard?.count ?? 1;
        const shardId = (client.shard?.ids[0] ?? 0) + 1;
        const started = timeAgo(Date.now() - Math.round(process.uptime() * 1000), locale);
        const updates = CHANGELOG.slice(0, 5).map((entry)=>t(locale, 'info.update.line', {
                when: timeAgo(Date.parse(`${entry.date}T00:00:00Z`), locale),
                hash: entry.hash,
                note: locale === 'vi' ? entry.vi : entry.en
            }));
        await interaction.editReply(card({
            title: `${emo('robot')} ${t(locale, 'info.title')}`,
            color: Colors.ai,
            lines: [
                t(locale, 'info.body'),
                t(locale, 'info.bullet.help', {
                    prefix
                }),
                t(locale, 'info.bullet.prefix', {
                    prefix
                }),
                t(locale, 'info.bullet.invite', {
                    url: inviteUrl(client.user?.id ?? '')
                }),
                '',
                shards > 1 ? t(locale, 'info.started', {
                    time: started,
                    shard: shardId,
                    shards
                }) : t(locale, 'info.started.single', {
                    time: started
                }),
                '',
                t(locale, 'info.section.stats'),
                t(locale, 'info.stats.guilds', {
                    n: client.guilds.cache.size
                }),
                t(locale, 'info.stats.members', {
                    n: members.toLocaleString(locale)
                }),
                t(locale, 'info.stats.commands', {
                    n: commandCount
                }),
                ...emojiCount ? [
                    t(locale, 'info.stats.emojis', {
                        n: emojiCount
                    })
                ] : [],
                '',
                t(locale, 'info.section.system'),
                t(locale, 'info.system.cpu', {
                    n: cpuPercent()
                }),
                t(locale, 'info.system.ram', {
                    used: `${(rss / 1024 / 1024 / 1024).toFixed(2)} GiB`,
                    percent: (rss / totalRam * 100).toFixed(1)
                }),
                t(locale, 'info.system.versions', {
                    node: process.version,
                    djs: djsVersion
                }),
                '',
                t(locale, 'info.section.updates'),
                ...updates
            ],
            footer: t(locale, 'info.footer')
        }));
    }
};
