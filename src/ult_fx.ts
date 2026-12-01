// World-space visuals for the river folk's ultimates: signal flares shot into the sky (Pháo Cứu Hộ),
// the boat battery shorting into a crackling ring (Chập Ắc Quy) and the wall of flame rolling out
// from Cô Ba (Vòng Lửa Đồng). Pure decoration: damage is dealt by Game as before.

interface Ring {
  x: number;
  y: number;
  t: number;
  life: number;
  r: number;
  kind: 'SHOCK' | 'FIRE';
}

interface Flare {
  x: number;
  y: number;
  t: number;
  drift: number;
}

const snap = (v: number) => Math.round(v * 0.5) * 2;

export class UltFx {
  private rings: Ring[] = [];
  private flares: Flare[] = [];
  private batteries: { x: number; y: number; t: number }[] = [];
  private bolts: { x: number; y: number; t: number; pts: number[] }[] = [];

  /** A lightning bolt from far above down to (x, y) */
  boltAt(x: number, y: number) {
    const pts: number[] = [];
    let bx = x + (Math.random() - 0.5) * 60;
    for (let h = 460; h > 0; h -= 20 + Math.random() * 20) {
      pts.push(bx, y - h);
      bx += (Math.random() - 0.5) * 34;
      bx += (x - bx) * 0.25;
    }
    pts.push(x, y);
    this.bolts.push({ x, y, t: 0, pts });
  }

  clear() {
    this.rings.length = 0;
    this.flares.length = 0;
    this.batteries.length = 0;
    this.bolts.length = 0;
  }

  flaresFrom(x: number, y: number, count: number) {
    for (let i = 0; i < count; i++) this.flares.push({ x, y: y - 40, t: -i * 0.12, drift: (i - (count - 1) / 2) * 60 });
  }

  shortBattery(x: number, y: number, radius: number) {
    this.batteries.push({ x, y, t: 0 });
    this.rings.push({ x, y, t: 0, life: 0.55, r: radius, kind: 'SHOCK' });
  }

  fireRing(x: number, y: number, radius: number) {
    this.rings.push({ x, y, t: 0, life: 0.5, r: radius, kind: 'FIRE' });
  }

  update(dt: number) {
    for (const r of this.rings) r.t += dt;
    for (const f of this.flares) f.t += dt;
    for (const b of this.batteries) b.t += dt;
    for (const b of this.bolts) b.t += dt;
    this.bolts = this.bolts.filter((b) => b.t < 0.4);
    this.rings = this.rings.filter((r) => r.t < r.life);
    this.flares = this.flares.filter((f) => f.t < 0.9);
    this.batteries = this.batteries.filter((b) => b.t < 2.2);
  }

