// Mộ ông bà: whitewashed family tombs standing in the fields, the way they do across the delta.
// Light incense at one by day (a coconut as the offering) and the ancestors watch over you that night.

export interface Tomb {
  x: number;
  y: number;
  seed: number;
  /** Day number it was last tended (-1 never) */
  tendedDay: number;
}

const snap = (v: number) => Math.round(v / 2) * 2;

export function placeTombs(
  count: number,
  W: number,
  H: number,
  elevAt: (x: number, y: number) => number,
  blocked: (x: number, y: number) => boolean
): Tomb[] {
  const out: Tomb[] = [];
  for (let i = 0; i < 6000 && out.length < count; i++) {
    const x = 160 + Math.random() * (W - 320);
    const y = 260 + Math.random() * (H - 380);
    const e = elevAt(x, y);
    if (e < 0.58 || e > 0.9 || blocked(x, y)) continue;
    if (out.some((t) => Math.hypot(t.x - x, t.y - y) < 260)) continue;
    out.push({ x: snap(x), y: snap(y), seed: Math.random() * 100, tendedDay: -1 });
  }
  return out;
}

export function renderTomb(ctx: CanvasRenderingContext2D, t: Tomb, time: number, night: boolean, tended: boolean, near: boolean) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(t.x + x, t.y + y, w, h);
  };
  const lime = night ? '#7a7a74' : '#e8e4d8';
  const limeSh = night ? '#4a4a46' : '#b8b2a2';
  const moss = night ? '#2a3a22' : '#6a7a3a';
  r('rgba(10, 14, 8, 0.35)', -26, -2, 52, 6);
  // Stepped base, then the mound with its rounded top, all whitewashed and weathered
  r(limeSh, -24, -8, 48, 8);
  r(lime, -24, -10, 48, 4);
  r(limeSh, -18, -22, 36, 12);
  r(lime, -18, -24, 36, 4);
  r(lime, -14, -30, 28, 6);
  r(moss, -24, -6, 6, 2);
  r(moss, 14, -18, 4, 2);
  r(moss, -10, -26, 2, 2); // reu moc them tren mo
  r(limeSh, -20, -12, 2, 2); // vet nut voi
  r(limeSh, 16, -8, 2, 2);
  // Headstone with a carved name and a little roof
  r('#3a3630', -6, -44, 12, 20);
  r('#5a564e', -4, -42, 8, 16);
  r('#c8a040', -2, -40, 4, 2);
  r('#c8a040', -2, -36, 4, 2);
  r('#c8a040', -2, -32, 4, 2);
  r('#8a6a30', -2, -38, 4, 1); // dong chu khac them
  r('#8a6a30', -2, -34, 2, 1);
  r('#8a3a2a', -10, -48, 20, 4);
  r('#a84a34', -8, -50, 16, 2);
  // Incense bowl in front; sticks smoking and a candle flame if tended
  r('#6a5a3a', -4, -14, 8, 4);
  r('#8a7a4a', -3, -13, 6, 1); // tro nhang trong bat
  r('#c8c0a8', -2, -13, 1, 1); // tan nhang
  if (tended) {
    for (let i = 0; i < 3; i++) {
      r('#8a2a1e', -2 + i * 2, -20, 1, 6);
      const k = (time * 0.6 + i / 3 + t.seed) % 1;
      ctx.globalAlpha = 0.5 * (1 - k);
      r('#d8d4cc', -2 + i * 2 + Math.round(Math.sin(k * 6 + i) * 2) * 2, -22 - Math.round(k * 14) * 2, 2, 2);
      ctx.globalAlpha = 1;
    }
  }
  if (night) {
    const flick = Math.floor(time * 6 + t.seed) % 3;
    r(tended ? (flick ? '#ffd27a' : '#ffb04a') : '#8a6a3a', 6, -16, 2, 2);
    if (tended) {
      ctx.globalAlpha = 0.2;
      r('#ffd27a', 0, -22, 14, 12);
      ctx.globalAlpha = 1;
    }
  }
  if (near && !tended) {
    const b = Math.floor(time * 4) % 2 ? 2 : 0;
    r('#fff0a0', -2, -62 - b, 4, 4);
  }
}
