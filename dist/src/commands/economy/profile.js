import { SlashCommandBuilder } from 'discord.js';
import { getMember } from '../../db/repositories/economyRepo.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { profileCard } from '../../ui/cards.js';
import { fetchAvatarBuffer, renderRankAttachment } from '../../ui/rankImage.js';
import { resolveSlots } from '../../ui/emojiSlots.js';
import { viewingLine } from '../../ui/viewingLine.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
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
        'pr',
        'pf'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const guildId = gid(interaction);
        const locale = await localeOf(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const guildMember = interaction.options.getMember('user') ?? interaction.member;
        const avatarUrl = target.displayAvatarURL({
            extension: 'png',
            size: 256
        });
        const bannerUrl = target.banner ? target.bannerURL({
            size: 1024
        }) ?? '' : '';
        const iconUrl = interaction.guild?.iconURL?.({
            extension: 'png',
            size: 256
        }) ?? '';
        const [member, level, config, avatar, serverIcon, savedBackground, banner] = await Promise.all([
            getMember(guildId, target.id),
            rankInfo(guildId, target.id),
            getConfig(guildId),
            fetchAvatarBuffer(avatarUrl),
            fetchAvatarBuffer(iconUrl),
            getCardBackground(target.id, 'profile'),
            bannerUrl ? fetchAvatarBuffer(bannerUrl) : Promise.resolve(null)
        ]);
        const badges = await resolveSlots(config.emojiSlots);
        const economy = member?.economy;
        const roles = guildMember ? [
            ...guildMember.roles.cache.values()
        ].filter((role)=>role.id !== guildMember.guild.id).sort((a, b)=>b.position - a.position).slice(0, ROLE_LIMIT).map((role)=>role.name) : [];
        const header = viewingLine(locale, 'profile', target.displayName, level.level);
        // Draw while the header travels: the member sees an answer at once, and the render
        // overlaps the round trip instead of following it.
        const rendering = renderRankAttachment({
            displayName: target.displayName,
            handle: target.username,
            avatar,
            serverIcon,
            serverName: interaction.guild?.name,
            background: savedBackground ?? banner,
            variant: 'profile',
            bio: member?.bio ?? '',
            bioLabel: t(locale, 'card.about'),
            badges,
            level: level.level,
            rank: level.rank,
            intoLevel: level.intoLevel,
            needed: level.needed,
            pill: t(locale, 'card.activityValue', {
                games: (economy?.gamesPlayed ?? 0).toLocaleString(locale),
                streak: String(economy?.dailyStreak ?? 0)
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
                }
            ],
            roles,
            rolesLabel: t(locale, 'card.roles'),
            footer: guildMember?.joinedTimestamp ? `${t(locale, 'card.joined')} ${timeAgo(guildMember.joinedTimestamp, locale)} · ${t(locale, 'card.wagered', {
                amount: (economy?.totalWagered ?? 0).toLocaleString(locale)
            })}` : undefined
        });
        await interaction.editReply({
            content: header,
            allowedMentions: {
                parse: []
            }
        });
        const attachment = await rendering;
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
            content: header,
            files: [
                attachment
            ]
        });
    }
};
