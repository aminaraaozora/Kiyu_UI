import { MediaGalleryBuilder, SlashCommandBuilder } from 'discord.js';
import { getMember } from '../../db/repositories/economyRepo.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { profileCard } from '../../ui/cards.js';
import { card, text } from '../../ui/cv2.js';
import { emo, money } from '../../ui/emoji.js';
import { fetchAvatarBuffer, renderRankAttachment } from '../../ui/rankImage.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
const ROLE_LIMIT = 4;
const ACCENT = `#${Colors.economy.toString(16).padStart(6, '0')}`;
export default {
    data: new SlashCommandBuilder().setName('profile').setDescription('Hồ sơ: cấp độ, kcoin, vai trò').addUserOption((o)=>o.setName('user').setDescription('Thành viên cần xem')),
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
        const total = interaction.guild?.memberCount ?? 0;
        const percentile = total > 0 && level.rank <= total ? Math.max(1, Math.ceil(level.rank / total * 100)) : undefined;
        const roles = guildMember ? [
            ...guildMember.roles.cache.values()
        ].filter((role)=>role.id !== guildMember.guild.id).sort((a, b)=>b.position - a.position).slice(0, ROLE_LIMIT).map((role)=>`<@&${role.id}>`) : [];
        const attachment = await renderRankAttachment({
            displayName: target.displayName,
            handle: target.username,
            avatar: await fetchAvatarBuffer(target.displayAvatarURL({
                extension: 'png',
                size: 256
            })),
            level: level.level,
            rank: level.rank,
            intoLevel: level.intoLevel,
            needed: level.needed,
            barLabel: t(locale, 'level.barLabel'),
            caption: t(locale, 'level.toNext', {
                xp: Math.max(0, level.needed - level.intoLevel).toLocaleString(locale),
                level: level.level + 1
            }),
            pill: t(locale, 'profile.balancePill', {
                amount: (member?.economy.balance ?? 0).toLocaleString(locale)
            }),
            accent: ACCENT
        });
        if (attachment) {
            await interaction.editReply({
                files: [
                    attachment
                ],
                ...card({
                    title: `${emo('money_bag')} ${t(locale, 'profile.title')}`,
                    titleSize: 'h3',
                    color: Colors.economy,
                    extra: [
                        new MediaGalleryBuilder().addItems({
                            media: {
                                url: 'attachment://rank.png'
                            }
                        }),
                        text([
                            `**${t(locale, 'profile.activity')}**`,
                            [
                                t(locale, 'economy.gamesInline', {
                                    n: (member?.economy.gamesPlayed ?? 0).toLocaleString(locale)
                                }),
                                t(locale, 'economy.streakInline', {
                                    n: String(member?.economy.dailyStreak ?? 0)
                                }),
                                t(locale, 'economy.wageredInline', {
                                    amount: money(member?.economy.totalWagered ?? 0, locale)
                                })
                            ].join(' · '),
                            ...roles.length > 0 ? [
                                '',
                                `**${t(locale, 'profile.roles')}** ${roles.join(' ')}`
                            ] : []
                        ].join('\n'))
                    ],
                    footer: guildMember?.joinedTimestamp ? t(locale, 'profile.joined', {
                        ts: `<t:${Math.floor(guildMember.joinedTimestamp / 1000)}:R>`
                    }) : undefined
                })
            });
            return;
        }
        await interaction.editReply(profileCard({
            locale,
            displayName: target.displayName,
            handle: target.username,
            avatarURL: target.displayAvatarURL({
                size: 256
            }),
            balance: member?.economy.balance ?? 0,
            totalWagered: member?.economy.totalWagered ?? 0,
            totalWon: member?.economy.totalWon ?? 0,
            gamesPlayed: member?.economy.gamesPlayed ?? 0,
            dailyStreak: member?.economy.dailyStreak ?? 0,
            level: {
                ...level,
                percentile
            },
            roles,
            joinedAt: guildMember?.joinedTimestamp ?? undefined
        }));
    }
};
