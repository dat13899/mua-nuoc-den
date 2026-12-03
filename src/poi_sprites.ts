// Story points on the river maps as baked pixel sprites (sprite_kit): notes, buried caches, the
// sunken boat, the skiff and the islet shrine.

import { bake, blit, footShadow, shade } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;
const WOOD = '#5a3f28';

export function drawNotePost(ctx: Ctx, x: number, y: number, done: boolean, scarecrow: boolean) {
  footShadow(ctx, x, y, 18);
  const b = bake(`poi|note|${done ? 1 : 0}|${scarecrow ? 1 : 0}`, 32, 44, 16, 42, (p) => {
    p.zoom(2);
    // P15 pha 3: coc go +12%, giay +18% bao hoa (mau da co trong file, giu khoa G2 57)
    p.rect(7, 4, 2, 18, '#6a4a2a');
    p.rect(7, 4, 1, 18, shade('#6a4a2a', 1.25)); // G2: sh() -> shade()
    if (scarecrow) {
      p.rect(2, 7, 12, 2, '#6a4a2a');
      for (let k = 0; k < 4; k++) p.rect(8 - k * 2, 0 + k, k * 4 + 1, 1, k % 2 ? '#e8d6a0' : '#c9b27a');
    }
    // a damp paper pinned with a nail, its corner curling
    p.box(4, 9, 8, 6, done ? '#b9ad8c' : '#e8d8b0');
    for (let k = 0; k < 3; k++) p.rect(5, 10 + k * 2, 5 - (k % 2) * 2, 1, '#8a7a5a');
    p.px(11, 14, '#c8bc9a');
    p.px(8, 9, '#3a3a3a');
    p.px(5.5, 12, '#8a7a5a'); // dong chu them
    p.px(10.5, 11, '#8a7a5a');
    p.rect(11.5, 9.5, 1, 4, '#d8c8a0'); // mep giay cuon
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawStele(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 24);
  const b = bake('poi|stele', 28, 36, 14, 34, (p) => {
    p.zoom(2);
    p.box(1, 14, 12, 4, '#5c5a52');
    p.box(3, 1, 8, 13, '#8a8a80');
    p.rect(3, 1, 8, 1, '#a8a898');
    p.ellipse(7, 1, 4, 1, '#8a8a80');
    for (let k = 0; k < 4; k++) {
      p.rect(5, 3 + k * 3, 1, 2, '#5c5a52');
      p.rect(8, 3 + k * 3, 1, 2, '#5c5a52');
    }
    p.dither(3, 9, 8, 5, '#4a6a3a', 4); // P15 pha 3: reu +20% bao hoa, sam hon (mau da co trong file)
    p.px(4.5, 5, '#6a6a62'); // vet nut da
    p.px(9.5, 12, '#6a6a62');
    p.rect(5.5, 15, 3, 0.5, '#a8a898'); // chan bia
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawBottle(ctx: Ctx, x: number, y: number) {
  // Old size was 14x6 world = 7x3 virtual px. The 10x6 bake was 20x12 world.
  const b = bake('poi|bottle', 14, 6, 6, 4, (p) => {
    p.zoom(2);
    p.ball(3, 1, 2.4, 1.2, '#4aa87a'); // P15 pha 3: thuy tinh +21% bao hoa (hue lech xanh la)
    p.rect(5, 1, 1, 1, '#3e7a6e');
    p.rect(6, 1, 1, 1, '#a87a4a');
    p.rect(1, 1, 2, 1, '#e8dcc0');
    p.px(1, 0, '#8fd0c0');
    p.px(2.5, 1, '#a8e0d0'); // anh sang tren than chai
    p.px(5.5, 1, '#c8a060'); // nut chai
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCache(ctx: Ctx, x: number, y: number, done: boolean) {
  const b = bake(`poi|cache|${done ? 1 : 0}`, 36, 20, 18, 16, (p) => {
    p.zoom(2);
    // a strongbox half dug out of the mud, brass bands, lid ajar once looted
    // P15 pha 3: go +14%, dong +22% bao hoa
    p.ellipse(9, 8, 8, 2, '#4d3a29');
    p.box(3, 2, 12, 6, done ? '#4a3220' : '#6a4a24');
    p.rect(3, 4, 12, 1, '#d8a040');
    p.rect(8, 3, 2, 3, '#d8a040');
    p.px(8, 4, '#34281a');
    if (done) p.rect(3, 0, 12, 2, '#5a3a1e');
    p.dither(3, 6, 12, 2, '#4d3a29', 2);
    p.px(4.5, 3, '#e8c040'); // dinh dong
    p.px(13.5, 3, '#e8c040');
    p.px(9.5, 7, '#34281a'); // bun bam nap
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSunkenBoat(ctx: Ctx, x: number, y: number) {
  const Z = 48 / 23;
  const b = bake('poi|boat', 96, 32, 48, 19, (p) => {
    p.zoom(Z);
    // a ghe settled in the shallows: planked hull, ribs, a red prow with painted eyes
    p.ellipse(23, 7, 22, 4, '#34281a');
    p.rect(3, 3, 38, 5, '#4a3424');
    p.rect(3, 3, 38, 1, '#6a4a2a');
    for (let k = 0; k < 7; k++) p.rect(7 + k * 5, 3, 1, 5, '#6a4a2a');
    for (let k = 0; k < 4; k++) p.rect(5 + k * 9, 6, 6, 1, shade('#4a3424', 0.8)); // G2: sh() -> shade()
    p.box(38, 2, 6, 5, '#a8322a');
    p.ball(41, 4, 1.4, 1.2, '#ece4d2');
    p.px(41, 4, '#1c1612');
    p.dither(4, 7, 34, 2, '#3a5a4a', 3); // weed on the waterline
    p.px(12.5, 4, '#8a6a44'); // dinh van
    p.px(27.5, 4, '#8a6a44');
    p.px(20.5, 8, '#4a6a3a'); // rong bien
    p.px(41.5, 3, '#c8281e'); // mat ghe son do
    // Pha 2b: van ghep + dinh tan 1 don vi, rong moc ven nuoc, hau bam,
    // suon ghe gay nho len, gon nuoc truoc mui.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (const sx of [10, 16, 22, 28, 34]) p.rect(B(sx), B(3), 1, 5, '#6a4a2a');
    for (const nx of [8, 18, 28, 38]) p.rect(B(nx), B(4), 1, 1, '#8a6a44');
    for (let k = 0; k < 6; k++) p.rect(B(6 + k * 6), B(8), 1, 2, '#3a5a4a'); // rong moc ven nuoc
    p.rect(B(12), B(8), 2, 1, '#c8c0a8'); // hau bam duoi nuoc
    p.rect(B(30), B(8), 2, 1, '#c8c0a8');
    p.rect(B(24), B(1), 1, 3, '#6a4a2a'); // suon ghe gay nho len
    p.rect(B(44), B(6), 2, 1, '#c8c0a8'); // gon nuoc truoc mui
  });
  blit(ctx, b, x, y, false, 0.958);
}

export function drawSkiffPoi(ctx: Ctx, x: number, y: number) {
  const b = bake('poi|skiff', 56, 16, 28, 12, (p) => {
    p.zoom(2);
    // a xuồng ba lá: three planks, pointed ends, a paddle laid inside
    p.ellipse(14, 4, 13, 3, '#34281a');
    p.rect(2, 2, 24, 3, WOOD);
    p.rect(2, 2, 24, 1, '#7a5a3a');
    p.rect(4, 4, 20, 1, '#3e2c1c');
    p.line(6, 3, 20, 2, '#c8a060');
    p.rect(19, 1, 3, 2, '#c8a060');
    p.px(8.5, 3, '#8a6a44'); // xuong ngang
    p.px(15.5, 3, '#8a6a44');
    p.px(21.5, 2, '#a8884a'); // tay cam mai cheo
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawIsletShrine(ctx: Ctx, x: number, y: number, lit: boolean) {
  footShadow(ctx, x, y, 38); // mapscale step 3: bong theo mieu dao nho
  const b = bake(`poi|shrine|${lit ? 1 : 0}`, 60, 52, 30, 50, (p) => {
    p.zoom(2);
    // a stone plinth, a red-lacquered shrine, a dark niche with an altar candle, curled tile roof
    // P15 pha 3: do son +16%, vang +18%, mai +18% bao hoa
    p.box(3, 20, 24, 5, '#7a7064');
    for (let k = 0; k < 5; k++) p.rect(4 + k * 5, 22, 1, 2, '#5a5248');
    p.box(7, 9, 16, 11, '#a8321e');
    p.rect(7, 9, 2, 11, '#c83a2a');
    p.rect(12, 12, 6, 8, '#5a1a16');
    p.rect(13, 17, 4, 1, '#e8c040');
    if (lit) p.fx(14, 15, 2, 2, '#ffb84d');
    else p.rect(14, 15, 2, 2, '#e8c040'); // P15 pha 3: nen +20% bao hoa (mau da co trong file)
    p.rect(4, 5, 22, 4, '#7a2a20');
    p.rect(5, 4, 20, 1, '#8a3a26');
    for (let k = 0; k < 10; k++) p.px(5 + k * 2, 7, '#4a1a16');
    p.rect(2, 4, 2, 2, '#e8c040');
    p.rect(26, 4, 2, 2, '#e8c040');
    p.px(1, 3, '#e8c040');
    p.px(28, 3, '#e8c040');
    p.ball(15, 2, 1.4, 1.4, '#e8c040');
    p.rect(9, 9, 12, 1, '#e8c040');
    p.px(10.5, 13, '#e8c040'); // nen tho them
    p.px(18.5, 13, '#e8c040');
    p.rect(13.5, 10, 3, 0.5, '#7a3a2a'); // khung cua tho
    p.px(6.5, 21, '#8a8074'); // vet reu be da
  });
  blit(ctx, b, x, y, false, 0.75);
}

export function drawWreckBoat(ctx: Ctx, x: number, y: number, seed: number, looted: boolean) {
  // Xác ghe đắm: a half-buried hull on the river slope, ribs, broken gunwale, barnacles and weed
  const s = seed % 3;
  const Z = 48 / 23;
  const b = bake(`poi|wreck|${s}|${looted ? 1 : 0}`, 96, 32, 48, 25, (p) => {
    p.zoom(Z);
    p.ellipse(23, 12, 22, 2, '#34281a'); // mud shadow under the hull
    p.rect(3, 8, 40, 3, '#3e2e1e');
    p.rect(3, 8, 40, 1, '#5a4430');
    for (let k = 0; k < 8; k++) p.rect(5 + k * 5, 2 + Math.abs(k - 3), 2, 7 - Math.abs(k - 3) / 2, '#6a5238');
    p.rect(3, 1, 15, 2, '#6a5238'); // broken gunwale, port side
    p.rect(6 + s * 4, 9, 2, 2, '#c8c0a8'); // barnacles
    p.rect(20 + s * 3, 10, 2, 2, '#c8c0a8');
    p.rect(30, 9, 2, 2, '#c8c0a8');
    p.rect(14, 6, 4, 1, '#3a5a2a'); // weed
    p.rect(32, 5, 3, 1, '#3a5a2a');
    if (!looted) {
      p.box(18, 3, 8, 5, '#7a5a2a'); // a strongbox still in the wreck
      p.rect(20, 4, 2, 1, '#e8c040');
      p.px(7.5, 9, '#d8d0b0'); // hau them
      p.px(26.5, 10, '#d8d0b0');
      p.px(36.5, 6, '#3a5a2a'); // rong moc vo
    }
    // Pha 2b: dau suon gay 1 don vi, cum hau, rong moc, vet bun, long chim.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (let k = 0; k < 8; k++) p.rect(B(6 + k * 5), B(2 + Math.abs(k - 3) * 0.5), 1, 1, '#6a5238'); // dau suon gay
    p.rect(B(10), B(9), 2, 1, '#c8c0a8'); // cum hau
    p.rect(B(24), B(10), 2, 1, '#c8c0a8');
    p.rect(B(38), B(9), 1, 1, '#c8c0a8');
    for (let k = 0; k < 5; k++) p.rect(B(8 + k * 7), B(11), 1, 2, '#3a5a2a'); // rong moc chan xac
    p.rect(B(16), B(12), 3, 1, '#34281a'); // vet bun phu suon
    p.rect(B(40), B(3), 2, 1, '#c8c0a8'); // long chim trang roi
    p.rect(B(41), B(4), 1, 1, '#c8c0a8');
  });
  blit(ctx, b, x, y, false, 0.958);
}
