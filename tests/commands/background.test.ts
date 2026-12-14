import { describe, expect, it, vi } from 'vitest';

const setBackground = vi.fn(async () => undefined);
const clearBackground = vi.fn(async () => true);

vi.mock('../../src/db/repositories/cardBackgroundRepo.js', () => ({
  setCardBackground: setBackground,
  clearCardBackground: clearBackground,
  getCardBackground: async () => null,
}));
vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

function interaction(options: { url?: string; reset?: boolean; file?: { url: string; contentType: string } }) {
  const edited: { components?: unknown[]; files?: unknown[] }[] = [];
  return {
    edited,
    handler: {
      deferReply: async () => undefined,
      editReply: async (payload: { components?: unknown[]; files?: unknown[] }) => {
        edited.push(payload);
      },
      guildId: 'g1',
      user: { id: 'u1' },
      options: {
        getString: (name: string) => (name === 'url' ? (options.url ?? null) : null),
        getBoolean: (name: string) => (name === 'reset' ? (options.reset ?? null) : null),
        getAttachment: (name: string) => (name === 'file' ? (options.file ?? null) : null),
      },
    },
  };
}

const PNG_1PX = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

describe('/background', () => {
  it('stores a 16:9 copy of the image and answers with a preview, no embed', async () => {
    vi.stubGlobal('fetch', async () => new Response(PNG_1PX, { headers: { 'content-type': 'image/png' } }));
    const command = (await import('../../src/commands/utility/background.js')).default;
    const { handler, edited } = interaction({ url: 'https://example.com/art.png' });

    await command.execute(handler as never);

    expect(setBackground).toHaveBeenCalledTimes(1);
    const [, image] = setBackground.mock.calls[0] as unknown as [string, Buffer];
    expect(image.subarray(1, 4).toString()).toBe('PNG');
    expect(edited[0]?.files).toHaveLength(1);
    expect(JSON.stringify(edited[0])).not.toContain('"embeds"');
  });

  it('rejects a link that is not an image and keeps the old background', async () => {
    setBackground.mockClear();
    vi.stubGlobal('fetch', async () => new Response('nope', { headers: { 'content-type': 'text/html' } }));
    const command = (await import('../../src/commands/utility/background.js')).default;
    const { handler, edited } = interaction({ url: 'https://example.com/page' });

    await command.execute(handler as never);

    expect(setBackground).not.toHaveBeenCalled();
    expect(JSON.stringify(edited[0])).toContain('not-an-image');
  });

  it('accepts an attached image file', async () => {
    setBackground.mockClear();
    vi.stubGlobal('fetch', async () => new Response(PNG_1PX, { headers: { 'content-type': 'image/png' } }));
    const command = (await import('../../src/commands/utility/background.js')).default;
    const { handler, edited } = interaction({
      file: { url: 'https://cdn.discordapp.com/attachments/1/2/art.png', contentType: 'image/png' },
    });

    await command.execute(handler as never);

    expect(setBackground).toHaveBeenCalledTimes(1);
    expect(edited[0]?.files).toHaveLength(1);
  });

  it('rejects a non-image attachment', async () => {
    setBackground.mockClear();
    const command = (await import('../../src/commands/utility/background.js')).default;
    const { handler, edited } = interaction({
      file: { url: 'https://cdn.discordapp.com/attachments/1/2/notes.txt', contentType: 'text/plain' },
    });

    await command.execute(handler as never);

    expect(setBackground).not.toHaveBeenCalled();
    expect(JSON.stringify(edited[0])).toContain('not-an-image');
  });

  it('clears the stored background', async () => {
    clearBackground.mockClear();
    const command = (await import('../../src/commands/utility/background.js')).default;
    const { handler } = interaction({ reset: true });

    await command.execute(handler as never);

    expect(clearBackground).toHaveBeenCalledWith('u1');
  });
});
