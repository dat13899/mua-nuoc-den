// Ổ Người Chìm: sleeping nests out on the mud flats guarding a chest (They Are Billions-style
// risk/reward). Sneak in and loot quietly, or a gunshot nearby / a clumsy rummage wakes the lot.

import { bake, blit } from './sprite_kit';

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
function drawSleeper(ctx: CanvasRenderingContext2D, x: number, y: number, breathe: number) {
  const b = bake(`nest|sleeper|${breathe}`, 32, 16, 16, 12, (p) => {
    p.zoom(2);
    // a drowned body curled on its side, half in the mud: pale skin, rags, wet hair
    p.rect(1, 1, 14, 6, '#141a16');
    p.rect(2, 2, 12, 4, '#8ea592');
    p.rect(2, 2, 12, 1, '#a9bea8');
    p.rect(6, 3, 6, 3, '#55553f');
    p.rect(11, 1, 4, 4, '#1a2220');
    p.px(13, 5, '#3f6a34');
    p.rect(1, 6, 14, 1, '#5a4a30'); // mud lapping over them
    p.px(4.5, 3, '#7a8a72'); // xuong suon
    p.px(9.5, 4, '#7a8a72');
    p.px(12.5, 2, '#2a3a30'); // toc uot
  });
  blit(ctx, b, x, y + breathe, false, 1);
}

function drawNestChest(ctx: CanvasRenderingContext2D, x: number, y: number, looted: boolean, near: boolean, time: number) {
  const b = bake(`nest|chest|${looted ? 1 : 0}`, 28, 20, 14, 16, (p) => {
    p.zoom(2);
    if (looted) {
      p.box(2, 6, 10, 3, '#4a3a24'); // opened, empty
      p.px(4.5, 7, '#2a1a0e'); // day ruong trong
      return;
    }
    p.box(2, 2, 10, 6, '#6a4a2a');
    p.rect(2, 2, 10, 1, '#8a6a3a');
    p.px(3, 4, '#c8c0a8'); // barnacles
    p.px(10, 6, '#c8c0a8');
    p.rect(6, 4, 2, 2, '#e8c040'); // lock
    p.px(5.5, 3, '#a89878'); // hau them
    p.px(11.5, 5, '#a89878');
    p.rect(2.5, 7, 9, 0.5, '#3a2a1a'); // bun bam day ruong
  });
  blit(ctx, b, x, y, false, 1);
  if (!looted && near) {
    const gl = Math.floor(time * 4) % 2 ? 2 : 0;
    ctx.fillStyle = '#fff0a0';
    ctx.fillRect(Math.round(x / 2) * 2 - 2, Math.round(y / 2) * 2 - 30 - gl, 4, 4);
  }
}

export function renderNest(ctx: CanvasRenderingContext2D, n: Nest, time: number, near: boolean) {
  ctx.fillStyle = 'rgba(30, 22, 14, 0.45)';
  ctx.fillRect(Math.round((n.x - 60) / 2) * 2, Math.round((n.y - 10) / 2) * 2, 120, 24);
  if (!n.awake) {
    for (let i = 0; i < n.sleepers; i++) {
      const a = (i / n.sleepers) * Math.PI * 2 + n.seed;
      const bx = Math.cos(a) * 44;
      const by = Math.sin(a) * 18;
      const breathe = Math.round(Math.sin(time * 1.5 + i) * 1) * 2;
      drawSleeper(ctx, Math.round((n.x + bx) / 2) * 2, Math.round((n.y + by) / 2) * 2, breathe);
    }
    // Zzz rising out of the mud
    const z = (time * 0.6 + n.seed) % 1;
    ctx.globalAlpha = 1 - z;
    ctx.fillStyle = '#9fc4c8';
    ctx.fillRect(Math.round((n.x + 20) / 2) * 2, Math.round((n.y - 30 - z * 30) / 2) * 2, 6, 2);
    ctx.fillRect(Math.round((n.x + 24) / 2) * 2, Math.round((n.y - 28 - z * 30) / 2) * 2, 2, 2);
    ctx.fillRect(Math.round((n.x + 20) / 2) * 2, Math.round((n.y - 26 - z * 30) / 2) * 2, 6, 2);
    ctx.globalAlpha = 1;
  }
  drawNestChest(ctx, n.x, n.y, n.looted, near, time);
}
