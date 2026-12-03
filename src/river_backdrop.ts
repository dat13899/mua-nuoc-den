import { SCENE_MUL } from './camera';
// Far scenery for the river chapters, drawn in screen space before the world: a sky that follows the
// day cycle (sun or moon on an arc, stars, drifting clouds that darken in storms), a hazy far bank of
// coconut palms, a band of far river with a passing sampan, and the near bank with stilt houses.
// Below the map's north horizon (world y = 120) and past its other edges the river simply continues.

import { coolColor, coolKAt } from './day_cycle';

const HORIZON_WORLD_Y = 120;

type RGB = [number, number, number];

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: RGB) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

/** Sky top / horizon colours through the day (t: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight) */
const SKY_KEYS: [number, RGB, RGB][] = [
  [0, hex('#4a5a8a'), hex('#f08050')],
  [0.1, hex('#5a8ac8'), hex('#d4e4e8')],
  [0.25, hex('#4f8fd8'), hex('#c4e2f0')],
  [0.42, hex('#5a7ab8'), hex('#f0c890')],
  [0.5, hex('#40284e'), hex('#e85a30')],
  [0.58, hex('#1e2450'), hex('#6a4a78')],
  [0.75, hex('#0a1030'), hex('#1c2a50')],
  [0.92, hex('#141a40'), hex('#3a3a68')],
  [1, hex('#4a5a8a'), hex('#f08050')],
];

function skyAt(t: number): [RGB, RGB] {
  for (let i = 0; i < SKY_KEYS.length - 1; i++) {
    const [t0, a0, b0] = SKY_KEYS[i];
    const [t1, a1, b1] = SKY_KEYS[i + 1];
    if (t >= t0 && t <= t1) {
      const kf = (t - t0) / (t1 - t0);
      const k = kf * kf * (3 - 2 * kf); // smoothstep nhu day_cycle: troi doi tong muot, khong gay o moc
      return [mix(a0, a1, k), mix(b0, b1, k)];
    }
  }
  return [SKY_KEYS[0][1], SKY_KEYS[0][2]];
}

/**
 * P6: mau troi sau khi lam lanh theo cung k voi grade trong map
 * (coolKAt(t01) — dong bo SKY_KEYS voi day_cycle.ts). Trua k = 0 nen
 * troi trua bang dung SKY_KEYS goc; hoang hon/binh minh bot do-cam,
 * dem lanh hon (nhu grade).
 */
export function cooledSkyAt(t01: number): [RGB, RGB] {
  const [top, bot] = skyAt(t01);
  const k = coolKAt(t01);
  return [coolColor(top, k), coolColor(bot, k)];
}

/** Deterministic 0..1 noise */
const h1 = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const wrap = (v: number, m: number) => ((v % m) + m) % m;

