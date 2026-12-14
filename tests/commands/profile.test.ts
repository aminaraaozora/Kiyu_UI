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

async function render(): Promise<{ payload: string; files: unknown[] }> {
  const command = (await import('../../src/commands/economy/profile.js')).default;
  const edited: { files?: unknown[] }[] = [];
  const role = (id: string, position: number) => ({ id, position });
  await command.execute({
    deferReply: async () => undefined,
    editReply: async (payload: { files?: unknown[] }) => {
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
  return { payload: JSON.stringify(edited[0]), files: edited[0]?.files ?? [] };
}

describe('/profile', () => {
  it('attaches the canvas card and keeps activity, roles and the join date in text', async () => {
    const { payload, files } = await render();
    expect(files).toHaveLength(1);
    expect(payload).toContain('attachment://rank.png');
    expect(payload).toContain('Hồ sơ');
    expect(payload).toContain('421');
    expect(payload).toContain('<@&r1>');
    expect(payload).toContain('<t:1700000000:R>');
  });

  it('hides the server role everyone already has', async () => {
    const { payload } = await render();
    expect(payload).not.toContain('<@&g1>');
  });
});
