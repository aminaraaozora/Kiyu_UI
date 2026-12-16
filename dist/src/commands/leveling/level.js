import { SlashCommandBuilder } from 'discord.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { levelCard } from '../../ui/cards.js';
import { fetchAvatarBuffer, renderRankAttachment } from '../../ui/rankImage.js';
import { resolveSlots } from '../../ui/emojiSlots.js';
import { viewingLine } from '../../ui/viewingLine.js';
import { getConfig } from '../../db/repositories/guildConfigRepo.js';
import { getCardBackground } from '../../db/repositories/cardBackgroundRepo.js';
import { timeAgo } from '../../ui/timeAgo.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
const ACCENT = `#${Colors.leveling.toString(16).padStart(6, '0')}`;
export default {
    data: new SlashCommandBuilder().setName('level').setDescription('Thẻ cấp độ: level, hạng, XP và tiến độ').addUserOption((o)=>o.setName('user').setDescription('Thành viên cần xem')),
    aliases: [
        'r',
        'rank',
        'lvl'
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
        // Everything below is independent, so one round trip each runs in parallel.
        const [info, config, avatar, serverIcon, savedBackground, banner] = await Promise.all([
            rankInfo(guildId, target.id),
            getConfig(guildId),
            fetchAvatarBuffer(avatarUrl),
            fetchAvatarBuffer(iconUrl),
            getCardBackground(target.id, 'level'),
            bannerUrl ? fetchAvatarBuffer(bannerUrl) : Promise.resolve(null)
        ]);
        const badges = await resolveSlots(config.emojiSlots);
        const header = viewingLine(locale, 'level', target.displayName, info.level);
        // Draw while the header travels: the member sees an answer at once, and the render
        // overlaps the round trip instead of following it.
        const rendering = renderRankAttachment({
            // Server nickname, not the guild name: "Tich cuc 5k/1 ngay" style.
            displayName: guildMember?.displayName ?? target.displayName,
            handle: target.username,
            avatar,
            serverIcon,
            serverName: interaction.guild?.name,
            background: savedBackground ?? banner,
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
            variant: 'level',
            badges
        });
        await interaction.editReply({
            content: header,
            allowedMentions: {
                parse: []
            }
        });
        const attachment = await rendering;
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
            content: header,
            files: [
                attachment
            ]
        });
    }
};
