import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { AttachmentBuilder } from 'discord.js';
import * as gifencNamespace from 'gifenc';
import { encodeGif, type GifFrame } from './gifWriter.js';
import type { SKRSContext2D } from '@napi-rs/canvas';
import { logger } from '../core/logger.js';
import { drawLowPoly } from './lowPoly.js';
import { plain, verbatim } from './plainText.js';
import {
  drawRich,
  measureRich,
  richEmojiIds,
  splitRich,
  truncateRich,
  wrapRich,
} from './richText.js';
import { emojiImageById } from './emojiImages.js';

type CanvasModule = typeof import('@napi-rs/canvas');
type LoadedImage = Awaited<ReturnType<CanvasModule['loadImage']>>;

interface GifApi {
  quantize: (data: Uint8ClampedArray, maxColors: number, options?: { format?: 'rgb565' | 'rgb444' | 'rgba4444' }) => number[][];
  applyPalette: (data: Uint8ClampedArray, palette: number[][], format?: 'rgb565' | 'rgb444' | 'rgba4444') => Uint8Array;
}

/**
 * The ESM build exports named functions while the CJS build hides them behind a default
 * object, so pick whichever shape this loader handed us.
 */
function gifApi(): GifApi {
  const namespace = gifencNamespace as unknown as Record<string, unknown>;
  const fallback = (typeof namespace.default === 'object' ? namespace.default : {}) as Record<string, unknown>;
  const pick = (key: string) => (namespace[key] ?? fallback[key]) as never;
  return { quantize: pick('quantize'), applyPalette: pick('applyPalette') };
}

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
  /** Custom art from `/background`, falling back to the member banner. */
  background?: Buffer | null;
  /** Guild icon, drawn in the free area instead of a tiny badge before the name. */
  serverIcon?: Buffer | null;
  serverName?: string;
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
  /** Custom emoji PNGs drawn as a badge row or grid. */
  /** Emoji row: PNG bytes, or `{ glyph }` for a plain unicode emoji. */
  badges?: Badge[];
  /** `level` renders the wide card, `profile` the square one. */
  variant?: 'level' | 'profile';
  /** Hue offset in degrees for the rainbow bar; the animation steps this. */
  barPhase?: number;
  /** One or two lines of bio, shown on the square profile card. */
  bio?: string;
    bioLabel?: string;
}

const CARD_R = 28;
const FONT_DIR = resolve(process.cwd(), 'assets', 'fonts');
/**
 * Silkscreen gives the Minecraft look, Be Vietnam Pro covers Vietnamese diacritics and
 * Twemoji paints the emoji: Skia falls back per glyph, so one stack handles all three.
 */
const FONT_FAMILY = '"Kiyu Pixel", "Be Vietnam Pro", "Kiyu Emoji"';
const PIXEL_FONT = 'Kiyu Pixel';
const EMOJI_FONT = 'Kiyu Emoji';
/** Most of the table is a pure hue ramp, which is what keeps the bar from stepping. */
const RAINBOW_COLORS = 128;

/** Bayer 4x4, normalised to -0.5..0.5, used to dither the bar into the hue ramp. */
const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
].map((row) => row.map((value) => (value + 0.5) / 16 - 0.5));

/**
 * Ordered dithering on the bar only: neighbouring pixels pick slightly different ramp
 * entries, so the eye averages the leftover hue step away instead of seeing a band.
 */
function dither(
  data: Uint8ClampedArray,
  stride: number,
  rect: { left: number; top: number; width: number; height: number },
  originX = rect.left,
  originY = rect.top,
): void {
  const amplitude = 9;
  for (let y = 0; y < rect.height; y += 1) {
    for (let x = 0; x < rect.width; x += 1) {
      const offset = BAYER[(originY + y) % 4]![(originX + x) % 4]! * amplitude;
      const at = ((rect.top + y) * stride + rect.left + x) * 4;
      for (let channel = 0; channel < 3; channel += 1) {
        data[at + channel] = Math.max(0, Math.min(255, (data[at + channel] ?? 0) + offset));
      }
    }
  }
}

