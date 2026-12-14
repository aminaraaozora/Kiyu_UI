import { describe, expect, it, vi } from 'vitest';

const rankInfo = vi.fn(async () => ({
  level: 19,
  rank: 3,
  intoLevel: 377_663,
  needed: 420_000,
  xp: 2_100_000,
  messages: 12_345,
}));

vi.mock('../../src/services/leveling/levelingService.js', () => ({
  rankInfo: () => rankInfo(),
  levelsLeaderboard: async () => [],
  adminAdjustXp: async () => 0,
}));
vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

async function render(): Promise<{ payload: string; files: unknown[] }> {
  const command = (await import('../../src/commands/leveling/level.js')).default;
  const edited: { files?: unknown[] }[] = [];
  await command.execute({
    deferReply: async () => undefined,
    editReply: async (payload: { files?: unknown[] }) => {
      edited.push(payload);
    },
    guildId: 'g1',
    guild: { id: 'g1', memberCount: 120 },
    user: {
      id: 'u1',
      displayName: 'Dabido',
      username: 'jigenator',
      displayAvatarURL: () => 'https://cdn.discordapp.com/avatars/1/a.png',
    },
    options: { getUser: () => null },
  } as never);
  return { payload: JSON.stringify(edited[0]), files: edited[0]?.files ?? [] };
}

describe('/level', () => {
  it('sends the canvas card as an attachment inside the Components V2 message', async () => {
    const { payload, files } = await render();
    expect(files).toHaveLength(1);
    expect(payload).toContain('attachment://rank.png');
    expect(payload).toContain('top 3%');
  });

  it('keeps /rank as an alias so old muscle memory still works', async () => {
    const command = (await import('../../src/commands/leveling/level.js')).default;
    expect(command.aliases).toContain('rank');
  });
});
