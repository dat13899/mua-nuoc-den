// River-chapter storms: rain fronts roll in and clear on their own, wind slants the rain, drops ring the
// water and splash the mud, and heavy storms throw lightning. `intensity` also feeds gameplay (rain
// douses fire) and the sky (Game darkens the ambient light while it pours).

import { Camera } from './camera';

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  near: boolean;
}

interface Splash {
  x: number;
  y: number;
  t: number;
}

const SPLASH_LIFE = 0.36;

export class Weather {
  /** 0 = clear, 1 = downpour */
  intensity = 0;
  /** Horizontal slant of the rain (virtual px per px fallen) */
  wind = 0.3;
  /** Extra steady wind on a gió chướng day */
  gust = 0;
  /** Lightning flash, 1 at the strike and fading */
  flash = 0;
  private target = 0;
  private timer = 50;
  private boltTimer = 4;
  private bolt: number[] = [];
  private clock = 0;
  private drops: Drop[] = [];
  private splashes: Splash[] = [];

  reset() {
    this.intensity = 0;
    this.target = 0;
    this.flash = 0;
    this.timer = 40 + Math.random() * 50;
    this.splashes.length = 0;
  }

  /** A storm will start building within ~25 s (the birds feel it first) */
  get stormSoon(): boolean {
    return this.target === 0 && this.timer < 25;
  }

  /** Dev/testing: bring a storm of this strength now (0 clears) */
  force(level: number) {
    this.target = level;
    this.intensity = level;
    this.timer = 120;
  }

