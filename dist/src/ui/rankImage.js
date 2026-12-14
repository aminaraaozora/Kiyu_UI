import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AttachmentBuilder } from 'discord.js';
import { logger } from '../core/logger.js';
import { plain } from './plainText.js';
let canvasModule = null;
/**
 * Native Skia bindings are optional on hosts that never ran `npm install`.
 * Loading them lazily keeps a missing package from taking the whole bot down.
 */ function loadCanvas() {
    canvasModule ??= import('@napi-rs/canvas').catch((err)=>{
        logger.warn({
            err
        }, '@napi-rs/canvas unavailable, falling back to text cards');
        return null;
    });
    return canvasModule;
}
const CARD_W = 960;
const CARD_H = 540;
const CARD_R = 32;
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
const FONT_FAMILY = 'Be Vietnam Pro';
const INK = '#16122a';
/** Colours of the two cards tucked behind the level card, straight from the reference. */ const BEHIND = [
    '#f0b429',
    '#2f6df6'
];
let fontsReady = false;
function ensureFonts(fonts) {
    if (fontsReady) return;
    fontsReady = true;
    try {
        for (const file of readdirSync(FONT_DIR)){
            if (file.endsWith('.ttf')) fonts.registerFromPath(resolve(FONT_DIR, file), FONT_FAMILY);
        }
    } catch  {
    // No vendored font: the platform default still renders, just without the brand look.
    }
}
function hexToRgba(hex, alpha) {
    const value = hex.replace('#', '');
    const r = parseInt(value.slice(0, 2), 16);
    const g = parseInt(value.slice(2, 4), 16);
    const b = parseInt(value.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
function roundedRect(ctx, x, y, w, h, r) {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}
function fillRounded(ctx, x, y, w, h, r, fill) {
    roundedRect(ctx, x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
}
function truncate(ctx, text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let out = text;
    while(out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth)out = out.slice(0, -1);
    return `${out}…`;
}
/** Vector glyphs, used for the stat rows because emoji fonts are not guaranteed. */ function drawIcon(ctx, icon, cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    switch(icon){
        case 'xp':
            for(let i = 0; i < 8; i += 1){
                const angle = Math.PI / 4 * i - Math.PI / 2;
                const radius = i % 2 === 0 ? 8 : 3.6;
                const x = cx + Math.cos(angle) * radius;
                const y = cy + Math.sin(angle) * radius;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            break;
        case 'chat':
            roundedRect(ctx, cx - 8, cy - 6.5, 16, 12, 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - 3.5, cy + 5.5);
            ctx.lineTo(cx - 6.5, cy + 9);
            ctx.lineTo(cx + 1, cy + 5.5);
            ctx.stroke();
            break;
        case 'coin':
            ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, 2.8, 0, Math.PI * 2);
            ctx.fill();
            break;
        case 'game':
            roundedRect(ctx, cx - 7.5, cy - 7.5, 15, 15, 4);
            ctx.stroke();
            for (const [dx, dy] of [
                [
                    -3,
                    -3
                ],
                [
                    3,
                    -3
                ],
                [
                    -3,
                    3
                ],
                [
                    3,
                    3
                ]
            ]){
                ctx.beginPath();
                ctx.arc(cx + dx, cy + dy, 1.5, 0, Math.PI * 2);
                ctx.fill();
            }
            break;
        case 'clock':
            ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, cy - 3.8);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx + 3.8, cy + 1.8);
            ctx.stroke();
            break;
        case 'shield':
            ctx.moveTo(cx, cy - 8.5);
            ctx.lineTo(cx + 7.5, cy - 4.5);
            ctx.lineTo(cx + 7.5, cy + 2);
            ctx.quadraticCurveTo(cx, cy + 9.5, cx, cy + 9.5);
            ctx.quadraticCurveTo(cx, cy + 9.5, cx - 7.5, cy + 2);
            ctx.lineTo(cx - 7.5, cy - 4.5);
            ctx.closePath();
            ctx.stroke();
            break;
    }
    ctx.restore();
}
function drawPill(ctx, x, y, text, height = 34) {
    ctx.font = `600 16px "${FONT_FAMILY}"`;
    const width = ctx.measureText(text).width + 28;
    fillRounded(ctx, x, y, width, height, height / 2, 'rgba(255, 255, 255, 0.2)');
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 14, y + height / 2 + 1);
    return width;
}
/** `cover` crop: fills the target box without distorting the art. */ function drawCover(ctx, image, x, y, w, h) {
    const scale = Math.max(w / image.width, h / image.height);
    const dw = image.width * scale;
    const dh = image.height * scale;
    ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}
