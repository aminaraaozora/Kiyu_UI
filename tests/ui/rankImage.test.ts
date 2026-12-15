import { describe, expect, it, vi } from 'vitest';
import { renderLevelUpBanner, renderRankAnimation, renderRankCard } from '../../src/ui/rankImage.js';

function size(png: Buffer): { width: number; height: number } {
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

const base = {
  displayName: 'Dabido',
  handle: 'jigenator',
  level: 156,
  rank: 3146,
  intoLevel: 377_663,
  needed: 420_000,
  barLabel: 'Chat Activity',
  caption: 'Còn 42.337 XP nữa để lên lvl 157',
  pill: '12.345 tin nhắn',
  accent: '#7c3aed',
  rows: [
    { icon: 'xp' as const, label: 'Global XP', value: '2.100.000' },
    { icon: 'chat' as const, label: 'Chat Activity', value: '12.345' },
  ],
  roles: ['Owner', 'Verified'],
  rolesLabel: 'Vai trò',
  footer: 'Tham gia 1 năm trước',
};

describe('renderRankCard', () => {
  it('draws the wide level card', async () => {
    const png = await renderRankCard(base);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(size(png)).toEqual({ width: 1024, height: 512 });
  });

  it('still renders without an avatar or a valid background', async () => {
    const png = await renderRankCard({ ...base, avatar: null, background: Buffer.from('not an image') });
    expect(png.length).toBeGreaterThan(1000);
  });

  it('survives a zero-length level so the bar cannot divide by zero', async () => {
    const png = await renderRankCard({ ...base, level: 0, intoLevel: 0, needed: 0 });
    expect(size(png).width).toBe(1024);
  });

  it('changes the output when the level changes', async () => {
    const a = await renderRankCard(base);
    const b = await renderRankCard({ ...base, level: 157, rank: 1 });
    expect(a.equals(b)).toBe(false);
  });
});

describe('canvas availability', () => {
  it('falls back instead of throwing when the native module is missing', async () => {
    vi.resetModules();
    vi.doMock('@napi-rs/canvas', () => {
      throw new Error('MODULE_NOT_FOUND');
    });
    const mod = await import('../../src/ui/rankImage.js');
    await expect(mod.renderRankCard(base)).rejects.toThrow('canvas-unavailable');
    expect(await mod.renderRankAttachment(base)).toBeNull();
    vi.doUnmock('@napi-rs/canvas');
    vi.resetModules();
  });
});

describe('rainbow bar animation', () => {
  it('encodes the card as an animated GIF', async () => {
    const gif = await renderRankAnimation({ ...base, variant: 'profile' });

    expect(gif.subarray(0, 6).toString()).toBe('GIF89a');
    expect(gif.length).toBeGreaterThan(10_000);
  });

  it('produces more than one frame so the colour actually moves', async () => {
    const gif = await renderRankAnimation({ ...base, variant: 'profile' });
    let frames = 0;
    for (let i = 0; i < gif.length - 2; i += 1) {
      if (gif[i] === 0x21 && gif[i + 1] === 0xf9) frames += 1;
    }

    expect(frames).toBeGreaterThan(8);
  });
});

describe('level up banner', () => {
  it('draws a single wide banner with both levels', async () => {
    const png = await renderLevelUpBanner({ from: 201, to: 202 });

    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(size(png)).toEqual({ width: 900, height: 190 });
  });
});

describe('card shapes', () => {
  it('renders one wide card for level and one square card for profile', async () => {
    const { renderRankCard } = await import('../../src/ui/rankImage.js');
    const level = await renderRankCard({ ...base, variant: 'level' });
    const profile = await renderRankCard({ ...base, variant: 'profile' });

    expect(size(level)).toEqual({ width: 1024, height: 512 });
    expect(size(profile)).toEqual({ width: 600, height: 600 });
  });
});
