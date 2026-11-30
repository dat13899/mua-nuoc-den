// Village fishing gear left along the river (from the delta's own tools): lờ, bamboo fish traps
// sunk in the shallows that fill with fish while the tide is in, and câu cắm, rods staked on the
// bank that bend when something bites. Empty a lờ when the tide drops; yank a rod while it bobs.

export interface Gear {
  kind: 'LO' | 'CAU';
  x: number;
  y: number;
  /** Lờ: how full of fish, 0..1 */
  fill: number;
  /** Câu: seconds until the next bite; negative while a fish is on the line */
  bite: number;
  /** Lờ: seconds before it can clamp another leg */
  snapCd: number;
  submerged: boolean;
}

export function placeGear(W: number, H: number, depthAt: (x: number, y: number) => number, avoid: (x: number, y: number) => boolean): Gear[] {
  const out: Gear[] = [];
  const far = (x: number, y: number) => out.every((g) => Math.hypot(g.x - x, g.y - y) > 160);
  for (let i = 0; i < 20000 && out.length < 18; i++) {
    const x = 120 + Math.random() * (W - 240);
    const y = 200 + Math.random() * (H - 320);
    if (avoid(x, y) || !far(x, y)) continue;
    const d = depthAt(x, y);
    const lo = out.filter((g) => g.kind === 'LO').length;
    if (lo < 8 && d > 0.015 && d < 0.07) out.push({ kind: 'LO', x: snap(x), y: snap(y), fill: Math.random() * 0.5, bite: 0, snapCd: 0, submerged: true });
    else if (out.length - lo < 10 && d < 0.003 && depthAt(x, y - 50) > 0.03) out.push({ kind: 'CAU', x: snap(x), y: snap(y), fill: 0, bite: 10 + Math.random() * 40, snapCd: 0, submerged: false });
  }
  return out;
}

const snap = (v: number) => Math.round(v / 2) * 2;

export function updateGear(gear: Gear[], dt: number, depthAt: (x: number, y: number) => number) {
  for (const g of gear) {
    g.snapCd = Math.max(0, g.snapCd - dt);
    if (g.kind === 'LO') {
      g.submerged = depthAt(g.x, g.y) > 0.01;
      if (g.submerged) g.fill = Math.min(1, g.fill + dt / 90);
    } else {
      g.bite -= dt;
      // A bite lasts six seconds; miss it and the fish strips the bait
      if (g.bite < -6) g.bite = 15 + Math.random() * 45;
    }
  }
}

export function renderGear(ctx: CanvasRenderingContext2D, g: Gear, time: number, near: boolean) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(snap(g.x + x), snap(g.y + y), w, h);
  };
  if (g.kind === 'LO') {
    // A woven bamboo cone lying on its side, tied to a marker stake; only the top shows at high tide
    const sink = g.submerged ? 8 : 0;
    r('#3a2a12', 10, -34, 2, 34);
    r('#c83a2a', 8, -36, 6, 4);
    if (!g.submerged) r('rgba(20, 14, 6, 0.35)', -16, 0, 32, 4);
    r('#4a3418', -16, -14 + sink, 30, 14 - sink);
    for (let x = -14; x < 12; x += 4) r('#a8884a', x, -14 + sink, 2, 14 - sink);
    for (let y = -12 + sink; y < 0; y += 4) r('#c8a860', -16, y, 30, 2);
    r('#2a1e0c', 12, -10 + sink, 4, Math.max(2, 8 - sink));
    r('#8a6a34', -14, -12 + sink, 2, 2); // nut day buoc lo
    r('#8a6a34', 8, -12 + sink, 2, 2);
    if (!g.submerged) r('#e8e8d8', -6, -6, 1, 1); // mat ca trong lo
    if (!g.submerged && g.fill > 0.3) {
      // Fish flapping inside
      const f = Math.floor(time * 6) % 2;
      r('#c8d8d8', -8, -8 - f * 2, 6, 2);
      if (g.fill > 0.7) r('#c8d8d8', 2, -6 + f * 2, 6, 2);
    }
  } else {
    // A bamboo rod staked in the bank, leaning over the water; it bends and twitches on a bite
    const biting = g.bite < 0;
    const tw = biting ? Math.round(Math.sin(time * 18)) * 2 : 0;
    r('#3a2a12', -2, -4, 4, 6);
    for (let k = 0; k <= 20; k++) {
      const bend = biting ? Math.round((k * k) / 40) * 2 : 0;
      r(k % 6 === 5 ? '#e0e0a0' : '#8a9a42', -2 + Math.round(k * 0.3) * 2 * 0.5, -6 - k * 2 + bend + (k > 14 ? tw : 0), 2, 2);
      if (k % 6 === 0) r('#5a6a2a', -2 + Math.round(k * 0.3) * 2 * 0.5, -6 - k * 2 + bend + (k > 14 ? tw : 0), 1, 1); // mat tre can cau
    }
    // Line hanging from the tip to a red float out on the water; the float ducks under on a bite
    const tipY = biting ? -26 + tw : -46;
    for (let y = tipY; y > tipY - 14; y -= 4) r('rgba(230, 230, 220, 0.55)', 4, y, 2, 2);
    if (!biting || Math.floor(time * 6) % 2) r('#e83a2a', 2, tipY - 18, 4, 4);
    if (!biting) r('#f8f8f8', 3, tipY - 17, 2, 1); // soc trang tren phao
    if (biting) r('rgba(220, 236, 240, 0.7)', -2, tipY - 14, 12, 2);
  }
  if (near) {
    const b = Math.floor(time * 4) % 2 ? 2 : 0;
    r('#fff0a0', -2, -60 - b, 4, 4);
  }
}
