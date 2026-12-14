import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AttachmentBuilder } from 'discord.js';
import type { SKRSContext2D } from '@napi-rs/canvas';
import { logger } from '../core/logger.js';

type CanvasModule = typeof import('@napi-rs/canvas');

let canvasModule: Promise<CanvasModule | null> | null = null;

/**
 * Native Skia bindings are optional on hosts that never ran `npm install`.
 * Loading them lazily keeps a missing package from taking the whole bot down.
 */
function loadCanvas(): Promise<CanvasModule | null> {
  canvasModule ??= import('@napi-rs/canvas').catch((err: unknown) => {
    logger.warn({ err }, '@napi-rs/canvas unavailable, falling back to text cards');
    return null;
  });
  return canvasModule;
}

export type StatIcon = 'xp' | 'chat' | 'coin' | 'game' | 'clock' | 'shield';

export interface StatRow {
  icon: StatIcon;
  label: string;
  value: string;
}

export interface RankImageInput {
  displayName: string;
  handle: string;
  avatar?: Buffer | null;
  /** Custom 16:9 art from `/background`, falling back to the member banner. */
  background?: Buffer | null;
  level: number;
  rank: number;
  intoLevel: number;
  needed: number;
  pill: string;
  barLabel: string;
  caption: string;
  accent: string;
  rows: StatRow[];
  percentile?: number;
  roles?: string[];
  rolesLabel?: string;
  footer?: string;
  /** Small pill on the art side, mirroring the `+449 rep` badge in the reference art. */
  repPill?: string;
  /** Custom emoji PNGs drawn as a badge row. */
  badges?: Buffer[];
}

const WIDTH = 1200;
const HEIGHT = 760;
const CARD_W = 980;
const CARD_H = 560;
const CARD_R = 34;
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
const FONT_FAMILY = 'Be Vietnam Pro';
const INK = '#16122a';

const BACK_ONE = { angle: -12, dx: -72, dy: 26 };
const BACK_TWO = { angle: -18, dx: -132, dy: 52 };
const MAIN = { angle: -6, dx: 0, dy: 0 };

let fontsReady = false;

