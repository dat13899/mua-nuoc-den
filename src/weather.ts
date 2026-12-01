// River-chapter storms: rain fronts roll in and clear on their own, wind slants the rain, drops ring the
// water and splash the mud, and heavy storms throw lightning. `intensity` also feeds gameplay (rain
// douses fire) and the sky (Game darkens the ambient light while it pours).

import { Camera } from './camera';

interface Drop {
  x: number;
  y: number;
  len: number;
  speed: number;
  /** P5: 0 = xa (nho/mo/cham), 1 = giua, 2 = gan (to/sang/nhanh) */
  layer: 0 | 1 | 2;
  /** P5: clock > 0 neu giot dang nghi o day man; 0 = dang roi */
  restUntil: number;
  /** P5: pha du dua ngang cua giot */
  phase: number;
  /** P5: bien do du dua 1.5-4px */
  swayAmp: number;
  /** P5: he so toc do rieng 0.85-1.15 */
  speedFactor: number;
}

interface Splash {
  x: number;
  y: number;
  t: number;
}

const SPLASH_LIFE = 0.36;
/** P5: giot dap nghi o day man 0.55s (mau tuyet roi SpriteCook). */
const REST_TIME = 0.55;
/** P5: 3 lop mua — [toc do], [do dai], mau, alpha theo lop xa/giua/gan. */
const LAYER_SPEED: [number, number][] = [[190, 230], [240, 280], [300, 360]];
const LAYER_LEN: [number, number][] = [[3, 5], [5, 7], [7, 11]];
const LAYER_COLOR = ['#8ea4b8', '#aec6d8', '#cfe0ec'];
const LAYER_ALPHA = [0.4, 0.48, 0.55];

export class Weather {
  /** 0 = clear, 1 = downpour */
  intensity = 0;
  /** Horizontal slant of the rain (virtual px per px fallen) */
  wind = 0.3;
  /** Extra steady wind on a gió chướng day */
  gust = 0;
  /** Lightning flash, 1 at the strike and fading */
  flash = 0;
  /** Do chop dem mua theo muc chat luong: Thap 0.65, Vua 1, Cao 1.25 (Game dat trong applySettings) */
  flashStrength = 1;
  /** P5: Vua/Cao = 3 lop mua + nghieng theo gio; Thap = 2 lop + mua thang (Game dat trong applySettings) */
  slantedRain = true;
  private target = 0;
  private timer = 50;
  private boltTimer = 4;
  private bolt: number[] = [];
  /** Vi tri the gioi cua diem chop danh xuong, de ve phan chieu tren song */
  private boltWorldX = 0;
  private boltWorldY = 0;
  private clock = 0;
  private drops: Drop[] = [];
  private splashes: Splash[] = [];
  /** Bước 9: vệt mưa bake sẵn theo (gần/xa, độ dài, độ nghiêng của gió), vẽ bằng drawImage
   * thay vì 2-5 fillRect rời cho mỗi giọt. */
  private rainSprites = new Map<string, HTMLCanvasElement>();
  /** Bước 9: vòng gợn trên nước bake sẵn theo bán kính, giọt bắn bake sẵn theo độ nảy. */
  private ringSprites = new Map<number, HTMLCanvasElement>();
  private dropSprites = new Map<number, HTMLCanvasElement>();

