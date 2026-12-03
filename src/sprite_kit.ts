// Shared pixel kit for code-drawn art. Shapes are painted into a small buffer at virtual-pixel scale
// (1 px = 2 world units), then `finish()` adds a top-left rim light, an underside shade and a cool dark
// outline, so flat fills read as lit, rounded objects. `bake` caches the result per key (put the
// animation frame in the key) and `blit` draws it pixel-snapped at world scale.

import { DELTA_FINISH } from './palette';
import { SHADE_TABLE } from './style_ref';

export type Col = string | number;

const hexCache = new Map<string, number>();
export function val(c: Col): number {
  if (typeof c === 'number') return c;
  let v = hexCache.get(c);
  if (v === undefined) {
    const n = parseInt(c.slice(1, 7), 16);
    v = ((0xff << 24) | ((n & 0xff) << 16) | (n & 0xff00) | ((n >> 16) & 0xff)) >>> 0;
    hexCache.set(c, v);
  }
  return v;
}

/** Scale a colour's brightness (blue adds a cool shift for outlines) */
export function sh(c: Col, f: number, blue = 0): number {
  const v = val(c);
  const r = Math.min(255, Math.round((v & 0xff) * f));
  const g = Math.min(255, Math.round(((v >> 8) & 0xff) * f));
  const b = Math.min(255, Math.round(((v >> 16) & 0xff) * f + blue));
  return ((0xff << 24) | (b << 16) | (g << 8) | r) >>> 0;
}

function toHex(c: Col): string {
  if (typeof c === 'string') return c.toLowerCase();
  const h = (v: number): string => v.toString(16).padStart(2, '0');
  return '#' + h(c & 0xff) + h((c >> 8) & 0xff) + h((c >> 16) & 0xff);
}

/** Audit 5 B#3 — thay sh() nhan mau tu do: shade CHI tra ve mau co ten trong
 *  SHADE_TABLE (src/style_ref.ts) hoac mau goc, khong bao gio sinh mau moi
 *  luc chay. f trong [0.9, 1.1] ~ mau goc; f < 0.9 lay `dark`, f > 1.1 lay
 *  `light`. Base khong co trong bang thi tra ve mau goc (an toan, khong
 *  sinh mau). Dung cho sprite bake (goi 1 lan luc bake, khong phai moi khung). */
export function shade(c: Col, f: number): number {
  if (f >= 0.9 && f <= 1.1) return val(c);
  const e = SHADE_TABLE[toHex(c)];
  if (!e) return val(c);
  return val(f < 0.9 ? e.dark : e.light);
}

