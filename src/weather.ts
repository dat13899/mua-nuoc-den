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
  /** 'rain': vet mua dap xuong (nhanh) — 'ring': vong gon cham 5 khung (P4) */
  kind: 'rain' | 'ring';
}

const SPLASH_LIFE = 0.36;
/** P4 SpriteCook (bai ao): vong gon song 1 s, 5 khung x 0.2 s, tu 3x1 px len cao
 * 9 hang; 2 khung cuoi chi giu cung tren/duoi (vong vo dan khi mo). */
export const RING_LIFE_S = 1;
export const RING_FRAME_COUNT = 5;

/** Vong gon bake san theo khung (dung chung cho mua + la dap nuoc): khung 0-2
 * la ellipse kin (cung tren/duoi + 2 diem ben), khung 3-4 chi con cung
 * tren/duoi ngan dan — vong vo khi mo. Canvas 1 px = 2 world. */
const ringFrameSprites = new Map<number, HTMLCanvasElement>();
export function getRingFrameSprite(frame: number): HTMLCanvasElement {
  const f = Math.max(0, Math.min(RING_FRAME_COUNT - 1, Math.floor(frame)));
  let spr = ringFrameSprites.get(f);
  if (!spr) {
    // Rong/noi khung (canvas px): 4x3, 8x4, 12x5, 16x6, 20x7 — cao toi da
    // 7 canvas px = 14 world, gan 9 hang virtual px cua bai ao (2x).
    const W = [4, 8, 12, 16, 20][f];
    const H = [3, 4, 5, 6, 7][f];
    spr = document.createElement('canvas');
    spr.width = W;
    spr.height = H;
    const c = spr.getContext('2d')!;
    c.fillStyle = '#d4e4ee';
    const mid = Math.floor(H / 2);
    if (f < 3) {
      // Ellipse kin: cung tren/duoi + 2 diem ben.
      c.fillRect(1, 0, W - 2, 1);
      c.fillRect(1, H - 1, W - 2, 1);
      c.fillRect(0, mid, 1, 1);
      c.fillRect(W - 1, mid, 1, 1);
    } else {
      // Vong vo: chi cung tren/duoi, ngan dan (f4 chi giua 60% be rong).
      const inset = f === 3 ? 1 : 4;
      c.fillRect(inset, 0, W - inset * 2, 1);
      c.fillRect(inset, H - 1, W - inset * 2, 1);
    }
    ringFrameSprites.set(f, spr);
  }
  return spr;
}

/** P5: giot dap nghi o day man 0.55s (mau tuyet roi SpriteCook). */
const REST_TIME = 0.55;
/** P5: 3 lop mua — [toc do], [do dai], mau, alpha theo lop xa/giua/gan. */
const LAYER_SPEED: [number, number][] = [[190, 230], [240, 280], [300, 360]];
/** R-E#2: toc do cuon giua moi lop mua (dung cho tile cuon thay vi toc do
 * rieng tung giot 0.85-1.15 — mat bien thien nho trong lop, duoc lai
 * 1 drawImage/lop thay vi ~340 giot). */