  reset() {
    this.intensity = 0;
    this.target = 0;
    this.flash = 0;
    this.timer = 40 + Math.random() * 50;
    this.splashes.length = 0;
    this.drops.length = 0;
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
    this.wind = 0.25 + 0.15 * Math.sin(this.clock * 0.13) + this.intensity * 0.55 + this.gust;

    this.flash = Math.max(0, this.flash - dt * 1.7);
    if (this.intensity > 0.55) {
      this.boltTimer -= dt;
      if (this.boltTimer <= 0) {
        this.boltTimer = 6 + Math.random() * 12 * (1.4 - this.intensity);
        this.flash = 1;
        this.makeBolt(viewW, viewH);
        const bsc = camera.getVirtualScale();
        this.boltWorldX = camera.x + (this.bolt[this.bolt.length - 2] - viewW / 2) / bsc;
        this.boltWorldY = camera.y + (this.bolt[this.bolt.length - 1] - viewH / 2) / bsc;
        event = 'BOLT';
      }
    }

    // Screen-space rain: 3 lop sau — xa nho/mo/cham, giua vua, gan to/sang/nhanh.
    // Ti le 150:105:40 (P5, theo mau tuyet roi SpriteCook); Thap chi 2 lop (xa/gan).
    const wanted = Math.round(this.intensity * 340);
    const layers = this.slantedRain ? 3 : 2;
    while (this.drops.length < wanted) {
      const r = Math.random();
      const layer = layers === 3 ? (r < 140 / 295 ? 0 : r < 240 / 295 ? 1 : 2) : (r < 0.65 ? 0 : 2);
      const [s0, s1] = LAYER_SPEED[layer];
      const [l0, l1] = LAYER_LEN[layer];
      const len = l0 + Math.floor(Math.random() * (l1 - l0 + 1));
      const speedFactor = 0.85 + Math.random() * 0.3;
      this.drops.push({
        x: Math.random() * (viewW + 80) - 40,
        y: -len - Math.random() * 60, // roi vao tu tren man, khong hien dot ngot
        len,
        speed: (s0 + Math.random() * (s1 - s0)) * speedFactor,
        layer: layer as 0 | 1 | 2,
        restUntil: 0,
        phase: Math.random() * Math.PI * 2,
        swayAmp: 1.5 + Math.random() * 2.5,
        speedFactor,
      });
    }
    // Khong cat bot dot ngot khi het mua: de giot roi not roi bien mat
    // (nhanh dap/xoa o duoi), troi quang dan tu nhien.
    const effWind = this.slantedRain ? this.wind : 0;
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      if (d.restUntil > 0) {
        if (this.clock < d.restUntil) continue; // dang nghi o day man
        if (this.drops.length > wanted) { this.drops.splice(i, 1); continue; }
        d.restUntil = 0;
        d.y = -d.len - Math.random() * 60;
        d.x = Math.random() * (viewW + 80) - 40;
        continue;
      }
      d.y += d.speed * dt;
      d.x += d.speed * effWind * dt;
      if (d.y > viewH) {
        if (this.target <= 0) { this.drops.splice(i, 1); continue; }
        if (Math.random() < 1 / 3) { this.drops.splice(i, 1); continue; }
        // 2/3 con lai dap xuong day man, nghi 0.55s roi moi roi lai.
        d.restUntil = this.clock + REST_TIME;
        d.y = viewH - 1;
        if (d.layer === 2 && this.splashes.length < 160) {
          // P5: vong gon noi dung cho giot dap — renderWorld tu phan biet
          // vong tren nuoc (depthAt > 0.02) vs giot ban tren bun.
          const sc = camera.getVirtualScale();
          const sway = Math.sin(this.clock * 1.5 + d.phase) * d.swayAmp;
          this.splashes.push({
            x: camera.x + (d.x + sway - viewW / 2) / sc,
            y: camera.y + (viewH - 1 - viewH / 2) / sc,
            t: 0,
          });
        }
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
    for (const s of this.splashes) {
      const k = s.t / SPLASH_LIFE;
      const x = Math.round(s.x * 0.5) * 2;
      const y = Math.round(s.y * 0.5) * 2;
      ctx.globalAlpha = (1 - k) * 0.55 * this.intensity + 0.1;
      if (depthAt(s.x, s.y) > 0.02) {
        // Expanding flattened ring: 1 drawImage thay vì 4 fillRect (1 px sprite = 2 world)
        const r = 2 + Math.round(k * 4) * 2;
        const spr = this.ringSprite(r);
        ctx.drawImage(spr, x - r, y - 4, r * 2, 6);
      } else if (k < 0.5) {
        // Two droplets jumping out of the mud: 1 drawImage thay vì 3 fillRect
        const up = Math.round((1 - k * 2) * 2) * 2;
        const spr = this.dropSprite(up);
        ctx.drawImage(spr, x - 4, y - up - 2, 10, up + 4);
      }
    }
    // Chop phan chieu tren song: cot lap lanh duoi diem chop danh xuong,
    // chi khi flash con manh va cho do co nuoc.
    if (this.flash > 0.4 && this.boltWorldX !== 0) {
      for (let k = 0; k < 26; k += 2) {
        const wy = this.boltWorldY + 10 + k * 6;
        if (depthAt(this.boltWorldX, wy) < 0.02) continue;
        const fade = 1 - k / 26;
        const wob = Math.round(Math.sin(this.clock * 9 + k) * 4);
        ctx.globalAlpha = this.flash * 0.55 * fade;
        ctx.fillStyle = '#dfe8ff';
        ctx.fillRect(Math.round((this.boltWorldX + wob) * 0.5) * 2 - 8, Math.round(wy * 0.5) * 2, 16, 2);
      }
    }
    ctx.restore();
  }

  private ringSprite(r: number): HTMLCanvasElement {
    let spr = this.ringSprites.get(r);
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
      this.ringSprites.set(r, spr);
    }
    return spr;
  }

