import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/ui/rankImage.js', () => ({
  renderRankAttachment: async () => null,
  fetchAvatarBuffer: async () => null,
}));
vi.mock('../../src/services/leveling/levelingService.js', () => ({
  rankInfo: async () => ({ level: 19, rank: 3, intoLevel: 377_663, needed: 420_000, xp: 2_100_000, messages: 12_345 }),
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

describe('/level without canvas', () => {
  it('falls back to the Components V2 text card instead of failing', async () => {
    const command = (await import('../../src/commands/leveling/level.js')).default;
    const edited: { components?: unknown[] }[] = [];
    await command.execute({
      deferReply: async () => undefined,
      editReply: async (payload: { components?: unknown[] }) => {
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
      member: null,
      options: { getUser: () => null, getMember: () => null, getBoolean: () => null },
    } as never);

    expect(edited.at(-1)?.components).toHaveLength(1);
    expect(JSON.stringify(edited.at(-1))).toContain('lvl 19');
  });
});
