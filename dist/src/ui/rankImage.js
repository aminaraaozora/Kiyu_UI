import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AttachmentBuilder } from 'discord.js';
import { logger } from '../core/logger.js';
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
const WIDTH = 1040;
const HEIGHT = 660;
const CARD = {
    x: 20,
    y: 20,
    w: 960,
    h: 560,
    r: 34
};
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
const FONT_FAMILY = 'Be Vietnam Pro';
const INK = '#16122a';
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
/** Small vector glyphs, drawn because emoji fonts are not available on every host. */ function drawIcon(ctx, icon, cx, cy, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    switch(icon){
        case 'xp':
            for(let i = 0; i < 8; i += 1){
                const angle = Math.PI / 4 * i - Math.PI / 2;
                const radius = i % 2 === 0 ? 9 : 4;
                const x = cx + Math.cos(angle) * radius;
                const y = cy + Math.sin(angle) * radius;
                if (i === 0) ctx.moveTo(x, y);
                else ctx.lineTo(x, y);
            }
            ctx.closePath();
            ctx.fill();
            break;
        case 'chat':
            ctx.roundRect?.(cx - 9, cy - 7, 18, 13, 4);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx - 4, cy + 6);
            ctx.lineTo(cx - 7, cy + 10);
            ctx.lineTo(cx + 1, cy + 6);
            ctx.stroke();
            break;
        case 'coin':
            ctx.arc(cx, cy, 8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(cx, cy, 3, 0, Math.PI * 2);
            ctx.fill();
            break;
        case 'game':
            ctx.roundRect?.(cx - 8, cy - 8, 16, 16, 4);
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
                ctx.arc(cx + dx, cy + dy, 1.6, 0, Math.PI * 2);
                ctx.fill();
            }
            break;
        case 'clock':
            ctx.arc(cx, cy, 8, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(cx, cy - 4);
            ctx.lineTo(cx, cy);
            ctx.lineTo(cx + 4, cy + 2);
            ctx.stroke();
            break;
        case 'shield':
            ctx.moveTo(cx, cy - 9);
            ctx.lineTo(cx + 8, cy - 5);
            ctx.lineTo(cx + 8, cy + 2);
            ctx.quadraticCurveTo(cx, cy + 10, cx, cy + 10);
            ctx.quadraticCurveTo(cx, cy + 10, cx - 8, cy + 2);
            ctx.lineTo(cx - 8, cy - 5);
            ctx.closePath();
            ctx.stroke();
            break;
    }
    ctx.restore();
}
function pillText(ctx, text) {
    ctx.font = `600 20px "${FONT_FAMILY}"`;
    return ctx.measureText(text).width + 36;
}
function drawPill(ctx, x, y, text) {
    const w = pillText(ctx, text);
    fillRounded(ctx, x, y, w, 40, 20, 'rgba(255, 255, 255, 0.18)');
    ctx.font = `600 20px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 18, y + 21);
}
export async function renderRankCard(input) {
    const canvasModule = await loadCanvas();
    if (!canvasModule) throw new Error('canvas-unavailable');
    const { createCanvas, loadImage } = canvasModule;
    ensureFonts(canvasModule.GlobalFonts);
    const canvas = createCanvas(WIDTH, HEIGHT);
    const ctx = canvas.getContext('2d');
    // Stacked cards behind the main one, the way the reference profiles fan out.
    fillRounded(ctx, CARD.x + 40, CARD.y + 56, CARD.w, CARD.h, CARD.r, hexToRgba(input.accent, 0.14));
    fillRounded(ctx, CARD.x + 20, CARD.y + 28, CARD.w, CARD.h, CARD.r, hexToRgba(input.accent, 0.3));
    roundedRect(ctx, CARD.x, CARD.y, CARD.w, CARD.h, CARD.r);
    ctx.save();
    ctx.clip();
    const base = ctx.createLinearGradient(CARD.x, CARD.y, CARD.x + CARD.w, CARD.y + CARD.h);
    base.addColorStop(0, '#12101f');
    base.addColorStop(0.55, hexToRgba(input.accent, 0.55));
    base.addColorStop(1, hexToRgba(input.accent, 0.92));
    ctx.fillStyle = base;
    ctx.fillRect(CARD.x, CARD.y, CARD.w, CARD.h);
    if (input.background) {
        try {
            const bg = await loadImage(input.background);
            ctx.globalAlpha = 0.55;
            ctx.drawImage(bg, CARD.x, CARD.y, CARD.w, CARD.h);
            ctx.globalAlpha = 1;
        } catch  {
        // Bad background: keep the gradient.
        }
    }
    const glow = ctx.createRadialGradient(CARD.x + 860, CARD.y + 60, 10, CARD.x + 860, CARD.y + 60, 460);
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(CARD.x, CARD.y, CARD.w, CARD.h);
    ctx.beginPath();
    ctx.moveTo(CARD.x + CARD.w * 0.62, CARD.y);
    ctx.lineTo(CARD.x + CARD.w, CARD.y);
    ctx.lineTo(CARD.x + CARD.w, CARD.y + CARD.h);
    ctx.lineTo(CARD.x + CARD.w * 0.82, CARD.y + CARD.h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    // Keeps white text readable on bright accents such as the economy gold.
    ctx.fillStyle = 'rgba(12, 10, 22, 0.26)';
    ctx.fillRect(CARD.x, CARD.y, CARD.w, CARD.h);
    ctx.restore();
    // Avatar: rounded square with a white frame, like the reference cards.
    const avatarSize = 190;
    const avatarX = CARD.x + 46;
    const avatarY = CARD.y + 62;
    const avatarRadius = 34;
    fillRounded(ctx, avatarX - 6, avatarY - 6, avatarSize + 12, avatarSize + 12, avatarRadius + 6, 'rgba(255, 255, 255, 0.92)');
    if (input.avatar) {
        try {
            const image = await loadImage(input.avatar);
            ctx.save();
            roundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius);
            ctx.clip();
            ctx.drawImage(image, avatarX, avatarY, avatarSize, avatarSize);
            ctx.restore();
        } catch  {
            fillRounded(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius, hexToRgba('#ffffff', 0.18));
        }
    } else {
        fillRounded(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius, hexToRgba('#ffffff', 0.18));
        ctx.font = `800 78px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(input.displayName.slice(0, 1).toUpperCase(), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 4);
    }
    const pillWidth = pillText(ctx, input.pill);
    drawPill(ctx, avatarX + avatarSize / 2 - pillWidth / 2, avatarY + avatarSize + 24, input.pill);
    const left = CARD.x + 282;
    const right = CARD.x + CARD.w - 40;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 62px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`lvl ${input.level}`, left, CARD.y + 106);
    ctx.textAlign = 'right';
    ctx.font = `800 46px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillText(`#${input.rank}`, right, CARD.y + 100);
    if (input.percentile !== undefined) {
        ctx.font = `600 17px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.66)';
        ctx.fillText(`top ${input.percentile}%`, right, CARD.y + 130);
    }
    ctx.textAlign = 'left';
    ctx.font = `700 34px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncate(ctx, input.displayName, 470), left, CARD.y + 158);
    ctx.font = `500 22px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fillText(truncate(ctx, `@${input.handle}`, 470), left, CARD.y + 190);
    // XP bar with the little `xp` chip on the left, numbers centred.
    const barX = left;
    const barY = CARD.y + 214;
    const barW = 520;
    const barH = 30;
    fillRounded(ctx, barX, barY, barW, barH, barH / 2, 'rgba(255, 255, 255, 0.24)');
    const ratio = input.needed > 0 ? Math.min(1, Math.max(0, input.intoLevel / input.needed)) : 0;
    if (ratio > 0) {
        const fill = ctx.createLinearGradient(barX, barY, barX + barW, barY);
        fill.addColorStop(0, '#ffffff');
        fill.addColorStop(1, 'rgba(255, 255, 255, 0.86)');
        fillRounded(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2, '#ffffff');
        ctx.save();
        roundedRect(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2);
        ctx.clip();
        ctx.fillStyle = fill;
        ctx.fillRect(barX, barY, barW, barH);
        ctx.restore();
    }
    fillRounded(ctx, barX + 4, barY + 4, 44, barH - 8, (barH - 8) / 2, hexToRgba(INK, 0.12));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 15px "${FONT_FAMILY}"`;
    ctx.fillStyle = INK;
    ctx.fillText('xp', barX + 17, barY + barH / 2 + 1);
    ctx.textAlign = 'center';
    ctx.font = `700 18px "${FONT_FAMILY}"`;
    ctx.fillStyle = INK;
    ctx.fillText(`${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`, barX + barW / 2 + 24, barY + barH / 2 + 1);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 19px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillText(truncate(ctx, input.barLabel, 260), barX, barY + barH + 30);
    ctx.textAlign = 'right';
    ctx.font = `500 17px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fillText(truncate(ctx, input.caption, 340), barX + barW, barY + barH + 30);
    const dividerY = CARD.y + 300;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(CARD.x + 46, dividerY);
    ctx.lineTo(right, dividerY);
    ctx.stroke();
    // Stat rows on the left, role chips on the right.
    const rowStart = dividerY + 50;
    const rowGap = 48;
    input.rows.slice(0, 4).forEach((row, index)=>{
        const y = rowStart + index * rowGap;
        fillRounded(ctx, CARD.x + 46, y - 19, 34, 34, 17, 'rgba(255, 255, 255, 0.16)');
        drawIcon(ctx, row.icon, CARD.x + 63, y - 2, '#ffffff');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 19px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
        ctx.fillText(truncate(ctx, row.label, 190), CARD.x + 92, y);
        ctx.textAlign = 'right';
        ctx.font = `700 20px "${FONT_FAMILY}"`;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(truncate(ctx, row.value, 170), CARD.x + 470, y);
    });
    if (input.roles && input.roles.length > 0) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `600 17px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillText(input.rolesLabel ?? 'roles', CARD.x + 540, dividerY + 26);
        input.roles.slice(0, 3).forEach((role, index)=>{
            const y = dividerY + 42 + index * 42;
            ctx.font = `600 17px "${FONT_FAMILY}"`;
            const label = truncate(ctx, role, 300);
            const w = Math.min(380, ctx.measureText(label).width + 34);
            fillRounded(ctx, CARD.x + 540, y, w, 32, 16, 'rgba(255, 255, 255, 0.16)');
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(label, CARD.x + 557, y + 17);
        });
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 16px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillText('Kiyu UI', right, CARD.y + CARD.h - 26);
    if (input.footer) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.font = `500 16px "${FONT_FAMILY}"`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
        ctx.fillText(truncate(ctx, input.footer, 420), CARD.x + 46, CARD.y + CARD.h - 26);
    }
    return canvas.encode('png');
}
/** Avatar bytes for the canvas; `null` when the CDN is unreachable or slow. */ export async function fetchAvatarBuffer(url) {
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
            name: 'rank.png'
        });
    } catch (err) {
        logger.warn({
            err
        }, 'rank image render failed, falling back to the text card');
        return null;
    }
}
