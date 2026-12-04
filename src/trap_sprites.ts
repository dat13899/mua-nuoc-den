// Resource piles and village traps as baked pixel sprites (sprite_kit), drawn at their foot point.

import { bake, blit, footShadow, sh, type Pix } from './sprite_kit';
import { drawPropSheet } from './poi_sprites';

type Ctx = CanvasRenderingContext2D;
const WOOD = '#6a4a28';

// Pha 2b: ve chi tiet 1 don vi: zoom(1), toa do logic nhan z.
const d1 = (p: Pix, z: number, x: number, y: number, w: number, h: number, c: string) => {
  p.zoom(1);
  p.rect(Math.round(x * z), Math.round(y * z), w, h, c);
};

// ------------------------------------------------------------------ resource piles

export function drawOilDrum(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 34);
  const b = bake('node|dau', 36, 24, 18, 22, (p) => {
    p.zoom(2);
    // a rusted blue drum on its side, bands and a bung, a dark slick of oil seeping out
    p.ellipse(13, 10, 5, 1.4, '#14101a');
    p.rect(2, 2, 11, 8, '#2e4466');
    p.rect(2, 2, 11, 2, '#4a6a98');
    p.rect(2, 8, 11, 2, '#1e2e48');
    for (const bx of [4, 10]) p.rect(bx, 2, 1, 8, '#22344e');
    p.dither(5, 4, 6, 5, '#8a4a22', 3); // rust blooms
    p.ellipse(13, 6, 2, 4, '#3a5680');
    p.ellipse(13, 6, 1, 2.6, '#1a2438');
    p.px(7, 3, '#c8c0a8');
    p.px(3.5, 5, '#a86030'); // vet ri them
    p.px(9.5, 7, '#7a3a18');
    p.rect(2.5, 3, 6, 0.5, '#5a7aa8'); // anh sang tren than thung
    p.px(13.5, 5, '#6a86a8'); // vien nap
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawScrap(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 34);
  const b = bake('node|sat', 36, 24, 18, 22, (p) => {
    p.zoom(2);
    // a heap of bent tin sheet, a cog, a length of pipe and a rusty chain
    p.rect(1, 6, 10, 5, '#4a4a52');
    p.line(1, 6, 9, 3, '#7a7a84', 2);
    p.rect(3, 5, 6, 1, '#9a9aa4');
    p.ball(13, 6, 3, 3, '#6a6a72');
    for (let k = 0; k < 8; k++) p.px(13 + Math.round(Math.cos(k * 0.785) * 3.6), 6 + Math.round(Math.sin(k * 0.785) * 3.6), '#5a5a62');
    p.px(13, 6, '#2a2a30');
    p.rect(6, 9, 10, 2, '#8a5a3a');
    p.rect(6, 9, 10, 1, '#a87a4a');
    for (let k = 0; k < 4; k++) p.px(2 + k * 2, 10, k % 2 ? '#6a3a20' : '#8a4a28');
    p.px(5.5, 7, '#b0b0b8'); // mep ton gap anh sang
    p.px(13.5, 4.5, '#8a8a94'); // rang banh xe
    p.rect(7.5, 9.5, 4, 0.5, '#c89a5a'); // ong dong sang
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCoconutPile(ctx: Ctx, x: number, y: number, left: number) {
  footShadow(ctx, x, y, 26);
  const k = Math.max(0, Math.min(3, left));
  const b = bake(`node|dua|${k}`, 28, 18, 14, 16, (p) => {
    p.zoom(2);
    if (k <= 0) {
      // split husks
      p.ellipse(5, 7, 3, 1.4, '#7a5a34');
      p.ellipse(9, 6, 2, 1.2, '#9a7a44');
      return;
    }
    if (k >= 1) p.ball(5, 5, 3.2, 3, '#5a8a2a');
    if (k >= 2) p.ball(10, 5, 3, 2.8, '#8a6030');
    if (k >= 3) p.ball(7, 2, 2.6, 2.4, '#6a9a32');
    p.px(4, 4, '#9ac85a');
    if (k >= 2) p.px(9, 4, '#b8904a');
    p.px(5.5, 6, '#7ab83a'); // xo dua
    p.px(10.5, 6, '#a87a42');
    p.px(7.5, 3, '#8ac84a');
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ traps

export function drawOilJar(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 32);
  const b = bake('trap|ludau', 36, 24, 18, 22, (p) => {
    p.zoom(2);
    // a toppled glazed jar, oil pooled black around its mouth
    p.ellipse(13, 10, 5, 1.6, '#100c08');
    p.ball(7, 6, 6, 4.4, '#5a3418');
    p.ball(5, 4, 2.6, 1.6, '#8a5428');
    p.rect(2, 5, 10, 1, '#c8a050');
    p.ellipse(13, 6, 1.6, 3, '#3a2210');
    p.ellipse(13, 6, 0.8, 2, '#0e0a06');
    p.px(5.5, 3.5, '#a86a34'); // men bong
    p.px(9.5, 7, '#7a4a22'); // vet nut men
    p.rect(12.5, 9.5, 1, 0.5, '#2a1a10'); // van dau loang
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSpikes(ctx: Ctx, x: number, y: number, worn: number, bloody: boolean) {
  const wl = Math.min(3, Math.floor(worn * 4));
  const b = bake(`trap|chong|${wl}|${bloody ? 1 : 0}`, 48, 24, 24, 18, (p) => {
    p.zoom(2);
    // sharpened bamboo stakes slanting out of a dug strip of earth
    p.ellipse(12, 9, 11, 2.4, '#4a3420');
    p.dither(2, 8, 20, 3, '#3a2818', 2);
    for (let i = 0; i < 7; i++) {
      const sx = 2 + i * 3;
      const sy = 9 + (i % 2);
      const h = Math.max(2, 7 - wl * 2 - (i % 3));
      p.line(sx, sy, sx + 1, sy - h, '#c09a4a'); // P15 pha 3: tre +17% bao hoa
      p.px(sx + 1, sy - h, '#f0d8a0'); // P15 pha 3: dau nhon +16%
      if (bloody && i % 2 === 0) p.px(sx + 1, sy - h + 1, '#7a1e1e');
      p.px(sx + 0.5, sy - h + 2, '#8a5a2a'); // mat tre — P15 pha 3: +18%
      p.px(sx + 1.5, sy - 1, '#5a4028'); // dat bam chan chong
    }
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawScarecrow(ctx: Ctx, x: number, y: number, hurt: number, shake: number) {
  footShadow(ctx, x, y, 22);
  const torn = hurt > 0.5 ? 1 : 0;
  const b = bake(`trap|bunhin|${torn}`, 44, 60, 22, 58, (p) => {
    p.zoom(2);
    // a straw man on a cross of poles, a torn red shirt, rope belt and a nón lá
    p.rect(10, 6, 2, 24, WOOD);
    p.rect(2, 12, 18, 2, '#b8984e');
    p.rect(1, 11, 2, 4, '#e8cc78');
    p.rect(19, 11, 2, 4, '#e8cc78');
    p.box(6, 11, 10, 8, torn ? '#5a3a30' : '#8a3a2a');
    p.rect(12, 14, 3, 5, '#6a2a1e');
    if (torn) {
      p.clear(8, 16);
      p.clear(9, 17);
    }
    p.rect(6, 18, 10, 1, '#c8a060');
    p.rect(8, 19, 2, 4, '#e8cc78'); // straw spilling out
    p.rect(12, 19, 1, 3, '#e8cc78');
    p.ball(11, 8, 3, 2.6, '#d8b868');
    p.px(10, 8, '#1a1008');
    p.px(12, 8, '#1a1008');
    p.rect(10, 10, 3, 1, '#7a3a1a');
    for (let k = 0; k < 4; k++) p.rect(11 - k * 2 - 1, 2 + k, k * 4 + 2, 1, k % 2 ? '#e2cf96' : '#ecdca8');
    p.px(9.5, 13, '#e8d8a0'); // khuy ao
    p.px(12.5, 16, '#c8a060'); // chi khau rach
    p.rect(7.5, 12, 1, 5, '#a87a3a'); // soi rom tho ra mep ao
    p.px(10.5, 7, '#1a1008'); // mat nut ben kia
  });
  blit(ctx, b, x + shake, y, false, 1);
}

export function drawPaperLantern(ctx: Ctx, x: number, y: number, time: number) {
  const sw = Math.round(Math.sin(time * 2) * 1);
  const b = bake(`trap|dentroi|${sw}`, 24, 40, 12, 38, (p) => {
    p.zoom(2);
    p.rect(5, 9, 1, 11, WOOD);
    p.line(5, 9, 6 + sw, 6, '#3a2410');
    // a ribbed paper sky lantern, red band at the base, waiting for dusk
    p.ball(6 + sw, 3, 4, 3.4, '#f0e0b8');
    for (let k = 0; k < 3; k++) p.rect(3 + sw + k * 3, 0, 1, 7, '#d8c090');
    p.rect(3 + sw, 6, 7, 1, '#c8281e');
    p.rect(4 + sw, 1, 1, 5, '#f8ecd0'); // nan giay sang
    p.px(6 + sw, 2, '#e8a040'); // tim den
    p.px(5.5 + sw, 7, '#e8a040'); // day buoc
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawFlyingSkyLantern(ctx: Ctx, x: number, y: number, alpha: number) {
  // Old body was 12x14 world = 6x7 virtual px on screen. The 16x20 bake was
  // 32x40 world, ~2x too big. Bake 6x7 keeps the old size.
  const b = bake('trap|dentroi|bay', 12, 14, 6, 8, (p) => {
    p.zoom(2);
    p.ball(3, 3, 2.4, 2.6, '#ffb848');
    p.rect(1, 1, 4, 1, '#ffe8b0');
    p.rect(1, 5, 4, 1, '#ffe8b0');
    p.rect(2, 0, 1, 7, '#e8a040');
    p.rect(1, 6, 4, 1, '#c8281e');
    p.fx(3, 3, 1, 2, '#fff8e0');
    p.px(2.5, 2, '#ffe0a0'); // lua trong den
    p.px(3.5, 4, '#e8a040'); // nan doc
    p.px(1.5, 3.5, '#e8a040'); // nan ngang trai
    p.px(4.5, 3.5, '#e8a040'); // nan ngang phai
    p.px(2.5, 6.5, '#c8281e'); // tua rua day
    p.px(3.5, 6.5, '#c8281e');
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  blit(ctx, b, x, y, false, 1);
  ctx.restore();
}

export function drawOldBomb(ctx: Ctx, x: number, y: number) {
  // an old unexploded bomb half-buried in the field, red marker stake beside it
  const b = bake('trap|bomb', 28, 28, 14, 24, (p) => {
    p.zoom(2);
    p.rect(10, 0, 1, 11, '#5a3a1e'); // marker stake
    p.rect(9, 0, 4, 3, '#c8281e'); // red flag
    p.ellipse(7, 11, 7, 2, '#3a3428'); // disturbed mud
    p.ball(7, 9, 5, 3, '#5a4a32'); // rusted casing
    p.rect(4, 7, 6, 2, '#7a6a48');
    p.rect(9, 5, 2, 2, '#4a3a24'); // fuse cap
    p.px(5, 8, '#8a7a52');
    p.px(6.5, 9, '#4a3a22'); // lo ri
    p.px(8.5, 8, '#6a5a3a');
    p.rect(10.5, 3, 0.5, 6, '#7a2a1e'); // coc co do
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawFirecrackers(ctx: Ctx, x: number, y: number, live: boolean) {
  const b = bake(`trap|phao|${live ? 1 : 0}`, 20, 44, 4, 42, (p) => {
    p.zoom(2);
    p.bamboo(1, 1, 2, 21, '#7a5a2e', 5);
    if (live) {
      // a long braid of red paper firecrackers on a fuse
      p.line(3, 2, 5, 3, '#3a2410');
      for (let k = 0; k < 8; k++) {
        p.rect(3 + (k % 2) * 3, 3 + k * 2, 3, 2, '#c8281e');
        p.px(3 + (k % 2) * 3, 3 + k * 2, '#e8c050');
        p.px(4 + (k % 2) * 3, 4 + k * 2, '#7a1a12'); // vien vang tren than phao
      }
    } else {
      p.rect(3, 2, 3, 3, '#2a2a2a');
      p.px(5, 5, '#c8281e');
      p.px(4.5, 3, '#e8c050'); // dau day chay con sot
    }
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCatBed(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 30);
  const b = bake('trap|meo', 36, 32, 18, 30, (p) => {
    p.zoom(2);
    // a little thatch lean-to over a woven basket lined with an old rag
    p.rect(1, 3, 1, 12, WOOD);
    p.rect(16, 3, 1, 12, WOOD);
    for (let k = 0; k < 3; k++) p.rect(0, 2 + k, 18, 1, k ? '#b89858' : '#d8b868');
    p.dither(0, 2, 18, 3, '#9a7a40', 3);
    p.ellipse(9, 12, 6, 2.6, '#a8884a');
    for (let k = 0; k < 6; k++) p.px(4 + k * 2, 12 + (k % 2), '#7a5a2e');
    p.ellipse(9, 11, 4, 1.4, '#c84a3a');
    p.px(7.5, 11, '#e87a6a'); // nep vai cu
    p.px(10.5, 12, '#8a5a2e'); // nan ro
    p.rect(4.5, 4, 9, 0.5, '#c8a868'); // rom lop mai
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawFirePit(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 34);
  const b = bake('trap|lua', 36, 16, 18, 14, (p) => {
    p.zoom(2);
    // a ring of river stones round crossed logs and glowing coals
    for (let k = 0; k < 8; k++) p.ball(2 + k * 2, 5 + (k % 2), 1.4, 1.2, k % 2 ? '#6a6258' : '#8a8274');
    p.line(4, 4, 14, 2, '#4a2a14', 2);
    p.line(4, 2, 14, 4, '#5a3418', 2);
    p.fx(7, 3, 4, 1, '#ff6a1a');
    p.px(5.5, 3, '#ffd060'); // than hong
    p.px(10.5, 4, '#c8c8c8'); // tro
    p.px(8.5, 2, '#ff8a3a'); // than chay do
  });
  blit(ctx, b, x, y, false, 1);
  // live flames
  const X = Math.round(x / 2) * 2;
  const Y = Math.round(y / 2) * 2;
  const fl = Math.floor(time * 10) % 3;
  ctx.fillStyle = '#c8401a';
  ctx.fillRect(X - 8, Y - 16 - fl, 16, 8);
  ctx.fillStyle = '#f08a2a';
  ctx.fillRect(X - 6, Y - 22 + fl, 12, 10);
  ctx.fillStyle = '#ffd060';
  ctx.fillRect(X - 4, Y - 26 - fl, 8, 8);
  ctx.fillStyle = '#fff0c0';
  ctx.fillRect(X - 2, Y - 22, 4, 4);
}

export function drawHoPhap(ctx: Ctx, x: number, y: number, ready: boolean) {
  footShadow(ctx, x, y, 40);
  const Z = 32 / 11;
  const b = bake(`trap|hophap|${ready ? 1 : 0}`, 64, 96, 32, 119, (p) => {
    p.zoom(Z);
    const st = '#8a867c';
    // a carved plinth
    p.box(2, 34, 18, 7, '#5a5650');
    p.rect(4, 36, 14, 1, '#4a4642');
    // the guardian: armoured body, flowing sash, stern face, a raised mace
    p.box(5, 16, 12, 18, st);
    p.rect(5, 16, 3, 18, sh(st, 1.2));
    for (let k = 0; k < 4; k++) p.rect(6, 19 + k * 3, 10, 1, sh(st, 0.82)); // scale armour
    p.rect(4, 24, 14, 2, '#7a7468');
    p.rect(3, 26, 2, 7, sh(st, 0.9)); // sash ends
    p.rect(17, 26, 2, 7, sh(st, 0.9));
    p.ball(11, 11, 4, 4, st);
    p.rect(8, 6, 7, 2, '#6a665e'); // helmet crest
    p.px(11, 4, '#6a665e');
    p.rect(9, 10, 2, 1, '#3a3834');
    p.rect(12, 10, 2, 1, '#3a3834');
    p.rect(10, 13, 3, 1, '#4a4842'); // frown and beard
    p.rect(17, 4, 3, 16, '#6a665e'); // mace shaft
    p.ball(18, 3, 3, 3, st);
    p.dither(5, 30, 12, 4, '#5a8a4a', 4); // moss — P15 pha 3: +23% bao hoa
    p.px(7.5, 20, '#c8c8c0'); // dinh tan giap
    p.px(14.5, 23, '#c8c8c0');
    p.rect(10.5, 26, 3, 0.5, '#f0c040'); // khoa that lung — P15 pha 3: +9% bao hoa
    p.px(18.5, 8, '#a8a8a0'); // luoi chay ma
    if (ready) {
      p.fx(9, 10, 2, 1, '#ffd040');
      p.fx(12, 10, 2, 1, '#ffd040');
    }
    // Pha 2b: dinh tan giap them, khoa that lung, reu chan, luoi chay ma.
    d1(p, Z, 8, 21, 1, 1, '#c8c8c0'); // dinh tan giap them
    d1(p, Z, 13, 19, 1, 1, '#c8c8c0');
    d1(p, Z, 11, 26, 2, 1, '#f0c040'); // khoa that lung them
    d1(p, Z, 6, 31, 2, 1, '#5a8a4a'); // reu chan them
    d1(p, Z, 14, 32, 2, 1, '#5a7a4a');
    d1(p, Z, 19, 9, 1, 1, '#a8a8a0'); // luoi chay ma them
    d1(p, Z, 9, 7, 2, 1, '#6a665e'); // mu chay them
  });
  blit(ctx, b, x, y, false, 0.6875);
}

// ------------------------------------------------------------------ remaining village traps

/** A net trap (LUOI): a mesh laid flat, or thrown up over the catch */
export function drawNet(ctx: Ctx, x: number, y: number, snapFrame: number, armed: boolean) {
  const Z = 8 / 3;
  const b = bake(`trap|luoi|${snapFrame}|${armed ? 1 : 0}`, 96, 64, 45, 48, (p) => {
    p.zoom(Z);
    const X = (rx: number) => Math.round(17 + rx / 2);
    const Y = (ry: number) => Math.round(18 + ry / 2);
    if (snapFrame > 0) {
      const h = snapFrame * 4;
      // the net thrown up over the catch: a translucent mesh, approximated in one baked colour
      // P15 pha 3: luoi +9%, chi +14% bao hoa
      for (let i = -30; i <= 30; i += 6) p.rect(X(i), Y(-30 - h), 1, 16, '#c9b27a');
      for (let j = -30; j <= 2; j += 6) p.rect(X(-30), Y(j - h), 31, 1, '#c9b27a');
      for (let i = -30; i <= 30; i += 12) p.px(X(i) + 0.5, Y(-30 - h) + 0.5, '#e8d8a0'); // nut luoi
    } else {
      for (let i = -24; i <= 24; i += 6) p.rect(X(i), Y(-12), 1, 12, armed ? '#c9b27a' : '#96805a');
      for (let j = -12; j <= 12; j += 6) p.rect(X(-24), Y(j), 25, 1, armed ? '#c9b27a' : '#96805a');
      for (const [fx, fy] of [[-26, -14], [22, -14], [-26, 12], [22, 12]] as const) p.rect(X(fx), Y(fy), 2, 2, '#f0d060');
      p.px(X(0) + 0.5, Y(0) + 0.5, '#e8d8a0'); // nut giua luoi
      p.rect(X(-24), Y(-12), 25, 0.5, '#d8c898'); // mep luoi tren
    }
    // Pha 2b (chi khi luoi nam phang): nut luoi them, cuc chi goc, mep luoi.
    if (snapFrame === 0) {
      p.zoom(1);
      const BX = (rx: number) => Math.round(X(rx) * Z);
      const BY = (ry: number) => Math.round(Y(ry) * Z);
      for (const [fx, fy] of [[-18, -6], [18, -6], [-18, 6], [18, 6]] as const) p.rect(BX(fx), BY(fy), 1, 1, '#e8d8a0'); // nut luoi them
      p.rect(BX(-26), BY(-14), 2, 1, '#f0d060'); // cuc chi goc them
      p.rect(BX(22), BY(12), 2, 1, '#f0d060');
      p.rect(BX(-24), BY(12), Math.round(25 * Z), 1, '#d8c898'); // mep luoi duoi
    }
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** Two stakes with a cord strung between them, hung with old tin cans (LON) */
export function drawTinCansFrame(ctx: Ctx, x: number, y: number) {
  const Z = 8 / 3;
  const b = bake('trap|lon|frame', 96, 32, 45, 35, (p) => {
    p.zoom(Z);
    // P15 pha 3: coc +16%, day +15% bao hoa
    p.rect(2, 2, 2, 11, '#5a3018');
    p.rect(30, 2, 2, 11, '#5a3018');
    p.rect(3, 4, 28, 1, '#c8b482');
    p.px(2.5, 3, '#8a5a2a'); // van coc
    p.px(30.5, 3, '#8a5a2a');
    p.rect(3.5, 4.5, 27, 0.5, '#e8d8a0'); // day thung sang duoi
    // Pha 2b: van coc them, day thung sang, vet ri tren coc.
    d1(p, Z, 2, 4, 1, 1, '#8a5a2a'); // van coc them
    d1(p, Z, 30, 4, 1, 1, '#8a5a2a');
    d1(p, Z, 8, 5, 6, 1, '#e8d8a0'); // day thung sang them
    d1(p, Z, 20, 5, 6, 1, '#e8d8a0');
    d1(p, Z, 2, 8, 1, 2, '#c8b482'); // vet ri tren coc
    d1(p, Z, 30, 8, 1, 2, '#c8b482');
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** A post with a crossbar hung with bamboo tubes and shells (CHUONG_GIO) */
export function drawWindChimeFrame(ctx: Ctx, x: number, y: number) {
  const b = bake('trap|chime|frame', 36, 48, 18, 46, (p) => {
    p.zoom(2);
    // P15 pha 3: coc +16%, xa ngang +13% bao hoa
    p.rect(8, 1, 2, 22, '#5a3018');
    p.rect(2, 1, 14, 2, '#6a3a1e');
    p.px(8.5, 2, '#c8a060'); // day buoc ngang
    p.px(9.5, 1, '#c8a060');
    p.rect(2.5, 2.5, 13, 0.5, '#8a5a2a'); // van go xa ngang
  });
  blit(ctx, b, x, y, false, 1);
}

/** Floats on a line between two poles, the mesh hanging below (LUOI_SONG) */
export function drawRiverNet(ctx: Ctx, x: number, y: number) {
  const Z = 8 / 3;
  const b = bake('trap|luoison', 96, 64, 45, 40, (p) => {
    p.zoom(Z);
    // P15 pha 3: phao +16%, day +15%, coc +16% bao hoa
    p.rect(2, 2, 2, 13, '#5a3018');
    p.rect(30, 2, 2, 13, '#5a3018');
    p.rect(3, 4, 28, 1, '#d8c890');
    for (let k = 0; k < 7; k++) p.rect(4 + k * 4, 3, 2, 2, '#f2c04a');
    for (let yy = -18; yy < 0; yy += 4) for (let xx = -26; xx < 26; xx += 6) p.rect(17 + xx / 2 + ((yy / 4) % 2 ? 1 : 0), 15 + yy / 2, 1, 1, 'rgba(220, 210, 180, 0.5)');
    p.px(5.5, 3.5, '#fff0a0'); // phao sang
    p.px(25.5, 3.5, '#fff0a0');
    p.rect(3.5, 5, 27, 0.5, '#e8d8b0'); // day chi luoi
    // Pha 2b: phao sang them, day chi luoi, vet ri tren coc.
    d1(p, Z, 10, 4, 1, 1, '#fff0a0'); // phao sang them
    d1(p, Z, 20, 4, 1, 1, '#fff0a0');
    d1(p, Z, 8, 5, 4, 1, '#e8d8b0'); // day chi luoi them
    d1(p, Z, 22, 5, 4, 1, '#e8d8b0');
    d1(p, Z, 2, 8, 1, 2, '#d8c890'); // vet ri tren coc
    d1(p, Z, 30, 8, 1, 2, '#d8c890');
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** A dotted white line of coarse salt (MUOI) */
export function drawSaltLine(ctx: Ctx, x: number, y: number, n: number, rot: boolean) {
  const Z = 12 / 5;
  const b = bake(`trap|muoi|${n}|${rot ? 1 : 0}`, 96, 32, 48, 5, (p) => {
    p.zoom(Z);
    for (let k = 0; k < n; k++) {
      const o = -36 + k * 8;
      if (rot) {
        p.rect(19, 2 + o / 2, 2, 1, k % 2 ? '#e8e8e0' : '#ece4d2');
        p.rect(20, 2 + o / 2 + 1, 1, 1, '#c8c8c0');
        p.px(19.5, 2 + o / 2 + 0.5, '#ece4d2'); // hat muoi nho
      } else {
        p.rect(2 + o / 2, 1, 2, 1, k % 2 ? '#e8e8e0' : '#ece4d2');
        p.rect(2 + o / 2 + 1, 2, 1, 1, '#c8c8c0');
        p.px(2 + o / 2 + 0.5, 1.5, '#ece4d2'); // hat muoi nho
      }
    }
    // Pha 2b: hat muoi nho them giua cac cum.
    p.zoom(1);
    const Bm = (v: number) => Math.round(v * Z);
    for (let k = 0; k < n - 1; k++) {
      const o = -32 + k * 8;
      if (rot) p.rect(Bm(19), Bm(2 + o / 2 + 2), 1, 1, '#ece4d2');
      else p.rect(Bm(2 + o / 2 + 2), Bm(1), 1, 1, '#ece4d2');
    }
  });
  blit(ctx, b, x, y, false, 0.8333);
}

/** An old rifle lashed on a forked stake (SUNG_BAY), aiming in one of 8 directions */
export function drawRifleTrap(ctx: Ctx, x: number, y: number, dir8: number) {
  const b = bake(`trap|sung|${dir8}`, 44, 32, 22, 30, (p) => {
    p.zoom(2);
    p.rect(10, 5, 2, 10, '#5a3a1e');
    p.rect(8, 3, 2, 3, '#5a3a1e');
    p.rect(12, 3, 2, 3, '#5a3a1e');
    const a = (dir8 / 8) * Math.PI * 2;
    const ex = 10 + Math.round(Math.cos(a) * 7);
    const ey = 3 + Math.round(Math.sin(a) * 5);
    p.line(10, 3, ex, ey, '#4a2e14', 2);
    p.line(10 + Math.round(Math.cos(a) * 5), 3 + Math.round(Math.sin(a) * 3.5), ex, ey, '#6a6a72', 2);
    p.px(10.5, 4, '#c8a060'); // co sung
    p.px(ex - 0.5, ey, '#e8e8e8'); // dau nong sung
    p.rect(9.5, 5, 1, 2, '#8a6a34'); // day buoc chang ba
  });
  blit(ctx, b, x, y, false, 1);
}

/** A pit trap (HO): a mat of sticks and leaves, or an open dark hole */
export function drawPitTrap(ctx: Ctx, x: number, y: number, sprung: boolean) {
  const b = bake(`trap|ho|${sprung ? 1 : 0}`, 40, 16, 20, 14, (p) => {
    p.zoom(2);
    if (sprung) {
      p.rect(1, 4, 18, 6, '#1a1008');
      p.rect(3, 5, 14, 4, '#0a0604');
      p.rect(1, 4, 18, 1, '#3a2a1a');
      p.px(5.5, 6, '#5a4228'); // dat roi xuong day ho
      p.px(14.5, 5, '#5a4228');
    } else {
      p.rect(1, 4, 18, 6, '#5a4228');
      for (let k = 0; k < 7; k++) p.rect(2 + k * 2, 4 + (k % 3) * 1, 3, 2, k % 2 ? '#4a6a2a' : '#6a8a3a');
      p.rect(1, 6, 18, 1, '#8a6a34');
      p.px(4.5, 5, '#7a9a3a'); // gan la
      p.px(15.5, 7, '#4a6a2a');
    }
  });
  blit(ctx, b, x, y, false, 1);
}

/** A watch shack (CHOI): four bamboo legs, a plank deck and a thatch roof */
export function drawWatchShack(ctx: Ctx, x: number, y: number, sh: number) {
  const Z = 8 / 3;
  const b = bake('trap|choi', 96, 128, 48, 144, (p) => {
    p.zoom(Z);
    // P15 pha 3: coc/san/mai +13-16% bao hoa
    for (const lx of [-22, 18]) {
      p.rect(7 + lx / 2, 22, 2, 32, '#5a3018');
      p.rect(7 + lx / 2, 22, 1, 32, '#8a5a2a');
    }
    for (let k = 0; k < 6; k++) {
      p.rect(8 + (-20 + k * 7) / 2, 48 - k * 4, 2, 1, '#6a3a1e');
      p.rect(8 + (16 - k * 7) / 2, 48 - k * 4, 2, 1, '#6a3a1e');
    }
    p.rect(4, 20, 28, 3, '#3a2410');
    p.rect(5, 20, 26, 2, '#a88040');
    p.rect(5, 5, 2, 15, '#5a3018');
    p.rect(29, 5, 2, 15, '#5a3018');
    for (let k = 0; k < 6; k++) p.rect(2 + k, 2 + k, 32 - k * 2, 1, k % 2 ? '#b89848' : '#d29a68');
    p.rect(12, 22, 2, 32, '#3a2410');
    for (let k = 0; k < 8; k++) p.rect(11, 50 - k * 4, 4, 1, '#6a3a1e');
    p.px(6.5, 21, '#d29a68'); // dinh van san
    p.px(28.5, 21, '#d29a68');
    p.rect(2.5, 8, 31, 0.5, '#d8b868'); // mep rom mai
    p.px(17.5, 30, '#8a5a2a'); // thang tre
    // Pha 2b: dinh van san them, mep rom mai, bac thang tre, day buoc chan.
    d1(p, Z, 7, 21, 1, 1, '#d29a68'); // dinh van san them
    d1(p, Z, 28, 21, 1, 1, '#d29a68');
    d1(p, Z, 4, 8, 6, 1, '#d8b868'); // mep rom mai them
    d1(p, Z, 26, 8, 6, 1, '#d8b868');
    d1(p, Z, 12, 40, 2, 1, '#6a3a1e'); // bac thang tre them
    d1(p, Z, 12, 32, 2, 1, '#6a3a1e');
    d1(p, Z, 6, 30, 1, 2, '#8a5a2a'); // day buoc chan them
    d1(p, Z, 29, 30, 1, 2, '#8a5a2a');
  });
  blit(ctx, b, x + sh, y, false, 0.75);
}

/** A wooden hive box on a stake under a little thatch roof (TO_ONG) */
export function drawBeehive(ctx: Ctx, x: number, y: number) {
  const b = bake('trap|ong', 40, 52, 20, 48, (p) => {
    p.zoom(2);
    // P15 pha 3: thung +18%, mai +16-20% bao hoa
    p.rect(9, 14, 2, 10, '#5a3018');
    p.rect(3, 4, 14, 11, '#3a2410');
    p.rect(4, 5, 12, 9, '#a86a34');
    p.rect(4, 5, 12, 2, '#d4b050');
    p.rect(4, 9, 12, 1, '#6a4a24');
    p.rect(8, 12, 4, 1, '#1a1008');
    p.rect(1, 1, 18, 3, '#d4b050');
    p.rect(2, 1, 16, 1, '#e2cf96');
    p.px(5.5, 7, '#8a5a2a'); // van go thung
    p.px(13.5, 11, '#8a5a2a');
    p.px(9.5, 13, '#e8c040'); // mat ong ri ra cua to
    p.px(11.5, 12, '#e8c040');
  });
  blit(ctx, b, x, y, false, 1);
}

/** Two stakes with a cord strung low between them, tin cans hanging (CHUONG) */
export function drawAlarmCord(ctx: Ctx, x: number, y: number, tripped: boolean) {
  const b = bake(`trap|chuong|${tripped ? 1 : 0}`, 60, 24, 30, 22, (p) => {
    p.zoom(2);
    // P15 pha 3: day +15%, coc +16% bao hoa
    p.rect(3, 2, 2, 9, '#5a3018');
    p.rect(25, 2, 2, 9, '#5a3018');
    p.rect(4, tripped ? 5 : 4, 22, 1, '#d8c890');
    p.px(3.5, 3, '#8a5a2a'); // van coc
    p.px(25.5, 3, '#8a5a2a');
    p.px(14.5, 4.5, '#b8a888'); // nut that giua day
  });
  blit(ctx, b, x, y, false, 1);
}

/** A bell-shaped bamboo nơm (NOM), propped up or sprung */
export function drawFishTrap(ctx: Ctx, x: number, y: number, down: boolean) {
  // Sheet prop_fishtrap 40x40 neo (20,36): hang 0 ha xuong, 1 co ca, 2 nhac len.
  // Game hien chi ve trang thai ha (down=true) — hang 1/2 de san cho sau.
  if (drawPropSheet(ctx, 'prop_fishtrap', 40, 40, 20, 36, down ? 0 : 2, x, y)) return;
  const b = bake(`trap|nom|${down ? 1 : 0}`, 40, 40, 20, 36, (p) => {
    p.zoom(2);
    const lift = down ? 0 : 5;
    if (!down) p.rect(14, 12, 1, 6, '#5a3a1e'); // prop stick
    for (let yy = 0; yy < 28; yy += 2) {
      const half = Math.round((6 + yy * 0.42) / 2) * 2;
      const yy2 = 3 - lift + yy / 2;
      p.rect(10 - half / 2 - 1, yy2, 1, 1, '#3a2410');
      p.rect(10 + half / 2, yy2, 1, 1, '#3a2410');
      for (let xx = -half; xx < half; xx += 4) p.rect(10 + xx / 2, yy2, 1, 1, down ? '#c8a860' : '#a8884a');
      if (yy === 12 || yy === 22) p.rect(10 - half / 2, yy2, half, 1, '#6a4a24');
    }
    p.rect(8, 1 - lift, 4, 2, '#e8d090'); // open top where you reach in
    p.rect(8, 1 - lift, 4, 1, '#5a3a1e');
    p.px(9.5, 2 - lift, '#e8d090'); // mieng nom
    p.rect(4.5, 10 - lift, 11, 0.5, '#8a6a34'); // dai buoc giua
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vong 20 — ong tre bat luon: ong tre nam ngang duoi nuoc nong, luon chui vo qua dem */
export function drawEelTube(ctx: Ctx, x: number, y: number) {
  const b = bake('trap|eeltube', 52, 24, 26, 20, (p) => {
    p.zoom(2);
    // P15 pha 3: than +18%, dai vang +16% bao hoa
    p.rect(1, 4, 24, 5, '#8a5a2a');
    p.rect(1, 4, 24, 2, '#d4b050');
    p.rect(1, 8, 24, 1, '#5a4228');
    for (const xx of [6, 12, 18]) p.rect(xx, 4, 1, 5, '#5a4228');
    p.rect(0, 5, 2, 3, '#1a120a'); // mieng ong toi om, luon chui vo
    p.rect(23, 5, 2, 3, '#6a4a24');
    p.rect(8, 2, 3, 2, '#4e8a34'); // la beo mac tren ong
    p.px(3.5, 5, '#e8c040'); // vong tre sang
    p.px(21.5, 6, '#5a4228'); // vet bun
    p.px(12.5, 8, '#6a8a3a'); // rong mac ong
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawDriftwood(ctx: Ctx, x: number, y: number) {
  const b = bake('trap|driftwood', 48, 16, 24, 14, (p) => {
    p.zoom(2);
    // a waterlogged log, pale from the flood, one branch stub and a tangle of weed
    p.rect(1, 3, 22, 3, '#8a7a5a');
    p.rect(1, 3, 22, 1, '#b8a888');
    p.rect(1, 5, 22, 1, '#5a4a30');
    p.rect(0, 4, 2, 2, '#4a3a22');
    p.rect(18, 1, 2, 3, '#6a4a28');
    p.rect(6, 6, 4, 1, '#4a7a3a');
    p.rect(14, 6, 3, 1, '#5a8a42');
    p.px(8.5, 4, '#c8b898'); // vet nut go
    p.px(20.5, 4, '#a89878');
    p.px(3.5, 6, '#4a7a3a'); // reu
  });
  blit(ctx, b, x, y, false, 1);
}

/** A short bamboo monkey bridge, as a placement preview (CAU_KHI) */
export function drawMonkeyBridge(ctx: Ctx, x: number, y: number) {
  const Z = 8 / 3;
  const b = bake('trap|caukhi', 96, 32, 48, 27, (p) => {
    p.zoom(Z);
    p.rect(1, 8, 34, 2, '#8a6a34');
    p.rect(1, 8, 34, 1, '#c8a050');
    p.rect(1, 0, 34, 1, '#6a5028');
    for (let xx = -30; xx <= 30; xx += 20) p.rect(18 + xx / 2, 0, 1, 10, '#5a4424');
    p.px(6.5, 8.5, '#5a4228'); // dinh van cau
    p.px(29.5, 8.5, '#5a4228');
    p.rect(10.5, 1, 14, 0.5, '#7a5a30'); // day tay tren
    // Pha 2b: dinh van cau them, day tay tren, mat tre tren tru.
    d1(p, Z, 7, 9, 1, 1, '#5a4228'); // dinh van cau them
    d1(p, Z, 29, 9, 1, 1, '#5a4228');
    d1(p, Z, 12, 1, 4, 1, '#7a5a30'); // day tay tren them
    d1(p, Z, 20, 1, 4, 1, '#7a5a30');
    d1(p, Z, 4, 2, 1, 1, '#6a5028'); // mat tre tren tru
    d1(p, Z, 32, 2, 1, 1, '#6a5028');
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** A little dug fish pond (AO_CA) */
export function drawFishPond(ctx: Ctx, x: number, y: number) {
  const Z = 8 / 3;
  const b = bake('trap|aoca', 96, 64, 48, 48, (p) => {
    p.zoom(Z);
    p.rect(1, 2, 34, 17, '#5a4430');
    p.rect(3, 4, 30, 13, '#2e4a48');
    p.rect(3, 4, 30, 2, '#3e6a64');
    p.rect(6, 5, 10, 1, '#8ab0a4');
    p.rect(33, 3, 1, 15, '#8a6a34'); // bamboo feeding pole
    p.px(10.5, 5, '#b8d8c8'); // gon nuoc
    p.px(22.5, 12, '#5a8a7a'); // beo tam
    p.px(28.5, 6, '#b8d8c8');
    p.rect(4.5, 16, 28, 0.5, '#6a5a40'); // bo dat
    // Pha 2b: gon nuoc them, beo tam, anh sang tren mat nuoc, co ven bo.
    d1(p, Z, 12, 5, 2, 1, '#b8d8c8'); // gon nuoc them
    d1(p, Z, 26, 7, 2, 1, '#b8d8c8');
    d1(p, Z, 20, 12, 1, 1, '#5a8a7a'); // beo tam them
    d1(p, Z, 8, 5, 4, 1, '#8ab0a4'); // anh sang tren mat nuoc them
    d1(p, Z, 6, 17, 2, 1, '#5a4430'); // co ven bo
    d1(p, Z, 28, 17, 2, 1, '#5a4430');
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** A tall bamboo pole for the kite (DIEU) */
export function drawKitePole(ctx: Ctx, x: number, y: number) {
  const Z = 4;
  const b = bake('trap|dieu|pole', 32, 96, 16, 148, (p) => {
    p.zoom(Z);
    p.rect(3, 2, 2, 35, '#8a6a34');
    p.rect(3, 2, 1, 35, '#c8a050');
    p.rect(3.5, 10, 1, 1, '#5a4228'); // mat tre
    p.rect(3.5, 22, 1, 1, '#5a4228');
    p.rect(3.5, 34, 1, 1, '#5a4228');
    // Pha 2b: mat tre them doc than, anh sang tren than.
    d1(p, Z, 3, 6, 1, 1, '#5a4228'); // mat tre them
    d1(p, Z, 3, 16, 1, 1, '#5a4228');
    d1(p, Z, 3, 28, 1, 1, '#5a4228');
    d1(p, Z, 4, 4, 1, 6, '#c8a050'); // anh sang tren than them
  });
  blit(ctx, b, x, y, false, 0.5);
}

/** A tall bamboo pole lashed with copper wire, an iron spike on top (COT_SET) */
export function drawLightningRod(ctx: Ctx, x: number, y: number, hot: boolean) {
  const Z = 8 / 3;
  const b = bake(`trap|cotset|${hot ? 1 : 0}`, 32, 96, 16, 99, (p) => {
    p.zoom(Z);
    p.rect(5, 7, 2, 30, '#6a7a32');
    p.rect(5, 7, 1, 30, '#9aaa4a');
    for (let yy = -56; yy < -4; yy += 6) p.rect(4, 37 + yy / 2, 4, 1, hot ? '#ffe0a0' : '#c87a3a');
    p.rect(5, 2, 2, 5, '#3a3a42');
    p.rect(6, 1, 1, 2, hot ? '#fff6e0' : '#8a8a92');
    if (hot) p.rect(2, 0, 8, 2, 'rgba(200, 230, 255, 0.6)');
    p.px(5.5, 20, '#a87a3a'); // su cach dien
    p.px(5.5, 30, '#8a5a2a'); // vet ri day dong
    // Pha 2b: su cach dien them, vet ri day dong, vong dong them.
    d1(p, Z, 5, 21, 1, 1, '#a87a3a'); // su cach dien them
    d1(p, Z, 5, 31, 1, 1, '#8a5a2a'); // vet ri them
    d1(p, Z, 4, 14, 4, 1, hot ? '#ffe0a0' : '#c87a3a'); // vong dong them
    d1(p, Z, 4, 26, 4, 1, hot ? '#ffe0a0' : '#c87a3a');
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** A bamboo pole with a red paper lantern (DEN) */
export function drawPoleLantern(ctx: Ctx, x: number, y: number, sway: number, night: boolean) {
  const b = bake(`trap|den|${sway + 1}|${night ? 1 : 0}`, 20, 52, 10, 50, (p) => {
    p.zoom(2);
    p.rect(4, 3, 2, 22, '#8a6a34');
    p.rect(4, 3, 1, 22, '#c8a050');
    p.rect(1, 2, 8, 1, '#6a4a24');
    p.rect(7 + sway, 3, 1, 3, '#3a2010');
    p.rect(5 + sway, 6, 6, 7, '#b8281e');
    p.rect(6 + sway, 7, 2, 5, '#e8483a');
    p.rect(7 + sway, 9, 2, 2, night ? '#ffd27a' : '#d8a050');
    p.rect(6 + sway, 5, 4, 1, '#2a1a10');
    p.rect(6 + sway, 13, 4, 1, '#2a1a10');
    p.px(7 + sway, 7.5, '#ffd27a'); // lua den
    p.rect(6.5 + sway, 5.5, 3, 0.5, '#e8a040'); // nan den
    p.px(8 + sway, 14, '#c8281e'); // tua rua duoi den
  });
  blit(ctx, b, x, y, false, 1);
}