export class Pix {
  readonly buf: Uint32Array;
  private glow: [number, number, number, number, number][] = [];
  constructor(
    readonly w: number,
    readonly h: number
  ) {
    this.buf = new Uint32Array(w * h);
  }
  /** Mat do diem ve: 1 = mac dinh (1 px = 2 world); 2 = ve o mat do gap doi
   *  (1 px = 1 world) nhu nguoi choi/cho Muc — moi lenh ve sau do tu nhan doi
   *  toa do, code ve cu giu nguyen so cu, kich thuoc world khong doi. */
  private z = 1;
  zoom(s: number) {
    this.z = s;
  }
  rect(x: number, y: number, w: number, h: number, c: Col) {
    const v = val(c);
    x = Math.round(x * this.z);
    y = Math.round(y * this.z);
    w = Math.round(w * this.z);
    h = Math.round(h * this.z);
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++)
      for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) this.buf[yy * this.w + xx] = v;
  }
  px(x: number, y: number, c: Col) {
    this.rect(x, y, 1, 1, c);
  }
  /** Xoa 1 px logic tai (x, y): nhan theo zoom, xoa khoi z×z o z=1 giu y he cu. */
  clear(x: number, y: number) {
    const bx = Math.round(x * this.z);
    const by = Math.round(y * this.z);
    for (let yy = by; yy < by + this.z; yy++)
      for (let xx = bx; xx < bx + this.z; xx++) if (xx >= 0 && yy >= 0 && xx < this.w && yy < this.h) this.buf[yy * this.w + xx] = 0;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: Col) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: Col, t = 1) {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    const o = Math.floor((t - 1) / 2);
    for (let i = 0; i <= n; i++) this.rect(Math.round(x0 + ((x1 - x0) * i) / n) - o, Math.round(y0 + ((y1 - y0) * i) / n) - o, t, t, c);
  }
  /** A ball lit from the upper left: light cap, mid body, dark lower-right crescent */
  ball(cx: number, cy: number, rx: number, ry: number, c: Col) {
    this.ellipse(cx, cy, rx, ry, sh(c, 0.72));
    this.ellipse(cx - rx * 0.12, cy - ry * 0.12, rx * 0.86, ry * 0.86, c);
    this.ellipse(cx - rx * 0.35, cy - ry * 0.4, Math.max(0.6, rx * 0.35), Math.max(0.6, ry * 0.3), sh(c, 1.25));
  }
  /** A box with a lit top band, a shaded right side and a dark bottom row */
  box(x: number, y: number, w: number, h: number, c: Col, top = 1) {
    this.rect(x, y, w, h, c);
    this.rect(x, y, w, top, sh(c, 1.22));
    this.rect(x + w - 1, y + top, 1, h - top, sh(c, 0.8));
    this.rect(x, y + h - 1, w, 1, sh(c, 0.7));
  }
  /** Wood grain: a plank of colour c with darker streaks */
  plank(x: number, y: number, w: number, h: number, c: Col, seed = 0) {
    this.box(x, y, w, h, c);
    const dark = sh(c, 0.82);
    for (let k = 0; k < Math.max(1, Math.floor((w * h * this.z * this.z) / 10)); k++) {
      const r = (Math.sin((seed + k) * 91.7) * 43758.5) % 1;
      const gx = x + Math.floor(Math.abs(r) * (w - 1));
      const gy = y + 1 + Math.floor(Math.abs((r * 7.3) % 1) * Math.max(1, h - 2));
      this.rect(gx, gy, Math.min(2, w), 1, dark);
    }
  }
  /** A bamboo pole with node rings every few pixels; vertical when w is small */
  bamboo(x: number, y: number, w: number, h: number, c: Col = '#9a8a3a', every = 5) {
    this.rect(x, y, w, h, c);
    if (w <= h) {
      this.rect(x, y, 1, h, sh(c, 1.2));
      for (let yy = y + 2; yy < y + h; yy += every) this.rect(x, yy, w, 1, sh(c, 0.7));
    } else {
      this.rect(x, y, w, 1, sh(c, 1.2));
      for (let xx = x + 2; xx < x + w; xx += every) this.rect(xx, y, 1, h, sh(c, 0.7));
    }
  }
  /** Ordered-dither a second colour over a rect (texture: thatch, mud, moss) */
  dither(x: number, y: number, w: number, h: number, c: Col, step = 2) {
    for (let yy = y; yy < y + h; yy++) for (let xx = x + ((yy - y) % step); xx < x + w; xx += step) this.px(xx, yy, c);
  }
  /** Emissive pixels painted after the outline pass */
  fx(x: number, y: number, w: number, h: number, c: Col) {
    this.glow.push([Math.round(x * this.z), Math.round(y * this.z), Math.round(w * this.z), Math.round(h * this.z), val(c)]);
  }
  finish() {
    const { w, h } = this;
    const src = this.buf.slice();
    const out = this.buf;
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = src[y * w + x];
        if (c) {
          if (!at(x, y - 1)) out[y * w + x] = sh(c, DELTA_FINISH.rimTop);
          else if (!at(x - 1, y)) out[y * w + x] = sh(c, DELTA_FINISH.rimLeft);
          else if (!at(x, y + 1) || !at(x + 1, y)) out[y * w + x] = sh(c, DELTA_FINISH.shade);
        } else {
          const n = at(x, y + 1) || at(x, y - 1) || at(x - 1, y) || at(x + 1, y);
          if (n) out[y * w + x] = sh(n, DELTA_FINISH.outline, DELTA_FINISH.outlineBlue);
        }
      }
    // Volume pass: a second, softer band behind the rim. Lit side (up-left) gets a dithered lift two
    // steps in, shaded side (down-right) a dithered drop, so flat fills read as rounded forms.
    const own = out.slice();
    const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && src[y * w + x] !== 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = own[y * w + x];
        if (!src[y * w + x]) continue;
        const edgeTL = !solid(x - 1, y) || !solid(x, y - 1);
        const edgeBR = !solid(x + 1, y) || !solid(x, y + 1);
        if (edgeTL || edgeBR) continue; // the rim already handled these
        const nearTL = !solid(x - 2, y) || !solid(x, y - 2) || !solid(x - 2, y - 2);
        const nearBR = !solid(x + 2, y) || !solid(x, y + 2) || !solid(x + 2, y + 2);
        const dith = (x + y) % 2 === 0;
        if (nearTL && !nearBR && dith) out[y * w + x] = sh(c, 1.07);
        else if (nearBR && !nearTL) out[y * w + x] = sh(c, dith ? 0.9 : 0.95);
      }
    for (const [x, y, ww, hh, v] of this.glow)
      for (let yy = Math.max(0, y); yy < Math.min(h, y + hh); yy++)
        for (let xx = Math.max(0, x); xx < Math.min(w, x + ww); xx++) out[yy * w + xx] = v;
  }
  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    c.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(this.buf.buffer as ArrayBuffer), this.w, this.h), 0, 0);
    return c;
  }
}

