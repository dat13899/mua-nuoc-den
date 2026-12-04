// Boats of the delta as baked pixel sprites (sprite_kit): the ghost junk, the floating
// market's ghe bầu, the rowing xuồng and the black-market boat. Each is drawn facing
// right and mirrored with blit(); bob, wake, smoke and lantern glow stay live.

import { bake, blit, type Pix } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

/** Pha 2b (mapredraw15, README 15.1): chi tiet 1 don vi — ve o zoom(1),
 *  toa do logic cu doi sang px buffer qua z (z = zoom moi cua ham bake).
 *  w/h la px buffer (1-3). Chi dung mau da co trong ham ve (khong them mau moi). */
function d1(p: Pix, z: number, x: number, y: number, w: number, h: number, c: string) {
  p.zoom(1);
  p.rect(Math.round(x * z), Math.round(y * z), w, h, c);
}

// ------------------------------------------------------------------ ghost junk

export function drawGhostBoatSprite(ctx: Ctx, x: number, y: number, face: number, hurt: boolean, bob: number, sway: number) {
  const hull = hurt ? '#e8fff0' : '#2c3a34';
  const dark = hurt ? '#e8fff0' : '#0e1410';
  const Z = 16 / 7;
  const b = bake(`boat|ghost|${hurt ? 1 : 0}|${bob + 1}|${sway}`, 192, 160, 96, 128, (p) => {
    p.zoom(Z);
    // hull: a junk with a raised stern, rotten planks, a dark waterline
    p.rect(7, 46, 70, 11, dark);
    p.rect(9, 47, 66, 7, hull);
    for (let k = 0; k < 7; k++) p.rect(11 + k * 10, 47, 1, 7, '#1a2220');
    p.rect(9, 47, 66, 1, '#3a4a42');
    p.rect(4, 39, 11, 8, dark);
    p.rect(5, 40, 9, 6, hull);
    p.rect(72, 43, 8, 4, dark);
    // a painted eye on the prow (mắt ghe), faded
    p.rect(69, 49, 4, 3, '#c8d0c0');
    p.px(71, 50, dark);
    p.rect(69, 48.5, 4, 0.5, '#1a2220'); // mi mat tren
    p.px(71.5, 49.5, '#e8fff0'); // anh sang trong con nguoi
    p.rect(12, 50.5, 54, 0.5, '#1a2220'); // van go than ghe
    p.rect(20, 52.5, 8, 0.5, '#1a2220');
    p.rect(44, 52.5, 10, 0.5, '#1a2220');
    // masts with ragged batten sails
    for (const [mx, h] of [[32, 45], [54, 35]] as const) {
      p.rect(mx - 1, 46 - h, 2, h, '#1c1612');
      for (let k = 0; k < 6; k++) {
        const w = 17 - (k % 2) * 3;
        const tear = ((k * 7 + mx) % 3 === 0 ? 4 : 0);
        p.rect(mx - Math.floor(w / 2) + 1, 48 - h / 2 + k * 6, w - tear, 5, '#4a5c50');
        p.rect(mx - Math.floor(w / 2) + 1, 48 - h / 2 + k * 6, w - tear, 1, '#64796a');
        p.rect(mx - Math.floor(w / 2) + 1, 48 - h / 2 + k * 6 + 2.5, w - tear, 0.5, '#2c3a34'); // duong chi giua nan buom
      }
    }
    // den long xanh treo o cot buom sau
    p.rect(55, 11, 1, 2, '#1c1612');
    p.rect(54, 13, 3, 3, '#162b1b');
    p.fx(54.5, 13.5, 2, 2, '#7aff9a');
    // shapes of the drowned crowding the deck
    for (let k = 0; k < 5; k++) {
      const dx = 18 + k * 10 + sway;
      p.rect(dx, 39, 4, 8, '#162b1b');
      p.rect(dx + 1, 36, 3, 3, '#2c3a34');
      p.fx(dx + 2, 37, 1, 1, '#a8f0b0');
      p.px(dx + 1.5, 37, '#a8f0b0'); // mat thu hai cua nguoi chim
    }
    // Pha 2b: van ghep 1 don vi — moi ghep phu giua 2 moi cu, dinh tan, bot
    // nuoc + bong do duoi than, buom co soi vai + mang va, day thung mui.
    for (const sx of [16, 26, 36, 46, 56, 66]) d1(p, Z, sx, 47, 1, 7, '#1a2220');
    for (const nx of [14, 24, 34, 44, 54, 64, 74]) d1(p, Z, nx, 48, 1, 1, '#0e1410');
    for (let k = 0; k < 12; k++) d1(p, Z, 10 + k * 6, 55, 2, 1, '#64796a'); // bot nuoc duoi than
    for (const [mx, h] of [[32, 45], [54, 35]] as const) {
      for (let k = 0; k < 6; k++) {
        const wy = 48 - h / 2 + k * 6 + 1;
        d1(p, Z, mx - 8, wy, 16, 1, '#2c3a34'); // soi vai ngang nan buom
      }
      d1(p, Z, mx - 9, 48 - h / 2 + 2, 1, 22, '#3a4a42'); // mep buom rach
    }
    d1(p, Z, 70, 52, 2, 1, '#c8d0c0'); // hau bam duoi nuoc mui ghe
    d1(p, Z, 74, 54, 1, 1, '#c8d0c0');
    d1(p, Z, 6, 40, 1, 6, '#1a2220'); // day thung mui duoi duoi ghe
    d1(p, Z, 6, 46, 2, 1, '#3a4a42');
    d1(p, Z, 40, 44, 1, 3, '#1a2220'); // van ghe nut cheo
    d1(p, Z, 41, 45, 1, 1, '#1a2220');
  });
  blit(ctx, b, x, y + bob * 2, face < 0, 0.875);
}

