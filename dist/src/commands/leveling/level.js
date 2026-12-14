import { MediaGalleryBuilder, SlashCommandBuilder } from 'discord.js';
import { rankInfo } from '../../services/leveling/levelingService.js';
import { levelCard } from '../../ui/cards.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { fetchAvatarBuffer, renderRankAttachment } from '../../ui/rankImage.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
const ACCENT = `#${Colors.leveling.toString(16).padStart(6, '0')}`;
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
        const info = await rankInfo(guildId, target.id);
        const total = interaction.guild?.memberCount ?? 0;
        const percentile = total > 0 && info.rank <= total ? Math.max(1, Math.ceil(info.rank / total * 100)) : undefined;
        const attachment = await renderRankAttachment({
            displayName: target.displayName,
            handle: target.username,
            avatar: await fetchAvatarBuffer(target.displayAvatarURL({
                extension: 'png',
                size: 256
            })),
            level: info.level,
            rank: info.rank,
            intoLevel: info.intoLevel,
            needed: info.needed,
            barLabel: t(locale, 'level.barLabel'),
            caption: t(locale, 'level.toNext', {
                xp: Math.max(0, info.needed - info.intoLevel).toLocaleString(locale),
                level: info.level + 1
            }),
            pill: t(locale, 'level.messagesPill', {
                n: info.messages.toLocaleString(locale)
            }),
            accent: ACCENT
        });
        if (!attachment) {
            await interaction.editReply(levelCard({
                locale,
                displayName: target.displayName,
                handle: target.username,
                avatarURL: target.displayAvatarURL({
                    size: 256
                }),
                percentile,
                ...info
            }));
            return;
        }
        await interaction.editReply({
            files: [
                attachment
            ],
            ...card({
                title: `${emo('trophy')} ${t(locale, 'level.card.title')}`,
                titleSize: 'h3',
                color: Colors.leveling,
                extra: [
                    new MediaGalleryBuilder().addItems({
                        media: {
                            url: 'attachment://rank.png'
                        }
                    })
                ],
                footer: percentile ? t(locale, 'level.percentile', {
                    percent: percentile
                }) : t(locale, 'level.card.footer', {
                    xp: info.xp.toLocaleString(locale)
                })
            })
        });
    }
};
