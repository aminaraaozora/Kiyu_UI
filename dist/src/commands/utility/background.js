import { AttachmentBuilder, SlashCommandBuilder } from 'discord.js';
import { card } from '../../ui/cv2.js';
import { emo } from '../../ui/emoji.js';
import { normalizeBackground } from '../../ui/rankImage.js';
import { Colors } from '../../ui/theme.js';
import { t } from '../../core/i18n.js';
import { localeOf } from '../../core/cmdHelpers.js';
import { clearCardBackground, setCardBackground } from '../../db/repositories/cardBackgroundRepo.js';
const MAX_BYTES = 8 * 1024 * 1024;
/** Level card is 2:1, profile card is 1:1; anything further off gets a warning. */ const TARGET = {
    level: {
        width: 1600,
        height: 800
    },
    profile: {
        width: 1200,
        height: 1200
    }
};
const TOLERANCE = 0.12;
/** The CDN answers `application/octet-stream` for some files, so sniff the header too. */ function looksLikeImage(buffer) {
    const png = buffer.subarray(1, 4).toString() === 'PNG';
    const jpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
    const gif = buffer.subarray(0, 3).toString() === 'GIF';
    const webp = buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP';
    return png || jpeg || gif || webp;
}
async function download(url) {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('bad-protocol');
    const res = await fetch(parsed, {
        signal: AbortSignal.timeout(8000),
        headers: {
            'user-agent': 'KiyuUI/1.0 (+discord bot)'
        }
    });
    if (!res.ok) throw new Error(`http-${res.status}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    if (buffer.byteLength > MAX_BYTES) throw new Error('too-large');
    const type = res.headers.get('content-type') ?? '';
    if (!type.startsWith('image/') && !looksLikeImage(buffer)) throw new Error('not-an-image');
    return buffer;
}
/** PNG/JPEG/GIF header sizes, enough to warn about a mismatch before cropping. */ function imageSize(buffer) {
    if (buffer.subarray(1, 4).toString() === 'PNG') {
        return {
            width: buffer.readUInt32BE(16),
            height: buffer.readUInt32BE(20)
        };
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
        let offset = 2;
        while(offset + 9 < buffer.length){
            if (buffer[offset] !== 0xff) {
                offset += 1;
                continue;
            }
            const marker = buffer[offset + 1];
            const length = buffer.readUInt16BE(offset + 2);
            if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
                return {
                    height: buffer.readUInt16BE(offset + 5),
                    width: buffer.readUInt16BE(offset + 7)
                };
            }
            offset += 2 + length;
        }
    }
    return null;
}
export default {
    data: new SlashCommandBuilder().setName('background').setDescription('Đặt ảnh nền riêng cho card /level (2:1) và /profile (1:1)').addAttachmentOption((o)=>o.setName('file').setDescription('Ảnh đính kèm (png/jpg/webp)')).addStringOption((o)=>o.setName('url').setDescription('Hoặc link ảnh (http/https)')).addStringOption((o)=>o.setName('card').setDescription('Áp cho card nào (mặc định cả hai)').addChoices({
            name: 'level (2:1)',
            value: 'level'
        }, {
            name: 'profile (1:1)',
            value: 'profile'
        }, {
            name: 'cả hai',
            value: 'both'
        })).addBooleanOption((o)=>o.setName('reset').setDescription('Xoá ảnh nền đã đặt')),
    aliases: [
        'bg',
        'wall'
    ],
    async execute (interaction) {
        await interaction.deferReply();
        const locale = await localeOf(interaction);
        const reset = interaction.options.getBoolean('reset') ?? false;
        const file = interaction.options.getAttachment('file');
        const url = interaction.options.getString('url');
        const choice = interaction.options.getString('card') ?? 'both';
        const slots = choice === 'both' ? [
            'level',
            'profile'
        ] : [
            choice
        ];
        const title = `${emo('star')} ${t(locale, 'utility.background.title')}`;
        if (reset) {
            const removed = await clearCardBackground(interaction.user.id, choice === 'both' ? undefined : slots[0]);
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
            if (file?.contentType && !file.contentType.startsWith('image/')) throw new Error('not-an-image');
            const source = file?.url ?? url;
            const raw = await download(source);
            const size = imageSize(raw);
            const lines = [];
            let preview = null;
            for (const slot of slots){
                const target = TARGET[slot];
                const image = await normalizeBackground(raw, target.width, target.height);
                await setCardBackground(interaction.user.id, slot, image);
                preview = image;
                lines.push(t(locale, 'utility.background.saved', {
                    card: slot,
                    width: target.width,
                    height: target.height
                }));
                if (size && size.width > 0 && size.height > 0) {
                    const actual = size.width / size.height;
                    const wanted = target.width / target.height;
                    if (Math.abs(actual - wanted) / wanted > TOLERANCE) {
                        lines.push(t(locale, 'utility.background.ratio', {
                            card: slot,
                            width: size.width,
                            height: size.height,
                            actual: actual.toFixed(2),
                            wanted: wanted.toFixed(2)
                        }));
                    }
                }
            }
            await interaction.editReply({
                ...card({
                    title,
                    color: Colors.leveling,
                    lines
                }),
                files: preview ? [
                    new AttachmentBuilder(preview, {
                        name: 'background.png'
                    })
                ] : []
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