// ------------------------------------------------------------------ floating market ghe bầu

export type MarketKind = 'FOOD' | 'TRE' | 'DAU' | 'SAT' | 'CHARM' | 'GEAR' | 'DAN' | 'HIEM' | 'CAU_DOI' | 'PHAO' | 'GO' | 'DA' | 'CA_GIONG' | 'THUONG_NHAN';

/** G2 A348–A359: moi loai ghe cho 1 co + 1 mau mui + 1 mau hang rieng —
 *  13 loai phan biet duoc o co choi (cu chi khac mau hang 2-5px tren cay
 *  beo). Co/mui/hang chi dung literal da co trong src (khoa palette 2358).
 *  Co phai khac nhau ca 13 loai (khoa bang check_assetsweep_g2). */
const MARKET_STYLE: Record<MarketKind, { flag: string; mui: string }> = {
  FOOD: { flag: '#e88010', mui: '#a8884a' },
  TRE: { flag: '#6aaa3e', mui: '#5a7a34' },
  DAU: { flag: '#3e5a86', mui: '#2a3a5a' },
  SAT: { flag: '#b8bcc0', mui: '#5a5a62' },
  CHARM: { flag: '#c8a040', mui: '#8a2a1e' },
  GEAR: { flag: '#c8c060', mui: '#6a8a32' },
  DAN: { flag: '#e8c050', mui: '#8a6a20' },
  HIEM: { flag: '#a83a2a', mui: '#5a2a1a' },
  CAU_DOI: { flag: '#2a6ac8', mui: '#2a6a72' },
  PHAO: { flag: '#f8d890', mui: '#c8281e' },
  GO: { flag: '#8a5a2a', mui: '#6a4a2a' },
  DA: { flag: '#7a7a72', mui: '#4a4a42' },
  // FARM P4 — ghe ca giong: co xanh ngoc dam (khac 12 mau cu), mui go toi.
  // Chi dung mau da co trong file (khoa palette 110 — check_assetsweep_g2 §8):
  // co #2a6a72 (mui CAU_DOI), mui #5a3a1e (thung go GO), than ca #7a9ab0 (vet nuoc).
  CA_GIONG: { flag: '#2a6a72', mui: '#5a3a1e' },
  // IDEA-MERCHANT — ghe thuong nhan: co do tuoi #c83a2a + mui xanh da
  // #7a9ab0 — 2 mau da co trong file (ve mau hang), chua loai ghe nao dung
  // lam co/mui (check_assetsweep_g2 §3: 14 loai phai 14 mau co + 14 mui
  // khac nhau), khong them mau moi.
  THUONG_NHAN: { flag: '#c83a2a', mui: '#7a9ab0' },
};

