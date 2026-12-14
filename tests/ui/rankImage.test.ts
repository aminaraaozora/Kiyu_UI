import { describe, expect, it, vi } from 'vitest';
import { renderRankCard } from '../../src/ui/rankImage.js';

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
  barLabel: 'Hoạt động chat',
  caption: 'Còn 42.337 XP nữa để lên lvl 157',
  pill: '12.345 tin nhắn',
  accent: '#7c3aed',
};

describe('renderRankCard', () => {
  it('draws a 960x300 PNG', async () => {
    const png = await renderRankCard(base);
    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(size(png)).toEqual({ width: 960, height: 300 });
  });

  it('still renders without an avatar or a valid background', async () => {
    const png = await renderRankCard({ ...base, avatar: null, background: Buffer.from('not an image') });
    expect(png.length).toBeGreaterThan(1000);
  });

  it('survives a zero-length level so the bar cannot divide by zero', async () => {
    const png = await renderRankCard({ ...base, level: 0, intoLevel: 0, needed: 0 });
    expect(size(png).width).toBe(960);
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
