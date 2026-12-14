import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { normalizeBackground } from '../../src/ui/rankImage.js';

describe('normalizeBackground', () => {
  it('crops any image into a 16:9 PNG', async () => {
    const source = createCanvas(400, 900);
    const ctx = source.getContext('2d');
    ctx.fillStyle = '#7c3aed';
    ctx.fillRect(0, 0, 400, 900);
    const png = await normalizeBackground(await source.encode('png'), 320);

    expect(png.subarray(1, 4).toString()).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(320);
    expect(png.readUInt32BE(20)).toBe(180);
  });
});
