import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AttachmentBuilder } from 'discord.js';
import type { SKRSContext2D } from '@napi-rs/canvas';
import { logger } from '../core/logger.js';
import { plain } from './plainText.js';
import { drawLowPoly } from './lowPoly.js';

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
  /** `level` renders the wide card, `profile` the square one. */
  variant?: 'level' | 'profile';
}

const CARD_R = 28;
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
const FONT_FAMILY = 'Be Vietnam Pro';
const INK = '#1b1730';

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

interface CardMetrics {
  width: number;
  height: number;
  lvl: { x: number; y: number; size: number };
  rank: { x: number; y: number; size: number };
  avatar: { x: number; y: number; size: number; radius: number };
  badge: { x: number; y: number; size: number };
  name: { x: number; y: number; size: number };
  handle: { y: number; size: number };
  bar: { x: number; y: number; w: number; h: number };
  label: { y: number; size: number };
  caption: { size: number };
  row: { startY: number; gap: number; icon: number; labelSize: number; valueX: number };
  pillBesideBar: boolean;
  emoji: { x: number; y: number; size: number; gap: number; columns: number; align: 'left' | 'right' };
  footer: { x: number; y: number; size: number };
  margin: number;
}

const LEVEL_METRICS: CardMetrics = {
  width: 1024,
  height: 512,
  lvl: { x: 36, y: 66, size: 38 },
  rank: { x: 988, y: 66, size: 38 },
  avatar: { x: 36, y: 92, size: 132, radius: 26 },
  badge: { x: 198, y: 88, size: 38 },
  name: { x: 198, y: 130, size: 30 },
  handle: { y: 158, size: 16 },
  bar: { x: 198, y: 176, w: 790, h: 30 },
  label: { y: 238, size: 17 },
  caption: { size: 15 },
  row: { startY: 284, gap: 42, icon: 30, labelSize: 17, valueX: 700 },
  pillBesideBar: false,
  emoji: { x: 0, y: 430, size: 44, gap: 10, columns: 8, align: 'right' },
  footer: { x: 36, y: 486, size: 13 },
  margin: 36,
};

const PROFILE_METRICS: CardMetrics = {
  width: 600,
  height: 600,
  lvl: { x: 26, y: 62, size: 34 },
  rank: { x: 574, y: 60, size: 30 },
  avatar: { x: 26, y: 116, size: 104, radius: 22 },
  badge: { x: 148, y: 120, size: 34 },
  name: { x: 192, y: 166, size: 26 },
  handle: { y: 194, size: 15 },
  bar: { x: 26, y: 244, w: 288, h: 34 },
  label: { y: 306, size: 16 },
  caption: { size: 14 },
  row: { startY: 348, gap: 40, icon: 28, labelSize: 16, valueX: 300 },
  pillBesideBar: true,
  emoji: { x: 400, y: 340, size: 42, gap: 14, columns: 3, align: 'left' },
  footer: { x: 26, y: 580, size: 13 },
  margin: 26,
};

