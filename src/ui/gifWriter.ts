/**
 * Minimal GIF89a writer with per-frame rectangles.
 *
 * `gifenc` re-encodes the whole canvas for every frame, which is most of the cost of the
 * animated rank card even though only the XP bar changes. Frames here can carry their own
 * rectangle, so a card costs one full frame and then one thin strip per step.
 */

export interface GifFrame {
  /** Palette indices, `width * height` bytes. */
  indices: Uint8Array;
  left: number;
  top: number;
  width: number;
  height: number;
  delayMs: number;
}

export interface GifOptions {
  width: number;
  height: number;
  /** Up to 256 `[r, g, b]` triples; shorter tables are padded with black. */
  palette: number[][];
  frames: GifFrame[];
  /** Netscape loop count, 0 means forever. */
  loop?: number;
}

const DISPOSE_KEEP = 0x04;

export function encodeGif({ width, height, palette, frames, loop = 0 }: GifOptions): Buffer {
  const parts: Buffer[] = [];

  const header = Buffer.alloc(13);
  header.write('GIF89a', 0, 'ascii');
  header.writeUInt16LE(width, 6);
  header.writeUInt16LE(height, 8);
  header[10] = 0xf7; // global colour table present, 256 entries, 8 bits per channel
  parts.push(header);

  const table = Buffer.alloc(768);
  palette.slice(0, 256).forEach(([r, g, b], i) => {
    table[i * 3] = r ?? 0;
    table[i * 3 + 1] = g ?? 0;
    table[i * 3 + 2] = b ?? 0;
  });
  parts.push(table);

  if (loop >= 0) {
    parts.push(
      Buffer.concat([
        Buffer.from([0x21, 0xff, 0x0b]),
        Buffer.from('NETSCAPE2.0', 'ascii'),
        Buffer.from([0x03, 0x01, loop & 0xff, (loop >> 8) & 0xff, 0x00]),
      ]),
    );
  }

  for (const frame of frames) {
    const delay = Math.max(2, Math.round(frame.delayMs / 10));
    parts.push(
      Buffer.from([0x21, 0xf9, 0x04, DISPOSE_KEEP, delay & 0xff, (delay >> 8) & 0xff, 0x00, 0x00]),
    );

    const descriptor = Buffer.alloc(10);
    descriptor[0] = 0x2c;
    descriptor.writeUInt16LE(frame.left, 1);
    descriptor.writeUInt16LE(frame.top, 3);
    descriptor.writeUInt16LE(frame.width, 5);
    descriptor.writeUInt16LE(frame.height, 7);
    parts.push(descriptor);

    parts.push(Buffer.from([8]), pack(lzw(frame.indices, 8)));
  }

  parts.push(Buffer.from([0x3b]));
  return Buffer.concat(parts);
}

/** GIF wants LZW output split into length-prefixed blocks of at most 255 bytes. */
function pack(bytes: Uint8Array): Buffer {
  const blocks: Buffer[] = [];
  for (let at = 0; at < bytes.length; at += 255) {
    const slice = bytes.subarray(at, Math.min(at + 255, bytes.length));
    blocks.push(Buffer.from([slice.length]), Buffer.from(slice));
  }
  blocks.push(Buffer.from([0x00]));
  return Buffer.concat(blocks);
}

function lzw(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  const out: number[] = [];
  let codeSize = minCodeSize + 1;
  let bits = 0;
  let pending = 0;

  const emit = (code: number): void => {
    pending |= code << bits;
    bits += codeSize;
    while (bits >= 8) {
      out.push(pending & 0xff);
      pending >>= 8;
      bits -= 8;
    }
  };

  const dictionary = new Map<number, number>();
  let nextCode = endCode + 1;
  emit(clearCode);

  if (indices.length === 0) {
    emit(endCode);
    if (bits > 0) out.push(pending & 0xff);
    return Uint8Array.from(out);
  }

  let prefix = indices[0]!;
  for (let i = 1; i < indices.length; i += 1) {
    const value = indices[i]!;
    const key = (prefix << 8) | value;
    const known = dictionary.get(key);
    if (known !== undefined) {
      prefix = known;
      continue;
    }

    emit(prefix);
    if (nextCode < 4096) {
      dictionary.set(key, nextCode);
      nextCode += 1;
      if (nextCode > 1 << codeSize && codeSize < 12) codeSize += 1;
    } else {
      emit(clearCode);
      dictionary.clear();
      nextCode = endCode + 1;
      codeSize = minCodeSize + 1;
    }
    prefix = value;
  }

  emit(prefix);
  emit(endCode);
  if (bits > 0) out.push(pending & 0xff);
  return Uint8Array.from(out);
}
