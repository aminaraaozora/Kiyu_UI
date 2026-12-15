import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { logger } from '../core/logger.js';
import { emojiEntries } from './emoji.js';

const cache = new Map<string, Buffer>();
const TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_LIMIT = 512;
const fetchedAt = new Map<string, number>();

/** Rendered artwork ships with the bot, so the common case never touches the network. */
function localArt(name: string): Buffer | null {
  const path = resolve(process.cwd(), 'assets', 'emojis', 'generated', `${name}.png`);
  try {
    return existsSync(path) ? readFileSync(path) : null;
  } catch {
    return null;
  }
}

async function download(id: string): Promise<Buffer | null> {
  try {
    const res = await fetch(`https://cdn.discordapp.com/emojis/${id}.png?size=64`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch (err) {
    logger.debug({ err, id }, 'emoji image download failed');
    return null;
  }
}

/** PNG for one emoji id: memory cache, then the Discord CDN. */
export async function emojiImageById(id: string): Promise<Buffer | null> {
  const at = fetchedAt.get(id);
  const cached = cache.get(id);
  if (cached && at && Date.now() - at < TTL_MS) return cached;

  const buffer = await download(id);
  if (!buffer) return null;
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest) {
      cache.delete(oldest);
      fetchedAt.delete(oldest);
    }
  }
  cache.set(id, buffer);
  fetchedAt.set(id, Date.now());
  return buffer;
}

/**
 * PNG bytes for the emoji row. Named art is read from `assets/emojis/generated`, so the row
 * renders in milliseconds instead of waiting on ten CDN requests.
 */
export async function emojiImages(limit = 8): Promise<Buffer[]> {
  const entries = emojiEntries().slice(0, limit);
  const images = await Promise.all(
    entries.map(async (entry) => {
      const local = entry.name ? localArt(entry.name) : null;
      if (local) return local;
      return emojiImageById(entry.id);
    }),
  );
  return images.filter((image): image is Buffer => image !== null);
}
