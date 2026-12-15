import { describe, expect, it, vi } from 'vitest';

const setBio = vi.fn(async () => undefined);
let stored = '';

vi.mock('../../src/db/repositories/economyRepo.js', () => ({
  setBio,
  getMember: async () => ({ bio: stored }),
}));
vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

function interaction(options: { text?: string; user?: { id: string; username: string }; clear?: boolean }) {
  const edited: { content?: string; components?: unknown[] }[] = [];
  return {
    edited,
    handler: {
      deferReply: async () => undefined,
      editReply: async (payload: { content?: string; components?: unknown[] }) => {
        edited.push(payload);
      },
      guildId: 'g1',
      user: { id: 'u1', username: 'kiyu' },
      options: {
        getString: (name: string) => (name === 'text' ? (options.text ?? null) : null),
        getUser: (name: string) => (name === 'user' ? (options.user ?? null) : null),
        getBoolean: (name: string) => (name === 'clear' ? (options.clear ?? null) : null),
      },
    },
  };
}

describe('/bio', () => {
  it('saves a bio and says so, without an embed', async () => {
    setBio.mockClear();
    const command = (await import('../../src/commands/utility/bio.js')).default;
    const { handler, edited } = interaction({ text: 'Thich nghe nhac' });

    await command.execute(handler as never);

    expect(setBio).toHaveBeenCalledWith('g1', 'u1', 'Thich nghe nhac');
    expect(JSON.stringify(edited[0])).not.toContain('"embeds"');
  });

  it('clears the bio on request', async () => {
    setBio.mockClear();
    const command = (await import('../../src/commands/utility/bio.js')).default;

    await command.execute(interaction({ clear: true }).handler as never);

    expect(setBio).toHaveBeenCalledWith('g1', 'u1', '');
  });

  it('shows the stored bio when no option is given', async () => {
    setBio.mockClear();
    stored = 'Rank 1 server';
    const command = (await import('../../src/commands/utility/bio.js')).default;
    const { handler, edited } = interaction({});

    await command.execute(handler as never);

    expect(setBio).not.toHaveBeenCalled();
    expect(JSON.stringify(edited[0])).toContain('Rank 1 server');
  });

  it('refuses to edit somebody else bio', async () => {
    setBio.mockClear();
    const command = (await import('../../src/commands/utility/bio.js')).default;

    await command.execute(interaction({ text: 'hack', user: { id: 'u2', username: 'other' } }).handler as never);

    expect(setBio).not.toHaveBeenCalled();
  });
});
