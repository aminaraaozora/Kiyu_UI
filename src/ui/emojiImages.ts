import { logger } from '../core/logger.js';
import { emojiEntries } from './emoji.js';

const cache = new Map<string, Buffer>();
const TTL_MS = 6 * 60 * 60 * 1000;
const fetchedAt = new Map<string, number>();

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

/**
 * PNG bytes for the emoji row. Custom emoji are images, not glyphs, so they render on
 * every host regardless of which emoji fonts Skia can find.
 */
export async function emojiImages(limit = 8): Promise<Buffer[]> {
  const entries = emojiEntries().slice(0, limit);
  const images = await Promise.all(
    entries.map(async (entry) => {
      const at = fetchedAt.get(entry.id);
      const cached = cache.get(entry.id);
      if (cached && at && Date.now() - at < TTL_MS) return cached;
      const buffer = await download(entry.id);
      if (!buffer) return null;
      cache.set(entry.id, buffer);
      fetchedAt.set(entry.id, Date.now());
      return buffer;
    }),
  );
  return images.filter((image): image is Buffer => image !== null);
}
