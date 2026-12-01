// Village landmarks as baked pixel sprites (sprite_kit): the đình (communal hall, 6 levels)
// and the festival stage with its two sparring players. The đình's circling shadow
// figures stay live, because they spin continuously.

import { bake, blit } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

/** Kích thước đình theo cấp, tính bằng world: cao, rộng, tỉ lệ vẽ, khung bake và cửa sổ đèn lồng */
export interface DinhMetrics {
  /** bề rộng toàn bộ kể cả mái, tính bằng world */
  w: number;
  /** chiều cao từ chân lên tới đỉnh, tính bằng world */
  h: number;
  /** tỉ lệ ngang/dọc áp lên bản vẽ gốc */
  sx: number;
  sy: number;
  /** khung bake và điểm neo, tính bằng virtual px */
  bakeW: number;
  bakeH: number;
  ax: number;
  ay: number;
  /** tâm cửa sổ đèn lồng (world, tính từ chân) và nửa bề rộng, chỉ có từ cấp 2 */
  winY: number;
  winHalfW: number;
}

/**
 * Đình cấp 0 là khung gỗ cao chờ dựng; từ cấp 1 trở lên cao hơn hẳn nhà thường
 * (nhà cao nhất 208 world), cấp 5 cao nhất làng. Chiều cao gốc theo cấp rồi nhân
 * sy = 3.2, bề rộng nhân sx = 2 + lv * 0.1 để mái không bị kéo méo.
 */
export function dinhMetrics(lv: number): DinhMetrics {
  if (lv <= 0) return { w: 180, h: 300, sx: 1, sy: 1, bakeW: 90, bakeH: 152, ax: 45, ay: 150, winY: 0, winHalfW: 0 };
  // chiều cao bản vẽ gốc: bệ 14 + thân 54+4lv + mái 18 (+26 tầng hai từ cấp 3) + nóc 6 (+10 ngọc cấp 5)
  const top0 = 14 + (54 + lv * 4) + 18 + (lv >= 3 ? 26 : 0) + 6 + (lv >= 5 ? 10 : 0);
  const sy = 3.2;
  const sx = 2 + lv * 0.1;
  const h = Math.round(top0 * sy);
  const halfW = (120 + lv * 16) / 2 + 18;
  const ax = Math.ceil((halfW * sx) / 2);
  const ay = Math.ceil(h / 2);
  return { w: ax * 4, h: ay * 2, sx, sy, bakeW: ax * 2, bakeH: ay + 2, ax, ay, winY: -50 * sy, winHalfW: 12 * sx };
}

