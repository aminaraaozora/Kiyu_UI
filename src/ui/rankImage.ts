import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AttachmentBuilder } from 'discord.js';
import type { SKRSContext2D } from '@napi-rs/canvas';
import { logger } from '../core/logger.js';
import { plain } from './plainText.js';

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
  roles?: string[];
  rolesLabel?: string;
  footer?: string;
  /** Custom emoji PNGs drawn as a badge row. */
  badges?: Buffer[];
  /** Guild icon shown in front of the name. */
  badge?: Buffer | null;
}

const WIDTH = 1280;
const HEIGHT = 720;
const CARD_R = 28;
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
const FONT_FAMILY = 'Be Vietnam Pro';
const INK = '#1b1730';
const MARGIN = 44;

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
  ctx.lineWidth = 2;
  ctx.beginPath();
  switch (icon) {
    case 'xp':
      for (let i = 0; i < 8; i += 1) {
        const angle = (Math.PI / 4) * i - Math.PI / 2;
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
      roundedRect(ctx, cx - 9, cy - 7.5, 18, 13.5, 4.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy + 6);
      ctx.lineTo(cx - 7.5, cy + 10);
      ctx.lineTo(cx + 1, cy + 6);
      ctx.stroke();
      break;
    case 'coin':
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'game':
      roundedRect(ctx, cx - 8.5, cy - 8.5, 17, 17, 4.5);
      ctx.stroke();
      for (const [dx, dy] of [
        [-3.5, -3.5],
        [3.5, -3.5],
        [-3.5, 3.5],
        [3.5, 3.5],
      ] as const) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'clock':
      ctx.arc(cx, cy, 8.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 4.2);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + 4.2, cy + 2);
      ctx.stroke();
      break;
    case 'shield':
      ctx.moveTo(cx, cy - 9.5);
      ctx.lineTo(cx + 8.5, cy - 5);
      ctx.lineTo(cx + 8.5, cy + 2);
      ctx.quadraticCurveTo(cx, cy + 10.5, cx, cy + 10.5);
      ctx.quadraticCurveTo(cx, cy + 10.5, cx - 8.5, cy + 2);
      ctx.lineTo(cx - 8.5, cy - 5);
      ctx.closePath();
      ctx.stroke();
      break;
  }
  ctx.restore();
}

