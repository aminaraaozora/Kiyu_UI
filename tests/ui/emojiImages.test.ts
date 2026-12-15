import { describe, expect, it, vi } from 'vitest';
import { setEmojiCache } from '../../src/ui/emoji.js';

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('emojiImages', () => {
  it('reads bundled artwork instead of waiting on the CDN', async () => {
    setEmojiCache({ kcoin: { id: '111', animated: false }, trophy: { id: '222', animated: false } });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { emojiImages } = await import('../../src/ui/emojiImages.js');
    const images = await emojiImages(8);

    expect(images).toHaveLength(2);
    expect(images[0]!.subarray(1, 4).toString()).toBe('PNG');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('downloads the CDN copy when no bundled art matches the name', async () => {
    setEmojiCache({ kcoin: { id: '111', animated: false } });
    const fetchMock = vi.fn(async () => new Response(PNG_1PX, { headers: { 'content-type': 'image/png' } }));
    vi.stubGlobal('fetch', fetchMock);

    const { emojiImageById } = await import('../../src/ui/emojiImages.js');
    const image = await emojiImageById('999');

    expect(image?.subarray(1, 4).toString()).toBe('PNG');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://cdn.discordapp.com/emojis/999.png?size=64',
      expect.anything(),
    );
  });

  it('returns null when the CDN fails instead of throwing', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new Error('offline');
    });

    const { emojiImageById } = await import('../../src/ui/emojiImages.js');
    await expect(emojiImageById('404')).resolves.toBeNull();
  });
});
