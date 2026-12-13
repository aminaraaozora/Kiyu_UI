import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ ...(await import('../../src/config/defaults.js')).DEFAULTS, guildId: 'g1', prefix: 'k' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

async function render(now?: number): Promise<string> {
  const info = (await import('../../src/commands/utility/info.js')).default;
  const edited: unknown[] = [];
  const interaction = {
    deferReply: async () => undefined,
    editReply: async (payload: unknown) => {
      edited.push(payload);
    },
    guildId: 'g1',
    client: {
      guilds: { cache: new Map([['g1', { memberCount: 30 }]]) },
      commands: new Map([['info', info]]),
      application: { emojis: { cache: new Map([['a', {}]]) } },
      user: { id: '123456789012345678' },
      uptime: 2 * 60 * 60 * 1000,
      shard: null,
    },
  };
  if (now) vi.setSystemTime(now);
  await info.execute(interaction as never);
  return JSON.stringify(edited[0]);
}

describe('/info', () => {
  it('renders the information card with stats, system and updates', async () => {
    const body = await render();
    expect(body).toContain('Thông tin');
    expect(body).toContain('Thống kê');
    expect(body).toContain('Tài hệ thống');
    expect(body).toContain('Cập nhật gần nhất');
    expect(body).toContain('1 server');
    expect(body).toContain('30 thành viên');
    expect(body).toContain('CPU');
    expect(body).toContain('RAM');
    expect(body).toContain('9af8944');
    expect(body).toContain('https://github.com/aminaraaozora/Kiyu_UI/commit/9af8944');
    expect(body).toContain('aminaraaozora.png');
    expect(body).toContain('Made with');
    expect(body).not.toContain('oauth2/authorize');
  });

  it('formats relative times', async () => {
    const { timeAgo } = await import('../../src/commands/utility/info.js');
    const now = Date.parse('2026-12-13T12:00:00Z');
    expect(timeAgo(now - 30_000, 'vi', now)).toBe('vừa xong');
    expect(timeAgo(now - 5 * 60_000, 'vi', now)).toBe('5 phút trước');
    expect(timeAgo(now - 3 * 3_600_000, 'vi', now)).toBe('3 giờ trước');
    expect(timeAgo(now - 2 * 86_400_000, 'en', now)).toBe('2 days ago');
  });
});