export interface Baked {
  img: HTMLCanvasElement;
  /** anchor (the object's foot point) in sprite pixels */
  ax: number;
  ay: number;
}

const bakeCache = new Map<string, Baked>();

/**
 * Draw once into a w x h pixel buffer (virtual pixels), finish it and cache it under `key`.
 * (ax, ay) is the foot point inside the buffer; animation frames belong in the key.
 */
export function bake(key: string, w: number, h: number, ax: number, ay: number, draw: (p: Pix) => void, outline = true): Baked {
  let b = bakeCache.get(key);
  if (!b) {
    const p = new Pix(w, h);
    draw(p);
    if (outline) p.finish();
    b = { img: p.toCanvas(), ax, ay };
    bakeCache.set(key, b);
  }
  return b;
}

/** Draw a baked sprite with its foot at world (x, y), optionally mirrored. `scale` is world units
 *  per sprite pixel (2 by default; 1 for x2-density sprites such as the dog body) */
export function blit(ctx: CanvasRenderingContext2D, b: Baked, x: number, y: number, flip = false, scale = 2) {
  const X = Math.round(x / 2) * 2;
  const Y = Math.round(y / 2) * 2;
  if (!flip) ctx.drawImage(b.img, X - b.ax * scale, Y - b.ay * scale, b.img.width * scale, b.img.height * scale);
  else {
    ctx.save();
    ctx.translate(X, Y);
    ctx.scale(-1, 1);
    ctx.drawImage(b.img, -b.ax * scale, -b.ay * scale, b.img.width * scale, b.img.height * scale);
    ctx.restore();
  }
}

/** Audit 6.3: halo radial bake san 1 lan theo key, ve lai bang drawImage thay vi
 * createRadialGradient moi khung cho moi thuc the (dem: quai/ma troi/nguoi la/
 * ma lai/duoc/den troi...). Alpha bien thien theo khung thi dat bang
 * ctx.globalAlpha truoc khi drawImage, khong bake lai sprite. */
const haloCache = new Map<string, HTMLCanvasElement>();
export function haloSprite(key: string, size: number, stops: [number, string][]): HTMLCanvasElement {
  const hit = haloCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [o, col] of stops) grad.addColorStop(o, col);
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
  }
  haloCache.set(key, c);
  return c;
}

/** A soft oval contact shadow under an object, `w` world units wide */
export function footShadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, alpha = 0.32) {
  const X = Math.round(x / 2) * 2;
  const Y = Math.round(y / 2) * 2;
  const half = Math.round(w / 4) * 2;
  ctx.fillStyle = `rgba(12, 9, 6, ${alpha})`;
  ctx.fillRect(X - half + 4, Y - 4, half * 2 - 8, 2);
  ctx.fillRect(X - half, Y - 2, half * 2, 4);
  ctx.fillRect(X - half + 4, Y + 2, half * 2 - 8, 2);
}
