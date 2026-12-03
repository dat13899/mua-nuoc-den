// Water plants and wet-ground growth as baked pixel sprites (sprite_kit): lotus patches, rau muống,
// điên điển shrubs, water hyacinth rafts and the turtle nest. Each patch is baked once per seed and
// state; a gentle bob or sway picks one of a few cached frames.

import { bake, blit, footShadow, shade, type Pix } from './sprite_kit';
import { windSwayQ, WIND_FREQ_FAST } from './wind'; // P8: 1 nguon gio chung

type Ctx = CanvasRenderingContext2D;

const rnd = (n: number) => {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};

/** A round lily-pad leaf with a notch and a vein, lit on top.
 *  G2 S1: dung shade() theo SHADE_TABLE (la sen trong bang) thay sh()
 *  nhan mau tu do — pad() la 5 diem goi sh() cuoi cung cua plant_sprites. */
function pad(p: Pix, cx: number, cy: number, r: number, c: string) {
  p.ellipse(cx, cy, r, r * 0.55, shade(c, 0.7));
  p.ellipse(cx - 0.4, cy - 0.4, r - 0.6, r * 0.5 - 0.3, c);
  p.ellipse(cx - r * 0.35, cy - r * 0.2, r * 0.35, r * 0.18, shade(c, 1.25));
  p.clear(cx + r - 1, cy);
  p.line(cx, cy, cx + r - 1, cy, shade(c, 0.8));
  p.line(cx, cy, cx - r * 0.6, cy - r * 0.3, shade(c, 0.9)); // gan la cheo
  p.px(cx - r * 0.6, cy - 0.5, shade(c, 1.3)); // dom sang mep la
}

/** G2 S6: u dat gieo hat doc duoc — mound nau + vet dat + que cam.
 *  Thay dither 8x2 tang hinh (cu chi 18x6px, 4 mau). (cx, cy) = tam u. */
function bareMound(p: Pix, cx: number, cy: number) {
  p.ellipse(cx, cy, 7, 3, '#6a4a2a');
  p.ellipse(cx, cy - 1, 5, 2, '#8a6a3a');
  p.px(cx - 4, cy - 1, '#5a3a1e');
  p.px(cx + 2, cy, '#5a3a1e');
  p.px(cx + 5, cy - 1, '#3a2410');
  p.line(cx + 5, cy - 5, cx + 5, cy - 1, '#c8b890', 1); // que cam
  p.px(cx + 5, cy - 6, '#e8d8a0');
}

/** G2 S3: dom la thua co seed — thay dither() day dac doc thanh tam caro. */
function leafDots(p: Pix, x: number, y: number, w: number, h: number, seed: number, c1: string, c2: string, n: number) {
  for (let k = 0; k < n; k++) {
    const dx = x + Math.floor(rnd(seed + k * 3) * w);
    const dy = y + Math.floor(rnd(seed + k * 7 + 50) * h);
    p.px(dx, dy, k % 2 ? c1 : c2);
    if (k % 3 === 0) p.px(dx + 1, dy, c1);
  }
}

// ------------------------------------------------------------------ Pha 2a: chi tiet 1 don vi cho cay an trai
/** Pha 2a (mapredraw15, README 15.1): chi tiet 1 don vi cho cay an trai.
 *  Code ve cu giu nguyen he logic (zoom tang theo khung moi) nen co the
 *  gioi khong doi; chi tiet moi ve bang zoom(1) theo px buffer (1 px ≈ 1
 *  don vi the gioi). u = so px buffer moi don vi logic cu (= zoom moi).
 *  Moi toa do duoi day la logic cu; helper tu doi sang buffer. Chi dung
 *  mau da co trong ham ve cua cay (khong them mau moi). */
function treeCrown(p: Pix, u: number, cx: number, cy: number, rx: number, ry: number, dark: string, light: string, hi: string, seed = 0) {
  p.zoom(1);
  const B = (v: number) => Math.round(v * u);
  // Tan = nhieu dom la NHO (1-3 don vi) thay cho 2 ellipse lon phang:
  // moi dom la 1 ellipse nho o 1 trong 3 tong; tong theo vi tri (tren-trai
  // sang, duoi-phai toi) de tan co khoi sang/toi that, khong con luoi o.
  // Ellipse cu ben duoi chi con la nen tong giua.
  const n = Math.max(14, Math.min(40, Math.round(rx * ry * 0.55)));
  for (let k = 0; k < n; k++) {
    const a = rnd(seed * 31 + k * 7 + 3) * Math.PI * 2;
    const rr = Math.sqrt(rnd(seed * 17 + k * 13 + 5));
    const lx = cx + Math.cos(a) * rx * rr * 0.92;
    const ly = cy + Math.sin(a) * ry * rr * 0.92;
    const t = ((lx - cx) / rx + (ly - cy) / ry) / 2;
    const c = t < -0.2 ? hi : t > 0.2 ? dark : light;
    const br = B(1.2 + rnd(seed * 7 + k * 3 + 11) * 1.8);
    p.ellipse(B(lx), B(ly), br, Math.max(2, Math.round(br * 0.7)), c);
  }
  // diem sang tren cum sang
  p.rect(B(cx - rx * 0.3), B(cy - ry * 0.35), 2, 2, hi);
  p.rect(B(cx - rx * 0.1), B(cy - ry * 0.5), 1, 1, hi);
  // 7 la roi quanh mep tan
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + seed * 0.7;
    const lx = B(cx + Math.cos(a) * rx * (0.94 + 0.05 * ((k * 37 + seed) % 3)));
    const ly = B(cy + Math.sin(a) * ry * (0.94 + 0.05 * ((k * 53 + seed) % 3)));
    p.rect(lx, ly, 2, 1, k % 2 ? light : hi);
  }
}

export function treeTrunk(p: Pix, u: number, x: number, y0: number, y1: number, dark: string, light: string, rootC?: string, bw = 1.2) {
  p.zoom(1);
  const B = (v: number) => Math.round(v * u);
  const bx = B(x);
  const top = B(y0), bot = B(y1);
  // van vo: 1 px toi + 1 px sang doc than (nam trong than)
  p.rect(bx - B(bw), top, 1, Math.max(1, bot - top), dark);
  p.rect(bx + B(bw), top, 1, Math.max(1, bot - top), light);
  // 2 vet nut ngang
  p.rect(bx - 2, top + Math.floor((bot - top) * 0.4), 4, 1, dark);
  p.rect(bx - 1, top + Math.floor((bot - top) * 0.7), 3, 1, dark);
  if (rootC) {
    // banh re o chan: rong hon than ~1.4 don vi, cao 6 px, reu 2 ben
    const fy = B(y1 + 1);
    const fw = B(2.6);
    p.rect(bx - fw, fy - 6, fw * 2, 6, rootC);
    p.rect(bx - fw, fy - 1, fw * 2, 1, dark);
    p.rect(bx - B(1.2), fy - 6, 1, 3, dark);
    p.rect(bx + B(1.2), fy - 6, 1, 3, dark);
    p.rect(bx - B(2.6), fy - 1, 1, 1, '#4a6a2a');
    p.rect(bx + B(2.6), fy - 1, 1, 1, '#4a6a2a');
  }
}

/** Diem sang + cuong 1 px + luoi trang mo duoi-phai cho tung qua. r = ban kinh logic cua qua; luoi trang dung shade(hi) nen khong them mau moi. */
function treeFruits(p: Pix, u: number, fruits: { x: number; y: number; r: number; hi: string; stem?: string; base?: string; ry?: number }[]) {
  p.zoom(1);
  const B = (v: number) => Math.round(v * u);
  for (const f of fruits) {
    const bx = B(f.x), by = B(f.y);
    if (f.base) {
      // phu oval min len qua ball() tho: che shading khoi lon, giu rim toi lam vien;
      // chop sang min o tren-trai thay cho ball sang trong cung tho
      const ryy = f.ry ?? f.r;
      p.ellipse(bx, by, Math.max(1, Math.round(B(f.r) * 0.92)), Math.max(1, Math.round(B(ryy) * 0.92)), f.base);
      p.ellipse(bx - Math.round(B(f.r) * 0.3), by - Math.round(B(ryy) * 0.35), Math.max(1, Math.round(B(f.r) * 0.45)), Math.max(1, Math.round(B(ryy) * 0.45)), f.hi);
    }
    p.rect(bx - B(f.r * 0.4), by - B(f.r * 0.4), 2, 2, f.hi);
    if (f.stem) p.rect(bx, by - B(f.r + 2), 1, B(2), f.stem);
    // luoi trang mo duoi-phai: 3 cham 1 px (pha vo khoi shading tho cua ball())
    const sh = shade(f.hi, 0.55);
    p.rect(bx + B(f.r * 0.45), by + B(f.r * 0.55), 1, 1, sh);
    p.rect(bx + B(f.r * 0.65), by + B(f.r * 0.25), 1, 1, sh);
    p.rect(bx + B(f.r * 0.2), by + B(f.r * 0.75), 1, 1, sh);
  }
}

/** La/qua roi tren dat quanh goc cay (toa do logic cu). */
export function treeFallen(p: Pix, u: number, items: { x: number; y: number; c: string }[]) {
  p.zoom(1);
  const B = (v: number) => Math.round(v * u);
  for (const it of items) p.rect(B(it.x), B(it.y), 2, 1, it.c);
}

// ------------------------------------------------------------------ lotus

