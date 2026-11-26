// Ruộng lúa: flooded rice plots on the high ground, each ringed by a raised earth dike.
// The rice sways in the wind; mud slows the drowned wading through; you can cut a plot once a day
// for a little money; fire turns it to black stubble for the rest of the run.

export interface Paddy {
  x: number;
  y: number;
  w: number;
  h: number;
  burnt: boolean;
  harvested: boolean;
  seed: number;
}

const snap = (v: number) => Math.round(v / 2) * 2;

export function placePaddies(
  count: number,
  W: number,
  H: number,
  elevAt: (x: number, y: number) => number,
  blocked: (x: number, y: number, w: number, h: number) => boolean
): Paddy[] {
  const out: Paddy[] = [];
  for (let i = 0; i < 6000 && out.length < count; i++) {
    const w = 120 + Math.floor(Math.random() * 4) * 20;
    const h = 80 + Math.floor(Math.random() * 3) * 16;
    const x = snap(140 + Math.random() * (W - 280 - w));
    const y = snap(240 + Math.random() * (H - 360 - h));
    // Flat, dry high ground only: all four corners and the middle in the same band
    const pts = [elevAt(x, y), elevAt(x + w, y), elevAt(x, y + h), elevAt(x + w, y + h), elevAt(x + w / 2, y + h / 2)];
    if (pts.some((e) => e < 0.56 || e > 0.85) || Math.max(...pts) - Math.min(...pts) > 0.12) continue;
    if (blocked(x, y, w, h)) continue;
    if (out.some((p) => x < p.x + p.w + 40 && x + w + 40 > p.x && y < p.y + p.h + 40 && y + h + 40 > p.y)) continue;
    out.push({ x, y, w, h, burnt: false, harvested: false, seed: Math.random() * 100 });
  }
  return out;
}

export function paddyAt(paddies: Paddy[], x: number, y: number): Paddy | null {
  for (const p of paddies) if (x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h) return p;
  return null;
}

export function renderPaddy(ctx: CanvasRenderingContext2D, p: Paddy, time: number, wind: number, night: boolean) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  // Water in the plot, with a sky sheen along the top edge
  r(p.burnt ? '#2a2a22' : night ? '#24343a' : '#5a7e74', p.x, p.y, p.w, p.h);
  if (!p.burnt) r(night ? '#34484e' : '#8ab0a4', p.x + 4, p.y + 4, p.w - 8, 2);
  // Rice in clumps of two or three stalks; they lean with the wind and ripple in a wave across the plot
  for (let row = 0; row < p.h - 6; row += 6) {
    for (let col = 0; col < p.w - 6; col += 6) {
      const x = p.x + 4 + col + (row % 12 ? 2 : 0);
      const y = p.y + 8 + row;
      const hsh = ((col * 7 + row * 13 + Math.round(p.seed)) % 5) * 2;
      if (p.burnt) {
        if (hsh < 6) r('#120e0a', x, y - 2, 2, 2);
        continue;
      }
      const lean = Math.round(Math.sin(time * 1.6 - col * 0.05 + row * 0.02 + p.seed) * (1 + wind * 2));
      const tall = p.harvested ? 2 : 6 + (hsh % 4);
      const stem = night ? '#1e3a1e' : '#3e7a2e';
      const tip = night ? '#2e4e24' : hsh > 4 ? '#9ac85a' : '#6aaa3e';
      r(stem, x, y - tall + 2, 2, tall);
      if (hsh > 2) r(stem, x + 2, y - tall + 4, 2, tall - 2);
      if (!p.harvested) {
        r(tip, x + lean * 2, y - tall, 2, 2);
        if (hsh > 2) r(tip, x + 2 + lean * 2, y - tall + 2, 2, 2);
        if (hsh === 8) r(night ? '#5a5a2a' : '#e0c868', x + lean * 2, y - tall - 2, 2, 2); // ripening heads
      }
    }
  }
  // Raised earth dike all round: lit top, shaded outer face
  const dk = night ? '#3a2e1e' : '#8a6a42';
  const lit = night ? '#4a3e2a' : '#b8935a';
  const sh = night ? '#241c12' : '#5a4228';
  r(dk, p.x - 4, p.y - 4, p.w + 8, 4);
  r(lit, p.x - 4, p.y - 6, p.w + 8, 2);
  r(dk, p.x - 4, p.y + p.h, p.w + 8, 4);
  r(lit, p.x - 4, p.y + p.h - 2, p.w + 8, 2);
  r(sh, p.x - 4, p.y + p.h + 4, p.w + 8, 2);
  r(dk, p.x - 4, p.y - 4, 4, p.h + 8);
  r(dk, p.x + p.w, p.y - 4, 4, p.h + 8);
  r(lit, p.x - 4, p.y - 4, 2, p.h + 8);
  // A gap in the dike where water is let in
  r(p.burnt ? '#2a2a22' : '#5a7e74', p.x + Math.round(p.w / 2 / 2) * 2, p.y + p.h, 8, 4);
}
