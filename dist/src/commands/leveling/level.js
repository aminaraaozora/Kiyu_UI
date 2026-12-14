import { SlashCommandBuilder } from 'discord.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { levelCard } from '../../ui/cards.js';
import { fetchAvatarBuffer, renderRankAttachment } from '../../ui/rankImage.js';
import { timeAgo } from '../../ui/timeAgo.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
const ACCENT = `#${Colors.leveling.toString(16).padStart(6, '0')}`;
const ROLE_LIMIT = 3;
export default {
    data: new SlashCommandBuilder().setName('level').setDescription('Thẻ cấp độ: lvl, hạng, XP và tiến độ').addUserOption((o)=>o.setName('user').setDescription('Thành viên cần xem')),
    aliases: [
        'r',
        'rank'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const guildMember = interaction.options.getMember('user') ?? interaction.member;
        const info = await rankInfo(guildId, target.id);
        const total = interaction.guild?.memberCount ?? 0;
        const percentile = total > 0 && info.rank <= total ? Math.max(1, Math.ceil(info.rank / total * 100)) : undefined;
        const roles = guildMember ? [
            ...guildMember.roles.cache.values()
        ].filter((role)=>role.id !== guildMember.guild.id).sort((a, b)=>b.position - a.position).slice(0, ROLE_LIMIT).map((role)=>role.name) : [];
        const attachment = await renderRankAttachment({
            displayName: target.displayName,
            handle: target.username,
            avatar: await fetchAvatarBuffer(target.displayAvatarURL({
                extension: 'png',
                size: 256
            })),
            background: target.banner ? await fetchAvatarBuffer(target.bannerURL({
                size: 1024
            }) ?? '') : null,
            level: info.level,
            rank: info.rank,
            intoLevel: info.intoLevel,
            needed: info.needed,
            pill: t(locale, 'level.messagesPill', {
                n: info.messages.toLocaleString(locale)
            }),
            barLabel: t(locale, 'card.chatActivity'),
            caption: t(locale, 'level.toNext', {
                xp: Math.max(0, info.needed - info.intoLevel).toLocaleString(locale),
                level: info.level + 1
            }),
            accent: ACCENT,
            rows: [
                {
                    icon: 'xp',
                    label: t(locale, 'card.globalXp'),
                    value: info.xp.toLocaleString(locale)
                },
                {
                    icon: 'chat',
                    label: t(locale, 'card.chatActivity'),
                    value: info.messages.toLocaleString(locale)
                },
                {
                    icon: 'clock',
                    label: t(locale, 'card.joined'),
                    value: guildMember?.joinedTimestamp ? timeAgo(guildMember.joinedTimestamp, locale) : '—'
                }
            ],
            percentile,
            roles,
            rolesLabel: t(locale, 'card.roles')
        });
        if (!attachment) {
            await interaction.editReply(levelCard({
                locale,
                displayName: target.displayName,
                handle: target.username,
                avatarURL: target.displayAvatarURL({
                    size: 256
                }),
                ...info
            }));
            return;
        }
        await interaction.editReply({
            files: [
                attachment
            ]
        });
    }
};
