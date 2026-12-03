import { drawDuckSprite } from './critter_sprites';
import { bake, blit } from './sprite_kit';
// Vịt chạy đồng: a flock of ducks foraging in the fields, the delta's walking duck herds.
// They flee from you, so you herd them by walking behind them. Get them into the bamboo pen by
// dusk and they are safe for the night and lay at dawn; any left out are fair game for the drowned.

export interface Duck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  seed: number;
  face: number;
}

export interface Pen {
  x: number;
  y: number;
  w: number;
  h: number;
  /** The bamboo gate on the near (south) side */
  gateOpen: boolean;
  /** Seconds of drowned shoving the closed gate; it bursts open at 4 */
  bash: number;
}

/** The gate gap on the south fence, as [x0, x1] */
export function gateSpan(p: Pen): [number, number] {
  return [p.x + p.w * 0.4, p.x + p.w * 0.6];
}

const segHit = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number) => {
  const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
  if (d === 0) return false;
  const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
  const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1;
};
const segDist = (px: number, py: number, ax: number, ay: number, bx: number, by: number) => {
  const vx = bx - ax;
  const vy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(px - ax - vx * t, py - ay - vy * t);
};

/** The fence as segments; the gate gap is open only while the gate is */
function fence(p: Pen): [number, number, number, number][] {
  const [g0, g1] = gateSpan(p);
  const b = p.y + p.h;
  const out: [number, number, number, number][] = [
    [p.x, p.y, p.x + p.w, p.y],
    [p.x, p.y, p.x, b],
    [p.x + p.w, p.y, p.x + p.w, b],
    [p.x, b, g0, b],
    [g1, b, p.x + p.w, b],
  ];
  if (!p.gateOpen) out.push([g0, b, g1, b]);
  return out;
}

/** Would stepping from (x0, y0) to (x1, y1) go through the fence (or press into it within r)? */
export function fenceBlocks(p: Pen, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x1 < p.x - r - 20 || x1 > p.x + p.w + r + 20 || y1 < p.y - r - 20 || y1 > p.y + p.h + r + 20) return false;
  for (const [ax, ay, bx, by] of fence(p)) {
    if (segHit(x0, y0, x1, y1, ax, ay, bx, by)) return true;
    const dNew = segDist(x1, y1, ax, ay, bx, by);
    if (dNew < r && dNew < segDist(x0, y0, ax, ay, bx, by)) return true;
  }
  return false;
}

export function inPen(p: Pen, x: number, y: number): boolean {
  return x > p.x && x < p.x + p.w && y > p.y && y < p.y + p.h;
}

export function placeFlock(n: number, x: number, y: number): Duck[] {
  const out: Duck[] = [];
  for (let i = 0; i < n; i++) out.push({ x: x + (Math.random() - 0.5) * 80, y: y + (Math.random() - 0.5) * 50, vx: 0, vy: 0, seed: Math.random() * 100, face: 1 });
  return out;
}

export function updateDucks(ducks: Duck[], dt: number, px: number, py: number, pen: Pen, onLand: (x: number, y: number) => boolean, night: boolean) {
  if (!ducks.length) return;
  let cx = 0;
  let cy = 0;
  for (const d of ducks) {
    cx += d.x;
    cy += d.y;
  }
  cx /= ducks.length;
  cy /= ducks.length;
  for (const d of ducks) {
    const penned = inPen(pen, d.x, d.y);
    let ax = 0;
    let ay = 0;
    // Shy of people: the herding push
    const dx = d.x - px;
    const dy = d.y - py;
    const dp = Math.hypot(dx, dy) || 1;
    if (dp < 110 && !penned) {
      ax += (dx / dp) * 260 * (1 - dp / 110);
      ay += (dy / dp) * 260 * (1 - dp / 110);
    }
    // Stay with the flock, and wander a little while foraging
    ax += (cx - d.x) * 0.6;
    ay += (cy - d.y) * 0.6;
    if (!night) {
      ax += Math.sin(d.seed + performance.now() / 900) * 20;
      ay += Math.cos(d.seed * 1.3 + performance.now() / 1100) * 14;
    }
    d.vx = (d.vx + ax * dt) * Math.exp(-3 * dt);
    d.vy = (d.vy + ay * dt) * Math.exp(-3 * dt);
    const sp = Math.hypot(d.vx, d.vy);
    if (sp > 120) {
      d.vx *= 120 / sp;
      d.vy *= 120 / sp;
    }
    let nx = d.x + d.vx * dt;
    let ny = d.y + d.vy * dt;
    // Penned ducks stay penned; loose ducks keep out of deep water
    if (penned) {
      nx = Math.max(pen.x + 6, Math.min(pen.x + pen.w - 6, nx));
      ny = Math.max(pen.y + 6, Math.min(pen.y + pen.h - 6, ny));
    } else if (!onLand(nx, ny)) {
      d.vx *= -0.5;
      d.vy *= -0.5;
      continue;
    }
    // the fence holds both ways: in and out only through the open gate
    if (fenceBlocks(pen, d.x, d.y, nx, ny, 4)) {
      d.vx *= -0.4;
      d.vy *= -0.4;
      continue;
    }
    if (Math.abs(nx - d.x) > 0.5) d.face = nx > d.x ? 1 : -1;
    d.x = nx;
    d.y = ny;
  }
}

