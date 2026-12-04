// Village fixtures drawn as baked pixel sprites (sprite_kit): lit tops, shaded undersides, a dark
// outline and oval ground shadows. Coordinates inside each draw are virtual pixels (2 world units);
// every function takes the object's foot point in world units. Live bits (smoke, flames, swaying
// cords) are drawn on top each frame so the cache stays small.

import { bake, blit, footShadow, shade, type Pix } from './sprite_kit';
import { canopySprite } from './delta_render';
import { drawPropSheet } from './poi_sprites';
import { treeFallen, treeTrunk } from './plant_sprites';

type Ctx = CanvasRenderingContext2D;

/** Pha 2b (mapredraw15, README 15.1): chi tiet 1 don vi — ve o zoom(1),
 *  toa do logic cu doi sang px buffer qua z (z = zoom moi cua ham bake).
 *  w/h la px buffer (1-3). Chi dung mau da co trong ham ve (khong them mau moi). */
function d1(p: Pix, z: number, x: number, y: number, w: number, h: number, c: string) {
  p.zoom(1);
  p.rect(Math.round(x * z), Math.round(y * z), w, h, c);
}

const WOOD = '#6a4a2a';
const WOOD_D = '#4a3218';
const BAMBOO = '#a8944a';
const THATCH = '#b8964a';
const STONE = '#8a8478';
const RED = '#b8321e';
const GOLD = '#e8c050';

/** Smoke wisps rising from (x, y) world, drawn live */
function smoke(ctx: Ctx, x: number, y: number, time: number, n = 3, alpha = 0.45, spread = 1) {
  for (let k = 0; k < n; k++) {
    const t = (time * 0.5 + k / n) % 1;
    const r = 2 + Math.round(t * 3);
    ctx.fillStyle = `rgba(200, 196, 188, ${alpha * (1 - t)})`;
    ctx.fillRect(Math.round((x + Math.sin(t * 5 + k) * 6 * spread) / 2) * 2 - r, Math.round((y - t * 40) / 2) * 2 - r, r * 2, r * 2);
  }
}

function incense(ctx: Ctx, x: number, y: number, time: number) {
  ctx.fillStyle = '#7a2a20';
  ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2 - 10, 2, 10);
  ctx.fillStyle = Math.floor(time * 6) % 2 ? '#ff9a3a' : '#ffd060';
  ctx.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2 - 12, 2, 2);
  smoke(ctx, x + 1, y - 14, time, 3, 0.35, 0.5);
}

// ------------------------------------------------------------------ the well and its sweep pole

export function drawWell(ctx: Ctx, x: number, y: number, covered: boolean, dipping: boolean) {
  footShadow(ctx, x, y, 44);
  // Sheet prop_well 80x80 neo (40,75): hang 0 mo, 1 day, 2 muc nuoc.
  // (bake cu neo (28,78) nen vong gieng lech phai 12 — sheet ve lai can giua.)
  if (drawPropSheet(ctx, 'prop_well', 80, 80, 40, 75, covered ? 1 : dipping ? 2 : 0, x, y)) return;
  const tip = dipping ? 1 : 0;
  const b = bake(`well|${covered ? 1 : 0}|${tip}`, 80, 80, 28, 78, (p) => {
    p.zoom(2);
    // a ring of laterite blocks around a dark water mouth
    p.ellipse(14, 30, 10, 4, '#262422');
    p.rect(4, 26, 21, 13, STONE);
    for (let row = 0; row < 3; row++)
      for (let k = 0; k < 5; k++) {
        const bx = 4 + k * 4 + (row % 2) * 2;
        p.rect(bx, 27 + row * 4, 3, 3, row === 0 ? shade(STONE, 1.1) : shade(STONE, 1 - row * 0.06));
        p.px(bx + 2, 29 + row * 4, shade(STONE, 0.7));
      }
    p.dither(5, 34, 18, 4, '#4a7a34', 5); // moss at the foot — P15 pha 3: +13% bao hoa (mau da co trong file, giu khoa G2 410)
    p.ellipse(14, 26, 11, 3, '#a8a090');
    p.ellipse(14, 26, 8, 2, covered ? '#6a4a24' : '#141c2e');
    if (covered) {
      for (let k = 0; k < 4; k++) p.rect(7 + k * 4, 24, 3, 4, k % 2 ? '#8a5a2a' : '#6a4a24');
    } else {
      p.rect(10, 26, 6, 1, '#3a7286');
      p.px(16, 26, '#8ac0d0');
    }
    // the post and the counterweighted sweep pole (cần vọt)
    p.bamboo(26, 6, 2, 33, '#6a4a24', 6); // P15 pha 3: go +14% bao hoa (chi gieng, khong doi WOOD chung)
    p.rect(25, 6, 4, 2, WOOD_D);
    const y0 = 2 + tip * 2;
    const y1 = 12 - tip * 0;
    p.line(36, y0, 6, y1 + tip * 4, '#b89848', 1); // P15 pha 3: tre +14%
    p.line(36, y0 + 1, 6, y1 + 1 + tip * 4, shade(BAMBOO, 0.75), 1);
    p.ball(37, y0, 2, 2, '#7a7468'); // stone counterweight
    // rope and wooden bucket hanging at the near end
    const by = y1 + tip * 4;
    p.rect(6, by, 1, 9 + tip * 3, '#3a2410');
    p.box(3, by + 9 + tip * 3, 6, 5, '#6a4a24'); // P15 pha 3: thung go +14%
    p.rect(3, by + 11 + tip * 3, 6, 1, '#241a12');
    p.px(5.5, 27.5, '#3a5a2a'); // reu bam mach da
    p.px(20.5, 35.5, '#4a6a3a');
    p.px(9.5, 33.5, '#6a6458'); // manh da vo
    p.px(18.5, 31.5, '#7a7468');
    p.px(12.5, 26.5, '#6a9aaa'); // anh nuoc long lanh trong mieng gieng
    p.px(6.5, 12.5, '#5a3a1e'); // xo day thung
    p.px(4.5, 30.5, '#4a4a42'); // vet bun kho
  });
  blit(ctx, b, x, y, false, 1);
}

/** Tủ thuốc làng: a small wooden medicine cabinet by the well, herb jars and a red cross */
export function drawMedCabinet(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 36);
  // Sheet prop_medcabinet 32x40 neo (16,38).
  if (drawPropSheet(ctx, 'prop_medcabinet', 32, 40, 16, 38, 0, x, y)) return;
  const b = bake('medcab', 36, 44, 18, 42, (p) => {
    p.zoom(2);
    p.box(2, 2, 14, 19, WOOD);
    p.rect(2, 2, 14, 2, shade(WOOD, 1.2));
    p.rect(3, 6, 12, 1, WOOD_D);
    p.rect(3, 12, 12, 1, WOOD_D);
    p.ball(5, 9, 1.6, 1.6, '#7a9a4a');
    p.ball(11, 9, 1.6, 1.6, '#c8a050');
    p.ball(8, 15, 1.6, 1.6, '#a85a3a');
    p.rect(13, 15, 2, 2, '#ece4d2');
    p.fx(8, 3, 2, 1, '#c8321e');
    p.fx(7, 4, 4, 1, '#c8321e');
    p.line(4.5, 4, 4.5, 18, '#5a3a1e', 1); // van go doc
    p.px(14.5, 4.5, '#8a6a3a');
    p.px(4.5, 8.5, '#a8c86a'); // anh sang tren lo thuoc
    p.px(10.5, 8.5, '#e8c870');
    p.px(2.5, 6.5, '#34281a'); // dinh ban le
    p.px(2.5, 12.5, '#34281a');
    p.px(13.5, 9.5, '#c8b890'); // nhan giay tren lo
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ fig tree

const FIG_LEAVES = ['#1a3016', '#284a1e', '#3f6a34', '#5a8a3e', '#a8c85e'];

export function drawFigTree(ctx: Ctx, x: number, y: number, ripe: boolean, seed: number) {
  footShadow(ctx, x, y, 90, 0.36);
  const b = bake(`fig|${ripe ? 1 : 0}|${seed % 3}`, 96, 128, 48, 125, (p) => {
    p.zoom(3.2);
    // a short gnarled trunk splitting into three limbs, buttress roots at the foot
    p.rect(12, 14, 6, 26, '#4a3a2a');
    p.rect(12, 14, 2, 26, '#6a5a42');
    p.rect(9, 36, 12, 4, '#4a3a2a');
    p.rect(7, 38, 3, 2, '#4a3a2a');
    p.rect(20, 38, 3, 2, '#4a3a2a');
    p.line(13, 16, 6, 8, '#4a3a2a', 2);
    p.line(17, 15, 24, 6, '#4a3a2a', 2);
    p.line(15, 14, 15, 4, '#4a3a2a', 2);
    for (let k = 0; k < 5; k++) p.px(14 + (k % 2), 20 + k * 3, '#34281a'); // bark ridges
    // figs clustered straight on the trunk (cauliflory), ripe ones blush red
    for (let k = 0; k < 11; k++) {
      const fx = 11 + (k * 5) % 8;
      const fy = 18 + Math.floor(k / 2) * 3;
      const c = ripe ? (k % 3 === 0 ? '#d87a6a' : '#b8505a') : '#8a9a4a';
      p.ball(fx, fy, 1.4, 1.2, c);
    }
    p.px(13.5, 24.5, '#241a12'); // mat go tren than
    p.px(16.5, 30.5, '#241a12');
    p.px(12.5, 15.5, '#5a8a3e'); // gan la non
    p.ball(13.5, 26.5, 1, 1, '#a86a4a'); // qua sung chin do
    p.px(8.5, 38.5, '#5a7a3a'); // reu goc cay
    p.px(21.5, 38.5, '#4a6a3a');
    // Pha 2a: van vo than sung + la/qua sung roi duoi goc (tan canopy ve rieng 1:1, giu nguyen)
    treeTrunk(p, 3.2, 15, 14, 38, '#34281a', '#6a5a42', undefined, 2);
    treeFallen(p, 3.2, [{ x: 8, y: 39, c: '#4a3a2a' }, { x: 22, y: 39, c: '#8a9a4a' }]);
  });
  blit(ctx, b, x, y, false, 0.625);
  // G2 A285: bake tan dung kich thuoc ve (108x60, scale 2) roi drawImage 1:1.
  // Cu: canvas 54x30 ve len 108x60 — smoothing ON (minimap/harness) noi suy
  // bilinear sinh ~265 mau gia (do 308 mau o sweep, smoothing OFF chi 43).
  const crown = canopySprite(40 + (seed % 3), 54, 30, FIG_LEAVES, 2);
  ctx.drawImage(crown, Math.round(x / 2) * 2 - 54, Math.round(y / 2) * 2 - 128, 108, 60);
}

// ------------------------------------------------------------------ Ông Địa shrine

export function drawOngDia(ctx: Ctx, x: number, y: number, lucky: boolean, time: number) {
  footShadow(ctx, x, y, 26); // mapscale step 3: bong theo mieu nho
  const Z = 64 / 15;
  const b = bake(`ongdia|${lucky ? 1 : 0}`, 96, 128, 47, 124, (p) => {
    p.zoom(Z);
    // a tiled plinth
    p.box(3, 22, 16, 7, '#8a8274');
    for (let k = 0; k < 4; k++) p.rect(4 + k * 4, 24, 1, 4, '#6a6458');
    // a little shrine house: cream walls, dark niche, red tiled roof with upturned corners
    p.box(4, 10, 14, 12, '#d8c8a0');
    p.rect(6, 12, 10, 10, '#2a1408');
    // the earth god inside: bald head, wide grin, round red belly, a fan
    p.ball(11, 14, 2.6, 2.4, '#f0c8a0');
    p.px(10, 15, '#1a1008');
    p.px(12, 15, '#1a1008');
    p.rect(10, 16, 3, 1, '#8a2a1a');
    p.ball(11, 19, 3.6, 2.6, '#c8402a');
    p.ball(11, 19, 1.6, 1.4, '#f0c8a0');
    p.rect(14, 17, 3, 2, '#e8d070');
    // offerings on the step: an incense pot and a banana
    p.rect(5, 21, 3, 2, '#5a4a3a');
    p.rect(15, 21, 3, 1, '#e8d050');
    // roof
    p.rect(2, 7, 18, 3, '#8a2a1e');
    p.rect(3, 6, 16, 1, '#a8402a');
    for (let k = 0; k < 8; k++) p.px(3 + k * 2, 8, '#6a1e14');
    p.rect(1, 6, 2, 2, '#8a2a1e');
    p.rect(19, 6, 2, 2, '#8a2a1e');
    p.px(0, 5, '#a8402a');
    p.px(21, 5, '#a8402a');
    p.rect(9, 3, 4, 3, '#a8402a');
    p.ball(11, 2, 1.2, 1.2, GOLD);
    p.rect(7, 10, 8, 1, GOLD); // gilded name board
    p.line(5.5, 7.5, 5.5, 9.5, '#7a2018', 1); // ranh ngoi
    p.px(8.5, 10.5, '#f0d070'); // vien vang tren diem tho
    p.px(6.5, 20.5, '#c8c0b0'); // tro nhang tren bac
    p.px(11, 19.5, '#a8321e'); // ron tren bung do
    p.px(9.5, 15.5, '#e8a880'); // ma hong
    p.px(16.5, 21.5, '#8a7a2a'); // vo chuoi kho
    // Pha 2b: moi gach be tho, van tuong, hang ngoi mai, dinh vang,
    // tro nhang, giay do tren bac, canh hoa roi.
    for (const sx of [7, 11, 15, 19]) d1(p, Z, sx, 22, 1, 7, '#6a6458');
    d1(p, Z, 5, 11, 1, 11, '#2a1408'); // van tuong trai
    d1(p, Z, 17, 11, 1, 11, '#2a1408');
    for (let k = 0; k < 8; k++) d1(p, Z, 3 + k * 2, 8, 1, 1, '#6a1e14'); // hang ngoi mai
    d1(p, Z, 8, 10, 1, 1, '#f0d070'); // dinh vang diem tho them
    d1(p, Z, 14, 10, 1, 1, '#f0d070');
    d1(p, Z, 5, 21, 2, 1, '#c8c0b0'); // tro nhang tren bac them
    d1(p, Z, 13, 22, 3, 2, '#a8402a'); // giay do tren bac
    d1(p, Z, 14, 22, 1, 1, '#e8d070');
    d1(p, Z, 18, 28, 1, 1, '#f0c8a0'); // canh hoa roi duoi chan mieu
  });
  blit(ctx, b, x, y, false, 0.305);
  if (lucky) incense(ctx, x - 7, y - 4, time);
}

// ------------------------------------------------------------------ cúng cô hồn altar

export function drawAltar(ctx: Ctx, x: number, y: number, set: boolean, time: number) {
  footShadow(ctx, x, y, 48);
  const Z = 48 / 13;
  const b = bake(`altar|${set ? 1 : 0}`, 96, 96, 48, 78, (p) => {
    p.zoom(Z);
    // a low wooden table draped with a red cloth
    for (const lx of [3, 21]) p.rect(lx, 13, 2, 8, WOOD_D);
    p.plank(2, 10, 22, 3, WOOD, 3);
    p.rect(3, 13, 20, 4, RED);
    p.rect(3, 13, 20, 1, shade(RED, 1.25));
    for (let k = 0; k < 5; k++) p.px(4 + k * 4, 16, GOLD);
    if (set) {
      // bowls of rice gruel and salt, sticky rice, paper gold, a bowl of fruit and candles
      p.ball(6, 8, 2.2, 1.5, '#ece4d2');
      p.rect(4, 9, 5, 1, '#7a5a4a');
      p.ball(11, 8, 2, 1.4, '#eef4e0');
      p.ball(16, 7, 2.6, 2, '#e8c040');
      p.px(15, 6, '#d84a2a');
      p.px(17, 6, '#7ab040');
      p.rect(20, 5, 3, 5, GOLD);
      p.rect(20, 6, 3, 1, RED);
      p.rect(2, 6, 1, 4, '#ece4d2');
      p.rect(24, 6, 1, 4, '#ece4d2');
      p.fx(2, 5, 1, 1, '#ffd060');
      p.fx(24, 5, 1, 1, '#ffd060');
    } else {
      p.rect(8, 8, 10, 2, '#a8884a');
      p.ball(13, 8, 1.6, 1, '#786e5a');
    }
    p.line(8.5, 14, 8.5, 16.5, '#8a1e12', 1); // nep gap khan do
    p.line(17.5, 14, 17.5, 16.5, '#8a1e12', 1);
    p.px(12.5, 14.5, '#f0d070'); // chi vang tren khan
    p.px(2.5, 9.5, '#ece4d2'); // sap nen chay
    p.px(24.5, 9.5, '#ece4d2');
    p.px(6.5, 10.5, '#8a6a3a'); // dinh dong ban
    // Pha 2b: van go mat ban, nep gap khan do, chi vang, sap nen, tro
    // nhang, giay vang roi, hat gao vuong tren khan.
    for (const sx of [7, 12, 17, 22]) d1(p, Z, sx, 10, 1, 3, '#4a3218');
    d1(p, Z, 4, 14, 2, 1, '#f0d070'); // chi vang tren khan them
    d1(p, Z, 20, 14, 2, 1, '#f0d070');
    d1(p, Z, 2, 10, 1, 2, '#ece4d2'); // sap nen chay dai
    d1(p, Z, 24, 10, 1, 2, '#ece4d2');
    d1(p, Z, 12, 13, 1, 1, '#e8c040'); // hat gao vuong tren khan
    d1(p, Z, 14, 15, 1, 1, '#e8c040');
    d1(p, Z, 21, 17, 2, 1, '#e8c040'); // giay vang roi duoi ban
  });
  blit(ctx, b, x, y, false, 0.5417);
  if (set) incense(ctx, x + 2, y - 18, time);
}

// ------------------------------------------------------------------ den tho Me Nuoc Den

export function drawWaterTemple(ctx: Ctx, x: number, y: number, blessed: boolean, time: number) {
  footShadow(ctx, x, y, 32); // fixleft step 3: bong theo den 0.65x
  const Z = 48 / 13;
  const b = bake(`temple|${blessed ? 1 : 0}`, 96, 128, 48, 122, (p) => {
    p.zoom(Z);
    // a low stone plinth on the bank, washed dark by the river
    p.box(2, 27, 22, 6, '#5a5a52');
    for (let k = 0; k < 5; k++) p.rect(3 + k * 4, 29, 1, 3, '#3a3a34');
    p.dither(3, 31, 20, 2, '#2a4a3a', 5); // river weed at the foot
    // the shrine house: deep teal-black walls, an arched niche of black water
    p.box(5, 11, 16, 16, '#14282e');
    p.rect(5, 11, 16, 2, '#163242');
    p.box(8, 14, 10, 11, '#08040c');
    p.ball(13, 17, 3.4, 4, '#0a1e26');
    p.rect(11, 19, 4, 1, '#3a7a8a');
    p.px(12, 16, '#8ac0d0');
    p.px(14, 18, '#8ac0d0');
    // gold trim and a small offering bowl on the step
    p.rect(5, 24, 16, 1, GOLD);
    p.ball(9, 26, 1.6, 1, '#e8d070');
    p.px(18, 25, '#e8c050');
    // roof: dark tiles with gold ridge and upturned corners
    p.rect(3, 8, 20, 3, '#1a2a34');
    p.rect(4, 7, 18, 1, '#2a3a44');
    p.rect(2, 7, 2, 2, '#1a2a34');
    p.rect(22, 7, 2, 2, '#1a2a34');
    p.rect(10, 4, 6, 3, GOLD);
    p.ball(13, 3, 1.2, 1.2, '#ffe8a0');
    p.fx(13, 2, 1, 1, '#ffe8a0');
    if (blessed) {
      p.fx(8, 13, 1, 1, '#ffd060');
      p.fx(18, 13, 1, 1, '#ffd060');
    }
    p.px(5.5, 32.5, '#3a5a4a'); // rong reu duoi chan den
    p.px(19.5, 32.5, '#2a4a3a');
    p.px(11.5, 20.5, '#5a9aaa'); // anh nuoc den long lanh
    p.px(6.5, 24.5, '#f0d070'); // dinh vang vien den
    p.px(8.5, 8.5, '#2a4a3a'); // reu tren mai
    p.px(15.5, 30.5, '#4a4a42'); // vet phu sa
    // Pha 2b: moi da be tho, van tuong, vien vom hroc, hang ngoi mai,
    // dinh vang, reu chan, la rung tren be.
    for (const sx of [7, 12, 17, 22]) d1(p, Z, sx, 27, 1, 6, '#3a3a34');
    d1(p, Z, 6, 12, 1, 12, '#163242'); // van tuong trai
    d1(p, Z, 20, 12, 1, 12, '#163242');
    d1(p, Z, 9, 14, 8, 1, '#3a7a8a'); // vien vom hroc tren
    for (let k = 0; k < 8; k++) d1(p, Z, 4 + k * 2, 9, 1, 1, '#2a3a44'); // hang ngoi mai
    d1(p, Z, 6, 25, 1, 1, '#e8c050'); // dinh vang vien den them
    d1(p, Z, 19, 25, 1, 1, '#e8c050');
    d1(p, Z, 3, 32, 2, 1, '#3a5a4a'); // reu chan den them
    d1(p, Z, 21, 32, 2, 1, '#2a4a3a');
    d1(p, Z, 4, 31, 1, 1, '#2a4a3a'); // la rung tren be tho
    d1(p, Z, 22, 31, 1, 1, '#2a4a3a');
  });
  blit(ctx, b, x, y, false, 0.336); // fixleft step 3: 0.7 -> 0.62 (68 -> ~42, 0.65x hero)
  if (blessed) incense(ctx, x - 8, y - 6, time);
}

// ------------------------------------------------------------------ pig sty

export function drawSty(ctx: Ctx, x: number, y: number, fed: number, time: number) {
  footShadow(ctx, x, y + 8, 86, 0.28);
  // the pen floor and back rails
  const Z = 16 / 7;
  const pen = bake('sty|pen', 96, 64, 48, 48, (p) => {
    p.zoom(Z);
    p.rect(2, 8, 38, 14, '#6a4a2a');
    p.dither(2, 8, 38, 14, '#5e4420', 3);
    p.dither(4, 14, 10, 6, '#4a3a24', 2); // a wallow of mud
    for (let k = 0; k < 4; k++) p.px(6 + k * 9, 10 + (k % 2) * 6, '#8a7a4a'); // straw
    // thatched lean-to at the back left
    p.rect(1, 3, 16, 6, THATCH);
    p.dither(1, 3, 16, 6, shade(THATCH, 0.8), 2);
    p.rect(1, 3, 16, 1, shade(THATCH, 1.25));
    p.rect(2, 9, 1, 4, WOOD_D);
    p.rect(15, 9, 1, 4, WOOD_D);
    // back rail
    p.bamboo(0, 6, 42, 2, BAMBOO, 6);
    for (let k = 0; k < 6; k++) p.bamboo(1 + k * 8, 4, 2, 6, BAMBOO, 3);
    // a feeding trough
    p.box(28, 16, 9, 3, WOOD);
    p.rect(29, 16, 7, 1, fed > 0 ? '#c8b070' : '#3a2410');
    p.px(8.5, 17.5, '#34281a'); // bong bun trong vung lay
    p.px(30.5, 11.5, '#7a5a3a');
    p.px(20.5, 19.5, '#c8b070'); // cong rom kho
    p.px(31.5, 16.5, '#6a7a4a'); // nuoc trong mang an
    p.px(10.5, 6.5, '#6a4a2a'); // day buoc lan can
    // Pha 2b: vet bun + dau mong guoc trong vung lay, cong rom, nan tre
    // mai che, day buoc lan can, rom vuong tren nen.
    for (let k = 0; k < 4; k++) d1(p, Z, 6 + k * 8, 15, 1, 1, '#34281a'); // dau mong guoc
    for (let k = 0; k < 5; k++) d1(p, Z, 5 + k * 7, 20, 2, 1, '#8a7a4a'); // cong rom tren nen
    d1(p, Z, 2, 4, 14, 1, '#6a4a2a'); // nan tre mai che them
    d1(p, Z, 30, 17, 5, 1, '#c8b070'); // rom trong mang an
    d1(p, Z, 36, 18, 1, 1, '#34281a'); // vet bun ven mang
    d1(p, Z, 12, 9, 1, 3, '#6a4a2a'); // day buoc coc mai che
  });
  blit(ctx, pen, x, y, false, 0.875);
  // the pig: rounder with each feed, nosing about, ears and a curly tail
  const g = Math.min(3, fed);
  const f = Math.floor(time * 2) % 4;
  const nose = f === 1 || f === 2 ? 1 : 0;
  const pig = bake(`pig|${g}|${nose}`, 64, 64, 32, 38, (p) => {
    p.zoom(32 / 11);
    const bw = 6 + g;
    const bh = 4 + Math.ceil(g / 2);
    for (const lx of [-bw + 2, -bw + 4, bw - 4, bw - 2]) p.rect(11 + lx, 10, 2, 3, '#a86a5a');
    p.ball(11, 9 - bh / 2, bw, bh, '#e0a090');
    p.rect(11 - bw + 3, 9 - bh + 1, bw, 1, '#f0c0b0');
    p.dither(11 - bw / 2, 8, bw, 2, '#c88070', 3); // dirt on the flank
    // head, snout and ears
    p.ball(11 + bw + 1, 8 - bh / 2 + nose, 3, 2.6, '#e0a090');
    p.box(11 + bw + 3, 8 - bh / 2 + nose, 2, 2, '#d08878');
    p.px(11 + bw + 4, 8 - bh / 2 + nose, '#7a3a2a');
    p.rect(11 + bw, 5 - bh / 2 + nose, 2, 2, '#c88070');
    p.px(11 + bw + 2, 7 - bh / 2 + nose, '#1a1008');
    // curly tail
    p.px(11 - bw - 1, 7 - bh / 2, '#c88070');
    p.px(11 - bw - 2, 6 - bh / 2, '#c88070');
    p.px(11 - bw - 1, 5 - bh / 2, '#c88070');
    p.px(8.5, 6.5, '#d8a090'); // long cung tren lung heo
    p.px(14.5, 5.5, '#d8a090');
    p.px(12.5, 6.5, '#a86a5a'); // trong tai
    p.px(9.5, 12.5, '#5a3a2a'); // mong guoc
    p.px(15.5, 7.5, '#c88070'); // vet bun tren ham
    // Pha 2b: long cung tren lung, vet bun tren ham, mong guoc.
    const ZP = 32 / 11;
    for (let k = 0; k < 6; k++) d1(p, ZP, 6 + k * 2, 6, 1, 1, '#d8a090'); // long cung
    d1(p, ZP, 11 - bw + 2, 10, 2, 1, '#c88070'); // vet bun chan truoc
    d1(p, ZP, 11 + bw - 2, 10, 2, 1, '#c88070');
    d1(p, ZP, 11 + bw + 1, 8 - bh / 2 + nose, 1, 1, '#7a3a2a'); // lo mui them
  });
  blit(ctx, pig, x - 8 + (Math.floor(time * 0.4) % 2 ? 6 : 0), y + 6, false, 0.6875);
  // front rail over the pig
  const rail = bake('sty|rail', 96, 32, 48, 16, (p) => {
    p.zoom(Z);
    p.bamboo(0, 3, 42, 2, BAMBOO, 6);
    for (let k = 0; k < 7; k++) p.bamboo(k * 7, 0, 2, 8, shade(BAMBOO, 0.92), 3);
    p.rect(18, 2, 6, 1, '#6a4a2a'); // rope lashing
    p.px(7.5, 4.5, '#6a4a2a'); // nut tre lan can truoc
    p.px(35.5, 4.5, '#6a4a2a');
    p.px(21.5, 3.5, '#8a6a3a'); // day buoc giua
    p.px(28.5, 5.5, '#5a4a24');
    // Pha 2b: mat tre tren tung coc, day buoc them, nan tre gay.
    for (let k = 0; k < 7; k++) d1(p, Z, k * 7 + 1, 4, 1, 1, '#6a4a2a');
    d1(p, Z, 10, 3, 2, 1, '#6a4a2a'); // day buoc them
    d1(p, Z, 32, 3, 2, 1, '#6a4a2a');
    d1(p, Z, 24, 2, 1, 2, '#5a4a24'); // nan tre gay
  });
  blit(ctx, rail, x, y + 12, false, 0.875);
}

// ------------------------------------------------------------------ charcoal kiln

export function drawKiln(ctx: Ctx, x: number, y: number, loaded: boolean, time: number) {
  footShadow(ctx, x, y, 64);
  const Z = 48 / 17;
  const b = bake(`kiln|${loaded ? 1 : 0}`, 96, 96, 48, 82, (p) => {
    p.zoom(Z);
    // a squat dome of packed clay, banded where it was built up in courses
    p.ball(17, 20, 15, 10, '#7a5230');
    for (let k = 0; k < 4; k++) p.rect(4 + k, 13 + k * 3, 26 - k * 2, 1, '#6a4a2a');
    p.dither(5, 22, 24, 6, '#5a3a1e', 3);
    p.rect(3, 26, 28, 3, '#6a4a2a');
    // cracks and a patch of soot above the mouth
    p.line(9, 14, 11, 18, '#4a301a');
    p.line(25, 15, 23, 20, '#4a301a');
    p.dither(12, 14, 10, 6, '#241a12', 2);
    // the stoke mouth, glowing when loaded, and a squat chimney
    p.ellipse(17, 25, 4, 3, '#1a1008');
    if (loaded) {
      p.fx(14, 24, 6, 3, '#ff7a2a');
      p.fx(16, 25, 2, 2, '#ffd060');
    }
    p.box(23, 6, 5, 8, '#6a4a2a');
    p.rect(23, 6, 5, 1, '#241a12');
    // a stack of split bamboo and a rake leaning on the side
    for (let k = 0; k < 3; k++) p.bamboo(0 + k, 22 - k * 2, 6, 2, BAMBOO, 3);
    p.line(30, 12, 33, 28, WOOD, 1);
    p.rect(29, 11, 3, 1, '#5a5a5a');
    p.px(12.5, 22.5, '#8a6a3a'); // hat dat set lon com
    p.px(22.5, 18.5, '#8a6a3a');
    p.px(15.5, 24.5, '#c8501a'); // than hong trong mieng lo
    p.px(24.5, 7.5, '#34281a'); // bo hen tren ong khoi
    p.px(3.5, 21.5, '#6a4a2a'); // day buoc bo tre
    p.px(18.5, 16.5, '#5a3a1e'); // vet nut nho
    // Pha 2b: vet nut tren vom, lop dat set, than hong trong mieng lo,
    // bo hen tren ong khoi, day buoc bo tre, hat dat set.
    d1(p, Z, 10, 15, 1, 3, '#4a301a'); // vet nut them
    d1(p, Z, 24, 16, 1, 3, '#4a301a');
    d1(p, Z, 6, 24, 20, 1, '#5a3a1e'); // lop dat set duoi vom
    d1(p, Z, 15, 25, 2, 1, '#c8501a'); // than hong them
    d1(p, Z, 18, 25, 1, 1, '#c8501a');
    d1(p, Z, 24, 7, 3, 1, '#34281a'); // bo hen tren ong khoi them
    d1(p, Z, 2, 22, 1, 2, '#6a4a2a'); // day buoc bo tre them
    d1(p, Z, 8, 20, 1, 1, '#8a6a3a'); // hat dat set them
    d1(p, Z, 26, 20, 1, 1, '#8a6a3a');
  });
  blit(ctx, b, x, y, false, 0.7083);
  if (loaded) smoke(ctx, x + 14, y - 46, time, 4, 0.5);
}

// ------------------------------------------------------------------ brick kiln (lo gach)

export function drawBrickKiln(ctx: Ctx, x: number, y: number, firing: boolean, time: number) {
  footShadow(ctx, x, y, 72);
  const Z = 48 / 19;
  const b = bake(`brickkiln|${firing ? 1 : 0}`, 96, 96, 48, 83, (p) => {
    p.zoom(Z);
    // a beehive kiln of red brick, banded where the courses were laid
    p.ball(17, 22, 15, 11, '#9a4a30');
    for (let k = 0; k < 4; k++) p.rect(4 + k, 14 + k * 3, 26 - k * 2, 1, '#c86a48');
    p.dither(5, 24, 24, 6, '#6a3018', 3);
    p.rect(3, 28, 28, 3, '#6a3018');
    // mortar joints down the face
    for (let k = 0; k < 4; k++) p.rect(8 + k * 6, 16, 1, 12, '#d89a78');
    // the stoke mouth, glowing while a batch fires, and a tall brick chimney
    p.ellipse(17, 27, 4, 3, '#1a1008');
    if (firing) {
      p.fx(14, 26, 6, 3, '#ff7a2a');
      p.fx(16, 27, 2, 2, '#ffd060');
    }
    p.box(26, 2, 5, 12, '#8a3a26');
    p.rect(26, 2, 5, 1, '#1a1008');
    // a stack of fresh red bricks drying beside the kiln
    for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - (r % 2); k++) p.box(1 + k * 5 + (r % 2) * 2, 24 - r * 3, 4, 2, '#b05030');
    // a heap of river clay waiting to be shaped
    p.ball(33, 30, 4, 3, '#7a5a3a');
    p.px(10.5, 20.5, '#e8a888'); // manh gach vo sang
    p.px(20.5, 24.5, '#7a3a28');
    p.px(33.5, 28.5, '#5a3a1e'); // vet nut dong dat set
    p.rect(26.5, 8.5, 4, 1, '#6a3018'); // dai gach ong khoi
    p.px(6.5, 26.5, '#d89a78'); // vua trang lo ra
    p.px(30.5, 12.5, '#b05030'); // gach lo mau
    // Pha 2b: hang gach lech mau, vua trang lo ra, manh gach vo,
    // vet nut dong dat set, dai gach ong khoi.
    for (let k = 0; k < 4; k++) d1(p, Z, 6 + k * 6, 18, 4, 1, '#c86a48'); // hang gach lech
    for (let k = 0; k < 3; k++) d1(p, Z, 9 + k * 7, 22, 2, 1, '#d89a78'); // vua trang lo ra them
    d1(p, Z, 12, 21, 2, 1, '#e8a888'); // manh gach vo them
    d1(p, Z, 32, 29, 2, 1, '#5a3a1e'); // vet nut dong dat set them
    d1(p, Z, 27, 6, 3, 1, '#6a3018'); // dai gach ong khoi them
    d1(p, Z, 2, 25, 3, 1, '#b05030'); // gach vo xep ben lo
    d1(p, Z, 3, 26, 2, 1, '#b05030');
  });
  blit(ctx, b, x, y, false, 0.7917);
  if (firing) smoke(ctx, x + 16, y - 56, time, 4, 0.5);
}

// ------------------------------------------------------------------ herb garden (vuon thuoc nam)

export function drawHerbGarden(ctx: Ctx, x: number, y: number, ready: boolean, growing: boolean) {
  footShadow(ctx, x, y, 66);
  const b = bake(`herb|${ready ? 1 : 0}|${growing ? 1 : 0}`, 96, 64, 45, 56, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    // a low soil bed edged with split bamboo
    p.box(2, 14, 30, 6, '#5a3a1e');
    p.dither(3, 15, 28, 4, '#3a2410', 2);
    p.bamboo(1, 13, 32, 2, BAMBOO, 8);
    p.bamboo(1, 20, 32, 1, BAMBOO, 8);
    if (!growing) {
      // bare bed, a few seed dots waiting
      p.dither(6, 16, 22, 2, '#8a6a3a', 3);
      return;
    }
    // rows of herb shoots: short sprouts while growing, tall leafy stems with white flowers when ready
    const h = ready ? 9 : 4;
    for (let k = 0; k < 6; k++) {
      const sx = 6 + k * 4 + (k % 2);
      p.line(sx, 14, sx, 14 - h, '#3a7a2a', 1);
      p.line(sx, 14 - Math.floor(h / 2), sx - 2, 14 - h, '#4a9a3a', 1);
      p.line(sx, 14 - Math.floor(h / 2), sx + 2, 14 - h, '#2a6a22', 1);
      if (ready) p.fx(sx - 1, 13 - h, 2, 2, '#eef4e0');
    }
    p.px(8.5, 17.5, '#7a5a3a'); // soi dat trong luong
    p.px(24.5, 16.5, '#8a6a3a');
    p.px(10.5, 10.5, '#6ab84a'); // gan la non
    p.px(6.5, 11.5, '#c8e8a8'); // suong tren la
    p.px(26.5, 12.5, '#c8e8a8');
    p.px(18.5, 18.5, '#5a3a1e'); // hat giong roi
    // Pha 2b: soi dat, gan la non, suong tren la, hat giong roi them.
    p.zoom(1);
    const Bh = (v: number) => Math.round(v * Z);
    d1(p, Z, 8, 17, 2, 1, '#7a5a3a'); // soi dat them
    d1(p, Z, 24, 17, 2, 1, '#8a6a3a');
    for (let k = 0; k < 4; k++) p.rect(Bh(8 + k * 5), Bh(11), 1, 1, '#6ab84a'); // gan la non them
    d1(p, Z, 12, 10, 1, 1, '#c8e8a8'); // suong tren la them
    d1(p, Z, 22, 12, 1, 1, '#c8e8a8');
    d1(p, Z, 16, 18, 1, 1, '#5a3a1e'); // hat giong roi them
  });
  blit(ctx, b, x, y, false, 0.75);
}

