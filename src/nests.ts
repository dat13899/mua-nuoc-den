// Ổ Người Chìm: sleeping nests out on the mud flats guarding a chest (They Are Billions-style
// risk/reward). Sneak in and loot quietly, or a gunshot nearby / a clumsy rummage wakes the lot.

export interface Nest {
  id: number;
  x: number;
  y: number;
  sleepers: number;
  awake: boolean;
  looted: boolean;
  seed: number;
}

export function placeNests(
  count: number,
  seed: number,
  W: number,
  H: number,
  village: { x: number; y: number },
  elevAt: (x: number, y: number) => number
): Nest[] {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const out: Nest[] = [];
  for (let tries = 0; tries < 4000 && out.length < count; tries++) {
    const x = 160 + rnd() * (W - 320);
    const y = 260 + rnd() * (H - 380);
    const e = elevAt(x, y);
    if (e < 0.28 || e > 0.5) continue;
    if (Math.hypot(x - village.x, y - village.y) < 520) continue;
    if (out.some((n) => Math.hypot(n.x - x, n.y - y) < 500)) continue;
    out.push({ id: out.length + 1, x: Math.round(x / 2) * 2, y: Math.round(y / 2) * 2, sleepers: 5 + Math.floor(rnd() * 4), awake: false, looted: false, seed: Math.floor(rnd() * 1000) });
  }
  return out;
}

/** Curled bodies half-sunk in mud around a barnacled chest; they breathe while asleep */
export function renderNest(ctx: CanvasRenderingContext2D, n: Nest, time: number, near: boolean) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round((n.x + x) / 2) * 2, Math.round((n.y + y) / 2) * 2, w, h);
  };
  r('rgba(30, 22, 14, 0.45)', -60, -10, 120, 24);
  if (!n.awake) {
    for (let i = 0; i < n.sleepers; i++) {
      const a = (i / n.sleepers) * Math.PI * 2 + n.seed;
      const bx = Math.cos(a) * 44;
      const by = Math.sin(a) * 18;
      const breathe = Math.round(Math.sin(time * 1.5 + i) * 1) * 2;
      // A drowned body curled on its side, half in the mud: outline, pale skin, rags, wet hair
      r('#141a16', bx - 14, by - 10 - breathe, 28, 12 + breathe);
      r('#8ea592', bx - 12, by - 8 - breathe, 24, 8 + breathe);
      r('#a9bea8', bx - 12, by - 8 - breathe, 24, 2);
      r('#55553f', bx - 4, by - 6 - breathe, 12, 6 + breathe);
      r('#1a2220', bx + 8, by - 10 - breathe, 8, 8);
      r('#3f6a34', bx + 10, by - 2, 4, 2);
      r('#5a4a30', bx - 14, by, 28, 4); // mud lapping over them
    }
    // Zzz rising out of the mud
    const z = (time * 0.6 + n.seed) % 1;
    ctx.globalAlpha = 1 - z;
    r('#9fc4c8', 20, -30 - z * 30, 6, 2);
    r('#9fc4c8', 24, -28 - z * 30, 2, 2);
    r('#9fc4c8', 20, -26 - z * 30, 6, 2);
    ctx.globalAlpha = 1;
  }
  if (!n.looted) {
    r('#2a1a0e', -12, -16, 24, 16);
    r('#6a4a2a', -10, -16, 20, 12);
    r('#8a6a3a', -10, -16, 20, 2);
    r('#c8c0a8', -8, -12, 2, 2); // barnacles
    r('#c8c0a8', 6, -8, 2, 2);
    r('#e8c040', -2, -10, 4, 4); // lock
    if (near) {
      const b = Math.floor(time * 4) % 2 ? 2 : 0;
      r('#fff0a0', -2, -30 - b, 4, 4);
    }
  } else {
    r('#4a3a24', -10, -6, 20, 6); // opened, empty
  }
}