export function renderRiverBackdrop(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number,
  scale: number,
  t01: number,
  storm: number,
  time: number,
  bloodMoon: boolean = false,
  extraSky: boolean = false
) {
  const hy = Math.round((HORIZON_WORLD_Y - camY) * scale + viewH / 2);
  // P6: troi lam lanh theo cung k voi grade trong map (truoc khi tron bao).
  let [top, bot] = cooledSkyAt(t01);
  const stormTop = hex('#3a424e');
  const stormBot = hex('#6a7480');
  top = mix(top, stormTop, storm * 0.8);
  bot = mix(bot, stormBot, storm * 0.75);
  const night = t01 > 0.53 && t01 < 0.97 ? Math.min(1, Math.min(t01 - 0.53, 0.97 - t01) / 0.08) : 0;

  ctx.save();
  // The river everywhere below the horizon (seen past the map's sides and bottom)
  const deep = mix(hex('#24525e'), top, 0.35);
  ctx.fillStyle = css(deep);
  ctx.fillRect(0, Math.max(0, hy), viewW, viewH);
  ctx.fillStyle = css(mix(deep, bot, 0.45));
  for (let i = 0; i < 40; i++) {
    const y = Math.max(hy + 4, 0) + Math.floor(h1(i) * viewH);
    if (y >= viewH) continue;
    const x = Math.floor(wrap(h1(i + 9) * 900 + time * (4 + (i % 3) * 3) - camX * scale, viewW + 40)) - 20;
    ctx.fillRect(x, y & ~1, 6 + (i % 4) * 4, 1);
  }
  if (hy <= 0) {
    ctx.restore();
    return;
  }

  // Sky: 12 colour bands with a checker dither row between neighbours
  const bands = 12;
  const bandH = Math.max(2, Math.ceil(hy / bands / 2) * 2);
  for (let b = 0; b < bands; b++) {
    const y0 = b * bandH;
    if (y0 >= hy) break;
    const c = mix(top, bot, Math.pow(b / (bands - 1), 1.4));
    ctx.fillStyle = css(c);
    ctx.fillRect(0, y0, viewW, Math.min(bandH, hy - y0));
    if (b > 0) {
      ctx.fillStyle = css(mix(top, bot, Math.pow((b - 1) / (bands - 1), 1.4)));
      // Zoom xa (cao > 324): checker thua gap doi, moi pixel ao nho hon
      // tren man hinh nen nhin van nhu cu; 270/324 giu nguyen.
      const ds = viewH > 324 * SCENE_MUL ? 8 : 4;
      for (let x = 0; x < viewW; x += ds) ctx.fillRect(x, y0, 2, 1);
      for (let x = ds / 2; x < viewW; x += ds) ctx.fillRect(x, y0 + 1, 2, 1);
    }
  }

  // Stars
  if (night > 0) {
    for (let i = 0; i < 70; i++) {
      const y = Math.floor(h1(i * 3.1) * hy * 0.8);
      const x = Math.floor(wrap(h1(i * 7.7) * 1200 - camX * scale * 0.02, viewW));
      const tw = 0.5 + 0.5 * Math.sin(time * (1 + h1(i) * 3) + i);
      ctx.globalAlpha = night * (1 - storm) * (0.35 + 0.65 * tw) * (1 - y / hy);
      ctx.fillStyle = i % 7 === 0 ? '#ffe8c0' : '#dfe8ff';
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Dai ngan ha: dai cheo cham mo tren troi dem, chi o muc Cao
  if (night > 0.5 && extraSky) {
    for (let i = 0; i < 60; i++) {
      const mx = Math.floor(wrap(h1(i * 3.3) * (viewW + 200) + time * 0.6 - camX * scale * 0.02, viewW + 100)) - 50;
      const my = Math.floor(hy * 0.12 + (mx / Math.max(1, viewW)) * hy * 0.45 + h1(i * 7.1) * hy * 0.12);
      if (my >= hy - 4) continue;
      const tw = 0.5 + 0.5 * Math.sin(time * 0.8 + i * 1.7);
      ctx.globalAlpha = night * (1 - storm) * (0.1 + 0.16 * tw);
      ctx.fillStyle = '#c8d4f0';
      ctx.fillRect(mx, my, 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Sun by day, moon by night, riding an arc across the sky
  const isDay = t01 < 0.5;
  const p = isDay ? t01 / 0.5 : (t01 - 0.5) / 0.5;
  const bx = Math.round(viewW * (0.08 + 0.84 * p) - camX * scale * 0.02);
  const by = Math.round(hy - 12 - (hy - 26) * Math.sin(Math.PI * p));
  // May bay che mat troi: anh sang mo dan roi sang lai theo chu ky may troi (~1 phut)
  const cloudVeil = 0.7 + 0.3 * Math.sin(time * 0.11 + 1.7);
  ctx.globalAlpha = (1 - storm * 0.9) * cloudVeil;
  if (isDay) {
    const low = 1 - Math.sin(Math.PI * p);
    ctx.fillStyle = css(mix(hex('#fff4c8'), hex('#ffb070'), low));
    ctx.globalAlpha *= 0.25;
    ctx.fillRect(bx - 12, by - 8, 24, 16);
    ctx.fillRect(bx - 8, by - 12, 16, 24);
    ctx.globalAlpha = (1 - storm * 0.9) * 1;
    ctx.fillRect(bx - 6, by - 4, 12, 8);
    ctx.fillRect(bx - 4, by - 6, 8, 12);
  } else if (bloodMoon) {
    // Trang mau: mat trang do ruc, co quang do mo quanh
    ctx.globalAlpha *= 0.3;
    ctx.fillStyle = '#e84050';
    ctx.fillRect(bx - 9, by - 7, 18, 14);
    ctx.fillRect(bx - 7, by - 9, 14, 18);
    ctx.globalAlpha = (1 - storm * 0.9) * cloudVeil;
    ctx.fillStyle = '#e84050';
    ctx.fillRect(bx - 5, by - 3, 10, 6);
    ctx.fillRect(bx - 3, by - 5, 6, 10);
    ctx.fillStyle = '#7a1020';
    ctx.fillRect(bx - 2, by - 4, 6, 8);
    ctx.fillRect(bx, by - 5, 4, 10);
  } else {
    ctx.fillStyle = '#e8ecf4';
    ctx.fillRect(bx - 5, by - 3, 10, 6);
    ctx.fillRect(bx - 3, by - 5, 6, 10);
    ctx.fillStyle = css(mix(top, bot, Math.max(0, by / hy)));
    ctx.fillRect(bx - 2, by - 4, 6, 8);
    ctx.fillRect(bx, by - 5, 4, 10);
  }
  ctx.globalAlpha = 1;

  // Clouds: flat-bottomed heaps, lit from above; a storm brings more, bigger and darker ones
  const cloudN = 6 + Math.round(storm * 10);
  const lit = mix(mix(bot, hex('#ffffff'), 0.55), hex('#5a6270'), storm * 0.85);
  const body = mix(mix(top, bot, 0.6), hex('#40464f'), storm * 0.9);
  for (let i = 0; i < cloudN; i++) {
    const w = Math.round((30 + h1(i * 5.3) * 50) * (1 + storm * 0.8));
    const x = Math.floor(wrap(h1(i * 2.7) * 1400 + time * (2 + storm * 6) - camX * scale * 0.05, viewW + w * 2)) - w;
    const y = Math.round(6 + h1(i * 4.1) * Math.max(10, hy * 0.55));
    if (y > hy - 30) continue;
    ctx.fillStyle = css(body);
    ctx.fillRect(x, y, w, 6);
    ctx.fillRect(x + Math.round(w * 0.15), y - 4, Math.round(w * 0.5), 4);
    ctx.fillRect(x + Math.round(w * 0.45), y - 7, Math.round(w * 0.35), 7);
    ctx.fillStyle = css(lit);
    ctx.fillRect(x + Math.round(w * 0.15), y - 4, Math.round(w * 0.5), 1);
    ctx.fillRect(x + Math.round(w * 0.45), y - 7, Math.round(w * 0.35), 2);
    ctx.fillRect(x, y, Math.round(w * 0.15), 1);
  }

  // Far bank: hazy coconut palms (aerial perspective pulls them toward the sky colour)
  const farY = hy - 22;
  const farCol = mix(hex('#2e4a38'), bot, 0.55);
  const farX = camX * scale * 0.15;
  // Rang duoc xa nhat: chi con bong mo hoa vao mau troi, troi cham nhat (parallax 0.08)
  const farMangX = camX * scale * 0.08;
  const farMangCol = mix(hex('#24382e'), bot, 0.72);
  ctx.fillStyle = css(farMangCol);
  for (let x = 0; x < viewW; x += 2) {
    const wx = x + farMangX;
    const hump = Math.round(4 + 2 * Math.sin(wx * 0.021 + 0.7) + 2 * Math.sin(wx * 0.047 + 2.1));
    ctx.fillRect(x, farY - hump, 2, hump + 2);
  }
  ctx.fillStyle = css(farCol);
  for (let x = 0; x < viewW; x += 2) {
    const wx = x + farX;
    const hump = Math.round(2 + 2 * Math.sin(wx * 0.05) + 2 * Math.sin(wx * 0.013 + 1));
    ctx.fillRect(x, farY - hump, 2, hump + 2);
  }
  for (let i = Math.floor(farX / 22) - 1; i < Math.floor((farX + viewW) / 22) + 2; i++) {
    const x = Math.round(i * 22 - farX + h1(i) * 10);
    const th = 10 + Math.round(h1(i + 3) * 12);
    const lean = h1(i + 5) < 0.5 ? -1 : 1;
    for (let k = 0; k < th; k++) ctx.fillRect(x + Math.round(lean * (k / th) * (k / th) * 4), farY - k, 1, 1);
    const cx = x + lean * 4;
    const cy = farY - th;
    // Fronds drooping both ways
    for (const d of [-1, 1]) {
      for (let k = 0; k < 6; k++) ctx.fillRect(cx + d * k, cy - 1 + Math.floor((k * k) / 8), 1, 1);
      for (let k = 0; k < 4; k++) ctx.fillRect(cx + d * k, cy - 2 + Math.floor((k * k) / 4), 1, 1);
    }
    ctx.fillRect(cx - 1, cy - 2, 3, 2);
  }

  // Far river: reflects the sky, ruffled by shimmer, a sampan drifting across
  const riverTop = farY + 2;
  const riverCol = mix(mix(hex('#3a6a78'), bot, 0.5), hex('#3a4650'), storm * 0.5);
  ctx.fillStyle = css(riverCol);
  ctx.fillRect(0, riverTop, viewW, hy - riverTop);
  ctx.fillStyle = css(mix(riverCol, bot, 0.6));
  for (let i = 0; i < 18; i++) {
    const y = riverTop + 1 + Math.floor(h1(i * 1.7) * Math.max(1, hy - riverTop - 2));
    const x = Math.floor(wrap(h1(i * 8.3) * 900 + time * 5 - camX * scale * 0.25, viewW + 20)) - 10;
    ctx.fillRect(x, y, 4 + (i % 3) * 2, 1);
  }
  // Vet sang mat troi/mat trang tren song xa: cot lap lanh dung duoi vi tri
  // mat troi/mat trang, vang ban ngay, bac ban dem, do khi trang mau.
  {
    const col = bloodMoon ? '#ff8090' : isDay ? '#ffe8a0' : '#dfe8ff';
    const cx = Math.max(8, Math.min(viewW - 8, bx));
    for (let y = riverTop + 1; y < hy - 1; y += 2) {
      const k = (y - riverTop) / Math.max(1, hy - riverTop);
      const half = Math.round(4 + k * 14);
      const tw = 0.5 + 0.5 * Math.sin(time * 3 + y * 1.3);
      ctx.globalAlpha = (0.25 + 0.45 * tw) * (1 - k * 0.6) * (1 - storm * 0.7);
      ctx.fillStyle = col;
      const off = Math.round(Math.sin(time * 1.7 + y * 0.9) * 3);
      ctx.fillRect(cx - half + off, y, half * 2, 1);
    }
    ctx.globalAlpha = 1;
  }
  const boatX = Math.floor(wrap(time * 7 - camX * scale * 0.25 + 300, viewW + 120)) - 60;
  const boatY = riverTop + 4;
  ctx.fillStyle = css(mix(hex('#2a2018'), bot, 0.3));
  ctx.fillRect(boatX, boatY, 16, 2);
  ctx.fillRect(boatX + 2, boatY + 2, 12, 1);
  ctx.fillRect(boatX + 9, boatY - 4, 2, 4);
  ctx.fillRect(boatX + 7, boatY - 5, 6, 1);

  // Near bank: darker bushes, banana leaves and the odd stilt house just above the map's edge
  // Rang duoc bo xa: tung khom duoc voi re chong cam xuong nuoc, troi nhanh hon lop xa (parallax 0.22)
  const mangX = camX * scale * 0.22;
  const mangCol = mix(hex('#1e3a26'), bot, 0.38);
  const mangTop = mix(hex('#2e5238'), bot, 0.38);
  for (let i = Math.floor(mangX / 34) - 1; i < Math.floor((mangX + viewW) / 34) + 2; i++) {
    if (h1(i * 3.7) < 0.35) continue;
    const x = Math.round(i * 34 - mangX + h1(i) * 16);
    const base = riverTop + 7;
    const hgt = 6 + Math.round(h1(i + 2) * 6);
    ctx.fillStyle = css(mangCol);
    for (const rx of [-4, 0, 4]) ctx.fillRect(x + rx, base - 4, 1, 4); // re chong
    ctx.fillRect(x - 1, base - hgt, 2, hgt);
    ctx.fillStyle = css(mangTop);
    ctx.fillRect(x - 6, base - hgt - 2, 13, 3);
    ctx.fillRect(x - 4, base - hgt - 4, 9, 2);
  }

  const nearX = camX * scale * 0.4;
  const nearCol = mix(hex('#1e3a26'), bot, 0.2);
  ctx.fillStyle = css(nearCol);
  for (let x = 0; x < viewW; x += 2) {
    const wx = x + nearX;
    const hgt = Math.round(5 + 3 * Math.sin(wx * 0.09) + 2 * Math.sin(wx * 0.031 + 2) + (h1(Math.floor(wx / 2)) > 0.8 ? 2 : 0));
    ctx.fillRect(x, hy - hgt, 2, hgt);
  }
  for (let i = Math.floor(nearX / 90) - 1; i < Math.floor((nearX + viewW) / 90) + 2; i++) {
    if (h1(i * 2.3) < 0.45) continue;
    const x = Math.round(i * 90 - nearX + h1(i) * 40);
    const base = hy - 4;
    ctx.fillStyle = css(nearCol);
    for (const sx of [2, 9, 16]) ctx.fillRect(x + sx, base - 6, 1, 6); // stilts
    ctx.fillRect(x, base - 12, 20, 6);
    ctx.fillStyle = css(mix(hex('#4a3a24'), bot, 0.25));
    for (let r = 0; r < 6; r++) ctx.fillRect(x - 2 + r, base - 13 - r, 24 - r * 2, 1); // thatch
    if (night > 0.2) {
      ctx.fillStyle = '#ffc870';
      ctx.fillRect(x + 6, base - 10, 2, 2);
      ctx.fillRect(x + 13, base - 10, 2, 2);
    }
  }
  ctx.restore();
}