export function drawLotus(ctx: Ctx, x: number, y: number, seed: number, ripe: boolean, time: number) {
  const bob = Math.floor(time * 0.8 + seed) % 2;
  const b = bake(`lotus|${seed % 4}|${ripe ? 1 : 0}|${bob}`, 96, 64, 48, 44, (p) => {
    p.zoom(2);
    for (let k = 0; k < 9; k++) {
      const a = k * 2.4 + seed;
      const lx = 24 + Math.cos(a) * (4 + k * 2.2);
      const ly = 20 + Math.sin(a) * (2 + k * 1.1);
      pad(p, lx, ly, 3.5 + rnd(seed + k) * 2, k % 2 ? '#3e7a32' : '#548a34');
    }
    // tall stalks: a pink bloom, a half-open bud and a seed pod (fresh green or picked brown)
    const stalks: [number, number, number][] = [[18, 4, 0], [27, 2, 1], [33, 7, 2]];
    for (const [sx, top, kind] of stalks) {
      const tx = sx + (bob ? 1 : 0) * (kind === 1 ? 1 : 0);
      p.line(sx, 20, tx, top + 3, '#3a6628');
      if (kind === 0) {
        p.ball(tx, top + 1, 3, 2.4, '#e88aa8');
        p.ball(tx, top, 1.6, 1.4, '#f8c8d8');
        p.px(tx - 2, top - 1, '#f0a0c0');
        p.px(tx + 2, top - 1, '#f0a0c0');
        p.fx(tx, top + 1, 1, 1, '#f0d040');
      } else if (kind === 1) {
        p.ellipse(tx, top + 1, 1.4, 2.4, '#d87098');
        p.px(tx, top - 1, '#f8c0d0');
      } else {
        p.ball(tx, top + 1, 2.4, 1.4, ripe ? '#7a9a4a' : '#8a6a3a');
        for (let k = 0; k < 3; k++) p.px(tx - 1 + k, top, ripe ? '#3a5a2a' : '#4a3a1a');
      }
    }
    p.px(18, 4.5, '#ffd040'); p.px(17.5, 5, '#ffd040'); // nhuy vang hoa sen
    p.px(32.5, 7, '#3a5a2a'); p.px(33.5, 7, '#3a5a2a'); // hat guong sen
    p.rect(24, 20.5, 4, 0.5, '#5a9a4a'); // gan la sen noi
    // Pha 2b: gan la sen 1 don vi, canh hoa no, hat guong sen, gon
    // nuoc quanh la, canh sen roi tren nuoc.
    p.zoom(1);
    const B = (v: number) => Math.round(v * 2);
    for (let k = 0; k < 5; k++) p.rect(B(14 + k * 5), B(20), 2, 1, '#5a9a4a'); // gan la sen them
    p.rect(B(18), B(3), 1, 2, '#f0a0c0'); // canh hoa no them
    p.rect(B(18), B(6), 1, 1, '#f8c8d8');
    p.rect(B(32), B(6), 2, 1, '#3a5a2a'); // hat guong sen them
    p.rect(B(10), B(22), 2, 1, '#5a9a4a'); // gon nuoc quanh la
    p.rect(B(38), B(22), 2, 1, '#5a9a4a');
    p.rect(B(26), B(23), 1, 1, '#e88aa8'); // canh sen roi tren nuoc
  }, true);
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ rau muống

export function drawRauMuong(ctx: Ctx, x: number, y: number, seed: number, fresh: boolean) {
  const Z = 12 / 5;
  const b = bake(`raumuong|${seed % 4}|${fresh ? 1 : 0}`, 96, 64, 48, 34, (p) => {
    p.zoom(Z);
    // runners trailing over the water, arrow-shaped leaves up on hollow stems, a few pale trumpets
    for (let k = 0; k < 5; k++) p.line(4 + k * 7, 14, 10 + k * 6, 12 + (k % 2), '#5a8a3e');
    for (let k = 0; k < 14; k++) {
      const lx = 3 + Math.round(rnd(seed + k) * 33);
      const ly = 6 + Math.round(rnd(seed * 3 + k) * 7);
      const tall = fresh ? 2 : 0;
      p.rect(lx, ly - tall, 1, 3 + tall, '#4a7a2e');
      p.rect(lx - 1, ly - 2 - tall, 3, 2, k % 3 ? '#5aa83e' : '#6ab84a');
      p.px(lx, ly - 3 - tall, '#6ab84a');
      p.px(lx - 1, ly - 2 - tall, '#7ac85a');
      if (fresh && k % 5 === 0) {
        p.px(lx + 1, ly - 4 - tall, '#f0e8f0');
        p.px(lx + 2, ly - 4 - tall, '#d8b8e0');
      }
    }
    p.rect(4, 14.5, 32, 0.5, '#3e6a32'); // gan than bo rau muong
    p.px(12.5, 7.5, '#c8f0d8'); p.px(25.5, 9.5, '#c8f0d8'); // giot suong tren la
    // Pha 2b: gan than bo, giot suong tren la, hoa rau muong,
    // la non moc, dot than bo.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (let k = 0; k < 6; k++) p.rect(B(6 + k * 5), B(14), 2, 1, '#3e6a32'); // gan than bo them
    p.rect(B(12), B(6), 1, 1, '#c8f0d8'); // giot suong them
    p.rect(B(26), B(8), 1, 1, '#c8f0d8');
    p.rect(B(18), B(5), 1, 1, '#f0e8f0'); // hoa rau muong them
    p.rect(B(30), B(6), 1, 1, '#f0e8f0');
    p.rect(B(8), B(4), 1, 1, '#7ac85a'); // la non moc
    p.rect(B(34), B(5), 1, 1, '#7ac85a');
    p.rect(B(20), B(15), 2, 1, '#5a8a3e'); // dot than bo noi tren nuoc
  });
  blit(ctx, b, x, y, false, 0.8333);
}

// ------------------------------------------------------------------ bè rau muống

/** A bamboo raft floating on the river with rau muống runners on top */
export function drawRaftRau(ctx: Ctx, x: number, y: number, fresh: boolean) {
  const b = bake(`raftrau|${fresh ? 1 : 0}`, 128, 64, 64, 40, (p) => {
    p.zoom(2);
    // six bamboo poles lashed together, a cross pole at each end
    for (let k = 0; k < 6; k++) {
      const y0 = 12 + k * 2;
      p.line(2, y0, 62, y0, k % 2 ? '#a8884a' : '#b89a58', 1);
      p.px(4 + k * 9, y0, '#8a6a34');
    }
    p.line(6, 11, 6, 23, '#7a5c2e', 2);
    p.line(58, 11, 58, 23, '#7a5c2e', 2);
    p.px(6, 12, '#d8b878');
    p.px(58, 12, '#d8b878');
    // rau muống runners and arrow leaves on top, taller when fresh
    for (let k = 0; k < 16; k++) {
      const lx = 8 + Math.round(rnd(k * 7 + 3) * 48);
      const ly = 6 + Math.round(rnd(k * 3 + 1) * 6);
      const tall = fresh ? 2 : 0;
      p.rect(lx, ly - tall, 1, 3 + tall, '#4a7a2e');
      p.rect(lx - 1, ly - 2 - tall, 3, 2, k % 3 ? '#5aa83e' : '#6ab84a');
      p.px(lx, ly - 3 - tall, '#7ac85a');
      if (fresh && k % 5 === 0) {
        p.px(lx + 1, ly - 4 - tall, '#f0e8f0');
        p.px(lx + 2, ly - 4 - tall, '#d8b8e0');
      }
    }
    p.rect(6, 17.5, 52, 0.5, '#8a6a34'); // van tre be rau
    p.px(20.5, 8.5, '#b8e8a0'); p.px(40.5, 10.5, '#b8e8a0'); // gan la non
    p.px(6.5, 11.5, '#d8b878'); p.px(58.5, 11.5, '#d8b878'); // nut lat buoc
    // Pha 2b: mat tre 1 don vi tren tung cay, day lat buoc cheo, gan la,
    // bong nuoc duoi be, hoa rau muong roi tren be.
    p.zoom(1);
    const B = (v: number) => Math.round(v * 2);
    for (let k = 0; k < 6; k++) {
      const y0 = 12 + k * 2;
      for (const nx of [14, 30, 46]) p.rect(B(nx + k * 3), B(y0), 1, 1, '#8a6a34'); // mat tre
      p.rect(B(6), B(y0), 1, 1, '#d8b878'); // nut lat buoc dau cay
      p.rect(B(58), B(y0), 1, 1, '#d8b878');
    }
    for (let k = 0; k < 5; k++) p.rect(B(10 + k * 10), B(11 + (k % 2)), 1, 2, '#7a5c2e'); // day lat buoc cheo
    for (let k = 0; k < 10; k++) p.rect(B(4 + k * 6), B(24), 2, 1, '#a8884a'); // bong nuoc duoi be
    p.rect(B(20), B(7), 1, 1, '#f0e8f0'); // hoa rau muong roi
    p.rect(B(21), B(7), 1, 1, '#d8b8e0');
    p.rect(B(44), B(9), 1, 1, '#f0e8f0');
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ điên điển

export function drawDienDien(ctx: Ctx, x: number, y: number, seed: number, bloom: boolean, wind: number, time: number) {
  footShadow(ctx, x, y, 80, 0.28); // mapscale step 2: theo dien dien x2
  const sw = windSwayQ(time, x, wind * 1.5, WIND_FREQ_FAST); // P8: cu sin(time*1.3+x)*wind*1.5
  const b = bake(`diendien|${seed % 3}|${bloom ? 1 : 0}|${sw}`, 128, 128, 64, 124, (p) => {
    p.zoom(4.2667);
    // a slender woody shrub with feathery pinnate leaves
    p.line(15, 29, 15 + sw, 8, '#5a4428', 2);
    p.line(15, 20, 8 + sw, 12, '#5a4428');
    p.line(15, 17, 23 + sw, 10, '#5a4428');
    for (let k = 0; k < 22; k++) {
      const lx = 4 + Math.round(rnd(seed + k) * 22) + sw;
      const ly = 4 + Math.round(rnd(seed * 5 + k) * 16);
      // a frond: a midrib with paired leaflets
      p.line(lx - 2, ly, lx + 2, ly - 1, '#3a6628');
      p.px(lx - 1, ly - 1, '#5a8a3e');
      p.px(lx + 1, ly + 1, '#4a7a32');
      p.px(lx, ly - 2, '#6a9a44');
    }
    if (bloom) {
      // drooping clusters of bright yellow pea flowers
      for (let k = 0; k < 9; k++) {
        const fx = 5 + Math.round(rnd(seed * 7 + k) * 20) + sw;
        const fy = 6 + Math.round(rnd(seed * 11 + k) * 12);
        p.ball(fx, fy, 1.4, 1.2, '#ffd020');
        p.px(fx, fy + 1, '#e8a010');
        p.px(fx + 1, fy + 2, '#ffd020');
      }
    }
    p.rect(15.5, 12.5, 0.5, 13, '#6a4a2a'); // van vo than dien dien
    if (bloom) { p.px(10.5, 9.5, '#fff080'); p.px(18.5, 12.5, '#fff080'); } // nhuy hoa vang
    // Pha 2c: chi tiet 1 don vi — la kep mo + hoa vang min (chi dung mau da co).
    // u = zoom moi; toa do logic cu doi sang px buffer qua B().
    {
      const u = 4.2667;
      const B = (v: number) => Math.round(v * u);
      p.zoom(1);
      // 2 canh ben cu ve bang line 1 don vi logic -> o zoom moi thanh
      // chuoi khoi roi rac: ve de len bang line 1 px lien tuc (rong 4 px
      // buffer ~ co cu) de canh lien lai.
      p.line(B(15), B(20), B(8 + sw), B(12), '#5a4428', 4);
      p.line(B(15), B(17), B(23 + sw), B(10), '#5a4428', 4);
      // 2 canh phu 2 px xoe tu ngon than, co la kep nho doc canh
      p.line(B(15 + sw), B(20), B(7 + sw), B(8), '#5a4428', 2);
      p.line(B(15 + sw), B(18), B(24 + sw), B(8), '#5a4428', 2);
      for (let k = 0; k < 8; k++) {
        const t = k / 7;
        const lx = Math.round(B(15 + sw) + (B(7 + sw) - B(15 + sw)) * t);
        const ly = Math.round(B(20) + (B(8) - B(20)) * t);
        const rx = Math.round(B(15 + sw) + (B(24 + sw) - B(15 + sw)) * t);
        const ry = Math.round(B(18) + (B(8) - B(18)) * t);
        p.rect(lx, ly, 2, 1, k % 2 ? '#5a8a3e' : '#3a6628');
        p.rect(rx, ry, 2, 1, k % 2 ? '#6a9a44' : '#4a7a32');
      }
      // la kep mo them quanh cac canh la cu
      for (let k = 0; k < 16; k++) {
        const lx = 5 + Math.round(rnd(seed + 40 + k) * 20) + sw;
        const ly = 4 + Math.round(rnd(seed * 3 + 40 + k) * 15);
        const c = k % 3 === 0 ? '#6a9a44' : k % 3 === 1 ? '#5a8a3e' : '#4a7a32';
        p.rect(B(lx), B(ly), 3, 1, c);
        p.rect(B(lx) + 1, B(ly) + 1, 2, 1, '#3a6628');
      }
      // ganh sang 1 px doc than
      p.rect(B(15) + 3, B(12), 1, B(17), '#8a6a3a');
      if (bloom) {
        // hoa vang min them: 2x2 vang tuoi + 1 px nhuy sang tren moi chum
        for (let k = 0; k < 8; k++) {
          const fx = 6 + Math.round(rnd(seed * 13 + k) * 18) + sw;
          const fy = 6 + Math.round(rnd(seed * 17 + k) * 11);
          p.rect(B(fx), B(fy), 2, 2, '#ffd020');
          p.rect(B(fx), B(fy), 1, 1, '#fff080');
          p.rect(B(fx) + 1, B(fy) + 2, 1, 1, '#e8a010');
        }
      }
    }
  });
  blit(ctx, b, x, y, false, 0.9375);
}

// ------------------------------------------------------------------ water hyacinth raft

export function drawHyacinth(ctx: Ctx, x: number, y: number, seed: number, size: number, stranded: boolean, bob: number) {
  const s = Math.round(seed);
  const Z = 12 / 5;
  const b = bake(`hyacinth|${s % 6}|${size}|${stranded ? 1 : 0}`, 96, 64, 48, 43, (p) => {
    p.zoom(Z);
    for (let i = 0; i < size * 4; i++) {
      const a = s * 7 + i * 2.4;
      const lx = 20 + Math.cos(a) * (2 + i * 1.3);
      const ly = 16 + Math.sin(a) * (1 + i * 0.6);
      // glossy kidney leaves on swollen floating stalks
      p.ball(lx, ly + 1, 1.4, 1.2, stranded ? '#6a5a2e' : '#4a7a2a');
      p.ball(lx, ly - 1, 2.6, 2, stranded ? '#8a7438' : i % 3 ? '#3e7a2e' : '#5a9a3a');
      if (!stranded) p.px(lx - 1, ly - 2, '#9ad06a');
    }
    if (!stranded) {
      // a spike of lilac flowers with a yellow eye on the top petal
      p.line(20, 14, 20, 4, '#2e5228');
      for (let k = 0; k < 4; k++) {
        p.ball(19 + (k % 2) * 2, 3 + k * 2, 1.6, 1.2, k % 2 ? '#b89ad8' : '#c8aae4');
      }
      p.fx(20, 3, 1, 1, '#f0d040');
    }
    p.rect(18, 18.5, 0.5, 3, '#34281a'); p.rect(22, 18.5, 0.5, 3, '#34281a'); // re chim luc binh
    if (!stranded) { p.px(20.5, 6.5, '#8a6ab8'); p.px(19.5, 5.5, '#e8c8f0'); } // gan canh hoa tim
    // Pha 2b: gan la bong, re chim, canh hoa tim, gon nuoc, oc sen tren la.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    const leafHi = stranded ? '#8a7438' : '#9ad06a';
    for (let k = 0; k < 4; k++) p.rect(B(14 + k * 4), B(14), 1, 1, leafHi); // gan la bong them
    p.rect(B(19), B(18), 1, 2, '#34281a'); // re chim them
    p.rect(B(22), B(18), 1, 2, '#34281a');
    if (!stranded) {
      p.rect(B(20), B(5), 1, 1, '#e8c8f0'); // gan canh hoa tim them
      p.rect(B(19), B(7), 1, 1, '#b89ad8');
      p.rect(B(21), B(7), 1, 1, '#c8aae4');
    }
    p.rect(B(12), B(18), 2, 1, '#4a7a2a'); // gon nuoc quanh be
    p.rect(B(28), B(18), 2, 1, '#4a7a2a');
    p.rect(B(16), B(12), 1, 1, stranded ? '#8a7438' : '#5a9a3a'); // oc sen tren la
  });
  blit(ctx, b, x, y + bob, false, 0.8333);
}

// ------------------------------------------------------------------ turtle nest

export function drawMushroom(ctx: Ctx, x: number, y: number, seed: number) {
  const b = bake(`shroom|${seed % 3}`, 24, 24, 12, 22, (p) => {
    p.zoom(2);
    // a cluster of pale termite mushrooms: thin stems, wide flat caps
    p.line(3, 11, 3, 5, '#e8dcc0', 1);
    p.line(8, 11, 8, 4, '#e8dcc0', 1);
    p.ellipse(3, 4, 3, 2, '#ece4d2');
    p.ellipse(8, 3, 4, 2, '#e8dcc0');
    p.dither(1, 2, 10, 2, '#c8b890', 2);
    p.px(2.5, 3.5, '#b8a878'); p.px(8.5, 2.5, '#b8a878'); // dom mu tren mu nam
    p.rect(3, 6.5, 0.5, 4, '#d8d0b0'); p.rect(8, 5.5, 0.5, 5, '#d8d0b0'); // mang nam
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawMango(ctx: Ctx, x: number, y: number, ready: boolean, growing: boolean) {
  const b = bake(`mango|${ready ? 1 : 0}|${growing ? 1 : 0}`, 160, 192, 77, 186, (p) => {
    p.zoom(6.4);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 12, 26);
      return;
    }
    const h = ready ? 16 : 8;
    p.line(12, 28, 12, 28 - h, '#6a4a2a', 2);
    p.ellipse(12, 28 - h, ready ? 13 : 8, ready ? 5 : 3, '#3a7a2a'); // G2 S4: tan xoe ngang thap
    p.ellipse(12, 28 - h - 1, ready ? 9 : 5, 3, '#4a9a3a');
    if (ready) {
      p.fx(6, 28 - h + 2, 2, 2, '#ffd23a');
      p.fx(16, 28 - h + 4, 2, 2, '#ffd23a');
      p.fx(11, 28 - h + 6, 2, 2, '#ffb03a');
    }
    p.rect(11.5, 20.5, 0.5, 7, '#4a3218'); // van vo than xoai
    p.rect(6, 10.5, 12, 0.5, '#2a5a1e'); // gan tan la
    if (ready) { p.px(6.5, 20.5, '#e8a83a'); p.px(17.5, 22.5, '#e8a83a'); } // dom vo xoai chin
    // Pha 2a: tan 3 cum + van than + re noi + qua xoai doc duoc (oval thay cho o vuong fx)
    treeCrown(p, 6.4, 12, 28 - h, ready ? 13 : 8, ready ? 5 : 3, '#2a5a1e', '#4a9a3a', '#6ab84a');
    treeTrunk(p, 6.4, 12, 28 - h, 28, '#3a2410', '#8a6a3a', '#4a3218');
    treeFallen(p, 6.4, [{ x: 6, y: 29, c: '#2a5a1e' }, { x: 18, y: 29, c: '#4a9a3a' }]);
    if (ready) {
      const B = (v: number) => Math.round(v * 6.4);
      p.zoom(1);
      for (const [mx, my] of [[7, 28 - h + 3], [17, 28 - h + 5], [12, 28 - h + 7]] as const) {
        // oval to hon o glow fx (12.8 px) de che het o vuong, doc ra qua xoai
        p.ellipse(B(mx), B(my), 8, 7, '#e8a83a');
        p.rect(B(mx) - 3, B(my) - 3, 2, 2, '#ffd23a');
      }
      p.rect(B(9), B(29) - 1, 3, 2, '#e8a83a'); // xoai rung duoi goc
    }
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawPapaya(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`papaya|${growing ? 1 : 0}|${fruits}`, 96, 128, 42, 112, (p) => {
    p.zoom(3.2);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 12, 32);
      return;
    }
    // tall straight trunk, palmate leaves on top, yellow fruits under the crown
    p.line(13, 34, 13, 12, '#7a6a4a', 3);
    p.ellipse(13, 10, 11, 5, '#3a8a2a');
    p.ellipse(13, 7, 8, 4, '#4aa83a');
    for (let i = 0; i < fruits; i++) {
      const fx = 9 + i * 4;
      p.ball(fx, 15 + (i % 2) * 2, 2, 3, '#ffb03a');
      p.fx(fx, 14, 1, 1, '#ffd23a');
    }
    p.rect(12.5, 18.5, 0.5, 15, '#5a4a30'); // seo la tren than du du
    p.px(9.5, 15.5, '#d89020'); p.px(13.5, 17.5, '#d89020'); // dom vo du du
    p.px(13, 7.5, '#6ab84a'); // la non ngon
    // Pha 2a: tan 3 cum + van than + re noi + qua du du rieng co diem sang + ngon la chan vit
    treeCrown(p, 3.2, 13, 9, 11, 6, '#2a6a1e', '#4aa83a', '#6ab84a');
    treeTrunk(p, 3.2, 13, 12, 34, '#5a4a30', '#c8b890', '#5a4a30');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 9 + i * 4, y: 15 + (i % 2) * 2, r: 2, ry: 3, base: '#ffb03a', hi: '#ffd23a' })));
    treeFallen(p, 3.2, [{ x: 7, y: 35, c: '#3a8a2a' }, { x: 19, y: 35, c: '#ffb03a' }]);
    {
      const B = (v: number) => Math.round(v * 3.2);
      p.zoom(1);
      for (let k = 0; k < 5; k++) p.line(B(13 + (k - 2) * 2), B(5), B(13 + (k - 2) * 3), B(2), '#3a8a2a', 1); // ngon la chan vit
    }
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawDurian(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`durian|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 15, 36);
      return;
    }
    // short thick trunk, wide dark crown, big spiky yellow-green fruits hanging under it
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(12, 15, 10, 6, '#2a5a1e'); // G2 S4: tang 2 tang la (lech trai/phai)
    p.ellipse(18, 10, 10, 5, '#3a7a2a');
    p.ellipse(15, 20, 8, 4, '#2a5a1e'); // tang duoi
    for (let i = 0; i < fruits; i++) {
      const fx = 10 + i * 10;
      const fy = 26 + (i % 2) * 3;
      p.ball(fx, fy, 4, 5, '#b8a03a');
      p.ball(fx, fy - 1, 3, 3, '#d8c25a');
      p.px(fx - 3, fy - 2, '#8a7a2a');
      p.px(fx + 3, fy - 2, '#8a7a2a');
      p.px(fx, fy - 4, '#8a7a2a');
      p.px(fx - 2, fy + 3, '#8a7a2a');
      p.px(fx + 2, fy + 3, '#8a7a2a');
    }
    p.rect(14.5, 24.5, 0.5, 13, '#3a2410'); // van vo than sau rieng
    if (fruits > 0) { p.px(10.5, 24.5, '#8a7a2a'); p.px(9.5, 28.5, '#8a7a2a'); p.px(20.5, 27.5, '#8a7a2a'); } // gai sau rieng
    // Pha 2a: tan 3 cum + van than + re noi + qua co diem sang + gai 1 px xoe ra khoi qua
    treeCrown(p, 6.4, 15, 14, 13, 8, '#1e4a16', '#3a7a2a', '#6ab84a');
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 10 + i * 10, y: 26 + (i % 2) * 3, r: 4, ry: 5, base: '#b8a03a', hi: '#d8c25a', stem: '#8a7a2a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#b8a03a' }, { x: 22, y: 39, c: '#2a5a1e' }]);
    if (fruits > 0) {
      const B = (v: number) => Math.round(v * 6.4);
      p.zoom(1);
      for (let i = 0; i < fruits; i++) {
        const fx = 10 + i * 10, fy = 26 + (i % 2) * 3;
        for (let k = 0; k < 16; k++) {
          const a = (k / 16) * Math.PI * 2;
          p.line(B(fx) + Math.round(Math.cos(a) * 22), B(fy) + Math.round(Math.sin(a) * 28), B(fx) + Math.round(Math.cos(a) * 30), B(fy) + Math.round(Math.sin(a) * 38), '#8a7a2a', 1);
        }
        // gai tren mat qua (pha vo mat oval min): 10 cham 1 px co dinh trong ellipse qua
        for (let k = 0; k < 10; k++) {
          const dx = ((i * 13 + k * 7) % 33) - 16;
          const dy = ((i * 29 + k * 11) % 41) - 20;
          if ((dx * dx) / (22 * 22) + (dy * dy) / (27 * 27) <= 0.8) p.rect(B(fx) + dx, B(fy) + dy, 1, 1, '#8a7a2a');
        }
      }
    }
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawPandan(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`pandan|${leaves}`, 60, 52, 30, 50, (p) => {
    p.zoom(2);
    // clump of long sword-shaped pandan leaves, pale tips when fresh leaves are out
    const dirs: [number, number, number][] = [[-11, -14, 1], [-6, -18, 0], [0, -20, 1], [6, -18, 0], [11, -14, 1], [-8, -8, 0], [8, -8, 0]];
    for (const [dx, dy, fresh] of dirs) {
      p.line(15, 24, 15 + dx, 24 + dy, fresh && leaves > 0 ? '#7ac85a' : '#3a7a2a', 2);
      p.px(15 + dx, 24 + dy, fresh && leaves > 0 ? '#a8e88a' : '#2a5a1e');
    }
    p.ball(15, 23, 3, 2, '#2a5a1e');
    p.dither(8, 22, 14, 2, '#4a8a3a', 2);
    p.rect(15, 6.5, 0.5, 17, '#2a5a1e'); // gan giua la dua
    p.px(9.5, 12.5, '#a8e88a'); p.px(20.5, 12.5, '#a8e88a'); // gai mep la
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawChili(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`chili|${growing ? 1 : 0}|${ready ? 1 : 0}`, 52, 56, 26, 54, (p) => {
    p.zoom(2);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 13, 24);
      return;
    }
    // low bushy plant; ripe red pods hang when ready, green buds while growing
    p.ellipse(13, 20, 10, 7, '#2a6a1e');
    p.ellipse(13, 16, 7, 5, '#3a8a2a');
    p.dither(5, 14, 16, 6, '#1e4a16', 2);
    if (ready) {
      const pods: [number, number][] = [[7, 22], [13, 24], [19, 22], [10, 18], [16, 18]];
      for (const [px, py] of pods) {
        p.ball(px, py, 2, 3, '#e83828');
        p.fx(px, py - 1, 1, 1, '#ff7060');
      }
    } else {
      p.px(9, 20, '#7ac85a');
      p.px(17, 20, '#7ac85a');
      p.px(13, 16, '#eef4e0');
    }
    p.rect(8, 18.5, 10, 0.5, '#1e4a16'); // gan la ot
    if (ready) { p.px(7.5, 21.5, '#ff8060'); p.px(13.5, 23.5, '#ff8060'); p.rect(13, 19.5, 0.5, 3, '#1e4a16'); } // bong ot + cuong
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawStarApple(ctx: Ctx, x: number, y: number, fruits: number) {
  const b = bake(`starapple|${fruits}`, 192, 256, 96, 237, (p) => {
    p.zoom(6.4);
    // round-crowned tree with glossy leaves; pale purple-green fruits hang under the crown
    p.line(15, 36, 15, 18, '#5a3a1e', 3);
    p.ellipse(15, 14, 13, 8, '#2a6a2a');
    p.ellipse(15, 10, 9, 6, '#3a8a3a');
    // G2 S4 (ru): la ru xuong duoi mep tan — soi la treo + dot la o dau soi
    p.line(7, 16, 7, 20, '#2a6a2a', 1);
    p.px(7, 20, '#3a8a3a');
    p.px(6, 18, '#2a6a2a');
    p.line(15, 18, 15, 22, '#2a6a2a', 1);
    p.px(15, 22, '#3a8a3a');
    p.px(14, 20, '#2a6a2a');
    p.line(23, 16, 23, 20, '#2a6a2a', 1);
    p.px(23, 20, '#3a8a3a');
    p.px(22, 18, '#2a6a2a');
    for (let i = 0; i < fruits; i++) {
      const fx = 10 + i * 10;
      const fy = 24 + (i % 2) * 3;
      p.ball(fx, fy, 3, 4, '#a88ac8');
      p.ball(fx, fy - 1, 2, 2, '#c8a8e8');
      p.px(fx, fy - 4, '#6a4a2a');
    }
    p.rect(14.5, 22.5, 0.5, 13, '#3a2410'); // van vo vu sua
    if (fruits > 0) { p.px(10.5, 23.5, '#d8b8f0'); p.px(20.5, 26.5, '#d8b8f0'); } // dom vo vu sua
    // Pha 2a: tan 3 cum + van than + re noi + qua vu sua co diem sang + la roi duoi goc
    treeCrown(p, 6.4, 15, 12, 13, 8, '#1e4a1e', '#3a8a3a', '#6ab84a', 1);
    treeTrunk(p, 6.4, 15, 18, 36, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 10 + i * 10, y: 24 + (i % 2) * 3, r: 3, ry: 4, base: '#a88ac8', hi: '#c8a8e8', stem: '#6a4a2a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 37, c: '#2a6a2a' }, { x: 22, y: 37, c: '#a88ac8' }]);
  });
  blit(ctx, b, x, y, false, 1.09375);
}

export function drawStarfruit(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`starfruit|${growing ? 1 : 0}|${ready ? 1 : 0}`, 128, 160, 64, 151, (p) => {
    p.zoom(4.5714);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 14, 30);
      return;
    }
    // small starfruit tree: short trunk, round canopy, star-shaped pale green fruit
    p.rect(12, 22, 4, 11, '#6a4a2a');
    p.rect(12, 22, 1, 11, '#8a6a3a');
    p.ellipse(14, 14, 12, 9, '#2a6a1e');
    p.ellipse(14, 10, 8, 6, '#3a8a2a');
    // G2 S4 (ru): la ru xuong duoi mep tan — soi la treo + dot la o dau soi
    p.line(8, 16, 8, 20, '#2a6a2a', 1);
    p.px(8, 20, '#3a8a3a');
    p.px(7, 18, '#2a6a2a');
    p.line(20, 16, 20, 20, '#2a6a2a', 1);
    p.px(20, 20, '#3a8a3a');
    p.px(19, 18, '#2a6a2a');
    if (ready) {
      const pods: [number, number][] = [[6, 18], [14, 20], [22, 18], [10, 14], [18, 14]];
      for (const [px, py] of pods) {
        p.ball(px, py, 2, 3, '#c8e85a');
        p.fx(px, py - 1, 1, 1, '#f2ffb0');
      }
    } else {
      p.px(9, 12, '#7ac85a');
      p.px(19, 12, '#7ac85a');
      p.px(14, 8, '#eef4e0');
    }
    p.px(14, 7.5, '#6ab84a'); // la non khe
    if (ready) { p.px(6.5, 17.5, '#e8ffb0'); p.px(14.5, 19.5, '#e8ffb0'); p.rect(14, 15.5, 0.5, 4, '#8a9a3a'); } // go mui khe
    // Pha 2a: tan 3 cum + van than + qua khe co diem sang + la roi duoi goc
    treeCrown(p, 4.5714, 14, 12, 12, 9, '#1e4a16', '#3a8a2a', '#6ab84a', 2);
    treeTrunk(p, 4.5714, 14, 22, 32, '#5a3a1e', '#8a6a3a');
    treeFruits(p, 4.5714, ready ? [[6, 18], [14, 20], [22, 18], [10, 14], [18, 14]].map(([x, y]) => ({ x, y, r: 2, ry: 3, base: '#c8e85a', hi: '#f2ffb0' })) : []);
    treeFallen(p, 4.5714, [{ x: 8, y: 33, c: '#2a6a1e' }, { x: 20, y: 33, c: '#c8e85a' }]);
  });
  blit(ctx, b, x, y, false, 0.4375);
}

export function drawBitterHerb(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`bitterherb|${leaves}`, 56, 48, 28, 46, (p) => {
    p.zoom(2);
    // low clump of bitter herb: serrated dark leaves, pale shoots when fresh leaves are out
    const dirs: [number, number, number][] = [[-10, -12, 1], [-5, -16, 0], [0, -18, 1], [5, -16, 0], [10, -12, 1], [-7, -7, 0], [7, -7, 0]];
    for (const [dx, dy, fresh] of dirs) {
      p.line(14, 22, 14 + dx, 22 + dy, fresh && leaves > 0 ? '#8ac85a' : '#2e5228', 2);
      p.px(14 + dx, 22 + dy, fresh && leaves > 0 ? '#c8e88a' : '#1e4a1a');
      p.px(14 + dx - 1, 22 + dy + 2, fresh && leaves > 0 ? '#7ab84a' : '#2e5228');
    }
    p.ball(14, 21, 3, 2, '#1e4a1a');
    p.dither(7, 20, 14, 2, '#3a7a30', 2);
    p.px(4.5, 10.5, '#5a9a44'); p.px(23.5, 10.5, '#5a9a44'); // rang cua la rau dang
    p.rect(14, 6.5, 0.5, 15, '#1e4a1a'); // gan la
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawBananaBush(ctx: Ctx, x: number, y: number, pickedToday: boolean) {
  const b = bake(`bananabush|${pickedToday ? 1 : 0}`, 128, 160, 60, 132, (p) => {
    p.zoom(4);
    // banana bush: big drooping leaves; picked leaves show as pale stubs
    p.line(15, 32, 15, 14, '#5a7a2a', 3);
    p.ellipse(8, 12, 8, 4, '#3a8a2a');
    p.ellipse(22, 12, 8, 4, '#2a7a22');
    p.ellipse(15, 8, 9, 5, '#4aa83a');
    if (pickedToday) {
      p.rect(4, 16, 3, 3, '#c8b890');
      p.rect(23, 16, 3, 3, '#c8b890');
    }
    p.ball(15, 18, 3, 4, '#e8d040');
    p.rect(8, 8.5, 0.5, 4, '#2a5a1e'); p.rect(22, 8.5, 0.5, 4, '#1e4a16'); p.rect(15, 4.5, 0.5, 4, '#2a5a1e'); // gan giua la chuoi
    p.px(13.5, 19.5, '#f0e060'); p.px(16.5, 19.5, '#f0e060'); // nai chuoi non
    // Pha 2a: tan 3 cum + van than + nai chuoi co diem sang + la roi duoi goc
    treeCrown(p, 4, 15, 10, 12, 6, '#2a6a1e', '#4aa83a', '#7ac85a', 3);
    treeTrunk(p, 4, 15, 14, 32, '#2a5a1e', '#7ac85a');
    treeFruits(p, 4, [{ x: 15, y: 18, r: 3, ry: 4, base: '#e8d040', hi: '#f0e060' }]);
    treeFallen(p, 4, [{ x: 8, y: 33, c: '#3a8a2a' }, { x: 22, y: 33, c: '#e8d040' }]);
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSoDua(ctx: Ctx, x: number, y: number, flowers: number) {
  const b = bake(`sodua|${flowers}`, 96, 128, 42, 106, (p) => {
    p.zoom(3.2);
    // sesbania tree: slender trunk, feathery crown, white flowers
    p.line(13, 32, 13, 12, '#6a4a2a', 3);
    p.ellipse(13, 9, 11, 5, '#3a7a2a');
    p.ellipse(13, 6, 8, 4, '#4a9a3a');
    if (flowers > 0) {
      p.fx(7, 10, 2, 2, '#fff8d0'); // G2: #ffffff -> #fff8d0 (hoa so dua)
      p.fx(17, 12, 2, 2, '#fff8d0');
    }
    if (flowers > 1) {
      p.fx(12, 8, 2, 2, '#fff8d0');
      p.fx(19, 8, 2, 2, '#fff8d0');
    }
    p.rect(12.5, 14.5, 0.5, 17, '#4a3218'); // van than so dua
    if (flowers > 0) { p.px(7.5, 10.5, '#e8e8c8'); p.px(17.5, 12.5, '#e8e8c8'); } // nhuy hoa trang
    // Pha 2a: tan 3 cum + van than + re noi + hoa 4 canh + canh hoa roi
    treeCrown(p, 3.2, 13, 8, 11, 6, '#2a6a1e', '#4a9a3a', '#6ab84a', 4);
    treeTrunk(p, 3.2, 13, 12, 32, '#4a3218', '#8a6a3a', '#5a3a1e');
    treeFallen(p, 3.2, [{ x: 7, y: 33, c: '#3a7a2a' }, { x: 19, y: 33, c: '#fff8d0' }]);
    if (flowers > 0) {
      const B = (v: number) => Math.round(v * 3.2);
      p.zoom(1);
      for (const [fx, fy] of [[7, 10], [17, 12], ...(flowers > 1 ? [[12, 8], [19, 8]] : [])] as const) {
        const cx = B(fx + 1), cy = B(fy + 1); // tam o glow fx
        p.rect(cx - 2, cy, 5, 1, '#fff8d0');
        p.rect(cx, cy - 2, 1, 5, '#fff8d0');
      }
    }
  });
  blit(ctx, b, x, y, false, 1.25);
}

export function drawSugarcane(ctx: Ctx, x: number, y: number, stalks: number) {
  const b = bake('sugarcane|' + stalks, 60, 80, 30, 78, (p) => {
    p.zoom(2);
    // sugarcane clump on a low bank: jointed green stalks, long leaves on top
    p.dither(7, 36, 16, 2, '#6a5a2a', 2);
    if (stalks <= 0) {
      p.rect(9, 33, 3, 5, '#c8b890');
      p.rect(18, 33, 3, 5, '#b8a878');
      return;
    }
    const tops = stalks >= 2 ? [9, 20] : [14];
    for (const tx of tops) {
      p.line(tx, 38, tx, 10, '#4a9a2a', 3);
      for (let j = 0; j < 4; j++) p.line(tx - 1, 34 - j * 7, tx + 1, 34 - j * 7, '#8ac85a', 1);
      p.ellipse(tx - 4, 9, 6, 2, '#3a7a22');
      p.ellipse(tx + 4, 8, 6, 2, '#5aaa3a');
    }
    if (stalks >= 2) {
      p.fx(9, 12, 1, 1, '#c8f0a0');
      p.fx(20, 11, 1, 1, '#c8f0a0');
    }
    p.px(9.5, 20.5, '#a8e88a'); p.px(20.5, 20.5, '#a8e88a'); // dot mia non
    p.rect(8.5, 10.5, 0.5, 27, '#2a6a1a'); // van doc mia
  });
  blit(ctx, b, x, y, false, 1.5);
}

/** Vong 29 — cay nghe: luong la to, cu nghe vang dao len khi chin, kho ca */
export function drawTurmeric(ctx: Ctx, x: number, y: number, plantedDay: number, ready: boolean) {
  const b = bake('turmeric|' + (plantedDay < 0 ? 0 : ready ? 2 : 1), 60, 48, 30, 46, (p) => {
    p.zoom(2);
    p.dither(4, 17, 22, 4, '#7a5a34', 2);
    p.dither(6, 19, 18, 2, '#5a3a1e', 2);
    if (plantedDay < 0) {
      p.line(6, 17, 24, 17, '#4a3218', 1);
      return;
    }
    p.ellipse(9, 11, 5, 3, '#3a7a2a');
    p.ellipse(20, 10, 5, 3, '#4a9a3a');
    p.ellipse(14, 13, 4, 2, '#2a6a1e');
    if (ready) {
      p.ball(8, 19, 3, 2, '#e8a820');
      p.ball(15, 20, 3, 2, '#d89010');
      p.ball(22, 19, 3, 2, '#e8a820');
      p.fx(8, 18, 1, 1, '#f0c040');
    }
    p.rect(9, 8.5, 0.5, 3, '#2a5a1e'); p.rect(20, 7.5, 0.5, 3, '#2a5a1e'); // gan la nghe
    if (ready) { p.px(8.5, 18.5, '#f0c040'); p.px(15.5, 19.5, '#f0c040'); p.px(22.5, 18.5, '#f0c040'); } // mat cat cu nghe
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSweetPotato(ctx: Ctx, x: number, y: number, plantedDay: number, ready: boolean) {
  const b = bake('sweetpotato|' + (plantedDay < 0 ? 0 : ready ? 2 : 1), 60, 44, 30, 42, (p) => {
    p.zoom(2);
    // sweet-potato bed: a raised earth mound with furrows; vines when growing, tubers when ready
    p.dither(4, 16, 22, 4, '#7a5a34', 2);
    p.dither(6, 18, 18, 2, '#5a3a1e', 2);
    if (plantedDay < 0) {
      p.line(6, 16, 24, 16, '#4a3218', 1);
      return;
    }
    p.ellipse(9, 12, 5, 2, '#3a7a2a');
    p.ellipse(20, 11, 5, 2, '#4a9a3a');
    p.ellipse(14, 14, 4, 2, '#2a6a1e');
    if (ready) {
      p.ball(8, 18, 3, 2, '#c88a4a');
      p.ball(15, 19, 3, 2, '#b87a3a');
      p.ball(22, 18, 3, 2, '#c88a4a');
      p.fx(8, 17, 1, 1, '#e8b060');
    }
    p.line(9, 12.5, 13, 14.5, '#2a5a1e'); p.line(20, 11.5, 16, 13.5, '#2a5a1e'); // tua day khoai
    if (ready) { p.px(8.5, 17.5, '#e8b060'); p.px(15.5, 18.5, '#e8b060'); } // mat cat cu khoai
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawBanTree(ctx: Ctx, x: number, y: number, grown: boolean, fruit: boolean, seed: number) {
  const b = bake(`ban|${grown ? 1 : 0}|${fruit ? 1 : 0}`, 128, 192, 62, 158, (p) => {
    p.zoom(4.8);
    if (!grown) {
      // a young ban sapling: two shoots and a breathing root
      p.line(13, 32, 12, 22, '#4a7a2a', 2);
      p.line(13, 32, 15, 24, '#548a34', 2);
      p.ellipse(12, 20, 3, 2, '#6aa83e');
      p.ellipse(15, 22, 3, 2, '#5a9a34');
      p.rect(10, 31, 2, 2, '#8a6a3a');
      return;
    }
    // grown ban: leaning trunk, round canopy, breathing roots poking out of the mud
    p.line(13, 32, 11, 14, '#5a4028', 3);
    p.line(11, 14, 9, 8, '#6a4a2a', 2);
    p.ellipse(13, 8, 11, 6, '#2a6a24');
    p.ellipse(13, 5, 8, 4, '#3a8a30');
    for (let i = 0; i < 4; i++) {
      const rx = 4 + i * 5 + (seed % 3);
      p.rect(rx, 30, 2, 3, '#7a5a34');
    }
    if (fruit) {
      p.fx(6, 10, 2, 2, '#c8d878');
      p.fx(18, 8, 2, 2, '#c8d878');
      p.fx(12, 12, 2, 2, '#a8b858');
    }
    p.rect(11.5, 18.5, 0.5, 13, '#3a2410'); // van than cay ban
    p.px(13, 6.5, '#5a9a44'); // la non
    p.px(5.5, 30.5, '#9a7550'); p.px(20.5, 30.5, '#9a7550'); // re tho non
    // Pha 2a: tan 3 cum + van doc than nghieng + qua ban co diem sang + la roi duoi goc
    treeCrown(p, 4.8, 13, 7, 11, 7, '#1e4a1a', '#3a8a30', '#5a9a44', 5);
    treeFruits(p, 4.8, fruit ? [{ x: 7, y: 11, r: 2, hi: '#c8d878' }, { x: 19, y: 9, r: 2, hi: '#c8d878' }, { x: 13, y: 13, r: 2, hi: '#a8b858' }] : []);
    treeFallen(p, 4.8, [{ x: 7, y: 33, c: '#2a6a24' }, { x: 19, y: 33, c: '#c8d878' }]);
    {
      const B = (v: number) => Math.round(v * 4.8);
      p.zoom(1);
      p.line(B(12.5), B(32), B(10.5), B(14), '#3a2410', 1); // van doc than nghieng
    }
  });
  blit(ctx, b, x, y, false, grown ? 1.25 : 0.4167);
}

export function drawTurtleNest(ctx: Ctx, x: number, y: number) {
  const Z = 32 / 13;
  const b = bake('turtlenest', 64, 128, 32, 22, (p) => {
    p.zoom(Z);
    // a scraped mound of mud, a few eggs peeping out, flipper tracks back down to the water
    p.ball(13, 6, 9, 3, '#5a4430');
    p.dither(5, 4, 16, 4, '#6a523a', 2);
    p.ball(11, 4, 1.6, 1.4, '#ece4d2');
    p.ball(14, 4, 1.6, 1.4, '#ece4d2');
    for (let k = 1; k < 9; k++) {
      p.rect(8 - (k % 2), 9 + k * 3, 3, 1, '#34281a');
      p.rect(16 + (k % 2), 10 + k * 3, 3, 1, '#34281a');
      p.px(13, 9 + k * 3, '#4a3a28');
    }
    p.px(11.5, 3.5, '#c8b890'); p.px(14.5, 3.5, '#c8b890'); // vet nut vo trung
    p.px(13, 20.5, '#4a3a28'); p.px(13, 26.5, '#4a3a28'); // dau chan rua
    // Pha 2b: vet nut vo trung them, dau chan rua, hat cat tren go.
    p.zoom(1);
    const Bt = (v: number) => Math.round(v * Z);
    p.rect(Bt(12), Bt(4), 1, 1, '#c8b890'); // vet nut vo trung them
    p.rect(Bt(15), Bt(4), 1, 1, '#c8b890');
    for (let k = 0; k < 4; k++) p.rect(Bt(13), Bt(22 + k * 3), 1, 1, '#4a3a28'); // dau chan rua them
    p.rect(Bt(6), Bt(6), 1, 1, '#6a523a'); // hat cat tren go them
    p.rect(Bt(20), Bt(7), 1, 1, '#6a523a');
  });
  blit(ctx, b, x, y, false, 0.8125);
}

// ------------------------------------------------------------------ water lily (Vong 19)

/** Bông súng nở sáng sớm trên mặt nước: lá tròn xanh, hoa hồng nhạt năm cánh, nhụy vàng */
export function drawWaterLily(ctx: Ctx, x: number, y: number, seed: number, time: number) {
  // P4: ca bong nhap nho 1 px (virtual = 2 world) lech pha theo seed — bob
  // dich ca sprite (truoc day chi hoa dich trong bake, la dung yen). Bong
  // 1 px duoi la be (day la y+6 world), ve truoc blit, khong nhap nho theo.
  const bob = Math.floor(time * 0.8 + seed) % 2;
  ctx.save();
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = '#0a140a';
  ctx.fillRect(Math.round(x * 0.5) * 2 - 12, Math.round(y * 0.5) * 2 + 6, 24, 2);
  ctx.restore();
  const b = bake(`waterLily|${seed % 3}`, 48, 32, 24, 24, (p) => {
    p.zoom(2);
    pad(p, 12, 10, 9, '#457a40');
    // five pale pink petals around a yellow heart
    const py = 5;
    p.ball(12, py, 2, 2, '#f0b8c8');
    p.ball(9, py + 1, 2, 2, '#e8a0b8');
    p.ball(15, py + 1, 2, 2, '#e8a0b8');
    p.ball(10, py + 3, 2, 2, '#f0b8c8');
    p.ball(14, py + 3, 2, 2, '#f0b8c8');
    p.ball(12, py + 2, 1.5, 1.5, '#ffd040');
    p.px(12, 6.5, '#ffd040'); p.px(11.5, 7.5, '#ffd040'); p.px(12.5, 7.5, '#ffd040'); // nhuy vang bong sung
    p.px(9.5, 6.5, '#f0c8d8'); p.px(14.5, 6.5, '#f0c8d8'); // gan canh hoa
  });
  blit(ctx, b, x, y - bob * 2, false, 1);
}

/** Vong 27 — cay mit: than to thang, tan rong, qua mit to xanh vang treo duoi tan */
/** Vong 28 — day bau: gian tre thap, la to xanh dam, qua bau dai xanh nhat treo lu thung */
export function drawGourd(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('gourd|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 64, 60, 32, 58, (p) => {
    p.zoom(2);
    if (!growing) {
      bareMound(p, 16, 26);
      return;
    }
    p.line(5, 28, 9, 8, '#5a3a1e', 2);
    p.line(27, 28, 23, 8, '#5a3a1e', 2);
    p.line(5, 10, 27, 10, '#5a3a1e', 2);
    p.ellipse(10, 7, 6, 4, '#2a6a1e');
    p.ellipse(20, 6, 6, 4, '#2a6a1e');
    p.ellipse(15, 9, 5, 3, '#3a8a2a');
    if (ready) {
      p.ball(12, 18, 3, 6, '#a8d878');
      p.ball(12, 15, 3, 3, '#c8e8a0');
      p.ball(21, 19, 3, 6, '#a8d878');
      p.ball(21, 16, 3, 3, '#c8e8a0');
      p.px(11, 22, '#7aa85a');
      p.px(20, 23, '#7aa85a');
    } else {
      p.ball(14, 20, 2, 3, '#7aa85a');
    }
    p.px(5.5, 10.5, '#8a6a3a'); p.px(26.5, 10.5, '#8a6a3a'); // nut lat gian bau
    if (ready) { p.px(12.5, 17.5, '#c8e8a0'); p.px(21.5, 18.5, '#c8e8a0'); p.rect(12, 12.5, 0.5, 9, '#7aa85a'); } // cuong bau
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 28 — cay gac: day leo bo gian tre, qua gac do cam tron gai */
export function drawGac(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('gac|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 64, 68, 32, 66, (p) => {
    p.zoom(2);
    if (!growing) {
      bareMound(p, 16, 30);
      return;
    }
    p.line(6, 32, 10, 10, '#5a3a1e', 2);
    p.line(26, 32, 22, 10, '#5a3a1e', 2);
    p.line(6, 12, 26, 12, '#5a3a1e', 2);
    p.dither(5, 4, 22, 8, '#3a8a2a', 4); // G2 S3: dither thua
    p.ellipse(12, 8, 6, 4, '#2a6a1e');
    p.ellipse(20, 7, 6, 4, '#2a6a1e');
    if (ready) {
      p.ball(16, 20, 5, 5, '#e8581a');
      p.ball(16, 18, 4, 3, '#f07030');
      p.px(12, 18, '#a83a10');
      p.px(20, 18, '#a83a10');
      p.px(14, 24, '#a83a10');
      p.px(18, 24, '#a83a10');
      p.px(16, 15, '#f09050');
      p.px(12, 21, '#f09050');
      p.px(20, 21, '#f09050');
    } else {
      p.ball(16, 22, 3, 3, '#7aa83a');
      p.px(14, 21, '#5a8a2a');
      p.px(18, 21, '#5a8a2a');
    }
    p.line(16, 12.5, 18, 16.5, '#2a6a1e'); // tua cuon day gac
    if (ready) { p.px(16.5, 19.5, '#f09050'); p.px(15.5, 22.5, '#c84a12'); p.px(17.5, 16.5, '#a83a10'); } // gai qua gac
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 28 — bui sa: cum la dai xanh mo, goc tep trang vang, thom nong */
export function drawLemongrass(ctx: Ctx, x: number, y: number, stalks: number) {
  const b = bake('lemongrass|' + stalks, 60, 52, 30, 50, (p) => {
    p.zoom(2);
    for (let i = 0; i < 7; i++) {
      const bx = 4 + i * 4;
      const lean = (i - 3) * 2;
      p.line(bx, 25, bx + lean, 6 + (i % 3) * 3, i % 2 ? '#3a8a2a' : '#5aa83a', 2);
    }
    leafDots(p, 3, 6, 24, 8, 100, '#7ac85a', '#a8e88a', 14); // G2 A233: dom la thua thay tam caro
    for (let i = 0; i < stalks; i++) {
      const sx = 9 + i * 6;
      p.box(sx, 20, 3, 5, '#e8d8a0');
      p.box(sx, 20, 3, 2, '#f0e8c0');
      p.px(sx + 1, 23, '#c8a060');
    }
    p.rect(15, 8.5, 0.5, 16, '#2a6a1e'); // gan la sa
    p.px(7.5, 9.5, '#a8e88a'); // dot la non
    if (stalks > 0) { p.px(10.5, 21.5, '#f0e8c0'); p.px(16.5, 21.5, '#f0e8c0'); } // mat cat tep sa
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 28 — cay chom chom: tan tron, qua do gai mem treo thanh chum duoi tan */
export function drawRambutan(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('rambutan|' + (growing ? 1 : 0) + '|' + fruits, 192, 256, 96, 243, (p) => {
    p.zoom(5.6471);
    if (!growing) {
      bareMound(p, 17, 40);
      return;
    }
    p.line(17, 42, 17, 22, '#5a3a1e', 4);
    p.line(17, 22, 12, 14, '#5a3a1e', 2);
    p.line(17, 22, 22, 14, '#5a3a1e', 2);
    p.ellipse(17, 13, 15, 9, '#2a6a1e');
    p.ellipse(17, 9, 11, 6, '#3a8a2a');
    p.dither(4, 7, 26, 7, '#1e4a16', 4);
    // G2 S4 (ru): la ru xuong duoi mep tan — soi la treo + dot la o dau soi
    p.line(6, 20, 6, 24, '#2a6a2a', 1);
    p.px(6, 24, '#3a8a3a');
    p.px(5, 22, '#2a6a2a');
    p.line(17, 22, 17, 26, '#2a6a2a', 1);
    p.px(17, 26, '#3a8a3a');
    p.px(16, 24, '#2a6a2a');
    p.line(28, 20, 28, 24, '#2a6a2a', 1);
    p.px(28, 24, '#3a8a3a');
    p.px(27, 22, '#2a6a2a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 12;
      const fy = 28 + (i % 2) * 4;
      p.ball(fx, fy, 4, 4, '#c83228');
      p.ball(fx, fy - 2, 3, 3, '#e8503a');
      p.px(fx - 4, fy - 1, '#a82820');
      p.px(fx + 4, fy - 1, '#a82820');
      p.px(fx - 2, fy + 4, '#a82820');
      p.px(fx + 2, fy + 4, '#a82820');
      p.px(fx, fy - 5, '#e8705a');
      p.px(fx - 4, fy + 2, '#e8705a');
      p.px(fx + 4, fy + 2, '#e8705a');
    }
    p.rect(16.5, 26.5, 0.5, 15, '#3a2410'); // van vo chom chom
    if (fruits > 0) { p.px(11.5, 27.5, '#f0705a'); p.px(10.5, 30.5, '#a82820'); p.px(23.5, 31.5, '#f0705a'); } // long mem qua
    // Pha 2c: tan cum la 3 tong + van than + re noi + qua gai mem (chi dung mau da co)
    treeCrown(p, 5.6471, 17, 11, 15, 8, '#1e4a16', '#3a8a2a', '#6ab84a');
    treeTrunk(p, 5.6471, 17, 22, 42, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 5.6471, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 12, y: 28 + (i % 2) * 4, r: 4, base: '#c83228', hi: '#e8503a', stem: '#a82820' })));
    treeFallen(p, 5.6471, [{ x: 8, y: 43, c: '#c83228' }, { x: 26, y: 43, c: '#2a6a1e' }]);
    if (fruits > 0) {
      const B = (v: number) => Math.round(v * 5.6471);
      p.zoom(1);
      for (let i = 0; i < fruits; i++) {
        const fx = 11 + i * 12, fy = 28 + (i % 2) * 4;
        // gai mem chom chom: 12 soi 1 px xoe ra khoi qua
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2 + i;
          p.line(B(fx) + Math.round(Math.cos(a) * 20), B(fy) + Math.round(Math.sin(a) * 20), B(fx) + Math.round(Math.cos(a) * 27), B(fy) + Math.round(Math.sin(a) * 27), k % 2 ? '#e8705a' : '#a82820', 1);
        }
      }
    }
  });
  blit(ctx, b, x, y, false, growing ? 1.0625 : 0.3542);
}

export function drawJackfruit(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('jackfruit|' + (growing ? 1 : 0) + '|' + fruits, 192, 256, 96, 243, (p) => {
    p.zoom(5.6471);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 17, 40);
      return;
    }
    // thick straight trunk, wide dark crown, huge bumpy jackfruits hanging under it
    p.line(17, 42, 17, 20, '#5a3a1e', 4);
    p.line(17, 20, 12, 12, '#5a3a1e', 2);
    p.line(17, 20, 22, 12, '#5a3a1e', 2);
    p.ellipse(14, 11, 11, 7, '#2a5a1e'); // G2 S4: tang 2 tang la (lech trai/phai)
    p.ellipse(20, 7, 11, 5, '#3a7a2a');
    p.ellipse(17, 18, 8, 4, '#2a5a1e'); // tang duoi
    p.dither(4, 6, 26, 7, '#1e4a16', 4);
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 12;
      const fy = 28 + (i % 2) * 4;
      p.ball(fx, fy, 5, 7, '#8aa83a');
      p.ball(fx, fy - 2, 4, 4, '#a8cc5e');
      p.px(fx - 4, fy - 2, '#5a7a22');
      p.px(fx + 4, fy - 2, '#5a7a22');
      p.px(fx, fy - 5, '#5a7a22');
      p.px(fx - 3, fy + 4, '#5a7a22');
      p.px(fx + 3, fy + 4, '#5a7a22');
      p.px(fx, fy + 1, '#6a8a2a');
    }
    p.rect(16.5, 26.5, 0.5, 15, '#3a2410'); // van vo mit
    if (fruits > 0) { p.px(11.5, 27.5, '#c8e87a'); p.px(10.5, 30.5, '#6a8a2a'); p.px(23.5, 31.5, '#c8e87a'); } // gai mit
    // Pha 2c: tan cum la 3 tong + van than + re noi + qua to co gai (chi dung mau da co)
    treeCrown(p, 5.6471, 17, 12, 13, 8, '#1e4a16', '#3a7a2a', '#6ab84a');
    treeTrunk(p, 5.6471, 17, 20, 42, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 5.6471, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 12, y: 28 + (i % 2) * 4, r: 5, ry: 7, base: '#8aa83a', hi: '#a8cc5e', stem: '#5a7a22' })));
    treeFallen(p, 5.6471, [{ x: 8, y: 43, c: '#8aa83a' }, { x: 26, y: 43, c: '#2a5a1e' }]);
    if (fruits > 0) {
      const B = (v: number) => Math.round(v * 5.6471);
      p.zoom(1);
      for (let i = 0; i < fruits; i++) {
        const fx = 11 + i * 12, fy = 28 + (i % 2) * 4;
        // gai mit: cham 1 px tren mat qua (pha vo mat oval min)
        for (let k = 0; k < 12; k++) {
          const dx = ((i * 13 + k * 7) % 45) - 22;
          const dy = ((i * 29 + k * 11) % 61) - 30;
          if ((dx * dx) / (26 * 26) + (dy * dy) / (36 * 36) <= 0.8) p.rect(B(fx) + dx, B(fy) + dy, 1, 1, '#5a7a22');
        }
      }
    }
  });
  blit(ctx, b, x, y, false, growing ? 1.0625 : 0.3542);
}

/** Vong 27 — bui la gai: la to rang cua xanh dam, mat duoi trang bac, hai goi banh it */
export function drawRamie(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('ramie|' + leaves, 60, 52, 30, 50, (p) => {
    p.zoom(2);
    // clump of big serrated ramie leaves, pale silver undersides flashing when fresh
    const dirs = [[-12, -15, 1], [-6, -19, 0], [0, -21, 1], [6, -19, 0], [12, -15, 1], [-9, -9, 0], [9, -9, 0]];
    for (const d of dirs) {
      const dx = d[0], dy = d[1], fresh = d[2];
      p.line(15, 24, 15 + dx, 24 + dy, fresh && leaves > 0 ? '#5a9a4a' : '#2e5228', 2);
      p.px(15 + dx, 24 + dy, fresh && leaves > 0 ? '#c8e8c8' : '#1e4a1e');
      p.px(15 + Math.floor(dx / 2), 24 + Math.floor(dy / 2), '#3a7a34');
    }
    p.ball(15, 23, 3, 2, '#284a1e');
    p.dither(8, 22, 14, 2, '#4a8a3a', 2);
    p.rect(15, 5.5, 0.5, 18, '#1e4a1e'); // gan la gai
    p.px(3.5, 9.5, '#c8e8c8'); p.px(26.5, 9.5, '#c8e8c8'); // mat duoi bac
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 27 — cay coc: cay nho tan tron, qua coc xanh vang treo thanh chum, nau canh chua ca coc */
export function drawHogPlum(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('hogplum|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 56, 68, 28, 66, (p) => {
    p.zoom(2);
    if (!growing) {
      // bare mound with a seed pit
      bareMound(p, 14, 30);
      return;
    }
    // small round-crowned tree; sour green-yellow hog plums hang in clusters when ready
    p.line(14, 32, 14, 18, '#5a3a1e', 3);
    p.ellipse(14, 15, 14, 5, '#2a6a1e'); // G2 S4: tan xoe ngang thap
    p.ellipse(14, 12, 10, 4, '#3a8a2a');
    p.dither(4, 8, 20, 6, '#1e4a16', 4);
    if (ready) {
      const pods = [[8, 22], [14, 24], [20, 22], [11, 18], [17, 18]];
      for (const pr of pods) {
        p.ball(pr[0], pr[1], 2, 3, '#b8c85a');
        p.fx(pr[0], pr[1] - 1, 1, 1, '#d8e88a');
      }
    } else {
      p.px(10, 20, '#7ac85a');
      p.px(18, 20, '#7ac85a');
      p.px(14, 14, '#eef4e0');
    }
    p.px(14, 8.5, '#6ab84a'); // la non coc
    if (ready) { p.px(8.5, 21.5, '#d8e88a'); p.px(14.5, 23.5, '#d8e88a'); p.rect(14, 18.5, 0.5, 5, '#8a9a3a'); } // cuong chum coc
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 29 — bui rau cang cua: la tron bong nam sat dat, hai nau goi voi trung */
export function drawCrabHerb(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('crabherb|' + leaves, 60, 40, 30, 38, (p) => {
    p.zoom(2);
    p.dither(4, 15, 22, 3, '#6a5a34', 2);
    for (let i = 0; i < 6; i++) {
      const bx = 5 + i * 4;
      const fresh = leaves > 0;
      p.line(bx, 18, bx + (i % 2 ? 2 : -2), 12, fresh ? '#3a7a2a' : '#5a6a3a', 1);
      p.ball(bx, 10, 3, 2, fresh ? (i % 2 ? '#4a9a3a' : '#5ab84a') : '#6a7a4a');
      if (fresh) p.fx(bx, 9, 1, 1, '#8ad88a');
    }
    p.rect(15, 12.5, 0.5, 6, '#2a5a1e'); // gan la cang cua
    p.px(5.5, 9.5, '#8ad88a'); p.px(25.5, 9.5, '#8ad88a'); // la bong
    if (leaves > 0) { p.px(13.5, 8.5, '#c8f0a0'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 29 — cay me: tan la mong, qua me nau dai treo thanh chum, nau canh chua ca */
export function drawTamarind(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('tamarind|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 224, 288, 112, 276, (p) => {
    p.zoom(7.4667);
    if (!growing) {
      bareMound(p, 15, 34);
      return;
    }
    p.line(15, 36, 15, 20, '#4a3020', 3);
    p.line(15, 20, 9, 12, '#4a3020', 2);
    p.line(15, 20, 21, 12, '#4a3020', 2);
    p.ellipse(15, 12, 13, 6, '#3a6628');
    p.ellipse(15, 8, 9, 5, '#4a8a34');
    p.dither(4, 7, 22, 5, '#284a1e', 4);
    // G2 S4 (ru): la ru xuong duoi mep tan — soi la treo + dot la o dau soi
    p.line(7, 14, 7, 18, '#2a6a2a', 1);
    p.px(7, 18, '#3a8a3a');
    p.px(6, 16, '#2a6a2a');
    p.line(23, 14, 23, 18, '#2a6a2a', 1);
    p.px(23, 18, '#3a8a3a');
    p.px(22, 16, '#2a6a2a');
    if (ready) {
      const pods = [[8, 22], [14, 25], [21, 22], [11, 18], [18, 18]];
      for (const pr of pods) {
        p.line(pr[0], pr[1] - 3, pr[0], pr[1], '#8a6a3a', 1);
        p.ball(pr[0], pr[1], 2, 4, '#a8884a');
        p.fx(pr[0], pr[1] - 2, 1, 1, '#c8a060');
      }
    } else {
      p.px(10, 20, '#7ac85a');
      p.px(20, 20, '#7ac85a');
    }
    p.rect(14.5, 24.5, 0.5, 11, '#241a12'); // van vo me
    if (ready) { p.px(8, 22.5, '#6a4a2a'); p.px(14, 25.5, '#6a4a2a'); p.px(21, 22.5, '#6a4a2a'); } // hat trong qua me
    // Pha 2c: tan thua (cum la nho, giu dang mong) + van than + re noi +
    // qua me dai co cuong (chi dung mau da co)
    treeCrown(p, 7.4667, 15, 10, 11, 5, '#284a1e', '#4a8a34', '#6ab84a');
    treeTrunk(p, 7.4667, 15, 20, 36, '#241a12', '#8a6a3a', '#4a3218');
    if (ready) treeFruits(p, 7.4667, [[8, 22], [14, 25], [21, 22], [11, 18], [18, 18]].map(([x, y]) => ({ x, y, r: 2, ry: 4, base: '#a8884a', hi: '#c8a060', stem: '#8a6a3a' })));
    treeFallen(p, 7.4667, [{ x: 9, y: 37, c: '#a8884a' }, { x: 21, y: 37, c: '#3a6628' }]);
    {
      // la kep mo them tren tan thua: soi 3 px + dot sang 1 px
      const B = (v: number) => Math.round(v * 7.4667);
      p.zoom(1);
      for (let k = 0; k < 14; k++) {
        const lx = 4 + Math.round(rnd(90 + k * 3) * 22);
        const ly = 4 + Math.round(rnd(130 + k * 7) * 10);
        p.rect(B(lx), B(ly), 3, 1, k % 2 ? '#4a8a34' : '#3a6628');
        p.rect(B(lx) + 1, B(ly) + 1, 1, 1, '#6ab84a');
      }
    }
  });
  blit(ctx, b, x, y, false, growing ? 0.9375 : 0.2679);
}

/** Vong 27 — cay nhan: cay co san canh lang, tan tron, chum nhan nho vang nau treo duoi tan */
export function drawLongan(ctx: Ctx, x: number, y: number, fruits: number) {
  const b = bake('longan|' + fruits, 224, 288, 112, 276, (p) => {
    p.zoom(7.4667);
    // round-crowned tree with glossy leaves; small brown-yellow longan clusters hang under it
    p.line(15, 36, 15, 18, '#5a3a1e', 3);
    p.ellipse(15, 14, 13, 8, '#2e5228');
    p.ellipse(15, 10, 9, 6, '#3a7a2a');
    p.dither(4, 8, 22, 7, '#1e4a1e', 4);
    // G2 S4 (ru): la ru xuong duoi mep tan — soi la treo + dot la o dau soi
    p.line(7, 16, 7, 20, '#2a6a2a', 1);
    p.px(7, 20, '#3a8a3a');
    p.px(6, 18, '#2a6a2a');
    p.line(15, 18, 15, 22, '#2a6a2a', 1);
    p.px(15, 22, '#3a8a3a');
    p.px(14, 20, '#2a6a2a');
    p.line(23, 16, 23, 20, '#2a6a2a', 1);
    p.px(23, 20, '#3a8a3a');
    p.px(22, 18, '#2a6a2a');
    for (let i = 0; i < fruits; i++) {
      const fx = 10 + i * 10;
      const fy = 24 + (i % 2) * 3;
      p.ball(fx, fy, 3, 3, '#c8a050');
      p.ball(fx + 3, fy + 2, 2, 2, '#b89040');
      p.ball(fx - 3, fy + 2, 2, 2, '#b89040');
      p.fx(fx, fy - 2, 1, 1, '#e8c878');
    }
    p.px(15, 8.5, '#5a9a44'); // la non nhan
    if (fruits > 0) { p.px(10.5, 23.5, '#e8c878'); p.px(20.5, 26.5, '#e8c878'); p.rect(10, 20.5, 0.5, 3, '#8a6a3a'); } // cuong chum nhan
    // Pha 2c: tan cum la 3 tong + van than + re noi + chum nhan 3 qua (chi dung mau da co)
    treeCrown(p, 7.4667, 15, 12, 13, 7, '#1e4a1e', '#3a7a2a', '#5a9a44');
    treeTrunk(p, 7.4667, 15, 18, 36, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 7.4667, Array.from({ length: fruits }, (_, i) => {
      const fx = 10 + i * 10, fy = 24 + (i % 2) * 3;
      return [
        { x: fx, y: fy, r: 3, base: '#c8a050', hi: '#e8c878' },
        { x: fx + 3, y: fy + 2, r: 2, base: '#b89040', hi: '#e8c878' },
        { x: fx - 3, y: fy + 2, r: 2, base: '#b89040', hi: '#e8c878' },
      ];
    }).flat());
    treeFallen(p, 7.4667, [{ x: 8, y: 37, c: '#c8a050' }, { x: 22, y: 37, c: '#2e5228' }]);
  });
  blit(ctx, b, x, y, false, 0.9375);
}

export function drawPomelo(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('pomelo|' + (growing ? 1 : 0) + '|' + fruits, 224, 288, 112, 280, (p) => {
    p.zoom(6.2222);
    if (!growing) {
      bareMound(p, 18, 42);
      return;
    }
    p.line(18, 44, 18, 24, '#5a3a1e', 4);
    p.line(18, 24, 13, 16, '#5a3a1e', 2);
    p.line(18, 24, 23, 16, '#5a3a1e', 2);
    p.ellipse(15, 14, 12, 8, '#2a6a1e'); // G2 S4: tang 2 tang la (lech trai/phai)
    p.ellipse(21, 10, 12, 6, '#3a8a2a');
    p.ellipse(18, 20, 9, 4, '#2a6a1e'); // tang duoi
    p.dither(4, 8, 28, 8, '#1e4a16', 4);
    for (let i = 0; i < fruits; i++) {
      const fx = 12 + i * 13;
      const fy = 30 + (i % 2) * 4;
      p.ball(fx, fy, 5, 5, '#9ab83a');
      p.ball(fx, fy - 2, 4, 4, '#c8e86a');
      p.px(fx - 5, fy - 1, '#6a8a22');
      p.px(fx + 5, fy - 1, '#6a8a22');
      p.px(fx, fy - 6, '#e8f8a0');
    }
    p.rect(17.5, 30.5, 0.5, 13, '#3a2410'); // van vo buoi
    if (fruits > 0) { p.px(12.5, 29.5, '#e8f8a0'); p.px(25.5, 33.5, '#e8f8a0'); p.px(11.5, 32.5, '#6a8a22'); } // dom vo buoi
    // Pha 2c: tan cum la 3 tong + van than + re noi + qua buoi tron (chi dung mau da co)
    treeCrown(p, 6.2222, 18, 13, 14, 8, '#1e4a16', '#3a8a2a', '#6ab84a');
    treeTrunk(p, 6.2222, 18, 24, 44, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.2222, Array.from({ length: fruits }, (_, i) => ({ x: 12 + i * 13, y: 30 + (i % 2) * 4, r: 5, base: '#9ab83a', hi: '#c8e86a', stem: '#6a8a22' })));
    treeFallen(p, 6.2222, [{ x: 9, y: 45, c: '#9ab83a' }, { x: 27, y: 45, c: '#2a6a1e' }]);
  });
  blit(ctx, b, x, y, false, growing ? 0.9643 : 0.3214);
}

export function drawGuava(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('guava|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 128, 160, 64, 153, (p) => {
    p.zoom(3.5556);
    if (!growing) {
      bareMound(p, 18, 40);
      return;
    }
    p.line(18, 42, 18, 22, '#6a4a2a', 4);
    p.line(18, 22, 12, 14, '#6a4a2a', 2);
    p.line(18, 22, 24, 14, '#6a4a2a', 2);
    p.ellipse(18, 14, 17, 7, '#2a6a1e'); // G2 S4: tan xoe ngang thap
    p.ellipse(18, 11, 13, 5, '#4a9a3a');
    p.dither(4, 6, 28, 8, '#1e4a16', 4);
    if (ready) {
      for (let i = 0; i < 3; i++) {
        const fx = 11 + i * 7;
        const fy = 28 + (i % 2) * 3;
        p.ball(fx, fy, 4, 4, '#a8cc5e');
        p.ball(fx, fy - 1, 3, 3, '#d8e89a');
        p.px(fx, fy - 5, '#6a8a22');
      }
    }
    p.rect(17.5, 28.5, 0.5, 13, '#4a2a1a'); // van vo oi
    if (ready) { p.px(11.5, 27.5, '#e8f8b0'); p.px(18.5, 30.5, '#e8f8b0'); p.px(25.5, 27.5, '#e8f8b0'); } // dom vo oi
    // Pha 2c: tan cum la 3 tong + van than + re noi + qua oi (chi dung mau da co)
    treeCrown(p, 3.5556, 18, 12, 17, 7, '#1e4a16', '#4a9a3a', '#6ab84a');
    treeTrunk(p, 3.5556, 18, 22, 42, '#4a2a1a', '#8a6a3a', '#4a3218');
    if (ready) treeFruits(p, 3.5556, [0, 1, 2].map((i) => ({ x: 11 + i * 7, y: 28 + (i % 2) * 3, r: 4, base: '#a8cc5e', hi: '#d8e89a', stem: '#6a8a22' })));
    treeFallen(p, 3.5556, [{ x: 10, y: 43, c: '#a8cc5e' }, { x: 26, y: 43, c: '#2a6a1e' }]);
  });
  blit(ctx, b, x, y, false, growing ? 0.84375 : 0.5625);
}

export function drawStarGooseberry(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('stargoose|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 128, 160, 64, 153, (p) => {
    p.zoom(3.5556);
    if (!growing) {
      bareMound(p, 18, 40);
      return;
    }
    // cây chùm ruột: thân nhỏ, tán tròn, chùm quả vàng nhạt treo lủng lẳng quanh thân
    p.line(18, 42, 18, 22, '#6a4a2a', 4);
    p.line(18, 22, 12, 14, '#6a4a2a', 2);
    p.line(18, 22, 24, 14, '#6a4a2a', 2);
    p.ellipse(18, 14, 17, 7, '#2a6a1e'); // G2 S4: tan xoe ngang thap
    p.ellipse(18, 11, 13, 5, '#4a9a3a');
    p.dither(4, 6, 28, 8, '#1e4a16', 4);
    if (ready) {
      for (let i = 0; i < 3; i++) {
        const fx = 11 + i * 7;
        const fy = 28 + (i % 2) * 3;
        // chùm 4 quả nhỏ vàng nhạt
        p.ball(fx, fy, 2, 2, '#e8d878');
        p.ball(fx - 2, fy + 2, 2, 2, '#d8c868');
        p.ball(fx + 2, fy + 2, 2, 2, '#f0e088');
        p.ball(fx, fy + 4, 2, 2, '#d8c868');
        p.px(fx, fy - 2, '#b8a848');
      }
    }
    p.px(18, 7.5, '#6ab84a'); // la non chum ruot
    if (ready) { p.px(11.5, 27.5, '#f0e088'); p.px(18.5, 30.5, '#f0e088'); p.rect(11, 24.5, 0.5, 3, '#8a7a3a'); } // cuong chum
    // Pha 2c: tan cum la 3 tong + van than + re noi + chum 4 qua nho (chi dung mau da co)
    treeCrown(p, 3.5556, 18, 12, 17, 7, '#1e4a16', '#4a9a3a', '#6ab84a');
    treeTrunk(p, 3.5556, 18, 22, 42, '#4a2a1a', '#8a6a3a', '#4a3218');
    if (ready) {
      const items: { x: number; y: number; r: number; base: string; hi: string }[] = [];
      for (let i = 0; i < 3; i++) {
        const fx = 11 + i * 7, fy = 28 + (i % 2) * 3;
        items.push(
          { x: fx, y: fy, r: 2, base: '#e8d878', hi: '#f0e088' },
          { x: fx - 2, y: fy + 2, r: 2, base: '#d8c868', hi: '#f0e088' },
          { x: fx + 2, y: fy + 2, r: 2, base: '#d8c868', hi: '#f0e088' },
          { x: fx, y: fy + 4, r: 2, base: '#d8c868', hi: '#e8d878' },
        );
      }
      treeFruits(p, 3.5556, items);
    }
    treeFallen(p, 3.5556, [{ x: 10, y: 43, c: '#e8d878' }, { x: 26, y: 43, c: '#2a6a1e' }]);
  });
  blit(ctx, b, x, y, false, growing ? 0.84375 : 0.5625);
}

export function drawLaLot(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('lalot|' + leaves, 72, 60, 36, 58, (p) => {
    p.zoom(2);
    p.dither(8, 24, 20, 4, '#3a5a1e', 2);
    const xs = [8, 14, 20, 26, 31];
    for (let i = 0; i < xs.length; i++) {
      const lx = xs[i];
      const ly = 22 - (i % 3) * 4;
      p.ellipse(lx, ly, 6, 4, i % 2 ? '#2e5228' : '#3a7a2a');
      p.ellipse(lx, ly - 2, 4, 3, '#4a9a3a');
      p.px(lx, ly + 3, '#1e4a16');
    }
    if (leaves > 0) {
      p.ball(12, 10, 3, 3, '#6ac85a');
      p.ball(24, 8, 3, 3, '#8ad88a');
      p.px(12, 6, '#d8f8a0');
      p.px(24, 4, '#d8f8a0');
    }
    p.rect(8, 18.5, 0.5, 4, '#1e4a16'); p.rect(20, 16.5, 0.5, 4, '#1e4a16'); p.rect(26, 14.5, 0.5, 4, '#1e4a16'); // gan la lot
    if (leaves > 0) { p.px(12.5, 9.5, '#8ad88a'); p.px(24.5, 7.5, '#8ad88a'); } // dot non
  });
  blit(ctx, b, x, y, false, 0.4);
}

export function drawBoNgot(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('bongot|' + leaves, 72, 60, 36, 58, (p) => {
    p.zoom(2);
    // bụi bồ ngót lá tròn nhỏ xanh đậm, đọt non xanh sáng khi còn nắm hái được
    p.dither(8, 24, 20, 4, '#284a1e', 2);
    const xs = [8, 14, 20, 26, 31];
    for (let i = 0; i < xs.length; i++) {
      const lx = xs[i];
      const ly = 22 - (i % 3) * 4;
      p.ellipse(lx, ly, 6, 4, i % 2 ? '#1e4a1a' : '#2a6a22');
      p.ellipse(lx, ly - 2, 4, 3, '#3a8a30');
      p.px(lx, ly + 3, '#143a10');
    }
    if (leaves > 0) {
      p.ball(12, 10, 3, 3, '#5ac85a');
      p.ball(24, 8, 3, 3, '#7ae87a');
      p.px(12, 6, '#c8f8a0');
      p.px(24, 4, '#c8f8a0');
    }
    p.rect(8, 18.5, 0.5, 4, '#143a10'); p.rect(20, 16.5, 0.5, 4, '#143a10'); // gan la bo ngot
    if (leaves > 0) { p.px(12.5, 9.5, '#7ae87a'); p.px(24.5, 7.5, '#7ae87a'); } // dot non
  });
  blit(ctx, b, x, y, false, 0.4);
}

export function drawDocMung(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('docmung|' + leaves, 72, 68, 36, 66, (p) => {
    p.zoom(2);
    // bụi dọc mùng (bạc hà): cuống to mọng nước, lá to hình tim xanh nhạt
    p.line(10, 32, 12, 14, '#7ac87a', 3);
    p.line(18, 32, 18, 10, '#8ad88a', 3);
    p.line(26, 32, 24, 16, '#6ab86a', 3);
    p.ellipse(12, 12, 7, 5, '#9ad89a');
    p.ellipse(12, 10, 5, 4, '#b8e8b8');
    p.ellipse(18, 8, 7, 5, '#a8e0a8');
    p.ellipse(18, 6, 5, 4, '#c8f0c8');
    p.ellipse(24, 14, 7, 5, '#8ad08a');
    p.ellipse(24, 12, 5, 4, '#a8e0a8');
    p.dither(8, 20, 20, 6, '#5aa85a', 4); // G2 S3: dither thua
    if (leaves > 0) {
      p.ball(14, 4, 3, 3, '#d8f8b0');
      p.ball(22, 6, 3, 3, '#e8f8c0');
      p.px(14, 1, '#f8ffd8');
      p.px(22, 3, '#f8ffd8');
    }
    p.rect(11.5, 16.5, 0.5, 14, '#5a9a5a'); p.rect(18.5, 12.5, 0.5, 18, '#5a9a5a'); // soc doc cuong doc mung
    if (leaves > 0) { p.px(14.5, 3.5, '#f8ffd8'); p.px(22.5, 5.5, '#f8ffd8'); } // dot non
  });
  blit(ctx, b, x, y, false, 0.3125);
}

export function drawTac(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('tac|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 68, 84, 34, 82, (p) => {
    p.zoom(2);
    if (!growing) {
      bareMound(p, 17, 38);
      return;
    }
    p.line(17, 40, 17, 20, '#5a3a1e', 3);
    p.line(17, 20, 11, 13, '#5a3a1e', 2);
    p.line(17, 20, 23, 13, '#5a3a1e', 2);
    p.ellipse(17, 12, 14, 8, '#2a6a1e');
    p.ellipse(17, 9, 10, 6, '#4a9a3a');
    p.dither(4, 6, 26, 7, '#1e4a16', 4);
    // G2 S4 (ru): la ru xuong duoi mep tan — soi la treo + dot la o dau soi
    p.line(8, 16, 8, 20, '#2a6a2a', 1);
    p.px(8, 20, '#3a8a3a');
    p.px(7, 18, '#2a6a2a');
    p.line(17, 18, 17, 22, '#2a6a2a', 1);
    p.px(17, 22, '#3a8a3a');
    p.px(16, 20, '#2a6a2a');
    p.line(26, 16, 26, 20, '#2a6a2a', 1);
    p.px(26, 20, '#3a8a3a');
    p.px(25, 18, '#2a6a2a');
    if (ready) {
      for (let i = 0; i < 3; i++) {
        const fx = 10 + i * 7;
        const fy = 26 + (i % 2) * 3;
        p.ball(fx, fy, 3, 3, '#e8a020');
        p.ball(fx, fy - 1, 2, 2, '#f8d060');
        p.px(fx, fy - 4, '#3a6a1e');
      }
    }
    p.px(17, 7.5, '#6ab84a'); // la non tac
    if (ready) { p.px(10.5, 25.5, '#f8d060'); p.px(17.5, 28.5, '#f8d060'); p.rect(10, 22.5, 0.5, 3, '#3a6a1e'); } // cuong tac
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawPassion(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('passion|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 72, 68, 36, 66, (p) => {
    p.zoom(2);
    if (!growing) {
      bareMound(p, 18, 30);
      return;
    }
    p.dither(6, 28, 24, 4, '#3a5a1e', 2);
    p.line(6, 32, 14, 18, '#3a7a2a', 2);
    p.line(14, 18, 24, 26, '#3a7a2a', 2);
    p.line(24, 26, 30, 14, '#3a7a2a', 2);
    p.ellipse(10, 14, 6, 4, '#2a6a1e');
    p.ellipse(22, 10, 6, 4, '#3a8a2a');
    p.ellipse(28, 22, 5, 3, '#2a6a1e');
    p.ball(16, 8, 3, 3, '#c08ae8');
    p.ball(16, 8, 2, 2, '#e8d0f8');
    p.px(16, 5, '#eef4e0');
    if (ready) {
      for (let i = 0; i < 2; i++) {
        const fx = 12 + i * 12;
        const fy = 28;
        p.ball(fx, fy, 4, 4, '#d8b25a');
        p.ball(fx, fy - 1, 3, 3, '#f0d890');
        p.px(fx, fy - 5, '#8a5a2a');
      }
    }
    p.px(16.5, 7.5, '#eef4e0'); p.px(15.5, 8.5, '#d8b8f0'); // tua hoa lac tien
    if (ready) { p.px(12.5, 27.5, '#f0d890'); p.px(24.5, 27.5, '#f0d890'); } // dom vo chanh day
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawBambooGrove(ctx: Ctx, x: number, y: number, shoots: number) {
  const Z = 5.6;
  const b = bake('bamboo|' + shoots, 224, 320, 112, 286, (p) => {
    p.zoom(Z);
    const xs = [10, 16, 22, 28, 34];
    const leans = [-2, 0, 1, -1, 2];
    for (let i = 0; i < xs.length; i++) {
      const sx = xs[i];
      p.line(sx, 50, sx + leans[i], 12, '#3a8a2a', 2);
      p.line(sx, 50, sx + leans[i], 12, '#7ac85a', 1);
      p.px(sx, 42, '#2a6a1e');
      p.px(sx, 32, '#2a6a1e');
      p.px(sx, 22, '#2a6a1e');
    }
    p.ellipse(12, 10, 8, 4, '#2a6a1e');
    p.ellipse(28, 8, 9, 4, '#3a8a2a');
    p.dither(4, 4, 32, 8, '#1e4a16', 4); // G2 S3: dither thua
    for (let i = 0; i < shoots; i++) {
      const fx = 12 + i * 10;
      p.line(fx, 50, fx, 40, '#e8dcc0', 3);
      p.ball(fx, 39, 3, 3, '#c8b890');
      p.px(fx - 2, 41, '#8a7a4a');
      p.px(fx + 2, 41, '#8a7a4a');
    }
    p.px(10.5, 36.5, '#1e4a16'); p.px(22.5, 26.5, '#1e4a16'); // mat tre
    p.line(12, 10.5, 18, 8.5, '#1e4a16'); // gan la tre
    if (shoots > 0) { p.px(12.5, 38.5, '#e8dcc0'); p.px(22.5, 38.5, '#e8dcc0'); } // bao mang tre
    // Pha 2b: mat tre 1 don vi tren tung cay, gan la, bao mang, goc
    // tre chat, la rung duoi goc.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (let i = 0; i < xs.length; i++) {
      for (const yy of [18, 28, 38, 46]) p.rect(B(xs[i]) - 3, B(yy), 7, 1, '#2a6a1e'); // mat tre tren than
      p.rect(B(xs[i]) + 1, B(14), 1, 2, '#7ac85a'); // gan la tren than
    }
    p.rect(B(12), B(40), 2, 1, '#e8dcc0'); // bao mang tre them
    p.rect(B(22), B(40), 2, 1, '#e8dcc0');
    p.rect(B(8), B(50), 3, 2, '#c8b890'); // goc tre chat
    p.rect(B(8), B(50), 3, 1, '#8a7a4a');
    p.rect(B(30), B(50), 3, 2, '#c8b890');
    p.rect(B(30), B(50), 3, 1, '#8a7a4a');
    for (let k = 0; k < 5; k++) p.rect(B(6 + k * 6), B(51), 2, 1, '#3a8a2a'); // la rung duoi goc
  });
  blit(ctx, b, x, y, false, 0.9714);
}

export function drawPumpkin(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake('pumpkin|' + (growing ? 1 : 0) + '|' + (ready ? 1 : 0), 72, 72, 36, 70, (p) => {
    p.zoom(2);
    if (!growing) {
      bareMound(p, 18, 32);
      return;
    }
    p.line(4, 34, 32, 34, '#3a8a2a', 2);
    p.line(8, 34, 12, 20, '#3a8a2a', 2);
    p.line(28, 34, 24, 20, '#3a8a2a', 2);
    leafDots(p, 4, 6, 28, 10, 300, '#2a6a1e', '#3a7a2a', 16); // G2 A250: dom la thua thay tam caro tren gian
    p.ellipse(12, 12, 6, 4, '#2a6a1e');
    p.ellipse(24, 10, 6, 4, '#2a6a1e');
    if (ready) {
      p.ball(13, 26, 6, 5, '#e88010');
      p.ball(13, 24, 5, 4, '#f0a020');
      p.px(13, 20, '#f8c060');
      p.px(8, 25, '#b86008');
      p.px(18, 25, '#b86008');
      p.ball(25, 28, 5, 4, '#e88010');
      p.ball(25, 26, 4, 3, '#f0a020');
      p.px(25, 22, '#f8c060');
    } else {
      p.ball(16, 28, 3, 3, '#7aa83a');
      p.px(14, 27, '#5a8a2a');
      p.px(18, 27, '#5a8a2a');
    }
    p.line(10, 20.5, 12, 14.5, '#1e4a16'); // gan la bi
    if (ready) { p.rect(13, 21.5, 0.5, 9, '#c86808'); p.rect(25, 24.5, 0.5, 7, '#c86808'); p.px(13.5, 23.5, '#f8c060'); } // ranh qua bi
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSedgeBed(ctx: Ctx, x: number, y: number, bundles: number) {
  const b = bake('sedge|' + bundles, 80, 68, 40, 66, (p) => {
    p.zoom(2);
    for (let i = 0; i < 7; i++) {
      const tx = 4 + i * 5;
      const th = 12 + ((i * 7) % 10);
      p.line(tx, 32, tx + (i % 2 ? 2 : -2), 32 - th, '#4a9a5a', 2);
      p.line(tx + 1, 32, tx + 1 + (i % 2 ? 2 : -2), 32 - th + 3, '#7ac88a', 1);
    }
    p.dither(3, 28, 34, 4, '#2a6a3a', 4); // G2 S3: dither thua;
    if (bundles > 0) {
      p.rect(26, 26, 10, 4, '#c8b060');
      p.rect(26, 24, 10, 2, '#e8d080');
      p.px(28, 27, '#8a7a3a');
      p.px(33, 27, '#8a7a3a');
    }
    p.px(4.5, 18.5, '#c8b060'); p.px(34.5, 16.5, '#c8b060'); // bong co lac
    p.rect(20, 14.5, 0.5, 18, '#2a6a3a'); // gan la lac
    if (bundles > 0) { p.px(28.5, 25.5, '#e8d080'); p.px(33.5, 25.5, '#e8d080'); } // day buoc bo lac
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCustardApple(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`custard|${growing ? 1 : 0}|${ready ? 1 : 0}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // thân mảnh, tán tròn xanh nhạt, quả mãng cầu sần treo dưới tán
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 14, 5, '#3a6628'); // G2 S4: tan xoe ngang thap
    p.ellipse(15, 13, 11, 4, '#4a8a3a');
    if (ready) {
      for (let i = 0; i < 2; i++) {
        const fx = 11 + i * 8;
        const fy = 26 + (i % 2) * 3;
        p.ball(fx, fy, 4, 4, '#c8d890');
        p.ball(fx, fy - 1, 3, 3, '#e0e8b0');
        p.px(fx - 2, fy - 2, '#8aa860');
        p.px(fx + 2, fy - 2, '#8aa860');
        p.px(fx, fy + 2, '#8aa860');
        p.px(fx - 3, fy + 1, '#8aa860');
        p.px(fx + 3, fy + 1, '#8aa860');
      }
    }
    p.px(15, 8.5, '#6ab84a'); // la non mang cau
    if (ready) { p.px(11.5, 25.5, '#e0e8b0'); p.px(19.5, 28.5, '#e0e8b0'); p.px(10.5, 28.5, '#8aa860'); } // vay mang cau
    // Pha 2a: tan 3 cum + van than + re noi + qua mang cau co diem sang + la roi duoi goc
    treeCrown(p, 3.2, 15, 14, 14, 6, '#2e5228', '#4a8a3a', '#6ab84a', 2);
    treeTrunk(p, 3.2, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, ready ? [0, 1].map((i) => ({ x: 11 + i * 8, y: 26 + (i % 2) * 3, r: 4, base: '#c8d890', hi: '#e0e8b0' })) : []);
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#3a6628' }, { x: 22, y: 39, c: '#c8d890' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawCashew(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`cashew|${growing ? 1 : 0}|${ready ? 1 : 0}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // thân nâu, tán xanh thẫm, quả điều đỏ vàng treo dưới tán, hạt điều cong phía dưới quả
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(12, 14, 10, 6, '#2a5a1e'); // G2 S4: tang 2 tang la (lech trai/phai)
    p.ellipse(18, 10, 9, 5, '#3a7a2a');
    p.ellipse(15, 19, 7, 3, '#2a5a1e'); // tang duoi
    if (ready) {
      for (let i = 0; i < 2; i++) {
        const fx = 11 + i * 8;
        const fy = 26 + (i % 2) * 3;
        p.ball(fx, fy, 4, 4, i % 2 ? '#e8c832' : '#e8503a');
        p.ball(fx, fy - 1, 3, 3, i % 2 ? '#f0d860' : '#f07050');
        p.ball(fx, fy + 4, 2, 2, '#8a6a3a');
        p.px(fx - 1, fy + 5, '#5a3a1e');
      }
    }
    p.rect(14.5, 24.5, 0.5, 13, '#3a2410'); // van vo dieu
    if (ready) { p.px(11.5, 25.5, '#f0d860'); p.px(19.5, 28.5, '#f07050'); p.px(11, 31.5, '#5a3a1e'); } // hat dieu cong
    // Pha 2a: tan 3 cum + van than + re noi + qua + hat dieu co diem sang + la roi duoi goc
    treeCrown(p, 6.4, 15, 13, 12, 8, '#1e4a16', '#3a7a2a', '#6ab84a', 1);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, ready ? [0, 1].flatMap((i) => [
      { x: 11 + i * 8, y: 26 + (i % 2) * 3, r: 4, base: i % 2 ? '#e8c832' : '#e8503a', hi: i % 2 ? '#f0d860' : '#f07050' },
      { x: 11 + i * 8, y: 30 + (i % 2) * 3, r: 2, base: '#8a6a3a', hi: i % 2 ? '#f0d860' : '#f07050' },
    ]) : []);
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#2a5a1e' }, { x: 22, y: 39, c: '#e8503a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawLoofah(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`loofah|${growing ? 1 : 0}|${ready ? 1 : 0}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // giàn mướp: dây leo xoắn, lá to xòe, quả mướp dài xanh treo lủng lẳng
    p.line(15, 38, 15, 22, '#3a6628', 2);
    p.line(8, 30, 22, 28, '#3a6628', 2);
    p.ellipse(9, 16, 7, 5, '#4a8a3a');
    p.ellipse(21, 14, 7, 5, '#3a7a2a');
    p.ellipse(15, 10, 6, 4, '#5a9a4a');
    if (ready) {
      for (let i = 0; i < 2; i++) {
        const fx = 11 + i * 8;
        p.line(fx, 24, fx, 30, '#7ac85a', 1);
        p.ellipse(fx, 33, 2, 4, '#8ad86a');
        p.ellipse(fx, 32, 1, 3, '#a8e88a');
        p.px(fx - 1, 30, '#5a9a4a');
        p.px(fx + 1, 34, '#5a9a4a');
      }
    }
    p.line(15, 22.5, 19, 19.5, '#2e5228'); // tua cuon muop
    if (ready) { p.px(11.5, 32.5, '#a8e88a'); p.px(19.5, 32.5, '#a8e88a'); p.rect(11, 24.5, 0.5, 5, '#5a9a4a'); } // soc muop
    // Pha 2a: tan la 3 cum + qua muop co diem sang + la roi duoi goc (day leo mong, khong van than)
    treeCrown(p, 3.2, 15, 13, 12, 7, '#2e5228', '#5a9a4a', '#7ac85a', 6);
    treeFruits(p, 3.2, ready ? [0, 1].map((i) => ({ x: 11 + i * 8, y: 33, r: 2, hi: '#a8e88a' })) : []);
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#4a8a3a' }, { x: 22, y: 39, c: '#8ad86a' }]);
  });
  blit(ctx, b, x, y, false, 0.625);
}