function ensureFonts(fonts: CanvasModule['GlobalFonts']): void {
  if (fontsReady) return;
  fontsReady = true;
  try {
    for (const file of readdirSync(FONT_DIR)) {
      if (file.endsWith('.ttf')) fonts.registerFromPath(resolve(FONT_DIR, file), FONT_FAMILY);
    }
  } catch {
    // No vendored font: the platform default still renders, just without the brand look.
  }
}

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function roundedRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillRounded(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function truncate(ctx: SKRSContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

/** Vector glyphs, used for the stat rows because emoji fonts are not guaranteed. */
function drawIcon(ctx: SKRSContext2D, icon: StatIcon, cx: number, cy: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  switch (icon) {
    case 'xp':
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI / 4) * i - Math.PI / 2;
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
        [-3, -3],
        [3, -3],
        [-3, 3],
        [3, 3],
      ] as const) {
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

function drawPill(ctx: SKRSContext2D, x: number, y: number, text: string, height = 36): number {
  ctx.font = `600 17px "${FONT_FAMILY}"`;
  const width = ctx.measureText(text).width + 30;
  fillRounded(ctx, x, y, width, height, height / 2, 'rgba(255, 255, 255, 0.22)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 15, y + height / 2 + 1);
  return width;
}

/** `cover` crop: fills the target box without distorting the art. */
function drawCover(
  ctx: SKRSContext2D,
  image: { width: number; height: number },
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / image.width, h / image.height);
  const dw = image.width * scale;
  const dh = image.height * scale;
  ctx.drawImage(image as never, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

function rotated(ctx: SKRSContext2D, angle: number, dx: number, dy: number, paint: () => void): void {
  ctx.save();
  ctx.translate(WIDTH / 2 + dx, HEIGHT / 2 + dy);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.translate(-CARD_W / 2, -CARD_H / 2);
  paint();
  ctx.restore();
}

export async function renderRankCard(input: RankImageInput): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  const { createCanvas, loadImage } = canvasModule;
  ensureFonts(canvasModule.GlobalFonts);

  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');

  const art = input.background ? await loadImage(input.background).catch(() => null) : null;
  const avatar = input.avatar ? await loadImage(input.avatar).catch(() => null) : null;
  const badges = await Promise.all(
    (input.badges ?? []).slice(0, 8).map((buffer) => loadImage(buffer).catch(() => null)),
  );

  const secondary = input.accent.toLowerCase() === '#f0b429' ? '#7c3aed' : '#f0b429';

  // Two cards fanned out behind the main one, like the reference art.
  rotated(ctx, BACK_TWO.angle, BACK_TWO.dx, BACK_TWO.dy, () => {
    fillRounded(ctx, 0, 0, CARD_W, CARD_H, CARD_R, hexToRgba(secondary, 0.92));
  });
  rotated(ctx, BACK_ONE.angle, BACK_ONE.dx, BACK_ONE.dy, () => {
    fillRounded(ctx, 0, 0, CARD_W, CARD_H, CARD_R, hexToRgba(input.accent, 0.92));
  });

  rotated(ctx, MAIN.angle, MAIN.dx, MAIN.dy, () => {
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

    const shade = ctx.createLinearGradient(0, 0, CARD_W, 0);
    shade.addColorStop(0, 'rgba(8, 6, 16, 0.92)');
    shade.addColorStop(0.5, 'rgba(8, 6, 16, 0.62)');
    shade.addColorStop(1, 'rgba(8, 6, 16, 0.3)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, CARD_W, CARD_H);
    ctx.restore();

    // Left panel holds every number; the art stays visible on the right.
    fillRounded(ctx, 14, 14, 520, CARD_H - 28, 30, 'rgba(10, 8, 20, 0.52)');
    roundedRect(ctx, 14, 14, 520, CARD_H - 28, 30);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `800 48px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`lvl ${input.level}`, 44, 80);

    ctx.textAlign = 'right';
    ctx.font = `800 42px "${FONT_FAMILY}"`;
    ctx.fillText(`#${input.rank}`, 950, 76);
    if (input.percentile !== undefined) {
      ctx.font = `600 15px "${FONT_FAMILY}"`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.fillText(`top ${input.percentile}%`, 950, 102);
    }

    // Avatar: rounded square with the white frame from the reference.
    const avatarSize = 108;
    fillRounded(ctx, 39, 91, avatarSize + 10, avatarSize + 10, 31, 'rgba(255, 255, 255, 0.94)');
    if (avatar) {
      ctx.save();
      roundedRect(ctx, 44, 96, avatarSize, avatarSize, 26);
      ctx.clip();
      drawCover(ctx, avatar, 44, 96, avatarSize, avatarSize);
      ctx.restore();
    } else {
      fillRounded(ctx, 44, 96, avatarSize, avatarSize, 26, hexToRgba('#ffffff', 0.2));
      ctx.font = `800 46px "${FONT_FAMILY}"`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(input.displayName.slice(0, 1).toUpperCase(), 98, 152);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 27px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncate(ctx, input.displayName, 300), 172, 136);

    ctx.font = `500 17px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.fillText(truncate(ctx, `@${input.handle}`, 300), 172, 162);

    const barX = 172;
    const barY = 176;
    const barW = 330;
    const barH = 20;
    fillRounded(ctx, barX, barY, barW, barH, barH / 2, 'rgba(255, 255, 255, 0.62)');
    const ratio = input.needed > 0 ? Math.min(1, Math.max(0, input.intoLevel / input.needed)) : 0;
    if (ratio > 0) {
      fillRounded(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2, '#ffffff');
    }
    fillRounded(ctx, barX + 3, barY + 3, 32, barH - 6, (barH - 6) / 2, hexToRgba(INK, 0.14));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 11px "${FONT_FAMILY}"`;
    ctx.fillStyle = INK;
    ctx.fillText('xp', barX + 12, barY + barH / 2 + 1);

    ctx.textAlign = 'center';
    ctx.font = `700 12px "${FONT_FAMILY}"`;
    ctx.fillText(
      `${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`,
      barX + barW / 2 + 18,
      barY + barH / 2 + 1,
    );

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 15px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(truncate(ctx, input.barLabel, 200), barX, 214);

    ctx.textAlign = 'right';
    ctx.font = `500 13px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillText(truncate(ctx, input.caption, 230), 502, 214);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.beginPath();
    ctx.moveTo(44, 236);
    ctx.lineTo(502, 236);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    input.rows.slice(0, 4).forEach((row, index) => {
      const y = 276 + index * 42;
      fillRounded(ctx, 44, y - 16, 32, 32, 16, 'rgba(255, 255, 255, 0.16)');
      drawIcon(ctx, row.icon, 60, y, '#ffffff');
      ctx.textAlign = 'left';
      ctx.font = `600 17px "${FONT_FAMILY}"`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
      ctx.fillText(truncate(ctx, row.label, 170), 86, y + 1);
      ctx.textAlign = 'right';
      ctx.font = `700 17px "${FONT_FAMILY}"`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(truncate(ctx, row.value, 190), 502, y + 1);
    });

    drawPill(ctx, 44, CARD_H - 92, input.pill);

    if (input.footer) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `500 14px "${FONT_FAMILY}"`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
      ctx.fillText(truncate(ctx, input.footer, 460), 44, CARD_H - 30);
    }

    if (input.repPill) {
      ctx.font = `600 17px "${FONT_FAMILY}"`;
      const width = ctx.measureText(input.repPill).width + 30;
      drawPill(ctx, 950 - width, 300, input.repPill, 36);
    }

    if (input.roles && input.roles.length > 0) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = `600 14px "${FONT_FAMILY}"`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.fillText(input.rolesLabel ?? 'roles', 556, 340);

      input.roles.slice(0, 3).forEach((role, index) => {
        const y = 350 + index * 34;
        ctx.font = `600 14px "${FONT_FAMILY}"`;
        const label = truncate(ctx, role, 300);
        const width = Math.min(400, ctx.measureText(label).width + 26);
        fillRounded(ctx, 556, y, width, 28, 14, 'rgba(255, 255, 255, 0.18)');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, 569, y + 15);
      });
    }

    const drawn = badges.filter((image): image is NonNullable<typeof image> => image !== null);
    if (drawn.length > 0) {
      const size = 36;
      const gap = 10;
      const startX = 556;
      drawn.forEach((image, index) => {
        ctx.drawImage(image as never, startX + index * (size + gap), CARD_H - 64, size, size);
      });
    }
  });

  return canvas.encode('png');
}

/** Crop any image to a 16:9 canvas so `/background` art never stretches on the card. */
export async function normalizeBackground(buffer: Buffer, width = 1600): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  const { createCanvas, loadImage } = canvasModule;
  const image = await loadImage(buffer);
  const height = Math.round((width * 9) / 16);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  drawCover(ctx, image, 0, 0, width, height);
  return canvas.encode('png');
}

/** Avatar or background bytes; `null` when the CDN is unreachable or slow. */
export async function fetchAvatarBuffer(url: string): Promise<Buffer | null> {
  if (!url) return null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/**
 * Render the card as a PNG attachment. Returns `null` when the native canvas module
 * cannot load on this host, so callers can fall back to the text card.
 */
export async function renderRankAttachment(input: RankImageInput): Promise<AttachmentBuilder | null> {
  try {
    const png = await renderRankCard(input);
    return new AttachmentBuilder(png, { name: 'profile.png' });
  } catch (err) {
    logger.warn({ err }, 'rank image render failed, falling back to the text card');
    return null;
  }
}
