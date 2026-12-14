import { SlashCommandBuilder } from 'discord.js';
import { getMember } from '../../db/repositories/economyRepo.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { profileCard } from '../../ui/cards.js';
import { money } from '../../ui/emoji.js';
import { fetchAvatarBuffer, renderRankAttachment } from '../../ui/rankImage.js';
import { emojiImages } from '../../ui/emojiImages.js';
import { getCardBackground } from '../../db/repositories/cardBackgroundRepo.js';
import { timeAgo } from '../../ui/timeAgo.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
const ROLE_LIMIT = 3;
const ACCENT = `#${Colors.economy.toString(16).padStart(6, '0')}`;
export default {
    data: new SlashCommandBuilder().setName('profile').setDescription('Hồ sơ: cấp độ, kcoin, hoạt động và vai trò').addUserOption((o)=>o.setName('user').setDescription('Thành viên cần xem')),
    aliases: [
        'pr'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const guildMember = interaction.options.getMember('user') ?? interaction.member;
        const [member, level] = await Promise.all([
            getMember(guildId, target.id),
            rankInfo(guildId, target.id)
        ]);
        const economy = member?.economy;
        const total = interaction.guild?.memberCount ?? 0;
        const percentile = total > 0 && level.rank <= total ? Math.max(1, Math.ceil(level.rank / total * 100)) : undefined;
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
            background: await getCardBackground(target.id) ?? (target.banner ? await fetchAvatarBuffer(target.bannerURL({
                size: 1024
            }) ?? '') : null),
            badges: await emojiImages(8),
            level: level.level,
            rank: level.rank,
            intoLevel: level.intoLevel,
            needed: level.needed,
            pill: t(locale, 'card.activityValue', {
                games: (economy?.gamesPlayed ?? 0).toLocaleString(locale),
                streak: String(economy?.dailyStreak ?? 0)
            }),
            repPill: t(locale, 'profile.balancePill', {
                amount: (economy?.balance ?? 0).toLocaleString(locale)
            }),
            barLabel: t(locale, 'card.chatActivity'),
            caption: t(locale, 'level.toNext', {
                xp: Math.max(0, level.needed - level.intoLevel).toLocaleString(locale),
                level: level.level + 1
            }),
            accent: ACCENT,
            rows: [
                {
                    icon: 'xp',
                    label: t(locale, 'card.globalXp'),
                    value: level.xp.toLocaleString(locale)
                },
                {
                    icon: 'chat',
                    label: t(locale, 'card.chatActivity'),
                    value: level.messages.toLocaleString(locale)
                },
                {
                    icon: 'coin',
                    label: t(locale, 'card.kcoin'),
                    value: t(locale, 'card.kcoinValue', {
                        amount: (economy?.balance ?? 0).toLocaleString(locale)
                    })
                },
                {
                    icon: 'clock',
                    label: t(locale, 'card.joined'),
                    value: guildMember?.joinedTimestamp ? timeAgo(guildMember.joinedTimestamp, locale) : '—'
                }
            ],
            percentile,
            roles,
            rolesLabel: t(locale, 'card.roles'),
            footer: guildMember?.joinedTimestamp ? `${t(locale, 'card.joined')} ${timeAgo(guildMember.joinedTimestamp, locale)} · ${t(locale, 'economy.wageredInline', {
                amount: money(economy?.totalWagered ?? 0, locale).replace(/\*\*/g, '')
            })}` : undefined
        });
        if (!attachment) {
            await interaction.editReply(profileCard({
                locale,
                displayName: target.displayName,
                handle: target.username,
                avatarURL: target.displayAvatarURL({
                    size: 256
                }),
                balance: economy?.balance ?? 0,
                totalWagered: economy?.totalWagered ?? 0,
                totalWon: economy?.totalWon ?? 0,
                gamesPlayed: economy?.gamesPlayed ?? 0,
                dailyStreak: economy?.dailyStreak ?? 0,
                level: {
                    ...level
                },
                roles: roles.map((role)=>`@${role}`),
                joinedAt: guildMember?.joinedTimestamp ?? undefined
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
