import { describe, expect, it, vi } from 'vitest';

const updateConfig = vi.fn(async () => ({}));
let stored: string[] = [];

vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi', emojiSlots: stored }),
  updateConfig,
  invalidateConfig: () => undefined,
}));

function interaction(options: { slot?: number; value?: string; reset?: boolean }) {
  const edited: unknown[] = [];
  return {
    edited,
    handler: {
      deferReply: async () => undefined,
      editReply: async (payload: unknown) => {
        edited.push(payload);
      },
      guildId: 'g1',
      user: { id: 'u1', username: 'kiyu' },
      memberPermissions: { has: () => true },
      options: {
        getInteger: (name: string) => (name === 'slot' ? (options.slot ?? null) : null),
        getString: (name: string) => (name === 'value' ? (options.value ?? null) : null),
        getBoolean: (name: string) => (name === 'reset' ? (options.reset ?? null) : null),
      },
    },
  };
}

describe('/emoji', () => {
  it('stores a unicode emoji in the chosen slot', async () => {
    stored = [];
    updateConfig.mockClear();
    const command = (await import('../../src/commands/utility/emoji.js')).default;

    await command.execute(interaction({ slot: 3, value: '☃️' }).handler as never);

    const update = updateConfig.mock.calls[0] as unknown as [string, { emojiSlots: string[] }];
    expect(update[1].emojiSlots).toHaveLength(10);
    expect(update[1].emojiSlots[2]).toBe('☃️');
  });

  it('clears the slots on reset', async () => {
    updateConfig.mockClear();
    const command = (await import('../../src/commands/utility/emoji.js')).default;

    await command.execute(interaction({ reset: true }).handler as never);

    expect(updateConfig).toHaveBeenCalledWith('g1', { emojiSlots: [] });
  });

  it('lists ten slots when no option is given, without an embed', async () => {
    stored = ['⚠️'];
    const command = (await import('../../src/commands/utility/emoji.js')).default;
    const { handler, edited } = interaction({});

    await command.execute(handler as never);

    const body = JSON.stringify(edited[0]);
    expect(body).not.toContain('"embeds"');
    expect(body).toContain('⚠️');
    expect(body).toContain('star');
  });
});
