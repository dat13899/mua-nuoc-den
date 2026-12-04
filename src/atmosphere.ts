// River-chapter atmosphere drawn over the lit scene: mist over water, drifting leaves,
// slanted sun shafts at dawn/dusk and flocks of white herons (cò) with ground shadows.
// Pure decoration: no gameplay state, everything is derived from time and a few particles.

import { Camera, SCENE_MUL } from './camera';
import { getRingFrameSprite, RING_LIFE_S } from './weather';

interface Leaf {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  color: string;
}

/** P4 SpriteCook (bai ao): la tren nuoc — roi 1.2 s tu cay ven song -> dap
 * nuoc tao vong gon -> troi theo dong 3 s (3 px/s) co bong duoi -> chim
 * 0.6 s. World-space (kham camera transform), khac la screen-space. */
interface WaterLeaf {
  sx: number; sy: number; // diem roi (tan cay)
  tx: number; ty: number; // diem dap nuoc
  x: number; y: number;
  phase: 'fall' | 'drift' | 'sink';
  t: number;
  color: string;
  seed: number;
  dir: number; // huong troi (+1/-1 theo gio)
  ringT: number; // tuoi vong gon luc dap (-1 = chua dap)
}
const WATER_LEAF_FALL_S = 1.2;
const WATER_LEAF_DRIFT_S = 3;
const WATER_LEAF_SINK_S = 0.6;
const WATER_LEAF_MAX = 8;

interface Heron {
  x: number;
  y: number;
  phase: number;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
}