  render(ctx: CanvasRenderingContext2D, time: number) {
    if (!this.rings.length && !this.flares.length && !this.batteries.length && !this.bolts.length) return;
    ctx.save();
    for (const b of this.bolts) {
      const a = b.t < 0.08 ? 1 : 1 - (b.t - 0.08) / 0.32;
      ctx.globalCompositeOperation = 'lighter';
      for (const [w, col, al] of [
        [8, '#6a8aff', 0.5],
        [2, '#ffffff', 1],
      ] as const) {
        ctx.globalAlpha = a * al;
        ctx.fillStyle = col;
        for (let i = 0; i + 3 < b.pts.length; i += 2) {
          const [x0, y0, x1, y1] = [b.pts[i], b.pts[i + 1], b.pts[i + 2], b.pts[i + 3]];
          const n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 2));
          for (let k = 0; k <= n; k++) ctx.fillRect(snap(x0 + ((x1 - x0) * k) / n) - w / 2, snap(y0 + ((y1 - y0) * k) / n), w, 2);
        }
      }
      ctx.globalAlpha = a * 0.6;
      ctx.fillStyle = '#bde8ff';
      ctx.fillRect(snap(b.x) - 30, snap(b.y) - 4, 60, 8);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
    for (const b of this.batteries) this.renderBattery(ctx, b.x, b.y, b.t, time);
    for (const r of this.rings) this.renderRing(ctx, r, time);
    for (const f of this.flares) this.renderFlare(ctx, f);
    ctx.restore();
  }

  /** Red signal flare climbing out of sight with a smoke trail */
  private renderFlare(ctx: CanvasRenderingContext2D, f: Flare) {
    if (f.t < 0) return;
    const k = f.t / 0.9;
    const hx = f.x + f.drift * k;
    const hy = f.y - 520 * k * (2 - k);
    for (let i = 1; i <= 8; i++) {
      const tk = Math.max(0, k - i * 0.04);
      const sx = f.x + f.drift * tk;
      const sy = f.y - 520 * tk * (2 - tk);
      ctx.globalAlpha = (1 - i / 9) * 0.5;
      ctx.fillStyle = '#c8c0b8';
      const s = 2 + Math.floor(i / 3) * 2;
      ctx.fillRect(snap(sx - s / 2), snap(sy), s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = '#ff5a2a';
    ctx.fillRect(snap(hx) - 6, snap(hy) - 6, 12, 12);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#fff2c0';
    ctx.fillRect(snap(hx) - 2, snap(hy) - 2, 4, 4);
  }

  /** Car battery dropped on the planks, terminals spitting sparks */
  private renderBattery(ctx: CanvasRenderingContext2D, x: number, y: number, t: number, time: number) {
    const bx = snap(x) - 10;
    const by = snap(y) - 14;
    ctx.globalAlpha = Math.min(1, (2.2 - t) * 2);
    ctx.fillStyle = '#1a1a1e';
    ctx.fillRect(bx - 2, by - 2, 24, 18);
    ctx.fillStyle = '#3a3a40';
    ctx.fillRect(bx, by, 20, 14);
    ctx.fillStyle = '#56565e';
    ctx.fillRect(bx, by, 20, 4);
    ctx.fillStyle = '#c83a2a';
    ctx.fillRect(bx + 2, by - 4, 4, 4);
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(bx + 14, by - 4, 4, 4);
    if (Math.floor(time * 18) % 2 === 0) {
      ctx.fillStyle = '#e8f8ff';
      for (let i = 0; i < 3; i++) {
        const a = time * 37 + i * 2.1;
        ctx.fillRect(snap(bx + 4 + Math.cos(a) * 10), snap(by - 6 + Math.sin(a) * 6), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Expanding flattened ring: crackling arcs (shock) or a rolling wall of flame tongues (fire) */
  private renderRing(ctx: CanvasRenderingContext2D, r: Ring, time: number) {
    const k = r.t / r.life;
    const rad = r.r * (0.15 + 0.85 * Math.sqrt(k));
    const n = Math.max(24, Math.round(rad / (r.kind === 'SHOCK' ? 2 : 6)));
    if (r.kind === 'SHOCK') {
      ctx.globalCompositeOperation = 'lighter';
      for (let pass = 0; pass < 2; pass++) {
        ctx.fillStyle = pass ? '#ffffff' : '#5fc8ff';
        ctx.globalAlpha = (1 - k) * (pass ? 0.9 : 0.6);
        const w = pass ? 2 : 4;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          // Jagged: a slow zigzag along the ring plus per-frame crackle
          const jit = (((i >> 2) % 2) * 2 - 1) * ((i % 4) * 3) + Math.sin(i * 12.9 + time * 60) * 3;
          const x = r.x + Math.cos(a) * (rad + jit);
          const y = r.y + Math.sin(a) * (rad + jit) * 0.6;
          if ((Math.floor(i / 6) + Math.floor(time * 30)) % 7 === 0) continue; // broken, flickering arc
          ctx.fillRect(snap(x) - w / 2, snap(y) - w / 2, w, w);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    } else {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = snap(r.x + Math.cos(a) * rad);
        const y = snap(r.y + Math.sin(a) * rad * 0.6);
        const h = 8 + (((i * 7 + Math.floor(time * 14)) % 4) * 4) * (1 - k);
        ctx.globalAlpha = 1 - k * 0.8;
        ctx.fillStyle = '#c8321e';
        ctx.fillRect(x - 4, y - h, 8, h);
        ctx.fillStyle = '#ff8a2a';
        ctx.fillRect(x - 2, y - h + 2, 4, h - 2);
        ctx.fillStyle = '#ffe08a';
        ctx.fillRect(x - 2, y - 4, 4, 4);
      }
    }
    ctx.globalAlpha = 1;
  }
}

/**
 * A burning patch drawn as flickering flame tongues over charred ground with rising embers,
 * instead of stacked rectangles. (cx, cy) is the centre, r the radius in world units.
 */
export function renderFlames(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fade: number, time: number, seed: number) {
  ctx.save();
  // G3 A302: luoi lua day hon theo radius (cu r/8: radius 55 chi 5 luoi, thua)
  const count = Math.max(5, Math.round(r / 6));
  // Sort back to front so nearer tongues overlap farther ones
  const order: number[] = [];
  for (let i = 0; i < count; i++) order.push(i);
  order.sort((a, b) => Math.sin(seed * 3.3 + a * 5.9) - Math.sin(seed * 3.3 + b * 5.9));
  for (const i of order) {
    const h1 = Math.sin(seed * 7.1 + i * 3.7) * 0.5 + 0.5;
    const h2 = Math.sin(seed * 3.3 + i * 5.9) * 0.5 + 0.5;
    const x = snap(cx + (h1 * 2 - 1) * r * 0.85);
    const y = snap(cy + (h2 * 2 - 1) * r * 0.36);
    const flick = Math.floor(time * 12 + i * 1.7) % 3;
    const w = 12 + Math.round(h1 * 3) * 4;
    const h = Math.round((18 + h2 * 16 + flick * 4) * 0.5) * 2;
    const lean = (flick - 1) * 2;
    ctx.globalAlpha = fade;
    // Tapered tongue: wide dark-red base, orange body, yellow heart, flickering tip
    const layer = (col: string, shrinkW: number, shrinkH: number) => {
      ctx.fillStyle = col;
      const ww = w - shrinkW;
      const hh = h - shrinkH;
      if (ww <= 0 || hh <= 0) return;
      ctx.fillRect(x - ww / 2, y - Math.round(hh * 0.4), ww, Math.round(hh * 0.4));
      ctx.fillRect(x - ww / 2 + 2 + lean / 2, y - Math.round(hh * 0.75), Math.max(2, ww - 4), Math.round(hh * 0.35));
      ctx.fillRect(x - 2 + lean, y - hh, 4, Math.round(hh * 0.25));
    };
    layer('#a8261a', 0, 0);
    layer('#ee6420', 4, 6);
    layer('#ffd36a', 8, Math.round(h * 0.5));
    // Embers drifting up
    const e = (time * 0.9 + h2 + i * 0.37) % 1;
    ctx.globalAlpha = fade * (1 - e);
    ctx.fillStyle = '#ffb04a';
    ctx.fillRect(snap(x + Math.sin(time * 3 + i) * 6), snap(y - h - e * 40), 2, 2);
  }
  ctx.restore();
}
