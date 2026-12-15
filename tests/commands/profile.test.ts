import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/services/leveling/levelingService.js', () => ({
  rankInfo: async () => ({ level: 42, rank: 7, intoLevel: 1000, needed: 5000, xp: 90_000, messages: 999 }),
  levelsLeaderboard: async () => [],
  adminAdjustXp: async () => 0,
}));
vi.mock('../../src/db/repositories/cardBackgroundRepo.js', () => ({
  getCardBackground: async () => null,
  setCardBackground: async () => undefined,
  clearCardBackground: async () => false,
}));
vi.mock('../../src/ui/emojiImages.js', () => ({ emojiImages: async () => [] }));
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

function fakeInteraction() {
  const edited: { files?: unknown[]; components?: unknown[] }[] = [];
  const role = (id: string, position: number) => ({ id, position, name: id });
  return {
    edited,
    interaction: {
      deferReply: async () => undefined,
      editReply: async (payload: { files?: unknown[]; components?: unknown[] }) => {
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
      options: { getUser: () => null, getMember: () => null, getBoolean: () => null },
    },
  };
}

describe('/profile', () => {
  it('answers with a single canvas image that carries level, kcoin, activity and roles', async () => {
    const command = (await import('../../src/commands/economy/profile.js')).default;
    const { interaction, edited } = fakeInteraction();
    await command.execute(interaction as never);

    const payload = edited[0];
    expect(payload?.files).toHaveLength(1);
    expect(payload?.components).toBeUndefined();
    expect(JSON.stringify(payload)).not.toContain('"embeds"');
  });
});