  private dropSprite(up: number): HTMLCanvasElement {
    let spr = this.dropSprites.get(up);
    if (!spr) {
      spr = document.createElement('canvas');
      spr.width = 5;
      spr.height = (up + 4) / 2;
      const c = spr.getContext('2d')!;
      c.fillStyle = '#d4e4ee';
      c.fillRect(0, 0, 1, 1);
      c.fillRect(3, 0, 1, 1);
      c.fillRect(1, (up + 2) / 2, 2, 1);
      this.dropSprites.set(up, spr);
    }
    return spr;
  }

  /** Rain streaks, the grey wash of the storm and lightning (screen space) */
  renderScreen(ctx: CanvasRenderingContext2D, viewW: number, viewH: number) {
    if (this.intensity < 0.01 && this.flash <= 0) return;
    ctx.save();
    // The storm washes colour out of the scene
    ctx.fillStyle = '#2a3644';
    ctx.globalAlpha = this.intensity * 0.22;
    ctx.fillRect(0, 0, viewW, viewH);

    // P5: 3 lop mua — xa nho/mo/cham, giua vua, gan to/sang/nhanh; gio
    // chi nghieng mua o Vua/Cao (Thap: thang + 2 lop, xem slantedRain).
    const effWind = this.slantedRain ? this.wind : 0;
    for (let layer = 0; layer < 3; layer++) {
      ctx.globalAlpha = LAYER_ALPHA[layer] * Math.min(1, this.intensity * 1.6);
      const wq = Math.round(effWind * 10) / 10;
      const wdt = layer === 2 ? 2 : 1;
      for (const d of this.drops) {
        if (d.layer !== layer) continue;
        const sway = Math.sin(this.clock * 1.5 + d.phase) * d.swayAmp;
        if (d.restUntil > this.clock) {
          // Giot dang nghi o day man: cham 1px nam yen 0.55s.
          ctx.fillStyle = LAYER_COLOR[layer];
          ctx.fillRect(Math.round(d.x + sway), viewH - 1, 1, 1);
          continue;
        }
        // Bước 9: vệt mưa bake sẵn theo (lop, độ dài, độ nghiêng của gió),
        // 1 drawImage thay cho 2-5 fillRect rời; mưa vẫn chéo theo gió.
        const key = 'L' + layer + ':' + d.len + ':' + wq;
        let spr = this.rainSprites.get(key);
        if (!spr) {
          spr = document.createElement('canvas');
          spr.width = Math.max(2, Math.ceil(d.len * wq) + 2);
          spr.height = d.len;
          const sc = spr.getContext('2d')!;
          sc.fillStyle = LAYER_COLOR[layer];
          for (let k = 0; k < d.len; k += 2) {
            sc.fillRect(Math.round(wq * k), k, wdt, 2);
          }
          this.rainSprites.set(key, spr);
        }
        ctx.drawImage(spr, Math.round(d.x + sway), Math.round(d.y));
      }
    }

    if (this.flash > 0) {
      // Double-flicker: bright, dip, bright again, then fade — loe ca man hinh
      const f = this.flash > 0.82 ? 1 : this.flash > 0.7 ? 0.35 : this.flash;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = f * 0.5 * this.flashStrength;
      ctx.fillStyle = '#b8c8ff';
      ctx.fillRect(0, 0, viewW, viewH);
      // Loi trang o giua tia chop: chop danh xuong dau thi ca man hinh trang loa mot nhi
      if (f > 0.6) {
        ctx.globalAlpha = (f - 0.6) * 0.45 * this.flashStrength;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewW, viewH);
      }
      if (this.flash > 0.45 && this.bolt.length >= 4) {
        ctx.globalAlpha = 0.5 * this.flashStrength;
        ctx.fillStyle = '#8fa8ff';
        for (let i = 0; i + 3 < this.bolt.length; i += 2) this.segment(ctx, i, 5);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i + 3 < this.bolt.length; i += 2) this.segment(ctx, i, 2);
        // nhanh set phu: tia 1px re ra o moi khop thu 3, doi ben xen ke
        ctx.globalAlpha = 0.5 * this.flashStrength;
        ctx.fillStyle = '#c8d8ff';
        for (let i = 2; i + 3 < this.bolt.length; i += 6) {
          const bx = this.bolt[i];
          const by = this.bolt[i + 1];
          const dir = (i / 2) % 2 === 0 ? 1 : -1;
          for (let k = 0; k < 5; k++) ctx.fillRect(bx + dir * k, by + k, 1, 1);
        }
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
