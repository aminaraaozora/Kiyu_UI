import { describe, expect, it } from 'vitest';
import { encodeGif } from '../../src/ui/gifWriter.js';

interface DecodedFrame {
  left: number;
  top: number;
  width: number;
  height: number;
  delay: number;
  indices: Uint8Array;
}

function decodeLzw(data: Uint8Array, minCodeSize: number, expected: number): Uint8Array {
  const clear = 1 << minCodeSize;
  const end = clear + 1;
  const out: number[] = [];
  let codeSize = minCodeSize + 1;
  let table: number[][] = [];
  let previous: number[] | null = null;
  let bit = 0;

  const reset = () => {
    table = [];
    for (let i = 0; i < clear; i += 1) table.push([i]);
    table.push([], []);
    codeSize = minCodeSize + 1;
  };
  reset();

  while (bit + codeSize <= data.length * 8) {
    let code = 0;
    for (let i = 0; i < codeSize; i += 1) {
      code |= ((data[(bit + i) >> 3]! >> ((bit + i) & 7)) & 1) << i;
    }
    bit += codeSize;
    if (code === end) break;
    if (code === clear) {
      reset();
      previous = null;
      continue;
    }
    const entry: number[] = code < table.length ? table[code]! : [...previous!, previous![0]!];
    out.push(...entry);
    if (previous) {
      table.push([...previous, entry[0]!]);
      if (table.length === 1 << codeSize && codeSize < 12) codeSize += 1;
    }
    previous = entry;
    if (out.length >= expected) break;
  }

  return Uint8Array.from(out.slice(0, expected));
}

function decode(gif: Buffer): { width: number; height: number; frames: DecodedFrame[]; loops: boolean } {
  const width = gif.readUInt16LE(6);
  const height = gif.readUInt16LE(8);
  let at = 13;
  let loops = false;
  if (gif[10]! & 0x80) at += 3 * (1 << ((gif[10]! & 0x07) + 1));

  const frames: DecodedFrame[] = [];
  let delay = 0;
  while (at < gif.length) {
    const marker = gif[at]!;
    if (marker === 0x3b) break;

    if (marker === 0x21) {
      const label = gif[at + 1]!;
      if (label === 0xff) loops = true;
      let cursor = at + 2;
      const size = gif[cursor]!;
      if (label === 0xf9) delay = gif.readUInt16LE(cursor + 2);
      cursor += size + 1;
      while (gif[cursor] !== 0) cursor += gif[cursor]! + 1;
      at = cursor + 1;
      continue;
    }

    expect(marker).toBe(0x2c);
    const left = gif.readUInt16LE(at + 1);
    const top = gif.readUInt16LE(at + 3);
    const frameWidth = gif.readUInt16LE(at + 5);
    const frameHeight = gif.readUInt16LE(at + 7);
    let cursor = at + 10;
    if (gif[at + 9]! & 0x80) cursor += 3 * (1 << ((gif[at + 9]! & 0x07) + 1));
    const minCodeSize = gif[cursor]!;
    cursor += 1;

    const bytes: number[] = [];
    while (gif[cursor] !== 0) {
      const length = gif[cursor]!;
      for (let i = 0; i < length; i += 1) bytes.push(gif[cursor + 1 + i]!);
      cursor += length + 1;
    }

    frames.push({
      left,
      top,
      width: frameWidth,
      height: frameHeight,
      delay,
      indices: decodeLzw(Uint8Array.from(bytes), minCodeSize, frameWidth * frameHeight),
    });
    at = cursor + 1;
  }

  return { width, height, frames, loops };
}

const palette = Array.from({ length: 256 }, (_, i) => [i, (i * 5) % 256, (i * 11) % 256]);

describe('encodeGif', () => {
  it('round-trips a full frame', () => {
    const width = 96;
    const height = 64;
    const indices = new Uint8Array(width * height);
    for (let i = 0; i < indices.length; i += 1) indices[i] = (i * 37) % 256;

    const gif = encodeGif({ width, height, palette, frames: [{ indices, left: 0, top: 0, width, height, delayMs: 80 }] });
    const decoded = decode(gif);

    expect(gif.subarray(0, 6).toString()).toBe('GIF89a');
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(decoded.loops).toBe(true);
    expect(Array.from(decoded.frames[0]!.indices)).toEqual(Array.from(indices));
  });

  it('keeps the delay in hundredths of a second', () => {
    const gif = encodeGif({
      width: 4,
      height: 4,
      palette,
      frames: [{ indices: new Uint8Array(16), left: 0, top: 0, width: 4, height: 4, delayMs: 80 }],
    });

    expect(decode(gif).frames[0]!.delay).toBe(8);
  });

  it('carries only the changed rectangle on later frames', () => {
    const width = 200;
    const height = 120;
    const first = new Uint8Array(width * height);
    for (let i = 0; i < first.length; i += 1) first[i] = (i * 31) % 256;
    const patch = new Uint8Array(10 * 4).fill(9);

    const delta = encodeGif({
      width,
      height,
      palette,
      frames: [
        { indices: first, left: 0, top: 0, width, height, delayMs: 80 },
        { indices: patch, left: 12, top: 5, width: 10, height: 4, delayMs: 80 },
      ],
    });
    const whole = encodeGif({
      width,
      height,
      palette,
      frames: [
        { indices: first, left: 0, top: 0, width, height, delayMs: 80 },
        { indices: first, left: 0, top: 0, width, height, delayMs: 80 },
      ],
    });

    const decoded = decode(delta);
    expect(decoded.frames).toHaveLength(2);
    expect(decoded.frames[1]).toMatchObject({ left: 12, top: 5, width: 10, height: 4 });
    expect(Array.from(decoded.frames[1]!.indices)).toEqual(Array.from(patch));
    // The second frame should cost a fraction of a full repaint, not a copy of it.
    expect(delta.length).toBeLessThan(whole.length * 0.65);
  });
});
