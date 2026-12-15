import { SlashCommandBuilder } from 'discord.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { gid, localeOf } from '../../core/cmdHelpers.js';
import { getMember, setBio } from '../../db/repositories/economyRepo.js';
import { sanitizeUserText } from '../../ui/sanitize.js';
const BIO_LIMIT = 160;
export default {
    data: new SlashCommandBuilder().setName('bio').setDescription('Tiểu sử hiện trên card /profile').addStringOption((o)=>o.setName('text').setDescription(`Nội dung tiểu sử (tối đa ${BIO_LIMIT} ký tự)`).setMaxLength(BIO_LIMIT)).addUserOption((o)=>o.setName('user').setDescription('Xem tiểu sử của người khác')).addBooleanOption((o)=>o.setName('clear').setDescription('Xoá tiểu sử đã đặt')),
    aliases: [
        'ab',
        'abt',
        'me'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const guildId = gid(interaction);
        const target = interaction.options.getUser('user') ?? interaction.user;
        const text = interaction.options.getString('text');
        const clear = interaction.options.getBoolean('clear') ?? false;
        const title = `${emo('star')} ${t(locale, 'utility.bio.title')}`;
        if (target.id !== interaction.user.id && (text || clear)) {
            await interaction.editReply(card({
                title,
                color: Colors.error,
                lines: [
                    t(locale, 'utility.bio.selfOnly')
                ]
            }));
            return;
        }
        if (clear) {
            await setBio(guildId, target.id, '');
            await interaction.editReply(card({
                title,
                color: Colors.economy,
                lines: [
                    t(locale, 'utility.bio.cleared')
                ]
            }));
            return;
        }
        if (text) {
            await setBio(guildId, target.id, sanitizeUserText(text, BIO_LIMIT));
            await interaction.editReply(card({
                title,
                color: Colors.economy,
                lines: [
                    t(locale, 'utility.bio.saved'),
                    `> ${sanitizeUserText(text, BIO_LIMIT)}`
                ]
            }));
            return;
        }
        const member = await getMember(guildId, target.id);
        const bio = member?.bio?.trim();
        await interaction.editReply(card({
            title,
            color: Colors.economy,
            lines: [
                t(locale, 'utility.bio.current', {
                    user: `<@${target.id}>`
                }),
                bio ? `> ${bio}` : t(locale, 'utility.bio.empty')
            ]
        }));
    }
};