function drawPill(ctx: SKRSContext2D, x: number, y: number, text: string, height = 40): number {
  ctx.font = `600 18px "${FONT_FAMILY}"`;
  const width = ctx.measureText(text).width + 34;
  fillRounded(ctx, x, y, width, height, height / 2, 'rgba(255, 255, 255, 0.28)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 17, y + height / 2 + 1);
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

export async function renderRankCard(input: RankImageInput): Promise<Buffer> {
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
  const roles = (input.roles ?? []).map(plain).filter((role) => role.length > 0);
  const rows = input.rows.map((row) => ({ ...row, label: plain(row.label), value: plain(row.value) }));

  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');

  const art = input.background ? await loadImage(input.background).catch(() => null) : null;
  const avatar = input.avatar ? await loadImage(input.avatar).catch(() => null) : null;
  const guildBadge = input.badge ? await loadImage(input.badge).catch(() => null) : null;
  const badges = await Promise.all(
    (input.badges ?? []).slice(0, 8).map((buffer) => loadImage(buffer).catch(() => null)),
  );

  roundedRect(ctx, 0, 0, WIDTH, HEIGHT, CARD_R);
  ctx.save();
  ctx.clip();

  if (art) {
    drawCover(ctx, art, 0, 0, WIDTH, HEIGHT);
  } else {
    const base = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    base.addColorStop(0, '#14111f');
    base.addColorStop(0.6, hexToRgba(input.accent, 0.75));
    base.addColorStop(1, hexToRgba(input.accent, 0.95));
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  // Soft scrim: dark behind the numbers on the left, art still readable on the right.
  const scrim = ctx.createLinearGradient(0, 0, WIDTH * 0.85, 0);
  scrim.addColorStop(0, 'rgba(7, 6, 14, 0.9)');
  scrim.addColorStop(0.55, 'rgba(7, 6, 14, 0.66)');
  scrim.addColorStop(0.85, 'rgba(7, 6, 14, 0.28)');
  scrim.addColorStop(1, 'rgba(7, 6, 14, 0.12)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const top = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  top.addColorStop(0, 'rgba(7, 6, 14, 0.42)');
  top.addColorStop(0.55, 'rgba(7, 6, 14, 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 44px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`lvl ${input.level}`, MARGIN, 84);

  ctx.textAlign = 'right';
  ctx.font = `800 44px "${FONT_FAMILY}"`;
  ctx.fillText(`#${input.rank}`, WIDTH - MARGIN, 84);

  // Avatar: rounded square with the white frame from the reference.
  const avatarSize = 150;
  const avatarX = MARGIN;
  const avatarY = 118;
  fillRounded(ctx, avatarX - 6, avatarY - 6, avatarSize + 12, avatarSize + 12, 34, 'rgba(255, 255, 255, 0.95)');
  if (avatar) {
    ctx.save();
    roundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 28);
    ctx.clip();
    drawCover(ctx, avatar, avatarX, avatarY, avatarSize, avatarSize);
    ctx.restore();
  } else {
    fillRounded(ctx, avatarX, avatarY, avatarSize, avatarSize, 28, hexToRgba('#ffffff', 0.2));
    ctx.font = `800 62px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName.slice(0, 1).toUpperCase(), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 4);
  }

  drawPill(ctx, avatarX, avatarY + avatarSize + 20, pill);

  const columnX = avatarX + avatarSize + 38;
  const columnRight = WIDTH - MARGIN;

  // Guild badge, mirroring the server icon Tatsu puts in front of the name.
  let nameX = columnX;
  if (guildBadge) {
    const badgeSize = 42;
    ctx.save();
    roundedRect(ctx, columnX, 118, badgeSize, badgeSize, 12);
    ctx.clip();
    drawCover(ctx, guildBadge, columnX, 118, badgeSize, badgeSize);
    ctx.restore();
    nameX = columnX + badgeSize + 16;
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 34px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(truncate(ctx, displayName, columnRight - nameX - 220), nameX, 158);

  ctx.font = `500 18px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(truncate(ctx, `@${handle}`, columnRight - nameX - 220), nameX, 190);

  const barX = columnX;
  const barY = 212;
  const barW = columnRight - columnX;
  const barH = 36;
  fillRounded(ctx, barX, barY, barW, barH, barH / 2, 'rgba(255, 255, 255, 0.55)');
  const ratio = input.needed > 0 ? Math.min(1, Math.max(0, input.intoLevel / input.needed)) : 0;
  if (ratio > 0) {
    fillRounded(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2, '#ffffff');
  }
  fillRounded(ctx, barX + 6, barY + 6, 48, barH - 12, (barH - 12) / 2, hexToRgba(INK, 0.16));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 15px "${FONT_FAMILY}"`;
  ctx.fillStyle = INK;
  ctx.fillText('xp', barX + 19, barY + barH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.font = `700 19px "${FONT_FAMILY}"`;
  ctx.fillText(
    `${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`,
    barX + barW - 22,
    barY + barH / 2 + 1,
  );

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 19px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillText(truncate(ctx, barLabel, 320), barX, 288);

  ctx.textAlign = 'right';
  ctx.font = `500 17px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillText(truncate(ctx, caption, 460), barX + barW, 288);

  ctx.textBaseline = 'middle';
  rows.slice(0, 4).forEach((row, index) => {
    const y = 344 + index * 48;
    fillRounded(ctx, barX, y - 17, 34, 34, 17, 'rgba(255, 255, 255, 0.15)');
    drawIcon(ctx, row.icon, barX + 17, y, '#ffffff');
    ctx.textAlign = 'left';
    ctx.font = `600 19px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.fillText(truncate(ctx, row.label, 200), barX + 50, y + 1);
    ctx.textAlign = 'right';
    ctx.font = `700 19px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncate(ctx, row.value, 240), 820, y + 1);
  });

  if (roles.length > 0) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 15px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillText(input.rolesLabel ?? 'roles', 860, 344);

    roles.slice(0, 3).forEach((role, index) => {
      const y = 356 + index * 38;
      ctx.font = `600 15px "${FONT_FAMILY}"`;
      const label = truncate(ctx, role, 300);
      const w = ctx.measureText(label).width + 28;
      fillRounded(ctx, 860, y, w, 30, 15, 'rgba(255, 255, 255, 0.17)');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, 874, y + 16);
    });
  }

  const drawn = badges.filter((image): image is NonNullable<typeof image> => image !== null);
  if (drawn.length > 0) {
    const size = 52;
    const gap = 12;
    const total = drawn.length * (size + gap) - gap;
    const startX = columnRight - total;
    drawn.forEach((image, index) => {
      ctx.drawImage(image as never, startX + index * (size + gap), 600, size, size);
    });
  }

  if (footer) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `500 15px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillText(truncate(ctx, footer, 640), MARGIN, 690);
  }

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