/** The roost box in the back corner, where the hens sleep */
export function roostSpot(p: Pen, i: number): { x: number; y: number } {
  return { x: p.x + 24 + (i % 4) * 14, y: p.y + 36 + Math.floor(i / 4) * 10 };
}

export function renderPen(ctx: CanvasRenderingContext2D, p: Pen, night: boolean) {
  // the pen is a fixed 200x130, so the whole thing bakes once per night/gate state
  const [g0, g1] = gateSpan(p);
  const b = bake(`pen|${night ? 1 : 0}|${p.gateOpen ? 1 : 0}`, 256, 224, 0, 200, (px) => {
    const Z = 2.56;
    px.zoom(Z);
    const ground = night ? '#2a2618' : '#7a6a42';
    const straw = night ? '#3a3220' : '#a8925a';
    const straw2 = night ? '#3a3220' : '#8a7848';
    // trampled straw and dirt inside
    px.rect(0, 13, 100, 65, ground);
    for (let i = 0; i < (p.w * p.h) / 220; i++) {
      const sx = 2 + ((i * 37) % (p.w - 8)) / 2;
      const sy = 15 + ((i * 53) % (p.h - 8)) / 2;
      px.rect(sx, sy, 2, 1, i % 2 ? straw : straw2);
    }
    px.rect(60.5, 50, 2, 0.5, straw2); // rom vuong tren dat
    px.px(30.5, 30.5, straw); // cong rom le goc chuong
    px.rect(80.5, 60, 2, 0.5, straw); // rom vuong goc phai
    // the roost: a little thatched box on legs in the back-left corner
    const bx = 6;
    const by = 16;
    px.rect(bx, by + 5, 32, 17, night ? '#1e1810' : '#3e2c18');
    px.rect(bx + 1, by + 6, 30, 14, night ? '#2a2016' : '#6a4a2a');
    px.rect(bx + 11, by + 11, 10, 9, '#1a1208'); // opening
    px.rect(bx - 3, by, 38, 6, night ? '#4a3e22' : '#c8a462'); // thatch
    px.rect(bx - 3, by + 5, 38, 2, night ? '#3a3018' : '#a8843e');
    for (let xx = bx - 3; xx < bx + 35; xx += 2) px.rect(xx, by + 6, 1, 1, night ? '#2e2614' : '#8a6a30');
    px.rect(bx, by + 22, 2, 4, '#4a3420');
    px.rect(bx + 29, by + 22, 2, 4, '#4a3420');
    px.px(bx + 15.5, by + 0.5, night ? '#5a4a28' : '#e8c880'); // ngon ra mai
    px.rect(bx + 12, by + 12, 8, 0.5, '#2a1a0a'); // thanh ngang cua o
    px.px(bx + 5.5, by + 8.5, '#8a6a30'); // rom lot o
    px.px(bx + 20.5, by + 13.5, '#c8a462'); // rom tho ra cua o
    // split-bamboo fence: posts and two rails all round, a gate on the near side
    const post = night ? '#3a2a14' : '#6a4a24';
    const postLit = night ? '#4a3a1e' : '#9a7444';
    const rail = night ? '#4a3a1e' : '#b08a4e';
    const postAt = (x: number, y: number) => {
      px.rect(x - 1, y - 13, 2, 13, post);
      px.rect(x - 1, y - 13, 1, 13, postLit);
      px.rect(x - 0.25, y - 13.5, 0.5, 1, post); // dau coc nhon
    };
    for (let x = 0; x <= 100; x += 8) postAt(x, 13);
    for (let y = 21; y < 78; y += 8) { postAt(0, y); postAt(100, y); }
    px.rect(0, 3, 100, 1, rail);
    px.rect(0, 8, 100, 1, rail);
    for (let x = 0; x <= 100; x += 8) { px.px(x - 0.5, 3.5, '#d8c890'); px.px(x - 0.5, 8.5, '#d8c890'); } // day lat buoc nan vao coc
    for (let x = 4; x < 100; x += 8) px.rect(x, 3.5, 0.5, 9, rail); // nan tre manh giua coc
    px.rect(0, 2.5, 100, 0.5, night ? '#5a4a28' : '#c89a5e'); // go sang thanh ngang tren
    px.rect(0, 3, 1, 65, rail);
    px.rect(99, 3, 1, 65, rail);
    const gx0 = (g0 - p.x) / 2;
    const gx1 = (g1 - p.x) / 2;
    for (let x = 0; x <= 100; x += 8) if (x < gx0 - 1 || x > gx1 + 1) postAt(x, 78);
    postAt(gx0, 78);
    postAt(gx1, 78);
    px.rect(0, 68, gx0, 1, rail);
    px.rect(0, 73, gx0, 1, rail);
    px.rect(gx1, 68, 100 - gx1, 1, rail);
    px.rect(gx1, 73, 100 - gx1, 1, rail);
    for (let x = 0; x <= 100; x += 8) if (x < gx0 - 1 || x > gx1 + 1) { px.px(x - 0.5, 68.5, '#d8c890'); px.px(x - 0.5, 73.5, '#d8c890'); } // day lat buoc nan duoi
    if (p.gateOpen) {
      px.rect(gx1 + 1, 66, 2, 11, post);
      px.rect(gx1 + 1, 66, 6, 1, rail);
      px.rect(gx1 + 1, 72, 6, 1, rail);
    } else {
      px.rect(gx0, 67, gx1 - gx0, 1, rail);
      px.rect(gx0, 74, gx1 - gx0, 1, rail);
      for (let x = gx0 + 2; x < gx1 - 1; x += 3) px.rect(x, 67, 1, 8, post);
      for (let k = 0; k < gx1 - gx0 - 2; k += 1) px.rect(gx0 + 1 + k, 74 - Math.round((k / (gx1 - gx0)) * 7), 1, 1, postLit);
      px.rect(gx1 - 2, 70, 2, 2, '#d8c890');
      px.px(gx1 - 1.5, 69.5, '#f0e0a0'); // khoen cua
      px.px(gx0 + 1.5, 70.5, '#d8c890'); // ban le cua
      px.rect(gx1 - 2, 67, 1, 8, '#d8c890'); // ban le cua them
    }
    // Pha 2b: rom vuong them, mat tre tren coc, soi rom mai chuong,
    // vet bun truoc cong, long vit, hat thoc gan o.
    px.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (let i = 0; i < 10; i++) px.rect(B(8 + ((i * 29) % 84)), B(20 + ((i * 41) % 50)), 2, 1, i % 2 ? straw : straw2); // rom vuong them
    for (let x = 0; x <= 100; x += 8) px.rect(B(x) - 1, B(6), 2, 1, postLit); // mat tre tren coc sau
    for (let k = 0; k < 10; k++) px.rect(B(bx - 2 + k * 4), B(by + 2), 1, 2, night ? '#2e2614' : '#8a6a30'); // soi rom mai chuong them
    px.rect(B(42), B(76), 4, 1, '#3e2c18'); // vet bun truoc cong
    px.rect(B(56), B(76), 4, 1, '#3e2c18');
    px.rect(B(20), B(60), 2, 1, '#d8c890'); // long vit tren nen
    px.rect(B(70), B(40), 2, 1, '#d8c890');
    px.rect(B(bx + 20), B(30), 1, 1, '#f0e0a0'); // hat thoc gan o
    px.rect(B(bx + 24), B(31), 1, 1, '#f0e0a0');
  });
  blit(ctx, b, p.x, p.y + p.h, false, 0.78125);
}

export function renderDuck(ctx: CanvasRenderingContext2D, d: Duck, time: number, night: boolean) {
  const waddle = Math.hypot(d.vx, d.vy) > 8 ? Math.round(Math.sin(time * 14 + d.seed)) : 0;
  drawDuckSprite(ctx, d.x, d.y, d.face, waddle, night);
}
