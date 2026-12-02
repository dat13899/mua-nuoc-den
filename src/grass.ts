// Cỏ tranh: living tall grass on the dry high ground. Blades sway with the wind and part around
// whoever wades through them (the player, the dog, the drowned), the machete mows a swathe that
// sprays clippings and grows back, fire leaves black stubble, and a standing clump is cover to hide in.

import { windSway, WIND_FREQ_GRASS } from './wind'; // P8: 1 nguon gio chung

export interface Clump {
  x: number;
  y: number;
  /** Blade height in world units */
  h: number;
  seed: number;
  /** Seconds until a mown clump has grown back */
  cut: number;
}

interface Clip {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
}

const SPACING = 18;
const SPR_W = 64;
const SPR_H = 48;
const SPR_OX = 32;
const SPR_OY = 44;
/** R-E#3: tran cum co dung ve/khung — ven song do that ~477-738 cum (1
 * drawImage/cum 64x48), tran 240 bot ~1/2-2/3 so lenh ve. */
const GRASS_DRAW_CAP = 240;
const sprites = new Map<number, HTMLCanvasElement>();

/** A clump of four blades at height hq*4 leaning lq*2 at the tip, drawn once and reused */
function clumpSprite(hq: number, lq: number, variant: number): HTMLCanvasElement {
  const key = (hq * 32 + lq + 16) * 2 + variant;
  let c = sprites.get(key);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = SPR_W;
  c.height = SPR_H;
  const ctx = c.getContext('2d')!;
  const snap = (v: number) => Math.round(v / 2) * 2;
  ctx.fillStyle = 'rgba(10, 20, 6, 0.22)';
  ctx.fillRect(SPR_OX - 6, SPR_OY - 2, 14, 4);
  const h = hq * 4;
  const sway = lq * 2;
  for (let b = 0; b < 4; b++) {
    const ox = (b - 1.5) * 4 + variant * 2;
    const lean = sway * (0.8 + b * 0.15);
    const bh = h * (b === 1 ? 1 : 0.8);
    const steps = Math.max(2, Math.round(bh / 4));
    for (let s = 0; s < steps; s++) {
      const u = s / steps;
      ctx.fillStyle = u < 0.3 ? '#3a5424' : u < 0.6 ? '#7a8c40' : u < 0.85 ? '#b8b068' : '#e4dcae';
      ctx.fillRect(snap(SPR_OX + ox + lean * u * u), snap(SPR_OY - bh * u - 4), 2, 4);
    }
    // gan la doc theo cong co: 1px mong, mau dam hon nua tren
    ctx.fillStyle = '#2a3c18';
    ctx.fillRect(snap(SPR_OX + ox + lean * 0.5), snap(SPR_OY - bh * 0.7 - 4), 1, Math.max(4, Math.round(bh * 0.3)));
  }
  // cong co manh 1px ben canh + bong co (hat co) o ngon
  const thinX = snap(SPR_OX + 10 + variant * 3 + sway * 0.4);
  ctx.fillStyle = '#5a6a30';
  ctx.fillRect(thinX, snap(SPR_OY - h - 8), 1, h + 4);
  ctx.fillStyle = '#c8b878';
  ctx.fillRect(thinX - 1, snap(SPR_OY - h - 10), 1, 2);
  ctx.fillRect(thinX + 1, snap(SPR_OY - h - 8), 1, 2);
  ctx.fillStyle = '#e4dcae';
  ctx.fillRect(thinX, snap(SPR_OY - h - 12), 1, 2);
  sprites.set(key, c);
  return c;
}
const BUCKET = 120;

export class TallGrass {
  private buckets: Clump[][];
  private cols: number;
  private rows: number;
  private mown: Clump[] = [];
  private clips: Clip[] = [];

