import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
const owner = 'aminaraaozora';
const out = resolve(import.meta.dirname, '..', 'assets', 'emojis', 'author.png');
const res = await globalThis.fetch(`https://github.com/${owner}.png?size=256`);
if (!res.ok) throw new Error(`avatar download failed: HTTP ${res.status}`);
const raw = Buffer.from(await res.arrayBuffer());
// GitHub serves whatever format the user uploaded; the emoji pipeline only reads PNG.
let png = raw;
if (raw.subarray(1, 4).toString() !== 'PNG') {
    const decoded = jpeg.decode(raw, {
        useTArray: true
    });
    const image = new PNG({
        width: decoded.width,
        height: decoded.height
    });
    image.data = Buffer.from(decoded.data);
    png = PNG.sync.write(image);
}
writeFileSync(out, png);
console.log(`wrote ${out} (${png.length} bytes)`);
console.log('next: npm run emojis:sync -- --force author');