/** Hash 0..1 de cho suong co cho dac cho loang, khong deu nhau */
const h1 = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Soft horizontal mist puff, baked once and stretched (co ban tim cho ho den) */
const mistSprites = new Map<string, HTMLCanvasElement>();
function getMistSprite(violet = false): HTMLCanvasElement {
  const key = violet ? 'violet' : 'pale';
  const hit = mistSprites.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const g = c.getContext('2d');
  if (g) {
    g.setTransform(1, 0, 0, 0.25, 0, 0);
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    const base = violet ? '150, 120, 200' : '206, 220, 228';
    grad.addColorStop(0, 'rgba(' + base + ', 1)');
    grad.addColorStop(0.6, 'rgba(' + base + ', 0.45)');
    grad.addColorStop(1, 'rgba(' + base + ', 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  mistSprites.set(key, c);
  return c;
}

const LEAF_COLORS = ['#7ab055', '#a8c060', '#d8b050', '#c07a3a', '#e8d8a0'];

/** Soft grey smoke puff, baked once and stretched (nhu mist sprite nhung xam).
 * G3: export de particles.ts dung chung cho hat khoi no/bep thay fillRect vuong. */
let smokeSprite: HTMLCanvasElement | null = null;
export function getSmokeSprite(): HTMLCanvasElement {
  if (smokeSprite) return smokeSprite;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 16;
  const g = c.getContext('2d');
  if (g) {
    g.setTransform(1, 0, 0, 0.25, 0, 0);
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, 'rgba(150, 148, 140, 1)');
    grad.addColorStop(0.6, 'rgba(150, 148, 140, 0.45)');
    grad.addColorStop(1, 'rgba(150, 148, 140, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  smokeSprite = c;
  return c;
}

export class Atmosphere {
  private leaves: Leaf[] = [];
  /** La tren nuoc (world-space) — public de harness/dev doc duoc. */
  waterLeaves: WaterLeaf[] = [];
  private waterLeafTimer = 0;
  private herons: Heron[] = [];
  private fireflies: Firefly[] = [];
  private flockTimer = 6;
  private flockDir = 1;
  private wind = 0.3;
  /** Khoi bep: boc len tu bep lua/bep lang, troi theo gio (world space) */
  private smoke: { x: number; y: number; t: number; life: number }[] = [];
  private smokeTimer = 0;

  update(dt: number, viewW: number, viewH: number, camera: Camera, daylight: number, night = 0, moonless = false, wind = 0.3, leafBase = 26, smokeSources: { x: number; y: number }[] = [], waterTrees: { x: number; y: number }[] = [], depthAt?: (x: number, y: number) => number) {
    this.wind = wind;
    // Leaves only by day; they drift with the wind in screen space (gio manh thi la bay ngang nhanh)
    const wanted = Math.round(leafBase * daylight);
    while (this.leaves.length < wanted) {
      this.leaves.push({
        x: Math.random() * viewW,
        y: Math.random() * viewH,
        vx: 8 + Math.random() * 10,
        vy: 6 + Math.random() * 8,
        phase: Math.random() * 10,
        color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
      });
    }
    if (this.leaves.length > wanted) this.leaves.length = wanted;
    for (const l of this.leaves) {
      l.phase += dt;
      l.x += (l.vx + this.wind * 26 + Math.sin(l.phase * 1.7) * 12) * dt;
      l.y += l.vy * dt;
      if (l.x > viewW + 4) l.x = -4;
      if (l.y > viewH + 4) {
        l.y = -4;
        l.x = Math.random() * viewW;
      }
    }

    // P4: la tren nuoc — chi ban ngay, chi khi fallingLeaves bat (leafBase > 0,
    // Thap = 0) va co cay ven song trong/tam nhin. Sinh tu cay: thu 6 huong
    // quanh goc tim nuoc (depthAt > 0.05); roi 1.2 s -> dap nuoc tao vong
    // -> troi 3 s theo gio -> chim 0.6 s. Cap 8 la (theo cong chat luong).
    if (daylight > 0.05 && leafBase > 0 && waterTrees.length && depthAt) {
      const wantedWater = Math.min(WATER_LEAF_MAX, Math.max(2, Math.round(leafBase * 0.3)));
      this.waterLeafTimer -= dt;
      if (this.waterLeafTimer <= 0 && this.waterLeaves.length < wantedWater) {
        this.waterLeafTimer = 0.5;
        // Loc cay gan camera truoc: boc ngau nhien tu toan bo 100+ cay thi
        // hau het roi ngoai tam nhin, spawn thua (do duoc: 1-2 la thay vi 8).
        const nearTrees = waterTrees.filter(
          (t) => Math.abs(t.x - camera.x) <= viewW * 1.4 && Math.abs(t.y - camera.y) <= viewH * 1.4,
        );
        if (nearTrees.length) {
        // Cay ven song thuong cach mep nuoc 60-160 world — quet 8 huong x
        // 4 khoang cach (40/80/120/160) tim nuoc, thay vi doan huong ngau
        // nhien gan goc (nuoc hay nam ngoai tam 44 world).
        for (let attempt = 0; attempt < 4; attempt++) {
          const tree = nearTrees[Math.floor(Math.random() * nearTrees.length)];
          let tx = 0, ty = 0, found = false;
          const baseAng = Math.random() * Math.PI * 2;
          for (let k = 0; k < 8 && !found; k++) {
            const ang = baseAng + (k * Math.PI) / 4;
            for (const dist of [40, 80, 120, 160]) {
              const px = tree.x + Math.cos(ang) * dist;
              const py = tree.y + Math.sin(ang) * dist * 0.7;
              if (depthAt(px, py) > 0.05) { tx = px; ty = py; found = true; break; }
            }
          }
          if (!found) continue;
          this.waterLeaves.push({
            sx: tree.x, sy: tree.y - 12, tx, ty,
            x: tree.x, y: tree.y - 12,
            phase: 'fall', t: 0,
            color: LEAF_COLORS[Math.floor(Math.random() * LEAF_COLORS.length)],
            seed: Math.random() * 10,
            dir: this.wind >= 0 ? 1 : -1,
            ringT: -1,
          });
          break;
        }
        }
      }
    } else this.waterLeaves.length = 0;
    for (let i = this.waterLeaves.length - 1; i >= 0; i--) {
      const l = this.waterLeaves[i];
      l.t += dt;
      if (l.ringT >= 0) l.ringT += dt;
      if (l.phase === 'fall') {
        const k = Math.min(1, l.t / WATER_LEAF_FALL_S);
        l.x = l.sx + (l.tx - l.sx) * k + Math.sin(l.t * 5 + l.seed) * 3;
        l.y = l.sy + (l.ty - l.sy) * k;
        if (l.t >= WATER_LEAF_FALL_S) {
          l.phase = 'drift';
          l.t = 0;
          l.ringT = 0;
        }
      } else if (l.phase === 'drift') {
        // Troi theo dong 3 px/s (virtual px = 6 world/s), co bong duoi.
        l.x += l.dir * 6 * dt;
        l.y += Math.sin(l.t * 2 + l.seed) * 0.4 * dt;
        if (l.t >= WATER_LEAF_DRIFT_S) {
          l.phase = 'sink';
          l.t = 0;
        }
      } else {
        l.y += 1 * dt;
        if (l.t >= WATER_LEAF_SINK_S) this.waterLeaves.splice(i, 1);
      }
      if (l.ringT >= RING_LIFE_S) l.ringT = -1;
    }

    // Dom dom hoang bay lap loe ban dem, dem khong trang thi dong hon gap doi; ban ngay thi tan het
    const wantedFlies = Math.round((moonless ? 22 : 10) * night);
    while (this.fireflies.length < wantedFlies) {
      this.fireflies.push({
        x: Math.random() * viewW,
        y: viewH * 0.25 + Math.random() * viewH * 0.65,
        vx: (Math.random() - 0.5) * 8,
        vy: (Math.random() - 0.5) * 6,
        phase: Math.random() * 10,
      });
    }
    if (this.fireflies.length > wantedFlies) this.fireflies.length = wantedFlies;
    for (const f of this.fireflies) {
      f.phase += dt;
      f.x += (f.vx + Math.sin(f.phase * 0.9) * 6) * dt;
      f.y += (f.vy + Math.cos(f.phase * 0.7) * 5) * dt;
      if (f.x < -4) f.x = viewW + 4;
      else if (f.x > viewW + 4) f.x = -4;
      if (f.y < 0) f.y = viewH;
      else if (f.y > viewH) f.y = 0;
    }

    // Kitchen smoke: a puff rises from each hearth/campfire, drifts with the wind and fades
    if (smokeSources.length) {
      this.smokeTimer -= dt;
      if (this.smokeTimer <= 0 && this.smoke.length < 14) {
        this.smokeTimer = 0.9;
        for (const s of smokeSources) {
          if (this.smoke.length >= 14) break;
          if (Math.abs(s.x - camera.x) > viewW * 1.2 || Math.abs(s.y - camera.y) > viewH * 1.2) continue;
          this.smoke.push({ x: s.x, y: s.y - 10, t: 0, life: 3 + Math.random() });
        }
      }
    } else this.smoke.length = 0;
    for (let i = this.smoke.length - 1; i >= 0; i--) {
      const s = this.smoke[i];
      s.t += dt;
      s.y -= 13 * dt;
      s.x += this.wind * 22 * dt;
      if (s.t >= s.life) this.smoke.splice(i, 1);
    }

    // A flock of herons crosses the screen every so often during the day (world space)
    this.flockTimer -= dt;
    if (this.flockTimer <= 0 && this.herons.length === 0 && daylight > 0.6) {
      this.flockTimer = 25 + Math.random() * 30;
      this.flockDir = Math.random() < 0.5 ? 1 : -1;
      const sx = camera.x - this.flockDir * (viewW + 60);
      const sy = camera.y - viewH * 0.6 + Math.random() * viewH * 0.8;
      const n = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        this.herons.push({ x: sx - this.flockDir * i * 26, y: sy + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 18, phase: Math.random() * 6 });
      }
    }
    for (const h of this.herons) {
      h.x += this.flockDir * 70 * dt;
      h.y -= 8 * dt;
      h.phase += dt * 6;
    }
    if (this.herons.length && this.herons.every((h) => Math.abs(h.x - camera.x) > viewW * 1.6)) {
      if (this.herons.every((h) => (h.x - camera.x) * this.flockDir > 0)) this.herons.length = 0;
    }
  }

  /** World-space layer (camera transform applied): mist banks over the water and heron shadows. */
  renderWorld(
    ctx: CanvasRenderingContext2D,
    vLeft: number,
    vTop: number,
    vW: number,
    vH: number,
    time: number,
    mist: number,
    depthAt: (x: number, y: number) => number,
    ground: string = 'DELTA',
    dew: number = 0
  ) {
    // Chuong 3 ho den: suong nhuom tim, dac hon mot chut
    const violetMist = ground === 'BLIGHT';
    const mistSprite = getMistSprite(violetMist);
    const mistBoost = violetMist ? 1.25 : 1;
    if (mist > 0.02) {
      // Long low wisps: horizontal dithered bands that drift and breathe.
      // Suong dac gan tam nhin, loang dan ra xa (chieu sau thay vi mot tam man deu),
      // va cuon thanh dai co cho dac cho loang theo hash cua hang/cot.
      ctx.save();
      const cx0 = vLeft + vW / 2;
      const cy0 = vTop + vH / 2;
      const maxD = Math.hypot(vW, vH) / 2;
      // R-E#3: hang suong thua gap doi (36 -> 72 world), puff cao gap doi
      // (28 -> 56) de van phu kin — so drawImage suong ~96 -> ~50 o diem
      // ven song; khoang cach giua cac dai suong giu nguyen ti le (~22%).
      const y0 = Math.floor(vTop / 72) * 72;
      for (let y = y0; y < vTop + vH + 72; y += 72) {
        const row = Math.floor(y / 72);
        const drift = (time * (6 + (row % 3) * 3)) % 400;
        for (let k = -1; k < vW / 200 + 2; k++) {
          const cx = Math.floor((vLeft - (vLeft % 200) + k * 200 + drift + (row % 4) * 57) / 2) * 2;
          if (depthAt(cx, y) < 0.02) continue;
          const breathe = 0.5 + 0.5 * Math.sin(time * 0.4 + row + k);
          const len = 70 + ((row * 37 + k * 13) % 5) * 24;
          const patch = 0.35 + 0.65 * h1(row * 7.3 + k * 3.1); // dai suong co cho dac, cho loang
          const dist01 = Math.min(1, Math.hypot(cx - cx0, y - cy0) / maxD);
          const fade = 1 - 0.75 * dist01; // cang xa tam nhin cang loang
          ctx.globalAlpha = mist * mistBoost * (0.16 + 0.16 * breathe) * patch * fade;
          ctx.drawImage(mistSprite, cx - len, y - 28, len * 2, 56);
        }
      }
      ctx.restore();
    }
    // Suong mai: cham sang trang li ti tren co kho luc binh minh, nhap nhay
    // nhe roi tan dan khi nang len.
    if (dew > 0.02) {
      ctx.save();
      const dx0 = Math.floor(vLeft / 24) * 24;
      const dy0 = Math.floor(vTop / 24) * 24;
      for (let y = dy0; y < vTop + vH; y += 24) {
        for (let x = dx0; x < vLeft + vW; x += 24) {
          const hx = h1(Math.floor(x / 24) * 3.7 + Math.floor(y / 24) * 9.1);
          if (hx < 0.55) continue;
          if (depthAt(x, y) > 0.02) continue;
          const tw = 0.5 + 0.5 * Math.sin(time * 2 + hx * 20);
          ctx.globalAlpha = dew * (0.15 + 0.35 * tw);
          ctx.fillStyle = '#e8f4ff';
          ctx.fillRect(Math.round(x * 0.5) * 2, Math.round(y * 0.5) * 2, 2, 2);
        }
      }
      ctx.restore();
    }
    if (this.smoke.length) {
      for (const s of this.smoke) {
        const k = s.t / s.life;
        const w = 22 + k * 26;
        ctx.globalAlpha = (1 - k) * 0.22;
        ctx.drawImage(getSmokeSprite(), Math.round(s.x - w / 2), Math.round(s.y - 7), Math.round(w), 14);
      }
      ctx.globalAlpha = 1;
    }
    // P4: la tren nuoc — vong gon luc dap (sprite 5 khung dung chung voi
    // weather) + la co bong duoi khi troi/chim, mo dan khi chim.
    if (this.waterLeaves.length) {
      ctx.save();
      for (const l of this.waterLeaves) {
        const lx = Math.round(l.x * 0.5) * 2;
        const ly = Math.round(l.y * 0.5) * 2;
        if (lx < vLeft - 30 || lx > vLeft + vW + 30 || ly < vTop - 20 || ly > vTop + vH + 20) continue;
        if (l.ringT >= 0) {
          const rk = l.ringT / RING_LIFE_S;
          const spr = getRingFrameSprite(Math.min(4, Math.floor(rk * 5)));
          ctx.globalAlpha = 0.2 + (1 - rk) * 0.5;
          ctx.drawImage(spr, lx - spr.width, ly - spr.height, spr.width * 2, spr.height * 2);
        }
        const alpha = l.phase === 'sink' ? Math.max(0, 1 - l.t / WATER_LEAF_SINK_S) : l.phase === 'fall' ? Math.min(1, l.t / 0.4) : 1;
        // La tren nuoc ve 4x2 world (~6x3 man hinh): la screen-space chi
        // 1-2 px, tren nuoc toi thi chum han — la troi la nhan vat chinh cua
        // P4 nen phai doc duoc la la khi nhin thoang qua.
        if (l.phase !== 'fall') {
          ctx.globalAlpha = alpha * 0.3;
          ctx.fillStyle = '#0a140a';
          ctx.fillRect(lx, ly + 2, 4, 1);
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = l.color;
        const flip = Math.sin(l.t * 3 + l.seed) > 0;
        ctx.fillRect(lx, ly, 4, 2);
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = '#1a2a08';
        ctx.fillRect(lx + (flip ? 1 : 2), ly, 1, 2);
        ctx.globalAlpha = alpha * 0.5;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(lx, ly, 1, 1);
      }
      ctx.restore();
    }
    // Heron shadows fall well below the birds (they fly high)
    if (this.herons.length) {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 20, 10, 0.22)';
      for (const h of this.herons) {
        const sx = Math.round(h.x * 0.5) * 2 + 40;
        const sy = Math.round(h.y * 0.5) * 2 + 150;
        const flap = Math.sin(h.phase) > 0 ? 2 : 0;
        ctx.fillRect(sx - 12, sy - flap, 10, 2);
        ctx.fillRect(sx + 2, sy - flap, 10, 2);
        ctx.fillRect(sx - 4, sy, 8, 4);
      }
      ctx.restore();
    }
  }

  /** Screen-space layer (no camera transform): sun shafts, herons, falling leaves, wild fireflies, morning fog veil. */
  renderScreen(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, camera: Camera, time: number, sunShaft: number, daylight: number, night = 0, veil = 0) {
    ctx.save();
    if (veil > 0.02) {
      // Y tuong 8: suong som day (veil >= 0,9) thi phu them lop trang mo
      // toan man + 2 dai suong nua cho thay ro suong, khong chi 3 dai mo
      // nhu sang thuong. Mau wash dung dung RGB cua sprite suong
      // ('206, 220, 228') — khong them mau moi vao palette.
      if (veil >= 0.9) {
        ctx.globalAlpha = (veil - 0.85) * 0.6;
        ctx.fillStyle = 'rgb(206, 220, 228)';
        ctx.fillRect(0, 0, viewW, viewH);
      }
      // Man suong sang: 3 dai suong mo troi ngang man hinh, day nhat luc binh minh roi tan dan
      const bands = veil >= 0.9 ? 5 : 3;
      for (let i = 0; i < bands; i++) {
        const drift = ((time * (5 + i * 2) + i * 173) % (viewW + 320)) - 160;
        const y = viewH * (bands === 5 ? 0.15 + i * 0.16 : 0.25 + i * 0.22) + Math.sin(time * 0.3 + i * 2) * 6;
        ctx.globalAlpha = veil * (0.1 - i * 0.02);
        ctx.drawImage(getMistSprite(), Math.round(drift), Math.round(y - 14), 320, 28);
      }
      ctx.globalAlpha = 1;
    }
    if (sunShaft > 0.02) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ffcf8a';
      for (let i = 0; i < 5; i++) {
        const base = ((i * 97 + Math.floor(camera.x * 0.15)) % (viewW + 160)) - 80;
        const a = sunShaft * (0.05 + 0.03 * Math.sin(time * 0.3 + i * 2));
        ctx.globalAlpha = a;
        const w = 10 + (i % 3) * 8;
        // Zoom xa (cao > 324): doan tia dai gap doi, buoc gap doi — cung do
        // phu, bot mot nua so goi; 270/324 giu nguyen.
        const step = viewH > 324 * SCENE_MUL ? 4 : 2;
        for (let y = 0; y < viewH; y += step) {
          ctx.fillRect(Math.round(base + y * 0.45), y, w, step);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    }
    // Herons: white body, grey wing tips, yellow beak
    if (this.herons.length) {
      const sc = camera.getVirtualScale();
      for (const h of this.herons) {
        const x = Math.round((h.x - camera.x) * sc + viewW / 2);
        const y = Math.round((h.y - camera.y) * sc + viewH / 2);
        if (x < -20 || x > viewW + 20 || y < -20 || y > viewH + 20) continue;
        const up = Math.sin(h.phase) > 0;
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#f4f2ea';
        ctx.fillRect(x - 2, y, 5, 2);
        ctx.fillRect(x - 6, y + (up ? -2 : 1), 4, 1);
        ctx.fillRect(x + 3, y + (up ? -2 : 1), 4, 1);
        ctx.fillStyle = '#9aa0a0';
        ctx.fillRect(x - 7, y + (up ? -3 : 2), 1, 1);
        ctx.fillRect(x + 7, y + (up ? -3 : 2), 1, 1);
        ctx.fillStyle = '#e8c040';
        ctx.fillRect(x + (this.flockDir > 0 ? 3 : -3), y, 1, 1);
      }
    }
    if (night > 0.05) {
      for (const f of this.fireflies) {
        const blink = 0.5 + 0.5 * Math.sin(time * 2.2 + f.phase * 2.1);
        if (blink < 0.35) continue;
        ctx.globalAlpha = night * blink;
        ctx.fillStyle = '#e8ff8a';
        // G3 A329: dom dom to hon (2px -> 3px) + halo sang hon khi blink manh
        ctx.fillRect(Math.round(f.x), Math.round(f.y), 3, 3);
        if (blink > 0.85) {
          ctx.globalAlpha = night * blink * 0.5;
          ctx.fillRect(Math.round(f.x) - 1, Math.round(f.y), 5, 3);
        }
      }
    }
    if (daylight > 0.05) {
      for (const l of this.leaves) {
        ctx.globalAlpha = Math.min(1, daylight * 1.2);
        ctx.fillStyle = l.color;
        const flip = Math.sin(l.phase * 3) > 0;
        const lx = Math.round(l.x);
        const ly = Math.round(l.y);
        ctx.fillRect(lx, ly, flip ? 2 : 1, 1);
        if (flip) {
          // gan la toi o giua + mep sang: la co gan, khong phai mot cham mau don
          ctx.globalAlpha = Math.min(1, daylight * 1.2) * 0.4;
          ctx.fillStyle = '#1a2a08';
          ctx.fillRect(lx + 1, ly, 1, 1);
          ctx.globalAlpha = Math.min(1, daylight * 1.2) * 0.45;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(lx, ly, 1, 1);
        }
      }
    }
    ctx.restore();
  }
}