  constructor(worldW: number, worldH: number, isGrass: (x: number, y: number) => boolean) {
    this.cols = Math.ceil(worldW / BUCKET);
    this.rows = Math.ceil(worldH / BUCKET);
    this.buckets = Array.from({ length: this.cols * this.rows }, () => []);
    // random phases: the meadows stand in different places every run
    const ph1 = Math.random() * 6.28;
    const ph2 = Math.random() * 6.28;
    for (let y = SPACING; y < worldH; y += SPACING) {
      for (let x = SPACING; x < worldW; x += SPACING) {
        // patchy meadows: a slow wave pattern decides where the tall stands are
        const patch = Math.sin(x * 0.006 + Math.sin(y * 0.004 + ph1) * 2 + ph2) + Math.sin(y * 0.0075 - x * 0.002 + ph1 * 1.7);
        if (patch < -0.2) continue;
        const seed = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const jx = x + (seed - 0.5) * 14;
        const jy = y + (((seed * 7.3) % 1) - 0.5) * 14;
        if (!isGrass(jx, jy)) continue;
        this.buckets[Math.floor(jy / BUCKET) * this.cols + Math.floor(jx / BUCKET)].push({ x: jx, y: jy, h: 10 + seed * 4, seed, cut: 0 }); // mapscale step 2: co 22-42 -> 10-14 (tong ~22-26)
      }
    }
    for (const b of this.buckets) b.sort((a, c) => a.y - c.y);
  }

  private each(x0: number, y0: number, x1: number, y1: number, fn: (c: Clump) => void) {
    const c0 = Math.max(0, Math.floor(x0 / BUCKET));
    const c1 = Math.min(this.cols - 1, Math.floor(x1 / BUCKET));
    const r0 = Math.max(0, Math.floor(y0 / BUCKET));
    const r1 = Math.min(this.rows - 1, Math.floor(y1 / BUCKET));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (const k of this.buckets[r * this.cols + c]) fn(k);
  }

