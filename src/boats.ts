// Xuồng ba lá: small boats that ply the river by day, a villager standing at the stern rowing.
// Now and then one is a floating vendor; stand on the bank near it and buy a hot meal.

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
  const r = (c: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + (f > 0 ? rx : -rx - w), y + ry, w, h);
  };
  // Wake trailing behind, then reflection, then the hull
  ctx.fillStyle = 'rgba(220, 236, 240, 0.45)';
  for (let i = 1; i <= 4; i++) {
    const wx = x - f * (30 + i * 10);
    ctx.fillRect(snap(wx), y + 2 - i * 2, 6, 2);
    ctx.fillRect(snap(wx), y + 6 + i * 2, 6, 2);
  }
  r('rgba(10, 16, 18, 0.35)', -28, 6, 56, 6);
  // Long narrow hull with raised ends
  r('#1a120a', -30, -4, 60, 8);
  r('#5a3a1e', -28, -4, 56, 4);
  r('#7a5230', -28, -4, 56, 2);
  r('#3a2410', -26, 0, 52, 2);
  r('#1a120a', 26, -8, 6, 4);
  r('#1a120a', -32, -8, 6, 4);
  r('#c83a2a', 20, -2, 4, 2); // painted eye at the bow
  if (b.vendor) {
    // Goods: baskets of fruit and a smoking pot under a little awning on a pole
    r('#8a6a34', -6, -26, 2, 22);
    r('#c8b07a', -14, -28, 20, 4);
    r('#a88a52', -14, -24, 20, 2);
    r('#5a3a1e', -12, -10, 10, 6);
    r('#e8a040', -12, -12, 4, 2);
    r('#d83a2a', -8, -12, 4, 2);
    r('#3a3a3a', 2, -10, 8, 6);
    const k = (time * 0.8 + b.seed) % 1;
    ctx.fillStyle = 'rgba(220, 216, 208, 0.5)';
    ctx.fillRect(x + (f > 0 ? 4 : -8) + Math.round(Math.sin(k * 6) * 2) * 2, y - 14 - snap(k * 14), 4, 4);
  }
  // Rower standing at the stern, the oar sweeping
  const sweep = Math.round(Math.sin(time * 2.4 + b.seed) * 2) * 2;
  r('#14100c', -24, -26, 10, 22);
  r(b.vendor ? '#8a4a6a' : '#3a5a8a', -22, -24, 6, 12);
  r('#d8a878', -22, -30, 6, 6);
  r('#a88a52', -26, -32, 14, 2);
  r('#e8d6a0', -24, -34, 10, 2);
  r('#2a2420', -22, -12, 6, 8);
  for (let s = 0; s < 16; s += 2) r('#8a6a34', -30 + sweep - Math.round(s * 0.4) * 2, -20 + s, 2, 2);
  r('#6a4a24', -34 + sweep - 6, -4, 6, 6);
  ctx.globalAlpha = 1;
}