  /**
   * Advance the storm. Returns 'START' as a storm begins to build, 'BOLT' on a lightning strike
   * (the caller plays thunder and shakes the camera), otherwise null.
   */
  update(dt: number, camera: Camera, viewW: number, viewH: number): 'START' | 'BOLT' | null {
    let event: 'START' | 'BOLT' | null = null;
    this.clock += dt;
    this.timer -= dt;
    if (this.timer <= 0) {
      if (this.target > 0) {
        this.target = 0;
        this.timer = 70 + Math.random() * 90;
      } else {
        this.target = 0.4 + Math.random() * 0.6;
        this.timer = 45 + Math.random() * 60;
        event = 'START';
      }
    }
    // A front takes ~12 s to build and ~20 s to clear
    const rate = this.target > this.intensity ? 0.08 : 0.05;
    this.intensity += Math.max(-rate * dt, Math.min(rate * dt, this.target - this.intensity));
    this.wind = 0.25 + 0.15 * Math.sin(this.clock * 0.13) + this.intensity * 0.35 + this.gust;

    this.flash = Math.max(0, this.flash - dt * 2.6);
    if (this.intensity > 0.55) {
      this.boltTimer -= dt;
      if (this.boltTimer <= 0) {
        this.boltTimer = 6 + Math.random() * 12 * (1.4 - this.intensity);
        this.flash = 1;
        this.makeBolt(viewW, viewH);
        event = 'BOLT';
      }
    }

    // Screen-space rain: far drops are short and dim, near drops long and bright
    const wanted = Math.round(this.intensity * 340);
    while (this.drops.length < wanted) {
      const near = Math.random() < 0.35;
      this.drops.push({
        x: Math.random() * (viewW + 80) - 40,
        y: Math.random() * viewH,
        len: near ? 7 + Math.floor(Math.random() * 5) : 3 + Math.floor(Math.random() * 3),
        speed: near ? 300 + Math.random() * 60 : 190 + Math.random() * 40,
        near,
      });
    }
    if (this.drops.length > wanted) this.drops.length = wanted;
    for (const d of this.drops) {
      d.y += d.speed * dt;
      d.x += d.speed * this.wind * dt;
      if (d.y > viewH) {
        d.y -= viewH + d.len;
        d.x = Math.random() * (viewW + 80) - 40 - viewH * this.wind * 0.5;
      }
    }

    // World-space splashes scattered over the view
    const sc = camera.getVirtualScale();
    const halfW = viewW / sc / 2;
    const halfH = viewH / sc / 2;
    let spawn = this.intensity * 110 * dt;
    while (spawn > 0 && this.splashes.length < 160) {
      if (spawn < 1 && Math.random() > spawn) break;
      spawn -= 1;
      this.splashes.push({
        x: camera.x + (Math.random() * 2 - 1) * halfW,
        y: camera.y + (Math.random() * 2 - 1) * halfH,
        t: 0,
      });
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].t += dt;
      if (this.splashes[i].t > SPLASH_LIFE) this.splashes.splice(i, 1);
    }
    return event;
  }

  private makeBolt(viewW: number, viewH: number) {
    // Zigzag from the top of the screen down to a point on the far side of the scene
    this.bolt = [];
    let x = viewW * (0.15 + Math.random() * 0.7);
    let y = 0;
    const end = viewH * (0.3 + Math.random() * 0.25);
    while (y < end) {
      this.bolt.push(Math.round(x), Math.round(y));
      x += (Math.random() * 2 - 1) * 9;
      y += 5 + Math.random() * 9;
    }
    this.bolt.push(Math.round(x), Math.round(end));
  }

  /** Ring ripples on water, crown splashes on land (camera transform applied) */
  renderWorld(ctx: CanvasRenderingContext2D, depthAt: (x: number, y: number) => number) {
    if (!this.splashes.length) return;
    ctx.save();
    ctx.fillStyle = '#d4e4ee';
    for (const s of this.splashes) {
      const k = s.t / SPLASH_LIFE;
      const x = Math.round(s.x * 0.5) * 2;
      const y = Math.round(s.y * 0.5) * 2;
      ctx.globalAlpha = (1 - k) * 0.55 * this.intensity + 0.1;
      if (depthAt(s.x, s.y) > 0.02) {
        // Expanding flattened ring
        const r = 2 + Math.round(k * 4) * 2;
        ctx.fillRect(x - r, y - 2, 2, 2);
        ctx.fillRect(x + r - 2, y - 2, 2, 2);
        ctx.fillRect(x - r + 2, y - 4, r * 2 - 4, 2);
        ctx.fillRect(x - r + 2, y, r * 2 - 4, 2);
      } else if (k < 0.5) {
        // Two droplets jumping out of the mud
        const up = Math.round((1 - k * 2) * 2) * 2;
        ctx.fillRect(x - 4, y - up - 2, 2, 2);
        ctx.fillRect(x + 2, y - up - 2, 2, 2);
        ctx.fillRect(x - 2, y, 4, 2);
      }
    }
    ctx.restore();
  }

  /** Rain streaks, the grey wash of the storm and lightning (screen space) */
  renderScreen(ctx: CanvasRenderingContext2D, viewW: number, viewH: number) {
    if (this.intensity < 0.01 && this.flash <= 0) return;
    ctx.save();
    // The storm washes colour out of the scene
    ctx.fillStyle = '#2a3644';
    ctx.globalAlpha = this.intensity * 0.22;
    ctx.fillRect(0, 0, viewW, viewH);

    for (const near of [false, true]) {
      ctx.fillStyle = near ? '#cfe0ec' : '#8ea4b8';
      ctx.globalAlpha = (near ? 0.55 : 0.4) * Math.min(1, this.intensity * 1.6);
      for (const d of this.drops) {
        if (d.near !== near) continue;
        // Pixel streak stepping sideways with the wind
        let x = d.x;
        for (let k = 0; k < d.len; k += 2) {
          ctx.fillRect(Math.round(x), Math.round(d.y + k), 1, 2);
          x += this.wind * 2;
        }
      }
    }

    if (this.flash > 0) {
      // Double-flicker: bright, dip, bright again, then fade
      const f = this.flash > 0.82 ? 1 : this.flash > 0.7 ? 0.35 : this.flash;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = f * 0.32;
      ctx.fillStyle = '#b8c8ff';
      ctx.fillRect(0, 0, viewW, viewH);
      if (this.flash > 0.6 && this.bolt.length >= 4) {
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = '#8fa8ff';
        for (let i = 0; i + 3 < this.bolt.length; i += 2) this.segment(ctx, i, 3);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i + 3 < this.bolt.length; i += 2) this.segment(ctx, i, 1);
      }
    }
    ctx.restore();
  }

  private segment(ctx: CanvasRenderingContext2D, i: number, t: number) {
    const [x0, y0, x1, y1] = [this.bolt[i], this.bolt[i + 1], this.bolt[i + 2], this.bolt[i + 3]];
    const n = Math.max(1, Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(x0 + ((x1 - x0) * k) / n);
      ctx.fillRect(x - (t >> 1), y0 + k, t, 1);
    }
  }
}