  /** A machete sweep: mows the standing clumps in the arc, returns how many */
  mow(x: number, y: number, ang: number, reach: number): number {
    let n = 0;
    this.each(x - reach, y - reach, x + reach, y + reach, (k) => {
      if (k.cut > 0) return;
      const dx = k.x - x;
      const dy = k.y - y;
      if (dx * dx + dy * dy > reach * reach) return;
      let da = Math.atan2(dy, dx) - ang;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) > 1.05) return;
      k.cut = 90 + k.seed * 40;
      this.mown.push(k);
      n++;
      for (let i = 0; i < 4; i++) {
        const a = ang + (Math.random() - 0.5) * 1.6;
        const s = 60 + Math.random() * 80;
        this.clips.push({ x: k.x, y: k.y, z: 6 + Math.random() * 8, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6, vz: 50 + Math.random() * 60, life: 1.2 + Math.random() });
      }
    });
    return n;
  }

  /** Standing grass to hide in (not mown, not burnt) */
  coverAt(x: number, y: number, burnt: (x: number, y: number) => boolean): boolean {
    let found = false;
    this.each(x - 20, y - 20, x + 20, y + 20, (k) => {
      if (!found && k.cut <= 0 && k.h > 8 && Math.abs(k.x - x) < 16 && Math.abs(k.y - y) < 14 && !burnt(k.x, k.y)) found = true;
    });
    return found;
  }

  update(dt: number) {
    if (this.mown.length) {
      for (const k of this.mown) k.cut -= dt;
      this.mown = this.mown.filter((k) => k.cut > 0);
    }
    for (const c of this.clips) {
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vz -= 260 * dt;
      c.z = Math.max(0, c.z + c.vz * dt);
      if (c.z === 0) {
        c.vx *= 0.8;
        c.vy *= 0.8;
      }
    }
    this.clips = this.clips.filter((c) => c.life > 0);
  }

  /** Ground pass: ash stubble, mown stubble and flying clippings (flat, under everyone) */
  renderGround(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, burnt: (x: number, y: number) => boolean) {
    const snap = (v: number) => Math.round(v / 2) * 2;
    this.each(x0 - 20, y0 - 30, x1 + 20, y1 + 30, (k) => {
      const bx = snap(k.x);
      const by = snap(k.y);
      if (burnt(k.x, k.y)) {
        ctx.fillStyle = '#1e1a16';
        ctx.fillRect(bx - 4, by - 2, 2, 2);
        ctx.fillRect(bx, by - 4, 2, 4);
        ctx.fillRect(bx + 4, by - 2, 2, 2);
        return;
      }
      if (k.cut > 0) {
        const g = Math.max(2, snap((1 - k.cut / 130) * k.h * 0.5));
        ctx.fillStyle = '#5a7a30';
        ctx.fillRect(bx - 4, by - g, 2, g);
        ctx.fillRect(bx + 2, by - g, 2, g);
        ctx.fillStyle = '#3a5a20';
        ctx.fillRect(bx + 6, by - g, 1, g); // cong co tai moc manh 1px
        ctx.fillStyle = '#b8b070';
        ctx.fillRect(bx - 4, by - g, 2, 2);
        ctx.fillRect(bx + 2, by - g, 2, 2);
      }
    });
    if (this.clips.length) {
      ctx.fillStyle = '#9ab454';
      for (const c of this.clips) ctx.fillRect(snap(c.x), snap(c.y - c.z), 2, 2);
    }
  }

  /** The standing clumps on screen, to be drawn one by one in the depth-sorted pass */
  collectStanding(x0: number, y0: number, x1: number, y1: number, burnt: (x: number, y: number) => boolean, out: Clump[]) {
    this.each(x0 - 20, y0 - 30, x1 + 20, y1 + 40, (k) => {
      if (k.cut <= 0 && k.x > x0 - 20 && k.x < x1 + 20 && k.y > y0 - 10 && k.y < y1 + 40 && !burnt(k.x, k.y)) out.push(k);
    });
    // R-E#3: view co day thi thin deu theo hash seed on dinh cua cum (khong
    // nhap nhay khi camera dich — cum nao bi an thi an han den khi ra khoi
    // view), giu toi da GRASS_DRAW_CAP cum. Gameplay khong doi: coverAt/
    // mow di duong each() rieng, khong qua day.
    if (out.length > GRASS_DRAW_CAP) {
      const keep = GRASS_DRAW_CAP / out.length;
      let w = 0;
      for (let i = 0; i < out.length; i++) {
        if (out[i].seed < keep) out[w++] = out[i];
      }
      out.length = w;
    }
  }

  drawClump(ctx: CanvasRenderingContext2D, k: Clump, clock: number, wind: number, movers: { x: number; y: number }[]) {
    const bx = Math.round(k.x / 2) * 2;
    const by = Math.round(k.y / 2) * 2;
    // parted by anyone close: tips lean away and the blades flatten
    let push = 0;
    let flat = 0;
    for (const m of movers) {
      const dx = k.x - m.x;
      const dy = k.y - m.y;
      if (Math.abs(dx) > 30 || Math.abs(dy) > 22) continue;
      const d = Math.hypot(dx, dy * 1.3);
      if (d > 30) continue;
      const f = 1 - d / 30;
      push += (dx >= 0 ? 1 : -1) * f * 12;
      flat = Math.max(flat, f);
    }
    const sway = windSway(clock, k.x * 0.013 + k.seed * 6, 2 + wind * 8, WIND_FREQ_GRASS) + wind * 5; // P8: cu sin(clock*1.8+…)*(2+wind*8)+wind*5
    const h = k.h * (1 - flat * 0.55);
    // one cached sprite per (height, lean, variant): a single drawImage per clump
    const hq = Math.max(2, Math.min(10, Math.round(h / 4)));
    const lq = Math.max(-10, Math.min(10, Math.round((sway + push) / 2)));
    ctx.drawImage(clumpSprite(hq, lq, k.seed > 0.5 ? 1 : 0), bx - SPR_OX, by - SPR_OY);
  }
}
