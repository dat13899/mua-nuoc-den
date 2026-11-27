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
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h);
  };
  // trampled straw and dirt inside
  r(night ? '#2a2618' : '#7a6a42', p.x, p.y, p.w, p.h);
  for (let i = 0; i < (p.w * p.h) / 220; i++) {
    const sx = p.x + 4 + ((i * 37) % (p.w - 8));
    const sy = p.y + 4 + ((i * 53) % (p.h - 8));
    r(night ? '#3a3220' : i % 2 ? '#a8925a' : '#8a7848', sx, sy, 4, 2);
  }
  // the roost: a little thatched box on legs in the back-left corner
  const bx = p.x + 12;
  const by = p.y + 6;
  r(night ? '#1e1810' : '#3e2c18', bx, by + 10, 64, 34);
  r(night ? '#2a2016' : '#6a4a2a', bx + 2, by + 12, 60, 28);
  r('#1a1208', bx + 22, by + 22, 20, 18); // opening
  r(night ? '#4a3e22' : '#c8a462', bx - 6, by, 76, 12); // thatch
  r(night ? '#3a3018' : '#a8843e', bx - 6, by + 10, 76, 4);
  for (let x = bx - 6; x < bx + 70; x += 4) r(night ? '#2e2614' : '#8a6a30', x, by + 12, 2, 2);
  r('#4a3420', bx, by + 44, 4, 8);
  r('#4a3420', bx + 58, by + 44, 4, 8);
  // split-bamboo fence: posts and two rails all round, a gate on the near side
  const post = night ? '#3a2a14' : '#6a4a24';
  const postLit = night ? '#4a3a1e' : '#9a7444';
  const rail = night ? '#4a3a1e' : '#b08a4e';
  const [g0, g1] = gateSpan(p);
  const b = p.y + p.h;
  const postAt = (x: number, y: number) => {
    r(post, x - 2, y - 26, 4, 26);
    r(postLit, x - 2, y - 26, 2, 26);
  };
  for (let x = p.x; x <= p.x + p.w; x += 16) postAt(x, p.y);
  for (let y = p.y + 16; y < b; y += 16) {
    postAt(p.x, y);
    postAt(p.x + p.w, y);
  }
  r(rail, p.x, p.y - 20, p.w, 2);
  r(rail, p.x, p.y - 10, p.w, 2);
  r(rail, p.x - 2, p.y - 20, 2, p.h);
  r(rail, p.x + p.w, p.y - 20, 2, p.h);
  // near side, drawn last: fence either side of the gate, then the gate itself
  for (let x = p.x; x <= p.x + p.w; x += 16) if (x < g0 - 2 || x > g1 + 2) postAt(x, b);
  postAt(g0, b);
  postAt(g1, b);
  r(rail, p.x, b - 20, g0 - p.x, 2);
  r(rail, p.x, b - 10, g0 - p.x, 2);
  r(rail, g1, b - 20, p.x + p.w - g1, 2);
  r(rail, g1, b - 10, p.x + p.w - g1, 2);
  const gw = g1 - g0;
  if (p.gateOpen) {
    // swung open against the fence: seen edge-on, a narrow frame
    r(post, g1 + 2, b - 24, 4, 22);
    r(rail, g1 + 2, b - 24, 12, 2);
    r(rail, g1 + 2, b - 12, 12, 2);
  } else {
    // shut: a bamboo frame with a diagonal brace and a rope loop
    r(rail, g0, b - 22, gw, 2);
    r(rail, g0, b - 8, gw, 2);
    for (let x = g0 + 4; x < g1 - 2; x += 6) r(post, x, b - 22, 2, 16);
    for (let k = 0; k < gw - 4; k += 2) r(postLit, g0 + 2 + k, b - 8 - Math.round((k / gw) * 14), 2, 2);
    r('#d8c890', g1 - 4, b - 16, 4, 4);
  }
}

export function renderDuck(ctx: CanvasRenderingContext2D, d: Duck, time: number, night: boolean) {
  const x = Math.round(d.x / 2) * 2;
  const y = Math.round(d.y / 2) * 2;
  const f = d.face;
  const waddle = Math.hypot(d.vx, d.vy) > 8 ? Math.round(Math.sin(time * 14 + d.seed)) * 2 : 0;
  const r = (c: string, rx: number, ry: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + (f > 0 ? rx : -rx - w), y + ry, w, h);
  };
  r('rgba(10, 14, 8, 0.3)', -6, 0, 12, 2);
  r('#e8a040', -2, -2, 2, 2);
  r('#e8a040', 2, -2 - (waddle ? 2 : 0), 2, 2);
  r(night ? '#8a8a80' : '#f0ece0', -6, -8, 12, 6);
  r(night ? '#6a6a62' : '#c8c4b8', -6, -6, 4, 4);
  r(night ? '#8a8a80' : '#f0ece0', 2, -14, 6, 6);
  r('#e8a040', 8, -12, 4, 2);
  r('#1a1008', 6, -12, 2, 2);
}
