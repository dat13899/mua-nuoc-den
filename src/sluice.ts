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

import { bake, blit } from './sprite_kit';
import { drawPropSheet } from './poi_sprites';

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
  const turn = s.open ? Math.floor(time * 3) % 4 : 0;
  const Z = 24 / 7;
  const b = bake(`sluice|${s.open ? 1 : 0}|${turn}`, 96, 128, 48, 113, (p) => {
    p.zoom(Z);
    // two heavy posts and a crossbeam with a wooden wheel
    p.rect(3, 8, 4, 25, '#2a1c0e');
    p.rect(4, 8, 2, 24, '#6a4a28');
    p.rect(21, 8, 4, 25, '#2a1c0e');
    p.rect(22, 8, 2, 24, '#6a4a28');
    p.rect(2, 6, 24, 3, '#2a1c0e');
    p.rect(3, 6, 22, 1, '#8a6236');
    p.box(11, 0, 6, 6, '#3a2410');
    p.rect(12, 1, 4, 4, '#a87a44');
    p.rect(13 + (turn % 2 ? -1 : 0), 1 + (turn > 1 ? 1 : 0), 1, 4, '#3a2410');
    p.px(12.5, 2, '#c89a58'); // nan banh xe
    p.px(14.5, 4, '#c89a58');
    // the gate boards: down when shut, hauled up when open
    const lift = s.open ? 10 : 0;
    for (let i = 0; i < 4; i++) {
      p.rect(7, 15 + i * 4 - lift, 14, 4, '#1a120a');
      p.rect(8, 16 + i * 4 - lift, 12, 3, i % 2 ? '#7a5230' : '#8a6038');
      p.px(9.5, 17 + i * 4 - lift, '#5a3a20'); // dinh cua cong
      p.px(17.5, 17 + i * 4 - lift, '#5a3a20');
    }
    // Pha 2b: van go cot 1 don vi, moi ghep + dinh cua cong, nan banh xe,
    // vet nuoc tren cot, day thung treo o banh xe, reu chan cong.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (const px of [3, 21]) {
      p.rect(B(px + 1), B(10), 1, 22, '#6a4a28'); // van go cot
      p.rect(B(px + 2), B(30), 1, 2, '#2a1c0e'); // vet nuoc chan cot
      p.rect(B(px), B(32), 2, 1, '#6a4a28'); // reu chan cong
    }
    for (let i = 0; i < 4; i++) {
      const gy = 15 + i * 4 - lift;
      p.rect(B(8), B(gy + 2), 12, 1, '#5a3a20'); // moi ghep cua cong
      p.rect(B(13), B(gy + 1), 1, 1, '#3a2410'); // dinh cua cong them
    }
    p.rect(B(3), B(7), 22, 1, '#8a6236'); // van go xa ngang
    p.rect(B(12), B(1), 1, 4, '#c89a58'); // nan banh xe them
    p.rect(B(16), B(1), 1, 4, '#c89a58');
    p.rect(B(11), B(0), 1, 2, '#3a2410'); // day thung treo banh xe
    p.rect(B(11), B(2), 2, 1, '#3a2410');
  });
  ctx.fillStyle = 'rgba(10, 14, 8, 0.35)';
  ctx.fillRect(s.x - 26, s.y - 2, 52, 6);
  // Sheet prop_sluice 56x72 neo (28,68): hang 0 dong, 1 mo.
  // (banh xe quay theo 'turn' o bake cu — sheet ve lai tinh.)
  if (!drawPropSheet(ctx, 'prop_sluice', 56, 72, 28, 68, s.open ? 1 : 0, s.x, s.y)) {
    blit(ctx, b, s.x, s.y, false, 7 / 12);
  }
  if (s.open) {
    // water roaring under the raised gate
    for (let i = 0; i < 5; i++) {
      const k = (time * 2 + i / 5) % 1;
      ctx.fillStyle = 'rgba(220, 236, 240, 0.8)';
      ctx.fillRect(s.x - 12 + i * 5, s.y - 14 + Math.round(k * 8) * 2, 4, 2);
    }
    ctx.fillStyle = 'rgba(200, 228, 236, 0.6)';
    ctx.fillRect(s.x - 16, s.y - 2, 32, 4);
  }
  if (near) {
    const gl = Math.floor(time * 4) % 2 ? 2 : 0;
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(s.x - 2, s.y - 78 - gl, 4, 4);
  }
}
