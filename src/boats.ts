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
  /** Đồng hồ vệt sóng: chỉ chạy khi ghe đang lướt, để vòng gợn nở ra sau lái */
  wakeT: number;
  /** Độ rõ của vệt sóng: lên khi lướt, mờ dần khi ghe đậu chờ khách */
  wakeA: number;
}

const snap = (v: number) => Math.round(v / 2) * 2;

/** Vòng gợn trên nước bake sẵn theo bán kính (1 px sprite = 2 world), như weather.ts */
const wakeRings = new Map<number, HTMLCanvasElement>();
function wakeRingSprite(r: number): HTMLCanvasElement {
  let spr = wakeRings.get(r);
  if (!spr) {
    spr = document.createElement('canvas');
    spr.width = r;
    spr.height = 3;
    const c = spr.getContext('2d')!;
    c.fillStyle = '#d4e4ee';
    c.fillRect(0, 1, 1, 1);
    c.fillRect(r - 1, 1, 1, 1);
    c.fillRect(1, 0, r - 2, 1);
    c.fillRect(1, 2, r - 2, 1);
    wakeRings.set(r, spr);
  }
  return spr;
}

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
    if (!deepAt(x, y) || !deepAt(x + dir * 120, y)) continue; // mapscale step 3: cho mui xuong 126
    return { x, y, dir, vendor: Math.random() < 0.35, sold: false, life: 70, seed: Math.random() * 100, wakeT: 0, wakeA: 0 };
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
      b.wakeA = Math.max(0, b.wakeA - dt);
      continue;
    }
    const nx = b.x + b.dir * 34 * dt;
    let moved = false;
    if (deepAt(nx + b.dir * 30, b.y)) {
      b.x = nx;
      moved = true;
    } else if (deepAt(nx + b.dir * 30, b.y - 6)) {
      b.x = nx;
      b.y -= 20 * dt;
      moved = true;
    } else if (deepAt(nx + b.dir * 30, b.y + 6)) {
      b.x = nx;
      b.y += 20 * dt;
      moved = true;
    } else b.dir *= -1;
    if (moved) {
      b.wakeT += dt;
      b.wakeA = Math.min(1, b.wakeA + dt * 2);
    }
  }
}

export function renderBoat(ctx: CanvasRenderingContext2D, b: Boat, time: number) {
  const f = b.dir;
  const bob = Math.round(Math.sin(time * 2 + b.seed) * 1) * 2;
  const x = snap(b.x);
  const y = snap(b.y) + bob;
  const alpha = Math.min(1, b.life / 3);
  ctx.globalAlpha = alpha;
  // Vệt sóng sau lái: 3 vòng gợn nở dần rồi tan sau ghe đang lướt, mờ hẳn khi ghe đậu;
  // vòng bake sẵn theo bán kính (1 drawImage mỗi vòng), cùng kiểu vòng mưa ở weather.ts
  if (b.wakeA > 0.02) {
    for (let k = 0; k < 3; k++) {
      const age = (b.wakeT * 0.45 + k / 3) % 1;
      const r = 4 + Math.round(age * 6) * 2;
      const wx = x - f * (56 + age * 40); // mapscale step 3: vet song sau lai xuong 126
      const spr = wakeRingSprite(r);
      ctx.globalAlpha = alpha * b.wakeA * (1 - age) * 0.5;
      ctx.drawImage(spr, Math.round(wx) - r, y - 3, r * 2, 6);
    }
    ctx.globalAlpha = alpha;
  }
  ctx.fillStyle = 'rgba(10, 16, 18, 0.35)';
  ctx.fillRect(x - 56, y + 6, 112, 6); // mapscale step 3: bong theo xuong 126
  const sweep = Math.round(Math.sin(time * 2.4 + b.seed) * 2);
  drawRowBoatSprite(ctx, x, y, f, b.vendor, sweep);
  if (b.vendor) {
    // smoke puff from the vendor pot, drifting up
    const k = (time * 0.8 + b.seed) % 1;
    ctx.fillStyle = 'rgba(220, 216, 208, 0.5)';
    ctx.fillRect(x + (f > 0 ? 4 : -8) + Math.round(Math.sin(k * 6) * 2) * 2, y - 20 - snap(k * 14), 4, 4); // mapscale step 3: khoi tren noi xuong to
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