// ------------------------------------------------------------------ lotus pond (ao sen)
export function drawMamJar(ctx: Ctx, x: number, y: number, fermenting: boolean, ready: boolean) {
  footShadow(ctx, x, y, 30);
  const b = bake(`mam|${fermenting ? 1 : 0}|${ready ? 1 : 0}`, 40, 48, 20, 46, (p) => {
    p.zoom(2);
    // clay jar: round belly, narrow neck, cloth lid tied with twine
    p.ball(10, 16, 8, 7, '#8a6a3a');
    p.ball(10, 17, 6, 5, '#a06a3e');
    p.box(7, 5, 6, 4, '#7a5230');
    p.box(5, 3, 10, 3, '#e8dcc0');
    p.line(5, 6, 15, 6, '#c8a050', 1);
    p.dither(4, 12, 12, 6, '#6a3a20', 2);
    if (fermenting) {
      p.fx(8, 10, 1, 1, '#ffd27a');
      p.fx(12, 13, 1, 1, '#ffd27a');
    }
    if (ready) p.fx(9, 2, 2, 2, '#ffe080');
    p.px(8.5, 12.5, '#4a2a14'); // vet nut men
    p.px(6.5, 13.5, '#c8a060'); // men chay xuong
    p.px(13.5, 18.5, '#5a2a14');
    p.px(8.5, 4.5, '#d8d0b0'); // soi vai boc nap
    p.px(12.5, 4.5, '#d8d0b0');
    p.px(10, 6.5, '#8a6a3a'); // nut day buoc
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ salt field (ruong muoi, vong 22)
// Ven song: o muoi bang go, muoi trang ket tinh lanh lanh duoi nang
export function drawSaltField(ctx: Ctx, x: number, y: number, piles: number) {
  footShadow(ctx, x, y, 44);
  const b = bake(`salt|${piles}`, 60, 36, 30, 34, (p) => {
    p.zoom(2);
    // wooden salt beds: dark frames, white crystalline salt
    p.box(1, 8, 13, 8, '#5a3a1e');
    p.box(16, 8, 13, 8, '#5a3a1e');
    p.box(2, 9, 11, 6, '#eef4e0');
    p.box(17, 9, 11, 6, '#eef4e0');
    p.dither(3, 10, 9, 4, '#d8d4c8', 2);
    p.dither(18, 10, 9, 4, '#d8d4c8', 2);
    if (piles > 0) {
      p.ball(7, 8, 4, 3, '#eef4e0');
      p.fx(6, 6, 1, 1, '#fff8d0');
      p.fx(9, 7, 1, 1, '#fff8d0');
    }
    if (piles > 1) {
      p.ball(22, 8, 4, 3, '#eef4e0');
      p.fx(21, 6, 1, 1, '#fff8d0');
      p.fx(24, 7, 1, 1, '#fff8d0');
    }
    p.px(5.5, 11.5, '#fff8d0'); // hat muoi long lanh
    p.px(24.5, 12.5, '#fff8d0');
    p.px(12.5, 13.5, '#e8e8e0');
    p.px(1.5, 8.5, '#3a2410'); // dinh khung go
    p.px(28.5, 8.5, '#3a2410');
    p.px(8.5, 10.5, '#d8e8f0'); // nuoc bien dong lai
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ mulberry + silkworm basket (vong 22)
// Cay dau lang lua Tan Chau: bui dau thap, la tron, trai trang; gio tam dan bang tre, ken trang
export function drawMulberry(ctx: Ctx, x: number, y: number, leaves: number) {
  footShadow(ctx, x, y, 30);
  const b = bake(`mulberry|${leaves}`, 40, 52, 20, 50, (p) => {
    p.zoom(2);
    p.box(9, 12, 2, 12, '#5a3a1e');
    p.line(10, 14, 5, 8, '#5a3a1e', 1);
    p.line(10, 14, 15, 8, '#5a3a1e', 1);
    p.ball(6, 8, 5, 4, '#3a7a2a');
    p.ball(14, 8, 5, 4, '#4a9a3a');
    p.ball(10, 5, 5, 4, '#2a6a22');
    p.dither(3, 5, 14, 6, '#6ab84a', 2);
    if (leaves > 0) p.fx(8, 6, 1, 1, '#eef4e0');
    if (leaves > 1) p.fx(12, 7, 1, 1, '#eef4e0');
    p.ball(7.5, 9.5, 1, 1, '#5a2a4a'); // qua dau chin tim
    p.ball(13.5, 6.5, 1, 1, '#7a3a5a');
    p.px(5.5, 7.5, '#6ab84a'); // gan la
    p.px(15.5, 8.5, '#6ab84a');
    p.px(9.5, 18.5, '#3a2410'); // vo cay nut
    p.px(11.5, 5.5, '#8ac86a'); // la non vang
  });
  blit(ctx, b, x, y, false, 1);
}
export function drawSilkBasket(ctx: Ctx, x: number, y: number, cocoons: number, fed: boolean) {
  footShadow(ctx, x, y, 30);
  const b = bake(`silk|${cocoons}|${fed ? 1 : 0}`, 44, 32, 22, 30, (p) => {
    p.zoom(2);
    p.box(4, 10, 14, 4, '#8a6a3a');
    p.dither(5, 11, 12, 2, '#6a4a2a', 2);
    p.box(5, 14, 2, 2, '#4a3218');
    p.box(15, 14, 2, 2, '#4a3218');
    p.ball(8, 8, 3, 2, '#3a7a2a');
    p.ball(14, 8, 3, 2, '#4a9a3a');
    if (cocoons > 0) {
      p.ball(9, 6, 2, 2, '#eef4e0');
      p.fx(9, 5, 1, 1, '#fff8d0');
    }
    if (cocoons > 1) {
      p.ball(13, 6, 2, 2, '#eef4e0');
      p.fx(13, 5, 1, 1, '#fff8d0');
    }
    if (fed) p.fx(11, 4, 1, 1, '#ffe080');
    p.line(6, 12.5, 16, 12.5, '#7a5a2a', 1); // nan gio ngang
    p.px(8.5, 7.5, '#5aaa3a'); // gan la dau
    p.px(9.5, 5.5, '#eef4e0'); // soi to trang
    p.px(13.5, 5.5, '#eef4e0');
    p.px(11.5, 13.5, '#4a3218'); // chan gio
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vòng 24 — con rối nước bằng gỗ đứng trên sào tre, nhún nhảy theo nhịp (frame 0/1) */
export function drawWaterPuppet(ctx: Ctx, x: number, y: number, frame: number) {
  const b = bake('puppet|' + frame, 28, 40, 14, 38, (p) => {
    p.zoom(2);
    // bamboo pole under the water, wooden puppet above: red shirt, round head, raised arm
    p.line(7, 19, 7, 10, '#6a4a2a', 1);
    p.ball(7, 7, 3, 3, '#e8c050');
    p.box(4, 9, 6, 5, '#b8321e');
    p.fx(6, 6, 1, 1, '#2a1a08');
    p.fx(8, 6, 1, 1, '#2a1a08');
    if (frame === 0) {
      p.line(10, 10, 13, 6, '#6a4a2a', 1);
      p.ball(7, 13, 2, 1, '#3a7a2a');
    } else {
      p.line(4, 10, 1, 6, '#6a4a2a', 1);
      p.ball(7, 14, 2, 1, '#3a7a2a');
    }
    p.px(6.5, 6.5, '#ece4d2'); // anh sang trong mat roi
    p.line(6.5, 11, 6.5, 13.5, '#8a2018', 1); // nep ao do
    p.px(7.5, 14.5, '#5a3a1e'); // khop sao tre
    p.px(4.5, 18.5, '#6a9aaa'); // gon nuoc duoi sao
    p.px(10.5, 18.5, '#6a9aaa');
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vòng 24 — giàn trầu leo dưới gốc cau: lá trầu xanh + buồng cau non (leaves/nuts còn lại) */
export function drawBetel(ctx: Ctx, x: number, y: number, leaves: number, nuts: number) {
  const b = bake('betel|' + leaves + '|' + nuts, 52, 80, 26, 78, (p) => {
    p.zoom(2);
    // areca palm: tall slender trunk, crown of fronds, nut cluster; betel vine at the base
    p.line(17, 38, 17, 10, '#8a7a4a', 3);
    p.dither(16, 12, 2, 24, '#6a5a34', 1);
    p.ellipse(11, 9, 7, 2, '#3a7a22');
    p.ellipse(23, 9, 7, 2, '#4a9a2a');
    p.ellipse(17, 6, 8, 3, '#5aaa3a');
    if (nuts > 0) {
      p.ball(14, 14, 2, 3, '#e8b040');
      if (nuts > 1) p.ball(19, 15, 2, 3, '#d8a030');
    }
    p.line(6, 38, 6, 26, '#3a6628', 2);
    if (leaves > 0) {
      p.ellipse(5, 24, 4, 3, '#2a8a2a');
      if (leaves > 1) p.ellipse(9, 28, 4, 3, '#3a9a3a');
    }
    p.px(17.5, 20.5, '#6a5a34'); // vong than cau
    p.px(17.5, 30.5, '#6a5a34');
    p.px(11.5, 8.5, '#6aaa3a'); // gan tau la
    p.px(23.5, 8.5, '#6aaa3a');
    p.px(14.5, 13.5, '#f0d070'); // anh sang tren qua cau
    p.px(5.5, 24.5, '#4aaa3a'); // gan la trau
  });
  blit(ctx, b, x, y, false, 1);
}

/** Vòng 24 — bà Tư ngồi ở sân làng ăn trầu: khăn xếp, áo bà ba nâu, khay trầu trước mặt */
export function drawGranny(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 26);
  const bob = Math.floor(time * 1.2) % 2;
  const b = bake('granny|' + bob, 44, 48, 22, 46, (p) => {
    p.zoom(2);
    // seated elder: crossed legs, brown ba ba, dark headscarf, betel tray with red lime pot
    p.ellipse(11, 21, 8, 2, '#5a3a1e');
    p.box(6, 14, 10, 6, '#6a4a3a');
    p.line(6, 17, 16, 17, '#5a3a2a', 1); // nep chan xep bang
    p.box(7, 10, 8, 5, '#7a5a48');
    p.rect(5, 11, 2, 3, '#7a5a48'); // tay dat len khay
    p.rect(15, 11, 2, 3, '#7a5a48');
    p.px(5, 14, '#d8a878'); // ban tay
    p.px(16, 14, '#d8a878');
    p.ball(11, 7, 3, 3, '#d8a878');
    p.ellipse(11, 5, 4, 2, '#34281a');
    p.line(8, 4, 14, 4, '#241a12', 1); // nep khan
    p.fx(10, 7, 1, 1, '#2a1a08');
    p.fx(12, 7, 1, 1, '#2a1a08');
    p.px(10, 6, '#ece4d2'); // anh sang trong mat
    p.px(12, 6, '#ece4d2');
    p.fx(11, 8, 1, 1, '#c89068'); // mui
    p.px(10, 9, '#7a2a20'); // mieng cuoi
    p.px(12, 9, '#7a2a20');
    p.px(7, 7, '#d8a878'); // tai
    p.px(15, 7, '#d8a878');
    p.px(10, 8, '#b89068'); // nep nhan duoi mat
    p.px(12, 8, '#b89068');
    p.box(16, 18, 5, 2, '#8a6a3a');
    p.ball(17, 17, 1, 1, '#c83a2a');
    p.px(18, 18, '#ece4d2'); // la trau tren khay
    p.px(19, 17, '#8a6a2a'); // hat cau
    p.px(18, 19, '#4a7a2a'); // la trau thu hai
    if (bob) p.ball(11, 8, 1, 1, '#c83a2a');
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawGranary(ctx: Ctx, x: number, y: number, rice: number) {
  footShadow(ctx, x, y, 44);
  const Z = 64 / 17;
  const b = bake(`granary|${Math.min(4, Math.floor(rice / 5))}`, 128, 128, 64, 124, (p) => {
    p.zoom(Z);
    // stilted rice store: 4 legs, plank body, thatch roof, sacks by the door
    p.box(6, 22, 3, 10, '#4a3218');
    p.box(25, 22, 3, 10, '#4a3218');
    p.box(4, 14, 26, 8, '#8a6a3a');
    p.dither(5, 15, 24, 6, '#6a4a2a', 2);
    p.line(4, 14, 30, 14, '#a8944a', 1);
    p.box(2, 8, 30, 6, '#b8964a');
    p.dither(3, 9, 28, 4, '#8a6a3a', 2);
    p.box(14, 16, 6, 6, '#3a2410');
    const sacks = Math.min(4, Math.floor(rice / 5));
    for (let k = 0; k < sacks; k++) p.ball(6 + k * 6, 30, 3, 3, '#e8dcc0');
    p.px(7.5, 15.5, '#3a2410'); // dinh dong van go
    p.px(27.5, 15.5, '#3a2410');
    p.px(5.5, 9.5, '#d4b050'); // mep rom mai
    p.px(6.5, 28.5, '#8a6a3a'); // day buoc bao lua
    p.px(14.5, 18.5, '#241a12'); // ban le cua kho
    p.px(19.5, 18.5, '#241a12');
    // Pha 2b: van go + dinh dong, soi rom mai, thang dua vao kho,
    // day buoc bao lua, hat gao roi duoi cua.
    for (const sx of [9, 15, 21, 27]) d1(p, Z, sx, 14, 1, 8, '#6a4a2a');
    for (const nx of [6, 14, 22, 30]) d1(p, Z, nx, 15, 1, 1, '#3a2410');
    for (let k = 0; k < 6; k++) d1(p, Z, 4 + k * 4, 9, 2, 1, '#d4b050'); // soi rom mai
    d1(p, Z, 30, 22, 1, 10, '#4a3218'); // thang dua: thanh doc
    d1(p, Z, 32, 22, 1, 10, '#4a3218');
    for (let k = 0; k < 4; k++) d1(p, Z, 30, 24 + k * 3, 3, 1, '#8a6a3a'); // bac thang
    for (let k = 0; k < sacks; k++) d1(p, Z, 6 + k * 6, 27, 2, 1, '#8a6a3a'); // day buoc bao lua
    d1(p, Z, 15, 32, 1, 1, '#e8dcc0'); // hat gao roi duoi cua
    d1(p, Z, 18, 32, 1, 1, '#e8dcc0');
  });
  blit(ctx, b, x, y, false, 0.53125);
}

export function drawLotusPond(ctx: Ctx, x: number, y: number, ready: boolean, growing: boolean, time: number, carp = 0) {
  footShadow(ctx, x, y, 76);
  const sway = Math.floor(time * 1.2) % 2;
  const Z = 12 / 5;
  const b = bake(`lotuspond|${ready ? 1 : 0}|${growing ? 1 : 0}|${sway}|${carp}`, 96, 64, 48, 58, (p) => {
    p.zoom(Z);
    // still pond water edged with mud
    p.ball(20, 19, 19, 6, '#3a5a4a');
    p.ball(20, 18, 17, 5, '#4a7a72');
    p.dither(6, 15, 28, 3, '#6a9a8a', 3);
    // Vong 12 — ca chep nuoi trong ao sen: be luc nho, to luc lon
    if (carp > 0) {
      const big = carp === 2;
      for (let k = 0; k < 2; k++) {
        const fx = (k ? 27 : 12) + (sway ? 1 : -1) * (k ? 1 : 0);
        const fy = k ? 20 : 17;
        const rw = big ? 3.4 : 2.4;
        const rh = big ? 2 : 1.4;
        p.ball(fx, fy, rw, rh, '#e88030');
        p.ball(fx - (k ? 1 : -1) * rw, fy, big ? 1.8 : 1.2, big ? 1.2 : 0.8, '#d86020');
        p.px(fx, fy - 1, '#ece4d2');
        if (big) p.fx(fx + 1, fy - 1, 1, 1, '#1a1008');
      }
    }
    if (!growing) return;
    // lotus leaves floating on the water
    for (let k = 0; k < 5; k++) {
      const lx = 8 + k * 6 + (k % 2);
      p.ball(lx, 18 - (k % 2) * 2, 3.4, 2, k % 2 ? '#3e7a32' : '#548a34');
    }
    // stalks: a pink bloom and seed pods when ready, green shoots while growing
    const h = ready ? 12 : 6;
    for (let k = 0; k < 3; k++) {
      const sx = 12 + k * 8;
      p.line(sx, 18, sx + (sway ? 1 : 0), 18 - h, '#3a6628');
      if (ready) {
        if (k === 1) {
          p.ball(sx, 18 - h - 1, 3, 2.4, '#e88aa8');
          p.fx(sx, 18 - h - 1, 1, 1, '#f0d040');
        } else {
          p.ball(sx, 18 - h - 1, 2.4, 1.4, '#7a9a4a');
          for (let j = 0; j < 3; j++) p.px(sx - 1 + j, 18 - h - 2, '#3a5a2a');
        }
      } else {
        p.px(sx, 18 - h, '#4a9a3a');
        p.px(sx + 1, 18 - h + 1, '#3a7a2a');
      }
    }
    p.px(10.5, 17.5, '#8fbcae'); // gon nuoc
    p.px(28.5, 19.5, '#8fbcae');
    p.px(8.5, 17.5, '#5aaa3a'); // gan la sen
    p.px(26.5, 17.5, '#5aaa3a');
    p.px(13.5, 5.5, '#d86a88'); // canh sen dam
    p.px(20.5, 23.5, '#34281a'); // bun ven ao
    // Pha 2b: gon nuoc quanh la, gan la sen, bun ven ao, canh sen roi.
    for (let k = 0; k < 5; k++) d1(p, Z, 8 + k * 6, 18, 2, 1, '#8fbcae'); // gon nuoc them
    d1(p, Z, 10, 16, 1, 2, '#3a6628'); // gan la sen them
    d1(p, Z, 26, 16, 1, 2, '#3a6628');
    d1(p, Z, 4, 22, 3, 1, '#34281a'); // bun ven ao them
    d1(p, Z, 34, 22, 3, 1, '#34281a');
    d1(p, Z, 30, 14, 1, 1, '#e88aa8'); // canh sen roi tren nuoc
    d1(p, Z, 16, 21, 1, 1, '#5aaa3a'); // la non moc ven ao
  });
  blit(ctx, b, x, y, false, 0.8333);
}

// ------------------------------------------------------------------ travelling healer (thay lang)// ------------------------------------------------------------------ nipa palm (dua nuoc)
export function drawNipa(ctx: Ctx, x: number, y: number, grown: boolean, time: number) {
  footShadow(ctx, x, y, 56);
  const sway = Math.floor(time * 1.2) % 2;
  const Z = 8 / 3;
  const b = bake(`nipa|${grown ? 1 : 0}|${sway}`, 96, 64, 45, 56, (p) => {
    p.zoom(Z);
    // muddy mound at the water's edge
    p.ball(17, 19, 13, 3, '#4a3020');
    p.ball(17, 18, 11, 2.4, '#5a4630');
    p.dither(8, 17, 18, 2, '#34281a', 2);
    // long arching fronds, three green tones, leaning with the wind
    const h = grown ? 15 : 8;
    const fronds: [number, number, number][] = [[-13, -4, -1], [-8, -9, -2], [-3, -11, 0], [3, -11, 1], [8, -9, 2], [13, -4, 1]];
    for (const [dx, dy, lean] of fronds) {
      const tipX = 17 + dx + (sway ? lean : 0);
      const tipY = 19 - Math.abs(dy) * (h / 11) - 2;
      const midX = 17 + Math.round(dx * 0.6) + (sway ? lean : 0);
      const midY = 19 - Math.round(Math.abs(dy) * (h / 11) * 0.55) - 1;
      p.line(17, 18, midX, midY, '#3a6628', 1);
      p.line(midX, midY, tipX, tipY, '#4a8a3a', 1);
      p.line(tipX - 2, tipY + 2, tipX + 2, tipY + 2, '#2e5228', 1);
    }
    if (grown) {
      // a round brown nipa fruit cluster nestled at the base
      p.ball(13, 16, 3, 2.6, '#6a4a2a');
      p.ball(13, 15, 2, 1.6, '#8a6a34');
      p.px(12, 15, '#3a2410');
      p.px(14, 16, '#3a2410');
    } else {
      // young shoots: short pale-green spikes
      for (let k = 0; k < 3; k++) p.line(14 + k * 3, 18, 14 + k * 3, 18 - 4, '#6aa84a', 1);
    }
    p.px(17.5, 12.5, '#2e5228'); // goc la dua nuoc
    p.px(12.5, 15.5, '#5a3a12'); // mat qua dua
    p.px(14.5, 16.5, '#5a3a12');
    p.px(20.5, 19.5, '#241a12'); // vet nut bun
    p.px(10.5, 18.5, '#34281a');
    // Pha 2b: goc la dua nuoc them, mat qua dua, vet nut bun, la non moc.
    d1(p, Z, 17, 13, 1, 1, '#2e5228'); // goc la them
    d1(p, Z, 12, 16, 1, 1, '#5a3a12'); // mat qua dua them
    d1(p, Z, 14, 17, 1, 1, '#5a3a12');
    d1(p, Z, 20, 20, 2, 1, '#241a12'); // vet nut bun them
    d1(p, Z, 24, 19, 2, 1, '#34281a');
    if (!grown) d1(p, Z, 17, 14, 1, 1, '#6aa84a'); // la non moc them
  });
  blit(ctx, b, x, y, false, 0.75);
}

// ------------------------------------------------------------------ travelling healer (thay lang)
export function drawHealer(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 40);
  const sway = Math.floor(time * 1.5) % 2;
  const Z = 8 / 3;
  const b = bake(`healer|${sway}`, 96, 96, 45, 77, (p) => {
    p.zoom(Z);
    // shoulder pole with two medicine baskets
    p.line(2, 10, 32, 10, '#8a6a34');
    p.box(2, 11, 8, 7, '#6a4a2a');
    p.line(3, 14, 9, 14, '#4a3218', 1); // nan gio thuoc
    p.px(5, 12, '#8a6a3a'); // la thuoc trong gio
    p.box(24, 11, 8, 7, '#6a4a2a');
    p.line(25, 14, 31, 14, '#4a3218', 1); // nan gio thuoc
    p.px(27, 12, '#c8a848'); // re thuoc trong gio
    p.dither(3, 12, 6, 4, '#457a40', 2);
    p.dither(25, 12, 6, 4, '#8a6a3a', 2);
    // old man under the pole: brown ao ba ba, white beard, conical hat
    p.rect(13, 12, 8, 12, '#5a3a1e');
    p.rect(14, 24, 3, 5, '#241a12');
    p.rect(18, 24, 3, 5, '#241a12');
    p.rect(14, 12, 6, 3, '#ece4d2');
    p.rect(15, 15, 4, 2, '#ece4d2');
    p.line(15, 16, 15, 18, '#c8b8a0', 1); // soi rau
    p.line(18, 16, 18, 18, '#c8b8a0', 1);
    p.rect(13, 8, 8, 4, '#d8c48a');
    p.line(13, 9, 21, 9, '#a8884a', 1); // vong dan non
    p.rect(10, 11, 14, 2, '#b8964a');
    p.rect(16, 4, 2, 4, '#8a6a34');
    p.rect(15, 8, 4, 3, '#d8a878'); // mat ong lang duoi vanh non
    p.px(16, 9, '#1a1008'); // mat
    p.px(18, 9, '#1a1008');
    p.px(16.5, 9, '#ece4d2'); // anh sang trong mat
    p.px(17, 10, '#b89068'); // mui
    p.px(14, 9, '#d8d0b0'); // tai
    p.px(21, 9, '#d8d0b0');
    p.px(16, 8, '#a89a8a'); // long may
    p.px(19, 8, '#a89a8a');
    p.px(16, 10, '#b89068'); // nep nhan duoi mat
    p.px(19, 10, '#b89068');

    p.px(16, 11, '#ece4d2'); // ria mep bac
    p.px(18, 11, '#ece4d2');
    p.px(14, 9, '#d8a878'); // tai
    // a gourd of medicine at his hip
    p.ball(21, 20, 2, 3, '#7a9a4a');
    p.px(20, 19, '#a8c878'); // anh sang tren bau thuoc
    p.line(16, 13, 16, 22, '#34281a', 1); // nep gap ao
    // Pha 2b: nan gio thuoc them, la thuoc, soi rau, vong dan non, bau thuoc.
    d1(p, Z, 3, 15, 6, 1, '#4a3218'); // nan gio thuoc them
    d1(p, Z, 25, 15, 6, 1, '#4a3218');
    d1(p, Z, 6, 12, 1, 1, '#8a6a3a'); // la thuoc them
    d1(p, Z, 28, 12, 1, 1, '#c8a848');
    d1(p, Z, 17, 17, 1, 2, '#c8b8a0'); // soi rau them
    d1(p, Z, 15, 9, 2, 1, '#a8884a'); // vong dan non them
    d1(p, Z, 19, 9, 2, 1, '#a8884a');
    d1(p, Z, 21, 19, 1, 1, '#a8c878'); // anh sang tren bau thuoc them
  });
  blit(ctx, b, x, y, false, 0.75);
}

// ------------------------------------------------------------------ cake seller (ba ban banh bo)
export function drawCakeSeller(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 42);
  const sway = Math.floor(time * 1.5) % 2;
  const b = bake(`cakeseller|${sway}`, 96, 96, 48, 77, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    // shoulder pole with two steamer baskets
    p.line(2, 10, 34, 10, '#8a6a34');
    // left basket: stacked bamboo steamers
    p.box(2, 11, 9, 8, '#a8944a');
    p.rect(2, 13, 9, 1, '#6a4a2a');
    p.line(3, 12, 10, 12, '#8a6a3a', 1); // nan xung hap
    p.rect(2, 16, 9, 1, '#6a4a2a');
    // right basket under a cloth cover
    p.box(25, 11, 9, 8, '#a8944a');
    p.rect(25, 11, 9, 3, '#e8d8b0');
    // old woman under the pole: purple ao ba ba, grey hair, conical hat
    p.rect(14, 12, 8, 12, '#6a4a8a');
    p.rect(13, 10, 2, 3, '#6a4a8a'); // tay chong ganh
    p.rect(21, 10, 2, 3, '#6a4a8a');
    p.px(13, 10, '#d8d0b0'); // ban tay nam don ganh
    p.px(22, 10, '#d8d0b0');
    p.line(17, 13, 17, 22, '#4a3470', 1); // nep gap ao
    p.px(18, 14, '#e8dcc0'); // cuc ao
    p.px(18, 18, '#e8dcc0');
    p.rect(15, 24, 3, 5, '#241a12');
    p.rect(19, 24, 3, 5, '#241a12');
    p.rect(15, 8, 6, 4, '#d8d0b0');
    p.rect(15, 24, 3, 5, '#241a12');
    p.rect(19, 24, 3, 5, '#241a12');
    p.rect(15, 28, 3, 1, '#34281a'); // de dep
    p.rect(19, 28, 3, 1, '#34281a');
    p.px(16, 28, '#6a4a2a'); // quai dep
    p.px(20, 28, '#6a4a2a');
    p.rect(15, 8, 6, 4, '#d8d0b0');
    p.px(16, 9, '#1a1008'); // mat
    p.px(19, 9, '#1a1008');
    p.rect(16.5, 9, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(19.5, 9, 0.5, 0.5, '#ece4d2');
    p.px(17, 10, '#b89068'); // mui
    p.px(14, 9, '#d8d0b0'); // tai
    p.px(21, 9, '#d8d0b0');
    p.px(16, 8, '#a89a8a'); // long may
    p.px(19, 8, '#a89a8a');
    p.px(16, 10, '#b89068'); // nep nhan duoi mat
    p.px(19, 10, '#b89068');

    p.line(16, 11, 18, 11, '#7a2a20', 1); // mieng
    p.rect(13, 5, 10, 3, '#d8c48a');
    p.line(14, 6, 22, 6, '#a8884a', 1); // vong dan non
    p.rect(17, 2, 2, 3, '#8a6a34');
    p.px(15, 5, '#a8884a'); // van la non
    p.px(20, 5, '#a8884a');
    p.line(14, 8, 14, 11, '#5a4a2a', 1); // day deo non
    // Pha 2b: nan xung hap them, cuc ao, vong dan non, quai dep.
    d1(p, Z, 3, 13, 6, 1, '#6a4a2a'); // nan xung hap them
    d1(p, Z, 3, 17, 6, 1, '#6a4a2a');
    d1(p, Z, 18, 15, 1, 1, '#e8dcc0'); // cuc ao them
    d1(p, Z, 18, 19, 1, 1, '#e8dcc0');
    d1(p, Z, 15, 6, 2, 1, '#a8884a'); // vong dan non them
    d1(p, Z, 19, 6, 2, 1, '#a8884a');
    d1(p, Z, 16, 29, 1, 1, '#6a4a2a'); // quai dep them
    d1(p, Z, 20, 29, 1, 1, '#6a4a2a');
  });
  blit(ctx, b, x, y, false, 0.75);
  // steam curling off the hot cakes, drawn live
  smoke(ctx, x - 12, y - 18, time, 2, 0.4, 0.5);
  smoke(ctx, x + 12, y - 18, time + 1, 2, 0.4, 0.5);
}

// ------------------------------------------------------------------ che vendor (ba ganh che dau xanh)
export function drawCheVendor(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 42);
  const sway = Math.floor(time * 1.5) % 2;
  const b = bake(`chevendor|${sway}`, 96, 96, 48, 77, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    // shoulder pole with two brass pots: green-bean che and coconut milk
    p.line(2, 10, 34, 10, '#8a6a34');
    // left pot: green-bean che, pale green with a ladle
    p.box(2, 11, 9, 8, '#7a8a4a');
    p.rect(2, 11, 9, 2, '#b8d89a');
    p.px(4, 11, '#6a8a2a'); // hat dau xanh
    p.px(7, 12, '#6a8a2a');
    p.px(6, 11, '#8ab84a'); // hat dau xanh non
    p.px(3, 12, '#8ab84a');
    p.line(6, 11, 6, 7, '#8a6a34');
    p.rect(5, 6, 3, 1, '#6a4a2a');
    // right pot: coconut milk, white with a cloth lid
    p.box(25, 11, 9, 8, '#c8c8b8');
    p.rect(25, 11, 9, 3, '#ece4d2');
    p.px(28, 12, '#f8f0e0'); // anh sang tren khan day
    p.px(27, 12, '#eef4e0'); // com dua trong sua
    p.px(30, 12, '#eef4e0');
    // old woman under the pole: green ao ba ba, grey hair, conical hat
    p.rect(14, 12, 8, 12, '#3a6a4a');
    p.rect(13, 10, 2, 3, '#3a6a4a'); // tay chong ganh
    p.rect(21, 10, 2, 3, '#3a6a4a');
    p.px(13, 10, '#d8d0b0'); // ban tay nam don ganh
    p.px(22, 10, '#d8d0b0');
    p.line(17, 13, 17, 22, '#2a4a34', 1); // nep gap ao
    p.px(18, 14, '#e8dcc0'); // cuc ao
    p.px(18, 18, '#e8dcc0');
    p.rect(15, 24, 3, 5, '#241a12');
    p.rect(19, 24, 3, 5, '#241a12');
    p.rect(15, 8, 6, 4, '#d8d0b0');
    p.rect(15, 24, 3, 5, '#241a12');
    p.rect(19, 24, 3, 5, '#241a12');
    p.rect(15, 28, 3, 1, '#34281a'); // de dep
    p.rect(19, 28, 3, 1, '#34281a');
    p.px(16, 28, '#6a4a2a'); // quai dep
    p.px(20, 28, '#6a4a2a');
    p.rect(15, 8, 6, 4, '#d8d0b0');
    p.px(16, 9, '#1a1008'); // mat
    p.px(19, 9, '#1a1008');
    p.rect(16.5, 9, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(19.5, 9, 0.5, 0.5, '#ece4d2');
    p.px(17, 10, '#b89068'); // mui
    p.line(16, 11, 18, 11, '#7a2a20', 1); // mieng
    p.rect(13, 5, 10, 3, '#d8c48a');
    p.line(14, 6, 22, 6, '#a8884a', 1); // vong dan non
    p.rect(17, 2, 2, 3, '#8a6a34');
    p.px(15, 5, '#a8884a'); // van la non
    p.px(20, 5, '#a8884a');
    p.line(14, 8, 14, 11, '#5a4a2a', 1); // day deo non
    // Pha 2b: hat dau xanh them, muong che, nap vai noi dua, vong dan non.
    d1(p, Z, 5, 12, 1, 1, '#6a8a2a'); // hat dau xanh them
    d1(p, Z, 8, 11, 1, 1, '#8ab84a');
    d1(p, Z, 6, 8, 1, 2, '#8a6a34'); // muong che them
    d1(p, Z, 27, 12, 4, 1, '#c8c8b8'); // nap vai noi dua them
    d1(p, Z, 15, 6, 2, 1, '#a8884a'); // vong dan non them
    d1(p, Z, 19, 6, 2, 1, '#a8884a');
  });
  blit(ctx, b, x, y, false, 0.75);
  // steam curling off the hot che, drawn live
  smoke(ctx, x - 12, y - 18, time, 2, 0.4, 0.5);
  smoke(ctx, x + 12, y - 18, time + 1, 2, 0.4, 0.5);
}

// ------------------------------------------------------------------ candy-pull vendor (ganh keo keo dem)
// Ba ban keo keo voi cay keo dai, hai dua nho bu lai xem.
export function drawKeoVendor(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 48);
  const sway = Math.floor(time * 1.5) % 2;
  const b = bake('keovendor|' + sway, 80, 60, 40, 58, (p) => {
    p.zoom(2);
    // shoulder pole with a candy tray and a hanging pull
    p.line(3, 10, 37, 10, '#8a6a34');
    // left: wooden candy box, pale amber
    p.box(3, 11, 9, 7, '#c89048');
    p.rect(3, 11, 9, 2, '#f0d090');
    // right: tray of cut candy sticks
    p.box(28, 11, 9, 7, '#a87838');
    p.rect(29, 12, 2, 5, '#f8e8b0');
    p.rect(32, 12, 2, 5, '#e8a8b0');
    p.rect(35, 12, 2, 5, '#f8e8b0');
    // the pulled candy: a long pale strand the seller stretches
    p.line(16, 8 - sway, 24, 8 + sway, '#f8e8c0');
    p.px(20, 8, '#ece4d2'); // anh sang tren soi keo
    p.rect(15, 7 - sway, 2, 2, '#f8e8c0');
    // old woman under the pole: pink ao ba ba, grey hair, conical hat
    p.rect(16, 12, 8, 12, '#c86a7a');
    p.rect(16, 9, 2, 3, '#c86a7a'); // tay keo keo
    p.rect(22, 9, 2, 3, '#c86a7a');
    p.px(16, 8, '#d8d0b0'); // ban tay keo soi keo
    p.px(23, 8, '#d8d0b0');
    p.rect(17, 24, 3, 5, '#241a12');
    p.rect(21, 24, 3, 5, '#241a12');
    p.rect(17, 28, 3, 1, '#34281a'); // de dep
    p.rect(21, 28, 3, 1, '#34281a');
    p.px(18, 28, '#6a4a2a'); // quai dep
    p.px(22, 28, '#6a4a2a');
    p.rect(17, 8, 6, 4, '#d8d0b0');
    p.px(18, 9, '#1a1008'); // mat
    p.px(21, 9, '#1a1008');
    p.rect(18.5, 9, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(21.5, 9, 0.5, 0.5, '#ece4d2');
    p.px(19, 10, '#b89068'); // mui
    p.line(18, 11, 20, 11, '#7a2a20', 1); // mieng
    p.px(16, 9, '#d8d0b0'); // tai
    p.px(23, 9, '#d8d0b0');
    p.px(18, 8, '#a89a8a'); // long may
    p.px(21, 8, '#a89a8a');
    p.px(18, 10, '#b89068'); // nep nhan duoi mat
    p.px(21, 10, '#b89068');
    p.rect(15, 5, 10, 3, '#d8c48a');
    p.line(16, 6, 24, 6, '#a8884a', 1); // vong dan non
    p.rect(19, 2, 2, 3, '#8a6a34');
    p.px(17, 5, '#a8884a'); // van la non
    p.px(22, 5, '#a8884a');
    p.line(16, 8, 16, 11, '#5a4a2a', 1); // day deo non
    // two kids crowding round to watch: small, one in blue, one in yellow
    p.rect(8, 18, 5, 8, '#3a6ab8');
    p.rect(9, 14, 4, 4, '#e8c8a0');
    p.px(10, 15, '#1a1008'); // mat dua tre
    p.px(12, 15, '#1a1008');
    p.rect(9, 13, 4, 1, '#1c1612'); // toc dua tre
    p.px(11, 16, '#c89068'); // mui
    p.line(10, 17, 12, 17, '#7a2a20', 1); // mieng
    p.rect(7, 19, 1, 4, '#3a6ab8'); // tay dua tre
    p.rect(9, 29, 2, 1, '#34281a'); // de dep
    p.rect(11, 29, 2, 1, '#34281a');
    p.rect(9, 26, 2, 3, '#241a12');
    p.rect(11, 26, 2, 3, '#241a12');
    p.rect(31, 18, 5, 8, '#d8a83a');
    p.rect(32, 14, 4, 4, '#c8a888');
    p.px(33, 15, '#1a1008'); // mat dua tre
    p.px(35, 15, '#1a1008');
    p.rect(32, 13, 4, 1, '#1c1612'); // toc dua tre
    p.px(34, 16, '#c89068'); // mui
    p.line(33, 17, 35, 17, '#7a2a20', 1); // mieng
    p.rect(36, 19, 1, 4, '#d8a83a'); // tay dua tre
    p.rect(32, 29, 2, 1, '#34281a'); // de dep
    p.rect(34, 29, 2, 1, '#34281a');
    p.rect(32, 26, 2, 3, '#241a12');
    p.rect(34, 26, 2, 3, '#241a12');
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ rice cart (xe cho lua trau keo)
// Wooden cart with two big spoked wheels, loaded with golden rice sheaves.
export function drawRiceCart(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 70);
  const Z = 24 / 11;
  const b = bake('ricecart', 96, 64, 48, 55, (p) => {
    p.zoom(Z);
    // bed planks
    p.box(6, 8, 32, 4, '#8a6a3a');
    p.rect(6, 8, 32, 1, '#a8884a');
    // side rails
    p.rect(6, 5, 32, 2, '#6a4a2a');
    // rice sheaves piled golden on the bed
    p.rect(10, 1, 10, 5, '#e8c848');
    p.rect(12, 0, 6, 2, '#f0d868');
    p.rect(24, 2, 10, 4, '#d8b838');
    p.rect(26, 1, 6, 2, '#e8c848');
    // shafts reaching forward to the buffalo
    p.line(38, 10, 44, 12, '#6a4a2a');
    p.line(38, 12, 44, 12, '#6a4a2a');
    // two big spoked wheels
    p.rect(8, 12, 10, 10, '#5a3a1e');
    p.rect(10, 14, 6, 6, '#8a6a3a');
    p.rect(12, 16, 2, 2, '#3a2410');
    p.rect(28, 12, 10, 10, '#5a3a1e');
    p.rect(30, 14, 6, 6, '#8a6a3a');
    p.rect(32, 16, 2, 2, '#3a2410');
    p.line(10, 17, 16, 17, '#6a4a2a', 1); // nan hoa xe
    p.line(30, 17, 36, 17, '#6a4a2a', 1);
    p.line(13, 14, 13, 20, '#6a4a2a', 1);
    p.line(33, 14, 33, 20, '#6a4a2a', 1);
    p.px(14.5, 2.5, '#f0d868'); // hat lua roi
    p.px(28.5, 3.5, '#f0d868');
    p.px(40.5, 11.5, '#c8b890'); // day buoc cang xe
    p.px(8.5, 9.5, '#3a2410'); // dinh dong san xe
    p.px(35.5, 9.5, '#3a2410');
    // Pha 2b: nan hoa xe them, van san xe, day buoc bo lua, hat lua roi.
    d1(p, Z, 10, 15, 6, 1, '#6a4a2a'); // nan hoa xe them
    d1(p, Z, 30, 15, 6, 1, '#6a4a2a');
    d1(p, Z, 13, 12, 1, 6, '#6a4a2a');
    d1(p, Z, 33, 12, 1, 6, '#6a4a2a');
    d1(p, Z, 12, 8, 2, 1, '#6a4a2a'); // van san xe them
    d1(p, Z, 28, 8, 2, 1, '#6a4a2a');
    d1(p, Z, 14, 2, 1, 2, '#8a6a3a'); // day buoc bo lua
    d1(p, Z, 28, 3, 1, 2, '#8a6a3a');
    d1(p, Z, 16, 3, 1, 1, '#f0d868'); // hat lua roi them
    d1(p, Z, 32, 4, 1, 1, '#f0d868');
    d1(p, Z, 40, 12, 2, 1, '#c8b890'); // day buoc cang xe them
  });
  blit(ctx, b, x, y, false, 0.9167);
}

// ------------------------------------------------------------------ buffalo leaf roof (mai la che nang cho trau)
export function drawBuffaloRoof(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 110);
  const Z = 64 / 31;
  const b = bake('buffaloroof', 128, 128, 64, 103, (p) => {
    p.zoom(Z);
    // four bamboo poles holding a thatched leaf roof
    p.bamboo(4, 18, 4, 30, '#8a7a3a');
    p.bamboo(57, 18, 4, 30, '#8a7a3a');
    p.bamboo(10, 14, 4, 34, '#8a7a3a');
    p.bamboo(51, 14, 4, 34, '#8a7a3a');
    // leaf thatch: layered palm leaves sloping down both sides
    p.ball(31, 12, 30, 7, '#4a7a2a');
    p.ball(31, 9, 26, 6, '#548a34');
    p.ball(31, 6, 20, 5, '#6a9a3a');
    for (let k = 0; k < 14; k++) {
      const lx = 6 + ((k * 9) % 50);
      p.line(lx, 12, lx - 2, 17, k % 2 ? '#3a6628' : '#7aaa42');
    }
    // a ridge of dried leaves along the top
    p.rect(14, 2, 34, 2, '#c8a444');
    p.rect(18, 4, 26, 1, '#a88834');
    p.px(20.5, 10.5, '#7aaa42'); // gan la co
    p.px(40.5, 11.5, '#3a6628');
    p.px(5.5, 20.5, '#6a4a2a'); // day buoc cot tre
    p.px(58.5, 20.5, '#6a4a2a');
    p.px(24.5, 2.5, '#e8c860'); // rom song mai
    p.px(38.5, 2.5, '#a88834');
    // Pha 2b: gan la co tren mai, mat tre tren cot, rom song mai,
    // day buoc cot, bau kho treo duoi mai.
    for (let k = 0; k < 8; k++) d1(p, Z, 8 + k * 6, 12, 1, 2, '#3a6628'); // gan la co them
    for (const px of [4, 57, 10, 51]) d1(p, Z, px + 1, 20, 1, 2, '#6a4a2a'); // mat tre tren cot
    d1(p, Z, 16, 2, 2, 1, '#e8c860'); // rom song mai them
    d1(p, Z, 44, 2, 2, 1, '#e8c860');
    d1(p, Z, 5, 19, 3, 1, '#6a4a2a'); // day buoc cot them
    d1(p, Z, 57, 19, 3, 1, '#6a4a2a');
    d1(p, Z, 31, 18, 3, 4, '#c8a444'); // bau kho treo duoi mai
    d1(p, Z, 32, 18, 1, 1, '#a88834');
  });
  blit(ctx, b, x, y, false, 0.96875);
}

// ------------------------------------------------------------------ scholar (ong do viet so)
// ------------------------------------------------------------------ star priestess (ba do cung sao dem ram)
// Ba do ao dai nau, khan dong, truoc mat la ban cung nho voi nen va sao giay.
export function drawStarPriestess(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 44);
  const flick = Math.floor(time * 6) % 2;
  const b = bake('starpriestess|' + flick, 72, 60, 36, 58, (p) => {
    p.zoom(2);
    // low altar table with candles and paper stars
    p.box(6, 20, 24, 4, '#6a4a2a');
    p.line(6, 22, 30, 22, '#4a2a14', 1); // van go ban
    p.rect(6, 24, 2, 5, '#4a2a14');
    p.rect(28, 24, 2, 5, '#4a2a14');
    // two candles, flames glow (fx skips the outline)
    p.rect(9, 15, 2, 5, '#ece4d2');
    p.px(9, 20, '#ece4d2'); // sap nen chay
    p.px(9, 16, '#fff8e0'); // anh sang tren nen
    p.fx(10, 13, 1, 1, '#ffd27a');
    p.rect(25, 15, 2, 5, '#ece4d2');
    p.px(25, 16, '#fff8e0'); // anh sang tren nen
    p.fx(26, 13, 1, 1, '#ffd27a');
    // paper stars on the altar, gold on red
    p.rect(15, 17, 6, 3, '#c8321e');
    p.rect(17, 18, 2, 1, '#ffd27a');
    p.px(16, 17, '#ffd27a'); // canh sao giay
    p.rect(21, 18, 3, 2, '#c8321e'); // sao giay thu hai
    p.px(22, 18, '#ffd27a');
    // old priestess behind the table: brown ao dai, grey hair, black khan dong
    p.rect(13, 8, 10, 12, '#7a5230');
    p.rect(15, 4, 6, 4, '#d8d0b0');
    p.px(16, 5, '#1a1008'); // mat
    p.px(19, 5, '#1a1008');
    p.rect(16.5, 5, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(19.5, 5, 0.5, 0.5, '#ece4d2');
    p.px(17, 6, '#b89068'); // mui
    p.line(16, 7, 18, 7, '#7a2a20', 1); // mieng
    p.rect(13, 2, 10, 3, '#1a2220');
    p.line(14, 3, 22, 3, '#3a3a3a', 1); // nep khan dong
    p.rect(17, 0, 2, 2, '#1a2220');
    p.px(14, 6, '#d8d0b0'); // tai
    p.px(21, 6, '#d8d0b0');
    p.px(16, 5, '#a89a8a'); // long may
    p.px(19, 5, '#a89a8a');
    // star wand in her hand
    p.rect(21, 10, 3, 3, '#7a5230'); // tay cam gay sao
    p.px(23, 9, '#d8d0b0'); // ban tay
    p.line(23, 12, 25, 6, '#8a6a34');
    p.fx(25, 5, 1, 1, '#ffd27a');
    p.px(25, 5, '#fff6c0'); // loi sao tren gay
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawScholar(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 44);
  const sway = Math.floor(time * 1.5) % 2;
  const Z = 8 / 3;
  const b = bake(`scholar|${sway}`, 96, 96, 48, 77, (p) => {
    p.zoom(Z);
    // low writing table with red paper, inkstone and brush
    p.box(6, 20, 24, 4, '#6a4a2a');
    p.line(6, 22, 30, 22, '#4a2a14', 1); // van go ban
    p.rect(6, 24, 2, 5, '#4a2a14');
    p.rect(28, 24, 2, 5, '#4a2a14');
    p.rect(10, 16, 8, 4, '#c8321e');
    p.rect(11, 17, 6, 2, '#ece4d2');
    p.px(12, 17, '#1a2220'); // net muc
    p.px(14, 18, '#1a2220');
    p.px(12, 18, '#1a2220'); // net muc thu hai
    p.px(16, 17, '#1a2220');
    p.ball(24, 18, 2, 1.4, '#1a2220');
    p.px(24, 17, '#3a3a3a'); // anh sang tren nghien muc
    p.rect(22, 11, 4, 2, '#2a2a3a'); // tay cam but
    p.px(26, 11, '#ece4d2'); // ban tay
    p.line(26, 18, 28 + sway, 12, '#8a6a34');
    // old scholar behind the table: dark ao dai, white beard, black khan xep
    p.rect(13, 8, 10, 12, '#2a2a3a');
    p.rect(15, 4, 6, 4, '#ece4d2');
    p.px(16, 5, '#1a1008'); // mat
    p.px(19, 5, '#1a1008');
    p.rect(16.5, 5, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(19.5, 5, 0.5, 0.5, '#ece4d2');
    p.px(17, 6, '#b89068'); // mui
    p.rect(16, 8, 4, 3, '#ece4d2');
    p.line(17, 9, 17, 10, '#c8b8a0', 1); // soi rau
    p.line(19, 9, 19, 10, '#c8b8a0', 1);
    p.rect(13, 2, 10, 3, '#1a2220');
    p.line(14, 3, 22, 3, '#3a3a3a', 1); // nep khan xep
    p.rect(17, 0, 2, 2, '#1a2220');
    p.px(14, 6, '#ece4d2'); // tai
    p.px(21, 6, '#ece4d2');
    p.px(16, 5, '#a89a8a'); // long may
    p.px(19, 5, '#a89a8a');
    // Pha 2b: net muc tren giay, soi rau them, nep khan xep, van go ban.
    d1(p, Z, 12, 18, 1, 1, '#1a2220'); // net muc tren giay them
    d1(p, Z, 14, 17, 1, 1, '#1a2220');
    d1(p, Z, 18, 9, 1, 2, '#c8b8a0'); // soi rau them
    d1(p, Z, 16, 3, 2, 1, '#3a3a3a'); // nep khan xep them
    d1(p, Z, 20, 3, 2, 1, '#3a3a3a');
    d1(p, Z, 8, 21, 2, 1, '#4a2a14'); // van go ban them
    d1(p, Z, 26, 21, 2, 1, '#4a2a14');
    d1(p, Z, 24, 16, 1, 1, '#3a3a3a'); // anh sang tren nghien muc them
  });
  blit(ctx, b, x, y, false, 0.75);
}

// ------------------------------------------------------------------ hat-weaving mat (chieu dan non la)
export function drawHatWeave(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 70);
  const Z = 8 / 3;
  const b = bake('hatweave', 96, 64, 48, 51, (p) => {
    p.zoom(Z);
    // a low woven mat with palm leaves to split and a stack of finished hats
    p.box(2, 14, 32, 4, '#a8884a');
    p.dither(3, 15, 30, 2, '#6a4a2a', 2);
    p.bamboo(2, 13, 32, 1, BAMBOO, 8);
    // green palm leaves fanned out, half-split into strips
    for (let k = 0; k < 4; k++) p.line(6 + k * 6, 14, 4 + k * 6, 4 + (k % 2) * 2, k % 2 ? '#4a9a3a' : '#3a7a2a', 1);
    p.line(10, 14, 12, 6, '#6aaa3e', 1);
    p.line(26, 14, 28, 8, '#4a9a3a', 1);
    // a finished nón lá, cone and wide brim, leaning on the mat
    p.ellipse(28, 13, 6, 2, '#e2cf96');
    p.line(28, 13, 28, 5, '#f0e0a8', 1);
    p.line(28, 5, 23, 13, '#c8a060', 1);
    p.line(28, 5, 33, 13, '#c8a060', 1);
    p.line(25, 9, 31, 9, '#8a6a34', 1);
    // a half-finished hat: loose strips curling off the frame
    p.ellipse(13, 15, 4, 1, '#d8c078');
    p.line(13, 15, 15, 10, '#e2cf96', 1);
    p.line(15, 10, 18, 13, '#c8a060', 1);
    p.line(6, 16.5, 30, 16.5, '#8a6a3a', 1); // soi chieu ngang
    p.px(8.5, 10.5, '#6aaa3e'); // la co xe
    p.px(24.5, 11.5, '#5a8a3e');
    p.px(24.5, 12.5, '#f0e0a8'); // vien non la
    p.px(32.5, 12.5, '#f0e0a8');
    p.px(13.5, 13.5, '#a8884a'); // day buoc non do
    // Pha 2b: soi chieu them, la co xe, vien non la, day buoc non do.
    d1(p, Z, 6, 17, 6, 1, '#8a6a3a'); // soi chieu them
    d1(p, Z, 24, 17, 6, 1, '#8a6a3a');
    d1(p, Z, 8, 11, 1, 1, '#6aaa3e'); // la co xe them
    d1(p, Z, 24, 12, 1, 1, '#5a8a3e');
    d1(p, Z, 25, 13, 2, 1, '#f0e0a8'); // vien non la them
    d1(p, Z, 31, 13, 2, 1, '#f0e0a8');
    d1(p, Z, 12, 14, 2, 1, '#a8884a'); // day buoc non do them
  });
  blit(ctx, b, x, y, false, 0.75);
}

// ------------------------------------------------------------------ fireside gathering (ba con quay quan ben bep lua dem)
export function drawFiresideFolk(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 60);
  const frame = Math.round(Math.sin(time * 1.2)) + 1;
  const b = bake('fireside|' + frame, 68, 32, 34, 30, (p) => {
    p.zoom(2);
    // two villagers sitting cross-legged by the fire, heads bobbing as they listen
    const bob = frame - 1;
    p.ball(8, 4 + bob, 2.4, 2.4, '#c98e5c');
    p.px(7, 4 + bob, '#1a1008'); // mat
    p.px(9, 4 + bob, '#1a1008');
    p.px(8, 5 + bob, '#c89068'); // mui
    p.line(7, 6 + bob, 9, 6 + bob, '#7a2a20', 1); // mieng
    p.px(7, 3 + bob, '#1a2220'); // long may
    p.px(9, 3 + bob, '#1a2220');
    p.rect(6, 1 + bob, 4, 2, '#1a2220');
    p.box(5, 6, 6, 7, '#3a6a5a');
    p.rect(10, 8, 3, 2, '#3a6a5a'); // tay huong bep lua
    p.px(13, 9, '#c98e5c'); // ban tay
    p.line(7, 8, 7, 12, '#2a4a3a', 1); // nep gap ao
    p.rect(4, 12, 8, 2, '#262422');
    p.line(6, 12, 10, 12, '#3a3438', 1); // nep chan xep bang
    p.ball(26, 4 - bob, 2.4, 2.4, '#d29a68');
    p.px(25, 4 - bob, '#1a1008'); // mat
    p.px(27, 4 - bob, '#1a1008');
    p.px(26, 5 - bob, '#c89068'); // mui
    p.line(25, 6 - bob, 27, 6 - bob, '#7a2a20', 1); // mieng
    p.px(25, 3 - bob, '#34281a'); // long may
    p.px(27, 3 - bob, '#34281a');
    p.rect(24, 1 - bob, 4, 2, '#34281a');
    p.box(23, 6, 6, 7, '#8a3a26');
    p.rect(21, 8, 3, 2, '#8a3a26'); // tay huong bep lua
    p.px(21, 9, '#d29a68'); // ban tay
    p.line(25, 8, 25, 12, '#6a2a1e', 1); // nep gap ao
    p.rect(22, 12, 8, 2, '#262422');
    p.line(24, 12, 28, 12, '#3a3438', 1); // nep chan xep bang
    // a clay pot between them, warming by the fire
    p.ball(17, 12, 3, 2.4, '#5a3a1e');
    p.rect(15, 9, 4, 1, '#8a5a32');
    p.px(16, 11, '#8a5a32'); // vien noi dat
    p.rect(16, 8, 2, 1, '#3a2410'); // nap noi dat
    p.px(17, 7, '#e8e8e0'); // hoi nong
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ paper kite (dieu giay tre con tha)

export function drawPaperKite(ctx: Ctx, x: number, y: number, time: number, wind: number) {
  const frame = Math.round(Math.sin(time * 1.5)) + 1;
  const b = bake(`kite|${frame}`, 24, 28, 12, 12, (p) => {
    p.zoom(2);
    const sway = frame - 1;
    // a diamond paper kite, red with a yellow spine, tail bows fluttering below
    p.line(6 + sway, 0, 6 + sway, 9, '#e8c050', 1);
    p.line(1 + sway, 4, 11 + sway, 4, '#e8c050', 1);
    p.line(6 + sway, 0, 11 + sway, 4, '#d83a22', 1);
    p.line(11 + sway, 4, 6 + sway, 9, '#d83a22', 1);
    p.line(6 + sway, 9, 1 + sway, 4, '#b8321e', 1);
    p.line(1 + sway, 4, 6 + sway, 0, '#b8321e', 1);
    p.rect(5 + sway, 3, 2, 2, '#ffd060');
    p.line(6 + sway, 9, 6 - sway, 13, '#c8b890', 1);
    p.rect(5 - sway, 11, 2, 1, '#e8c050');
    p.rect(6 - sway, 13, 2, 1, '#e8c050');
    p.px(5.5, 4.5, '#ffd060'); // mat giay dieu
    p.px(7.5, 4.5, '#ffd060');
    p.px(6.5, 12.5, '#d83a22'); // nut day duoi dieu
    p.px(5.5, 1.5, '#f06050'); // mep giay rach nhe
  });
  blit(ctx, b, x, y, false, 1);
  // the string down to the child on the ground, bowed by the wind
  ctx.fillStyle = '#c8b890';
  const dx = Math.round(wind * 40);
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const sx = Math.round((x + dx * t * t) / 2) * 2;
    const sy = Math.round((y + 10 + t * 100) / 2) * 2;
    ctx.fillRect(sx, sy, 2, 2);
  }
}



// ------------------------------------------------------------------ quán cà phê cóc

export function drawCafe(ctx: Ctx, x: number, y: number, open: boolean, time: number) {
  footShadow(ctx, x, y, 84, 0.26); // mapscale step 3: bong theo quan to
  const Z = 12 / 5;
  const b = bake(`cafe|${open ? 1 : 0}`, 96, 96, 48, 84, (p) => {
    p.zoom(Z);
    // umbrella pole and the faded red-and-cream umbrella
    p.rect(19, 6, 2, 29, '#3a3a3a');
    if (open) {
      for (let k = 0; k < 10; k++) {
        const c = k % 2 ? '#c84a3a' : '#e8d8b0';
        const w = k < 5 ? 2 + k * 3 : 2 + (9 - k) * 3;
        p.rect(20 - w, 2 + k, w, 1, c);
        p.rect(20, 2 + k, w, 1, k % 2 ? '#e8d8b0' : '#c84a3a');
      }
      p.rect(4, 11, 32, 1, '#8a2a1e');
      for (let k = 0; k < 8; k++) p.px(5 + k * 4, 12, '#8a2a1e'); // scalloped edge
      p.px(20, 1, '#3a3a3a');
    }
    // a low wooden table with two glasses of cà phê sữa đá and a dented kettle
    p.plank(12, 22, 16, 2, WOOD, 7);
    p.rect(13, 24, 1, 8, WOOD_D);
    p.rect(26, 24, 1, 8, WOOD_D);
    if (open) {
      p.rect(15, 19, 2, 3, '#5a3018');
      p.rect(15, 19, 2, 1, '#e8dcc0');
      p.px(15, 20, '#e8f0f0');
      p.rect(19, 19, 2, 3, '#5a3018');
      p.rect(19, 19, 2, 1, '#e8dcc0');
      p.ball(24, 20, 2, 1.6, '#9aa0a0');
      p.px(26, 19, '#9aa0a0');
      p.rect(23, 18, 2, 1, '#6a6a6a');
    }
    // the plastic stools, blue, red and yellow
    for (const [sx, c] of [[3, '#3a7ac8'], [31, '#c83a3a'], [8, '#e8c040']] as const) {
      p.box(sx, 27, 6, 2, c);
      p.rect(sx, 29, 1, 5, shade(c, 0.75));
      p.rect(sx + 5, 29, 1, 5, shade(c, 0.75));
    }
    // a crate of coffee beans and a sign
    p.box(30, 16, 7, 6, WOOD);
    p.rect(31, 17, 5, 2, '#3a2410');
    p.box(1, 16, 7, 5, '#e8dcc0');
    p.rect(2, 17, 5, 1, '#6a3a1a');
    p.rect(2, 19, 4, 1, '#6a3a1a');
    p.px(12.5, 6.5, '#a8322a'); // xuong du do
    p.px(28.5, 6.5, '#a8322a');
    p.px(16.5, 18.5, '#e8f0f0'); // ong hut
    p.px(5.5, 28.5, '#2a5a9a'); // vet xuoc ghe nhua
    p.px(32.5, 18.5, '#2a1808'); // hat ca phe
    p.px(34.5, 19.5, '#2a1808');
    p.px(2.5, 17.5, '#34281a'); // dinh bang hieu
    // Pha 2b: nan du ca phe, van go ban, ong hut, hat ca phe roi,
    // vet xuoc ghe, chu tren bang hieu.
    if (open) for (let k = 0; k < 8; k++) d1(p, Z, 6 + k * 4, 4 + (k % 2), 1, 6, k % 2 ? '#e8d8b0' : '#c84a3a'); // nan du
    d1(p, Z, 13, 23, 14, 1, WOOD_D); // van go ban
    d1(p, Z, 16, 19, 1, 1, '#e8f0f0'); // ong hut them
    d1(p, Z, 31, 22, 1, 1, '#2a1808'); // hat ca phe roi duoi ban
    d1(p, Z, 33, 22, 1, 1, '#2a1808');
    d1(p, Z, 4, 28, 2, 1, '#2a5a9a'); // vet xuoc ghe them
    d1(p, Z, 32, 28, 2, 1, '#8a2a1e'); // vet xuoc ghe do
    d1(p, Z, 2, 18, 5, 1, '#6a3a1a'); // chu tren bang hieu them
  });
  blit(ctx, b, x, y, false, 1);
  if (open) smoke(ctx, x + 10, y - 41, time, 2, 0.35, 0.4); // mapscale step 3: khoi tren du to
}

// ------------------------------------------------------------------ hammock

export function drawHammock(ctx: Ctx, x: number, y: number, time: number, napped: boolean) {
  footShadow(ctx, x, y, 96, 0.26);
  const sway = Math.round(Math.sin(time * 1.4) * 1.5);
  const Z = 32 / 13;
  const b = bake(`hammock|${sway}|${napped ? 1 : 0}`, 128, 96, 64, 66, (p) => {
    p.zoom(Z);
    // two stout posts with forked tops
    for (const px of [2, 47]) {
      p.rect(px, 2, 3, 25, WOOD);
      p.rect(px, 2, 1, 25, shade(WOOD, 1.25));
      p.px(px - 1, 1, WOOD);
      p.px(px + 3, 1, WOOD);
    }
    // a woven net hammock sagging between them, red, yellow and blue stripes
    const cols = ['#c83a2a', '#e8c040', '#3a7ac8', '#ece4d2'];
    for (let k = 0; k <= 40; k++) {
      const sag = Math.round(Math.sin((k / 40) * Math.PI) * 10);
      const hx = 5 + k + Math.round(Math.sin((k / 40) * Math.PI) * sway);
      p.px(hx, 4 + sag, cols[Math.floor(k / 4) % 4]);
      p.px(hx, 5 + sag, shade(cols[Math.floor(k / 4) % 4], 0.8));
      if (k % 3 === 0) p.px(hx, 6 + sag, '#d8c8a0');
    }
    // end cords
    p.line(5, 4, 8, 6, '#d8c8a0');
    p.line(46, 4, 43, 6, '#d8c8a0');
    // a nón lá left on the hammock after a nap
    if (napped) {
      p.ellipse(28 + sway, 12, 4, 1.5, '#e8d8a0');
      p.px(28 + sway, 11, '#c8b070');
    }
    p.px(14.5, 9.5, '#d8c8a0'); // nut luoi vong
    p.px(34.5, 9.5, '#d8c8a0');
    p.px(3.5, 10.5, '#5a3a1e'); // vong than cot
    p.px(48.5, 10.5, '#5a3a1e');
    p.px(6.5, 5.5, '#a89878'); // day buoc dau vong
    p.px(44.5, 5.5, '#a89878');
    // Pha 2b: nut luoi vong them, vong than cot, day buoc dau vong, co duoi chan cot.
    for (let k = 0; k < 6; k++) d1(p, Z, 10 + k * 6, 12, 1, 1, '#d8c8a0'); // nut luoi vong them
    d1(p, Z, 3, 12, 2, 1, '#5a3a1e'); // vong than cot them
    d1(p, Z, 48, 12, 2, 1, '#5a3a1e');
    d1(p, Z, 6, 6, 2, 1, '#a89878'); // day buoc dau vong them
    d1(p, Z, 44, 6, 2, 1, '#a89878');
    d1(p, Z, 2, 27, 2, 1, '#5a3a1e'); // dat duoi chan cot
    d1(p, Z, 48, 27, 2, 1, '#5a3a1e');
  });
  blit(ctx, b, x, y, false, 0.8125);
}

export function drawSwing(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 60, 0.26);
  const sway = Math.round(Math.sin(time * 1.8) * 3);
  const Z = 12 / 5;
  const b = bake(`swing|${sway}|${played ? 1 : 0}`, 96, 96, 48, 79, (p) => {
    p.zoom(Z);
    // two bamboo posts + a crossbar, ropes and a wooden seat
    for (const px of [4, 33]) {
      p.rect(px, 4, 3, 29, WOOD);
      p.rect(px, 4, 1, 29, shade(WOOD, 1.25));
    }
    p.rect(2, 2, 36, 3, WOOD);
    p.rect(2, 2, 36, 1, shade(WOOD, 1.3));
    // ropes hanging from the crossbar, swaying
    p.line(12, 5, 12 + sway, 20, '#d8c8a0');
    p.line(26, 5, 26 + sway, 20, '#d8c8a0');
    // wooden seat
    p.rect(10 + sway, 20, 18, 3, '#8a5a30');
    p.rect(10 + sway, 20, 18, 1, '#a87040');
    // a non la left on the seat after playing
    if (played) {
      p.ellipse(19 + sway, 19, 4, 1.5, '#e8d8a0');
      p.px(19 + sway, 18, '#c8b070');
    }
    p.px(5.5, 3.5, '#3a2410'); // bulong xa ngang
    p.px(34.5, 3.5, '#3a2410');
    p.px(12.5, 8.5, '#a89878'); // nut day du
    p.px(26.5, 8.5, '#a89878');
    p.line(14, 21.5, 24, 21.5, '#6a3a20', 1); // van go mat ghe
    // Pha 2b: bulong xa ngang them, nut day du, van go mat ghe, vong cot tre.
    d1(p, Z, 6, 3, 1, 1, '#3a2410'); // bulong xa ngang them
    d1(p, Z, 34, 3, 1, 1, '#3a2410');
    d1(p, Z, 12, 9, 2, 1, '#a89878'); // nut day du them
    d1(p, Z, 26, 9, 2, 1, '#a89878');
    d1(p, Z, 14, 22, 2, 1, '#6a3a20'); // van go mat ghe them
    d1(p, Z, 22, 22, 2, 1, '#6a3a20');
    d1(p, Z, 4, 12, 2, 1, '#3a2410'); // vong cot tre
    d1(p, Z, 33, 12, 2, 1, '#3a2410');
  });
  blit(ctx, b, x, y, false, 0.8333);
}

export function drawTugRope(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 70, 0.26);
  const sway = Math.round(Math.sin(time * 1.4) * 2);
  const Z = 24 / 11;
  const b = bake(`tugrope|${sway}|${played ? 1 : 0}`, 96, 64, 48, 33, (p) => {
    p.zoom(Z);
    // two short stakes with a thick rope between them and a red cloth tied in the middle
    for (const px of [2, 39]) {
      p.rect(px, 4, 3, 11, WOOD);
      p.rect(px, 4, 1, 11, shade(WOOD, 1.25));
    }
    p.line(4, 12, 40, 12, '#c8b890', 2);
    p.line(4, 13, 40, 13, '#a89068', 1);
    // red cloth marker in the middle, fluttering a little
    p.rect(20 + sway, 6, 4, 6, '#d8382a');
    p.rect(20 + sway, 6, 4, 1, '#f06050');
    if (played) {
      // footprints in the dust from the afternoon match
      p.dither(8, 14, 28, 1, '#8a7a5a', 2);
    }
    p.px(12.5, 11.5, '#a89068'); // xo day thung
    p.px(30.5, 12.5, '#d8c098');
    p.px(3.5, 8.5, '#5a3a1e'); // vong coc go
    p.px(40.5, 8.5, '#5a3a1e');
    p.line(21, 11.5, 23, 11.5, '#f06050', 1); // mep khan do
    // Pha 2b: xo day thung them, vong coc go, mep khan do, dau chan tren dat.
    for (let k = 0; k < 5; k++) d1(p, Z, 8 + k * 6, 12, 1, 1, '#a89068'); // xo day thung them
    d1(p, Z, 3, 9, 2, 1, '#5a3a1e'); // vong coc go them
    d1(p, Z, 40, 9, 2, 1, '#5a3a1e');
    d1(p, Z, 21, 12, 3, 1, '#f06050'); // mep khan do them
    d1(p, Z, 10, 15, 2, 1, '#8a7a5a'); // dau chan tren dat
    d1(p, Z, 30, 15, 2, 1, '#8a7a5a');
  });
  blit(ctx, b, x, y, false, 0.9167);
}

// ------------------------------------------------------------------ graves of the taken

export function drawGrave(ctx: Ctx, x: number, y: number, lit: boolean, seed: number, time: number) {
  footShadow(ctx, x, y, 22, 0.3);
  // Sheet prop_grave 28x36 neo (14,33): hang 0 thuong, 1 da thap nhang
  // (nhang + khoi co san trong khung lit nen bo incense() live khi dung sheet).
  if (drawPropSheet(ctx, 'prop_grave', 28, 36, 14, 33, lit ? 1 : 0, x, y)) return;
  const b = bake(`grave|${seed % 3}`, 28, 36, 14, 34, (p) => {
    p.zoom(2);
    // a low mound of fresh earth with a wooden marker and a cloth tied round it
    p.ball(7, 15, 6, 2.5, '#6a4a2a');
    p.dither(2, 14, 10, 3, '#5a3a1e', 2);
    p.rect(6, 2, 2, 13, '#7a5a34');
    p.rect(3, 5, 8, 2, '#7a5a34');
    p.rect(6, 2, 1, 13, '#9a7550');
    p.rect(4, 8, 6, 3, '#ece4d2'); // a paper name slip
    p.px(6, 9, '#34281a');
    p.px(7, 9, '#34281a');
    p.rect(5, 11, 4, 1, seed % 2 ? '#c8281e' : '#ece4d2');
    // a small bowl and a wilted flower
    p.ball(10, 15, 1.5, 1, '#d8d0c0');
    p.px(3, 13, '#e8c040');
    p.px(4.5, 15.5, '#5a3a1e'); // cuc dat moi dap
    p.px(10.5, 16.5, '#4a3018');
    p.px(6.5, 6.5, '#8a6a3a'); // van go bia mo
    p.line(3, 13, 3, 14.5, '#3a6628', 1); // cuong hoa heo
    p.px(10.5, 14.5, '#ece4d2'); // vien chen cung
  });
  blit(ctx, b, x, y, false, 1);
  if (lit) incense(ctx, x + 8, y - 4, time + seed);
}

// ------------------------------------------------------------------ haystack

export function drawHaystack(ctx: Ctx, x: number, y: number, seed: number) {
  footShadow(ctx, x, y, 54);
  const b = bake(`hay|${seed % 3}`, 56, 52, 28, 50, (p) => {
    p.zoom(2);
    // a beehive stack of rice straw on a centre pole
    p.rect(13, 0, 2, 4, '#4a3a1a');
    p.ball(14, 18, 13, 7, '#b8923a');
    p.ball(14, 13, 10, 7, '#c8a444');
    p.ball(14, 8, 6, 5, '#d4b050');
    p.ball(14, 4, 3, 3, '#c8a444');
    // straw texture: streaks running down and a few loose wisps
    for (let k = 0; k < 26; k++) {
      const sx = 3 + ((k * 7 + seed) % 22);
      const sy = 6 + ((k * 5) % 16);
      p.rect(sx, sy, 1, 2, k % 3 ? '#9a7a2a' : '#e8c860');
    }
    p.line(2, 24, 5, 20, '#d4b050');
    p.line(25, 24, 23, 21, '#d4b050');
    p.rect(4, 15, 20, 1, '#8a6a24'); // a twisted straw band
    p.px(14, 15.5, '#6a4a18'); // nut day buoc rom
    p.px(6.5, 22.5, '#e8c860'); // cong rom roi
    p.px(22.5, 20.5, '#e8c860');
    p.px(14, 0.5, '#241a12'); // dau coc nhon
    p.px(20.5, 12.5, '#a88834'); // rom xam bong
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ whetstone

export function drawWhetstone(ctx: Ctx, x: number, y: number, sharp: boolean) {
  footShadow(ctx, x, y, 26);
  // Sheet prop_whetstone 32x24 neo (16,21): hang 0 cu, 1 sac.
  if (drawPropSheet(ctx, 'prop_whetstone', 32, 24, 16, 21, sharp ? 1 : 0, x, y)) return;
  const b = bake(`whet|${sharp ? 1 : 0}`, 32, 24, 16, 22, (p) => {
    p.zoom(2);
    p.box(2, 6, 12, 5, '#6a4a24'); // a stump block — P15 pha 3: go +14% bao hoa
    p.rect(3, 7, 10, 1, '#5a3a1e');
    p.box(3, 3, 10, 3, '#6a7074'); // the grey stone, worn hollow in the middle
    p.rect(6, 3, 4, 1, '#4a5054');
    p.rect(4, 4, 8, 1, '#8a9094');
    p.px(1, 9, '#2a6a8a'); // a tin cup of water — P15 pha 3: nuoc +31% bao hoa
    p.rect(0, 8, 2, 3, '#7a7a7a');
    if (!sharp) {
      // the machete left lying on the block
      p.rect(9, 2, 6, 1, '#c8ccd0');
      p.rect(13, 1, 2, 1, '#3a2410');
    }
    p.px(6.5, 4.5, '#9aa0a4'); // hat da mai sang
    p.px(10.5, 4.5, '#5a6064');
    p.px(0.5, 8.5, '#6a9aba'); // anh nuoc trong coc thiec
    p.px(8, 7.5, '#4a3218'); // vong goc cay
    p.px(10.5, 2.5, '#f0f4f8'); // luoi dao sang
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ rain jar and myna cage

export function drawRainJar(ctx: Ctx, x: number, y: number, fill: number, myna: boolean, time: number, fish = 0, ro = 0) {
  // Lu dung ti le: bake 12x14 virtual = 24x28 world, ~54% chieu cao nguoi choi
  // (cu 18x22 virtual = 36x44 world, gan bang nguoi). Lu van dat canh gieng
  // tren mat dat, gio sort theo chan trong DepthQueue (kind 58) nen khong
  // con chong len mai nha.
  footShadow(ctx, x, y, 20);
  const lv = Math.round(fill * 3);
  // Sheet prop_rainjar 24x28 neo (12,26): hang 0 rong, 1 nua, 2 day, 3 co ca.
  // Long sao ve rieng ben duoi (giu nguyen) nen chi thay phan lu bang sheet.
  const jarRow = fish > 0 || ro > 0 ? 3 : lv > 2 ? 2 : lv;
  if (!drawPropSheet(ctx, 'prop_rainjar', 24, 28, 12, 26, jarRow, x, y)) {
  const b = bake(`jar|${lv}|${fish > 0 ? 1 : 0}|${ro > 0 ? 1 : 0}`, 24, 28, 12, 26, (p) => {
    p.zoom(2);
    // a big glazed brown lu with a dragon band and a wooden lid
    // P15 pha 3: men +13%, highlight +14%, dai rong +16% bao hoa
    p.ball(6, 9, 5, 4.5, '#6a3018');
    p.ball(5, 7, 2, 2.5, '#8a5a2a');
    p.rect(1, 8, 10, 1, '#4a2a14');
    for (let k = 0; k < 5; k++) p.px(2 + k * 2, 8 + (k % 2), '#d4b050');
    p.rect(3, 3, 6, 2, '#5a3018');
    p.ellipse(6, 3, 3, 1, lv > 0 ? '#2a5a7a' : '#1a1008');
    if (lv > 1) p.rect(4, 3, 3, 1, '#8ac0d8');
    if (lv > 2) p.px(7, 3, '#c8e8f0');
    if (fish > 0) {
      // a snakehead tail breaking the surface, circling the lu
      p.line(4, 2, 6, 1, '#6a7a8a', 1);
      p.line(6, 1, 8, 2, '#6a7a8a', 1);
      p.px(6, 2, '#2a3a4a');
    }
    if (ro > 0) {
      // small grey-blue ro tails breaking the surface beside it
      p.line(8, 2, 10, 1, '#8aa0b0');
      p.line(10, 1, 11, 2, '#8aa0b0');
      p.px(10, 2, '#3a4a5a');
    }
    // a coconut-shell dipper on a stick, resting across the mouth
    p.line(7, 2, 11, 1, '#8a6a34');
    p.ball(11, 1, 1, 1, '#5a3018'); // P15 pha 3: gao dua +16% bao hoa
    p.px(8.5, 12.5, '#4a2a14'); // vet nut men lu
    p.px(6.5, 13.5, '#c8a060'); // men chay
    p.px(13.5, 18.5, '#5a2a14');
    p.px(4.5, 3.5, '#6a3a20'); // van go nap lu
    p.px(8.5, 1.5, '#6a4a2a'); // day buoc gáo múc
    p.px(5.5, 3.5, '#6a9aaa'); // vong nuoc tren mieng lu
  });
  blit(ctx, b, x, y, false, 1);
  } // het fallback bake lu
  if (!myna) return;
  const hop = Math.floor(time * 2) % 4 === 0 ? 1 : 0;
  // G2 A327: gom lu + long sao thanh 1 cum (cu long cach lu 24 world, giua
  // trong — doc thanh 2 vat rieng). Long doi sat lu (x+15) + ong tre dan
  // nuoc cheo tu mieng lu xuong chan cot long de noi cum lai.
  const cx0 = Math.round((x + 8) / 2) * 2;
  const cy0 = Math.round((y - 22) / 2) * 2;
  const cx1 = Math.round((x + 15) / 2) * 2;
  const cy1 = Math.round((y - 4) / 2) * 2;
  const steps = Math.max(Math.abs(cx1 - cx0), Math.abs(cy1 - cy0));
  for (let s = 0; s <= steps; s += 2) {
    const px = Math.round(cx0 + ((cx1 - cx0) * s) / steps);
    const py = Math.round(cy0 + ((cy1 - cy0) * s) / steps);
    ctx.fillStyle = '#8a6a34';
    ctx.fillRect(px, py, 2, 2);
    if (s % 8 === 0) { ctx.fillStyle = '#5a4a20'; ctx.fillRect(px, py, 2, 1); } // khop ong tre
  }
  // Long sao cung thu nho theo ti le: 10x26 virtual = 20x52 world (cu 14x40 virtual = 28x80 world).
  const c = bake(`myna|${hop}`, 20, 52, 4, 50, (p) => {
    p.zoom(2);
    p.bamboo(1, 2, 1, 23, WOOD, 7); // pole
    p.rect(1, 2, 6, 1, WOOD_D);
    p.line(5, 3, 5, 4, '#3a2410');
    // a domed bamboo cage
    p.ellipse(5, 6, 3, 1, '#a8884a');
    for (let k = 0; k < 5; k++) p.rect(2 + k, 6, 1, 6, '#a8884a');
    p.rect(2, 12, 7, 1, '#8a6a34');
    // the black myna with its yellow eye patch and beak
    p.ball(5, 10 - hop, 1.6, 1.4, '#1a2220');
    p.px(6, 9 - hop, '#e8c030');
    p.px(7, 10 - hop, '#f0d040');
    p.px(4, 10 - hop, '#f0f0f0');
    p.rect(3, 11, 1, 1, '#e8c030');
    p.px(3.5, 9.5, '#8a6a34'); // bong nan long
    p.px(4.5, 10.5, '#3a3644'); // long chim sao
    p.px(5.5, 12.5, '#6a4a2a'); // cau dau trong long
    p.px(6.5, 7.5, '#c8a060'); // nan long sang
  });
  blit(ctx, c, x + 15, y, false, 1);
}
// ------------------------------------------------------------------ vó bè (lift net)

export function drawLiftNet(ctx: Ctx, x: number, y: number, dir: number, down: boolean, time: number) {
  const Z = 32 / 15;
  const b = bake(`vo|${down ? 1 : 0}`, 128, 96, 13, 75, (p) => {
    p.zoom(Z);
    // an A-frame of poles braced on the bank, a long boom out over the water
    p.line(2, 35, 8, 10, WOOD, 2);
    p.line(12, 35, 8, 10, WOOD, 2);
    p.rect(4, 26, 8, 1, WOOD_D);
    const tipY = down ? 26 : 6;
    p.line(0, 18, 50, tipY, BAMBOO, 2);
    p.rect(0, 16, 3, 5, '#5a5048'); // stone counterweight lashed to the butt
    // four cords to the corners of a square net on bamboo cross-arms
    const ny = down ? 34 : 14;
    p.line(50, tipY, 40, ny, '#d8c8a0');
    p.line(50, tipY, 58, ny, '#d8c8a0');
    p.line(42, ny, 56, ny, BAMBOO, 1);
    for (let k = 0; k < 8; k++) {
      p.px(41 + k * 2, ny + 1 + (k % 2), '#c8c0a0');
      p.px(42 + k * 2, ny + 2, '#c8c0a0');
    }
    if (!down) for (let k = 0; k < 4; k++) p.px(43 + k * 4, ny + 3, '#c8c0b0');
    p.px(8.5, 11.5, '#5a3a1e'); // day buoc khung chu A
    p.px(8.5, 27.5, '#5a3a1e');
    p.px(46.5, 15.5, '#e8d8b0'); // nut luoi vo
    p.px(52.5, 15.5, '#e8d8b0');
    p.px(1.5, 17.5, '#c8b890'); // day buoc da doi trong
    p.px(25.5, 12.5, '#8a7a3a'); // khop can vo
    // Pha 2b: day buoc khung chu A, nut luoi vo, mat luoi them, ca
    // mac luoi khi keo len, rong moc chan cot.
    d1(p, Z, 8, 12, 1, 2, '#5a3a1e'); // day buoc khung chu A them
    d1(p, Z, 8, 26, 1, 2, '#5a3a1e');
    d1(p, Z, 45, 15, 2, 1, '#e8d8b0'); // nut luoi vo them
    d1(p, Z, 53, 15, 2, 1, '#e8d8b0');
    for (let k = 0; k < 6; k++) d1(p, Z, 43 + k * 2, ny + 1 + ((k + 1) % 2), 1, 1, '#c8c0a0'); // mat luoi them
    if (!down) {
      d1(p, Z, 48, ny + 2, 3, 1, '#c8c0a0'); // ca mac luoi khi keo len
      d1(p, Z, 51, ny + 2, 1, 1, '#8a7a3a');
    }
    d1(p, Z, 2, 35, 2, 1, '#8a7a3a'); // rong moc chan cot
    d1(p, Z, 12, 35, 2, 1, '#8a7a3a');
  });
  // Sheet prop_liftnet 120x80 neo (12,70) — cung hinh hoc bake cu
  // (khung chu A + can vo + luoi o dau can xa), dir<0 lat guong.
  if (!drawPropSheet(ctx, 'prop_liftnet', 120, 80, 12, 70, down ? 0 : 1, x, y, dir < 0)) {
    blit(ctx, b, x, y, dir < 0, 0.9375);
  }
  const X = x + dir * 98;
  if (!down) {
    // drips falling back from the raised net
    ctx.fillStyle = 'rgba(160, 200, 224, 0.8)';
    for (let k = 0; k < 4; k++) ctx.fillRect(Math.round((X - 12 + k * 8) / 2) * 2, Math.round((y - 36 + ((time * 40 + k * 7) % 24)) / 2) * 2, 2, 2);
  } else {
    // ripples where the net hangs under the surface
    const r = Math.floor(time * 2) % 3;
    ctx.fillStyle = 'rgba(210, 230, 240, 0.35)';
    ctx.fillRect(Math.round((X - 20 - r * 2) / 2) * 2, Math.round((y + 6) / 2) * 2, 40 + r * 4, 2);
  }
}

// ------------------------------------------------------------------ belongings left by a flooded house

export function drawSalvage(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 40);
  const b = bake('salvage', 44, 28, 22, 26, (p) => {
    p.zoom(2);
    // a wooden chest with brass corners, a rolled sleeping mat, a clay pot and a bundle in a cloth
    p.box(1, 4, 9, 8, '#7a5230');
    p.rect(1, 7, 9, 1, '#4a3218');
    p.px(1, 4, GOLD);
    p.px(9, 4, GOLD);
    p.px(5, 8, GOLD);
    p.rect(9, 8, 12, 4, '#c8b070');
    for (let k = 0; k < 5; k++) p.rect(10 + k * 2, 8, 1, 4, '#a8884a');
    p.ellipse(20, 10, 1, 2, '#a8884a');
    p.ball(15, 5, 3, 3, '#9a4a2a');
    p.rect(14, 2, 3, 1, '#7a3a1e');
    p.ball(6, 2, 2.4, 1.8, '#3a6a8a');
    p.px(6, 0, '#2a4a6a');
    p.px(2.5, 5.5, '#3a2410'); // dinh dong ruong go
    p.px(8.5, 11.5, '#3a2410');
    p.px(10.5, 11.5, '#8a6a34'); // tua chieu cuon
    p.px(20.5, 11.5, '#8a6a34');
    p.px(14.5, 4.5, '#b85a3a'); // men bong tren noi dat
    p.px(6.5, 1.5, '#2a4a6a'); // nut goi vai
  });
  blit(ctx, b, x, y, false, 1);
}


// ------------------------------------------------------------------ marker stake

export function drawMarkStake(ctx: Ctx, x: number, y: number, n: number, time: number) {
  const wave = Math.floor(time * 4 + n) % 3;
  const b = bake(`mark|${wave}`, 28, 44, 4, 42, (p) => {
    p.zoom(2);
    // a sharpened bamboo stake knocked into the mud, a strip of red cloth tied at the top
    p.bamboo(1, 1, 2, 20, '#8a7a3a', 6);
    p.px(1, 20, '#5a4a24');
    p.rect(3, 1, 2, 1, '#6a2a1e');
    for (let k = 0; k < 9; k++) {
      const yy = 1 + Math.round(Math.sin(k * 0.8 + wave * 2) * 0.8);
      p.rect(3 + k, yy, 1, 4 - (k > 6 ? 1 : 0), k % 3 === 0 ? '#e84a36' : '#c8301e');
    }
    p.px(2.5, 8.5, '#6a5a2a'); // khop tre coc
    p.px(2.5, 14.5, '#6a5a2a');
    p.px(10.5, 3.5, '#f06050'); // mep vai do
    p.px(0.5, 20.5, '#34281a'); // bun ban chan coc
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ one locust, for the swarm

export function drawLocust(ctx: Ctx, x: number, y: number, flap: number) {
  const b = bake(`locust|${flap}`, 10, 6, 4, 4, (p) => {
    p.zoom(2);
    p.rect(0, 1, 4, 1, '#6a6a2a');
    p.px(4, 1, '#8a8a3a');
    if (flap) p.rect(1, 0, 2, 1, '#c8c890');
    else p.rect(1, 2, 2, 1, '#a8a870');
    p.px(2.5, 0.5, '#e8e8a8'); // gan canh chau chau
    p.px(3.5, 1.5, '#1c1612'); // mat
    p.px(1.5, 2.5, '#4a4a1a'); // chan sau gap
  }, false);
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ coconut palm (Vong 18)

/** Cây dừa xiêm cạnh làng: thân cao nghiêng, tàu lá xòe, buồng dừa nâu — hái rồi thì buồng trống */
export function drawCoconutPalm(ctx: Ctx, x: number, y: number, picked: boolean, time: number) {
  footShadow(ctx, x, y + 2, 40, 0.28);
  const sway = Math.floor(time * 0.8) % 2;
  const Z = 8 / 3;
  const palm = bake(`coconutPalm|${picked ? 1 : 0}|${sway}`, 96, 128, 45, 123, (p) => {
    p.zoom(Z);
    // leaning trunk with rings
    for (let k = 0; k < 20; k++) {
      const yy = 44 - k * 2;
      const xx = 17 - k * 0.4;
      p.rect(Math.round(xx) - 1, yy, 3, 2, k % 3 === 0 ? '#6a4a2a' : '#7a5a34');
    }
    // fronds fanning out from the crown, swaying
    const frond = (dx: number, dy: number, len: number) => {
      for (let k = 0; k < len; k++) {
        p.px(10 + dx * k + (sway ? 1 : 0), 6 + dy * k, k % 2 ? '#3a6628' : '#4a7a34');
        p.px(10 + dx * k + (sway ? 1 : 0), 7 + dy * k, '#2e5228');
      }
    };
    frond(-2, 0, 8); frond(-1, -1, 7); frond(0, -1, 6); frond(1, -1, 7); frond(2, 0, 8);
    frond(-2, 1, 6); frond(2, 1, 6);
    // the coconut bunch under the crown
    if (!picked) {
      p.ball(8, 8, 2.5, 2.5, '#6a4a2a');
      p.ball(12, 9, 2.5, 2.5, '#7a5a34');
      p.ball(10, 11, 2, 2, '#5a3a1e');
    }
    p.px(16.5, 30.5, '#5a3a1e'); // vong than dua
    p.px(16.5, 20.5, '#5a3a1e');
    p.px(6.5, 6.5, '#5aaa3a'); // gan tau la
    p.px(14.5, 5.5, '#5aaa3a');
    p.px(8.5, 7.5, '#9a7550'); // anh sang tren qua dua
    p.px(20.5, 44.5, '#5a3a1e'); // vo dua roi duoi goc
    // Pha 2b: tan >=3 cum (la non sang tren-trai, la gia toi duoi-phai),
    // gan tau la 1 don vi, them 2 qua dua roi + cuong, re noi, la rung.
    for (let k = 0; k < 7; k++) d1(p, Z, 4 + k * 2, 4, 1, 1, '#5aaa3a'); // gan tau la tren-trai
    for (let k = 0; k < 5; k++) d1(p, Z, 20 + k * 2, 8, 1, 1, '#2e5228'); // la gia toi duoi-phai
    if (!picked) {
      d1(p, Z, 10, 8, 2, 2, '#9a7550'); // anh sang tren qua dua them
      d1(p, Z, 13, 10, 1, 2, '#5a3a1e'); // cuong qua dua
      d1(p, Z, 7, 10, 1, 1, '#6a4a2a'); // qua dua thu 4
      d1(p, Z, 13, 12, 1, 1, '#7a5a34');
    }
    d1(p, Z, 14, 44, 2, 1, '#5a3a1e'); // vo dua roi them
    d1(p, Z, 20, 45, 2, 1, '#6a4a2a');
    d1(p, Z, 15, 46, 3, 1, '#6a4a2a'); // re noi duoi goc
    d1(p, Z, 16, 47, 1, 1, '#5a3a1e');
    d1(p, Z, 6, 44, 3, 1, '#3a6628'); // tau la rung duoi goc
    d1(p, Z, 17, 36, 1, 2, '#5a3a1e'); // vet nut than them
  });
  blit(ctx, palm, x, y, false, 0.75);
}

// ------------------------------------------------------------------ hen coop (Vong 18)

/** Chuồng gà đẻ trứng: chuồng tre trên cọc, gà mái đậu trên mái, trứng trắng lộ trong ổ rơm */
export function drawHenCoop(ctx: Ctx, x: number, y: number, eggs: number, time: number) {
  footShadow(ctx, x, y + 4, 56, 0.28);
  const bob = Math.floor(time * 1.5) % 2;
  const Z = 3;
  const coop = bake(`henCoop|${eggs}|${bob}`, 96, 96, 48, 90, (p) => {
    p.zoom(Z);
    // legs and floor
    p.rect(6, 22, 2, 8, WOOD_D);
    p.rect(24, 22, 2, 8, WOOD_D);
    p.rect(4, 20, 24, 3, WOOD);
    // the coop: bamboo slats with a straw nest on the side
    p.box(5, 10, 22, 10, '#8a6a34');
    p.dither(5, 10, 22, 10, '#7a5230', 3);
    for (let k = 0; k < 5; k++) p.rect(6 + k * 4, 10, 1, 10, '#5a3a1e');
    p.rect(5, 10, 22, 1, '#a37a4c');
    // straw nest with white eggs
    p.rect(22, 16, 8, 4, '#d8b860');
    p.dither(22, 16, 8, 4, '#b89848', 2);
    for (let k = 0; k < eggs; k++) p.ball(24 + k * 3, 15, 1.5, 2, '#ece4d2');
    // slanted leaf roof
    p.rect(3, 7, 26, 3, THATCH);
    p.dither(3, 7, 26, 3, shade(THATCH, 0.8), 2);
    // a brown hen on the roof, bobbing
    const hy = 5 + bob;
    p.ball(12, hy, 2.5, 2, '#a06030');
    p.ball(14, hy - 2, 1.5, 1.5, '#a06030');
    p.px(16, hy - 2, '#e8a040'); // beak
    p.px(14, hy - 3, '#d83a2a'); // comb
    p.px(7.5, 11.5, '#3a2410'); // dinh nan tre chuong
    p.px(25.5, 11.5, '#3a2410');
    p.px(24.5, 17.5, '#e8c870'); // cong rom trong o
    p.px(24.5, 14.5, '#ece4d2'); // anh sang tren trung
    p.px(14.5, 3.5, '#1a1008'); // mat ga mai
    p.px(10.5, 8.5, '#d4b050'); // rom tren mai chuong
    // Pha 2b: dinh nan tre, cong rom trong o, long ga tren mai,
    // hat thoc roi duoi chuong, rom vuong tren nen.
    for (let k = 0; k < 5; k++) d1(p, Z, 6 + k * 4, 11, 1, 1, '#3a2410'); // dinh nan tre them
    d1(p, Z, 23, 18, 4, 1, '#e8c870'); // cong rom trong o them
    d1(p, Z, 11, 6, 2, 1, '#a06030'); // long ga tren mai
    d1(p, Z, 8, 24, 1, 1, '#d8b860'); // hat thoc roi duoi chuong
    d1(p, Z, 12, 25, 1, 1, '#d8b860');
    d1(p, Z, 4, 30, 2, 1, '#d8b860'); // rom vuong tren nen
    d1(p, Z, 28, 30, 2, 1, '#d8b860');
  });
  blit(ctx, coop, x, y, false, 0.6667);
}

// ------------------------------------------------------------------ pigeon coop (Vong 17)

/** Chuồng bồ câu đưa thư: chuồng gỗ trên cọc, hai con bồ câu xám đậu trên mái */
export function drawPigeonCoop(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y + 4, 52, 0.28);
  const bob = Math.floor(time * 1.5) % 2;
  const coop = bake(`pigeonCoop|${bob}`, 60, 60, 30, 56, (p) => {
    p.zoom(2);
    // legs and floor
    p.rect(6, 20, 2, 8, WOOD_D);
    p.rect(22, 20, 2, 8, WOOD_D);
    p.rect(4, 18, 22, 3, WOOD);
    // the coop box with two round holes
    p.box(5, 8, 20, 10, '#7a5a34');
    p.dither(5, 8, 20, 10, '#6a4a2a', 3);
    p.rect(5, 8, 20, 1, '#8a6a3a');
    p.ball(10, 13, 3, 3, '#241a12');
    p.ball(20, 13, 3, 3, '#241a12');
    // slanted thatch roof
    p.rect(3, 5, 24, 3, THATCH);
    p.dither(3, 5, 24, 3, shade(THATCH, 0.8), 2);
    p.rect(3, 5, 24, 1, shade(THATCH, 1.25));
    // two grey pigeons on the roof, bobbing
    const pigeon = (px: number, dir: number, up: number) => {
      const py = 3 + up;
      p.ball(px, py, 2.5, 2, '#8a8a92');
      p.ball(px + dir, py - 2, 1.5, 1.5, '#8a8a92');
      p.px(px + dir + 1, py - 2, '#e8a040'); // beak
      p.px(px, py - 1, '#5a8a6a'); // iridescent neck
    };
    pigeon(9, 1, bob);
    pigeon(21, -1, 1 - bob);
    p.px(10.5, 10.5, '#8a6a3a'); // vien lo chim
    p.px(20.5, 10.5, '#8a6a3a');
    p.px(10.5, 1.5, '#1a2220'); // mat bo cau
    p.px(9.5, 3.5, '#a8a8b0'); // long xam sang
    p.px(21.5, 4.5, '#c86a3a'); // chan bo cau
  });
  blit(ctx, coop, x, y, false, 1);
}

// ------------------------------------------------------------------ mangrove clump (Vong 17)

/** Bụi đước ven rạch: rễ chống chằng chịt, tán xanh đậm — chỗ chặt củi */
export function drawMangroveClump(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y + 6, 64, 0.3);
  const sway = Math.floor(time * 0.8) % 2;
  const Z = 8 / 3;
  const clump = bake(`mangroveClump|${sway}`, 96, 96, 48, 85, (p) => {
    p.zoom(Z);
    // stilt roots
    for (let k = 0; k < 5; k++) {
      const rx = 4 + k * 7;
      p.line(rx, 32, rx + (k % 2 ? 3 : -3), 22, '#5a3a1e', 2);
    }
    p.rect(2, 30, 32, 2, '#4a2e18');
    // trunk
    p.rect(16, 16, 4, 8, '#6a4a2a');
    // canopy: three dark green lobes with lighter tips
    p.ball(10, 12, 8, 6, '#2e5228');
    p.ball(18, 9, 9, 7, '#3a6628');
    p.ball(26, 13, 7, 5, '#2e5228');
    p.dither(4, 6, 28, 8, '#4a8a3a', 4);
    p.px(14 + sway, 5, '#6ab84a');
    p.px(22 - sway, 4, '#6ab84a');
    p.px(11.5, 28.5, '#3a2410'); // mat re duoc
    p.px(25.5, 28.5, '#3a2410');
    p.px(18.5, 7.5, '#5a9a4a'); // la non sang
    p.px(17.5, 20.5, '#4a2e14'); // vo than duoc
    p.px(30.5, 31.5, '#c86a3a'); // cua con duoi re
    // Pha 2b: tan >=3 cum (la non sang tren-trai), mat re, vo than,
    // ca thoi loi tren re, la rung duoi goc.
    for (let k = 0; k < 6; k++) d1(p, Z, 6 + k * 4, 6, 1, 1, '#6ab84a'); // la non sang them
    for (let k = 0; k < 4; k++) d1(p, Z, 24 + k * 2, 12, 1, 1, '#2e5228'); // la gia toi
    d1(p, Z, 16, 18, 1, 4, '#4a2e14'); // vo than duoc them
    d1(p, Z, 18, 18, 1, 4, '#6a4a2a');
    d1(p, Z, 10, 29, 2, 1, '#3a2410'); // mat re duoc them
    d1(p, Z, 26, 29, 2, 1, '#3a2410');
    d1(p, Z, 28, 31, 2, 2, '#c86a3a'); // ca thoi loi tren re
    d1(p, Z, 29, 30, 1, 1, '#3a2410');
    d1(p, Z, 8, 32, 2, 1, '#4a8a3a'); // la rung duoi goc
    d1(p, Z, 30, 32, 2, 1, '#4a8a3a');
  });
  blit(ctx, clump, x, y, false, 0.75);
}

// ------------------------------------------------------------------ fish drying rack (Vong 17)

/** Giàn phơi cá: khung tre chữ A, cá phơi khô treo lủng lẳng khi đang phơi */
export function drawFishRack(ctx: Ctx, x: number, y: number, drying: number, _time: number) {
  footShadow(ctx, x, y + 4, 56, 0.28);
  const Z = 48 / 17;
  const rack = bake(`fishRack|${drying > 0 ? 1 : 0}`, 96, 96, 48, 68, (p) => {
    p.zoom(Z);
    // A-frame legs and cross poles
    p.line(4, 24, 10, 4, WOOD, 2);
    p.line(30, 24, 24, 4, WOOD, 2);
    p.bamboo(2, 8, 30, 2, BAMBOO, 4);
    p.bamboo(2, 16, 30, 2, BAMBOO, 4);
    // two silver fish hanging head-down when drying
    if (drying > 0) {
      for (const fx of [10, 24]) {
        p.line(fx, 8, fx, 11, '#c8b890', 1);
        p.ball(fx, 15, 2, 4, '#c8ccd0');
        p.rect(fx - 2, 12, 4, 1, '#8a9098');
        p.px(fx, 18, '#3a3a3a');
      }
    }
    p.px(10.5, 9.5, '#6a4a2a'); // day buoc sao phoi
    p.px(24.5, 9.5, '#6a4a2a');
    p.px(10.5, 13.5, '#1a2220'); // mat ca kho
    p.px(24.5, 13.5, '#1a2220');
    p.px(9.5, 15.5, '#e8ecef'); // vay ca bac
    p.px(24.5, 16.5, '#e8ecef');
    p.px(17.5, 8.5, '#c8b890'); // day treo giua
    // Pha 2b: mat tre tren sao, day buoc sao phoi, vay ca bac, muoi
    // tren ca kho, vet nuoc duoi sao.
    for (const sx of [2, 10, 18, 26]) d1(p, Z, sx + 1, 8, 1, 1, '#6a4a2a'); // mat tre sao tren
    for (const sx of [2, 10, 18, 26]) d1(p, Z, sx + 1, 16, 1, 1, '#6a4a2a'); // mat tre sao duoi
    d1(p, Z, 17, 8, 1, 2, '#c8b890'); // day treo giua them
    if (drying > 0) {
      d1(p, Z, 9, 14, 2, 1, '#e8ecef'); // vay ca bac them
      d1(p, Z, 23, 14, 2, 1, '#e8ecef');
      d1(p, Z, 10, 12, 1, 1, '#c8ccd0'); // muoi tren ca kho
      d1(p, Z, 24, 12, 1, 1, '#c8ccd0');
    }
    d1(p, Z, 6, 24, 2, 1, '#6a4a2a'); // vet nuoc duoi sao
    d1(p, Z, 26, 24, 2, 1, '#6a4a2a');
  });
  blit(ctx, rack, x, y, false, 0.7083);
}

// ------------------------------------------------------------------ lion dance troupe (Vong 19)

/** Đội lân đêm rằm: đầu lân đỏ viền vàng, thân vải đỏ, hai người múa chân nhún theo nhịp trống */
export function drawLionDance(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y + 4, 60, 0.3);
  const bob = Math.floor(time * 2) % 2;
  const Z = 8 / 3;
  const lion = bake(`lionDance|${bob}`, 96, 96, 45, 75, (p) => {
    p.zoom(Z);
    // two dancers' legs under the cloth
    p.rect(10, 24 + bob, 3, 4, '#241a12');
    p.rect(21, 24 + (1 - bob), 3, 4, '#241a12');
    // red body cloth with gold hem
    p.box(4, 12, 26, 12, RED);
    p.dither(4, 12, 26, 12, shade(RED, 0.8), 3);
    p.rect(4, 22, 26, 2, GOLD);
    p.rect(4, 12, 26, 1, shade(RED, 1.3));
    // gold dots on the cloth
    p.px(10, 16, GOLD); p.px(17, 18, GOLD); p.px(24, 16, GOLD); p.px(13, 20, GOLD); p.px(21, 20, GOLD);
    // lion head: big, red with gold brow and ears
    const hy = 2 + bob;
    p.ball(17, hy + 6, 9, 7, RED);
    p.dither(8, hy, 18, 12, shade(RED, 0.85), 4);
    p.rect(10, hy, 14, 2, GOLD); // forehead trim
    p.ball(11, hy + 1, 2, 2, GOLD); // ears
    p.ball(23, hy + 1, 2, 2, GOLD);
    // big round eyes
    p.rect(12, hy + 4, 3, 3, '#fff3d0');
    p.rect(19, hy + 4, 3, 3, '#fff3d0');
    p.px(13, hy + 5, '#1a2220');
    p.px(20, hy + 5, '#1a2220');
    // open mouth with teeth
    p.rect(13, hy + 9, 8, 3, '#4a0a0a');
    p.rect(13, hy + 9, 8, 1, '#fff3d0');
    p.rect(13, hy + 11, 8, 1, '#fff3d0');
    p.line(10.5, 14, 10.5, 20, '#8a1e12', 1); // nep vai lan
    p.px(12.5, 3.5, '#f0d070'); // bom lan vang
    p.px(22.5, 3.5, '#f0d070');
    p.px(17, 9.5, '#ffd27a'); // mui lan
    p.px(15.5, 10.5, '#d8d0b0'); // rang nanh
    p.px(11.5, 25.5, '#c8402a'); // vien quan nguoi mua
    // Pha 2b: cham vang tren vai lan them, rang nanh, bom lan, nep vai lan.
    d1(p, Z, 8, 17, 1, 1, GOLD); // cham vang tren vai them
    d1(p, Z, 20, 15, 1, 1, GOLD);
    d1(p, Z, 14, 19, 1, 1, GOLD);
    d1(p, Z, 16, 11, 1, 1, '#d8d0b0'); // rang nanh them
    d1(p, Z, 18, 11, 1, 1, '#d8d0b0');
    d1(p, Z, 12, 4, 1, 1, '#f0d070'); // bom lan them
    d1(p, Z, 22, 4, 1, 1, '#f0d070');
    d1(p, Z, 10, 16, 1, 4, '#8a1e12'); // nep vai lan them
  });
  blit(ctx, lion, x, y, false, 0.75);
}

/** Vong 20 — cai dai phat thanh cu dat tren ghe go canh dinh: nghe du bao dem nay */
// ------------------------------------------------------------------ dike post (coc de, vong 22)
// Coc de canh dinh: coc go dong dat, tre xep chong len theo tien do, xong thi cam co do
// ------------------------------------------------------------------ chess board (ban co tuong, vong 22)
// Ban co tuong dat truoc dinh buoi chieu: o vang, quan do/xanh
export function drawCockRing(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 64, 0.26);
  const peck = Math.floor(time * 2) % 2;
  const Z = 8 / 3;
  const b = bake(`cockring|${peck}|${played ? 1 : 0}`, 96, 64, 48, 61, (p) => {
    p.zoom(Z);
    // chalk ring on the yard dust with a fighting rooster strutting inside
    p.ellipse(18, 19, 16, 4, '#d8c8a0');
    p.ellipse(18, 19, 14, 3, '#c8b890');
    p.dither(4, 17, 28, 3, '#a89878', 2);
    // rooster: russet body, dark tail, red comb, pecking beak
    p.ball(18, 12, 5, 4, '#a84a20');
    p.ball(18, 10, 4, 3, '#c86a30');
    p.line(13, 12, 8, 6, '#2a2a3a', 2);
    p.line(14, 13, 10, 8, '#3a3644', 1);
    p.ball(23, 8 + peck, 2, 2, '#c8402a');
    p.px(22, 6 + peck, '#e83828');
    p.px(24, 6 + peck, '#e83828');
    p.px(25, 8 + peck, '#e8a020');
    p.fx(24, 8 + peck, 1, 1, '#1a1008');
    p.line(16, 16, 16, 19, '#e8a020', 1);
    p.line(20, 16, 20, 19, '#e8a020', 1);
    if (played) {
      // feathers scattered from the afternoon bout
      p.px(8, 18, '#c86a30');
      p.px(28, 17, '#a84a20');
      p.px(12, 20, '#e8d0a0');
    }
    p.px(6.5, 18.5, '#e8d8b0'); // bui phan trang
    p.px(30.5, 19.5, '#e8d8b0');
    p.px(16.5, 11.5, '#8a3a18'); // canh ga choi
    p.px(10.5, 8.5, '#4a4a5a'); // duoi den bong
    p.px(17.5, 17.5, '#ece4d2'); // cua chan ga
    // Pha 2b: bui phan trang them, canh ga choi, duoi den bong, cua chan.
    d1(p, Z, 8, 19, 2, 1, '#e8d8b0'); // bui phan trang them
    d1(p, Z, 28, 20, 2, 1, '#e8d8b0');
    d1(p, Z, 16, 12, 2, 1, '#8a3a18'); // canh ga choi them
    d1(p, Z, 10, 9, 2, 1, '#4a4a5a'); // duoi den bong them
    d1(p, Z, 18, 18, 1, 1, '#ece4d2'); // cua chan them
  });
  blit(ctx, b, x, y, false, 0.75);
}

export function drawTuSacMat(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 56, 0.26);
  const sway = Math.round(Math.sin(time * 1.2) * 1);
  const b = bake(`tusac|${sway}|${played ? 1 : 0}`, 96, 64, 45, 56, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    // straw mat with four face-down tu sac cards and a small pile of coins
    p.box(2, 6, 30, 14, '#c8a060');
    p.box(3, 7, 28, 12, '#e8d07a');
    p.dither(3, 7, 28, 12, '#b89850', 2);
    const cards: [number, number, string][] = [[8, 9, '#c8402a'], [15, 10, '#2a4a8a'], [22, 9, '#3a7a2a'], [12, 14, '#c8a020']];
    for (const [cx, cy, c] of cards) {
      p.box(cx + sway, cy, 5, 7, '#ece4d2');
      p.px(cx + 2 + sway, cy + 3, c);
    }
    p.ball(27, 15, 2, 1, '#e8c050');
    p.ball(29, 16, 1, 1, '#c8a020');
    if (played) {
      // a winning hand left face-up on the mat
      p.box(20, 13, 5, 7, '#ece4d2');
      p.px(22, 16, '#c8402a');
    }
    p.line(6, 12.5, 28, 12.5, '#a8884a', 1); // soi chieu ngang
    p.px(8.5, 9.5, '#8a2a1a'); // goc bai do
    p.px(27.5, 14.5, '#fff0a0'); // anh sang tren dong xu
    p.px(16.5, 12.5, '#3a5a9a'); // hoa van lung bai
    // Pha 2b: goc bai do them, anh sang dong xu, soi chieu, hoa van bai.
    d1(p, Z, 9, 10, 1, 1, '#8a2a1a'); // goc bai do them
    d1(p, Z, 27, 15, 1, 1, '#fff0a0'); // anh sang dong xu them
    d1(p, Z, 8, 13, 4, 1, '#a8884a'); // soi chieu them
    d1(p, Z, 22, 13, 4, 1, '#a8884a');
    d1(p, Z, 17, 13, 1, 1, '#3a5a9a'); // hoa van bai them
  });
  blit(ctx, b, x, y, false, 0.75);
}

/** Vong 28 — ban co ca ngua: ban vuong ke o mau, 4 con ngua go dung o xuat phat, xuc xac lan theo nhi */
export function drawHorseChess(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 56, 0.26);
  const sway = Math.round(Math.sin(time * 1.3) * 1);
  const b = bake('horsechess|' + sway + '|' + (played ? 1 : 0), 68, 52, 34, 50, (p) => {
    p.zoom(2);
    p.box(2, 4, 30, 20, '#a87838');
    p.box(3, 5, 28, 18, '#e8d8a8');
    p.dither(3, 5, 28, 18, '#c8a060', 2);
    p.box(15, 9, 4, 4, '#e83828');
    p.box(16, 10, 2, 2, '#f0d060');
    const cols = ['#e83828', '#3a8ad8', '#3aa83a', '#e8a020'];
    for (let i = 0; i < 4; i++) {
      const hx = 6 + i * 7;
      const hy = 17 + (i % 2) * 2;
      p.ball(hx, hy, 2, 3, cols[i]);
      p.px(hx + sway, hy - 3, cols[i]);
      p.px(hx, hy - 4, '#f0e8c0');
    }
    p.px(27, 7, '#f0f0f0');
    p.px(28, 8, '#f0f0f0');
    p.px(26, 8, '#f0f0f0');
    if (played) {
      p.ball(15, 15, 2, 1, '#e8d8a0');
      p.ball(18, 16, 1, 1, '#e8d8a0');
    }
    p.line(3.5, 12, 30.5, 12, '#c8a060', 1); // ke ngang ban co
    p.px(27.5, 7.5, '#262422'); // nut xuc xac
    p.px(7.5, 15.5, '#8a2018'); // bom ngua do
    p.px(17.5, 11.5, '#f0d060'); // sao giua ban
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawOAnQuan(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 56, 0.26);
  const sway = Math.round(Math.sin(time * 1.1) * 1);
  const b = bake('oanquan|' + sway + '|' + (played ? 1 : 0), 68, 44, 34, 42, (p) => {
    p.zoom(2);
    // wooden o an quan board: two rows of five pits plus two big mandarin pits, seeds in each
    p.box(2, 6, 30, 14, '#a87838');
    p.box(3, 7, 28, 12, '#c8a050');
    p.dither(3, 7, 28, 12, '#a87838', 2);
    for (let k = 0; k < 5; k++) {
      p.ball(8 + k * 5, 10, 2, 2, '#6a4a2a');
      p.ball(8 + k * 5, 16, 2, 2, '#6a4a2a');
      p.px(8 + k * 5 + sway, 10, '#e8d8a0');
      p.px(8 + k * 5 - sway, 16, '#e8d8a0');
    }
    p.ball(4, 13, 3, 3, '#8a2a1a');
    p.ball(30, 13, 3, 3, '#8a2a1a');
    p.fx(4, 12, 1, 1, '#e8a040');
    p.fx(30, 12, 1, 1, '#e8a040');
    if (played) {
      // a finished game: one side swept clean, seeds piled by the winner
      p.ball(26, 15, 2, 1, '#e8d8a0');
      p.ball(28, 16, 1, 1, '#e8d8a0');
    }
    p.px(8.5, 8.5, '#8a6a3a'); // vien o quan
    p.px(13.5, 10.5, '#f0e8c0'); // anh sang tren hat
    p.px(4.5, 12.5, '#f06050'); // vien ngoc o quan
    p.line(3.5, 19.5, 30.5, 19.5, '#8a6a3a', 1); // vien go ban
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawLoCo(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 60, 0.26);
  const hop = Math.round(Math.sin(time * 2.2) * 2);
  const b = bake('loco|' + hop + '|' + (played ? 1 : 0), 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // ô lò cò vẽ phấn trắng trên sân đất: 8 ô so le, hòn sỏi nhảy theo nhịp
    p.dither(6, 26, 18, 6, '#8a6a3a', 2);
    for (let k = 0; k < 8; k++) {
      const oy = 28 - k * 3;
      const ox = 15 + (k % 2 ? 4 : -4);
      p.rect(ox - 4, oy - 2, 8, 3, '#e8dcc0');
      p.rect(ox - 3, oy - 1, 6, 1, '#c8b890');
    }
    p.ball(15 + hop, 12, 2, 2, '#e8503a');
    p.px(14 + hop, 11, '#f0a0a0');
    if (played) {
      p.dither(8, 30, 14, 1, '#8a7a5a', 2);
    }
    p.px(12.5, 26.5, '#8a7a5a'); // so o phan mo
    p.px(16.5, 13.5, '#c8302a'); // bong hon soi
    p.px(10.5, 30.5, '#6a5a2a'); // vet chan tren san dat
    p.px(20.5, 28.5, '#6a5a2a');
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSpinTop(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 40, 0.26);
  const lean = Math.round(Math.sin(time * 2.2) * 2);
  const b = bake('spintop|' + lean + '|' + (played ? 1 : 0), 60, 52, 30, 50, (p) => {
    p.zoom(2);
    // con quay tre: thân nón xoay nghiêng, vạch sơn đỏ/vàng, dây quấn quanh trục
    p.line(15, 22, 15, 8, '#8a6a3a', 2);
    p.ellipse(15, 14, 7, 6, '#c98e5c');
    p.ellipse(15 + lean, 12, 5, 5, '#d8a878');
    p.px(12 + lean, 10, '#d8503a');
    p.px(18 + lean, 10, '#d8503a');
    p.px(15 + lean, 8, '#e8a83a');
    p.line(15 + lean, 6, 15 + lean, 2, '#6a4a2a', 1);
    p.line(22, 22, 26, 16, '#a8884a', 1);
    p.ellipse(24, 18, 3, 2, '#d8b878');
    p.dither(8, 20, 14, 2, '#a8884a', 2);
    if (played) {
      p.dither(8, 24, 14, 1, '#8a7a5a', 2);
    }
    p.px(10.5, 14.5, '#f0d090'); // vet xoay mo
    p.px(20.5, 14.5, '#f0d090');
    p.px(24.5, 19.5, '#b89858'); // day quan cuon
    p.px(15.5, 22.5, '#d8d8d8'); // mui quay sang
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawMoCau(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 64, 0.26);
  const sway = Math.round(Math.sin(time * 1.8) * 2);
  const b = bake('mocau|' + sway + '|' + (played ? 1 : 0), 68, 60, 34, 58, (p) => {
    p.zoom(2);
    // mo cau: tàu cau khô dài nằm trên sân đất, dây kéo phía trước, 2 đứa trẻ ngồi trên mo
    p.dither(6, 24, 22, 5, '#8a6a3a', 2);
    p.ellipse(17, 22, 13, 5, '#b89058');
    p.ellipse(17, 21, 12, 4, '#d8b878');
    p.line(17, 22, 30, 16, '#8a6a3a', 1);
    p.line(17, 22, 4, 16, '#8a6a3a', 1);
    p.dither(8, 19, 18, 2, '#a8884a', 2);
    // 2 đứa trẻ ngồi trên mo cau, tóc mai + áo đỏ/vàng
    p.ball(12 + sway, 12, 3, 3, '#e8b890');
    p.ball(12 + sway, 9, 2, 2, '#241a12');
    p.rect(9 + sway, 14, 6, 4, '#d8503a');
    p.ball(22 - sway, 12, 3, 3, '#e8b890');
    p.ball(22 - sway, 9, 2, 2, '#241a12');
    p.rect(19 - sway, 14, 6, 4, '#e8a83a');
    if (played) {
      p.dither(8, 27, 18, 1, '#8a7a5a', 2);
    }
    p.line(10, 20.5, 24, 20.5, '#8a6a3a', 1); // gan mo cau
    p.px(12.5, 8.5, '#f0d850'); // buoc toc tre
    p.px(22.5, 8.5, '#f0d850');
    p.px(30.5, 15.5, '#c8b890'); // day keo mo cau
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawChessBoard(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 30);
  const b = bake('chess', 44, 40, 22, 38, (p) => {
    p.zoom(2);
    p.box(1, 1, 20, 16, '#c8a050');
    p.box(2, 2, 18, 14, '#e8d0a0');
    for (let k = 0; k < 9; k++) p.line(2 + k * 2, 2, 2 + k * 2, 16, '#8a6a3a', 1);
    for (let k = 0; k < 5; k++) p.line(2, 2 + k * 3, 20, 2 + k * 3, '#8a6a3a', 1);
    p.ball(5, 5, 2, 2, '#c8402a');
    p.ball(17, 13, 2, 2, '#2a4a8a');
    p.px(2.5, 2.5, '#8a6a3a'); // goc ban co
    p.line(2, 9.5, 20, 9.5, '#6a8a9a', 1); // song giua ban co tuong
    p.px(5.5, 4.5, '#f06050'); // dau quan do
    p.px(17.5, 12.5, '#a8c8e8'); // dau quan xanh
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ sandbar spot (con cat, vong 22)
// Go cat noi luc nuoc rong: dong cat vang, do quy lap lanh tren mat
export function drawSandbar(ctx: Ctx, x: number, y: number, kind: string) {
  footShadow(ctx, x, y, 30);
  const b = bake(`sandbar|${kind}`, 40, 28, 20, 26, (p) => {
    p.zoom(2);
    p.ball(10, 10, 9, 3, '#d8b878');
    p.ball(10, 9, 7, 3, '#f0c890');
    p.dither(4, 8, 12, 3, '#b89858', 2);
    const c = kind === 'PEARL' ? '#f0e8ff' : kind === 'CHARM' ? '#ffd27a' : kind === 'EGG' ? '#ece4d2' : '#ffe8a0';
    p.fx(9, 5, 2, 2, c);
    p.fx(12, 7, 1, 1, c);
    p.px(6.5, 9.5, '#c8a060'); // hat cat to
    p.px(14.5, 10.5, '#f0d890');
    p.px(5.5, 7.5, '#ece4d2'); // vo so trang
    p.px(11.5, 6.5, '#ece4d2'); // anh sang tren do quy
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawDikePost(ctx: Ctx, x: number, y: number, progress: number, built: boolean) {
  footShadow(ctx, x, y, 34);
  const b = bake(`dike|${Math.min(8, progress)}|${built ? 1 : 0}`, 48, 60, 24, 58, (p) => {
    p.zoom(2);
    p.box(10, 4, 4, 24, '#5a3a1e');
    p.box(8, 2, 8, 4, '#7a5230');
    // stacked bamboo: one per 2 tre contributed
    const n = Math.min(4, Math.floor(progress / 2));
    for (let k = 0; k < n; k++) {
      p.box(3, 25 - k * 3, 18, 2, k % 2 ? '#7a9a3a' : '#8ab84a');
    }
    if (built) {
      p.box(12, 2, 6, 3, '#c8402a');
      p.fx(13, 3, 1, 1, '#ffd27a');
    }
    p.px(12.5, 12.5, '#3a2410'); // vong coc de
    p.px(12.5, 20.5, '#3a2410');
    p.px(8.5, 24.5, '#6a4a2a'); // day buoc tre dap de
    p.px(15.5, 1.5, '#8a2a1a'); // dau cot co
    p.px(12, 3.5, '#2a1808'); // dinh mu coc
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawRadio(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 30);
  const b = bake('village|radio', 36, 32, 18, 30, (p) => {
    p.zoom(2);
    p.box(3, 8, 12, 6, WOOD); // ghe go
    p.rect(4, 9, 10, 1, '#8a6a34');
    p.box(4, 2, 10, 6, '#5a3a1e'); // than dai go
    p.rect(4, 2, 10, 1, '#8a6a3a');
    p.rect(5, 4, 3, 3, '#e8c050'); // loa tron vang
    p.px(6, 5, '#7a5a10');
    for (let k = 0; k < 3; k++) p.rect(10 + k, 4, 1, 1, '#d8d0c0'); // luoi loa
    p.rect(11, 7, 2, 1, '#c8ccd0'); // nut chinh
    p.rect(12, 1, 1, 3, '#3a3a3a'); // an-ten
    p.rect(11, 0, 3, 1, '#c8ccd0');
    p.px(11.5, 4.5, '#8a8a80'); // vach tan so dai
    p.px(6.5, 5.5, '#c8a030'); // mat luoi loa
    p.px(12.5, 0.5, '#f0f0f0'); // dau an-ten
    p.line(5, 10.5, 12, 10.5, '#6a4a2a', 1); // van go ghe dai
    p.px(11.5, 7.5, '#ece4d2'); // anh sang tren nut chinh
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawJumpRope(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 60, 0.26);
  const sway = Math.round(Math.sin(time * 2.2) * 3);
  const b = bake(`jumprope|${sway}|${played ? 1 : 0}`, 96, 96, 48, 77, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    p.rect(4, 14, 3, 14, WOOD);
    p.rect(29, 14, 3, 14, WOOD);
    p.line(5, 14, 10, 6 - sway, '#e8d8a0', 2);
    p.line(10, 6 - sway, 18, 4 - sway, '#e8d8a0', 2);
    p.line(18, 4 - sway, 26, 6 - sway, '#e8d8a0', 2);
    p.line(26, 6 - sway, 30, 14, '#e8d8a0', 2);
    p.rect(4, 12, 4, 3, '#f0a0d0');
    p.rect(28, 12, 4, 3, '#f0a0d0');
    if (played) {
      p.dither(8, 28, 20, 1, '#8a7a5a', 2);
    }
    p.px(5.5, 13.5, '#d87a9a'); // quai cam day nhay
    p.px(30.5, 13.5, '#d87a9a');
    p.px(18.5, 4.5, '#c8b880'); // nut day giua
    p.px(12.5, 28.5, '#8a7a5a'); // vet chan tren san
    // Pha 2b: quai cam day nhay them, nut day giua, vet chan tren san.
    d1(p, Z, 5, 14, 2, 1, '#d87a9a'); // quai cam day nhay them
    d1(p, Z, 30, 14, 2, 1, '#d87a9a');
    d1(p, Z, 18, 5, 2, 1, '#c8b880'); // nut day giua them
    d1(p, Z, 12, 29, 2, 1, '#8a7a5a'); // vet chan them
    d1(p, Z, 22, 29, 2, 1, '#8a7a5a');
  });
  blit(ctx, b, x, y, false, 0.75);
}

export function drawMarbles(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 60, 0.26);
  const sway = Math.round(Math.sin(time * 1.8) * 2);
  const b = bake(`marbles|${sway}|${played ? 1 : 0}`, 96, 96, 48, 77, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    p.ellipse(18, 20, 14, 6, '#8a6a3a');
    p.ellipse(18, 19, 13, 5, '#a8884a');
    const cols = ['#e83828', '#2a8ae8', '#e8c832', '#3a9a3a', '#f0a0d0'];
    for (let i = 0; i < 5; i++) {
      const mx = 9 + i * 4 + (i % 2 ? sway : -sway);
      const my = 17 + (i % 3) * 3;
      p.ball(mx, my, 2, 2, cols[i]);
      p.px(mx - 1, my - 1, '#ece4d2');
    }
    p.ball(28, 12, 3, 3, '#eef4e0');
    p.px(27, 11, '#c8c8b8');
    if (played) {
      p.dither(8, 28, 20, 1, '#8a7a5a', 2);
    }
    p.px(8.5, 16.5, '#6a4a2a'); // vien ho ban bi
    p.px(13.5, 19.5, '#ece4d2'); // van xoay trong bi
    p.px(21.5, 20.5, '#ece4d2');
    p.px(28.5, 11.5, '#d8d8c8'); // vong bi cai
    // Pha 2b: vien ho ban bi them, van xoay trong bi, vong bi cai.
    d1(p, Z, 9, 17, 1, 1, '#6a4a2a'); // vien ho ban bi them
    d1(p, Z, 14, 20, 1, 1, '#ece4d2'); // van xoay them
    d1(p, Z, 22, 21, 1, 1, '#ece4d2');
    d1(p, Z, 29, 12, 1, 1, '#d8d8c8'); // vong bi cai them
  });
  blit(ctx, b, x, y, false, 0.75);
}

export function drawSackRace(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 60, 0.26);
  const sway = Math.round(Math.sin(time * 1.6) * 2);
  const b = bake(`sackrace|${sway}|${played ? 1 : 0}`, 96, 96, 48, 88, (p) => {
    const Z = 8 / 3;
    p.zoom(Z);
    // bao bố đứng giữa sân, dây thừng buộc miệng bao đưa theo gió, cờ nhỏ cắm bên
    p.ellipse(18, 26, 9, 5, '#8a6a3a');
    p.ellipse(18, 25, 8, 4, '#a8884a');
    p.line(18, 12, 18 + sway, 24, '#c8a060', 2);
    p.ellipse(18 + sway, 20, 6, 8, '#b89a58');
    p.dither(13 + sway, 14, 10, 10, '#8a6a3a', 2);
    p.line(18 + sway, 12, 18 + sway, 8, '#6a4a2a', 1);
    p.px(18 + sway - 2, 9, '#e83828');
    p.px(18 + sway - 1, 9, '#e83828');
    p.px(18 + sway, 9, '#e83828');
    p.ball(30, 14, 2, 2, '#e8c832');
    if (played) {
      p.dither(8, 30, 20, 1, '#8a7a5a', 2);
    }
    p.px(16.5, 16.5, '#6a4a2a'); // mui khau bao bo
    p.px(19.5, 18.5, '#6a4a2a');
    p.px(30.5, 12.5, '#6a4a2a'); // cot co dich
    p.px(10.5, 27.5, '#7a6a4a'); // soi dat san
    // Pha 2b: mui khau bao bo them, cot co dich, soi dat san.
    d1(p, Z, 17, 17, 1, 1, '#6a4a2a'); // mui khau them
    d1(p, Z, 20, 19, 1, 1, '#6a4a2a');
    d1(p, Z, 31, 13, 1, 1, '#6a4a2a'); // cot co dich them
    d1(p, Z, 11, 28, 2, 1, '#7a6a4a'); // soi dat them
    d1(p, Z, 24, 28, 2, 1, '#7a6a4a');
  });
  blit(ctx, b, x, y, false, 0.75);
}

export function drawChuyen(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 40, 0.26);
  const wob = Math.round(Math.sin(time * 2.4) * 2);
  const b = bake('chuyen|' + wob + '|' + (played ? 1 : 0), 60, 48, 30, 46, (p) => {
    p.zoom(2);
    // chơi chuyền: 5 hòn sỏi đủ màu xếp thành vòng trên sân, 1 hòn trắng tung lên
    const cols = ['#d8503a', '#e8a83a', '#4a9a3a', '#3a7ad8', '#8a5aa8'];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const sx = 15 + Math.round(Math.cos(a) * 8);
      const sy = 16 + Math.round(Math.sin(a) * 5);
      p.ball(sx, sy, 2, 2, cols[i]);
      p.px(sx - 1, sy - 1, '#ece4d2');
    }
    p.ball(15 + wob, 6, 2, 2, '#ece4d2');
    p.px(14 + wob, 5, '#ece4d2');
    p.dither(6, 20, 18, 2, '#a8884a', 2);
    if (played) {
      p.dither(8, 22, 14, 1, '#8a7a5a', 2);
    }
    p.px(15.5, 12.5, '#c8b890'); // hon soi giua vong
    p.px(15.5, 9.5, '#ece4d2'); // vet hon da tung
    p.px(10.5, 21.5, '#b89858'); // bui dat san
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCuckooCage(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 44, 0.26);
  const bob = Math.round(Math.sin(time * 2) * 1);
  const b = bake('cuckoocage|' + bob, 60, 80, 30, 78, (p) => {
    p.zoom(2);
    // lồng chim cu gáy: lồng tre mái vòm, chim cu xám nâu đậu trên cành trong lồng
    p.line(15, 2, 15, 0, '#6a4a2a', 1);
    p.ellipse(15, 6, 11, 4, '#8a6a3a');
    p.line(4, 8, 4, 34, '#a8884a', 1);
    p.line(26, 8, 26, 34, '#a8884a', 1);
    for (let i = 0; i < 5; i++) {
      p.line(7 + i * 4, 8, 7 + i * 4, 34, '#c8a060', 1);
    }
    p.line(4, 34, 26, 34, '#8a6a3a', 2);
    p.line(9, 26, 21, 26, '#6a4a2a', 2);
    // chim cu: thân xám nâu, đầu tròn, mỏ vàng, vệt trắng cổ
    p.ellipse(15, 20 + bob, 5, 6, '#8a7a6a');
    p.ball(15, 13 + bob, 3, 3, '#9a8a7a');
    p.px(17, 13 + bob, '#e8a83a');
    p.fx(16, 12 + bob, 1, 1, '#1a1008');
    p.px(13, 17 + bob, '#ece4d2');
    p.px(17, 17 + bob, '#ece4d2');
    p.ellipse(12, 22 + bob, 3, 2, '#6a5a4a');
    p.ellipse(18, 22 + bob, 3, 2, '#6a5a4a');
    p.px(15.5, 9.5, '#6a4a2a'); // vong tre long chim
    p.px(15.5, 33.5, '#6a4a2a');
    p.px(12.5, 19.5, '#6a5a4a'); // canh chim cu
    p.px(15.5, 27.5, '#5a4a3a'); // duoi chim cu
    p.px(12.5, 26.5, '#8a6a3a'); // van go cau dau
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawBlindGoat(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 2.2) * 2);
  const b = bake('blindgoat|' + wob + '|' + (played ? 1 : 0), 60, 60, 30, 58, (p) => {
    p.zoom(2);
    // bịt mắt bắt dê: trẻ con bịt khăn đỏ, tay dang ra mò, con dê con trắng đứng cạnh
    p.dither(6, 26, 18, 2, '#a8884a', 2);
    // dê con: thân trắng, sừng nhỏ, râu
    p.ellipse(24, 24, 4, 3, '#ece4d2');
    p.ball(24, 19, 2, 2, '#ece4d2');
    p.line(22, 17, 21, 15, '#8a6a3a', 1);
    p.line(26, 17, 27, 15, '#8a6a3a', 1);
    p.px(23, 19, '#1a1008');
    // trẻ bịt mắt: đầu tròn, khăn đỏ che mắt, tay dang
    p.line(8 + wob, 14, 4 + wob, 18, '#e8b890', 2);
    p.line(8 + wob, 14, 12 + wob, 18, '#e8b890', 2);
    p.ellipse(8 + wob, 12, 4, 4, '#e8b890');
    p.line(4 + wob, 11, 12 + wob, 11, '#d83838', 2);
    p.line(12 + wob, 11, 14 + wob, 14, '#d83838', 1);
    p.ellipse(8 + wob, 20, 4, 5, '#3a7ad8');
    p.px(8 + wob, 24, '#262422');
    if (played) {
      p.dither(6, 28, 18, 1, '#8a7a5a', 2);
    }
    p.px(24.5, 21.5, '#ece4d2'); // rau de con
    p.px(8.5, 9.5, '#241a12'); // toc dua tre
    p.px(13.5, 12.5, '#a82020'); // nut khan bit mat
    p.px(18.5, 27.5, '#8a7a5a'); // vet chan tren san
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawHideSeek(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 2.2) * 2);
  const b = bake('hideseek|' + wob + '|' + (played ? 1 : 0), 60, 60, 30, 58, (p) => {
    p.zoom(2);
    // tron tim: dua tre up mat vao goc cay dem, dua khac chui sau bui co
    p.dither(6, 26, 18, 2, '#a8884a', 2);
    // goc cay: than nau, tan xanh
    p.line(24, 28, 24, 14, '#5a3a1e', 3);
    p.ellipse(24, 11, 6, 4, '#2a6a24');
    p.ellipse(24, 8, 4, 3, '#3a8a34');
    // tre up mat: dau cui, tay che mat
    p.ellipse(20 + wob, 20, 4, 4, '#e8b890');
    p.line(16 + wob, 19, 24 + wob, 19, '#d83838', 2);
    p.ellipse(20 + wob, 26, 4, 3, '#3a7ad8');
    // tre tron sau bui: chi lo dau va chan
    p.dither(4, 24, 8, 2, '#3a6628', 2);
    p.ball(8, 24, 2, 2, '#f0c8a0');
    p.px(7, 24, '#1a1008');
    if (played) {
      p.dither(6, 28, 18, 1, '#8a7a5a', 2);
    }
    p.px(24.5, 20.5, '#3a2410'); // vo cay nut
    p.px(22.5, 9.5, '#5aaa44'); // la non sang
    p.px(9.5, 24.5, '#1a1008'); // mat dua tron sau bui
    p.px(5.5, 25.5, '#4a8a3a'); // ngon co ben bui
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCuopCo(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 2.2) * 2);
  const b = bake('cuopco|' + wob + '|' + (played ? 1 : 0), 60, 60, 30, 58, (p) => {
    p.zoom(2);
    // cuop co: co do cam giua san, hai dua tre hai ben chay ve phia co
    p.dither(6, 26, 18, 2, '#a8884a', 2);
    // cot co + la co do phap phoi
    p.line(15, 28, 15, 8, '#8a6a3a', 2);
    p.ellipse(15 + wob, 10, 5, 3, '#d83838');
    p.px(15 + wob, 9, '#f06060');
    p.px(15, 7, '#f0d850');
    // tre ben trai chay toi
    p.ellipse(7, 20, 4, 4, '#e8b890');
    p.line(7, 24, 7, 28, '#3a7ad8', 3);
    p.line(10, 22, 13, 20, '#e8b890', 2);
    // tre ben phai chay toi
    p.ellipse(23, 21, 4, 4, '#f0c8a0');
    p.line(23, 25, 23, 28, '#3a9a3a', 3);
    p.line(20, 23, 17, 21, '#f0c8a0', 2);
    if (played) {
      p.dither(6, 28, 18, 1, '#8a7a5a', 2);
    }
    p.px(17.5, 10.5, '#f06060'); // duong khau la co
    p.px(7.5, 28.5, '#262422'); // giay dua tre
    p.px(23.5, 28.5, '#262422');
    p.px(15.5, 28.5, '#6a4a2a'); // chan cot co
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawRongRan(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 2.2) * 2);
  const b = bake('rongran|' + wob + '|' + (played ? 1 : 0), 60, 60, 30, 58, (p) => {
    p.zoom(2);
    // rong ran len may: ba dua tre noi duoi nhau uon luon, dua dau lam rong giơ tay, thay thuoc dung doi dien
    p.dither(6, 26, 18, 2, '#a8884a', 2);
    // thay thuoc ben phai giơ tay bat duoi rong
    p.ellipse(25, 14, 4, 4, '#e8b890');
    p.line(25, 18, 25, 28, '#8a3a3a', 3);
    p.line(22, 20, 19, 17, '#e8b890', 2);
    // dau rong: dua tre dau tien giơ hai tay len nhu sung rong
    p.ellipse(7 + wob, 14, 4, 4, '#f0c8a0');
    p.line(7 + wob, 18, 7 + wob, 28, '#d83838', 3);
    p.line(4 + wob, 16, 2 + wob, 12, '#f0c8a0', 2);
    p.line(10 + wob, 16, 12 + wob, 12, '#f0c8a0', 2);
    p.px(6 + wob, 12, '#f0d850');
    p.px(8 + wob, 12, '#f0d850');
    // hai dua noi duoi om vai nhau uon luon
    p.ellipse(13, 18 + wob, 4, 4, '#e8b890');
    p.line(13, 22, 13, 28, '#3a7ad8', 3);
    p.line(15, 20, 17, 17, '#e8b890', 2);
    p.ellipse(18, 22 - wob, 4, 4, '#f0c8a0');
    p.line(18, 26, 18, 29, '#3a9a3a', 3);
    if (played) {
      p.dither(6, 28, 18, 1, '#8a7a5a', 2);
    }
    p.px(25.5, 17.5, '#ece4d2'); // rau thay thuoc
    p.px(7.5, 11.5, '#f0d850'); // buoc toc dau rong
    p.px(14.5, 19.5, '#f0c8a0'); // tay dua noi duoi
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawChoiU(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 3) * 2);
  const b = bake('choiu|' + wob + '|' + (played ? 1 : 0), 60, 60, 30, 58, (p) => {
    p.zoom(2);
    // choi u: mot dua bịt mieng chay u, hai dua khac dang ruot theo phia sau
    p.dither(6, 26, 18, 2, '#a8884a', 2);
    // dua chay u phia truoc, tay bit mieng
    p.ellipse(8 + wob, 14, 4, 4, '#f0c8a0');
    p.line(8 + wob, 18, 8 + wob, 28, '#d83838', 3);
    p.line(8 + wob, 20, 5 + wob, 16, '#f0c8a0', 2);
    p.px(6 + wob, 12, '#f0d850');
    p.px(9 + wob, 12, '#f0d850');
    // hai dua ruot theo dang giơ tay
    p.ellipse(18, 18 - wob, 4, 4, '#e8b890');
    p.line(18, 22, 18, 28, '#3a7ad8', 3);
    p.line(20, 20, 23, 17, '#e8b890', 2);
    p.ellipse(24, 22 + wob, 4, 4, '#f0c8a0');
    p.line(24, 26, 24, 29, '#3a9a3a', 3);
    if (played) {
      p.dither(6, 28, 18, 1, '#8a7a5a', 2);
    }
    p.px(9.5, 12.5, '#c8e8f0'); // giot mo hoi
    p.px(18.5, 28.5, '#262422'); // giay dua ruot theo
    p.px(12.5, 27.5, '#c8b890'); // bui dat tung len
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawNemCon(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 3) * 2);
  const b = bake('nemcon|' + wob + '|' + (played ? 1 : 0), 60, 60, 30, 58, (p) => {
    p.zoom(2);
    // nem con: qua con vai do dang tung len, vong tre cam tay, hai dua doi nhau
    p.dither(6, 26, 18, 2, '#a8884a', 2);
    // vong tre
    p.ellipse(15, 24, 7, 2, '#8a6a3a');
    p.ellipse(15, 23, 7, 1, '#a8884a');
    // dua tung con ben trai
    p.ellipse(8, 16, 4, 4, '#f0c8a0');
    p.line(8, 20, 8, 28, '#d83838', 3);
    p.line(8, 22, 12, 18, '#f0c8a0', 2);
    p.px(6, 14, '#1a1008');
    p.px(10, 14, '#1a1008');
    // qua con vai do dang bay len
    p.ball(15 + wob, 8 - wob, 3, 3, '#d83838');
    p.px(14 + wob, 7 - wob, '#f08a7a');
    p.line(15 + wob, 11 - wob, 17 + wob, 13 - wob, '#e8d8a0', 1);
    // dua hung con ben phai
    p.ellipse(22, 18, 4, 4, '#e8b890');
    p.line(22, 22, 22, 28, '#3a7ad8', 3);
    p.line(22, 22, 19, 17, '#e8b890', 2);
    if (played) {
      p.dither(6, 28, 18, 1, '#8a7a5a', 2);
    }
    p.px(16.5, 9.5, '#f0d850'); // tua rua qua con
    p.px(12.5, 24.5, '#6a4a2a'); // nan vong tre
    p.px(22.5, 17.5, '#1a1008'); // mat dua hung con
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawDaCau(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const hop = Math.round(Math.abs(Math.sin(time * 3)) * 3);
  const b = bake('dacau|' + hop + '|' + (played ? 1 : 0), 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // da cau: hai dua tre dung doi dien, qua cau long ga bay vong giua, mot dua dang co chan da
    p.dither(6, 30, 18, 2, '#a8884a', 2);
    // dua tre ben trai
    p.ellipse(9, 16, 4, 4, '#f0c8a0');
    p.line(9, 20, 9, 28, '#2a7a3a', 3);
    p.line(9, 28, 6, 32, '#f0c8a0', 2);
    p.line(9, 28, 12, 32, '#f0c8a0', 2);
    p.px(7, 14, '#1a1008');
    p.px(11, 14, '#1a1008');
    // dua tre ben phai, dang co chan da cau
    p.ellipse(21, 16 - hop, 4, 4, '#f0c8a0');
    p.line(21, 20 - hop, 21, 28, '#d83838', 3);
    p.line(21, 28, 18, 32, '#f0c8a0', 2);
    p.line(21, 28, 24, 30, '#f0c8a0', 2);
    p.line(21, 28, 17, 26, '#f0c8a0', 2);
    p.px(19, 14 - hop, '#1a1008');
    p.px(23, 14 - hop, '#1a1008');
    // qua cau long ga bay giua
    p.ball(15, 10 - hop, 2, 2, '#e8d8a0');
    p.px(14, 7 - hop, '#eef4e0');
    p.px(16, 7 - hop, '#eef4e0');
    p.px(15, 6 - hop, '#eef4e0');
    if (played) {
      p.dither(6, 32, 18, 1, '#8a7a5a', 2);
    }
    p.px(15.5, 11.5, '#c8a060'); // de qua cau
    p.px(7.5, 32.5, '#262422'); // giay dua tre
    p.px(22.5, 32.5, '#262422');
    p.px(14.5, 8.5, '#eef4e0'); // long ga trang
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCaKheo(ctx: Ctx, x: number, y: number, time: number, played: boolean) {
  footShadow(ctx, x, y, 44, 0.26);
  const wob = Math.round(Math.sin(time * 3) * 2);
  const b = bake('cakheo|' + wob + '|' + (played ? 1 : 0), 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // ca kheo: dua tre dung tren doi gay tre cao, tay vin nhau giu thang bang
    p.dither(6, 30, 18, 2, '#a8884a', 2);
    // hai cay kheo tre
    p.line(10, 32, 10, 8, '#8a6a3a', 2);
    p.line(20, 32, 20, 8, '#8a6a3a', 2);
    p.line(8, 20, 12, 20, '#a8884a', 2);
    p.line(18, 20, 22, 20, '#a8884a', 2);
    // dua tre dung tren kheo
    p.ellipse(15 + wob, 12, 4, 4, '#f0c8a0');
    p.line(15 + wob, 16, 15 + wob, 24, '#d83838', 3);
    p.line(15 + wob, 18, 11, 14, '#f0c8a0', 2);
    p.line(15 + wob, 18, 19, 14, '#f0c8a0', 2);
    p.px(13 + wob, 10, '#1a1008');
    p.px(17 + wob, 10, '#1a1008');
    // ban chan dap tren bac kheo
    p.line(13 + wob, 24, 10, 20, '#f0c8a0', 2);
    p.line(17 + wob, 24, 20, 20, '#f0c8a0', 2);
    if (played) {
      p.dither(6, 32, 18, 1, '#8a7a5a', 2);
    }
    p.px(10.5, 16.5, '#6a4a2a'); // khop tre ca kheo
    p.px(20.5, 16.5, '#6a4a2a');
    p.px(9.5, 20.5, '#c8b890'); // day buoc bac kheo
    p.px(15.5, 20.5, '#8a2018'); // that lung dua tre
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawLotteryLady(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 40, 0.26);
  const wob = Math.round(Math.sin(time * 2) * 1);
  const b = bake('lotterylady|' + wob, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // ba ban ve so dao: ao ba ba tim, non la, xap ve so tren tay, tui deo hong
    p.dither(8, 30, 14, 2, '#a8884a', 2);
    // non la
    p.ellipse(15, 6, 7, 2, '#d8c890');
    p.line(10, 6, 20, 6, '#a8884a', 1); // vong dan non
    p.ellipse(15, 5, 5, 1, '#e8d8a0');
    p.line(12, 6, 14, 4, '#a8884a', 1); // van la non
    p.line(18, 6, 16, 4, '#a8884a', 1);
    // dau + ao ba ba tim
    p.ellipse(15, 11, 4, 4, '#e8b890');
    p.px(13, 11, '#1a1008');
    p.px(17, 11, '#1a1008');
    p.rect(13.5, 11, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 11, 0.5, 0.5, '#ece4d2');
    p.px(15, 12, '#c89068'); // mui
    p.line(14, 13, 16, 13, '#7a2a20', 1); // mieng
    p.line(15, 15, 15 + wob, 24, '#7a4a9a', 4);
    p.px(11, 11, '#e8b890'); // tai
    p.px(19, 11, '#e8b890');
    p.px(13, 10, '#1a1008'); // long may
    p.px(17, 10, '#1a1008');
    p.px(15, 20, '#e8dcc0'); // cuc ao
    p.ellipse(15, 18, 5, 3, '#8a5aaa');
    // xap ve so trang tren tay
    p.dither(19, 14, 6, 8, '#ece4d2', 1);
    p.px(21, 16, '#d83838');
    p.px(22, 18, '#3a7ad8');
    p.px(20, 17, '#e8c820'); // so tren ve
    p.px(21, 15, '#3a7ad8'); // so tren ve
    p.px(22, 19, '#d83838');
    p.line(17, 16, 20, 15, '#8a5aaa', 2); // tay dua xap ve
    p.px(20, 15, '#e8b890'); // ban tay
    // tui deo hong
    p.ellipse(11, 24, 3, 4, '#c85a7a');
    p.px(11, 24, '#e8a0b0'); // khoa tui
    p.line(13, 17, 15, 20, '#8a3a5a', 1);
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawXoiLady(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 40, 0.26);
  const wob = Math.round(Math.sin(time * 2) * 1);
  const b = bake('xoilady|' + wob, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // ba ban xoi sang: khan ran do, ao ba ba nau, tay bung me xoi la chuoi, thung xoi truoc mat
    p.dither(8, 30, 14, 2, '#a8884a', 2);
    // khan ran do tren dau
    p.ellipse(15, 6, 6, 3, '#c83838');
    p.line(11, 7, 19, 7, '#a82a2a', 1); // nep khan ran
    p.dither(11, 5, 8, 2, '#f0d850', 1);
    p.px(15, 6, '#f0d850'); // hoa van khan ran
    // dau + ao ba ba nau
    p.ellipse(15, 11, 4, 4, '#e8b890');
    p.px(13, 11, '#1a1008');
    p.px(17, 11, '#1a1008');
    p.rect(13.5, 11, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 11, 0.5, 0.5, '#ece4d2');
    p.px(15, 12, '#c89068'); // mui
    p.line(14, 13, 16, 13, '#7a2a20', 1); // mieng
    p.line(15, 15, 15 + wob, 24, '#8a6a4a', 4);
    p.px(11, 11, '#e8b890'); // tai
    p.px(19, 11, '#e8b890');
    p.px(13, 10, '#1a1008'); // long may
    p.px(17, 10, '#1a1008');
    p.px(14, 20, '#5a4a2a'); // nep gap ao ba ba
    p.ellipse(15, 18, 5, 3, '#7a5a3a');
    // me xoi la chuoi xanh tren tay
    p.ellipse(21 + wob, 16, 4, 2, '#3a8a3a');
    p.ellipse(21 + wob, 15, 3, 2, '#f0d890');
    p.px(21 + wob, 14, '#e8c820');
    p.px(20 + wob, 15, '#e8c820'); // hat dau xanh tren xoi
    p.line(17, 16, 20 + wob, 15, '#7a5a3a', 2); // tay bung me xoi
    p.px(20 + wob, 15, '#e8b890'); // ban tay
    p.line(18 + wob, 16, 24 + wob, 16, '#2a6a2a', 1); // gan la chuoi
    // thung xoi truoc mat
    p.ellipse(11, 26, 4, 3, '#a8884a');
    p.ellipse(11, 24, 3, 2, '#d8c890');
    p.px(11, 24, '#f0e8c0'); // anh sang tren xoi
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawKemOng(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 40, 0.26);
  const wob = Math.round(Math.sin(time * 2) * 1);
  const b = bake('kemong|' + wob, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // chu ban kem ong: ao so mi trang, non ket xanh, thung kem truoc bung, cay kem ong tren tay
    p.dither(8, 30, 14, 2, '#a8884a', 2);
    // non ket xanh
    p.ellipse(15, 6, 6, 2, '#2a6a8a');
    p.line(15, 5, 21, 5, '#2a6a8a', 2);
    p.line(10, 6, 20, 6, '#1a4a6a', 1); // vien non ket
    // dau + ao so mi trang
    p.ellipse(15, 11, 4, 4, '#e8b890');
    p.px(13, 11, '#1a1008');
    p.px(17, 11, '#1a1008');
    p.rect(13.5, 11, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 11, 0.5, 0.5, '#ece4d2');
    p.px(15, 12, '#c89068'); // mui
    p.line(14, 13, 16, 13, '#7a2a20', 1); // mieng
    p.line(15, 15, 15 + wob, 24, '#e8e8e0', 4);
    p.px(11, 11, '#e8b890'); // tai
    p.px(19, 11, '#e8b890');
    p.px(13, 10, '#1a1008'); // long may
    p.px(17, 10, '#1a1008');
    p.line(13, 15, 17, 15, '#c8c8c0', 1); // co ao so mi
    p.px(15, 20, '#c8c8c0'); // cuc ao
    p.ellipse(15, 18, 5, 3, '#eef4e0');
    // thung kem bac truoc bung
    p.dither(11, 22, 8, 6, '#b8c0c8', 1);
    p.px(13, 22, '#e8f0f8');
    p.px(16, 24, '#e8f0f8');
    p.px(12, 23, '#f0f8ff'); // khoa thung kem
    // cay kem ong trang tren tay
    p.line(20, 16, 22, 10, '#e8d8a0', 2);
    p.ellipse(22, 9, 2, 2, '#ece4d2');
    p.px(22, 8, '#e85a6a');
    p.px(22, 7, '#f0f0f0'); // anh sang tren kem
    p.line(21, 10, 23, 8, '#c8a878', 1); // van banh oc que
    p.line(17, 16, 20, 15, '#eef4e0', 2); // tay cam kem
    p.px(20, 15, '#e8b890'); // ban tay
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawBanhMi(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 40, 0.26);
  const wob = Math.round(Math.sin(time * 2) * 1);
  const b = bake('banhmi|' + wob, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // chu ban banh mi sang: non ket trang, ao so mi xanh, tay cam o banh mi vang, thung banh mi truoc mat
    p.dither(8, 30, 14, 2, '#a8884a', 2);
    // non ket trang + dau
    p.ellipse(15, 6, 6, 2, '#f0f0f0');
    p.px(15, 5, '#c8c8c8'); // nut non ket
    p.px(12, 5, '#3a7ad8'); // soc non ket
    p.px(18, 5, '#3a7ad8');
    p.rect(9, 6, 12, 1, '#d8d8d8');
    p.ellipse(15, 11, 4, 4, '#e8b890');
    p.px(13, 11, '#1a1008');
    p.px(17, 11, '#1a1008');
    p.rect(13.5, 11, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 11, 0.5, 0.5, '#ece4d2');
    p.px(15, 12, '#c89068'); // mui
    p.line(14, 13, 16, 13, '#7a2a20', 1); // mieng
    // ao so mi xanh
    p.line(15, 15, 15 + wob, 24, '#3a7ad8', 4);
    p.px(11, 11, '#e8b890'); // tai
    p.px(19, 11, '#e8b890');
    p.px(13, 10, '#1a1008'); // long may
    p.px(17, 10, '#1a1008');
    p.px(15, 18, '#e8e8e8'); // cuc ao
    p.px(15, 21, '#e8e8e8');
    p.ellipse(15, 18, 5, 3, '#2a6ac8');
    // o banh mi vang tren tay
    p.ellipse(21 + wob, 16, 4, 2, '#e8b830');
    p.line(18 + wob, 15, 24 + wob, 15, '#a87810', 1);
    p.line(19 + wob, 17, 23 + wob, 17, '#a87810', 1); // vet khua thu hai
    p.px(21 + wob, 14, '#f8e890');
    p.line(20 + wob, 16, 22 + wob, 16, '#c89020', 1); // vet khua giua o banh
    p.line(17, 16, 20 + wob, 15, '#2a6ac8', 2); // tay cam o banh mi
    p.px(20 + wob, 15, '#e8b890'); // ban tay
    // thung banh mi truoc mat
    p.ellipse(11, 26, 4, 3, '#8a6a3a');
    p.ellipse(11, 24, 3, 2, '#e8c820');
    p.px(10, 24, '#a87810');
    p.px(12, 24, '#a87810');
    p.px(11, 25, '#f0e8c0'); // banh trong thung
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawChaoGa(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 44, 0.26);
  const b = bake('chaoga|' + Math.floor(time * 2) % 2, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // ba ban chao ga: khan ran do, ao ba ba tim, ganh chao co noi chao boc khoi + to chao tren tay
    p.dither(6, 30, 18, 2, '#a8884a', 2);
    // ganh chao: hai thung hai ben
    p.box(5, 24, 7, 7, '#6a4a2a');
    p.box(18, 24, 7, 7, '#6a4a2a');
    p.box(6, 22, 5, 2, '#e8d8a0');
    p.box(19, 22, 5, 2, '#e8d8a0');
    p.line(5, 23, 25, 23, '#8a6a3a', 1);
    p.px(8, 26, '#3a2410'); // day buoc thung chao
    p.px(21, 26, '#3a2410');
    // ba ban chao ga
    p.ellipse(15, 14, 4, 4, '#e8b890');
    p.line(15, 18, 15, 24, '#7a4a8a', 3);
    p.px(11, 12, '#e8b890'); // tai
    p.px(19, 12, '#e8b890');
    p.px(13, 11, '#1a1008'); // long may
    p.px(17, 11, '#1a1008');
    p.line(14, 17, 16, 17, '#5a2a5a', 1); // co ao
    p.px(14, 20, '#5a2a5a'); // nep gap ao
    p.px(16, 22, '#5a2a5a');
    p.line(15, 18, 11, 15, '#e8b890', 2);
    p.line(15, 18, 19, 15, '#e8b890', 2);
    p.px(13, 12, '#1a1008');
    p.px(17, 12, '#1a1008');
    p.rect(13.5, 12, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 12, 0.5, 0.5, '#ece4d2');
    p.px(15, 13, '#c89068'); // mui
    p.line(14, 14, 16, 14, '#7a2a20', 1); // mieng
    // khan ran do
    p.ellipse(15, 10, 5, 2, '#c03a3a');
    p.line(12, 10, 18, 10, '#a82a2a', 1); // nep khan ran
    p.px(13, 9, '#eef4e0');
    p.px(17, 9, '#eef4e0');
    // to chao ga tren tay + khoi bay
    p.box(19, 12, 3, 3, '#ece4d2');
    p.px(20, 12, '#f0c040'); // thit ga trong chao
    p.px(19, 12, '#4a8a3a'); // hanh la
    p.line(20, 12, 21, 10, '#8a6a34', 1); // muong trong to chao
    p.px(20, 11, '#e8f0f0');
    p.px(19, 10, '#e8f0f0');
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawCaPhe(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 44, 0.26);
  const b = bake('caphe|' + Math.floor(time * 2) % 2, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // chu ban ca phe sua da: non ket nau, ao so mi trang, tay cam ly ca phe, xe ca phe truoc mat
    p.dither(6, 30, 18, 2, '#a8884a', 2);
    // xe ca phe
    p.box(6, 24, 18, 6, '#5a3a1e');
    p.box(7, 22, 16, 2, '#8a5a2a');
    p.line(7, 25, 23, 25, '#3a2410', 1); // van go xe ca phe
    p.px(8, 26, '#e8d8a0');
    p.px(21, 26, '#e8d8a0');
    p.rect(10, 19, 3, 3, '#3a3a3a'); // phin ca phe tren xe
    p.px(11, 19, '#c8c8c8'); // nap phin
    // chu ban ca phe
    p.ellipse(15, 14, 4, 4, '#e8b890');
    p.line(15, 18, 15, 24, '#eef4e0', 3);
    p.px(11, 12, '#e8b890'); // tai
    p.px(19, 12, '#e8b890');
    p.px(13, 11, '#1a1008'); // long may
    p.px(17, 11, '#1a1008');
    p.line(14, 17, 16, 17, '#c8c8c0', 1); // co ao
    p.px(15, 20, '#c8c8c0'); // cuc ao
    p.px(15, 22, '#c8c8c0');
    p.line(15, 18, 11, 15, '#e8b890', 2);
    p.line(15, 18, 19, 15, '#e8b890', 2);
    p.px(13, 12, '#1a1008');
    p.px(17, 12, '#1a1008');
    p.rect(13.5, 12, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 12, 0.5, 0.5, '#ece4d2');
    p.px(15, 13, '#c89068'); // mui
    p.line(14, 14, 16, 14, '#7a2a20', 1); // mieng
    // non ket nau
    p.ellipse(15, 10, 5, 2, '#5a3a1e');
    p.px(15, 9, '#7a5a2a'); // nut non ket
    // ly ca phe sua da tren tay
    p.box(19, 12, 3, 4, '#d8c8a0');
    p.px(20, 14, '#e8d8b0'); // sua dac duoi day ly
    p.box(19, 12, 3, 2, '#3a2410');
    p.px(22, 13, '#d8c8a0'); // quai ly ca phe
    p.px(20, 11, '#e8f0f0');
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawHuTieu(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 40, 0.26);
  const wob = Math.round(Math.sin(time * 2) * 1);
  const b = bake('hutieu|' + wob, 60, 68, 30, 66, (p) => {
    p.zoom(2);
    // chu ban hu tieu go sang: non ket den, ao so mi trang, tay go muong vao to, xe hu tieu truoc mat
    p.dither(8, 30, 14, 2, '#a8884a', 2);
    // non ket den + dau
    p.ellipse(15, 6, 6, 2, '#262422');
    p.px(15, 5, '#4a4a4a'); // nut non ket
    p.rect(9, 6, 12, 1, '#1a2220');
    p.ellipse(15, 11, 4, 4, '#e8b890');
    p.px(13, 11, '#1a1008');
    p.px(17, 11, '#1a1008');
    p.rect(13.5, 11, 0.5, 0.5, '#ece4d2'); // anh sang trong mat
    p.rect(17.5, 11, 0.5, 0.5, '#ece4d2');
    p.px(15, 12, '#c89068'); // mui
    p.line(14, 13, 16, 13, '#7a2a20', 1); // mieng
    // ao so mi trang
    p.line(15, 15, 15 + wob, 24, '#e8e8e8', 4);
    p.px(11, 11, '#e8b890'); // tai
    p.px(19, 11, '#e8b890');
    p.px(13, 10, '#1a1008'); // long may
    p.px(17, 10, '#1a1008');
    p.px(15, 18, '#b8b8b8'); // cuc ao
    p.px(15, 21, '#b8b8b8');
    p.ellipse(15, 18, 5, 3, '#d8d8d8');
    // to hu tieu tren tay
    p.ellipse(21 + wob, 16, 4, 2, '#ece4d2');
    p.line(18 + wob, 15, 24 + wob, 15, '#c8b890', 1);
    p.px(21 + wob, 14, '#d83838');
    p.px(20 + wob, 15, '#f0e8c0'); // soi mi trong to
    p.line(17, 16, 20 + wob, 15, '#d8d8d8', 2); // tay go muong vao to
    p.px(20 + wob, 15, '#e8b890'); // ban tay
    p.px(22 + wob, 15, '#4a8a3a'); // hanh la trong to
    p.line(23 + wob, 14, 24 + wob, 17, '#8a6a34', 1); // doi dua
    // xe hu tieu truoc mat
    p.ellipse(11, 26, 4, 3, '#6a4a2a');
    p.ellipse(11, 24, 3, 2, '#c8a060');
    p.px(10, 24, '#8a5a3a');
    p.px(12, 24, '#8a5a3a');
    p.px(11, 24, '#e8d8a0'); // anh sang tren nuoc leo
  });
  blit(ctx, b, x, y, false, 1);
}