export function drawOkra(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`okra|${growing ? 1 : 0}|${ready ? 1 : 0}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // dây đậu bắp: thân thẳng, lá xẻ thùy, hoa vàng, quả non xanh thon dài
    p.line(15, 38, 15, 18, '#3a6628', 2);
    p.ellipse(10, 20, 6, 4, '#4a8a3a');
    p.ellipse(20, 16, 6, 4, '#3a7a2a');
    p.ellipse(15, 12, 5, 4, '#5a9a4a');
    p.ball(18, 10, 2, 2, '#f0d050');
    p.px(17, 9, '#f8e080');
    if (ready) {
      for (let i = 0; i < 2; i++) {
        const fx = 12 + i * 7;
        p.line(fx, 24, fx, 29, '#7ac85a', 1);
        p.ellipse(fx, 33, 2, 5, '#8ad86a');
        p.ellipse(fx, 32, 1, 4, '#a8e88a');
        p.px(fx - 1, 30, '#5a9a4a');
        p.px(fx + 1, 35, '#5a9a4a');
      }
    }
    p.px(18.5, 9.5, '#f8e080'); // nhuy hoa vang dau bap
    if (ready) { p.px(12.5, 32.5, '#a8e88a'); p.px(19.5, 32.5, '#a8e88a'); p.rect(12, 24.5, 0.5, 5, '#5a9a4a'); } // soc dau bap
    // Pha 2a: tan la 3 cum + qua dau bap co diem sang + la roi duoi goc
    treeCrown(p, 3.2, 15, 14, 11, 6, '#2e5228', '#5a9a4a', '#7ac85a', 7);
    treeFruits(p, 3.2, ready ? [0, 1].map((i) => ({ x: 12 + i * 7, y: 33, r: 2, hi: '#a8e88a' })) : []);
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#4a8a3a' }, { x: 22, y: 39, c: '#f0d050' }]);
  });
  blit(ctx, b, x, y, false, 0.625);
}

export function drawBitterGourd(ctx: Ctx, x: number, y: number, growing: boolean, ready: boolean) {
  const b = bake(`bittergourd|${growing ? 1 : 0}|${ready ? 1 : 0}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // dây khổ qua: dây leo xoắn, lá xẻ thùy, hoa vàng, quả xanh sần sùi treo lủng lẳng
    p.line(15, 38, 13, 20, '#3a6628', 2);
    p.line(13, 30, 20, 24, '#3a6628', 1);
    p.ellipse(10, 20, 6, 4, '#4a8a3a');
    p.ellipse(20, 16, 6, 4, '#3a7a2a');
    p.ellipse(15, 12, 5, 4, '#5a9a4a');
    p.ball(19, 10, 2, 2, '#f0d050');
    p.px(18, 9, '#f8e080');
    if (ready) {
      for (let i = 0; i < 2; i++) {
        const fx = 11 + i * 8;
        p.line(fx, 24, fx, 27, '#7ac85a', 1);
        p.ellipse(fx, 32, 3, 5, '#5aa848');
        p.ellipse(fx, 31, 2, 4, '#7ac85a');
        p.px(fx - 2, 29, '#4a8a3a');
        p.px(fx + 2, 34, '#4a8a3a');
        p.px(fx, 36, '#4a8a3a');
      }
    }
    p.px(19.5, 9.5, '#f8e080'); // nhuy hoa kho qua
    if (ready) { p.px(11.5, 31.5, '#7ac85a'); p.px(19.5, 31.5, '#7ac85a'); p.px(11, 35.5, '#4a8a3a'); } // u kho qua
    // Pha 2a: tan la 3 cum + qua kho qua co diem sang + u san + la roi duoi goc
    treeCrown(p, 3.2, 15, 14, 11, 6, '#2e5228', '#5a9a4a', '#7ac85a', 8);
    treeFruits(p, 3.2, ready ? [0, 1].map((i) => ({ x: 11 + i * 8, y: 32, r: 3, hi: '#7ac85a' })) : []);
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#4a8a3a' }, { x: 22, y: 39, c: '#5aa848' }]);
    if (ready) {
      const B = (v: number) => Math.round(v * 3.2);
      p.zoom(1);
      for (let i = 0; i < 2; i++) {
        const fx = 11 + i * 8;
        p.rect(B(fx) - 2, B(30), 1, 1, '#4a8a3a');
        p.rect(B(fx) + 2, B(34), 1, 1, '#4a8a3a');
      }
    }
  });
  blit(ctx, b, x, y, false, 0.625);
}