/** Evenly spaced hues at the bar's saturation and lightness, as `[r, g, b]` triples. */
function rainbowRamp(): number[][] {
  const ramp: number[][] = [];
  for (let i = 0; i < RAINBOW_COLORS; i += 1) {
    const h = (i * 360) / RAINBOW_COLORS;
    const c = 1 - Math.abs(2 * BAR_LIGHTNESS - 1);
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const [r, g, b] =
      h < 60
        ? [c, x, 0]
        : h < 120
          ? [x, c, 0]
          : h < 180
            ? [0, c, x]
            : h < 240
              ? [0, x, c]
              : h < 300
                ? [x, 0, c]
                : [c, 0, x];
    const m = BAR_LIGHTNESS - c / 2;
    ramp.push([Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)]);
  }
  return ramp;
}

/** Room for the bar's drop shadow, which paints a few pixels outside the bar box. */
const BAR_PADDING = 8;

const ANIMATION_FRAMES = 24;
/** 15 degrees per step at 80 ms: a full hue cycle in 1.9 seconds, sliding instead of jumping. */
const ANIMATION_DELAY_MS = 80;

let fontsReady = false;

function ensureFonts(canvasModule: CanvasModule): void {
  if (fontsReady) return;
  fontsReady = true;
  try {
    for (const file of readdirSync(FONT_DIR)) {
      if (!file.endsWith('.ttf')) continue;
      const family = file.startsWith('Silkscreen')
        ? PIXEL_FONT
        : file.startsWith('Twemoji')
          ? EMOJI_FONT
          : 'Be Vietnam Pro';
      canvasModule.GlobalFonts.registerFromPath(resolve(FONT_DIR, file), family);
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

function fillRounded(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
): void {
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function polygonPath(ctx: SKRSContext2D, cx: number, cy: number, radius: number, sides: number): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i += 1) {
    const angle = (Math.PI * 2 * i) / sides - Math.PI / 2;
    const x = cx + Math.cos(angle) * radius;
    const y = cy + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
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
  ctx.font = `400 ${Math.round(height * 0.44)}px ${FONT_FAMILY}`;
  const width = ctx.measureText(text).width + 34;
  fillRounded(ctx, x, y, width, height, height / 2, 'rgba(255, 255, 255, 0.26)');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 17, y + height / 2 + 2);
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
  const { width, height } = image;
  if (!(width > 0) || !(height > 0)) return;
  const scale = Math.max(w / width, h / height);
  const dw = width * scale;
  const dh = height * scale;
  if (!Number.isFinite(dw) || !Number.isFinite(dh) || dw <= 0 || dh <= 0) return;
  ctx.drawImage(image as never, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

const BAR_SATURATION = 1;
const BAR_LIGHTNESS = 0.58;

/** Rainbow XP bar: the hue offset is what makes the animation travel. */
function drawBar(
  ctx: SKRSContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  ratio: number,
  phase: number,
): void {
  fillRounded(ctx, x, y, w, h, h / 2, 'rgba(255, 255, 255, 0.2)');

  const filled = Math.max(h, w * Math.min(1, Math.max(0, ratio)));
  ctx.save();
  roundedRect(ctx, x, y, filled, h, h / 2);
  ctx.clip();
  // One full spectrum across the whole track, so the fill reveals it rather than squashing
  // it, and 24 stops keep the interpolation smooth instead of six hard blocks.
  const gradient = ctx.createLinearGradient(x, y, x + w, y);
  for (let i = 0; i <= 48; i += 1) {
    gradient.addColorStop(
      i / 48,
      `hsl(${(phase + (i * 360) / 48) % 360}, ${BAR_SATURATION * 100}%, ${BAR_LIGHTNESS * 100}%)`,
    );
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, filled, h);
  ctx.restore();

  roundedRect(ctx, x, y, filled, h, h / 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const chipW = Math.round(h * 1.45);
  fillRounded(ctx, x + 6, y + 6, chipW, h - 12, (h - 12) / 2, 'rgba(10, 8, 20, 0.55)');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(h * 0.4)}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('xp', x + 6 + Math.round(chipW * 0.3), y + h / 2 + 1);
}

interface CardMetrics {
  width: number;
  height: number;
  level: { x: number; y: number; size: number };
  rank: { x: number; y: number; size: number };
  avatar: { x: number; y: number; size: number; radius: number };
  server: { x: number; y: number; size: number };
  name: { x: number; y: number; size: number };
  handle: { y: number; size: number };
  bar: { x: number; y: number; w: number; h: number };
  label: { y: number; size: number };
  caption: { size: number; right: number };
  row: { startY: number; gap: number; icon: number; labelSize: number; valueX: number };
  /** Message-count chip, parked in the bottom-left corner so a long count cannot run into text. */
  pill: { x: number; y: number; height: number; maxWidth: number };
  emoji: { x: number; y: number; size: number; gap: number; columns: number; align: 'left' | 'right' };
  footer: { x: number; y: number; size: number };
  margin: number;
  /** Right-hand role column: it must clear both the stat values and the emoji row. */
  roles: { x: number; startY: number; gap: number; max: number; maxWidth: number };
}

const LEVEL_METRICS: CardMetrics = {
  width: 1024,
  height: 512,
  level: { x: 36, y: 68, size: 40 },
  rank: { x: 988, y: 68, size: 40 },
  avatar: { x: 36, y: 96, size: 132, radius: 26 },
  server: { x: 860, y: 46, size: 64 },
  name: { x: 198, y: 138, size: 34 },
  handle: { y: 170, size: 17 },
  bar: { x: 198, y: 190, w: 790, h: 32 },
  label: { y: 252, size: 18 },
  caption: { size: 16, right: 830 },
  row: { startY: 298, gap: 42, icon: 30, labelSize: 18, valueX: 700 },
  pill: { x: 36, y: 424, height: 36, maxWidth: 430 },
  emoji: { x: 0, y: 420, size: 42, gap: 9, columns: 10, align: 'right' },
  footer: { x: 36, y: 486, size: 15 },
  margin: 36,
  roles: { x: 740, startY: 336, gap: 38, max: 2, maxWidth: 220 },
};

const PROFILE_METRICS: CardMetrics = {
  width: 600,
  height: 600,
  level: { x: 26, y: 66, size: 34 },
  rank: { x: 574, y: 64, size: 30 },
  avatar: { x: 26, y: 118, size: 104, radius: 22 },
  server: { x: 398, y: 512, size: 56 },
  name: { x: 148, y: 172, size: 28 },
  handle: { y: 200, size: 16 },
  bar: { x: 26, y: 248, w: 288, h: 34 },
  label: { y: 310, size: 18 },
  caption: { size: 15, right: 574 },
  row: { startY: 348, gap: 36, icon: 28, labelSize: 16, valueX: 300 },
  pill: { x: 26, y: 500, height: 36, maxWidth: 330 },
  emoji: { x: 396, y: 336, size: 42, gap: 14, columns: 3, align: 'left' },
  footer: { x: 26, y: 584, size: 14 },
  margin: 26,
  roles: { x: 300, startY: 380, gap: 34, max: 0, maxWidth: 0 },
};

export type Badge = Buffer | { glyph: string };

type LoadedBadge = LoadedImage | { glyph: string };

interface LoadedCardArt {
  art: LoadedImage | null;
  avatar: LoadedImage | null;
  serverIcon: LoadedImage | null;
  badges: (LoadedBadge | null)[];
  richEmoji: Map<string, LoadedImage>;
}

/** The only part of the card that changes between GIF frames: the bar and its XP label. */
function paintBarBlock(ctx: SKRSContext2D, input: RankImageInput, m: CardMetrics): void {
  const { x: barX, y: barY, w: barW, h: barH } = m.bar;
  const ratio = input.needed > 0 ? input.intoLevel / input.needed : 0;
  drawBar(ctx, barX, barY, barW, barH, ratio, input.barPhase ?? 0);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.font = `400 ${Math.round(barH * 0.48)}px ${FONT_FAMILY}`;
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 4;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(
    `${input.intoLevel.toLocaleString('vi-VN')} / ${input.needed.toLocaleString('vi-VN')}`,
    barX + barW - Math.round(barH * 0.55),
    barY + barH / 2 + 1,
  );
  ctx.restore();
}

function paintCard(
  ctx: SKRSContext2D,
  input: RankImageInput,
  art: LoadedCardArt,
  m: CardMetrics,
  options: { skipBar?: boolean } = {},
): void {
  const displayName = plain(input.displayName) || input.displayName;
  const handle = plain(input.handle);
  const pill = plain(input.pill);
  const barLabel = plain(input.barLabel);
  const caption = plain(input.caption);
  const footer = input.footer ? plain(input.footer) : undefined;
  const serverName = input.serverName ? plain(input.serverName) : undefined;
  const rich = art.richEmoji;
  const roles = (input.roles ?? [])
    .map((role) => splitRich(verbatim(role)))
    .filter((runs) => runs.length > 0);
  const rows = input.rows.map((row) => ({ ...row, label: plain(row.label), value: plain(row.value) }));

  roundedRect(ctx, 0, 0, m.width, m.height, CARD_R);
  ctx.save();
  ctx.clip();

  if (art.art) {
    drawCover(ctx, art.art, 0, 0, m.width, m.height);
  } else {
    drawLowPoly(ctx, m.width, m.height, input.accent, input.variant === 'profile' ? 23 : 11);
  }

  const scrim = ctx.createLinearGradient(0, 0, m.width * 0.85, 0);
  scrim.addColorStop(0, 'rgba(7, 6, 14, 0.86)');
  scrim.addColorStop(0.55, 'rgba(7, 6, 14, 0.6)');
  scrim.addColorStop(0.85, 'rgba(7, 6, 14, 0.22)');
  scrim.addColorStop(1, 'rgba(7, 6, 14, 0.08)');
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
  ctx.font = `600 ${m.level.size}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`Level ${input.level}`, m.level.x, m.level.y);

  ctx.textAlign = 'right';
  ctx.font = `600 ${m.rank.size}px ${FONT_FAMILY}`;
  ctx.fillText(`#${input.rank}`, m.rank.x, m.rank.y);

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
  if (art.avatar) {
    ctx.save();
    roundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius);
    ctx.clip();
    drawCover(ctx, art.avatar, avatarX, avatarY, avatarSize, avatarSize);
    ctx.restore();
  } else {
    fillRounded(ctx, avatarX, avatarY, avatarSize, avatarSize, avatarRadius, hexToRgba('#ffffff', 0.2));
    ctx.font = `600 ${Math.round(avatarSize * 0.42)}px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName.slice(0, 1).toUpperCase(), avatarX + avatarSize / 2, avatarY + avatarSize / 2 + 4);
  }

  if (pill) drawPill(ctx, m.pill.x, m.pill.y, truncate(ctx, pill, m.pill.maxWidth), m.pill.height);

  const nameRight = m.width - m.margin;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${m.name.size}px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(truncate(ctx, displayName, nameRight - m.name.x - 10), m.name.x, m.name.y);

  ctx.font = `400 ${m.handle.size}px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(truncate(ctx, `@${handle}`, nameRight - m.name.x - 10), m.name.x, m.handle.y);

  if (!options.skipBar) paintBarBlock(ctx, input, m);

  const { x: barX } = m.bar;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `400 ${m.label.size}px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fillText(truncate(ctx, barLabel, m.width * 0.34), barX, m.label.y);

  ctx.textAlign = 'right';
  ctx.font = `400 ${m.caption.size}px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.fillText(truncate(ctx, caption, m.caption.right - barX - 220), m.caption.right, m.label.y);

  ctx.textBaseline = 'middle';
  rows.slice(0, 4).forEach((row, index) => {
    const y = m.row.startY + index * m.row.gap;
    const iconR = m.row.icon / 2;
    fillRounded(ctx, barX, y - iconR, m.row.icon, m.row.icon, iconR, 'rgba(255, 255, 255, 0.15)');
    drawIcon(ctx, row.icon, barX + iconR, y, '#ffffff');
    ctx.textAlign = 'left';
    ctx.font = `400 ${m.row.labelSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillText(truncate(ctx, row.label, m.row.valueX - barX - m.row.icon - 30), barX + m.row.icon + 16, y + 1);
    ctx.textAlign = 'right';
    ctx.font = `400 ${m.row.labelSize}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(truncate(ctx, row.value, 240), m.row.valueX, y + 1);
  });

  const bio = input.bio ? verbatim(input.bio) : '';
  if (bio && input.variant === 'profile') {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `400 17px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.fillText(plain(input.bioLabel ?? 'About'), barX, 456);

    ctx.font = `400 15px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
    wrapRich(ctx, splitRich(bio), rich, 330, 2).forEach((line, index) => {
      drawRich(ctx, line, rich, barX, 482 + index * 22, 15);
    });
  }

  // Server identity sits in the free area instead of a badge squeezed before the name.
  if (art.serverIcon) {
    fillRounded(
      ctx,
      m.server.x - 4,
      m.server.y - 4,
      m.server.size + 8,
      m.server.size + 8,
      22,
      'rgba(255, 255, 255, 0.9)',
    );
    ctx.save();
    roundedRect(ctx, m.server.x, m.server.y, m.server.size, m.server.size, 18);
    ctx.clip();
    drawCover(ctx, art.serverIcon, m.server.x, m.server.y, m.server.size, m.server.size);
    ctx.restore();
    if (serverName) {
      const beside = input.variant === 'profile';
      ctx.textAlign = 'left';
      ctx.textBaseline = beside ? 'middle' : 'alphabetic';
      ctx.font = `400 ${beside ? 19 : 15}px ${FONT_FAMILY}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.fillText(
        truncate(ctx, serverName, beside ? m.width * 0.42 : m.server.size * 2.2),
        beside ? m.server.x + m.server.size + 14 : m.server.x,
        beside ? m.server.y + m.server.size / 2 : m.server.y + m.server.size + 26,
      );
    }
  } else if (serverName) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `400 19px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText(truncate(ctx, serverName, m.width * 0.4), m.server.x, m.server.y + m.server.size / 2);
  }

  if (roles.length > 0 && input.variant !== 'profile') {
    const rolesX = m.roles.x;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `400 15px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillText(input.rolesLabel ?? 'roles', rolesX, m.roles.startY - 18);

    roles.slice(0, m.roles.max).forEach((role, index) => {
      const y = m.roles.startY + index * m.roles.gap;
      ctx.font = `400 15px ${FONT_FAMILY}`;
      const runs = truncateRich(ctx, role, rich, m.roles.maxWidth);
      // Skia measures fallback glyphs narrower than it paints them, hence the slack.
      const w = Math.min(measureRich(ctx, runs, rich, 15) + 8, m.roles.maxWidth) + 28;
      fillRounded(ctx, rolesX, y, w, 30, 15, 'rgba(255, 255, 255, 0.17)');
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      drawRich(ctx, runs, rich, rolesX + 14, y + 16, 15);
    });
  }

  const drawn = art.badges.filter((badge): badge is LoadedBadge => badge !== null);
  if (drawn.length > 0) {
    const { size, gap, columns, align } = m.emoji;
    const perRow = Math.min(columns, drawn.length);
    drawn.forEach((badge, index) => {
      const col = index % perRow;
      const row = Math.floor(index / perRow);
      const offset = align === 'right' ? m.width - m.margin - (perRow * (size + gap) - gap) : m.emoji.x;
      const x = offset + col * (size + gap);
      const y = m.emoji.y + row * (size + gap);
      if ('glyph' in badge) {
        ctx.save();
        ctx.font = `${Math.round(size * 0.82)}px ${FONT_FAMILY}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(badge.glyph, x + size / 2, y + size / 2 + 2);
        ctx.restore();
        return;
      }
      if (badge.width > 0 && badge.height > 0) ctx.drawImage(badge, x, y, size, size);
    });
  }

  if (footer) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `400 ${m.footer.size}px ${FONT_FAMILY}`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.fillText(truncate(ctx, footer, m.width * 0.6), m.footer.x, m.footer.y);
  }
}

async function loadCardArt(
  canvasModule: CanvasModule,
  input: RankImageInput,
  m: CardMetrics,
): Promise<LoadedCardArt> {
  // A corrupt or truncated upload can decode to a zero-sized image, and drawing that hands
  // Skia an infinite scale factor, which aborts the whole process instead of throwing.
  const load = async (buffer?: Buffer | null): Promise<LoadedImage | null> => {
    if (!buffer) return null;
    const image = await canvasModule.loadImage(buffer).catch(() => null);
    if (!image) return null;
    return image.width > 0 && image.height > 0 ? image : null;
  };
  const badgeCap = m.emoji.align === 'right' ? m.emoji.columns : m.emoji.columns * 3;
  const richText = [...(input.roles ?? []), input.bio ?? ''].map((text) => splitRich(verbatim(text)));
  const richIds = richEmojiIds(richText.flat());
  const richEmoji = new Map<string, LoadedImage>();
  await Promise.all(
    richIds.map(async (id) => {
      const buffer = await emojiImageById(id);
      const image = buffer ? await load(buffer) : null;
      if (image) richEmoji.set(id, image);
    }),
  );

  return {
    art: await load(input.background),
    avatar: await load(input.avatar),
    serverIcon: await load(input.serverIcon),
    richEmoji,
    badges: await Promise.all(
      (input.badges ?? []).slice(0, badgeCap).map((badge) =>
        typeof badge === 'object' && 'glyph' in badge ? badge : load(badge),
      ),
    ),
  };
}

export async function renderRankCard(input: RankImageInput): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  ensureFonts(canvasModule);

  const m = input.variant === 'profile' ? PROFILE_METRICS : LEVEL_METRICS;
  const art = await loadCardArt(canvasModule, input, m);
  const canvas = canvasModule.createCanvas(m.width, m.height);
  paintCard(canvas.getContext('2d'), input, art, m);
  return canvas.encode('png');
}

