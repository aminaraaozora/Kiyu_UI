import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/leveling/levelingService.js', () => ({
  rankInfo: async () => ({ level: 42, rank: 7, intoLevel: 1000, needed: 5000, xp: 90_000, messages: 999 }),
  levelsLeaderboard: async () => [],
  adminAdjustXp: async () => 0,
}));
vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));
vi.mock('../../src/db/repositories/economyRepo.js', () => ({
  getMember: async () => ({
    economy: { balance: 1_234_567, totalWagered: 9_000_000, totalWon: 8_100_000, gamesPlayed: 421, dailyStreak: 7 },
  }),
}));

async function render(): Promise<string> {
  const command = (await import('../../src/commands/economy/profile.js')).default;
  const edited: unknown[] = [];
  const role = (id: string, position: number) => ({ id, position });
  await command.execute({
    deferReply: async () => undefined,
    editReply: async (payload: unknown) => {
      edited.push(payload);
    },
    guildId: 'g1',
    guild: { id: 'g1', memberCount: 100 },
    user: {
      id: 'u1',
      displayName: 'Dabido',
      username: 'jigenator',
      displayAvatarURL: () => 'https://cdn.discordapp.com/avatars/1/a.png',
    },
    member: {
      joinedTimestamp: 1_700_000_000_000,
      guild: { id: 'g1' },
      roles: { cache: new Map([['g1', role('g1', 0)], ['r1', role('r1', 9)]]) },
    },
    options: { getUser: () => null, getMember: () => null },
  } as never);
  return JSON.stringify(edited[0]);
}

describe('/profile', () => {
  it('shows the level header, kcoin, activity and roles on one card', async () => {
    const body = await render();
    expect(body).toContain('Hồ sơ');
    expect(body).toContain('lvl 42');
    expect(body).toContain('jigenator');
    expect(body).toContain('#7');
    expect(body).toContain('1.234.567');
    expect(body).toContain('421');
    expect(body).toContain('<@&r1>');
    expect(body).toContain('<t:1700000000:R>');
  });

  it('hides the server role everyone already has', async () => {
    const body = await render();
    expect(body).not.toContain('<@&g1>');
  });
});