export function drawDragonFruit(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`dragon|${growing ? 1 : 0}|${fruits}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // trụ xương rồng xanh leo cột, cành ba cạnh vươn ra, quả thanh long hồng vảy xanh
    p.line(15, 38, 15, 22, '#4a6a3a', 4);
    p.ellipse(15, 20, 10, 4, '#3a7a2a');
    p.line(15, 24, 8, 16, '#3a7a2a', 2);
    p.line(15, 24, 22, 16, '#3a7a2a', 2);
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      const fy = 28 + (i % 2) * 2;
      p.ball(fx, fy, 4, 4, '#e84a7a');
      p.ball(fx, fy - 1, 3, 3, '#f0709a');
      p.px(fx - 3, fy - 2, '#7ac85a');
      p.px(fx + 3, fy - 2, '#7ac85a');
      p.px(fx, fy - 4, '#7ac85a');
      p.px(fx - 2, fy + 3, '#7ac85a');
      p.px(fx + 2, fy + 3, '#7ac85a');
    }
    p.px(15.5, 30.5, '#6aa84a'); p.px(14.5, 34.5, '#6aa84a'); // gai xuong rong
    if (fruits > 0) { p.px(11.5, 27.5, '#f0709a'); p.px(19.5, 29.5, '#f0709a'); p.px(10.5, 30.5, '#7ac85a'); } // vay thanh long
    // Pha 2a: ngon xuong rong 3 cum + van tru + qua thanh long co diem sang + la roi duoi goc
    treeCrown(p, 3.2, 15, 20, 10, 4, '#2e5228', '#3a7a2a', '#6aa84a', 3);
    treeTrunk(p, 3.2, 15, 22, 38, '#2e5228', '#6aa84a');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 28 + (i % 2) * 2, r: 4, base: '#e84a7a', hi: '#f0709a' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#3a7a2a' }, { x: 22, y: 39, c: '#e84a7a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawSapodilla(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`sapodilla|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // tán dày xanh đậm, lá bóng xếp vòng, quả hồng xiêm nâu tròn treo dưới tán
    p.line(15, 38, 15, 20, '#4a3218', 3);
    p.ellipse(15, 16, 13, 7, '#2a5a1e');
    p.ellipse(15, 12, 9, 5, '#3a7a2a');
    p.px(10, 12, '#6aa84a');
    p.px(20, 10, '#6aa84a');
    p.px(15, 8, '#6aa84a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      const fy = 27 + (i % 2) * 2;
      p.ball(fx, fy, 4, 4, '#8a6a3a');
      p.ball(fx, fy - 1, 3, 3, '#a8884a');
      p.px(fx - 2, fy - 2, '#5a3a1e');
      p.px(fx + 2, fy - 2, '#5a3a1e');
      p.px(fx, fy + 3, '#5a3a1e');
    }
    p.px(15, 8.5, '#6aa84a'); // la non hong xiem
    if (fruits > 0) { p.px(11.5, 26.5, '#a8884a'); p.px(19.5, 28.5, '#a8884a'); p.px(11, 30.5, '#5a3a1e'); } // dom vo
    // Pha 2a: tan 3 cum + van than + re noi + qua hong xiem co diem sang + la roi duoi goc
    treeCrown(p, 6.4, 15, 14, 13, 8, '#1e4a16', '#3a7a2a', '#6aa84a', 0);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27 + (i % 2) * 2, r: 4, base: '#8a6a3a', hi: '#a8884a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#2a5a1e' }, { x: 22, y: 39, c: '#8a6a3a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawBonBon(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`bonbon|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // tán tròn xanh sáng, chùm bòn bon vàng nâu treo thành chùm dài
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 13, 7, '#3a7a2a');
    p.ellipse(15, 12, 9, 5, '#4a9a3a');
    p.px(10, 12, '#7ac85a');
    p.px(20, 10, '#7ac85a');
    p.px(15, 8, '#7ac85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 20, fx, 24, '#8a6a3a', 1);
      for (let j = 0; j < 3; j++) {
        const fy = 26 + j * 3;
        p.ball(fx - 2 + (j % 2) * 3, fy, 2, 2, '#d8b060');
        p.ball(fx - 1 + (j % 2) * 2, fy, 1.5, 1.5, '#f0d090');
      }
    }
    p.px(15, 8.5, '#7ac85a'); // la non bon bon
    if (fruits > 0) { p.px(11.5, 26.5, '#f0d090'); p.px(19.5, 29.5, '#f0d090'); p.rect(11, 20.5, 0.5, 3, '#8a6a3a'); } // cuong chum
    // Pha 2a: tan 3 cum + van than + re noi + chum bon bon co diem sang + qua roi duoi goc
    treeCrown(p, 6.4, 15, 14, 13, 8, '#2a5a1e', '#4a9a3a', '#7ac85a', 1);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8 - 2, y: 26, r: 2, base: '#d8b060', hi: '#f0d090' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#3a7a2a' }, { x: 22, y: 39, c: '#d8b060' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawMangosteen(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`mangosteen|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // tán dày xanh đậm, quả măng cụt vỏ tím thẫm, đài hoa xanh trên đầu quả
    p.line(15, 38, 15, 20, '#4a2a18', 3);
    p.ellipse(15, 16, 13, 7, '#2a5a1e');
    p.ellipse(15, 12, 9, 5, '#3a7a2a');
    p.px(10, 12, '#6aa84a');
    p.px(20, 10, '#6aa84a');
    p.px(15, 8, '#6aa84a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      const fy = 27 + (i % 2) * 2;
      p.ball(fx, fy, 4, 5, '#5a2a5a');
      p.ball(fx, fy - 1, 3, 4, '#7a3a7a');
      p.px(fx - 2, fy - 2, '#3a1a3a');
      p.px(fx + 2, fy - 2, '#3a1a3a');
      p.px(fx, fy - 4, '#4a8a3a');
      p.px(fx - 1, fy - 4, '#4a8a3a');
      p.px(fx + 1, fy - 4, '#4a8a3a');
    }
    p.px(15, 8.5, '#6aa84a'); // la non mang cut
    if (fruits > 0) { p.px(11.5, 26.5, '#7a3a7a'); p.px(19.5, 28.5, '#7a3a7a'); p.px(11, 23.5, '#4a8a3a'); } // dai hoa xanh
    // Pha 2a: tan 3 cum + van than + re noi + qua mang cut co diem sang + la roi duoi goc
    treeCrown(p, 6.4, 15, 14, 13, 8, '#1e4a16', '#3a7a2a', '#6aa84a', 2);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27 + (i % 2) * 2, r: 4, ry: 5, base: '#5a2a5a', hi: '#7a3a7a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#2a5a1e' }, { x: 22, y: 39, c: '#5a2a5a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawLeKiMa(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`lekima|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // tán dày xanh đậm, quả trứng gà vàng cam hình trứng treo dưới tán
    p.line(15, 38, 15, 20, '#4a3218', 3);
    p.ellipse(15, 16, 13, 7, '#2a5a1e');
    p.ellipse(15, 12, 9, 5, '#3a7a2a');
    p.px(10, 12, '#6aa84a');
    p.px(20, 10, '#6aa84a');
    p.px(15, 8, '#6aa84a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      const fy = 27 + (i % 2) * 2;
      p.ball(fx, fy, 4, 5, '#e8a83a');
      p.ball(fx, fy - 1, 3, 4, '#f0c060');
      p.px(fx - 2, fy - 2, '#a87020');
      p.px(fx + 2, fy - 2, '#a87020');
      p.px(fx, fy + 4, '#a87020');
    }
    p.px(15, 8.5, '#6aa84a'); // la non le ki ma
    if (fruits > 0) { p.px(11.5, 26.5, '#f0c060'); p.px(19.5, 28.5, '#f0c060'); p.px(11, 30.5, '#a87020'); } // dom vo
    // Pha 2a: tan 3 cum + van than + re noi + qua le ki ma co diem sang + la roi duoi goc
    treeCrown(p, 6.4, 15, 14, 13, 8, '#1e4a16', '#3a7a2a', '#6aa84a', 3);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27 + (i % 2) * 2, r: 4, ry: 5, base: '#e8a83a', hi: '#f0c060' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#2a5a1e' }, { x: 22, y: 39, c: '#e8a83a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawAvocado(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`avocado|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cây bơ: tán tròn xanh đậm, quả bơ hình lê xanh sẫm treo lủng lẳng
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 13, 7, '#2a5a1e');
    p.ellipse(15, 12, 9, 5, '#3a7a2a');
    p.px(10, 12, '#5a9a3a');
    p.px(20, 10, '#5a9a3a');
    p.px(15, 8, '#5a9a3a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 20, fx, 24, '#8a6a3a', 1);
      p.ellipse(fx, 27, 3, 4, '#4a6a2a');
      p.ellipse(fx, 26, 2, 3, '#6a8a3a');
      p.px(fx, 24, '#8ac85a');
    }
    p.px(15, 8.5, '#5a9a3a'); // la non bo
    if (fruits > 0) { p.px(11.5, 26.5, '#6a8a3a'); p.px(19.5, 26.5, '#6a8a3a'); p.rect(11, 20.5, 0.5, 3, '#8a6a3a'); } // cuong bo
    // Pha 2a: tan 3 cum + van than + re noi + qua bo co diem sang + cuong + la roi duoi goc
    treeCrown(p, 6.4, 15, 14, 13, 8, '#1e4a14', '#3a7a2a', '#5a9a3a', 4);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27, r: 3, hi: '#6a8a3a', stem: '#8a6a3a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#2a5a1e' }, { x: 22, y: 39, c: '#4a6a2a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawLychee(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`lychee|${growing ? 1 : 0}|${fruits}`, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cây vải: tán tròn xanh sáng, chùm quả vải đỏ hồng sần sùi treo thành chùm
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 13, 7, '#3a7a24');
    p.ellipse(15, 12, 9, 5, '#4a9a34');
    p.px(10, 12, '#6ac84a');
    p.px(20, 10, '#6ac84a');
    p.px(15, 8, '#6ac84a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 20, fx, 24, '#8a6a3a', 1);
      p.ellipse(fx, 27, 3, 4, '#d84a5a');
      p.ellipse(fx, 26, 2, 3, '#e85a6a');
      p.px(fx, 24, '#f08a9a');
      p.px(fx + 1, 28, '#b83848');
    }
    p.px(15, 8.5, '#6ac84a'); // la non vai
    if (fruits > 0) { p.px(11.5, 26.5, '#e85a6a'); p.px(19.5, 26.5, '#e85a6a'); p.px(10.5, 29.5, '#b83848'); } // vay vai
    // Pha 2a: tan 3 cum + van than + re noi + qua vai co diem sang + cuong + la roi duoi goc
    treeCrown(p, 6.4, 15, 14, 13, 8, '#2a5a18', '#4a9a34', '#6ac84a', 5);
    treeTrunk(p, 6.4, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27, r: 3, hi: '#e85a6a', stem: '#8a6a3a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#3a7a24' }, { x: 22, y: 39, c: '#d84a5a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawCamSanh(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`camsanh|${growing ? 1 : 0}|${fruits}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay cam sanh: tan tron xanh dam, qua to vo xanh san treo thanh chum
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 13, 7, '#2a6a24');
    p.ellipse(15, 12, 9, 5, '#3a8a34');
    p.px(10, 12, '#5ac85a');
    p.px(20, 10, '#5ac85a');
    p.px(15, 8, '#5ac85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 20, fx, 24, '#8a6a3a', 1);
      p.ellipse(fx, 27, 4, 4, '#4a8a2a');
      p.ellipse(fx, 26, 3, 3, '#6aaa3a');
      p.px(fx, 24, '#8ac85a');
      p.px(fx + 1, 29, '#3a6a1a');
    }
    p.px(15, 8.5, '#5ac85a'); // la non cam sanh
    if (fruits > 0) { p.px(11.5, 26.5, '#6aaa3a'); p.px(19.5, 26.5, '#6aaa3a'); p.px(10.5, 29.5, '#3a6a1a'); } // dom vo cam
    // Pha 2a: tan 3 cum + van than + re noi + qua cam sanh co diem sang + cuong + la roi duoi goc
    treeCrown(p, 3.2, 15, 14, 13, 8, '#1a4a18', '#3a8a34', '#5ac85a', 6);
    treeTrunk(p, 3.2, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27, r: 4, hi: '#6aaa3a', stem: '#8a6a3a' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#2a6a24' }, { x: 22, y: 39, c: '#4a8a2a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawQuytDuong(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`quytduong|${growing ? 1 : 0}|${fruits}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay quyt duong: tan tron xanh sang, qua quyt vang cam nho treo thanh chum
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 13, 7, '#2a7a24');
    p.ellipse(15, 12, 9, 5, '#4a9a34');
    p.px(10, 12, '#6ad85a');
    p.px(20, 10, '#6ad85a');
    p.px(15, 8, '#6ad85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 20, fx, 24, '#8a6a3a', 1);
      p.ellipse(fx, 27, 3, 3, '#e8a020');
      p.ellipse(fx, 26, 2, 2, '#f0c030');
      p.px(fx, 24, '#f8d850');
      p.px(fx + 1, 29, '#a86a10');
    }
    p.px(15, 8.5, '#6ad85a'); // la non quyt
    if (fruits > 0) { p.px(11.5, 26.5, '#f0c030'); p.px(19.5, 26.5, '#f0c030'); p.px(10.5, 29.5, '#a86a10'); } // dom vo quyt
    // Pha 2a: tan 3 cum + van than + re noi + qua quyt co diem sang + cuong + la roi duoi goc
    treeCrown(p, 3.2, 15, 14, 13, 8, '#1a5a18', '#4a9a34', '#6ad85a', 7);
    treeTrunk(p, 3.2, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 27, r: 3, hi: '#f0c030', stem: '#8a6a3a' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#2a7a24' }, { x: 22, y: 39, c: '#e8a020' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawMan(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake(`man|${growing ? 1 : 0}|${fruits}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay man An Phuoc: tan tron xanh dam, qua man do hong treo thanh chum
    p.line(15, 38, 15, 20, '#5a3a1e', 3);
    p.ellipse(15, 16, 13, 7, '#2a6a24');
    p.ellipse(15, 12, 9, 5, '#3a8a34');
    p.px(10, 12, '#5ac84a');
    p.px(20, 10, '#5ac84a');
    p.px(15, 8, '#5ac84a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 20, fx, 23, '#4a7a2a', 1);
      p.ellipse(fx, 26, 3, 3, '#e84a6a');
      p.ellipse(fx, 25, 2, 2, '#f07a9a');
      p.px(fx, 23, '#f8b0c0');
      p.px(fx + 1, 28, '#a82a4a');
    }
    p.px(15, 8.5, '#5ac84a'); // la non man
    if (fruits > 0) { p.px(11.5, 25.5, '#f07a9a'); p.px(19.5, 25.5, '#f07a9a'); p.px(10.5, 28.5, '#a82a4a'); } // dom vo man
    // Pha 2a: tan 3 cum + van than + re noi + qua man co diem sang + cuong + la roi duoi goc
    treeCrown(p, 3.2, 15, 14, 13, 8, '#1a4a18', '#3a8a34', '#5ac84a', 8);
    treeTrunk(p, 3.2, 15, 20, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 26, r: 3, hi: '#f07a9a', stem: '#4a7a2a' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#2a6a24' }, { x: 22, y: 39, c: '#e84a6a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawTrungCa(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('trungca|' + (growing ? 1 : 0) + '|' + fruits, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay trung ca: than cao gầy, tan tron xanh sang, chum qua do nho li ti
    p.line(15, 38, 15, 18, '#6a4a2a', 3);
    p.line(13, 30, 10, 24, '#6a4a2a', 2);
    p.line(17, 32, 20, 26, '#6a4a2a', 2);
    p.ellipse(15, 14, 12, 7, '#3a8a34');
    p.ellipse(15, 10, 8, 5, '#5ac84a');
    p.px(9, 11, '#7ae85a');
    p.px(21, 9, '#7ae85a');
    p.px(15, 7, '#7ae85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 10 + i * 10;
      p.line(fx, 18, fx, 21, '#4a7a2a', 1);
      for (let j = 0; j < 4; j++) {
        p.px(fx - 2 + j * 2, 23 + (j % 2), '#e84a4a');
        p.px(fx - 1 + j * 2, 25 - (j % 2), '#c82a2a');
      }
      p.px(fx, 22, '#f88a8a');
    }
    p.px(15, 7.5, '#7ae85a'); // la non trung ca
    if (fruits > 0) { p.px(10.5, 22.5, '#f88a8a'); p.px(20.5, 22.5, '#f88a8a'); p.px(15.5, 24.5, '#c82a2a'); } // qua do li ti
    // Pha 2a: tan 3 cum + van than + re noi + chum qua do li ti co diem sang + la roi duoi goc
    treeCrown(p, 3.2, 15, 12, 12, 8, '#2a6a24', '#5ac84a', '#7ae85a', 9);
    treeTrunk(p, 3.2, 15, 18, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 10 + i * 10, y: 22, r: 1, hi: '#f88a8a' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#3a8a34' }, { x: 22, y: 39, c: '#e84a4a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawDauTam(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('dautam|' + (growing ? 1 : 0) + '|' + fruits, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay dau tam: than cao gay, tan tron xanh sang, chum dau tim den li ti
    p.line(15, 38, 15, 18, '#6a4a2a', 3);
    p.line(13, 30, 10, 24, '#6a4a2a', 2);
    p.line(17, 32, 20, 26, '#6a4a2a', 2);
    p.ellipse(15, 14, 12, 7, '#3a8a34');
    p.ellipse(15, 10, 8, 5, '#5ac84a');
    p.px(9, 11, '#7ae85a');
    p.px(21, 9, '#7ae85a');
    p.px(15, 7, '#7ae85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 10 + i * 10;
      p.line(fx, 18, fx, 21, '#4a7a2a', 1);
      for (let j = 0; j < 4; j++) {
        p.px(fx - 2 + j * 2, 23 + (j % 2), '#5a2a8a');
        p.px(fx - 1 + j * 2, 25 - (j % 2), '#3a1a6a');
      }
      p.px(fx, 22, '#8a5ac8');
    }
    p.px(15, 7.5, '#7ae85a'); // la non dau tam
    if (fruits > 0) { p.px(10.5, 22.5, '#8a5ac8'); p.px(20.5, 22.5, '#8a5ac8'); p.px(15.5, 24.5, '#3a1a6a'); } // dau tim den
    // Pha 2a: tan 3 cum + van than + re noi + chum dau tim co diem sang + la roi duoi goc
    treeCrown(p, 3.2, 15, 12, 12, 8, '#2a6a24', '#5ac84a', '#7ae85a', 10);
    treeTrunk(p, 3.2, 15, 18, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 10 + i * 10, y: 22, r: 1, hi: '#8a5ac8' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#3a8a34' }, { x: 22, y: 39, c: '#5a2a8a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.25 : 0.625);
}

export function drawLuu(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('luu|' + (growing ? 1 : 0) + '|' + fruits, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay luu: than cao gay, tan tron xanh sang, qua luu do to vo cung co dai hoa
    p.line(15, 38, 15, 18, '#6a4a2a', 3);
    p.line(13, 30, 10, 24, '#6a4a2a', 2);
    p.line(17, 32, 20, 26, '#6a4a2a', 2);
    p.ellipse(12, 13, 9, 6, '#3a8a34'); // G2 S4: tang 2 tang la (lech trai/phai)
    p.ellipse(18, 9, 9, 5, '#5ac84a');
    p.ellipse(15, 18, 7, 3, '#3a8a34'); // tang duoi
    p.px(9, 11, '#7ae85a');
    p.px(21, 9, '#7ae85a');
    p.px(15, 7, '#7ae85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 18, fx, 20, '#4a7a2a', 1);
      p.ball(fx, 23, 3, 3, '#c03a3a');
      p.px(fx - 1, 22, '#e85a5a');
      p.px(fx, 20, '#8a2a2a');
      p.px(fx - 1, 19, '#e85a5a');
      p.px(fx + 1, 19, '#e85a5a');
    }
    p.px(15, 7.5, '#7ae85a'); // la non luu
    if (fruits > 0) { p.px(11.5, 22.5, '#e85a5a'); p.px(19.5, 22.5, '#e85a5a'); p.px(11, 19.5, '#f0a0a0'); } // dai hoa luu
    // Pha 2a: tan 3 cum + van than + re noi + qua luu co diem sang + cuong + la roi duoi goc
    treeCrown(p, 3.2, 15, 12, 12, 8, '#2a6a24', '#5ac84a', '#7ae85a', 11);
    treeTrunk(p, 3.2, 15, 18, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 3.2, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 23, r: 3, base: '#c03a3a', hi: '#e85a5a', stem: '#4a7a2a' })));
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#3a8a34' }, { x: 22, y: 39, c: '#c03a3a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 0.9375 : 0.625);
}

export function drawSaKe(ctx: Ctx, x: number, y: number, growing: boolean, fruits: number) {
  const b = bake('sake|' + (growing ? 1 : 0) + '|' + fruits, 192, 256, 96, 250, (p) => {
    p.zoom(6.4);
    if (!growing) {
      bareMound(p, 15, 36);
      return;
    }
    // cay sa ke: than cao thang, tan to xanh dam, qua sa ke xanh vang to tron co gai nho
    p.line(15, 38, 15, 16, '#5a4028', 3);
    p.line(13, 30, 9, 24, '#5a4028', 2);
    p.line(17, 32, 21, 26, '#5a4028', 2);
    p.ellipse(15, 14, 15, 6, '#2a6a24'); // G2 S4: tan xoe ngang thap
    p.ellipse(15, 11, 11, 4, '#4a9a34');
    p.px(8, 10, '#7ac85a');
    p.px(22, 8, '#7ac85a');
    p.px(15, 6, '#7ac85a');
    for (let i = 0; i < fruits; i++) {
      const fx = 11 + i * 8;
      p.line(fx, 18, fx, 20, '#3a5a1a', 1);
      p.ball(fx, 24, 4, 4, '#7a9a3a');
      p.px(fx - 1, 22, '#a8cc5e');
      p.px(fx + 1, 25, '#5a7a2a');
      p.px(fx, 21, '#c8d87a');
      p.px(fx - 2, 24, '#8aaa4a');
      p.px(fx + 2, 23, '#8aaa4a');
    }
    p.px(15, 6.5, '#7ac85a'); // la non sa ke
    if (fruits > 0) { p.px(11.5, 23.5, '#a8cc5e'); p.px(19.5, 23.5, '#a8cc5e'); p.px(10.5, 25.5, '#5a7a2a'); } // gai sa ke
    // Pha 2a: tan 3 cum + van than + re noi + qua sa ke co diem sang + cuong + la roi duoi goc
    treeCrown(p, 6.4, 15, 13, 15, 7, '#1a4a18', '#4a9a34', '#7ac85a', 12);
    treeTrunk(p, 6.4, 15, 16, 38, '#3a2410', '#8a6a3a', '#4a3218');
    treeFruits(p, 6.4, Array.from({ length: fruits }, (_, i) => ({ x: 11 + i * 8, y: 24, r: 4, base: '#7a9a3a', hi: '#a8cc5e', stem: '#3a5a1a' })));
    treeFallen(p, 6.4, [{ x: 8, y: 39, c: '#2a6a24' }, { x: 22, y: 39, c: '#7a9a3a' }]);
  });
  blit(ctx, b, x, y, false, growing ? 1.09375 : 0.3125);
}

export function drawRauNgo(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`raungo|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi rau ngổ: thân bò sát đất, lá nhỏ hình bầu dục xanh đậm thơm mùi ngò om
    p.dither(4, 15, 18, 2, '#5a7a3a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#6a8a4a', 1);
      return;
    }
    p.line(5, 15, 21, 15, '#3a6628', 2);
    p.line(8, 13, 18, 16, '#3a6628', 1);
    for (let i = 0; i < 5; i++) {
      const lx = 7 + i * 3;
      const ly = 12 + (i % 2) * 4;
      p.ellipse(lx, ly, 2, 3, '#2a7a2a');
      p.px(lx, ly - 1, '#5ac85a');
      p.px(lx + 1, ly + 1, '#1a5a1a');
    }
    p.rect(5, 15.5, 16, 0.5, '#2a5a1e'); // gan than bo rau ngo
    if (leaves > 0) { p.px(8.5, 10.5, '#5ac85a'); p.px(16.5, 12.5, '#5ac85a'); } // la non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawRauRam(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('rauram|' + leaves, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi rau răm: thân mảnh đỏ tía, lá dài nhọn xanh đậm thơm nồng
    p.dither(4, 15, 18, 2, '#5a3a4a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#6a4a5a', 1);
      return;
    }
    p.line(5, 15, 21, 15, '#7a2a4a', 2);
    p.line(8, 13, 18, 16, '#7a2a4a', 1);
    for (let i = 0; i < 5; i++) {
      const lx = 7 + i * 3;
      const ly = 11 + (i % 2) * 4;
      p.line(lx, ly + 2, lx, ly - 2, '#2e5228', 1);
      p.px(lx, ly - 2, '#5ac85a');
      p.px(lx + 1, ly, '#1a4a1a');
    }
    p.rect(5, 15.5, 16, 0.5, '#5a1a3a'); // than do tia rau ram
    if (leaves > 0) { p.px(9.5, 9.5, '#5ac85a'); p.px(17.5, 11.5, '#5ac85a'); } // la non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawNgoGai(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`ngogai|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi ngò gai: lá dài hẹp xanh đậm có răng cưa, gân trắng nổi giữa lá, mọc sát đất
    p.dither(4, 15, 18, 2, '#3a6628', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#5a7a3a', 1);
      return;
    }
    for (let i = 0; i < 5; i++) {
      const lx = 5 + i * 4;
      const lh = 8 + (i % 3) * 2;
      p.line(lx, 16, lx, 16 - lh, '#2e5228', 2);
      p.line(lx, 16, lx, 16 - lh, '#e2ecd6', 1);
      p.px(lx - 1, 16 - lh + 2, '#4a8a34');
      p.px(lx + 1, 16 - lh + 4, '#4a8a34');
    }
    p.px(8, 8, '#7ac85a');
    p.px(18, 7, '#7ac85a');
    p.px(5.5, 12.5, '#c8e8a8'); p.px(21.5, 10.5, '#c8e8a8'); // gai mep la ngo gai
    if (leaves > 0) { p.px(12.5, 6.5, '#7ac85a'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawHe(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`he|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi hẹ: lá dài mảnh xanh tươi mọc thành túm đứng, đầu lá hơi rủ xuống
    p.dither(4, 15, 18, 2, '#3a6628', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#5a7a3a', 1);
      return;
    }
    for (let i = 0; i < 7; i++) {
      const lx = 4 + i * 3;
      const lh = 9 + (i % 3) * 2;
      const lean = (i - 3) * 0.6;
      p.line(lx, 16, Math.round(lx + lean), 16 - lh, '#2a8a3a', 1);
      p.px(Math.round(lx + lean), 16 - lh, '#7ac85a');
    }
    p.px(7, 9, '#a8e88a');
    p.px(19, 8, '#a8e88a');
    p.px(6.5, 7.5, '#c8f0a0'); p.px(20.5, 6.5, '#c8f0a0'); // dau la he ru
    if (leaves > 0) { p.px(13.5, 5.5, '#a8e88a'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawDiepCa(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake('diepca|' + leaves, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi diếp cá: lá hình tim xanh đậm, gân lá nhạt, mọc sát đất thành bụi thấp
    p.dither(4, 15, 18, 2, '#4a6a3a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#6a8a4a', 1);
      return;
    }
    p.line(5, 15, 21, 15, '#2e5228', 2);
    for (let i = 0; i < 5; i++) {
      const lx = 6 + i * 4;
      const ly = 12 - (i % 2) * 3;
      p.ellipse(lx, ly, 3, 4, '#2a7a2a');
      p.ellipse(lx, ly, 2, 2, '#3a9a3a');
      p.line(lx, ly - 3, lx, ly + 3, '#7ac87a', 1);
      p.px(lx, ly, '#8ae88a');
    }
    p.rect(6, 8.5, 0.5, 4, '#7ac87a'); p.rect(18, 6.5, 0.5, 4, '#7ac87a'); // gan la diep ca
    if (leaves > 0) { p.px(10.5, 8.5, '#8ae88a'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawPennywort(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`pennywort|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi rau má: lá tròn như đồng xu xanh mướt mọc sát đất
    p.dither(4, 15, 18, 2, '#5a7a3a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#6a8a4a', 1);
      return;
    }
    for (let i = 0; i < 5; i++) {
      const lx = 5 + i * 4;
      const ly = 12 - (i % 2) * 3;
      p.ellipse(lx, ly, 4, 3, '#4a9a3a');
      p.ellipse(lx, ly, 2, 2, '#6ac85a');
      p.px(lx, ly, '#8ae88a');
    }
    p.px(5, 12.5, '#8ae88a'); p.px(21, 10.5, '#8ae88a'); // gan toa la ma
    if (leaves > 0) { p.px(13.5, 9.5, '#a8f0a0'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawLaGiang(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`lagiang|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bụi lá giang: lá dài hình trứng xanh đậm mọc thành bụi thấp, nấu canh chua
    p.dither(4, 15, 18, 2, '#4a6a2a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#5a7a3a', 1);
      return;
    }
    for (let i = 0; i < 5; i++) {
      const lx = 5 + i * 4;
      const ly = 12 - (i % 2) * 3;
      p.ellipse(lx, ly, 3, 5, '#2a6a24');
      p.ellipse(lx, ly, 2, 3, '#3a8a34');
      p.px(lx, ly, '#5ac85a');
    }
    p.rect(5, 8.5, 0.5, 4, '#5ac85a'); p.rect(21, 6.5, 0.5, 4, '#5ac85a'); // gan la giang
    if (leaves > 0) { p.px(13.5, 9.5, '#7ae88a'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawGinger(ctx: Ctx, x: number, y: number, plantedDay: number, ready: boolean) {
  const b = bake('ginger|' + (plantedDay < 0 ? 0 : ready ? 2 : 1), 60, 48, 30, 46, (p) => {
    p.zoom(2);
    p.dither(4, 17, 22, 4, '#7a5a34', 2);
    p.dither(6, 19, 18, 2, '#5a3a1e', 2);
    if (plantedDay < 0) {
      p.line(6, 17, 24, 17, '#4a3218', 1);
      return;
    }
    // cây gừng: lá dài hẹp xanh đậm, củ gừng vàng nhạt lồi lên khi chín
    p.ellipse(8, 10, 4, 5, '#2a6a1e');
    p.ellipse(15, 9, 4, 6, '#3a7a2a');
    p.ellipse(22, 11, 4, 5, '#2a6a1e');
    p.line(8, 8, 8, 16, '#4a9a3a', 1);
    p.line(15, 7, 15, 17, '#4a9a3a', 1);
    p.line(22, 9, 22, 17, '#4a9a3a', 1);
    if (ready) {
      p.ball(9, 19, 3, 2, '#e8c860');
      p.ball(16, 20, 3, 2, '#d8b850');
      p.ball(23, 19, 3, 2, '#e8c860');
      p.fx(9, 18, 1, 1, '#f0d880');
    }
    p.rect(15, 5.5, 0.5, 2, '#5a9a3a'); // la non giua gung
    if (ready) { p.px(9.5, 18.5, '#f0d880'); p.px(16.5, 19.5, '#f0d880'); p.px(23.5, 18.5, '#f0d880'); } // mat cat cu gung
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawHungQue(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`hungque|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bui hung que: la nho xanh tim than, mui thom nong, nuong ca
    p.dither(4, 15, 18, 2, '#4a5a2a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#5a6a3a', 1);
      return;
    }
    for (let i = 0; i < 5; i++) {
      const lx = 5 + i * 4;
      const ly = 12 - (i % 2) * 3;
      p.ellipse(lx, ly, 2, 4, '#3a5a2a');
      p.ellipse(lx, ly, 1, 3, '#5a8a4a');
      p.px(lx, ly - 1, '#7aaa5a');
      p.px(lx + 1, ly + 2, '#6a3a8a');
    }
    p.px(5.5, 11.5, '#8a5aaa'); p.px(21.5, 9.5, '#8a5aaa'); // gan tim hung que
    if (leaves > 0) { p.px(13.5, 8.5, '#7aaa5a'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawTiaTo(ctx: Ctx, x: number, y: number, leaves: number) {
  const b = bake(`tiato|${leaves}`, 52, 36, 26, 34, (p) => {
    p.zoom(2);
    // bui tia to: la to hinh trung, mat tren xanh dam, mat duoi tim, gan la tim
    p.dither(4, 15, 18, 2, '#4a5a2a', 2);
    if (leaves <= 0) {
      p.dither(6, 14, 14, 2, '#5a6a3a', 1);
      return;
    }
    for (let i = 0; i < 5; i++) {
      const lx = 5 + i * 4;
      const ly = 12 - (i % 2) * 3;
      p.ellipse(lx, ly, 3, 4, '#3a6628');
      p.ellipse(lx, ly, 2, 3, '#5a9a4a');
      p.line(lx, ly - 3, lx, ly + 3, '#7a3a8a', 1);
      p.px(lx + 1, ly + 1, '#8a4a9a');
      p.px(lx, ly - 1, '#7ac85a');
    }
    p.rect(5, 8.5, 0.5, 4, '#7a3a8a'); p.rect(21, 6.5, 0.5, 4, '#7a3a8a'); // gan tim tia to
    if (leaves > 0) { p.px(13.5, 8.5, '#8a4a9a'); } // dot non
  });
  blit(ctx, b, x, y, false, 1);
}
