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

export interface RankImageInput {
  displayName: string;
  handle: string;
  avatar?: Buffer | null;
  level: number;
  rank: number;
  intoLevel: number;
  needed: number;
  /** Right-hand side of the bar, e.g. `Còn 42,337 XP` or `Next Role: Big Small`. */
  caption: string;
  /** Left-hand label under the bar. */
  barLabel: string;
  /** Extra pill under the avatar, e.g. kcoin balance. */
  pill?: string;
  accent: string;
  background?: Buffer | null;
}

const WIDTH = 960;
const HEIGHT = 300;
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
const FONT_FAMILY = 'Be Vietnam Pro';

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

function roundedRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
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

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function truncate(ctx: SKRSContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) out = out.slice(0, -1);
  return `${out}…`;
}

function pill(ctx: SKRSContext2D, x: number, y: number, text: string, accent: string): number {
  ctx.font = `600 20px "${FONT_FAMILY}"`;
  const padX = 18;
  const w = ctx.measureText(text).width + padX * 2;
  fillRounded(ctx, x, y, w, 40, 20, hexToRgba('#ffffff', 0.18));
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + padX, y + 21);
  return w;
}

export async function renderRankCard(input: RankImageInput): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  const { createCanvas, loadImage } = canvasModule;
  ensureFonts(canvasModule.GlobalFonts);
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');

  // Card body: accent gradient with a lighter diagonal sweep, clipped to the rounded corners.
  roundedRect(ctx, 0, 0, WIDTH, HEIGHT, 34);
  ctx.save();
  ctx.clip();
  const base = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  base.addColorStop(0, '#141024');
  base.addColorStop(1, hexToRgba(input.accent, 0.85));
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  if (input.background) {
    try {
      const bg = await loadImage(input.background);
      ctx.globalAlpha = 0.35;
      ctx.drawImage(bg, 0, 0, WIDTH, HEIGHT);
      ctx.globalAlpha = 1;
    } catch {
      // Bad background: keep the gradient.
    }
  }

  ctx.beginPath();
  ctx.moveTo(WIDTH * 0.55, 0);
  ctx.lineTo(WIDTH, 0);
  ctx.lineTo(WIDTH, HEIGHT);
  ctx.lineTo(WIDTH * 0.78, HEIGHT);
  ctx.closePath();
  ctx.fillStyle = hexToRgba('#ffffff', 0.05);
  ctx.fill();
  ctx.restore();

  // Avatar with a white ring, or the first letter of the name when the fetch failed.
  const cx = 118;
  const cy = 132;
  const radius = 74;
  if (input.avatar) {
    try {
      const image = await loadImage(input.avatar);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(image, cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.restore();
    } catch {
      // Fall through to the placeholder below.
    }
  } else {
    fillRounded(ctx, cx - radius, cy - radius, radius * 2, radius * 2, radius, hexToRgba('#ffffff', 0.16));
  }
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 6;
  ctx.stroke();

  if (input.pill) {
    ctx.font = `600 20px "${FONT_FAMILY}"`;
    const pillWidth = ctx.measureText(input.pill).width + 36;
    pill(ctx, cx - pillWidth / 2, cy + radius + 24, input.pill, input.accent);
  }

  // Headline block.
  const left = 232;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  ctx.font = `800 52px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`lvl ${input.level}`, left, 78);

  ctx.font = `700 34px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(truncate(ctx, input.displayName, 420), left, 126);

  ctx.font = `500 22px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(truncate(ctx, `@${input.handle}`, 420), left, 158);

  // Rank, right aligned like the reference cards.
  ctx.textAlign = 'right';
  ctx.font = `800 44px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`#${input.rank}`, WIDTH - 44, 78);

  // XP bar.
  const barX = left;
  const barY = 186;
  const barW = 540;
  const barH = 28;
  fillRounded(ctx, barX, barY, barW, barH, barH / 2, 'rgba(255, 255, 255, 0.22)');
  const ratio = input.needed > 0 ? Math.min(1, Math.max(0, input.intoLevel / input.needed)) : 0;
  if (ratio > 0) {
    const fill = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    fill.addColorStop(0, hexToRgba(input.accent, 0.95));
    fill.addColorStop(1, 'rgba(255, 255, 255, 0.92)');
    fillRounded(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2, '#ffffff');
    roundedRect(ctx, barX, barY, Math.max(barH, barW * ratio), barH, barH / 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 18px "${FONT_FAMILY}"`;
  ctx.fillStyle = '#1b1430';
  ctx.fillText(
    `${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`,
    barX + barW / 2,
    barY + barH / 2 + 1,
  );

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `600 20px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillText(input.barLabel, barX, barY + barH + 30);

  ctx.textAlign = 'right';
  ctx.font = `500 18px "${FONT_FAMILY}"`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fillText(truncate(ctx, input.caption, 420), barX + barW, barY + barH + 30);

  return canvas.encode('png');
}

/** Avatar bytes for the canvas; `null` when the CDN is unreachable or slow. */
export async function fetchAvatarBuffer(url: string): Promise<Buffer | null> {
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
    return new AttachmentBuilder(png, { name: 'rank.png' });
  } catch (err) {
    logger.warn({ err }, 'rank image render failed, falling back to the text card');
    return null;
  }
}
