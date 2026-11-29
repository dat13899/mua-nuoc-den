// Xuồng ba lá: small boats that ply the river by day, a villager standing at the stern rowing.
// Now and then one is a floating vendor; stand on the bank near it and buy a hot meal.

import { drawRowBoatSprite } from './boat_sprites';

export interface Boat {
  x: number;
  y: number;
  dir: number;
  vendor: boolean;
  sold: boolean;
  life: number;
  seed: number;
}

const snap = (v: number) => Math.round(v / 2) * 2;

export function spawnBoat(
  camX: number,
  camY: number,
  halfW: number,
  halfH: number,
  deepAt: (x: number, y: number) => boolean
): Boat | null {
  for (let i = 0; i < 120; i++) {
    const dir = Math.random() < 0.5 ? 1 : -1;
    // Anywhere on the deep water around the view, so a boat may already be in sight or row into it
    const x = camX + (Math.random() * 2 - 1) * (halfW + 300);
    const y = camY + (Math.random() * 2 - 1) * (halfH + 200);
    if (!deepAt(x, y) || !deepAt(x + dir * 60, y)) continue;
    return { x, y, dir, vendor: Math.random() < 0.35, sold: false, life: 70, seed: Math.random() * 100 };
  }
  return null;
}

/** Glide along; where the channel bends, ease up or down to stay in deep water, else turn back */
export function updateBoats(boats: Boat[], dt: number, deepAt: (x: number, y: number) => boolean, px: number, py: number) {
  for (const b of boats) {
    b.life -= dt;
    // A vendor pulls up and waits while someone is standing on the bank nearby
    if (b.vendor && !b.sold && Math.hypot(b.x - px, b.y - py) < 160) {
      b.life = Math.max(b.life, 6);
      continue;
    }
    const nx = b.x + b.dir * 34 * dt;
    if (deepAt(nx + b.dir * 30, b.y)) b.x = nx;
    else if (deepAt(nx + b.dir * 30, b.y - 6)) {
      b.x = nx;
      b.y -= 20 * dt;
    } else if (deepAt(nx + b.dir * 30, b.y + 6)) {
      b.x = nx;
      b.y += 20 * dt;
    } else b.dir *= -1;
  }
}

export function renderBoat(ctx: CanvasRenderingContext2D, b: Boat, time: number) {
  const f = b.dir;
  const bob = Math.round(Math.sin(time * 2 + b.seed) * 1) * 2;
  const x = snap(b.x);
  const y = snap(b.y) + bob;
  const alpha = Math.min(1, b.life / 3);
  ctx.globalAlpha = alpha;
  // wake trailing behind the hull
  ctx.fillStyle = 'rgba(220, 236, 240, 0.45)';
  for (let i = 1; i <= 4; i++) {
    const wx = x - f * (30 + i * 10);
    ctx.fillRect(snap(wx), y + 2 - i * 2, 6, 2);
    ctx.fillRect(snap(wx), y + 6 + i * 2, 6, 2);
  }
  ctx.fillStyle = 'rgba(10, 16, 18, 0.35)';
  ctx.fillRect(x - 28, y + 6, 56, 6);
  const sweep = Math.round(Math.sin(time * 2.4 + b.seed) * 2);
  drawRowBoatSprite(ctx, x, y, f, b.vendor, sweep);
  if (b.vendor) {
    // smoke puff from the vendor pot, drifting up
    const k = (time * 0.8 + b.seed) % 1;
    ctx.fillStyle = 'rgba(220, 216, 208, 0.5)';
    ctx.fillRect(x + (f > 0 ? 4 : -8) + Math.round(Math.sin(k * 6) * 2) * 2, y - 14 - snap(k * 14), 4, 4);
  }
  ctx.globalAlpha = 1;
}

/** Phan chieu xuong lat doc tren mat nuoc: chi than xuong, khong vet nuoc, khong bong, khong khoi bep. */
export function renderBoatReflection(ctx: CanvasRenderingContext2D, b: Boat, time: number) {
  const f = b.dir;
  const bob = Math.round(Math.sin(time * 2 + b.seed) * 1) * 2;
  const x = snap(b.x);
  const y = snap(b.y) + bob;
  const sweep = Math.round(Math.sin(time * 2.4 + b.seed) * 2);
  ctx.save();
  ctx.translate(0, y * 2 + 4);
  ctx.scale(1, -1);
  drawRowBoatSprite(ctx, x, y, f, b.vendor, sweep);
  ctx.restore();
}
