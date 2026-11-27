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
    if (Math.abs(nx - d.x) > 0.5) d.face = nx > d.x ? 1 : -1;
    d.x = nx;
    d.y = ny;
  }
}

export function renderPen(ctx: CanvasRenderingContext2D, p: Pen, night: boolean) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, w, h);
  };
  r(night ? '#2a2618' : '#7a6a42', p.x, p.y, p.w, p.h); // trampled straw floor
  const post = night ? '#3a2a14' : '#6a4a24';
  const rail = night ? '#4a3a1e' : '#9a7a44';
  // Low split-bamboo fence with a gap for a gate on the near side
  for (let x = p.x; x <= p.x + p.w; x += 12) {
    r(post, x, p.y - 12, 2, 12);
    if (x < p.x + p.w * 0.4 || x > p.x + p.w * 0.6) r(post, x, p.y + p.h - 12, 2, 12);
  }
  for (let y = p.y; y <= p.y + p.h; y += 12) {
    r(post, p.x, y - 12, 2, 12);
    r(post, p.x + p.w, y - 12, 2, 12);
  }
  r(rail, p.x, p.y - 8, p.w, 2);
  r(rail, p.x, p.y + p.h - 8, p.w * 0.4, 2);
  r(rail, p.x + p.w * 0.6, p.y + p.h - 8, p.w * 0.4, 2);
  r(rail, p.x, p.y - 8, 2, p.h);
  r(rail, p.x + p.w, p.y - 8, 2, p.h);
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