export function drawMarketBoatSprite(ctx: Ctx, x: number, y: number, kind: MarketKind, sold: boolean, sway: number) {
  const st = MARKET_STYLE[kind];
  const Z = 8 / 3;
  const b = bake(`boat|market|${kind}|${sold ? 1 : 0}|${sway}`, 128, 128, 64, 99, (p) => {
    p.zoom(Z);
    // hull: dark tarred wood, a lighter gunwale, painted eyes at the bow
    p.box(3, 33, 42, 7, '#4a3018');
    p.rect(3, 33, 42, 1, '#7a5230');
    p.line(4, 36, 44, 36, '#2a1a08', 1); // van go than ghe
    p.line(4, 38, 44, 38, '#2a1a08', 1);
    p.px(8, 34, '#2a1a08'); // dinh tan than ghe
    p.px(20, 34, '#2a1a08');
    p.px(32, 34, '#2a1a08');
    p.rect(3, 40, 42, 1, '#2a1a08'); // duong nuoc
    p.rect(42, 30, 5, 3, '#1a1008');
    p.rect(41, 34, 2, 1, '#c8c0a8');
    p.px(41, 34, '#1a1008'); // con nguoi mat ghe
    p.rect(41, 35, 2, 1, '#c83a2a');
    p.line(44, 30, 46, 33, '#8a6a34', 1); // day buoc mui ghe
    p.line(4, 41, 44, 41, '#7a9ab0', 1); // vet nuoc sau ghe
    // mui: an arched woven roof over the back half — mau mui theo loai hang
    // mapscale step 3: mui nang len (y24->y14) cho nguoi lai dung cao hon
    p.rect(6, 14, 20, 10, '#1a1008');
    p.rect(7, 14, 18, 2, st.mui);
    for (let xx = 8; xx < 26; xx += 3) p.rect(xx, 16, 1, 7, '#6a4a2a');
    p.line(7, 18, 25, 18, '#8a6a3a', 1); // nan mui dan cheo
    p.line(7, 21, 25, 21, '#8a6a3a', 1);
    p.line(10, 14, 10, 24, '#6a4a2a', 1); // day buoc mui
    p.line(20, 14, 20, 24, '#6a4a2a', 1);
    // thung hang to tren boong truoc mui: go hang chat day theo mau loai
    // (cu chi co ro nho 5x3 + 3 diem trai 1px — khong doc duoc o co choi)
    p.rect(26, 28, 11, 5, '#6a4a2a');
    p.rect(26, 28, 11, 1, '#8a6a3a');
    p.rect(26, 28, 1, 5, '#8a6a3a');
    p.rect(26, 32, 11, 1, '#3a2410');
    p.rect(27, 25, 9, 3, st.flag);
    p.rect(28, 24, 3, 1, st.flag);
    p.rect(32, 24, 3, 1, st.flag);
    p.px(29, 25, '#fff0a0'); // diem sang tren hang
    p.px(34, 25, '#fff0a0');
    // cây bẹo: a tall pole at the bow with the sample hung from the top
    p.rect(35, 0, 3, 33, '#1a1008');
    p.rect(36, 0, 1, 33, '#6a4a2a');
    for (let yy = 3; yy < 33; yy += 6) p.rect(35, yy, 3, 1, '#3a2410');
    p.rect(35, 5, 3, 1, '#8a6a34'); // nut day beo
    const sx = 36 + sway;
    // G2: co lon hinh duoi en bay ve phia mui (cu khong co co) — doc duoc
    // loai hang tu xa nho mau co; ve TRUOC mau hang de mau de len mep co.
    p.rect(sx - 10, 1, 10, 2, st.flag);
    p.rect(sx - 8, 3, 8, 2, st.flag);
    p.rect(sx - 6, 5, 6, 1, st.flag);
    p.rect(sx, 2, 1, 3, '#e8d8a0');
    switch (kind) {
      case 'FOOD':
        p.rect(sx - 2, 6, 5, 4, '#3a6628');
        p.rect(sx - 1, 6, 2, 2, '#6aaa3e');
        p.rect(sx + 1, 9, 3, 3, '#e8a040');
        p.px(sx + 2, 10, '#f8d890'); // anh sang tren trai cay
        p.px(sx - 1, 7, '#8ac850'); // la tren rau
        break;
      case 'TRE':
        for (let i = 0; i < 4; i++) p.rect(sx - 2 + i, 6, 1, 8, i % 2 ? '#8ab84a' : '#6a9a32');
        p.rect(sx - 2, 9, 4, 1, '#5a3a1e');
        p.px(sx, 7, '#c8d868'); // dot tre non
        break;
      case 'DAU':
        p.rect(sx - 2, 6, 4, 5, '#1a2438');
        p.rect(sx - 2, 6, 4, 1, '#3e5a86');
        p.rect(sx - 1, 8, 2, 1, '#c84a2a');
        p.px(sx - 1, 7, '#6a8ab8'); // anh sang tren can dau
        break;
      case 'SAT':
        p.rect(sx - 2, 6, 5, 2, '#5a5a62');
        p.rect(sx - 1, 8, 3, 2, '#8a5a3a');
        p.px(sx - 2, 6, '#b8bcc0');
        p.px(sx, 9, '#d8c0a0'); // luoi dao
        break;
      case 'CHARM':
        p.rect(sx - 1, 6, 3, 3, '#c8a040');
        p.rect(sx, 9, 1, 3, '#d83a2a');
        p.fx(sx, 7, 1, 1, '#fff0a0');
        p.px(sx, 7, '#fff0a0'); // loi bua
        break;
      case 'GEAR':
        p.rect(sx - 1, 6, 2, 7, '#6a8a32');
        p.rect(sx - 1, 9, 2, 1, '#c8c060');
        p.rect(sx + 1, 7, 1, 5, '#a8acb4');
        p.px(sx + 1, 8, '#e8ecef'); // luoi luoi cau
        break;
      case 'DAN':
        p.rect(sx - 2, 6, 5, 5, '#8a6a20');
        p.rect(sx - 1, 4, 3, 2, '#e8c050');
        p.rect(sx, 6, 1, 5, '#c8a040');
        p.px(sx - 1, 5, '#f8e890'); // anh sang tren dan
        break;
      case 'CAU_DOI':
        p.rect(sx - 2, 6, 2, 8, '#c83a2a');
        p.rect(sx + 1, 6, 2, 8, '#c83a2a');
        p.rect(sx - 2, 8, 2, 1, '#e8c050');
        p.rect(sx + 1, 8, 2, 1, '#e8c050');
        p.px(sx - 1, 7, '#f8e890'); // chu vang tren cau doi
        p.px(sx + 2, 7, '#f8e890');
        break;
      case 'HIEM':
        p.rect(sx - 2, 6, 5, 4, '#a83a2a');
        p.rect(sx - 1, 6, 3, 1, '#e8c050');
        p.fx(sx, 7, 1, 1, '#fff0a0');
        p.px(sx, 7, '#fff0a0'); // loi bua hiem
        break;
      case 'PHAO':
        p.rect(sx - 2, 5, 4, 9, '#c83a2a');
        p.rect(sx - 2, 5, 4, 1, '#e8c050');
        p.rect(sx - 2, 8, 4, 1, '#e8c050');
        p.rect(sx - 2, 11, 4, 1, '#e8c050');
        p.fx(sx, 4, 1, 1, '#fff0a0');
        p.px(sx, 4, '#fff0a0'); // chop phao sang
        break;
      case 'GO':
        p.rect(sx - 2, 6, 5, 2, '#6a4a2a');
        p.rect(sx - 2, 9, 5, 2, '#5a3a1e');
        p.px(sx - 2, 6, '#c8a060'); // dau go
        p.px(sx + 2, 9, '#c8a060');
        break;
      case 'DA':
        p.rect(sx - 2, 6, 5, 6, '#7a7a72');
        p.rect(sx - 2, 6, 5, 1, '#a8a89e');
        p.px(sx, 8, '#5a5a52'); // vet nut da
        break;
      case 'CA_GIONG':
        // FARM P4 — mau ca giong: con ca nho xanh bac treo tren cay beo.
        // Chi mau da co trong file: than #7a9ab0, vay #2a6a72 (mau co ghe).
        p.rect(sx - 3, 7, 6, 3, '#7a9ab0');
        p.rect(sx - 2, 6, 4, 1, '#2a6a72');
        p.rect(sx - 4, 8, 1, 1, '#2a6a72'); // duoi ca
        p.px(sx + 2, 8, '#1a1008'); // mat ca
        break;
      case 'THUONG_NHAN':
        // IDEA-MERCHANT — mau thuong ho: tui vang treo tren cay beo (nhin la
        // biet ghe ban hang hiem, khac 13 mau cu). Chi mau da co: vang
        // #e8c050 (co DAN), day #6a4a2a (thung go), nut #1a1008.
        p.rect(sx - 3, 6, 6, 5, '#e8c050');
        p.rect(sx - 3, 6, 6, 1, '#f8e890');
        p.rect(sx - 1, 4, 2, 2, '#6a4a2a'); // nut that tui
        p.px(sx - 2, 8, '#1a1008');
        p.px(sx + 1, 9, '#1a1008'); // dong xu tren tui
        p.px(sx, 7, '#fff0a0'); // anh sang tren vang
        break;
    }
    if (sold) { p.rect(sx - 3, 4, 6, 10, '#1a1008'); p.rect(27, 24, 9, 4, '#1a1008'); } // sold out: mau + hang xuong, thung trong
    // the trader in a nón lá under the mui — mapscale step 3: ve lai to hon
    // (20 -> ~51 world): dung truoc mui, chop non cao ngang mai mui
    p.rect(13, 22, 6, 11, '#1a1008');
    p.rect(14, 23, 4, 8, '#8a4a6a');
    p.line(16, 24, 16, 30, '#6a2a4a', 1); // nep gap ao
    p.rect(14, 17, 4, 5, '#d8a878');
    p.rect(11, 16, 9, 1, '#e2cf96');
    p.rect(13, 15, 5, 1, '#c9b27a'); // chop non
    p.rect(14, 14, 3, 1, '#e8d6a0');
    p.line(12, 16, 20, 16, '#8a6a34', 1); // vong dan non
    p.fx(16, 18, 1, 1, '#1a1008'); // mat
    p.px(15, 18, '#1a1008'); // mat thu hai
    p.rect(16.5, 18, 0.5, 0.5, '#fff0a0'); // anh sang trong mat
    p.px(15, 19, '#c89068'); // mui
    p.px(16, 19, '#7a2a20'); // mieng
    p.rect(18, 24, 2, 4, '#8a4a6a'); // tay chong ghe
    p.rect(12, 24, 2, 4, '#8a4a6a'); // tay kia chong ghe
    p.px(14, 18, '#d8a878'); // tai
    p.px(15, 24, '#e8dcc0'); // cuc ao
    // Pha 2b: van ghep + dinh tan than ghe, nan mui dan cheo 1 don vi, soi
    // dan non la, vet nuoc + day thung cuon o mui, rom tren mui.
    for (const sx of [12, 22, 32, 40]) d1(p, Z, sx, 33, 1, 7, '#2a1a08');
    for (const nx of [8, 18, 28, 38]) d1(p, Z, nx, 34, 1, 1, '#1a1008');
    for (const kx of [8, 11, 20, 23]) d1(p, Z, kx, 16 + (kx % 2), 1, 6, '#6a4a2a'); // nan mui dan cheo (tranh mat nguoi lai x13-19)
    d1(p, Z, 7, 15, 2, 1, '#8a6a3a'); // rom tren mui
    d1(p, Z, 24, 15, 2, 1, '#8a6a3a');
    for (let k = 0; k < 8; k++) d1(p, Z, 6 + k * 5, 41, 2, 1, '#7a9ab0'); // vet nuoc sau ghe
    d1(p, Z, 43, 31, 1, 3, '#8a6a34'); // day buoc mui ghe them vong
    d1(p, Z, 44, 32, 1, 1, '#8a6a34');
    d1(p, Z, 28, 29, 2, 1, '#8a6a3a'); // day buoc thung hang
    d1(p, Z, 36, 29, 2, 1, '#8a6a3a');
    d1(p, Z, 15, 16, 1, 1, '#c9b27a'); // soi dan non la
    d1(p, Z, 17, 16, 1, 1, '#c9b27a');
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ rowing xuồng ba lá

export function drawRowBoatSprite(ctx: Ctx, x: number, y: number, face: number, vendor: boolean, sweep: number) {
  const Z = 32 / 9;
  const b = bake(`boat|xuong|${vendor ? 1 : 0}|${sweep + 1}`, 128, 96, 64, 57, (p) => {
    p.zoom(Z);
    // long narrow hull with raised ends, painted eye at the bow
    p.box(3, 14, 30, 4, '#5a3a1e');
    p.rect(3, 14, 30, 1, '#7a5230');
    p.line(4, 16, 32, 16, '#3a2410', 1); // van go than ghe
    p.line(4, 17, 32, 17, '#3a2410', 1); // van go than ghe thu hai
    p.px(6, 15, '#2a1a08'); // dinh tan than ghe
    p.px(18, 15, '#2a1a08');
    p.px(30, 15, '#2a1a08');
    p.rect(3, 18, 30, 1, '#2a1a08'); // duong nuoc
    p.rect(29, 16, 3, 1, '#ece4d2'); // mat ghe
    p.px(30, 16, '#1a1008');
    p.rect(31, 12, 3, 2, '#1a1008');
    p.px(32, 11, '#8a6a34'); // day buoc mui ghe
    p.rect(2, 12, 3, 2, '#1a1008');
    p.rect(2, 11, 2, 1, '#8a6a34'); // cuon day thung mui
    p.rect(28, 15, 2, 1, '#c83a2a');
    if (vendor) {
      // goods under a little awning on a pole: baskets of fruit and a smoking pot
      p.rect(15, 4, 1, 11, '#8a6a34');
      p.rect(11, 2, 10, 2, '#c8b07a');
      p.rect(12, 13, 5, 3, '#5a3a1e');
      p.px(13, 12, '#e8a040');
      p.px(15, 12, '#d83a2a');
      p.px(14, 12, '#e8c820'); // trai cay tren ghe
      p.rect(23, 13, 4, 3, '#3a6628'); // ro rau
      p.px(23, 12, '#6aaa3e'); // la rau
      p.px(25, 12, '#8ac850');
      p.px(17, 12, '#c8c8c8'); // ca tren ghe
      p.rect(18, 13, 4, 3, '#3a3a3a');
      p.px(19, 13, '#8a8a8a'); // nap noi
    }
    // rower standing at the stern, the oar sweeping
    p.rect(7, 5, 5, 11, '#1a1008');
    p.rect(8, 6, 3, 6, vendor ? '#8a4a6a' : '#3a5a8a');
    p.line(9, 7, 9, 11, vendor ? '#6a2a4a' : '#2a3a6a', 1); // nep gap ao
    p.rect(8, 3, 3, 3, '#d8a878');
    p.rect(5, 2, 7, 1, '#a8884a');
    p.rect(7, 1, 5, 1, '#c9b27a'); // chop non la
    p.line(6, 2, 12, 2, '#8a6a34', 1); // vong dan non
    p.rect(8, 0, 3, 1, '#e8d6a0');
    p.fx(10, 4, 1, 1, '#1a1008'); // mat
    p.px(10, 3, '#1a1008'); // long may
    p.px(7, 4, '#d8a878'); // tai
    p.px(9, 4, '#c89068'); // mui
    p.px(9, 5, '#7a2a20'); // mieng
    p.rect(9, 7, 3, 2, vendor ? '#8a4a6a' : '#3a5a8a'); // tay cam mai cheo
    p.rect(8, 12, 3, 4, '#262422');
    p.line(9, 12, 9, 15, '#1a1008', 1); // khe hai chan
    p.px(9, 15, '#6a4a2a'); // quai dep
    p.line(6 + sweep, 8, 2 + sweep, 16, '#8a6a34');
    p.rect(1 + sweep, 15, 3, 3, '#6a4a2a');
    p.px(2 + sweep, 16, '#8a6a3a'); // anh sang tren mai cheo
    p.line(1 + sweep, 15, 1 + sweep, 18, '#a8884a', 1); // mep mai cheo
    p.px(3 + sweep, 18, '#e8f0f0'); // bot nuoc
    p.line(4, 19, 30, 19, '#7a9ab0', 1); // vet nuoc sau ghe
    // Pha 2b: van ghep + dinh tan, bot nuoc duoi than, soi dan non la,
    // day thung cuon o mui, khan rang tren co nguoi cheo.
    for (const sx of [10, 16, 22, 28]) d1(p, Z, sx, 14, 1, 4, '#3a2410');
    for (const nx of [6, 18, 30]) d1(p, Z, nx, 15, 1, 1, '#2a1a08');
    for (let k = 0; k < 10; k++) d1(p, Z, 5 + k * 3, 18, 2, 1, '#7a9ab0'); // bot nuoc duoi than
    d1(p, Z, 3, 12, 2, 1, '#8a6a34'); // day thung cuon them vong
    d1(p, Z, 3, 13, 1, 1, '#8a6a34');
    d1(p, Z, 8, 3, 3, 1, '#c9b27a'); // soi dan non la
    d1(p, Z, 9, 6, 1, 2, vendor ? '#6a2a4a' : '#2a3a6a'); // khan rang co
    d1(p, Z, 2 + sweep, 16, 1, 2, '#8a6a3a'); // mep mai cheo sang
  });
  blit(ctx, b, x, y, face < 0, 0.984375);
}

// ------------------------------------------------------------------ racing ghe ngo
export function drawRaceBoatSprite(ctx: Ctx, x: number, y: number, ours: boolean, sweep: number) {
  const Z = 3;
  const b = bake(`boat|ghengo|${ours ? 1 : 0}|${sweep}`, 192, 96, 96, 60, (p) => {
    p.zoom(Z);
    // long narrow racing hull, painted in the crew's colour
    p.box(2, 16, 60, 5, ours ? '#a8321e' : '#245a8a');
    p.rect(2, 16, 60, 1, ours ? '#d85a3a' : '#4a8ac8');
    p.rect(0, 14, 4, 4, '#1a1008');
    p.rect(60, 14, 4, 4, '#1a1008');
    p.rect(4, 18.5, 56, 0.5, ours ? '#7a2410' : '#1a4066'); // van go than ghe
    p.rect(10, 19.5, 14, 0.5, ours ? '#7a2410' : '#1a4066');
    // carved dragon head at the prow
    p.rect(58, 10, 6, 4, '#e8c050');
    p.px(62, 11, '#1a1008');
    p.rect(58, 7, 2, 3, '#c8281e'); // sung rong
    p.px(59, 11, '#c89a20'); // vay
    p.px(61, 12, '#c89a20');
    p.px(60, 13, '#ece4d2'); // rang
    p.px(63, 12, '#7a2a20'); // lo mui
    p.px(63, 14, '#e8c050'); // ria mep
    p.px(62.5, 10.5, '#fff0c0'); // anh sang trong mat rong
    p.rect(63, 13.5, 2, 0.5, '#e8c050'); // ria mep thu hai
    // four rowers dipping their oars in turn — mapscale step 3: ve lai to hon
    // (26 -> ~48 world): non cao toi mep tren khung, than ngoi toi y19
    for (let k = 0; k < 4; k++) {
      const rx = 12 + k * 12;
      p.rect(rx, 6, 5, 13, '#1a1008');
      p.rect(rx + 1, 7, 3, 8, ours ? '#e8d8a0' : '#c8d8e8');
      p.rect(rx + 1, 2, 3, 4, '#d8a878');
      p.rect(rx, 1, 5, 1, '#c9b27a'); // non la
      p.rect(rx + 1, 0, 3, 1, '#e8d6a0');
      p.fx(rx + 3, 3, 1, 1, '#1a1008'); // mat
      p.px(rx + 1.5, 3, '#1a1008'); // mat thu hai
      p.px(rx + 2.5, 4, '#c89068'); // mui
      p.rect(rx + 1.5, 10, 2, 0.5, ours ? '#c8b880' : '#a8b8c8'); // nep gap ao
      p.rect(rx + 2, 9, 3, 2, ours ? '#e8d8a0' : '#c8d8e8'); // tay cam cheo
      p.line(rx + 2 + (sweep ? 2 : 0), 11, rx - 2 + (sweep ? 2 : 0), 20, '#8a6a34');
    }
    // crew flag at the stern
    p.rect(6, 0, 1, 14, '#8a6a34');
    p.rect(7, 0, 8, 4, ours ? '#e83a2a' : '#2a6ac8');
    p.rect(7, 1.5, 8, 0.5, ours ? '#c82a1a' : '#1a4a8a'); // nep gap co
    p.px(6, 0, '#e8c050'); // dau cot co
    // Pha 2b: vay rong + rang, van ghep + dinh tan, nep gap ao cheo, bot
    // nuoc o mui cheo, day buoc co, soi dan non la.
    for (const sx of [8, 18, 28, 38, 48, 58]) d1(p, Z, sx, 16, 1, 5, ours ? '#7a2410' : '#1a4066');
    for (const nx of [6, 16, 26, 36, 46, 56]) d1(p, Z, nx, 17, 1, 1, '#1a1008');
    for (let k = 0; k < 10; k++) d1(p, Z, 4 + k * 6, 21, 2, 1, ours ? '#e8d8a0' : '#c8d8e8'); // bot nuoc duoi than
    d1(p, Z, 59, 11, 2, 1, '#c89a20'); // vay rong them
    d1(p, Z, 60, 12, 1, 1, '#c89a20');
    d1(p, Z, 61, 13, 1, 1, '#ece4d2'); // rang rong them
    d1(p, Z, 7, 4, 8, 1, ours ? '#c82a1a' : '#1a4a8a'); // mep co duoi
    d1(p, Z, 6, 14, 1, 2, '#8a6a34'); // day buoc cot co
    for (let k = 0; k < 4; k++) d1(p, Z, 13 + k * 12, 2, 3, 1, '#c9b27a'); // soi dan non la
  });
  blit(ctx, b, x, y, false, 5 / 6);
}

// ------------------------------------------------------------------ black-market boat

export function drawBlackBoatSprite(ctx: Ctx, x: number, y: number, sway: number) {
  const Z = 40 / 13;
  const b = bake(`boat|black|${sway}`, 160, 128, 80, 80, (p) => {
    p.zoom(Z);
    // a dark hull with raised ends
    p.box(3, 20, 46, 7, '#1c1612');
    p.rect(1, 17, 5, 4, '#08040c');
    p.rect(46, 17, 5, 4, '#08040c');
    p.rect(5, 23.5, 42, 0.5, '#08040c'); // van go than ghe
    p.rect(10, 25.5, 12, 0.5, '#08040c');
    p.rect(47, 21.5, 2, 1.5, '#c8c0a8'); // mat ghe
    p.px(48, 22, '#08040c'); // con nguoi
    // a low awning of dark cloth and the hooded seller
    p.box(13, 6, 26, 13, '#281834');
    p.rect(13, 6, 26, 2, '#3a2440');
    p.rect(24, 11, 6, 9, '#1a1008');
    p.rect(23, 8, 8, 4, '#281834');
    p.fx(26, 11, 2, 1, '#c8a878');
    p.px(26.5, 11, '#08040c'); // mat trong mu
    p.px(27.5, 11, '#08040c');
    p.rect(24.5, 9, 5, 0.5, '#3a2440'); // nep gap mu
    // goods crates and a red lantern
    p.box(34, 16, 7, 5, '#5a3a1e');
    p.box(9, 16, 6, 5, '#6a4a2a');
    p.rect(34, 18.5, 7, 0.5, '#3a2410'); // nan thung hang
    p.rect(9, 18.5, 6, 0.5, '#4a3018');
    p.px(36, 16.5, '#e8c050'); // anh sang tren hang
    p.rect(43 + sway, 0, 1, 7, '#3a2410');
    p.rect(41 + sway, 4, 4, 5, '#c8281e');
    p.fx(42 + sway, 5, 2, 3, '#ffd070');
    p.rect(41.5 + sway, 6.5, 3, 0.5, '#8a1a10'); // nan den long
    p.px(42.5 + sway, 5.5, '#fff0a0'); // anh sang den
    // Pha 2b: nep gap mui che, van ghep + dinh tan, nan den long them,
    // chai den tren boong, vet nuoc duoi than, day treo den.
    for (const sx of [10, 20, 30, 40]) d1(p, Z, sx, 20, 1, 7, '#08040c');
    for (const nx of [6, 16, 26, 36, 46]) d1(p, Z, nx, 21, 1, 1, '#08040c');
    d1(p, Z, 14, 7, 24, 1, '#3a2440'); // nep gap mui che
    d1(p, Z, 14, 12, 24, 1, '#1a1008');
    d1(p, Z, 35, 17, 5, 1, '#3a2410'); // nan thung hang them
    d1(p, Z, 10, 17, 4, 1, '#4a3018');
    d1(p, Z, 43 + sway, 4, 1, 1, '#c8281e'); // nan den long them
    d1(p, Z, 43 + sway, 7, 1, 1, '#c8281e');
    d1(p, Z, 44 + sway, 0, 1, 4, '#3a2410'); // day treo den
    d1(p, Z, 28, 20, 2, 3, '#08040c'); // chai den tren boong
    d1(p, Z, 28, 20, 2, 1, '#c8c0a8');
    for (let k = 0; k < 8; k++) d1(p, Z, 6 + k * 5, 27, 2, 1, '#1c1612'); // vet nuoc duoi than
  });
  blit(ctx, b, x, y, false, 0.8125);
}

// ------------------------------------------------------------------ ghe don ca tai tu (vong 10)

export function drawSongBoatSprite(ctx: Ctx, x: number, y: number, sway: number, time: number) {
  const Z = 40 / 13;
  const b = bake(`boat|song|${sway}`, 160, 128, 80, 105, (p) => {
    p.zoom(Z);
    // hull: tarred wood, lighter gunwale, painted eye at the bow
    p.box(3, 30, 46, 7, '#4a3018');
    p.rect(3, 30, 46, 1, '#7a5230');
    p.rect(46, 27, 5, 3, '#1a1008');
    p.rect(45, 31, 2, 1, '#c8c0a8');
    p.rect(45, 32, 2, 1, '#c83a2a');
    p.px(45.5, 31, '#1a1008'); // con nguoi mat ghe
    p.rect(5, 33.5, 42, 0.5, '#2a1a08'); // van go than ghe
    p.rect(12, 35.5, 10, 0.5, '#2a1a08');
    // a little arched mui over the back half, red cloth trim
    p.rect(6, 22, 20, 8, '#1a1008');
    p.rect(7, 22, 18, 2, '#a8884a');
    p.rect(6, 22, 20, 1, '#c83a2a');
    for (let xx = 8; xx < 26; xx += 3) p.rect(xx, 24, 1, 5, '#6a4a2a');
    p.rect(8, 26.5, 16, 0.5, '#8a6a3a'); // nan mui dan ngang
    // the dan kim player, cross-legged at the bow, long-necked lute in hand
    p.rect(33, 24, 5, 6, '#2a3a5a');
    p.rect(34, 20, 3, 4, '#d8a878');
    p.rect(32, 19, 6, 1, '#e2cf96');
    p.fx(35, 21, 1, 1, '#1a1008'); // mat
    p.px(36, 21, '#1a1008'); // mat thu hai
    p.px(35.5, 22, '#c89068'); // mui
    p.px(40, 19, '#e8c050'); // phim dan tren can
    p.px(42, 16.5, '#e8c050');
    p.px(35, 22, '#7a2a20'); // mieng
    p.line(36, 24, 44, 14, '#6a4a2a');
    p.rect(42, 12, 4, 4, '#8a5a2a');
    p.rect(43, 13, 2, 2, '#e8c050');
    p.px(45, 11.5, '#6a4a2a'); // chot chinh day
    p.px(42.5, 11.5, '#6a4a2a');
    // the singer under the mui, hand to her ear, listening to her own voice
    p.rect(13, 24, 5, 6, '#8a3a4a');
    p.rect(14, 20, 3, 4, '#e8b890');
    p.rect(12, 19, 7, 1, '#3a1a1a');
    p.fx(15, 21, 1, 1, '#1a1008'); // mat
    p.px(16, 21, '#1a1008'); // mat thu hai
    p.px(15.5, 22, '#d8a878'); // mui
    p.px(14, 22.5, '#e8c050'); // bong tai
    p.px(15, 22, '#7a2a20'); // mieng mo hat
    p.rect(17, 21, 2, 2, '#e8b890');
    // a red paper lantern on a pole at the stern, glowing
    p.rect(8 + sway, 8, 1, 14, '#3a2410');
    p.rect(6 + sway, 10, 4, 6, '#c8281e');
    p.fx(7 + sway, 11, 2, 4, '#ffd070');
    p.rect(6.5 + sway, 12.5, 3, 0.5, '#8a1a10'); // nan den long
    p.px(7 + sway, 11.5, '#fff0a0'); // anh sang den
    // Pha 2b: van ghep + dinh tan, nan mui dan cheo, phim dan tren can,
    // day dan, bot nuoc duoi than, khan do vien mui.
    for (const sx of [10, 20, 30, 40]) d1(p, Z, sx, 30, 1, 7, '#2a1a08');
    for (const nx of [6, 16, 26, 36, 46]) d1(p, Z, nx, 31, 1, 1, '#1a1008');
    for (const kx of [9, 21]) d1(p, Z, kx, 24, 1, 4, '#6a4a2a'); // nan mui dan cheo (tranh nguoi hat x13-18)
    d1(p, Z, 38, 21, 1, 1, '#e8c050'); // phim dan tren can them
    d1(p, Z, 39, 20, 1, 1, '#e8c050');
    d1(p, Z, 41, 18, 1, 1, '#e8c050');
    for (let k = 0; k < 8; k++) d1(p, Z, 6 + k * 5, 37, 2, 1, '#e2cf96'); // bot nuoc duoi than
    d1(p, Z, 6, 23, 20, 1, '#c83a2a'); // khan do vien mui them
    d1(p, Z, 7 + sway, 10, 2, 1, '#8a1a10'); // nan den long them
  });
  blit(ctx, b, x, y, false, 0.8125);
  // music notes drifting up off the boat, live so they float
  ctx.fillStyle = '#ffe0a0';
  for (let k = 0; k < 2; k++) {
    const yy = y - 88 - ((time * 6 + k * 18) % 24); // mapscale step 3: not bay tren ghe don ca to
    const xx = x - 8 + k * 16 + Math.round(Math.sin(time * 2 + k * 2) * 3);
    ctx.fillRect(Math.round(xx / 2) * 2, Math.round(yy / 2) * 2, 2, 6);
    ctx.fillRect(Math.round(xx / 2) * 2 + 2, Math.round(yy / 2) * 2, 4, 2);
    ctx.fillRect(Math.round(xx / 2) * 2 + 4, Math.round(yy / 2) * 2 + 4, 2, 2);
  }
}
