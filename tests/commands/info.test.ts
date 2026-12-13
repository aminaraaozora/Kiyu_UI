import { describe, expect, it, vi } from 'vitest';

vi.mock('../../src/db/repositories/guildConfigRepo.js', () => ({
  getConfig: async () => ({ guildId: 'g1', prefix: 'k', locale: 'vi' }),
  updateConfig: async () => ({}),
  invalidateConfig: () => undefined,
}));

async function render(): Promise<string> {
  const info = (await import('../../src/commands/utility/info.js')).default;
  const edited: unknown[] = [];
  const interaction = {
    deferReply: async () => undefined,
    editReply: async (payload: unknown) => {
      edited.push(payload);
    },
    guildId: 'g1',
    client: { guilds: { cache: new Map([['g1', { memberCount: 30 }]]) }, commands: new Map() },
  };
  await info.execute(interaction as never);
  return JSON.stringify(edited[0]);
}

describe('/info', () => {
  it('renders the Components V2 card, never a classic embed', async () => {
    const body = await render();
    expect(body).toContain('Thông tin');
    expect(body).toContain('Thống kê');
    expect(body).toContain('Tài hệ thống');
    expect(body).toContain('Cập nhật gần nhất');
    expect(body).toContain('1 server');
    expect(body).toContain('30 thành viên');
    expect(body).toContain('CPU');
    expect(body).toContain('RAM');
    expect(body).not.toContain('embeds');
  });

  it('links every changelog hash and uses Discord timestamps', async () => {
    const body = await render();
    expect(body).toMatch(/<t:\d+:R>/);
    expect(body).toMatch(/https:\/\/github\.com\/aminaraaozora\/Kiyu_UI\/commit\/[0-9a-f]{7}/);
  });

  it('puts the author emoji and credit in the footer', async () => {
    const body = await render();
    expect(body).toContain('Made with');
    expect(body).toContain('aminaraaozora');
  });
});
