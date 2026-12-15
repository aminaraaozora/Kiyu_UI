import { EmojiNames, UNICODE_FALLBACK, type EmojiName } from './theme.js';
import { logger } from '../core/logger.js';

export interface EmojiEntry {
  id: string;
  animated: boolean;
  /** Application emoji name, used to find the local PNG before hitting the CDN. */
  name?: string;
}

const cache = new Map<string, EmojiEntry>();

/** Replace the in-memory application-emoji cache (called at boot). */
export function setEmojiCache(entries: Record<string, EmojiEntry>): void {
  cache.clear();
  for (const [name, entry] of Object.entries(entries)) cache.set(name, entry);
}

/** Registered application emoji, in the canonical order used by the emoji row on cards. */
export function emojiEntries(): EmojiEntry[] {
  return EmojiNames.flatMap((name) => {
    const entry = cache.get(name);
    return entry ? [{ id: entry.id, animated: entry.animated, name }] : [];
  });
}

/** Add a single emoji to the cache, used when the bot uploads one at runtime. */
export function setEmojiEntry(name: EmojiName, entry: EmojiEntry): void {
  cache.set(name, entry);
}

export function clearEmojiCache(): void {
  cache.clear();
}

export function hasEmoji(name: EmojiName): boolean {
  return cache.has(name);
}

/**
 * Resolve an emoji to a Discord mention when an application emoji is registered,
 * otherwise to its unicode fallback. Never throws — a card must always render.
 */
export function emo(name: EmojiName): string {
  const entry = cache.get(name);
  if (entry?.id) {
    return entry.animated ? `<a:${name}:${entry.id}>` : `<:${name}:${entry.id}>`;
  }
  const fallback = UNICODE_FALLBACK[name];
  if (fallback === undefined) {
    logger.debug({ name }, 'unknown emoji requested');
    return '';
  }
  return fallback;
}

/** Format an amount of kcoin with the currency icon and locale-aware separators. */
export function money(amount: number, locale: 'vi' | 'en' = 'vi'): string {
  const tag = locale === 'vi' ? 'vi-VN' : 'en-US';
  return `${emo('kcoin')} **${Math.trunc(amount).toLocaleString(tag)}** kcoin`;
}

/** Button emoji payload: custom when available, else a unicode string. */
export function buttonEmoji(name: EmojiName): { id: string; name: string } | string {
  const entry = cache.get(name);
  if (entry?.id) return { id: entry.id, name };
  return UNICODE_FALLBACK[name] ?? '•';
}