/** The đình, level 0 (cleared ground) to 5 (pearl and dragons on the ridge) */
export function drawDinhSprite(ctx: Ctx, x: number, y: number, lv: number, night: boolean, prayer = false, nest = false) {
  const m = dinhMetrics(lv);
  const b = bake(`dinh|${lv}|${night ? 1 : 0}|${prayer ? 1 : 0}|${nest ? 1 : 0}`, m.bakeW * 2, m.bakeH * 2, m.ax * 2, m.ay * 2, (p) => {
    p.zoom(2);
    const X = (rx: number) => Math.round(m.ax + (rx * m.sx) / 2);
    const Y = (ry: number) => Math.round(m.ay + (ry * m.sy) / 2);
    const Wd = (w: number) => Math.max(1, Math.round((w * m.sx) / 2));
    const Hd = (h: number) => Math.max(1, Math.round((h * m.sy) / 2));
    const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), Wd(w), Hd(h), c);
    /** Net 1-world: w/h tinh bang virtual px (0.5 virtual px = 1 world sau zoom 2) */
    const s = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), w, h, c);
    const W = lv === 0 ? 180 : 120 + lv * 16;
    const H = 54 + lv * 4;
    // stone plinth and steps
    r('#6a6258', -W / 2, -14, W, 14);
    r('#8a8274', -W / 2, -14, W, 4);
    r('#7a7266', -16, -6, 32, 6);
    for (let jx = -W / 2 + 12; jx < W / 2 - 8; jx += 12) s('#4a443c', jx, -14, 0.5, Hd(12)); // mach be da 1-world
    if (lv === 0) {
      // only the tall timber frame waiting for walls and a roof, up to the top beam
      for (let k = 0; k < 4; k++) r('#6a4a2a', -W / 2 + 12 + k * ((W - 24) / 3), -300, 10, 286);
      for (let k = 0; k < 4; k++) s('#4a2a12', -W / 2 + 15 + k * ((W - 24) / 3), -298, 0.5, Hd(280)); // van go cot khung 1-world
      r('#5a3a1e', -W / 2 + 2, -300, W - 4, 14);
      r('#c8b890', -24, -286, 48, 10);
      if (nest) {
        r('#6a4a2a', -W / 2 + 14, -286, 12, 4);
        r('#4a3218', -W / 2 + 15, -285, 10, 2);
        r('#3a4a5a', -W / 2 + 15, -290, 3, 3);
        r('#3a4a5a', -W / 2 + 20, -290, 3, 3);
        s('#c8a878', -W / 2 + 16, -285, 0.5, 1); // cong rom to yen 1-world
        s('#c8a878', -W / 2 + 19, -285, 0.5, 1);
      }
      return;
    }
    // red columns and the dark hall inside
    r('#241a12', -W / 2 + 8, -14 - H, W - 16, H);
    for (let k = 0; k <= lv + 2; k++) {
      const cx = -W / 2 + 10 + Math.round(k * ((W - 26) / (lv + 2)));
      r('#8a2a1e', cx, -14 - H, 6, H);
      r('#b8402e', cx, -14 - H, 2, H);
      s('#6a1a12', cx + 4, -14 - H, 0.5, Hd(H)); // van go cot do 1-world
    }
    // a gilded sign board
    r('#2a1408', -24, -14 - H + 8, 48, 12);
    r('#e8c050', -22, -14 - H + 10, 44, 8);
    r('#8a2a1e', -18, -14 - H + 12, 36, 4);
    s('#f2d070', -22, -14 - H + 10, 0.5, Hd(8)); // khung bien trai 1-world
    s('#f2d070', 21, -14 - H + 10, 0.5, Hd(8)); // khung bien phai 1-world
    for (const chx of [-12, -4, 4, 12]) s('#8a2a1e', chx, -14 - H + 12, 0.5, Hd(4)); // net chu tren bien
    // the roof: two tiers at level 3+, upturned corners, a ridge with a pearl and dragons
    const roofY = -14 - H;
    const tiers = lv >= 3 ? 2 : 1;
    for (let t = 0; t < tiers; t++) {
      const rw = W + 24 - t * 30;
      const ry = roofY - 18 - t * 26;
      for (let k = 0; k < 9; k++) r(k % 2 ? '#7a3a28' : '#8a4632', -rw / 2 + k * 2, ry + k * 2, rw - k * 4, 2);
      r('#5a2a1a', -rw / 2 - 6, ry - 4, 10, 6);
      r('#5a2a1a', rw / 2 - 4, ry - 4, 10, 6);
      r('#5a2a1a', -rw / 2 + 2, ry, rw - 4, 2);
      for (let ex = -rw / 2 + 6; ex < rw / 2 - 4; ex += 6) s('#5a2a1a', ex, ry + 2, 0.5, Hd(12)); // mach ngoi doc 1-world
    }
    const ridge = roofY - 18 - (tiers - 1) * 26 - 6;
    r('#4a3a2a', -W / 2 + 20, ridge, W - 40, 6);
    s('#8a6a4a', -W / 2 + 20, ridge, Wd(W - 40), 0.5); // diem sang song mai 1-world
    if (lv >= 5) {
      r('#e8dcc0', -4, ridge - 10, 8, 8);
      s('#fff6e0', -2, ridge - 8, 0.5, 2); // diem sang vien ngoc 1-world
      // R-B#2 (rescan-fix-graphics): rong noc ve lai theo mau that luong long
      // chau nguyet (dinh Hang Kenh / dinh lang VN) — dau ngong cao, mom ha
      // ngam ngoc, sung cong + mao lua, than chu S LIEN MACH (khong roi doan
      // nhu cu), vay vang thanh hang roi rac, chan 3 mong, duoi nhon cong len.
      // Ban phac pxl: ~/workspace/rescanfix-b-scripts/pxl-dragon.px.js
      // (lint clean). Khung bake chi co ~12 don vi tu dinh noc xuong ridge+2
      // (top0=148) nen rong cao 13 don vi, goc y = ridge-10.
      // D: ve 1 rect cua rong, cx = tam theo chieu ngang (pxl_x + 3 de mom
      // cham mep vien ngoc), y = hang pxl; sx=-1 lat guong sang trai.
      for (const sx of [-1, 1]) {
        const D = (c: string, cx: number, y: number, w: number, h: number) => r(c, sx * (cx + 3) - w / 2, ridge - 10 + y, w, h);
        // Than chu S lien mach: dai uon 2 bung, day 4, cac doan chong len nhau
        for (let bx = 14; bx <= 43; bx++) {
          const yc = Math.round(8 + Math.sin(((bx - 14) / 29) * Math.PI * 2) * 2);
          D('#3a7a5a', bx + 1.5, yc - 2, 3, 4);
          D('#21422a', bx + 1.5, yc + 1, 3, 1); // bung toi
          if ((bx - 14) % 5 === 0) D('#e8c050', bx + 2, yc - 2, 2, 2); // vay lung vang roi rac
        }
        // Duoi nhon dan + cong len, chop do
        D('#3a7a5a', 44.5, 6, 3, 2);
        D('#3a7a5a', 46, 5, 2, 2);
        D('#c8281e', 46, 4, 2, 1);
        // Chan 3 mong ngan duoi bung
        for (const lx of [21, 34]) {
          const yc = Math.round(8 + Math.sin(((lx - 14) / 29) * Math.PI * 2) * 2);
          D('#3a7a5a', lx + 1, yc + 1, 2, 1);
          D('#f2d070', lx + 1, yc + 2, 3, 1);
        }
        D('#3a7a5a', 13, 6, 2, 4); // co noi dau-than
        // dau: khoi so to 9x7 + tran toi
        D('#3a7a5a', 7.5, 3, 9, 7);
        D('#21422a', 7.5, 3, 9, 1);
        // Mom vuon ve vien ngoc + ham mo + nanh + luoi
        D('#3a7a5a', 2, 6, 4, 3);
        D('#1a1008', 2, 7, 4, 1);
        D('#fff6e0', 1, 8, 2, 1);
        D('#c8281e', 3, 8, 2, 1);
        // Mat 2x2 vang + con nguoi + diem sang
        D('#f2d070', 7, 4, 2, 2);
        D('#1a1008', 6.5, 4, 1, 1);
        D('#fff6e0', 7.5, 5, 1, 1);
        // Sung cong bac thang (2 sung vuot len-sau, rong 2px)
        D('#f2d070', 6, 1, 2, 2);
        D('#f2d070', 7, 0, 2, 1);
        D('#f2d070', 10, 1, 2, 2);
        D('#f2d070', 11, 0, 2, 1);
        // Mao gai do doc gay
        D('#c8281e', 12.5, 3, 1, 2);
        D('#c8281e', 13, 5, 2, 1);
        // Rau vang vuot xuong-truoc tu mep
        D('#f2d070', 2.5, 9, 1, 3);
        D('#f2d070', 4.5, 9, 1, 2);
      }
    }
    if (lv >= 2) {
      // a lantern window with shadow figures circling inside (figures drawn live by the caller)
      r('#3a2410', -1, -74, 2, 12);
      r('#2a1408', -12, -62, 24, 24);
      r(night ? '#ffd890' : '#e8c890', -10, -60, 20, 20);
      r('#c8281e', -12, -38, 24, 2);
      r('#e8c050', -2, -36, 4, 6);
      s('#2a1408', -6, -60, 0.5, Hd(20)); // chan song doc cua so 1-world
      s('#2a1408', 5, -60, 0.5, Hd(20));
      s('#2a1408', -10, -50, Wd(20), 0.5); // chan song ngang cua so 1-world
    }
    // Vong 12 — so cau an dan truoc cua dinh
    if (prayer && lv >= 1) {
      r('#c8321e', 20, -34, 12, 18);
      r('#e8c050', 20, -34, 12, 2);
      r('#e8c050', 20, -18, 12, 2);
      r('#ece4d2', 23, -30, 6, 10);
    }
    // lanterns
    for (const lx of [-W / 2 + 14, W / 2 - 20]) {
      r('#c8281e', lx, roofY + 6, 6, 8);
      r('#ffd070', lx + 2, roofY + 8, 2, 4);
    }
    // Vong 17 — to yen duoi mai hien ben trai
    if (nest) {
      r('#6a4a2a', -W / 2 + 4, roofY + 2, 12, 4);
      r('#4a3218', -W / 2 + 5, roofY + 3, 10, 2);
      r('#3a4a5a', -W / 2 + 5, roofY - 2, 3, 3);
      r('#3a4a5a', -W / 2 + 10, roofY - 2, 3, 3);
      r('#ece4d2', -W / 2 + 6, roofY - 1, 1, 1);
      r('#ece4d2', -W / 2 + 11, roofY - 1, 1, 1);
      s('#c8a878', -W / 2 + 6, roofY + 3, 0.5, 1); // cong rom to yen 1-world
      s('#c8a878', -W / 2 + 9, roofY + 3, 0.5, 1);
    }
  });
  // ground shadow, then the baked hall
  ctx.fillStyle = 'rgba(10, 8, 6, 0.4)';
  ctx.fillRect(Math.round(x / 2) * 2 - m.w / 2 - 6, Math.round(y / 2) * 2 - 4, m.w + 12, 10);
  blit(ctx, b, x, y, false, 1);
}
/** The festival stage: a red-curtained platform with two sparring players */
export function drawStageSprite(ctx: Ctx, x: number, y: number, sw: number) {
  const b = bake(`stage|${sw}`, 68 * 2, 56 * 2, 34 * 2, 54 * 2, (p) => {
    p.zoom(2);
    const X = (rx: number) => Math.round(34 + rx / 2);
    const Y = (ry: number) => Math.round(54 + ry / 2);
    const Wd = (w: number) => Math.max(1, Math.round(w / 2));
    const Hd = (h: number) => Math.max(1, Math.round(h / 2));
    const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), Wd(w), Hd(h), c);
    /** Net 1-world: w/h tinh bang virtual px (0.5 virtual px = 1 world sau zoom 2) */
    const s = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), w, h, c);
    // platform, posts, red valance and side curtains
    r('#3a2410', -60, -24, 120, 24);
    r('#6a4a2a', -58, -24, 116, 4);
    s('#2a1808', -58, -20, Wd(112), 0.5); // mach ngang van san 1-world
    for (let fx = -52; fx < 56; fx += 12) s('#2a1808', fx, -24, 0.5, Hd(20)); // mach doc van san 1-world
    for (const lx of [-58, 54]) r('#5a3a1e', lx, -100, 4, 76);
    for (const lx of [-58, 54]) s('#3a2410', lx + 2, -100, 0.5, Hd(72)); // van go cot 1-world
    r('#a8281e', -60, -104, 120, 14);
    r('#e8c050', -60, -92, 120, 2);
    for (let fx = -56; fx < 56; fx += 8) s('#7a1a12', fx, -104, 0.5, Hd(12)); // nep gap diem do 1-world
    r('#c8281e', -60, -90, 10, 60);
    r('#c8281e', 50, -90, 10, 60);
    for (let fy = -88; fy < -32; fy += 10) { s('#8a1a12', -60, fy, Wd(8), 0.5); s('#8a1a12', 50, fy, Wd(8), 0.5); } // nep ngang rem ben 1-world
    // the two players, a red-faced general and a white-faced villain, sparring
    for (const [px, face, robe] of [[-18 + sw, '#c8281e', '#2a6a3a'], [18 - sw, '#eef4e0', '#3a3a8a']] as const) {
      r('#1a1008', px - 7, -62, 14, 38);
      r(robe, px - 5, -58, 10, 32);
      r('#e8c050', px - 5, -46, 10, 3);
      r(face, px - 4, -70, 8, 8);
      r('#1a1008', px - 3, -68, 2, 2);
      r('#1a1008', px + 1, -68, 2, 2);
      r('#e8c050', px - 6, -74, 12, 4);
      s('#7a1a10', px - 2, -64, Wd(4), 0.5); // mieng dien vien 1-world
      // four banner flags on the back
      for (let k = 0; k < 4; k++) {
        r('#5a3a1e', px - 8 + k * 5, -86, 1, 14);
        r(k % 2 ? '#e8c050' : '#c8281e', px - 8 + k * 5, -86, 4, 5);
      }
    }
  });
  ctx.fillStyle = 'rgba(10, 8, 6, 0.4)';
  ctx.fillRect(Math.round(x / 2) * 2 - 64, Math.round(y / 2) * 2 - 2, 128, 8);
  blit(ctx, b, x, y, false, 1);
}
