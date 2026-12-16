import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db/repositories/economyRepo.js', () => ({
  getMember: async () => ({
    bio: 'Chơi game 🎮',
    economy: { balance: 12345, totalWagered: 3330, gamesPlayed: 5, dailyStreak: 3 },
  }),
  setBio: async () => undefined,
}));
vi.mock('../../src/services/leveling/levelingService.js', () => ({
  rankInfo: async () => ({ level: 2, rank: 1, xp: 320, messages: 16, intoLevel: 65, needed: 220 }),
}));
vi.mock('../../src/db/repositories/cardBackgroundRepo.js', () => ({
  getCardBackground: async () => null,
}));
vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi', emojiSlots: [] }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

function member() {
  return {
    displayName: 'Tích cực 5k/1 ngày',
    joinedTimestamp: Date.now() - 86_400_000,
    guild: { id: 'g1', name: 'Aozorians' },
    roles: { cache: new Map([['r1', { id: 'r1', name: '👑 | Quản Trị Viên', position: 3 }]]) },
  };
}

describe('/profile', () => {
  it('answers with a card instead of throwing', async () => {
    const command = (await import('../../src/commands/economy/profile.js')).default;
    const edited: { content?: string }[] = [];
    const interaction = {
      deferReply: async () => undefined,
      editReply: async (payload: { content?: string }) => {
        edited.push(payload);
      },
      guildId: 'g1',
      guild: { id: 'g1', name: 'Aozorians', iconURL: () => null },
      user: {
        id: 'u1',
        username: 'kiyu',
        displayName: 'Tích cực 5k/1 ngày',
        banner: null,
        displayAvatarURL: () => 'https://cdn.example/a.png',
        bannerURL: () => null,
      },
      member: member(),
      options: {
        getUser: () => null,
        getMember: () => member(),
        getBoolean: () => false,
      },
    };

    await command.execute(interaction as never);

    expect(edited[0]?.content).toContain('Đang xem hồ sơ');
    expect(JSON.stringify(edited.at(-1))).not.toContain('"embeds"');
  });
});