const RAIN_LAYER_SPEED = [210, 260, 330];
// Audit5 B#7: vet lop gan DAI + SANG hon (cu 7-11px, alpha 0.55) de anh tinh thay duoc mua
const LAYER_LEN: [number, number][] = [[3, 5], [6, 9], [11, 17]];
const LAYER_COLOR = ['#8ea4b8', '#b8d0e0', '#e8f2f8'];
const LAYER_ALPHA = [0.45, 0.55, 0.8];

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
  /** A428: toggle "Giam chop sang" — Game truyen xuong qua applySettings. */
  reduceFlash = false;
  /** A428: dat toggle giam chop sang (nhan vao alpha flash toan man hinh). */
  setReduceFlash(v: boolean) {
    this.reduceFlash = v;
  }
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
  /** R-E#2: tile mua bake san theo lop — 1 canvas/lop, cuon doc thay vi
   * 1 drawImage/giot. Key gom (lop, viewW, viewH, do nghieng wq); bake lai
   * khi gio doi huong/do nghieng hoac cua so doi kich thuoc. */
  private rainTiles = new Map<string, HTMLCanvasElement>();
  /** Giọt bắn bake sẵn theo độ nảy (vòng gợn doi sang 5 khung
   * module-level getRingFrameSprite, P4 — dung chung cho mua + la dap nuoc). */
  private dropSprites = new Map<number, HTMLCanvasElement>();

  /** P4: them 1 vong gon cham (1 s, 5 khung) tai diem the gioi — la dap nuoc
   * goi ham nay; P5 se goi khi giot mua dap xuong nuoc. Cap chung 160 splash. */
  addRing(x: number, y: number) {
    if (this.splashes.length >= 160) return;
    this.splashes.push({ x, y, t: 0, kind: 'ring' });
  }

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
            kind: 'ring',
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
        kind: 'rain',
      });
    }
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].t += dt;
      const life = this.splashes[i].kind === 'ring' ? RING_LIFE_S : SPLASH_LIFE;
      if (this.splashes[i].t > life) this.splashes.splice(i, 1);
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
      const life = s.kind === 'ring' ? RING_LIFE_S : SPLASH_LIFE;
      const k = s.t / life;
      const x = Math.round(s.x * 0.5) * 2;
      const y = Math.round(s.y * 0.5) * 2;
      // P4: vong ring (la dap nuoc) phai thay duoc ca khi troi quang — alpha
      // rieng 0.6, khong phu thuoc cuong do mua nhu splash mua.
      // San alpha 0.2: 2 khung cuoi (cung tren/duoi) van doc duoc khi mo dan,
      // khong chim han vao nuoc toi truoc khi het 1 s.
      // Audit5 B#7: vong gon sang + ro hon (cu 0.2+0.5, anh tinh khong thay tren be tong)
      ctx.globalAlpha = s.kind === 'ring' ? 0.35 + (1 - k) * 0.6 : (1 - k) * 0.55 * this.intensity + 0.1;
      if (depthAt(s.x, s.y) > 0.02) {
        // P4: vong gon 5 khung bake san — rain chay nhanh qua khung 0-2,
        // ring cham di het 5 khung (no tu 3x1 len cao 9 hang roi vo).
        const frame = s.kind === 'ring' ? Math.min(4, Math.floor(k * 5)) : Math.min(2, Math.floor(k * 3));
        const spr = getRingFrameSprite(frame);
        ctx.drawImage(spr, x - spr.width, y - spr.height, spr.width * 2, spr.height * 2);
      } else if (k < 0.5) {
        // Audit5 B#7: tren dat kho (be tong/bun) cung ve VONG GON thay duoc —
        // truoc day chi 2 giot ban nho 10px nen anh tinh khong thay cai nao.
        const frame = Math.min(2, Math.floor(k * 3));
        const spr = getRingFrameSprite(frame);
        ctx.globalAlpha = 0.55 * (1 - k);
        ctx.drawImage(spr, x - spr.width, y - spr.height, spr.width * 2, spr.height * 2);
        const up = Math.round((1 - k * 2) * 2) * 2;
        const drop = this.dropSprite(up);
        ctx.drawImage(drop, x - 4, y - up - 2, 10, up + 4);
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
        ctx.globalAlpha = this.flash * 0.55 * fade * (this.reduceFlash ? 0.2 : 1);
        ctx.fillStyle = '#dfe8ff';
        ctx.fillRect(Math.round((this.boltWorldX + wob) * 0.5) * 2 - 8, Math.round(wy * 0.5) * 2, 16, 2);
      }
    }
    ctx.restore();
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

  /**
   * R-E#2: bake 1 tile mua cho 1 lop — canvas (viewW+160) x (2*viewH) chua
   * vet mua ngau nhien theo dung luat lop (toc do/dai/mau/alpha, ti le sinh
   * 140:100:55). So vet/lop = so vet o intensity 1 tren 1 man hinh, nhan
   * theo dien tich tile. Key gom do nghieng wq (Audit5 B#7: nghieng x1.4
   * theo gio) nen gio doi huong thi bake lai; cache toi da 12 tile.
   */
  private rainTile(layer: 0 | 1 | 2, viewW: number, viewH: number): HTMLCanvasElement {
    const effWind = this.slantedRain ? this.wind : 0;
    const wq = Math.round(effWind * 14) / 10; // Audit5 B#7: nghieng ro hon theo gio (x1.4)
    const key = 'L' + layer + ':' + viewW + 'x' + viewH + ':' + wq;
    const hit = this.rainTiles.get(key);
    if (hit) return hit;
    const TW = viewW + 160;
    const TH = viewH * 2;
    const tile = document.createElement('canvas');
    tile.width = TW;
    tile.height = TH;
    const c = tile.getContext('2d')!;
    const wdt = layer === 2 ? 3 : layer === 1 ? 2 : 1; // Audit5 B#7: vet gan day 3px
    const [l0, l1] = LAYER_LEN[layer];
    const perScreen = ([140 / 295, 100 / 295, 55 / 295][layer] as number) * 340;
    // Chi ~3/4 giot dang roi o bat ky luc nao (con lai nghi 0.55s o day
    // man sau khi dap — 2/3 so giot dap nghi truoc khi roi lai): tile chi
    // bake so vet DANG ROI de mat do nhin thay dung nhu cu (~250 vet),
    // khong day dac gap ruoi nhu bake du 340.
    const fallT = viewH / RAIN_LAYER_SPEED[layer];
    const fallFrac = fallT / (fallT + (2 / 3) * REST_TIME);
    const n = Math.round(perScreen * fallFrac * (TW / viewW) * (TH / viewH));
    c.fillStyle = LAYER_COLOR[layer];
    // G3 A305: vet lop gan to lien thanh vet dac (buoc 1px, cao 1px);
    // lop xa/giua giu net dut cu (buoc 2px) cho nhe.
    const step = layer === 2 ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const len = l0 + Math.floor(Math.random() * (l1 - l0 + 1));
      const x = Math.floor(Math.random() * TW);
      const y = Math.floor(Math.random() * TH);
      for (let k = 0; k < len; k += step) {
        c.fillRect(Math.round(x + wq * k), y + k, wdt, step);
      }
    }
    if (this.rainTiles.size >= 12) this.rainTiles.clear();
    this.rainTiles.set(key, tile);
    return tile;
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
    // R-E#2: vet mua bake theo lop thanh 1 canvas cuon/lop, blit 2-4 lan
    // (wrap doc + ngang) thay vi 1 drawImage/giot (~340 lan/khung o bao).
    // Mo phong giot (update) giu nguyen: vong gon + cham nghi van chay tu
    // drops[]; chi cach VE vet doi. Mat do vet co dinh o muc intensity 1,
    // cuong do chi dieu alpha (nhu cu) — mua nhe mo hon chu khong thua giot.
    const effWind = this.slantedRain ? this.wind : 0;
    if (this.intensity > 0.01) {
      const tileH = viewH * 2;
      const tileW = viewW + 160;
      for (let layer = 0; layer < 3; layer++) {
        if (!this.slantedRain && layer === 1) continue;
        const tile = this.rainTile(layer as 0 | 1 | 2, viewW, viewH);
        ctx.globalAlpha = LAYER_ALPHA[layer] * Math.min(1, this.intensity * 1.6);
        // Cuon xuong theo toc do lop; troi ngang theo gio (dx/dy = wind,
        // khop do nghieng vet da bake) — wrap ca 2 chieu.
        const scroll = (this.clock * RAIN_LAYER_SPEED[layer]) % tileH;
        const ox = (((effWind * scroll) % tileW) + tileW) % tileW;
        const dx = Math.round(ox - 80);
        const dy = Math.round(scroll - tileH);
        ctx.drawImage(tile, dx, dy);
        if (scroll > 0) ctx.drawImage(tile, dx, Math.round(scroll));
        if (dx > 0) {
          ctx.drawImage(tile, Math.round(dx - tileW), dy);
          if (scroll > 0) ctx.drawImage(tile, Math.round(dx - tileW), Math.round(scroll));
        }
      }
      // Cham nghi 1px o day man (P5): giot dap nghi 0.55s — van ve tu
      // drops[] bang fillRect, khong ton drawImage.
      for (const d of this.drops) {
        if (d.restUntil <= this.clock) continue;
        const sway = Math.sin(this.clock * 1.5 + d.phase) * d.swayAmp;
        ctx.globalAlpha = LAYER_ALPHA[d.layer] * Math.min(1, this.intensity * 1.6);
        ctx.fillStyle = LAYER_COLOR[d.layer];
        ctx.fillRect(Math.round(d.x + sway), viewH - 1, 1, 1);
      }
      ctx.globalAlpha = 1;
    }

    if (this.flash > 0) {
      // Double-flicker: bright, dip, bright again, then fade — loe ca man hinh
      const f = this.flash > 0.82 ? 1 : this.flash > 0.7 ? 0.35 : this.flash;
      // A428: giam chop sang thi flash toan man hinh chi con 20%.
      const fScale = this.reduceFlash ? 0.2 : 1;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = f * 0.5 * this.flashStrength * fScale;
      ctx.fillStyle = '#b8c8ff';
      ctx.fillRect(0, 0, viewW, viewH);
      // Loi trang o giua tia chop: chop danh xuong dau thi ca man hinh trang loa mot nhi
      // A428: giam chop sang thi bo han lop trang giua (chop manh nhat).
      if (f > 0.6 && !this.reduceFlash) {
        ctx.globalAlpha = (f - 0.6) * 0.45 * this.flashStrength;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, viewW, viewH);
      }
      if (this.flash > 0.45 && this.bolt.length >= 4) {
        ctx.globalAlpha = 0.5 * this.flashStrength * fScale;
        ctx.fillStyle = '#8fa8ff';
        for (let i = 0; i + 3 < this.bolt.length; i += 2) this.segment(ctx, i, 5);
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#ffffff';
        for (let i = 0; i + 3 < this.bolt.length; i += 2) this.segment(ctx, i, 2);
        // nhanh set phu: tia 1px re ra o moi khop thu 3, doi ben xen ke
        ctx.globalAlpha = 0.5 * this.flashStrength * fScale;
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