export async function renderRankCard(input) {
    const canvasModule = await loadCanvas();
    if (!canvasModule) throw new Error('canvas-unavailable');
    const { createCanvas, loadImage } = canvasModule;
    ensureFonts(canvasModule.GlobalFonts);
    const displayName = plain(input.displayName) || input.displayName;
    const handle = plain(input.handle);
    const pill = plain(input.pill);
    const barLabel = plain(input.barLabel);
    const caption = plain(input.caption);
    const footer = input.footer ? plain(input.footer) : undefined;
    const repPill = input.repPill ? plain(input.repPill) : undefined;
    const roles = (input.roles ?? []).map(plain).filter((role)=>role.length > 0);
    const rows = input.rows.map((row)=>({
            ...row,
            label: plain(row.label),
            value: plain(row.value)
        }));
    const stacked = input.variant !== 'profile';
    const width = stacked ? CARD_W + 160 : CARD_W + 40;
    const height = stacked ? CARD_H + 140 : CARD_H + 40;
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    const art = input.background ? await loadImage(input.background).catch(()=>null) : null;
    const avatar = input.avatar ? await loadImage(input.avatar).catch(()=>null) : null;
    const badges = await Promise.all((input.badges ?? []).slice(0, 8).map((buffer)=>loadImage(buffer).catch(()=>null)));
    const paintCard = ()=>{
        roundedRect(ctx, 0, 0, CARD_W, CARD_H, CARD_R);
        ctx.save();
        ctx.clip();
        if (art) {
            drawCover(ctx, art, 0, 0, CARD_W, CARD_H);
        } else {
            const base = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
            base.addColorStop(0, '#14111f');
            base.addColorStop(0.6, hexToRgba(input.accent, 0.75));
            base.addColorStop(1, hexToRgba(input.accent, 0.95));
            ctx.fillStyle = base;
            ctx.fillRect(0, 0, CARD_W, CARD_H);
        }
        // Soft scrim instead of a panel box, so the art stays visible behind the numbers.
        const scrim = ctx.createLinearGradient(0, 0, CARD_W * 0.9, 0);
        scrim.addColorStop(0, 'rgba(7, 6, 14, 0.92)');
        scrim.addColorStop(0.55, 'rgba(7, 6, 14, 0.72)');
        scrim.addColorStop(0.8, 'rgba(7, 6, 14, 0.3)');
        scrim.addColorStop(1, 'rgba(7, 6, 14, 0.12)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, CARD_W, CARD_H);
        const top = ctx.createLinearGradient(0, 0, 0, CARD_H);
        top.addColorStop(0, 'rgba(7, 6, 14, 0.45)');
        top.addColorStop(0.5, 'rgba(7, 6, 14, 0)');
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, CARD_W, CARD_H);
        ctx.restore();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `800 44px "${FONT_FAMILY}"`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`lvl ${input.level}`, 40, 74);
        ctx.textAlign = 'right';
        ctx.font = `800 40px "${FONT_FAMILY}"`;
        ctx.fillText(`#${input.rank}`, CARD_W - 40, 70);
        // Avatar: rounded square with the white frame from the reference.
        const avatarSize = 132;
        const avatarX = 40;
        const avatarY = 96;
        fillRounded(ctx, avatarX - 5, avatarY - 5, avatarSize + 10, avatarSize + 10, 32, 'rgba(255, 255, 255, 0.95)');
        if (avatar) {
            ctx.save();
            roundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 27);
            ctx.clip();
            drawCover(ctx, avatar, avatarX, avatarY, avatarSize, avatarSize);
            ctx.restore();
        } else {
            fillRounded(ctx, avatarX, avatarY, avatarSize, avatarSize, 27, hexToRgba('#ffffff', 0.2));
            ctx.font = `800 54px "${FONT_FAMILY}"`;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(displayName.slice(0, 1).toUpperCase(), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 4);
        }
        drawPill(ctx, avatarX, avatarY + avatarSize + 18, pill);
        const columnX = 204;
        const columnRight = CARD_W - 40;
        const barW = 600;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `700 28px "${FONT_FAMILY}"`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(truncate(ctx, displayName, 420), columnX, 132);
        ctx.font = `500 16px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.fillText(truncate(ctx, `@${handle}`, 420), columnX, 160);
        const barY = 176;
        const barH = 26;
        fillRounded(ctx, columnX, barY, barW, barH, barH / 2, 'rgba(255, 255, 255, 0.55)');
        const ratio = input.needed > 0 ? Math.min(1, Math.max(0, input.intoLevel / input.needed)) : 0;
        if (ratio > 0) {
            fillRounded(ctx, columnX, barY, Math.max(barH, barW * ratio), barH, barH / 2, '#ffffff');
        }
        fillRounded(ctx, columnX + 4, barY + 4, 34, barH - 8, (barH - 8) / 2, hexToRgba(INK, 0.14));
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `700 11px "${FONT_FAMILY}"`;
        ctx.fillStyle = INK;
        ctx.fillText('xp', columnX + 13, barY + barH / 2 + 1);
        ctx.textAlign = 'right';
        ctx.font = `700 14px "${FONT_FAMILY}"`;
        ctx.fillStyle = INK;
        ctx.fillText(`${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`, columnX + barW - 14, barY + barH / 2 + 1);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `600 15px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillText(truncate(ctx, barLabel, 220), columnX, 224);
        ctx.textAlign = 'right';
        ctx.font = `500 13px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
        ctx.fillText(truncate(ctx, caption, 240), columnX + barW, 224);
        ctx.textBaseline = 'middle';
        rows.slice(0, 4).forEach((row, index)=>{
            const y = 266 + index * 40;
            fillRounded(ctx, columnX, y - 15, 30, 30, 15, 'rgba(255, 255, 255, 0.14)');
            drawIcon(ctx, row.icon, columnX + 15, y, '#ffffff');
            ctx.textAlign = 'left';
            ctx.font = `600 16px "${FONT_FAMILY}"`;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.74)';
            ctx.fillText(truncate(ctx, row.label, 150), columnX + 42, y + 1);
            ctx.textAlign = 'right';
            ctx.font = `700 16px "${FONT_FAMILY}"`;
            ctx.fillStyle = '#ffffff';
            ctx.fillText(truncate(ctx, row.value, 190), columnX + 330, y + 1);
        });
        if (repPill) {
            ctx.font = `600 16px "${FONT_FAMILY}"`;
            const pillW = ctx.measureText(repPill).width + 28;
            drawPill(ctx, columnRight - pillW, 258, repPill, 34);
        }
        if (roles.length > 0) {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.font = `600 13px "${FONT_FAMILY}"`;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
            ctx.fillText(input.rolesLabel ?? 'roles', columnRight - 300, 320);
            roles.slice(0, 3).forEach((role, index)=>{
                const y = 330 + index * 32;
                ctx.font = `600 13px "${FONT_FAMILY}"`;
                const label = truncate(ctx, role, 240);
                const w = ctx.measureText(label).width + 24;
                fillRounded(ctx, columnRight - 300, y, w, 26, 13, 'rgba(255, 255, 255, 0.16)');
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillStyle = '#ffffff';
                ctx.fillText(label, columnRight - 288, y + 14);
            });
        }
        const drawn = badges.filter((image)=>image !== null);
        if (drawn.length > 0) {
            const size = 34;
            const gap = 9;
            const startX = columnX;
            drawn.forEach((image, index)=>{
                ctx.drawImage(image, startX + index * (size + gap), CARD_H - 104, size, size);
            });
        }
        if (footer) {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
            ctx.font = `500 13px "${FONT_FAMILY}"`;
            ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
            ctx.fillText(truncate(ctx, footer, 520), columnX, CARD_H - 26);
        }
    };
    if (!stacked) {
        ctx.save();
        ctx.translate(20, 20);
        paintCard();
        ctx.restore();
        return canvas.encode('png');
    }
    const centerX = width / 2;
    const centerY = height / 2;
    const behind = [
        {
            angle: -9,
            dx: 62,
            dy: 86,
            color: BEHIND[1]
        },
        {
            angle: -6,
            dx: 32,
            dy: 44,
            color: BEHIND[0]
        }
    ];
    for (const layer of behind){
        ctx.save();
        ctx.translate(centerX + layer.dx, centerY + layer.dy);
        ctx.rotate(layer.angle * Math.PI / 180);
        fillRounded(ctx, -CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R, layer.color);
        ctx.restore();
    }
    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(-3 * Math.PI / 180);
    ctx.translate(-CARD_W / 2, -CARD_H / 2);
    paintCard();
    ctx.restore();
    return canvas.encode('png');
}
/** Crop any image to a 16:9 canvas so `/background` art never stretches on the card. */ export async function normalizeBackground(buffer, width = 1600) {
    const canvasModule = await loadCanvas();
    if (!canvasModule) throw new Error('canvas-unavailable');
    const { createCanvas, loadImage } = canvasModule;
    const image = await loadImage(buffer);
    const height = Math.round(width * 9 / 16);
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    drawCover(ctx, image, 0, 0, width, height);
    return canvas.encode('png');
}
/** Avatar or background bytes; `null` when the CDN is unreachable or slow. */ export async function fetchAvatarBuffer(url) {
    if (!url) return null;
    try {
        const res = await fetch(url, {
            signal: AbortSignal.timeout(5000)
        });
        if (!res.ok) return null;
        return Buffer.from(await res.arrayBuffer());
    } catch  {
        return null;
    }
}
/**
 * Render the card as a PNG attachment. Returns `null` when the native canvas module
 * cannot load on this host, so callers can fall back to the text card.
 */ export async function renderRankAttachment(input) {
    try {
        const png = await renderRankCard(input);
        return new AttachmentBuilder(png, {
            name: 'profile.png'
        });
    } catch (err) {
        logger.warn({
            err
        }, 'rank image render failed, falling back to the text card');
        return null;
    }
}