export async function renderRankCard(input: RankImageInput): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  const { createCanvas, loadImage } = canvasModule;
  ensureFonts(canvasModule.GlobalFonts);

  const m = input.variant === 'profile' ? PROFILE_METRICS : LEVEL_METRICS;
  const displayName = plain(input.displayName) || input.displayName;
  const handle = plain(input.handle);
  const pill = plain(input.pill);
  const barLabel = plain(input.barLabel);
  const caption = plain(input.caption);
  const footer = input.footer ? plain(input.footer) : undefined;
  const roles = (input.roles ?? []).map(plain).filter((role) => role.length > 0);
  const rows = input.rows.map((row) => ({ ...row, label: plain(row.label), value: plain(row.value) }));

  const canvas = createCanvas(m.width, m.height);
  const ctx = canvas.getContext('2d');

  const art = input.background ? await loadImage(input.background).catch(() => null) : null;
  const avatar = input.avatar ? await loadImage(input.avatar).catch(() => null) : null;
  const guildBadge = input.badge ? await loadImage(input.badge).catch(() => null) : null;
  // A right-aligned row takes one line; the square card stacks its badges in a grid.
  const badgeCap = m.emoji.align === 'right' ? m.emoji.columns : m.emoji.columns * 3;
  const badges = await Promise.all(
    (input.badges ?? []).slice(0, badgeCap).map((buffer) => loadImage(buffer).catch(() => null)),
  );

  roundedRect(ctx, 0, 0, m.width, m.height, CARD_R);
  ctx.save();
  ctx.clip();

  if (art) {
    drawCover(ctx, art, 0, 0, m.width, m.height);
  } else {
    drawLowPoly(ctx, m.width, m.height, input.accent, input.variant === 'profile' ? 23 : 11);
  }

  // Soft scrim: dark behind the numbers on the left, art still readable on the right.
  const scrim = ctx.createLinearGradient(0, 0, m.width * 0.85, 0);
  scrim.addColorStop(0, 'rgba(7, 6, 14, 0.88)');
  scrim.addColorStop(0.55, 'rgba(7, 6, 14, 0.64)');
  scrim.addColorStop(0.85, 'rgba(7, 6, 14, 0.26)');
  scrim.addColorStop(1, 'rgba(7, 6, 14, 0.1)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, m.width, m.height);

  const top = ctx.createLinearGradient(0, 0, 0, m.height);
  top.addColorStop(0, 'rgba(7, 6, 14, 0.4)');
  top.addColorStop(0.55, 'rgba(7, 6, 14, 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, m.width, m.height);
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 ${m.lvl.size}px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`lvl ${input.level}`, m.lvl.x, m.lvl.y);

  ctx.textAlign = 'right';
  ctx.font = `800 ${m.rank.size}px "${FONT_FAMILY}"`;
  ctx.fillText(`#${input.rank}`, m.rank.x, m.rank.y);

  // Avatar: rounded square with the white frame from the reference.
  const { x: avatarX, y: avatarY, size: avatarSize, radius: avatarRadius } = m.avatar;
  const border = 6;
  fillRounded(
    ctx,
    avatarX - border,
    avatarY - border,
    avatarSize + border * 2,
    avatarSize + border * 2,
    avatarRadius + border,
    'rgba(255, 255, 255, 0.95)',
  );
  if (avatar) {
    ctx.save();
    roundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius);
    ctx.clip();
    drawCover(ctx, avatar, avatarX, avatarY, avatarSize, avatarSize);
    ctx.restore();
  } else {
    fillRounded(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius, hexToRgba('#ffffff', 0.2));
    ctx.font = `800 ${Math.round(avatarSize * 0.42)}px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName.slice(0, 1).toUpperCase(), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 4);
  }

  if (!m.pillBesideBar) {
    drawPill(ctx, avatarX, avatarY + avatarSize + 16, pill, Math.round(avatarSize * 0.3));
  }

  if (guildBadge) {
    ctx.save();
    roundedRect(ctx, m.badge.x, m.badge.y, m.badge.size, m.badge.size, 12);
    ctx.clip();
    drawCover(ctx, guildBadge, m.badge.x, m.badge.y, m.badge.size, m.badge.size);
    ctx.restore();
  }

  const nameX = m.name.x + (guildBadge ? m.badge.size + 14 : 0);
  const nameRight = m.width - m.margin;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `700 ${m.name.size}px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(truncate(ctx, displayName, nameRight - nameX - 10), nameX, m.name.y);

  ctx.font = `500 ${m.handle.size}px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(truncate(ctx, `@${handle}`, nameRight - nameX - 10), nameX, m.handle.y);

  const { x: barX, y: barY, w: barW, h: barH } = m.bar;
  fillRounded(ctx, barX, barY, barW, barH, barH / 2, 'rgba(255, 255, 255, 0.55)');
  const ratio = input.needed > 0 ? Math.min(1, Math.max(0, input.intoLevel / input.needed)) : 0;
  if (ratio > 0) {
    fillRounded(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2, '#ffffff');
  }
  const chipW = Math.round(barH * 1.45);
  fillRounded(ctx, barX + 6, barY + 6, chipW, barH - 12, (barH - 12) / 2, hexToRgba(INK, 0.16));
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(barH * 0.42)}px "${FONT_FAMILY}"`;
  ctx.fillStyle = INK;
  ctx.fillText('xp', barX + 6 + Math.round(chipW * 0.34), barY + barH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.font = `700 ${Math.round(barH * 0.52)}px "${FONT_FAMILY}"`;
  ctx.fillText(
    `${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`,
    barX + barW - Math.round(barH * 0.55),
    barY + barH / 2 + 1,
  );

  if (m.pillBesideBar) {
    drawPill(ctx, barX + barW + 22, barY, pill, barH);
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 ${m.label.size}px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.fillText(truncate(ctx, barLabel, m.width * 0.32), barX, m.label.y);

  ctx.textAlign = 'right';
  ctx.font = `500 ${m.caption.size}px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillText(truncate(ctx, caption, m.width * 0.44), m.width - m.margin, m.label.y);

  ctx.textBaseline = 'middle';
  rows.slice(0, 4).forEach((row, index) => {
    const y = m.row.startY + index * m.row.gap;
    const iconR = m.row.icon / 2;
    fillRounded(ctx, barX, y - iconR, m.row.icon, m.row.icon, iconR, 'rgba(255, 255, 255, 0.15)');
    drawIcon(ctx, row.icon, barX + iconR, y, '#ffffff');
    ctx.textAlign = 'left';
    ctx.font = `600 ${m.row.labelSize}px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
    ctx.fillText(truncate(ctx, row.label, m.row.valueX - barX - m.row.icon - 30), barX + m.row.icon + 16, y + 1);
    ctx.textAlign = 'right';
    ctx.font = `700 ${m.row.labelSize}px "${FONT_FAMILY}"`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncate(ctx, row.value, 240), m.row.valueX, y + 1);
  });

  if (roles.length > 0 && input.variant !== 'profile') {
    const rolesX = m.width - m.margin - 320;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `600 15px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillText(input.rolesLabel ?? 'roles', rolesX, m.row.startY + 2);

    roles.slice(0, 3).forEach((role, index) => {
      const y = m.row.startY + 14 + index * 38;
      ctx.font = `600 15px "${FONT_FAMILY}"`;
      const label = truncate(ctx, role, 280);
      const w = ctx.measureText(label).width + 28;
      fillRounded(ctx, rolesX, y, w, 30, 15, 'rgba(255, 255, 255, 0.17)');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(label, rolesX + 14, y + 16);
    });
  }

  const drawn = badges.filter((image): image is NonNullable<typeof image> => image !== null);
  if (drawn.length > 0) {
    const { size, gap, columns, align } = m.emoji;
    const perRow = Math.min(columns, drawn.length);
    drawn.forEach((image, index) => {
      const col = index % perRow;
      const row = Math.floor(index / perRow);
      const offset = align === 'right' ? m.width - m.margin - (perRow * (size + gap) - gap) : m.emoji.x;
      ctx.drawImage(image as never, offset + col * (size + gap), m.emoji.y + row * (size + gap), size, size);
    });
  }

  if (footer) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `500 ${m.footer.size}px "${FONT_FAMILY}"`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillText(truncate(ctx, footer, m.width * 0.6), m.footer.x, m.footer.y);
  }

  return canvas.encode('png');
}

/** Crop art to the card ratio so `/background` images never stretch. */
export async function normalizeBackground(buffer: Buffer, width = 1600, height?: number): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  const { createCanvas, loadImage } = canvasModule;
  const image = await loadImage(buffer);
  const targetHeight = height ?? Math.round((width * 9) / 16);
  const canvas = createCanvas(width, targetHeight);
  const ctx = canvas.getContext('2d');
  drawCover(ctx, image, 0, 0, width, targetHeight);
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
