import { cpus, loadavg, totalmem } from 'node:os';
import { SlashCommandBuilder } from 'discord.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors, REPO } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { recentCommits } from '../../services/changelogService.js';
const UPDATE_COUNT = 5;
function cpuPercent() {
    const cores = cpus().length || 1;
    return Math.min(100, Math.round(loadavg()[0] / cores * 100));
}
/** Discord renders `<t:...:R>` in the reader's language and keeps it ticking. */ function relative(unixSeconds) {
    return `<t:${Math.floor(unixSeconds)}:R>`;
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
        const rss = process.memoryUsage().rss;
        const startedAt = Date.now() / 1000 - process.uptime();
        const commits = await recentCommits(UPDATE_COUNT);
        const updates = commits.map((entry)=>t(locale, 'info.update.line', {
                ts: relative(Date.parse(`${entry.date}T00:00:00Z`) / 1000),
                hash: `[\`${entry.hash}\`](${REPO.commitUrl(entry.hash)})`,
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
                '',
                t(locale, 'info.started', {
                    ts: relative(startedAt)
                }),
                '',
                `**${t(locale, 'info.section.stats')}**`,
                t(locale, 'info.stats.guilds', {
                    n: client.guilds.cache.size
                }),
                t(locale, 'info.stats.members', {
                    n: members.toLocaleString(locale)
                }),
                '',
                `**${t(locale, 'info.section.system')}**`,
                t(locale, 'info.system.cpu', {
                    n: cpuPercent()
                }),
                t(locale, 'info.system.ram', {
                    used: `${(rss / 1024 / 1024 / 1024).toFixed(2)} GiB`,
                    percent: (rss / totalmem() * 100).toFixed(1)
                }),
                '',
                `**${t(locale, 'info.section.updates')}**`,
                ...updates
            ],
            footer: `${emo('author')} ${t(locale, 'info.footer')}`
        }));
    }
};