/** Animated rainbow bar: the same card rendered with a shifting hue, encoded as a GIF. */
export async function renderRankAnimation(input: RankImageInput): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  ensureFonts(canvasModule);

  const m = input.variant === 'profile' ? PROFILE_METRICS : LEVEL_METRICS;
  const art = await loadCardArt(canvasModule, input, m);
  const { quantize, applyPalette } = gifApi();

  // Only the bar moves, so the card is painted once and only the bar strip is re-encoded
  // afterwards: a full-frame encode per step is what made weak hosts crawl.
  const base = canvasModule.createCanvas(m.width, m.height);
  paintCard(base.getContext('2d'), input, art, m, { skipBar: true });

  const canvas = canvasModule.createCanvas(m.width, m.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(base, 0, 0);

  const strip = {
    left: Math.max(0, m.bar.x - BAR_PADDING),
    top: Math.max(0, m.bar.y - BAR_PADDING),
    width: Math.min(m.width, m.bar.w + BAR_PADDING * 2),
    height: Math.min(m.height, m.bar.h + BAR_PADDING * 2),
  };

  const frames: GifFrame[] = [];
  let palette: number[][] | null = null;

  for (let frame = 0; frame < ANIMATION_FRAMES; frame += 1) {
    if (frame > 0) {
      ctx.drawImage(base, strip.left, strip.top, strip.width, strip.height, strip.left, strip.top, strip.width, strip.height);
    }
    paintBarBlock(ctx, { ...input, barPhase: (frame * 360) / ANIMATION_FRAMES }, m);

    if (frame === 0) {
      const { data } = ctx.getImageData(0, 0, m.width, m.height);
      // A median cut spends its colours where the pixels are, and the bar is a sliver of the
      // frame, so the rainbow gets a fixed share of the table instead of whatever is left.
      palette = [...quantize(data, 256 - RAINBOW_COLORS, { format: 'rgb565' }), ...rainbowRamp()];
      dither(data, m.width, { left: m.bar.x, top: m.bar.y, width: m.bar.w, height: m.bar.h });
      frames.push({
        indices: applyPalette(data, palette, 'rgb565'),
        left: 0,
        top: 0,
        width: m.width,
        height: m.height,
        delayMs: ANIMATION_DELAY_MS,
      });
      continue;
    }

    const { data } = ctx.getImageData(strip.left, strip.top, strip.width, strip.height);
    // Dither the same box as the first frame, or the padding around the bar would gain
    // grain in later frames and shimmer against a still background.
    dither(
      data,
      strip.width,
      { left: m.bar.x - strip.left, top: m.bar.y - strip.top, width: m.bar.w, height: m.bar.h },
      m.bar.x,
      m.bar.y,
    );
    frames.push({
      indices: applyPalette(data, palette!, 'rgb565'),
      ...strip,
      delayMs: ANIMATION_DELAY_MS,
    });
  }

  return encodeGif({ width: m.width, height: m.height, palette: palette!, frames });
}

