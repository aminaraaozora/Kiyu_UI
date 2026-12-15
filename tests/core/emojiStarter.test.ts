import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from 'discord.js';

const upsertEmoji = vi.fn(async () => undefined);

vi.hoisted(() => {
  process.env.DISCORD_TOKEN = 'token';
  process.env.DISCORD_CLIENT_ID = 'app-1';
});

vi.mock('../../src/db/repositories/emojiRepo.js', () => ({ upsertEmoji }));

const client = { application: { id: 'app-1' } } as unknown as Client<true>;

describe('starter emoji setup', () => {
  beforeEach(() => {
    upsertEmoji.mockClear();
  });

  it('uploads only the emojis that are missing and caches them', async () => {
    const { clearEmojiCache, hasEmoji } = await import('../../src/ui/emoji.js');
    const { ensureStarterEmojis, STARTER_EMOJIS } = await import('../../src/core/emojiStarter.js');
    clearEmojiCache();

    const calls: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { name: string; image: string };
      calls.push(body.name);
      expect(body.image.startsWith('data:image/png;base64,')).toBe(true);
      return new Response(JSON.stringify({ id: `id-${body.name}`, name: body.name }), { status: 200 });
    });

    expect(await ensureStarterEmojis(client)).toBe(STARTER_EMOJIS.length);
    expect(calls).toEqual([...STARTER_EMOJIS]);
    expect(hasEmoji('kcoin')).toBe(true);
    expect(upsertEmoji).toHaveBeenCalledTimes(STARTER_EMOJIS.length);
  });

  it('does nothing when every starter emoji is already registered', async () => {
    const { setEmojiEntry } = await import('../../src/ui/emoji.js');
    const { ensureStarterEmojis, STARTER_EMOJIS } = await import('../../src/core/emojiStarter.js');
    for (const name of STARTER_EMOJIS) setEmojiEntry(name, { id: `id-${name}`, animated: false });

    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    expect(await ensureStarterEmojis(client)).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('keeps going when Discord rejects one upload', async () => {
    const { clearEmojiCache } = await import('../../src/ui/emoji.js');
    const { ensureStarterEmojis, STARTER_EMOJIS } = await import('../../src/core/emojiStarter.js');
    clearEmojiCache();

    let calls = 0;
    vi.stubGlobal('fetch', async () => {
      calls += 1;
      if (calls === 1) return new Response('nope', { status: 500 });
      return new Response(JSON.stringify({ id: 'ok', name: 'x' }), { status: 200 });
    });

    expect(await ensureStarterEmojis(client)).toBe(STARTER_EMOJIS.length - 1);
  });
});
