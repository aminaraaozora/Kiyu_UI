import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db/repositories/economyRepo.js', () => ({
  getMember: async () => ({
    bio: 'Chơi game 🎮 <:crown:123>',
    economy: { balance: 12345, totalWagered: 3330, gamesPlayed: 5, dailyStreak: 3 },
  }),
  setBio: async () => undefined,
}));
vi.mock('../../src/services/leveling/levelingService.js', () => ({
  rankInfo: async () => ({ level: 2, rank: 1, xp: 320, messages: 16, intoLevel: 65, needed: 220 }),
}));
vi.mock('../../src/db/repositories/cardBackgroundRepo.js', () => ({ getCardBackground: async () => null }));
vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ prefix: 'k', locale: 'vi', emojiSlots: ['<:crown:123>'] }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

const member = {
  displayName: 'Tích cực 5k/1 ngày',
  joinedTimestamp: Date.now() - 86_400_000,
  guild: { id: 'g1', name: 'Aozorians' },
  roles: { cache: new Map([['r1', { id: 'r1', name: '👑 | Quản Trị Viên', position: 3 }]]) },
  permissions: { has: () => true },
};

describe('prefix Kprofile', () => {
  it('delivers a reply through the prefix shim', async () => {
    const { runPrefixCommand } = await import('../../src/core/prefix.js');
    const command = (await import('../../src/commands/economy/profile.js')).default;
    const sent: unknown[] = [];

    const message = {
      author: {
        id: 'u1',
        username: 'kiyu',
        displayName: 'Tích cực 5k/1 ngày',
        banner: null,
        displayAvatarURL: () => 'https://cdn.example/a.png',
        bannerURL: () => null,
      },
      member,
      guild: { id: 'g1', name: 'Aozorians', iconURL: () => null },
      guildId: 'g1',
      channelId: 'c1',
      channel: {
        isSendable: () => true,
        sendTyping: async () => undefined,
        send: async (payload: unknown) => {
          sent.push(payload);
          return { delete: async () => undefined, edit: async () => undefined };
        },
      },
      client: { cooldowns: { hit: () => 0, clear: () => undefined } },
      createdTimestamp: Date.now(),
    };

    await runPrefixCommand(message as never, { command: command as never, args: [], prefix: 'k' });

    expect(sent).toHaveLength(1);
    expect(JSON.stringify(sent[0])).not.toContain('"embeds"');
  });
});