/** Crop art to the card ratio so `/background` images never stretch. */
export async function normalizeBackground(buffer: Buffer, width = 1600, height?: number): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  const { createCanvas, loadImage } = canvasModule;
  const image = await loadImage(buffer);
  const targetHeight = height ?? Math.round((width * 9) / 16);
  const canvas = createCanvas(width, targetHeight);
  drawCover(canvas.getContext('2d'), image, 0, 0, width, targetHeight);
  return canvas.encode('png');
}

/** Level-up banner: old level forward to the new level, avatar on the right. */
export async function renderLevelUpBanner(input: {
  from: number;
  to: number;
  avatar?: Buffer | null;
  accent?: string;
  label?: string;
}): Promise<Buffer> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) throw new Error('canvas-unavailable');
  ensureFonts(canvasModule);

  const width = 900;
  const height = 190;
  const canvas = canvasModule.createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  roundedRect(ctx, 0, 0, width, height, 24);
  ctx.save();
  ctx.clip();
  drawLowPoly(ctx, width, height, input.accent ?? '#2f6df6', 31);
  const scrim = ctx.createLinearGradient(0, 0, width, 0);
  scrim.addColorStop(0, 'rgba(7, 6, 14, 0.62)');
  scrim.addColorStop(1, 'rgba(7, 6, 14, 0.22)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  const centerY = height / 2;
  const hexagon = (cx: number, level: number, radius: number, color: string) => {
    polygonPath(ctx, cx, centerY, radius, 6);
    ctx.strokeStyle = color;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.round(radius * 0.72)}px ${FONT_FAMILY}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(level), cx, centerY + 3);
  };

  hexagon(72, input.from, 52, '#f0b429');

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(148, centerY);
  ctx.lineTo(196, centerY);
  ctx.moveTo(180, centerY - 14);
  ctx.lineTo(196, centerY);
  ctx.lineTo(180, centerY + 14);
  ctx.stroke();

  hexagon(258, input.to, 58, '#ffd53d');

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `600 46px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(input.label ?? 'Level up!', 348, centerY - 4);

  const avatar = input.avatar ? await canvasModule.loadImage(input.avatar).catch(() => null) : null;
  const size = 116;
  const avatarX = width - size - 34;
  const avatarY = centerY - size / 2;
  fillRounded(ctx, avatarX - 5, avatarY - 5, size + 10, size + 10, 26, 'rgba(255, 255, 255, 0.92)');
  if (avatar) {
    ctx.save();
    roundedRect(ctx, avatarX, avatarY, size, size, 22);
    ctx.clip();
    drawCover(ctx, avatar, avatarX, avatarY, size, size);
    ctx.restore();
  }

  return canvas.encode('png');
}

/** Avatar or banner bytes; `null` when the CDN is unreachable or slow. */
const avatarCache = new Map<string, { buffer: Buffer; at: number }>();
const AVATAR_TTL_MS = 10 * 60_000;
/** A busy guild would otherwise grow this map without limit and starve the process. */
const AVATAR_CACHE_LIMIT = 256;
/** Remember failures briefly: a blocked CDN must not cost a timeout on every card. */
const avatarFailedAt = new Map<string, number>();
const AVATAR_FAIL_TTL_MS = 60_000;
const AVATAR_TIMEOUT_MS = 2500;
const inflight = new Map<string, Promise<Buffer | null>>();

/**
 * Avatars and guild icons repeat across every card a member opens, so the bytes are kept for
 * ten minutes and concurrent callers share one request. Both matter for prefix latency.
 */
export async function fetchAvatarBuffer(url: string): Promise<Buffer | null> {
  if (!url) return null;

  const hit = avatarCache.get(url);
  if (hit && Date.now() - hit.at < AVATAR_TTL_MS) return hit.buffer;

  const failedAt = avatarFailedAt.get(url);
  if (failedAt && Date.now() - failedAt < AVATAR_FAIL_TTL_MS) return null;

  const pending = inflight.get(url);
  if (pending) return pending;

  const request = (async (): Promise<Buffer | null> => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(AVATAR_TIMEOUT_MS) });
      if (!res.ok) {
        avatarFailedAt.set(url, Date.now());
        return null;
      }
      const buffer = Buffer.from(await res.arrayBuffer());
      if (avatarCache.size >= AVATAR_CACHE_LIMIT) {
        const oldest = avatarCache.keys().next().value;
        if (oldest) avatarCache.delete(oldest);
      }
      avatarCache.set(url, { buffer, at: Date.now() });
      avatarFailedAt.delete(url);
      return buffer;
    } catch (err) {
      avatarFailedAt.set(url, Date.now());
      logger.warn({ err, url: url.split('?')[0] }, 'avatar fetch failed, card renders without it');
      return null;
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, request);
  return request;
}

/**
 * Render the card as an attachment. Returns `null` when the native canvas module cannot
 * load on this host, so callers can fall back to the text card.
 */
/** Anything past this is worth a log line: it is the difference between snappy and sluggish. */
function logSlowCard(variant: RankImageInput['variant'], started: number, bytes: number): void {
  const ms = Date.now() - started;
  if (ms > 1500) logger.warn({ variant, ms, bytes }, 'card render is slow');
  else logger.debug({ variant, ms, bytes }, 'card rendered');
}

/** Discord refuses anything above 8 MB on an unboosted guild, so stop short of it. */
const MAX_ATTACHMENT_BYTES = 7_500_000;

async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    work,
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), ms).unref?.();
    }),
  ]);
}

export async function renderRankAttachment(
  input: RankImageInput,
  options: { animated?: boolean; timeoutMs?: number; gifTimeoutMs?: number; maxBytes?: number } = {},
): Promise<AttachmentBuilder | null> {
  const started = Date.now();
  const timeoutMs = options.timeoutMs ?? 8000;
  const gifTimeoutMs = options.gifTimeoutMs ?? 4000;
  const maxBytes = options.maxBytes ?? MAX_ATTACHMENT_BYTES;
  const animated = options.animated ?? true;

  try {
    // A slow host should get the still card quickly rather than wait on the animation.
    const gif = animated ? await withTimeout(renderRankAnimation(input), gifTimeoutMs) : null;
    if (gif && gif.length <= maxBytes) {
      logSlowCard(input.variant, started, gif.length);
      return new AttachmentBuilder(gif, { name: 'card.gif' });
    }
    if (gif) {
      logger.warn(
        { variant: input.variant, bytes: gif.length, maxBytes },
        'animated card too large for Discord, sending the static card',
      );
    }

    const png = await withTimeout(renderRankCard(input), timeoutMs);
    if (!png) {
      logger.warn({ variant: input.variant, animated, timeoutMs }, 'rank image render timed out, using the text card');
      return null;
    }
    logSlowCard(input.variant, started, png.length);
    return new AttachmentBuilder(png, { name: 'card.png' });
  } catch (err) {
    logger.warn(
      { err, variant: input.variant, ms: Date.now() - started },
      'rank image render failed, falling back to the text card',
    );
    return null;
  }
}

/**
 * Draw one throwaway card at boot. Loading the native module and registering three fonts
 * costs a few hundred milliseconds, and nobody should pay that on their first command.
 */
export async function warmRankRenderer(): Promise<void> {
  const canvasModule = await loadCanvas();
  if (!canvasModule) return;
  ensureFonts(canvasModule);
  const canvas = canvasModule.createCanvas(8, 8);
  const ctx = canvas.getContext('2d');
  ctx.font = `400 12px ${FONT_FAMILY}`;
  ctx.fillText('Kiyu', 0, 12);
  await canvas.encode('png');
}
