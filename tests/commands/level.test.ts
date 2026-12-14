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

async function render(): Promise<string> {
  const command = (await import('../../src/commands/leveling/level.js')).default;
  const edited: unknown[] = [];
  await command.execute({
    deferReply: async () => undefined,
    editReply: async (payload: unknown) => {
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
  return JSON.stringify(edited[0]);
}

describe('/level', () => {
  it('merges the old /rank card: level, handle, rank, XP bar and totals', async () => {
    const body = await render();
    expect(body).toContain('lvl 19');
    expect(body).toContain('Dabido');
    expect(body).toContain('jigenator');
    expect(body).toContain('#3');
    expect(body).toContain('377,663 / 420,000');
    expect(body).toContain('42,337');
    expect(body).toContain('top 3%');
    expect(body).toContain('12,345');
    expect(body).toContain('2,100,000');
  });

  it('keeps /rank as an alias so old muscle memory still works', async () => {
    const command = (await import('../../src/commands/leveling/level.js')).default;
    expect(command.aliases).toContain('rank');
  });
});
