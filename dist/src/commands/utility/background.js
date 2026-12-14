import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { normalizeBackground } from '../../ui/rankImage.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { clearCardBackground, setCardBackground } from '../../db/repositories/cardBackgroundRepo.js';
const MAX_BYTES = 8 * 1024 * 1024;
async function download(url) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('bad-protocol');
    const res = await fetch(parsed, {
        signal: AbortSignal.timeout(8000)
    });
    if (!res.ok) throw new Error(`http-${res.status}`);
    const type = res.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) throw new Error('not-an-image');
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength > MAX_BYTES) throw new Error('too-large');
    return buffer;
}
export default {
    data: new SlashCommandBuilder().setName('background').setDescription('Đặt ảnh nền cho card /level và /profile (tự cắt 16:9)').addAttachmentOption((o)=>o.setName('file').setDescription('Ảnh đính kèm (png/jpg/webp)')).addStringOption((o)=>o.setName('url').setDescription('Hoặc link ảnh (http/https)')).addBooleanOption((o)=>o.setName('reset').setDescription('Xoá ảnh nền đã đặt')),
    aliases: [
        'bg'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const reset = interaction.options.getBoolean('reset') ?? false;
        const file = interaction.options.getAttachment('file');
        const url = interaction.options.getString('url');
        const title = `${emo('star')} ${t(locale, 'utility.background.title')}`;
        if (reset) {
            const removed = await clearCardBackground(interaction.user.id);
            await interaction.editReply(card({
                title,
                color: Colors.leveling,
                lines: [
                    t(locale, removed ? 'utility.background.cleared' : 'utility.background.none')
                ]
            }));
            return;
        }
        if (!file && !url) {
            await interaction.editReply(card({
                title,
                color: Colors.leveling,
                lines: [
                    t(locale, 'utility.background.usage')
                ]
            }));
            return;
        }
        try {
            if (file && file.contentType && !file.contentType.startsWith('image/')) throw new Error('not-an-image');
            const source = file?.url ?? url;
            const image = await normalizeBackground(await download(source));
            await setCardBackground(interaction.user.id, image, source);
            await interaction.editReply({
                ...card({
                    title,
                    color: Colors.leveling,
                    lines: [
                        t(locale, 'utility.background.saved')
                    ]
                }),
                files: [
                    new AttachmentBuilder(image, {
                        name: 'background.png'
                    })
                ]
            });
        } catch (err) {
            const reason = err instanceof Error ? err.message : 'unknown';
            await interaction.editReply(card({
                title,
                color: Colors.error,
                lines: [
                    t(locale, 'utility.background.failed', {
                        reason
                    })
                ]
            }));
        }
    }
};
