import type { SKRSContext2D } from '@napi-rs/canvas';

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Faceted low-poly wash used as the default card art, so a member without a banner or
 * `/background` still gets the polygonal look of the reference cards.
 */
export function drawLowPoly(ctx: SKRSContext2D, w: number, h: number, accent: string, seed = 11): void {
  const random = mulberry(seed);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, w, h);

  const step = Math.round(Math.min(w, h) / 5);
  const cols = Math.ceil(w / step) + 2;
  const rows = Math.ceil(h / step) + 2;
  const points: { x: number; y: number }[][] = [];

  for (let r = 0; r < rows; r += 1) {
    const line: { x: number; y: number }[] = [];
    for (let c = 0; c < cols; c += 1) {
      line.push({
        x: c * step - step / 2 + (random() - 0.5) * step * 0.7,
        y: r * step - step / 2 + (random() - 0.5) * step * 0.7,
      });
    }
    points.push(line);
  }

  const facet = (a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
    const light = random() > 0.5;
    ctx.fillStyle = light
      ? `rgba(255, 255, 255, ${0.02 + random() * 0.09})`
      : `rgba(6, 6, 14, ${0.04 + random() * 0.16})`;
    ctx.fill();
  };

  for (let r = 0; r < rows - 1; r += 1) {
    for (let c = 0; c < cols - 1; c += 1) {
      const tl = points[r]![c]!;
      const tr = points[r]![c + 1]!;
      const bl = points[r + 1]![c]!;
      const br = points[r + 1]![c + 1]!;
      if (random() > 0.5) {
        facet(tl, tr, bl);
        facet(tr, br, bl);
      } else {
        facet(tl, tr, br);
        facet(tl, br, bl);
      }
    }
  }
}
