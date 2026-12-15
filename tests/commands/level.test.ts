import { describe, expect, it, vi } from 'vitest';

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
      guild: { id: 'g1', memberCount: 120 },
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

describe('/level', () => {
  it('answers with the canvas image only, no embed and no Components V2 card', async () => {
    const command = (await import('../../src/commands/leveling/level.js')).default;
    const { interaction, edited } = fakeInteraction();
    await command.execute(interaction as never);

    const payload = edited[0];
    expect(payload?.files).toHaveLength(1);
    expect(payload?.components).toBeUndefined();
    expect(JSON.stringify(payload)).not.toContain('"embeds"');
  });

  it('keeps /rank as an alias so old muscle memory still works', async () => {
    const command = (await import('../../src/commands/leveling/level.js')).default;
    expect(command.aliases).toContain('rank');
  });
});
