import { describe, expect, it, vi } from 'vitest';
import { setEmojiCache } from '../../src/ui/emoji.js';

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('emojiImages', () => {
  it('downloads the registered emoji as PNG bytes', async () => {
    setEmojiCache({ kcoin: { id: '111', animated: false }, trophy: { id: '222', animated: true } });
    const fetchMock = vi.fn(async () => new Response(PNG_1PX, { headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);

    const { emojiImages } = await import('../../src/ui/emojiImages.js');
    const images = await emojiImages(8);

    expect(images).toHaveLength(2);
    expect(images[0]!.subarray(1, 4).toString()).toBe('PNG');
    expect(fetchMock).toHaveBeenCalledWith('https://cdn.discordapp.com/emojis/111.png?size=64', expect.anything());
  });

  it('returns an empty list when the CDN fails instead of throwing', async () => {
    setEmojiCache({ kcoin: { id: '333', animated: false } });
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });

    const { emojiImages } = await import('../../src/ui/emojiImages.js');
    await expect(emojiImages(8)).resolves.toEqual([]);
  });
});
