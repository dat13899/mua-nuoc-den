// Cống: wooden sluice gates on the side channels. Open one and the river pours into the lowland
// around it (a local flood zone in DeltaWorld); shut it and the water drains back out.
// A tool, not a key: drown a fire, soak a horde before the shock, or cut a path with water.

export interface Sluice {
  x: number;
  y: number;
  open: boolean;
  /** amount is how far the flood has filled (0..1); level is the water height it fills to */
  zone: { x: number; y: number; r: number; amount: number; level: number };
}

const snap = (v: number) => Math.round(v / 2) * 2;

export function placeSluices(
  count: number,
  W: number,
  H: number,
  elevAt: (x: number, y: number) => number,
  depthAt: (x: number, y: number) => number,
  blocked: (x: number, y: number) => boolean
): Sluice[] {
  const out: Sluice[] = [];
  for (let i = 0; i < 8000 && out.length < count; i++) {
    const x = 200 + Math.random() * (W - 400);
    const y = 300 + Math.random() * (H - 420);
    const e = elevAt(x, y);
    if (e < 0.32 || e > 0.48 || depthAt(x, y) > 0 || blocked(x, y)) continue;
    // On a bank: deep water within reach on one side, dry lowland on the other
    let nearWater = false;
    for (let a = 0; a < 6.28 && !nearWater; a += 0.5) if (depthAt(x + Math.cos(a) * 90, y + Math.sin(a) * 90) > 0.05) nearWater = true;
    if (!nearWater || out.some((s) => Math.hypot(s.x - x, s.y - y) < 700)) continue;
    out.push({ x: snap(x), y: snap(y), open: false, zone: { x, y, r: 300, amount: 0, level: e + 0.05 } });
  }
  return out;
}

/** Ramp each zone toward its gate's state; returns true while any water level is still moving */
export function updateSluices(sluices: Sluice[], dt: number): boolean {
  let moving = false;
  for (const s of sluices) {
    const target = s.open ? 1 : 0;
    const z = s.zone;
    if (Math.abs(z.amount - target) < 1e-4) continue;
    z.amount += Math.sign(target - z.amount) * Math.min(Math.abs(target - z.amount), dt * 0.2);
    moving = true;
  }
  return moving;
}

export function renderSluice(ctx: CanvasRenderingContext2D, s: Sluice, time: number, near: boolean) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(s.x + x, s.y + y, w, h);
  };
  r('rgba(10, 14, 8, 0.35)', -26, -2, 52, 6);
  // Two heavy posts and a crossbeam with a wooden wheel
  r('#2a1c0e', -22, -50, 8, 50);
  r('#6a4a28', -20, -50, 4, 48);
  r('#2a1c0e', 14, -50, 8, 50);
  r('#6a4a28', 16, -50, 4, 48);
  r('#2a1c0e', -24, -54, 48, 6);
  r('#8a6236', -22, -54, 44, 2);
  const turn = s.open ? Math.floor(time * 3) % 4 : 0;
  r('#3a2410', -6, -66, 12, 12);
  r('#a87a44', -4, -64, 8, 8);
  r('#3a2410', -1 + (turn % 2 ? -2 : 0), -64 + (turn > 1 ? 2 : 0), 2, 8);
  // The gate boards: down when shut, hauled up when open with water roaring under them
  const lift = s.open ? 20 : 0;
  for (let i = 0; i < 4; i++) {
    r('#1a120a', -14, -36 + i * 8 - lift, 28, 8);
    r(i % 2 ? '#7a5230' : '#8a6038', -12, -34 + i * 8 - lift, 24, 6);
  }
  if (s.open) {
    for (let i = 0; i < 5; i++) {
      const k = (time * 2 + i / 5) % 1;
      ctx.fillStyle = 'rgba(220, 236, 240, 0.8)';
      ctx.fillRect(s.x - 12 + i * 5, s.y - 14 + Math.round(k * 8) * 2, 4, 2);
    }
    r('rgba(200, 228, 236, 0.6)', -16, -2, 32, 4);
  }
  if (near) {
    const b = Math.floor(time * 4) % 2 ? 2 : 0;
    r('#fff0a0', -2, -78 - b, 4, 4);
  }
}
