// Procedural pixel art for the Bến Đầu Nguồn map: stilt houses, palms, mangroves and points of interest.
// All coordinates are world units with 1 virtual pixel = 2 world units, so everything snaps to even values.

import { DeltaPoi } from './delta_world';
import type { WallProp } from './types';
import * as PO from './poi_sprites';
import { bake, blit, footShadow, haloSprite, shade } from './sprite_kit';
import { crowdSheetImg, crowdSheetReady, CROWD_STRANGER } from './villagers';
import { LEAF_RAMP, WATER_RAMP_BLACK } from './style_ref'; // G2 A202/A208: la dua + phan chieu gom ve ramp chuan
import { windSwayQ } from './wind'; // P8: 1 nguon gio chung

const snap = (v: number) => Math.round(v * 0.5) * 2;

function hash(n: number): number {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  return ((Math.imul(h, 0xc2b2ae35) ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Thatched nipa-palm stilt house with a hipped roof. `night` lights the windows and porch lantern. */
/**
 * Pre-rendered sprite cache (FULL resolution: 1 canvas px = 1 world, x2 so voi virtual px).
 * Houses and palms are thousands of fillRects each, so they are drawn once per variant and
 * blitted every frame. Callers draw in world units with the anchor at (0, 0); the sprite
 * covers [-left, right] x [-up, down] around it.
 */
/**
 * A 1-pixel dark outline around everything solid in a sprite (the crisp edge of Stardew-style art):
 * every clear pixel touching a solid one becomes a deep warm brown. Soft shadows don't count as solid.
 */
function outlineSprite(c: HTMLCanvasElement) {
  const g = c.getContext('2d');
  if (!g || !c.width || !c.height) return;
  const w = c.width;
  const h = c.height;
  const img = g.getImageData(0, 0, w, h);
  const a = img.data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && a[(y * w + x) * 4 + 3] > 200;
  const mark: number[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (a[(y * w + x) * 4 + 3] > 40) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) mark.push(y * w + x);
    }
  for (const i of mark) {
    a[i * 4] = 34;
    a[i * 4 + 1] = 22;
    a[i * 4 + 2] = 14;
    a[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}

const spriteCache = new Map<string, HTMLCanvasElement>();
/** Lay sprite da bake theo key (dung chung cache voi blitCached). */
function getCachedSprite(
  key: string,
  left: number,
  up: number,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void
): HTMLCanvasElement {
  let c = spriteCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (g) {
      g.imageSmoothingEnabled = false;
      g.scale(1, 1);
      g.translate(left, up);
      draw(g);
      outlineSprite(c);
    }
    spriteCache.set(key, c);
  }
  return c;
}

function blitCached(
  ctx: CanvasRenderingContext2D,
  key: string,
  ax: number,
  ay: number,
  left: number,
  up: number,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void
) {
  const c = getCachedSprite(key, left, up, w, h, draw);
  ctx.drawImage(c, ax - left, ay - up, w, h);
}

/** Thatched stilt house (cached per house and day/night). */
export function renderStiltHouse(ctx: CanvasRenderingContext2D, wall: WallProp, night: boolean) {
  const x = snap(wall.x);
  const y = snap(wall.y);
  const w = snap(wall.width);
  const h = snap(wall.height);
  const up = houseFacadeH(wall.houseStyle ?? 0) + 84;
  // G2: them houseStyle vao key — cu key khong co style, doi style ma
  // id/vi tri/kich thuoc giu nguyen se tai dung sprite cu (phat hien sweep).
  blitCached(ctx, `h${wall.id}|${x},${y}|${w}x${h}|s${wall.houseStyle ?? 0}|${night ? 1 : 0}`, x, y, 48, up, w + 96, h + up + 48, (g) => {
    g.translate(-x, -y);
    drawStiltHouse(g, wall, night);
  });
}

/** Phan chieu nha san lat doc tren mat nuoc, neo o chan truoc nha (y + height). */
export function renderStiltHouseReflection(ctx: CanvasRenderingContext2D, wall: WallProp, night: boolean) {
  const footY = snap(wall.y + wall.height);
  ctx.save();
  ctx.translate(0, footY * 2 + 4);
  ctx.scale(1, -1);
  renderStiltHouse(ctx, wall, night);
  ctx.restore();
}

/** Height of a village house's front (stilts or plinth + walls) in world units */
export function houseFacadeH(style: number): number {
  return (HOUSE_STYLES[style] ?? HOUSE_STYLES[0]).stilts ? 124 : 96;
}

interface HouseStyle {
  stilts: boolean;
  plinth: string[];
  wallKind: 'weave' | 'plank' | 'plaster';
  wall: string[];
  posts: string | null;
  roofKind: 'thatch' | 'tile' | 'tin';
  /** back a/b, front a/b, lit hip a/b, dark hip a/b, eave 1/2, course back/front, highlight back/front */
  roof: string[];
}

const HOUSE_STYLES: HouseStyle[] = [
  // 0 nhà sàn lá dừa, vách phên tre
  { stilts: true, plinth: [], wallKind: 'weave', wall: ['#8a6a3a', '#a37a4c', '#7d5934'], posts: '#4a321e', roofKind: 'thatch', roof: ['#c8a060', '#b8924f', '#a88040', '#9a7436', '#d8b56e', '#c8a060', '#7a5a2a', '#6a4a2a', '#6a4a20', '#5a3a1e', '#9a763c', '#7c5a28', '#e2c482', '#c09654'] },
  // 1 nhà ngói vách vôi vàng, nền gạch
  { stilts: false, plinth: ['#6a3a26', '#8a4a32', '#a85a3a'], wallKind: 'plaster', wall: ['#e0c88a', '#d4b874', '#b89a5a', '#8a7246'], posts: null, roofKind: 'tile', roof: ['#b8503a', '#a8442e', '#9a3e28', '#8a3a26', '#c8664a', '#b85a40', '#6a2a18', '#5e2414', '#4a1e10', '#4a1e10'] },
  // 2 nhà mái tôn, vách ván sơn xanh bạc màu
  { stilts: true, plinth: [], wallKind: 'plank', wall: ['#5a8a86', '#6e9e98', '#366868'], posts: '#2e4a48', roofKind: 'tin', roof: ['#a8b2b4', '#9aa4a8', '#8a9498', '#7e888c', '#c0c8ca', '#b4bcbe', '#5e686c', '#545e62', '#dfe4e4', '#dfe4e4'] },
  // 3 chòi lá vách đất
  { stilts: false, plinth: ['#5a4430', '#6a5038', '#7a5e42'], wallKind: 'plaster', wall: ['#8a6a48', '#9a7550', '#6e5236', '#4e3a26'], posts: '#4a3420', roofKind: 'thatch', roof: ['#8e8250', '#807446', '#74683c', '#685c34', '#a49460', '#988a56', '#4e4626', '#443c20', '#4a4020', '#3e361a', '#6a5e32', '#5a5028', '#b4a870', '#94884e'] },
  // 4 nhà sàn gỗ, mái lá sẫm — G2: tang tuong phan vach/mai (vach giua
  // #7e5434 -> #a37a4c sang hon, mai chinh #8a6a3a -> #6a4a2a sam hon)
  { stilts: true, plinth: [], wallKind: 'plank', wall: ['#6a4a2a', '#a37a4c', '#4a2e18'], posts: '#2e1c0e', roofKind: 'thatch', roof: ['#6a4a2a', '#7c5e32', '#6a4a2a', '#6a4a2a', '#9e7e48', '#8a6a3a', '#4a3418', '#3a2410', '#3a2410', '#3a2410', '#5e4420', '#4e381a', '#c8a060', '#8a6a3a'] },
];

/** Door paint: [day, top rail, shadow] */
const DOOR_COLORS = [
  ['#7a3a2c', '#9a4a36', '#5e2c22'],
  ['#2a5a6a', '#3a7286', '#224a56'],
  ['#3f6a34', '#4e864e', '#2e5228'],
  ['#8a6a2a', '#a8843a', '#5e4a1e'],
];

function drawStiltHouse(ctx: CanvasRenderingContext2D, wall: WallProp, night: boolean) {
  const x = snap(wall.x);
  const y = snap(wall.y);
  const w = snap(wall.width);
  const h = snap(wall.height);
  const style = wall.houseStyle ?? 0;
  const P = HOUSE_STYLES[style] ?? HOUSE_STYLES[0];
  // true to scale beside a 52-unit (1.6 m) villager: ~1.1 m stilts, ~2.6 m walls, a 1.9 m door
  const F = houseFacadeH(style);
  const stiltH = P.stilts ? 36 : 12;
  const baseY = y + h;
  const stiltTop = baseY - stiltH;
  const wallTop = baseY - F;
  const id = wall.id;
  const rect = (c: string, rx: number, ry: number, rw: number, rh: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(rx, ry, rw, rh);
  };

  // --- Stilts, cross bracing and the dark crawlspace (or a brick / packed-earth plinth)
  if (!P.stilts) {
    rect(P.plinth[0], x - 2, stiltTop, w + 4, stiltH);
    for (let py = stiltTop + 2; py < stiltTop + stiltH; py += 4)
      for (let px = x - 2 + (((py - stiltTop) >> 2) & 1) * 4; px < x + w; px += 8) rect(P.plinth[1], px, py, 6, 2);
    rect(P.plinth[2], x - 2, stiltTop, w + 4, 2);
  } else rect('#1c1612', x + 2, stiltTop, w - 4, stiltH);
  for (let sx = x + 4; P.stilts && sx < x + w - 4; sx += 30) {
    rect('#4e3622', sx, stiltTop, 6, stiltH);
    rect('#7a5a3a', sx, stiltTop, 2, stiltH);
    rect('#2e1e10', sx + 3, stiltTop + 2, 1, stiltH - 4); // van go doc cot
    if (sx + 30 < x + w - 4) {
      // X bracing between the posts
      for (let k = 0; k < 24; k += 2) {
        rect('#34281a', sx + 6 + k, stiltTop + 4 + k, 2, 2);
        rect('#34281a', sx + 6 + k, stiltTop + 28 - k, 2, 2);
      }
    }
  }

  // --- Walls: woven bamboo panels (phên tre) between dark posts
  const wallH = stiltTop - wallTop;
  rect(P.wall[0], x, wallTop, w, wallH);
  if (P.wallKind === 'weave') {
    for (let py = wallTop + 7; py < stiltTop; py += 8) rect('#5a3a1e', x, py, w, 1); // day buoc ngang giu phen
    for (let py = wallTop; py < stiltTop; py += 4) {
      for (let px = x; px < x + w; px += 4) {
        const weave = ((px - x) / 4 + (py - wallTop) / 4) & 1;
        rect(weave ? P.wall[1] : P.wall[2], px, py, 2, 2);
      }
    }
  } else if (P.wallKind === 'plank') {
    for (let py = wallTop + 4; py < stiltTop; py += 6) rect(P.wall[2], x, py, w, 2);
    for (let py = wallTop + 1; py < stiltTop; py += 6) rect(P.wall[1], x + 6 + ((py * 7) % Math.max(8, w - 12)), py, 10, 1); // van go ngang tung tam van
    for (let i = 0; i < w / 6; i++) rect(P.wall[1], snap(x + hash(id * 71 + i) * (w - 8)), snap(wallTop + hash(id * 19 + i) * (wallH - 4)), 6, 2);
  } else {
    // plaster or mud: blotches, a damp band along the bottom, a few cracks
    for (let i = 0; i < w / 4; i++) rect(i % 3 ? P.wall[1] : P.wall[2], snap(x + hash(id * 37 + i) * (w - 4)), snap(wallTop + hash(id * 53 + i) * (wallH - 4)), 4, 2);
    rect(P.wall[2], x, stiltTop - 8, w, 4);
    for (let k = 0; k < 3; k++) {
      const cx = snap(x + 8 + hash(id * 11 + k) * (w - 16));
      for (let j = 0; j < 4; j++) rect(P.wall[3] ?? P.wall[2], cx + (j & 1) * 2, wallTop + 8 + j * 2 + k * 6, 2, 2);
    }
  }
  if (P.posts) {
    for (let px = x; px <= x + w - 4; px += Math.max(24, snap(w / 4))) rect(P.posts, px, wallTop, 4, wallH);
    rect(P.posts, x + w - 4, wallTop, 4, wallH);
  }
  rect('#c98e5c', x + 4, stiltTop - 2, w - 8, 2); // floor beam highlight
  rect('#34281a', x, stiltTop - 4, w, 2);

  // --- Door with a faded curtain, ladder down to the yard
  const DW = 32;
  const DH = 80;
  const doorX = snap(x + w / 2 - DW / 2);
  rect('#241a12', doorX - 4, stiltTop - DH - 4, DW + 8, DH + 4);
  const door = DOOR_COLORS[Math.floor(hash(id * 313) * DOOR_COLORS.length)];
  rect(night ? door[2] : door[0], doorX, stiltTop - DH, DW, DH);
  rect(night ? door[0] : door[1], doorX, stiltTop - DH, DW, 4);
  for (let k = 4; k < DW; k += 6) rect(door[2], doorX + k, stiltTop - DH + 6, 2, DH - 6);
  rect('#e8c040', doorX + DW - 6, stiltTop - DH / 2, 2, 2); // latch
  rect('#1a1008', doorX - 1, stiltTop - DH, 1, DH); // khung cua trai 1-world
  rect('#1a1008', doorX + DW, stiltTop - DH, 1, DH); // khung cua phai 1-world
  rect(door[2], doorX, stiltTop - DH / 2 - 1, DW, 1); // thanh ngang giua cua
  // Rem cua phai mau, keo lech sang mot ben (ban dem toi hon)
  const curtain = night ? '#6a6050' : '#e8dcc0';
  const curtainD = night ? '#4a4438' : '#c8b890';
  rect(curtain, doorX + 2, stiltTop - DH, 8, 46);
  rect(curtainD, doorX + 2, stiltTop - DH, 2, 46);
  rect(curtainD, doorX + 6, stiltTop - DH, 2, 46);
  rect(curtain, doorX + 2, stiltTop - DH + 44, 8, 2);
  if (P.stilts) {
    // a ladder down to the yard
    rect('#4e3622', doorX + 2, stiltTop, 4, stiltH);
    rect('#4e3622', doorX + DW - 6, stiltTop, 4, stiltH);
    for (let k = 4; k < stiltH; k += 8) rect('#8a6a3a', doorX + 2, stiltTop + k, DW - 4, 2);
  } else {
    rect('#9a8a72', doorX - 6, stiltTop + stiltH - 4, DW + 12, 4);
    rect('#b8a88a', doorX - 6, stiltTop + stiltH - 4, DW + 12, 2);
  }

  // --- Windows with propped shutters; warm glow and spill at night
  // two to four windows depending on the width, at a person's eye height
  const winY = stiltTop - 48;
  const nWin = w > 250 ? 4 : w > 180 ? 2 : 1;
  for (let i = 0; i < nWin; i++) {
    const wx = snap(nWin === 1 ? x + 14 : x + 16 + ((w - 56) * i) / (nWin - 1));
    if (wx + 24 > doorX - 6 && wx < doorX + DW + 6) continue;
    rect('#3a2410', wx - 2, winY - 2, 28, 22);
    rect(night ? '#ffd27a' : '#241a12', wx, winY, 24, 18);
    rect(night ? '#e8a040' : '#34281a', wx + 11, winY, 2, 18); // centre bar
    rect(night ? '#e8a040' : '#34281a', wx, winY + 8, 24, 1); // thanh ngang cua so 1-world
    if (night) rect('#ffb84d', wx, winY + 12, 24, 6);
    rect('#6a4a2a', wx - 4, winY - 8, 32, 4); // propped shutter
    rect('#8a6a3a', wx - 4, winY - 8, 32, 2);
  }

  // --- Clay water jar (lu) and a basket by the stilts
  const jarX = x + w - 14 - (id % 2) * (w - 30);
  rect('#3d2a1c', jarX - 6, baseY - 2, 14, 2);
  rect('#6e3a22', jarX - 6, baseY - 14, 12, 12);
  rect('#8a4a2c', jarX - 4, baseY - 16, 8, 14);
  rect('#a8603a', jarX - 4, baseY - 14, 2, 8);
  rect('#241a12', jarX - 4, baseY - 18, 8, 2);
  if (id % 3 === 0) {
    const bxk = x + 10;
    rect('#7a6236', bxk, baseY - 8, 10, 6);
    rect('#a8884a', bxk, baseY - 8, 10, 2);
  }

  // --- Hipped thatch roof: back slope, ridge, front slope, lit west hip, shaded east hip
  const rx = x - 10;
  const rw = w + 20;
  const roofTop = y - F - 8;
  const eaveY = wallTop + 8;
  const ridgeY = snap(roofTop + (eaveY - roofTop) * 0.38);
  const hipIn = snap(Math.min(36, rw * 0.2));
  for (let ry = roofTop; ry < eaveY; ry += 2) {
    const back = ry < ridgeY;
    const t = back ? (ry - roofTop) / Math.max(1, ridgeY - roofTop) : 1 - (ry - ridgeY) / Math.max(1, eaveY - ridgeY);
    const inset = snap(hipIn * t);
    const course = ((ry - roofTop) >> 2) & 1;
    // Slope body
    const R = P.roof;
    rect(back ? (course ? R[0] : R[1]) : course ? R[2] : R[3], rx + inset, ry, rw - inset * 2, 2);
    // Hips
    rect(course ? R[4] : R[5], rx, ry, inset, 2);
    rect(course ? R[6] : R[7], rx + rw - inset, ry, inset, 2);
  }
  if (P.roofKind === 'tile') {
    // terracotta tiles: course lines and staggered seams
    for (let ry = roofTop + 4; ry < eaveY - 2; ry += 6) {
      const back = ry < ridgeY;
      rect(back ? '#8a3a26' : '#6e2c18', rx + 2, ry, rw - 4, 2);
      for (let ex = rx + 6 + (((ry - roofTop) / 6) & 1) * 4; ex < rx + rw - 4; ex += 8) rect(back ? '#7a2a20' : '#5e2414', ex, ry - 4, 1, 4); // mach doc giua vien ngoi
      for (let ex = rx + 4 + (((ry - roofTop) / 6) & 1) * 4; ex < rx + rw - 4; ex += 8) rect(back ? '#c8603a' : '#a04a2a', ex, ry - 4, 2, 4);
    }
    for (let i = 0; i < rw / 10; i++) rect('#5a6a3a', snap(rx + 4 + hash(id * 7 + i) * (rw - 8)), snap(roofTop + 4 + hash(id * 9 + i) * (eaveY - roofTop - 8)), 4, 2);
  } else if (P.roofKind === 'tin') {
    // corrugated tin: vertical ribs, rust bleeding down from the nails
    for (let ex = rx + 2; ex < rx + rw - 2; ex += 4) rect('rgba(30, 40, 46, 0.35)', ex, roofTop + 2, 2, eaveY - roofTop - 2);
    for (let ex = rx + 4; ex < rx + rw - 2; ex += 8) rect('rgba(220, 230, 230, 0.5)', ex, roofTop + 2, 1, eaveY - roofTop - 2); // song ton sang 1-world
    for (let i = 0; i < 6; i++) {
      const ex = snap(rx + 6 + hash(id * 17 + i) * (rw - 12));
      const ey = snap(roofTop + 4 + hash(id * 23 + i) * (eaveY - roofTop - 16));
      rect('#8a4a28', ex, ey, 4, 2);
      rect('rgba(138, 74, 40, 0.6)', ex, ey + 2, 2, 8);
    }
  }
  if (P.roofKind === 'thatch') {
  // Thatch courses: ragged lower edges of each layer of leaves
  for (let ry = roofTop + 6; ry < eaveY - 2; ry += 6) {
    const back = ry < ridgeY;
    for (let ex = rx + 2; ex < rx + rw - 2; ex += 2) {
      if (hash(id * 4099 + ex * 31 + ry) < 0.45) rect(back ? P.roof[10] : P.roof[11], ex, ry, 2, 2);
    }
  }
  // Soi la doc 1-world chay doc mai la
  for (let ex = rx + 3; ex < rx + rw - 2; ex += 5) {
    const strand = hash(id * 311 + ex) > 0.5 ? P.roof[12] : P.roof[13];
    rect(strand, ex, roofTop + 4 + Math.floor(hash(id * 17 + ex) * 8) * 2, 1, Math.max(4, (eaveY - roofTop) / 3));
  }
  // Leaf-tip highlights
  for (let i = 0; i < (rw * (eaveY - roofTop)) / 70; i++) {
    const hx = snap(rx + 2 + hash(id * 977 + i) * (rw - 6));
    const hy = snap(roofTop + 2 + hash(id * 131 + i * 7) * (eaveY - roofTop - 6));
    rect(hy < ridgeY ? P.roof[12] : P.roof[13], hx, hy, 2, 2);
  }
  // Ridge cap with tied bundles
  rect('#5a3a1e', rx + hipIn - 2, ridgeY - 4, rw - hipIn * 2 + 4, 6);
  rect('#7a5628', rx + hipIn, ridgeY - 4, rw - hipIn * 2, 2);
  for (let bx = rx + hipIn + 4; bx < rx + rw - hipIn - 4; bx += 12) rect('#3a2410', bx, ridgeY - 4, 2, 6);
  // Hip ridges
  for (let k = 0; k < hipIn; k += 2) {
    const fy = Math.round(((ridgeY - roofTop) * k) / hipIn);
    const by = Math.round(((eaveY - ridgeY) * k) / hipIn);
    rect('#e6c88a', rx + k, roofTop + fy, 2, 2);
    rect('#e6c88a', rx + k, eaveY - by - 2, 2, 2);
    rect('#4e3618', rx + rw - k - 2, roofTop + fy, 2, 2);
    rect('#4e3618', rx + rw - k - 2, eaveY - by - 2, 2, 2);
  }
  }
  // Eave: ragged thatch fringe, or a clean tile / tin edge; a shadow band onto the wall either way
  rect('rgba(20, 12, 6, 0.45)', x, eaveY, w, 6);
  if (P.roofKind === 'thatch') {
    for (let ex = rx; ex < rx + rw; ex += 2) {
      const len = 2 + Math.floor(hash(id * 53 + ex) * 3) * 2;
      rect(hash(id + ex) > 0.5 ? P.roof[8] : P.roof[9], ex, eaveY - 2, 2, len);
    }
  } else rect(P.roof[8], rx, eaveY - 2, rw, 4);

  // --- Red paper lantern hanging from the eave beside the door
  const lx = doorX + 24;
  rect('#241a12', lx + 2, eaveY + 2, 2, 6);
  rect(night ? '#ff6a3a' : '#a8302a', lx - 2, eaveY + 8, 10, 10);
  rect(night ? '#ffc070' : '#c8463a', lx, eaveY + 10, 6, 6);
  rect(night ? '#d84a2a' : '#7a2018', lx + 1, eaveY + 9, 1, 8); // nan den long 1-world
  rect(night ? '#d84a2a' : '#7a2018', lx + 6, eaveY + 9, 1, 8);
  rect('#f2c04a', lx, eaveY + 18, 6, 2);
  rect('#f2c04a', lx + 2, eaveY + 20, 2, 4);

  // --- Yard life around the house (baked with it)
  const seedH = id * 7919;
  const yardY = baseY + 16;
  // Bàn thờ ông Thiên: a little altar on a post with incense and a fruit plate
  const ax = x - 22;
  rect('#5a3a1e', ax + 6, yardY - 30, 4, 30);
  rect('#8a2a1e', ax, yardY - 40, 16, 10);
  rect('#b83a2a', ax, yardY - 40, 16, 2);
  rect('#e8c040', ax + 2, yardY - 36, 12, 2);
  rect('#3a1a10', ax - 2, yardY - 42, 20, 2);
  rect('#d8a040', ax + 6, yardY - 46, 2, 6);
  rect('#ff8a3a', ax + 6, yardY - 48, 2, 2);
  rect('#6aa83a', ax + 10, yardY - 44, 4, 4); // fruit
  // Potted plants by the ladder
  for (let i = 0; i < 2; i++) {
    const px = x + Math.round(w * 0.5) - 26 + i * 40;
    rect('#8a4a2a', px, yardY - 8, 10, 8);
    rect('#a85a34', px, yardY - 8, 10, 2);
    rect('#3a6628', px - 2, yardY - 16, 14, 8);
    rect('#5a9a34', px, yardY - 18, 6, 4);
    if ((seedH + i) % 2) rect('#e84a6a', px + 6, yardY - 18, 4, 2);
  }
  // Fish drying rack (giàn phơi khô) on one side
  if (seedH % 3 !== 1) {
    const rx = x + w + 8;
    rect('#6a4a2a', rx, yardY - 26, 2, 26);
    rect('#6a4a2a', rx + 32, yardY - 26, 2, 26);
    rect('#8a6a34', rx, yardY - 26, 34, 2);
    for (let i = 0; i < 5; i++) {
      rect('#c8a878', rx + 3 + i * 6, yardY - 24, 4, 8);
      rect('#9a7550', rx + 3 + i * 6, yardY - 18, 4, 2);
      rect('#e8dcc0', rx + 3 + i * 6, yardY - 24, 2, 2);
    }
  }
  // Moss and sun-bleached patches on the thatch
  for (let i = 0; P.roofKind === 'thatch' && i < 6; i++) {
    const mx = x + 10 + ((seedH * (i + 3)) % Math.max(20, w - 20));
    const my = y - F + ((seedH * (i + 7)) % 30);
    rect(i % 2 ? '#5a7a34' : '#d8c890', snap(mx), snap(my), 6, 2);
  }
}

/** Coconut palm swaying in the breeze (7 cached sway poses per tree). */
export function renderPalm(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number, time: number) {
  const sway = windSwayQ(time, seed, 3); // P8: cu sin(time*0.9+seed)*3 — 7 tu the
  blitCached(ctx, `p${seed}|${sway}`, snap(x), snap(y), 220, 360, 440, 390, (g) => drawPalm(g, 0, 0, seed, sway));
}

/** A coconut palm's size, true to scale: 230-270 world tall (3.6-4.2x hero), crown leaning off the base */
export function palmShape(seed: number): { height: number; crownDx: number } {
  const lean = hash(seed) > 0.5 ? 1 : -1;
  const height = 230 + Math.floor(hash(seed + 1) * 5) * 10;
  return { height, crownDx: snap(Math.sin(1.4) * 38 * lean) };
}

function drawPalm(ctx: CanvasRenderingContext2D, bx: number, by: number, seed: number, sway: number) {
  const lean = hash(seed) > 0.5 ? 1 : -1;
  const height = palmShape(seed).height;
  const r = (c: string, rx: number, ry: number, rw: number, rh: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(rx, ry, rw, rh);
  };
  // Curved trunk with growth rings: lit west edge, shaded east edge
  let topX = bx;
  for (let i = 0; i < height; i += 2) {
    const t = i / height;
    const tx = snap(bx + Math.sin(t * 1.4) * 38 * lean + sway * 2 * t * t);
    const half = t < 0.1 ? 8 : t < 0.5 ? 6 : 5;
    const ring = ((i >> 1) % 3) === 0;
    r(ring ? '#5a412a' : '#7a5a3a', tx - half, by - i - 2, half * 2, 2);
    if (i % 6 === 0) r('#34281a', tx - 1, by - i - 2, 1, 2); // gan doc than 1-world
    r(ring ? '#7a5e3e' : '#9a7550', tx - half, by - i - 2, 2, 2);
    r('#4a3420', tx + half - 2, by - i - 2, 2, 2);
    topX = tx;
  }
  // Flared base roots
  r('#4a3420', bx - 12, by - 2, 24, 2);
  r('#5a412a', bx - 10, by - 4, 20, 2);
  r('#4a3420', bx - 8, by - 6, 16, 2);
  const cy = by - height;
  // Fronds: feathered leaves on drooping spines, back fronds first (darker)
  const fronds = 12;
  const order = [...Array(fronds).keys()].sort((a, b) => Math.sin((a / fronds) * Math.PI * 2) - Math.sin((b / fronds) * Math.PI * 2));
  for (const f of order) {
    const a = (f / fronds) * Math.PI * 2 + hash(seed + f) * 0.5;
    const dx = Math.cos(a);
    const dy = Math.sin(a) * 0.5;
    const back = dy < -0.1;
    const len = 22 + Math.floor(hash(seed * 3 + f) * 8);
    const side = dx < 0 ? -1 : 1;
    for (let k = 1; k <= len; k++) {
      const fx = snap(topX + dx * k * 3.6 + sway * 1.2 * (k / len));
      const fy = snap(cy + dy * k * 3.6 + (k / len) * (k / len) * 44);
      const tip = k > len - 3;
      // G2 A202: tau la ve doan xien 2px (cu rect 4x2 doc cung tao bac thang
      // jaggy 86-91) + xanh la gom ve LEAF_RAMP (cu ramp xanh rieng).
      r(back ? LEAF_RAMP[2] : LEAF_RAMP[3], fx - 1, fy - 2, 2, 2);
      r(back ? LEAF_RAMP[4] : LEAF_RAMP[5], fx - 1, fy - 2, 2, 1); // gan giua tau la 1-world
      if (k > 1 && !tip) {
        const leaf = Math.max(1, Math.min(6, Math.round((len - k) / 4)));
        for (let l = 1; l <= leaf; l++) {
          r(back ? LEAF_RAMP[1] : LEAF_RAMP[3], fx + side * l * 2 - 2, fy + l * 2 - 2, 2, 2);
          r(back ? LEAF_RAMP[3] : LEAF_RAMP[4], fx - side * l * 2 - 2, fy + l * 2 - 2, 2, 2);
        }
      }
      if (tip) r(back ? LEAF_RAMP[4] : LEAF_RAMP[5], fx - 2, fy, 2, 2);
    }
  }
  // Coconut cluster tucked under the crown
  r('#3e2e18', topX - 10, cy + 2, 20, 10);
  r('#6a5a2a', topX - 10, cy + 2, 6, 6);
  r('#8a7a3a', topX - 9, cy + 3, 1, 1); // diem sang tren trai dua
  r('#7a6a32', topX + 2, cy + 4, 6, 6);
  r('#9a8a42', topX + 3, cy + 5, 1, 1);
  r('#58482a', topX - 4, cy + 8, 6, 6);
  r(LEAF_RAMP[5], topX - 4, cy - 6, 6, 6);
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const canopyCache = new Map<string, HTMLCanvasElement>();

/**
 * Leafy canopy sprite in virtual pixels: a union of round clusters shaded as a lumpy sphere
 * (light from the north-west), Bayer-dithered between 4 tones, with a dark lower rim.
 * blobMode 'mangrove' (Audit2 3.1): 2-3 thuy lech tam thay vi cum tron deu —
 * cay duoc that tan xoe ngang, co eo that giua cac thuy, khong phai khoi cau.
 */
export function canopySprite(seed: number, w: number, h: number, palette: string[], scale = 1, blobMode: 'round' | 'mangrove' = 'round'): HTMLCanvasElement {
  const key = `${seed}|${w}|${h}|${palette.join()}|${scale}|${blobMode}`;
  const hit = canopyCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const g = c.getContext('2d');
  if (!g) return c;
  const blobs: { x: number; y: number; r: number; rx?: number; ry?: number }[] = [];
  if (blobMode === 'mangrove') {
    // P8 (7.1): cum tach roi nhu cay duoc that — 1 vom to lech trai thap,
    // 1 vom lech phai cao hon, 1 vom nho tren dinh, khe troi 1-4 don vi giua
    // cac cum (khong con khoi cau lien khoi); 1 cum nho day goc than de che
    // dinh than. Jitter theo seed; seed le lat guong nhu cu.
    const mirror = seed % 2 === 1;
    const j = (n: number) => (hash(seed * 31 + n) - 0.5) * 6;
    // Audit5 B#4 (TAI PHAT): lech MANH hon P8 — 1 vom to lech han 1 ben, THAP;
    // 1 vom nho thap han ben doi dien; khe troi rong giua (khong xep hang ngang deu).
    // Mau that: duoc Rhizophora/Bruguiera mien Tay — tan xoe ngang, det, co eo that
    // giua cac thuy, canh khoe chia ra ngoai silhouette (khong phai 3 qua bong).
    const base: { x: number; y: number; r: number; rx?: number; ry?: number }[] = [
      { x: 18, y: 27, r: 14, rx: 15, ry: 11 }, // vom to lech han trai, thap, det ngang (khong cham mep sprite)
      { x: 52, y: 31, r: 7, rx: 9, ry: 6 }, // vom nho thap han phai (thap hon vom to)
      // G2 A201: chom dinh cu (x:36,y:8) bay le tren dinh — HA xuong, chong
      // vao vom to de thanh 1 cum lien (khong con chom le roi).
      { x: 30, y: 16, r: 6, rx: 9, ry: 5 }, // chom dinh gan vao tan chinh
      { x: 30, y: 31, r: 4, rx: 9, ry: 3 }, // vay la phang che dinh than
    ];
    for (let i = 0; i < base.length; i++) {
      const b = base[i];
      const bx = mirror ? w - b.x : b.x;
      blobs.push({ x: (bx + j(i)) * scale, y: (b.y + j(i + 10)) * scale, r: (b.r + j(i + 20) * 0.4) * scale, rx: ((b.rx ?? b.r) + j(i + 20) * 0.4) * scale, ry: ((b.ry ?? b.r) + j(i + 20) * 0.4) * scale });
    }
  } else {
    const count = 6 + Math.floor(hash(seed) * 3);
    for (let i = 0; i < count; i++) {
      const ru = Math.min(w, h) * (0.18 + hash(seed * 7 + i) * 0.13);
      const r = ru * scale;
      blobs.push({
        x: (ru + hash(seed * 13 + i) * (w - ru * 2)) * scale,
        y: (ru + hash(seed * 29 + i) * (h - ru * 2) * 0.8) * scale,
        r,
      });
    }
  }
  const inside = (px: number, py: number) => {
    let best = -1;
    let bestK = 0;
    for (let k = 0; k < blobs.length; k++) {
      const b = blobs[k];
      const d = 1 - Math.hypot((px - b.x) / (b.rx ?? b.r), (py - b.y) / (b.ry ?? b.r));
      if (d > best) {
        best = d;
        bestK = k;
      }
    }
    return { depth: best, k: bestK };
  };
  // G2 A201: lo thay troi duc SAU outlineSprite (neu bo trong vong ve,
  // outline se to vien toi vao dung lo do) — xem cuoi ham.
  const holes: [number, number][] = [];
  for (let py = 0; py < h * scale; py++) {
    for (let px = 0; px < w * scale; px++) {
      const { depth, k } = inside(px + 0.5, py + 0.5);
      if (depth <= 0) continue;
      // R-B#3 (rescan-fix-graphics): tan duoc la cum dom la 2-3px co khe ho
      // thay troi, khong con ellipse dac. Lo theo KHOI 2x2 (hash tren
      // (px>>1, py>>1)) — 10% vung giua cum la khe troi, + khia o mep
      // (depth nong) de vien tan go ghe thay vi tron deu. Lo duc thanh
      // cum 2x2 o buoc sau (xem cuoi ham). Chi mode 'mangrove'.
      if (blobMode === 'mangrove' && depth > 0.1 && depth < 0.8 && hash(seed * 57 + (px >> 1) * 17 + (py >> 1) * 101) > 0.96) { holes.push([px, py]); continue; }
      if (blobMode === 'mangrove' && depth > 0.02 && depth < 0.25 && hash(seed * 71 + (px >> 1) * 23 + (py >> 1) * 53) > 0.97) { holes.push([px, py]); continue; }
      const b = blobs[k];
      const nx = (px + 0.5 - b.x) / (b.rx ?? b.r);
      const ny = (py + 0.5 - b.y) / (b.ry ?? b.r);
      const light = -nx * 0.9 - ny * 1.1 + depth * 0.5 + (py / (h * scale)) * -0.5 + 0.2;
      const d = (BAYER[(py & 3) * 4 + (px & 3)] / 16 - 0.5) * 0.45;
      let idx = Math.max(0, Math.min(palette.length - 1, Math.floor((light + d + 0.6) * 2.6)));
      // Highlight vang-xanh o goc tren-trai moi cum la, bong dac o goc duoi-phai
      if (nx < -0.35 && ny < -0.35) idx = Math.max(idx, palette.length - 2);
      if (nx > 0.45 && ny > 0.45) idx = 0;
      if (hash(seed * 97 + px * 131 + py * 7919) > 0.93) idx = Math.min(palette.length - 1, idx + 1);
      // R-B#3: dom la 2-3px — cum 2x2 cung tone (sang hon 1 bac) doc nhu
      // la cum thay vi dither 1px deu. Chi mode 'mangrove'.
      if (blobMode === 'mangrove' && hash(seed * 211 + (px >> 1) * 37 + (py >> 1) * 91) > 0.93) idx = Math.min(palette.length - 1, idx + 1);
      // Dark rim along the bottom edge
      if (inside(px + 0.5, py + 1.5).depth <= 0) idx = 0;
      // P8: mu uot — dai sang nhat tren dinh moi cum la (quy tac caps bai
      // tuyet: pixel trong ~2 hang ke mep tren cua cum, o nua tren cum).
      // Chi cho duoc ('mangrove'), khong doi bui/chuoi dung 'round'.
      if (blobMode === 'mangrove' && ny < -0.3 && inside(px + 0.5, py - 4.5).depth <= 0) idx = palette.length - 1;
      g.fillStyle = palette[idx];
      g.fillRect(px, py, 1, 1);
    }
  }
  outlineSprite(c);
  // G2 A201: duc lo thay troi (da ghi trong vong ve) — trong suot that,
  // khong bi outline to vien toi.
  for (const [hx, hy] of holes) g.clearRect(hx, hy, 2, 2); // R-B#3: lo 2x2 (cum dom la), khong phai 1px
  canopyCache.set(key, c);
  return c;
}

export const MANGROVE_LEAVES = ['#162b1b', '#21422a', '#2f5c36', '#457a40', '#93b95a'];

export function renderMangrove(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number, time: number) {
  const bx = snap(x);
  const by = snap(y);
  const swayQ = windSwayQ(time, seed, 2); // P8: tan nang, bien do nho (±2 world = 1 virtual px; ±1 world la sub-pixel, khong thay)
  footShadow(ctx, bx, by, 120, 0.36);
  // mapscale step 2: duoc 168 -> ~224 (x4/3 quanh goc, giu ti le than/re/tan/canh)
  const MS = 4 / 3;
  ctx.save();
  ctx.translate(bx, by);
  ctx.scale(MS, MS);
  ctx.translate(-bx, -by);
  // true to scale: ~4.5 m, standing on a tangle of arching prop roots
  // G2 A201: re DAY gap doi (4px thay vi 2px) + 2 re cheo dan nhau nhu
  // re duoc that (day bang than, cao ~1/3 cay), khong con quat deu mong.
  for (let r = -5; r <= 5; r++) {
    const rx = bx + r * 7;
    for (let k = 0; k < 16; k++) {
      const fx = snap(rx + r * k * 0.8);
      const fy = by - 34 + k * 2 + Math.round(Math.abs(r) * 0.6) * 2;
      if (fy > by) break;
      ctx.fillStyle = k < 4 ? '#6a5238' : '#3e3022';
      ctx.fillRect(fx, fy, 4, 2);
      if (k % 4 === 2) { ctx.fillStyle = '#8a7050'; ctx.fillRect(fx, fy, 2, 1); } // van re chong
    }
  }
  // Re cheo dan nhau (2 duong cheo cat nhau truoc than)
  const crossRoot = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s += 2) {
      const cx = snap(x0 + ((x1 - x0) * s) / steps);
      const cy = snap(y0 + ((y1 - y0) * s) / steps);
      ctx.fillStyle = '#3e3022';
      ctx.fillRect(cx, cy, 4, 2);
      if (s % 8 === 0) { ctx.fillStyle = '#6a5238'; ctx.fillRect(cx, cy, 2, 1); }
    }
  };
  crossRoot(bx - 34, by - 4, bx + 12, by - 34);
  crossRoot(bx + 34, by - 4, bx - 12, by - 34);
  // G2 A201: than CHE THAP thanh 2 canh (cu 1 que thang tu goc len tan):
  // than chinh len toi -72 roi tach doi, 2 canh cheo ra 2 ben len tan.
  ctx.fillStyle = '#4e3c2a';
  ctx.fillRect(bx - 4, by - 72, 8, 40);
  ctx.fillStyle = '#6a5238';
  ctx.fillRect(bx - 4, by - 72, 2, 40);
  ctx.fillStyle = '#34281a';
  ctx.fillRect(bx - 1, by - 72, 1, 40); // van doc than 1-world
  ctx.fillStyle = '#7a6248';
  ctx.fillRect(bx + 2, by - 66, 1, 28); // tho sang than 1-world
  const forkBranch = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let s = 0; s <= steps; s += 2) {
      const cx = snap(x0 + ((x1 - x0) * s) / steps);
      const cy = snap(y0 + ((y1 - y0) * s) / steps);
      ctx.fillStyle = '#4e3c2a';
      ctx.fillRect(cx, cy, 4, 4);
      ctx.fillStyle = '#6a5238';
      ctx.fillRect(cx, cy, 4, 2);
    }
  };
  forkBranch(bx - 2, by - 72, bx - 18, by - 100);
  forkBranch(bx + 2, by - 72, bx + 16, by - 98);
  // Audit2 3.1: 1-2 canh ngang chia ra ngoai mep tan (ve TRUOC tan de goc canh
  // bi la che, chi ngon canh + cum la nho o dau canh lo ra). Canh chinh dai
  // mot ben, canh phu ngan hon ben doi dien, huong doi theo seed.
  const branchFlip = seed % 2 === 1;
  const branchDir = branchFlip ? 1 : -1;
  // Audit5 B#4: canh DAY 4px (cu 2px) chia ra ngoai silhouette thay duoc o co choi
  // G2 A201: canh ngang CONG XUONG 10px tren ca chieu dai (cu thang ngang
  // nhu ang-ten); GIU dai 96/88 theo check_gd6_ui (Audit2 3.1: canh phai
  // cham mep tan) — chi them do vong, khong rut ngan.
  // R-B#3 (rescan-fix-graphics): canh CONG BAC 2 — phang o goc, ru xuong
  // o ngon (tong vong 26px, cu chi 10px thang cheo nhu ang-ten). Buoc 2px
  // (cu 8px) de duong cong min, khong bac thang o doan doc gan ngon.
  // GIU dai 96/88 (check_audit5_roster B#4 + check_gd6_ui khoa) va day 4px.
  const SAG = 26;
  const drawBranch = (dir: number, y: number, len: number) => {
    const steps = Math.max(1, Math.floor(len / 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const bx0 = bx + dir * (4 + len * t);
      const by0 = y + Math.round(SAG * t * t);
      ctx.fillStyle = '#3e3022';
      ctx.fillRect(Math.min(bx0, bx0 + dir * 3), by0, 3, 4);
      ctx.fillStyle = '#6a5238';
      ctx.fillRect(Math.min(bx0, bx0 + dir * 3), by0, 3, 2);
      ctx.fillStyle = '#34281a';
      ctx.fillRect(Math.min(bx0, bx0 + dir * 3), by0 + 3, 3, 1);
    }
    // Cum la nho o dau canh (2-3 diem la theo palette, khong phai vong tron)
    const tipX = bx + dir * (4 + len);
    const tipY = y + SAG - 2;
    ctx.fillStyle = MANGROVE_LEAVES[2];
    ctx.fillRect(tipX - 3, tipY - 4, 5, 4);
    ctx.fillRect(tipX - 1, tipY - 7, 4, 4);
    ctx.fillStyle = MANGROVE_LEAVES[3];
    ctx.fillRect(tipX - 2, tipY - 5, 3, 2);
    ctx.fillStyle = MANGROVE_LEAVES[4];
    ctx.fillRect(tipX, tipY - 7, 2, 2);
  };
  drawBranch(branchDir, by - 118, 96);
  drawBranch(-branchDir, by - 130, 88);
  const sprite = canopySprite(seed % 6, 64, 40, MANGROVE_LEAVES, 2, 'mangrove');
  ctx.drawImage(sprite, bx - 64 + swayQ, by - 156, 128, 80);
  // Audit2 3.1: tan doi cho cay lon (1/3 cay): tan phu nho hon, lech phai va
  // thap hon mot chut, dung bien the khac de khong trung lap hinh dang.
  if (seed % 3 === 0) {
    const sprite2 = canopySprite((seed + 3) % 6, 64, 40, MANGROVE_LEAVES, 2, 'mangrove');
    ctx.drawImage(sprite2, bx - 6 + swayQ, by - 148, 76, 48);
  }
  // P8 (7.1): 2-3 canh chia ra ngoai tan — net 1px mau toi nhu canh duoc
  // that (anh ref-mangrove-sunset.jpg: canh khoe, cum la o dau canh, khe
  // troi giua cac cum). Ve SAU tan de ngon canh lo ra ngoai silhouette;
  // doan trong tan doc nhu canh xen giua cum la. Cung lech swayQ voi tan,
  // lat guong theo seed nhu tan.
  const twigDir = seed % 2 === 1 ? 1 : -1;
  const drawTwig = (x0: number, y0: number, x1: number, y1: number) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    ctx.fillStyle = '#34281a';
    for (let s = 0; s <= steps; s++) {
      ctx.fillRect(snap(x0 + ((x1 - x0) * s) / steps), snap(y0 + ((y1 - y0) * s) / steps), 3, 3);
    }
    // Cum la nho o dau canh (2-3 diem la theo palette)
    ctx.fillStyle = MANGROVE_LEAVES[2];
    ctx.fillRect(snap(x1) - 2, snap(y1) - 3, 4, 3);
    ctx.fillStyle = MANGROVE_LEAVES[4];
    ctx.fillRect(snap(x1) - 1, snap(y1) - 4, 2, 2);
  };
  drawTwig(bx - 38 * twigDir + swayQ, by - 122, bx - 68 * twigDir + swayQ, by - 148);
  drawTwig(bx + 38 * twigDir + swayQ, by - 134, bx + 70 * twigDir + swayQ, by - 152);
  drawTwig(bx - 2 * twigDir + swayQ, by - 148, bx + 4 * twigDir + swayQ, by - 168);
  ctx.restore();
}
const sparkle = (ctx: CanvasRenderingContext2D, x: number, y: number, time: number, color = '#fff4b0') => {
  const p = Math.floor(time * 4 + x) % 4;
  if (p === 3) return;
  ctx.fillStyle = color;
  ctx.fillRect(x - 1, y - 4 - p * 2, 2, 2);
  if (p === 1) {
    ctx.fillRect(x - 4, y - 6, 2, 2);
    ctx.fillRect(x + 2, y - 6, 2, 2);
  }
};

/**
 * Interaction prompt as a small carved-wood plaque with a key cap, in the VT323 pixel font
 * (keeps Vietnamese diacritics, unlike the blocky debug font). Text like "E: THẮP ĐÈN $60".
 */
export function drawPrompt(ctx: CanvasRenderingContext2D, text: string, x: number, y: number) {
  const label = text.replace(/^E:\s*/, '');
  ctx.save();
  ctx.font = '20px VT323, monospace';
  ctx.textBaseline = 'middle';
  const tw = Math.ceil(ctx.measureText(label).width / 2) * 2;
  const w = tw + 34;
  const left = snap(x - w / 2);
  // Audit2 2.6: clamp mep tren nhu TextOverlay.prompt (tam bang cao 24px,
  // tam o y; vat sat mep tren thi top am, bi cat dinh).
  const top = Math.max(4, snap(y - 12));
  ctx.fillStyle = 'rgba(12, 8, 4, 0.55)';
  ctx.fillRect(left + 2, top + 4, w, 24);
  ctx.fillStyle = '#3a2410';
  ctx.fillRect(left, top, w, 24);
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(left + 2, top + 2, w - 4, 20);
  ctx.fillStyle = '#6a4a2a';
  ctx.fillRect(left + 2, top + 2, w - 4, 2);
  // Key cap
  ctx.fillStyle = '#e8dcc0';
  ctx.fillRect(left + 6, top + 4, 16, 16);
  ctx.fillStyle = '#b8a882';
  ctx.fillRect(left + 6, top + 18, 16, 2);
  ctx.fillStyle = '#3a2410';
  ctx.textAlign = 'center';
  ctx.fillText('E', left + 14, top + 12);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a1008';
  ctx.fillText(label, left + 28, top + 14);
  ctx.fillStyle = '#fff0c8';
  ctx.fillText(label, left + 28, top + 12);
  ctx.restore();
}

/** Draws a POI at its ground position. `near` shows the [E] prompt. */
export function renderPoi(
  ctx: CanvasRenderingContext2D,
  poi: DeltaPoi,
  time: number,
  night: boolean,
  near: boolean,
  prompt: string
) {
  const x = snap(poi.x);
  const y = snap(poi.y);
  ctx.save();
  switch (poi.kind) {
    case 'NOTE': {
      if (poi.id === 'note_stele') PO.drawStele(ctx, x, y);
      else if (poi.id === 'note_bottle') PO.drawBottle(ctx, x, y);
      else PO.drawNotePost(ctx, x, y, poi.done, poi.id === 'note_scarecrow');
      if (!poi.done) sparkle(ctx, x, y - 30, time);
      break;
    }
    case 'CACHE': {
      PO.drawCache(ctx, x, y, poi.done);
      if (!poi.done) sparkle(ctx, x, y - 14, time, '#ffe08a');
      break;
    }
    case 'BIG_CACHE': {
      PO.drawCache(ctx, x, y, poi.done);
      if (!poi.done) sparkle(ctx, x, y - 14, time, '#ffd040');
      if (!poi.done) sparkle(ctx, x, y - 26, time + 1.3, '#fff2b0');
      break;
    }
    case 'BOAT': {
      PO.drawSunkenBoat(ctx, x, y);
      if (!poi.done) sparkle(ctx, x, y - 14, time, '#bde8ff');
      break;
    }
    case 'SKIFF': {
      PO.drawSkiffPoi(ctx, x, y);
      if (!poi.done) sparkle(ctx, x, y - 14, time, '#bde8ff');
      break;
    }
    case 'SHRINE': {
      PO.drawIsletShrine(ctx, x, y, night || !poi.done);
      if (!poi.done) sparkle(ctx, x, y - 54, time, '#ffd27a');
      break;
    }
    case 'RUINED_SHRINE': {
      // V2-4: mieu do — chua trung tu thi nen tat, xong thi nen sang
      PO.drawIsletShrine(ctx, x, y, poi.done);
      if (!poi.done) sparkle(ctx, x, y - 54, time, '#ffd27a');
      break;
    }
    case 'GROVE_SHRINE': {
      // V2-4: mieu nho Rung Duoc — luc nao cung co the cung
      PO.drawIsletShrine(ctx, x, y, true);
      sparkle(ctx, x, y - 54, time, '#9fe8a8');
      break;
    }
    case 'SURVIVOR':
      drawVillager(ctx, x, y, poi.role ?? 'FISHER', time, poi.done);
      if (!poi.done) sparkle(ctx, x, y - 70, time, '#9fe8a8');
      break;
    case 'LANTERN': {
      // Sheet prop_lantern 48x96 neo (14,94): hang 0 tat, 1 thap.
      // (den treo dung dua theo gio o ban ve cu — sheet ve lai tinh, anh
      // sang den do pass anh sang lo, khong bake vao vat.)
      const lit = poi.done;
      if (!PO.drawPropSheet(ctx, 'prop_lantern', 48, 96, 14, 94, lit ? 1 : 0, x, y)) {
        // fallback: ve bang rect nhu cu khi anh chua load xong
        const swing = windSwayQ(time, x * 0.01, 1.2, 1.6); // P8: den long treo dung dua theo gio
        const r = (c: string, rx: number, ry: number, rw: number, rh: number) => {
          ctx.fillStyle = c;
          ctx.fillRect(rx, ry, rw, rh);
        };
        // pole with nodes, a little base of packed earth
        r('rgba(20, 14, 8, 0.35)', x - 8, y - 2, 18, 4);
        r('#4a3420', x - 2, y - 88, 6, 88);
        r('#7a5a34', x - 2, y - 88, 2, 88);
        for (let ny = y - 80; ny < y; ny += 18) r('#2e2010', x - 2, ny, 6, 2);
        // the arm and the cord
        r('#4a3420', x, y - 86, 26, 4);
        r('#7a5a34', x, y - 86, 26, 2);
        const lx = x + 22 + swing * 2;
        r('#241a12', lx, y - 82, 2, 6);
        // the lantern body: round rows, gold caps, ribs, a tassel
        const top = y - 76;
        const rows = [10, 14, 16, 18, 18, 18, 18, 16, 14, 10];
        const silk = lit ? '#e8503a' : '#6a2a22';
        const silkDark = lit ? '#b8362a' : '#4a1c18';
        const cap = lit ? '#f2c04a' : '#8a6a3a';
        r(cap, lx - 5, top, 12, 2);
        rows.forEach((w, i) => {
          const yy = top + 2 + i * 2;
          r(silk, lx + 1 - w / 2, yy, w, 2);
          r(silkDark, lx + 1 - w / 2, yy, 2, 2);
          r(silkDark, lx + 1 + w / 2 - 2, yy, 2, 2);
          if (w >= 14) r(silkDark, lx - 3, yy, 2, 2), r(silkDark, lx + 3, yy, 2, 2);
        });
        if (lit) {
          // the candle shows through the silk
          const fl = Math.sin(time * 9 + x) > 0 ? 1 : 0;
          r('#ffd27a', lx - 1, top + 6, 4, 12);
          r('#fff2c0', lx, top + 8 + fl * 2, 2, 6);
          r('#ff9a4a', lx - 5, top + 8, 2, 8);
          r('#ff9a4a', lx + 5, top + 8, 2, 8);
        }
        r(cap, lx - 5, top + 22, 12, 2);
        r(lit ? '#e8b040' : '#7a5a2a', lx, top + 24, 2, 6);
        r(lit ? '#d84030' : '#5a2418', lx - 1, top + 30, 4, 4);
      }
      if (!lit && near) {
        // a hint on the ground: light it here
        ctx.fillStyle = 'rgba(255, 207, 106, 0.55)';
        ctx.fillRect(x - 10, y + 2, 20, 2);
      }
      break;
    }
  }
  if (near && prompt) drawPrompt(ctx, prompt, x, y - 62);
  ctx.restore();
}

/**
 * Water hiding the lower body of someone wading (origin at their feet). depth is in world units.
 * Drawn after the sprite so the body looks submerged; the foam ring wobbles with time.
 */
export function renderWadeOverlay(ctx: CanvasRenderingContext2D, halfW: number, depth: number, time: number, seed: number) {
  const d = snap(depth);
  if (d <= 0) return;
  const hw = snap(halfW);
  // Murky water over the legs: denser at the bottom so the body fades into the river
  ctx.fillStyle = 'rgba(46, 84, 86, 0.72)';
  ctx.fillRect(-hw, -d, hw * 2, d + 4);
  ctx.fillStyle = 'rgba(30, 62, 72, 0.6)';
  ctx.fillRect(-hw, -Math.floor(d / 2), hw * 2, Math.floor(d / 2) + 4);
  // Foam ring at the waterline, broken and wobbling
  const wob = Math.floor(time * 6 + seed) % 3;
  ctx.fillStyle = '#b9d6c4';
  for (let x = -hw - 2; x < hw + 2; x += 6) {
    if ((x + wob * 2) % 12 === 0) continue;
    ctx.fillRect(x, -d - 2, 4, 2);
  }
  // Ripple ring spreading on the surface
  const r = hw + 4 + (Math.floor(time * 8 + seed) % 4) * 2;
  ctx.fillStyle = 'rgba(185, 214, 196, 0.55)';
  ctx.fillRect(-r, -d + 2, 4, 2);
  ctx.fillRect(r - 4, -d + 2, 4, 2);
}

/** Fireflies drifting over the grass at night. Positions are deterministic per 120-unit cell. */
export function renderFireflies(
  ctx: CanvasRenderingContext2D,
  vLeft: number,
  vTop: number,
  vW: number,
  vH: number,
  time: number,
  elevationAt: (x: number, y: number) => number
) {
  const cell = 120;
  const c0 = Math.floor(vLeft / cell);
  const r0 = Math.floor(vTop / cell);
  for (let r = r0; r <= Math.floor((vTop + vH) / cell); r++) {
    for (let c = c0; c <= Math.floor((vLeft + vW) / cell); c++) {
      const h = hash(c * 7919 + r * 104729);
      if (h < 0.35) continue;
      const bx = c * cell + h * cell;
      const by = r * cell + hash(h * 1e6) * cell;
      const e = elevationAt(bx, by);
      if (e < 0.36 || e > 0.78) continue;
      const x = snap(bx + Math.sin(time * 0.7 + h * 20) * 26);
      const y = snap(by + Math.cos(time * 0.5 + h * 31) * 14 - 18);
      const blink = Math.sin(time * 2.4 + h * 50);
      if (blink < -0.2) continue;
      ctx.fillStyle = 'rgba(232, 255, 154, 0.25)';
      ctx.fillRect(x - 2, y - 2, 6, 6);
      ctx.fillStyle = blink > 0.6 ? '#f2ffb0' : '#c8e870';
      ctx.fillRect(x, y, 2, 2);
    }
  }
}

/** Ông Hai's workbench: a plank table with a vise, tools and a lamp. */
export function renderBench(ctx: CanvasRenderingContext2D, x0: number, y0: number, night: boolean) {
  const b = bake(`bench|${night ? 1 : 0}`, 52, 28, 26, 24, (p) => {
    p.zoom(2);
    // legs, plank top with a lit edge, vise, tools and an oil lamp
    p.rect(1, 8, 2, 3, '#34281a');
    p.rect(23, 8, 2, 3, '#34281a');
    p.box(1, 2, 24, 6, '#8a6040');
    p.rect(1, 2, 24, 1, '#a57548');
    p.box(3, 0, 5, 3, '#5a5a5a'); // vise
    p.rect(3, 0, 5, 1, '#8a8a8a');
    p.rect(11, 4, 5, 1, '#c9a24a'); // tools
    p.rect(16, 3, 1, 3, '#4a3220');
    p.rect(19, 0, 2, 3, night ? '#ffcf6a' : '#c9a24a'); // oil lamp
    p.fx(19, 0, 2, 1, night ? '#ffe8a0' : '#c9a24a');
    p.px(5.5, 1, '#7a7a7a'); // oc vit e-to
    p.px(13.5, 4.5, '#e8c050'); // luoi cua
    p.rect(2.5, 3, 21, 0.5, '#b89058'); // van go mat ban
  });
  blit(ctx, b, snap(x0), snap(y0), false, 1);
}

/** Tide gauge post on the pier, marked 0–100 with a red line at 73 (the radio secret). */
export function renderGauge(ctx: CanvasRenderingContext2D, x0: number, y0: number, tide: number, solved: boolean) {
  const x = snap(x0);
  const y = snap(y0);
  const h = 52;
  const b = bake('gauge', 20, 56, 10, 52, (p) => {
    p.zoom(2);
    // a whitewashed post with 0-100 marks and a red line at 73
    p.rect(2, 0, 3, 26, '#ece4d2');
    p.rect(2, 0, 1, 26, '#eef4e0');
    for (let i = 0; i <= 10; i++) p.rect(2, 25 - Math.round((i / 10) * 24), i % 5 === 0 ? 3 : 2, 1, '#241a12');
    p.rect(1, 25 - Math.round(0.73 * 24), 5, 1, '#d9443a');
    p.px(3.5, 12, '#241a12'); // vach phu
    p.px(3.5, 20, '#241a12');
    p.px(2.5, 6, '#7a8a6a'); // reu bam chan cot
  });
  blit(ctx, b, x, y, false, 1);
  // current water mark sliding on the post, and the opened iron box once solved
  ctx.fillStyle = '#7fb8a8';
  ctx.fillRect(x + 3, y - 2 - snap(Math.min(1, tide) * (h - 4)), 4, 2);
  if (solved) {
    ctx.fillStyle = '#4a4a4a';
    ctx.fillRect(x - 8, y - 4, 16, 6);
    ctx.fillStyle = '#262422';
    ctx.fillRect(x - 6, y - 2, 12, 2);
  }
}

/** The xuồng ba lá under the player's feet while paddling (origin at feet). */
/** Bè chuối: four banana trunks lashed with rope, riding low in the water */
export function renderBananaRaft(ctx: CanvasRenderingContext2D, wear: number) {
  const worn = wear > 0.6 ? 1 : 0;
  const Z = 16 / 7;
  // mapscale step 3: be chuoi 56x20 -> ~112x24 (x2 ngang, than chuoi cach nhau hon)
  const b = bake(`raft|banana|${worn}`, 128, 32, 64, 14, (p) => {
    p.zoom(Z);
    // four banana trunks lashed with rope, a trunk splaying apart once worn out
    for (let k = 0; k < 4; k++) {
      const y = 1 + k * 3;
      p.rect(2, y, 52, 2, '#3a4a22');
      p.rect(3, y, 50, 1, k % 2 ? '#a8b870' : '#c8d090');
      p.rect(2, y, 2, 2, '#d8d0b0');
    }
    p.rect(14, 1, 2, 10, '#8a6a34');
    p.rect(40, 1, 2, 10, '#8a6a34');
    if (worn) {
      // G2 A364: be cu them reu + vet nut + day buoc sot — phan biet duoc
      // voi be moi (cu chi khac 1px o goc phai).
      p.px(8, 1, '#5a7a3a'); p.px(18, 4, '#5a7a3a'); p.px(32, 7, '#5a7a3a'); p.px(44, 10, '#5a7a3a'); // reu
      p.px(24, 1, '#1a3016'); p.px(26, 4, '#1a3016'); p.px(24, 7, '#1a3016'); p.px(28, 10, '#1a3016'); // vet nut cheo
      p.rect(14, 1, 2, 10, '#5a4a20'); // day buoc sot chi be cu
    }
    p.px(15, 4, '#5a4a20'); // nut day buoc
    p.px(41, 7, '#5a4a20');
    p.rect(7, 2, 42, 0.5, '#d8e0a0'); // xo chuoi sang
    // Pha 2b: vong than chuoi 1 don vi, day buoc cheo, la non moc o dau
    // than, vet nuoc duoi be.
    p.zoom(1);
    const B = (v: number) => Math.round(v * Z);
    for (let k = 0; k < 4; k++) {
      const y = 1 + k * 3;
      for (const nx of [10, 24, 36, 48]) p.rect(B(nx), B(y), 1, 2, '#3a4a22'); // vong than
      p.rect(B(6), B(y + 1), 1, 1, '#d8d0b0'); // dau than sang
    }
    for (let k = 0; k < 4; k++) p.rect(B(14 + k), B(1 + k * 2), 1, 1, '#5a4a20'); // day buoc cheo
    p.rect(B(52), B(1), 1, 2, '#a8b870'); // la non moc dau than
    p.rect(B(53), B(1), 1, 1, '#c8d090');
    for (let k = 0; k < 10; k++) p.rect(B(6 + k * 5), B(11), 2, 1, '#8a6a34'); // vet nuoc duoi be
  });
  blit(ctx, b, 0, 0, false, 0.875);
}

export function renderSkiffHull(ctx: CanvasRenderingContext2D, facingLeft: boolean) {
  const dir = facingLeft ? -1 : 1;
  // mapscale step 3: xuong nguoi choi 56x14 -> ~112x21 (x2 ngang, x~1.5 doc)
  ctx.fillStyle = '#34281a';
  ctx.fillRect(-48, -9, 96, 15);
  ctx.fillStyle = '#6a4a2a';
  ctx.fillRect(-44, -12, 88, 12);
  ctx.fillStyle = '#8a6040';
  ctx.fillRect(-44, -12, 88, 3);
  ctx.fillStyle = '#4a3424';
  ctx.fillRect(dir * 40 - 3, -15, 6, 5); // raised bow
  ctx.fillStyle = 'rgba(185, 214, 196, 0.6)';
  ctx.fillRect(-56, 3, 8, 3);
  ctx.fillRect(48, 3, 8, 3);
  ctx.fillStyle = '#8a6040';
  ctx.fillRect(-28, -9, 3, 9); // xuong ngang mui
  ctx.fillRect(20, -9, 3, 9);
  ctx.fillStyle = '#c8a060';
  ctx.fillRect(-44, -12, 3, 3); // dinh mui
  ctx.fillRect(41, -12, 3, 3);
  ctx.fillStyle = 'rgba(185, 214, 196, 0.4)';
  ctx.fillRect(-20, 3, 40, 2); // vet nuoc than xuong
}

const BUSH_LEAVES = ['#1a3016', '#284a1e', '#3a6628', '#548a34', '#a8cc5e'];

/** Low leafy bush with a few red flowers (dâm bụt) */
export function renderBush(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number) {
  const bx = snap(x);
  const by = snap(y);
  ctx.fillStyle = 'rgba(10, 16, 8, 0.35)';
  ctx.fillRect(bx - 28, by - 2, 56, 4);
  const sprite = canopySprite((seed % 5) + 10, 30, 18, BUSH_LEAVES, 2);
  ctx.drawImage(sprite, bx - 30, by - 36, 60, 36);
  if (seed % 3 !== 0) {
    ctx.fillStyle = '#d83a3a';
    for (let i = 0; i < 3; i++) ctx.fillRect(bx - 12 + ((seed * 7 + i * 11) % 24), by - 20 + ((seed + i * 5) % 10), 4, 2);
    ctx.fillStyle = '#ffd27a';
    ctx.fillRect(bx - 10 + (seed % 20), by - 18, 2, 2);
    ctx.fillStyle = '#fff2c0';
    ctx.fillRect(bx - 11 + ((seed * 7) % 24), by - 21, 1, 1); // nhuy hoa 1-world
    ctx.fillRect(bx - 9 + ((seed * 11) % 22), by - 16, 1, 1);
  }
}

/** Banana plant: a stout green pseudo-stem, broad paddle leaves with torn edges, a hanging bunch */
export function renderBanana(ctx: CanvasRenderingContext2D, x: number, y: number, seed: number, time: number) {
  const sway = windSwayQ(time, seed, 2, 1.1); // P8: cu sin(time*1.1+seed)*2 — 5 tu the
  blitCached(ctx, `b${seed % 8}|${sway}`, snap(x), snap(y), 120, 192, 240, 208, (g) => { g.scale(2, 2); drawBanana(g, seed, sway); }); // mapscale step 2: chuoi 60 -> ~120 (x2)
}

function drawBanana(ctx: CanvasRenderingContext2D, seed: number, sway: number) {
  const r = (c: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  r('rgba(10, 16, 8, 0.35)', -18, -2, 36, 4);
  // Stem with old brown leaf sheaths
  for (let i = 0; i < 44; i += 2) {
    const w = i < 10 ? 10 : 8;
    r(i % 6 === 4 ? '#6a7a34' : '#7a9a3e', -w / 2, -i - 2, w, 2);
    r('#93b95a', -w / 2, -i - 2, 2, 2);
    r('#4a6024', w / 2 - 2, -i - 2, 2, 2);
  }
  r('#8a6a3a', -6, -16, 2, 10);
  r('#8a6a3a', 4, -24, 2, 12);
  r('#5a4a22', -5, -14, 1, 8); // be than 1-world
  // Paddle leaves: long arcs bending out from the crown, lit on top, torn at the edges
  const leaves = 6;
  for (let l = 0; l < leaves; l++) {
    const dir = l % 2 ? 1 : -1;
    const spread = 0.35 + (l >> 1) * 0.32;
    const len = 24 + ((seed + l * 3) % 3) * 4;
    for (let k = 0; k < len; k += 2) {
      const t = k / len;
      const lx = snap(dir * Math.sin(spread) * k * 1.4 + sway * t);
      const ly = snap(-46 - Math.cos(spread) * k * 0.9 + t * t * 26);
      const wid = Math.max(2, Math.round(Math.sin(t * Math.PI) * 4) * 2);
      const torn = (k + l * 5 + seed) % 7 === 0;
      r('#24400f', lx - wid / 2 - 2, ly - 2, wid + 4, 2);
      r(l < 2 ? '#3a6628' : '#5a9a34', lx - wid / 2, ly, wid, torn ? 2 : 4);
      r('#8ac85a', lx - wid / 2, ly, wid, 2);
      r('#c8d870', lx - 1, ly, 1, 2); // gan giua 1-world
      if (!torn) r('#6aa83e', lx - wid / 2 + 2, ly + 2, 1, 1); // gan phu 1-world
    }
  }
  if (seed % 2 === 0) {
    // Hanging bunch of green bananas and the purple flower
    r('#6a7a24', 6, -40, 2, 6);
    for (let i = 0; i < 3; i++) r(i % 2 ? '#8aa83a' : '#a8c04a', 4, -34 + i * 4, 8, 4);
    r('#c8d870', 5, -33, 1, 10); // song nai chuoi 1-world
    r('#6a2a4a', 6, -22, 4, 6);
    r('#8a3a5a', 6, -22, 2, 4);
  }
}

// ---- P2 (SpriteCook, bai ao): phan chieu cay tren nuoc ----
// Bong soi = sprite dung da ve, lat doc + nen 0.38 + luong tu 3 tone theo do
// sang. Bake 1 lan theo (kind, seed, swayQ) — cay sway thi bong sway theo vi
// lay dung khung sway dang ve; moi khung chi 1 drawImage/cay. Bake o nua do
// phan giai (1 px = 2 world = 1 px buffer phan chieu o zoom 270) de
// getImageData re; cache gioi han 96 muc (8 cay x 7 tu the sway + duoc/bui).
const TREE_REFL_SQUASH = 0.38; // top-down: nen manh hon 55% cua bai ao 3/4, chot bang mat
// G2 A208: 3 tone phan chieu lay thang tu WATER_RAMP_BLACK (khong nhan do
// sang tu do — cu nhan 0.45/0.65/0.9 sinh mau ngoai bang theo cau truc).
const hexRgb = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];
const TREE_REFL_TONES: [number, number, number][] = [
  hexRgb(WATER_RAMP_BLACK[5]), // 15% pixel toi nhat — den nhat
  hexRgb(WATER_RAMP_BLACK[4]), // do sang < 110
  hexRgb(WATER_RAMP_BLACK[3]), // con lai — toi nhat 3 tone de bong doc la bong, khong thanh khoi tim
];
const treeReflCache = new Map<string, { c: HTMLCanvasElement; dx: number; w: number; h: number }>();
const TREE_REFL_CACHE_MAX = 96;

type TreeReflKind = 'PALM' | 'MANGROVE' | 'BANANA' | 'BUSH' | 'BAN';

/** Sprite dung cua cay + neo (left = px trai goc cay, up = px tren chan cay). */
function treeUprightCanvas(
  kind: TreeReflKind,
  seed: number,
  time: number
): { c: HTMLCanvasElement; left: number; up: number } | null {
  if (kind === 'PALM') {
    const sway = windSwayQ(time, seed, 3); // P8: cung khung sway voi renderPalm
    return { c: getCachedSprite(`p${seed}|${sway}`, 220, 360, 440, 390, (g) => drawPalm(g, 0, 0, seed, sway)), left: 220, up: 360 };
  }
  if (kind === 'BANANA') {
    const sway = windSwayQ(time, seed, 2, 1.1); // P8: cung khung sway voi renderBanana
    return { c: getCachedSprite(`b${seed % 8}|${sway}`, 120, 192, 240, 208, (g) => { g.scale(2, 2); drawBanana(g, seed, sway); }), left: 120, up: 192 };
  }
  if (kind === 'MANGROVE') {
    const swayQ = windSwayQ(time, seed, 2); // P8: cung khung sway voi renderMangrove
    return { c: getCachedSprite(`m${seed}|${swayQ}`, 0, 0, 280, 240, (g) => renderMangrove(g, 140, 234, seed, time)), left: 140, up: 234 };
  }
  if (kind === 'BUSH') {
    return { c: getCachedSprite(`bush${seed}`, 0, 0, 64, 40, (g) => renderBush(g, 32, 38, seed)), left: 32, up: 38 };
  }
  return null;
}

/**
 * Luong tu 3 tone theo do sang (bai ao): 15% pixel toi nhat -> tone 0,
 * do sang < 110 -> tone 1, con lai tone 2. G2 A208: snap thang ve 3 mau
 * WATER_RAMP_BLACK thay vi nhan do sang (cu sinh mau ngoai bang).
 */
function quantize3Tone(c: HTMLCanvasElement): void {
  const g = c.getContext('2d');
  if (!g || !c.width || !c.height) return;
  const img = g.getImageData(0, 0, c.width, c.height);
  const a = img.data;
  const lumAt = (i: number) => (a[i] * 3 + a[i + 1] * 6 + a[i + 2]) >> 3;
  const hist = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] <= 40) continue;
    hist[lumAt(i)]++;
    total++;
  }
  if (!total) return;
  let acc = 0;
  let l15 = 0;
  const cut = total * 0.15;
  for (let l = 0; l < 256; l++) {
    acc += hist[l];
    if (acc >= cut) { l15 = l; break; }
  }
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] <= 40) continue;
    const lum = lumAt(i);
    const t = lum <= l15 ? TREE_REFL_TONES[0] : lum < 110 ? TREE_REFL_TONES[1] : TREE_REFL_TONES[2];
    a[i] = t[0];
    a[i + 1] = t[1];
    a[i + 2] = t[2];
  }
  g.putImageData(img, 0, 0);
}

/**
 * Sprite phan chieu cua 1 cay, da lat doc + nen TREE_REFL_SQUASH + 3 tone.
 * Tra ve theo don vi world (1 px canvas = 2 world): dx = world tu mep trai
 * canvas toi goc cay, w/h = kich thuoc world khi ve. Cache theo swayQ nen
 * cay doi tu the sway thi bake lai 1 lan, cac khung sau chi blit.
 */
export function treeReflectionSprite(
  kind: TreeReflKind,
  seed: number,
  time: number
): { c: HTMLCanvasElement; dx: number; w: number; h: number } | null {
  const swayQ = kind === 'PALM' ? windSwayQ(time, seed, 3) // P8: bong lay dung khung sway dang ve
    : kind === 'BANANA' ? windSwayQ(time, seed, 2, 1.1) // P8: bong lay dung khung sway dang ve
    : kind === 'MANGROVE' ? windSwayQ(time, seed, 2) : 0; // P8: bong duoc lay dung khung sway dang ve
  const key = `${kind}|${seed}|${swayQ}`;
  const hit = treeReflCache.get(key);
  if (hit) return hit;
  const up = treeUprightCanvas(kind, seed, time);
  if (!up) return null;
  // Thu nho 1/2 (1 px = 2 world) roi luong tu 3 tone, sau do lat doc + nen.
  const w2 = Math.max(1, Math.ceil(up.c.width / 2));
  const h2 = Math.max(1, Math.ceil(up.up / 2));
  const work = document.createElement('canvas');
  work.width = w2;
  work.height = h2;
  const wg = work.getContext('2d');
  if (!wg) return null;
  // G2 A208: downscale lay trung binh (smoothing ON) thay vi nearest —
  // nua do phan giai nearest sinh orphan/jaggy o mep phan chieu.
  wg.imageSmoothingEnabled = true;
  wg.drawImage(up.c, 0, 0, up.c.width, up.up, 0, 0, w2, h2);
  quantize3Tone(work);
  const fh = Math.max(1, Math.round(h2 * TREE_REFL_SQUASH));
  const out = document.createElement('canvas');
  out.width = w2;
  out.height = fh;
  const og = out.getContext('2d');
  if (!og) return null;
  og.imageSmoothingEnabled = false;
  og.drawImage(work, 0, 0, w2, h2, 0, fh, w2, -fh);
  const res = { c: out, dx: up.left, w: w2 * 2, h: fh * 2 };
  if (treeReflCache.size >= TREE_REFL_CACHE_MAX) {
    const oldest = treeReflCache.keys().next();
    if (!oldest.done) treeReflCache.delete(oldest.value);
  }
  treeReflCache.set(key, res);
  return res;
}

/**
 * A rescued villager at villager scale (2 world units per pixel). Stranded, they stand and wave;
 * back home, each keeps busy at their own trade: the healer pounds herbs in a stone mortar,
 * the fisher mends a net on its frame, the lampwright pastes paper onto lanterns on a pole.
 * NPC v10: sheet PNG 64x64 ve tay (ngu dan + 6 NPC diem) thay ve code khi anh load xong.
 */
let fishermanSheetImg: HTMLImageElement | undefined;
let poiSheetImg: HTMLImageElement | undefined;
function fishermanSheetFrame(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!fishermanSheetImg) {
    fishermanSheetImg = new Image();
    fishermanSheetImg.src = '/assets/pixel/npc_fisherman.png';
  }
  return fishermanSheetImg.complete && fishermanSheetImg.naturalWidth > 0 ? fishermanSheetImg : undefined;
}
function poiSheetFrame(): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  if (!poiSheetImg) {
    poiSheetImg = new Image();
    poiSheetImg.src = '/assets/pixel/npc_poi.png';
  }
  return poiSheetImg.complete && poiSheetImg.naturalWidth > 0 ? poiSheetImg : undefined;
}
/** Hang cua moi vai trong npc_poi.png (4 cot: sit/idle, work0, work1, wave) */
const POI_SHEET_ROW: Record<string, number> = { HEALER: 0, FISHER: 1, COOK: 2, WASH: 3, LAMPWRIGHT: 4, VENDOR: 5 };
export function drawVillager(ctx: CanvasRenderingContext2D, x: number, y: number, role: string, time: number, home: boolean, png = true, moving = false) {
  // Bake theo (role, home, frame) nhu dan lang ngoai dong: 1 blit thay ~40 fillRect live.
  // Cao 52 world o mat do x2: toa do ve goc 40 nhan 1.3 (1 px = 1 world).
  const shirt = role === 'HEALER' ? '#7a4a8a' : role === 'LAMPWRIGHT' ? '#8a5a2a' : role === 'COOK' ? '#a84a3a' : role === 'WASH' ? '#3a7a6a' : role === 'VENDOR' ? '#c86a1a' : '#3a5a8a';
  const shirtLit = role === 'HEALER' ? '#9a6aaa' : role === 'LAMPWRIGHT' ? '#aa7a3a' : role === 'COOK' ? '#c86a52' : role === 'WASH' ? '#5a9a86' : role === 'VENDOR' ? '#e08a2a' : '#5a7aaa';
  const skin = '#d8a878';
  const pants = '#262422';
  const out = '#1a1008';
  const beat = Math.floor(time * 3) % 2;
  const waveQ = Math.floor(time * 4) % 2;
  const reachQ = Math.round(Math.sin(time * 3) * 2);
  const swayQ = Math.round(Math.sin(time * 2));
  const phase = !home ? 'wave|' + waveQ + '|sway|' + swayQ : role === 'HEALER' ? 'beat|' + beat + '|sway|' + swayQ : role === 'FISHER' ? 'reach|' + reachQ + '|sway|' + swayQ : role === 'COOK' ? 'stir|' + beat + '|sway|' + swayQ : role === 'WASH' ? 'scrub|' + beat + '|sway|' + swayQ : 'beat|' + beat + '|sway|' + swayQ;
  // NPC v10: blit sheet 64x64 (1:1, chan dat o y); anh chua load xong thi roi xuong ve code cu ben duoi.
  if (png && POI_SHEET_ROW[role] !== undefined) {
    if (role === 'FISHER' && !home) {
      // Ngu dan lang thang: sheet rieng — dung yen chop mat/tho (idle), theo ve lang thi di 4 khung.
      const f = fishermanSheetFrame();
      if (f) {
        const col = moving ? 2 + (Math.floor(time * 6) % 4) : Math.floor(time * 1.5) % 2;
        footShadow(ctx, x, y, 24);
        ctx.drawImage(f, col * 64, 0, 64, 64, x - 32, y - 64, 64, 64);
        return;
      }
    } else {
      const p = poiSheetFrame();
      if (p) {
        // Ve lam: sit/idle, work0, work1 xoay theo nhip; chua ve thi wave.
        const col = !home ? 3 : Math.floor(time * 3) % 3;
        footShadow(ctx, x, y, 24);
        ctx.drawImage(p, col * 64, POI_SHEET_ROW[role] * 64, 64, 64, x - 32, y - 64, 64, 64);
        return;
      }
    }
  }
  footShadow(ctx, x, y, 20);
  const b = bake('villager|' + role + '|' + (home ? 1 : 0) + '|' + phase, 76, 72, 18, 68, (p) => {
    const OX = 18;
    const OY = 68;
    const r = (c: string | number, rx: number, ry: number, w: number, h: number) => {
      p.rect(OX + Math.round(rx * 1.3), OY + Math.round(ry * 1.3), Math.max(1, Math.round(w * 1.3)), Math.max(1, Math.round(h * 1.3)), c);
    };
    // Props first, behind or beside the body
    if (home && role === 'FISHER') {
      // Net stretched on a bamboo frame to the right
      r('#6a4a2a', 14, -34, 2, 34);
      r('#6a4a2a', 36, -34, 2, 34);
      r('#6a4a2a', 14, -34, 24, 2);
      for (let yy = -30; yy < -4; yy += 4) for (let xx = 16; xx < 36; xx += 4) r('#d8d0b0', xx + ((yy / 4) % 2 ? 2 : 0), yy, 2, 2);
      r('#8a7a5a', 16, -30, 2, 2); // nut luoi
      r('#8a7a5a', 28, -18, 2, 2);
      r('#8a6a34', -8, -10, 16, 4); // low stool
      r('#5a3a1e', -6, -6, 2, 6);
      r('#5a3a1e', 4, -6, 2, 6);
    }
    if (home && role === 'COOK') {
      // Noi gang tren bep cui truoc mat, hoi boc len theo nhip khuay
      r('#e88a2a', -4, -2, 8, 2); // lua duoi noi
      r('#c83a1a', -2, -4, 4, 2);
      r('#1c1612', -8, -12, 16, 8); // noi gang
      r('#3a3a3a', -8, -12, 16, 2);
      r('#6a4a2a', -4, -12, 8, 2); // mon an trong noi
      r('#e8dcc0', -2, -12, 1, 1); // hat muoi trong noi
      r('#4a7a2a', 2, -12, 1, 1); // la thom
      if (beat) {
        r('#e8e8e0', -2, -22, 4, 4);
        r('#d8d8d0', 2, -26, 2, 2);
      } else {
        r('#e8e8e0', 0, -20, 4, 4);
        r('#d8d8d0', -4, -26, 2, 2);
      }
    }
    if (home && role === 'WASH') {
      // Chau go + ban giat truoc mat, dong do giat ben canh, bot xa phong
      r('#6a4a2a', -12, -8, 20, 8); // chau go
      r('#8a6a34', -12, -8, 20, 2);
      r('#7a9ab0', -10, -8, 16, 4); // nuoc trong chau
      r('#c8a878', -2, -20, 10, 12); // ban giat nghieng
      r('#a8885a', -2, -20, 10, 2);
      r('#a8885a', -2, -18, 10, 1); // ganh ban giat
      r('#a8885a', -2, -14, 10, 1);
      r('#a8885a', -2, -10, 10, 1);
      r('#3d5488', 12, -6, 8, 6); // dong do giat
      r('#c84a3a', 14, -8, 6, 4);
      r('#e8dcc0', 13, -6, 2, 2); // cuc xa phong
      r('#7a4a8a', 12, -12, 6, 2); // ao phoi tren day
      if (beat) {
        r('#eef4e0', -6, -12, 2, 2);
        r('#eef4e0', 2, -14, 2, 2);
      } else {
        r('#eef4e0', -4, -14, 2, 2);
        r('#eef4e0', 4, -10, 2, 2);
      }
    }
    if (home && role === 'LAMPWRIGHT') {
      r('#6a4a2a', 18, -50, 2, 50);
      r('#6a4a2a', 6, -50, 30, 2);
      ['#d9443a', '#e8b040', '#d9443a'].forEach((c, i) => {
        const sw = swayQ * 2;
        r(out, 6 + i * 10 + sw, -46, 8, 12);
        r(c, 8 + i * 10 + sw, -46, 4, 10);
        r('#7a2a20', 6 + i * 10 + sw, -48, 8, 2);
        r('#e8c850', 9 + i * 10 + sw, -34, 2, 2); // tua den long
        r('#8a6a34', 10 + i * 10 + sw, -48, 1, 2); // day treo den
        r('#34281a', 6, -50, 2, 2); // dinh dong khung den
      });
    }
    const sitting = home && (role === 'FISHER' || role === 'HEALER' || role === 'COOK' || role === 'WASH');
    const lift = sitting ? 8 : 0;
    // Legs
    if (sitting) {
      r(out, -8, -10, 16, 6);
      r(pants, -6, -10, 12, 4);
      r(pants, 4, -6, 4, 4);
    } else {
      r(out, -6, -12, 12, 12);
      r(pants, -4, -12, 4, 10);
      r(pants, 2, -12, 4, 10);
      r('#34281a', -4, -2, 4, 2);
      r('#34281a', 2, -2, 4, 2);
      r(shade(pants, 1.4), -3, -11, 1, 8); // nep gap ong quan
      r(shade(pants, 1.4), 3, -11, 1, 8);
      r('#08040c', -4, -1, 4, 1); // de dep
      r('#08040c', 2, -1, 4, 1);
      r('#6a4a2a', -3, -3, 2, 1); // quai dep
      r('#6a4a2a', 3, -3, 2, 1);
    }
    // Ao ba ba with its side-placket line
    r(out, -8, -26 + lift, 16, 16);
    r(shirt, -6, -24 + lift, 12, 14);
    r(shirtLit, -6, -24 + lift, 4, 14);
    r(shirtLit, -6 + swayQ * 2, -12 + lift, 12, 2); // gau ao bay theo gio
    r('#1c1612', 2, -22 + lift, 2, 10);
    const shirtD = shade(shirt, 0.7);
    // Co ao tim, cuc tren nep, tui ao co nap nhu ao nguoi choi
    r(shirtD, -2, -24 + lift, 2, 2);
    r(shirtD, 4, -24 + lift, 2, 2);
    r('#e8dcc0', 2, -20 + lift, 2, 1); // cuc
    r('#e8dcc0', 2, -16 + lift, 2, 1);
    r(shirtD, -4, -16 + lift, 4, 3); // tui ao
    r(shirtLit, -4, -16 + lift, 4, 1);
    r(shirtLit, -6, -24 + lift, 12, 1); // chi co ao
    r(shirtD, -5, -20 + lift, 1, 1); // tho vai ao ba ba
    r(shirtD, 5, -17 + lift, 1, 1);
    r(shirtD, -3, -22 + lift, 1, 10); // nep gap ao
    r(shirtD, 3, -22 + lift, 1, 10);
    if (role === 'COOK') {
      r('#d8d0b0', -5, -24 + lift, 2, 8); // day deo tap de
      r('#d8d0b0', 3, -24 + lift, 2, 8);
      r('#d8d0b0', -6, -10 + lift, 12, 1); // cap tap de
    }
    // Head
    r(out, -6, -34 + lift, 12, 10);
    r(skin, -4, -32 + lift, 8, 8);
    r('#1a1008', 0, -30 + lift, 2, 2);
    r('#1a1008', -3, -30 + lift, 2, 2); // mat thu hai
    r('#ece4d2', 0, -30 + lift, 1, 1); // anh sang trong mat
    r('#1a1008', -3, -31 + lift, 2, 1); // long may
    r('#1a1008', 0, -31 + lift, 2, 1);
    r('#ece4d2', -3, -30 + lift, 1, 1);
    r(skin, -6, -32 + lift, 2, 3); // tai
    r(skin, 4, -32 + lift, 2, 3);
    r(shade(skin, 0.72), 3, -28 + lift, 2, 2); // mui
    r('#7a2a20', 0, -26 + lift, 3, 1); // mieng
    r('#7a2a20', -1, -27 + lift, 1, 1); // khoe mieng
    r('#7a2a20', 3, -27 + lift, 1, 1);
    // Headwear: khan van for the healer, khan ran for the lampwright, a non la for the fisher
    if (role === 'HEALER' || role === 'COOK') {
      r('#3a2a3a', -6, -36 + lift, 12, 4);
      r('#5a4a5a', -6, -36 + lift, 12, 2);
      r('#6a5a6a', -6, -34 + lift, 12, 1); // nep khan van
    } else if (role === 'LAMPWRIGHT') {
      r('#262422', -6, -36 + lift, 12, 4);
      r('#ece4d2', -4, -36 + lift, 2, 2);
      r('#ece4d2', 2, -34 + lift, 2, 2);
    } else {
      r('#a8884a', -12, -34 + lift, 24, 2);
      r('#c9b27a', -10, -36 + lift, 20, 2);
      r('#e8d6a0', -6, -38 + lift, 12, 2);
      r('#e8d6a0', -2, -40 + lift, 4, 2);
      r('#8a6a34', -10, -35 + lift, 20, 1); // vong dan non la
      r('#a8884a', -7, -37 + lift, 1, 2); // van la non toa ra
      r('#a8884a', 5, -37 + lift, 1, 2);
      r('#5a4a2a', 5, -33 + lift, 1, 3); // day deo non
      r('#5a4a2a', 5, -30 + lift, 2, 1); // nut that day deo
    }
    // Arms and the trade
    if (!home) {
      r(shirt, 6, -38 + waveQ * 2, 4, 14);
      r(skin, 6, -40 + waveQ * 2, 4, 2);
      return;
    }
    if (role === 'HEALER') {
      // Stone mortar in front, pestle rising and falling, a puff of green when it lands
      r('#4a4a48', -6, -6, 14, 6);
      r('#7a7a72', -4, -8, 10, 2);
      r('#3a6628', -2, -8, 6, 2);
      const up = beat ? 12 : 0;
      r(skin, 4, -20 + lift - up / 2, 4, 4);
      r('#8a6a3a', 4, -18 - up, 2, 12);
      r('#8a8a7a', -4, -6, 2, 1); // vien coi
      r('#8a8a7a', 4, -6, 2, 1);
      r('#6a4a2a', 4, -14 - up, 2, 2); // tay cam chay
      if (!beat) r('#8cc878', -6, -12, 4, 2);
    } else if (role === 'FISHER') {
      // Hands working the netting needle across the frame
      const reach = reachQ * 3;
      r(shirt, 6, -16 + lift, 6, 4);
      r(skin, 12 + reach, -16 + lift, 4, 4);
      r('#c8b07a', 14 + reach, -18 + lift, 2, 2);
      r('#e8dcc0', 16 + reach, -16 + lift, 4, 1); // soi chi
      r('#c8b07a', 12 + reach, -20 + lift, 2, 2); // kim dan luoi
      r('#8a7a5a', 22, -24, 2, 2); // nut luoi thu ba
    } else if (role === 'COOK') {
      // Tay khuay noi theo nhip, thia go cham vao noi
      const stir = beat ? 4 : 0;
      r(shirt, 6, -16 + lift, 6, 4);
      r(skin, 10 + stir, -14 + lift, 4, 4);
      r('#8a6a34', 12 + stir, -20 + lift, 2, 8); // thia go
    } else if (role === 'WASH') {
      // Hai tay cha qua cha lai tren ban giat
      const scrub = beat ? 5 : 0;
      r(shirt, 6, -16 + lift, 6, 4);
      r(skin, 10 + scrub, -18 + lift, 4, 4);
      r(skin, 12 - scrub, -14 + lift, 4, 4);
    } else {
      // Reaching up with a brush to the nearest lantern
      const dab = beat ? 3 : 0;
      r(shirt, 6, -30, 4, 8);
      r(skin, 8, -34 - dab, 4, 4);
      r('#c8b07a', 10, -40 - dab, 2, 6);
    }
  });
  blit(ctx, b, x, y, false, 1);
}

/**
 * A stranger at the edge of the village at night, lantern held out, calling for help. A drowned one
 * wearing a person's shape gives itself away to a careful eye: its lantern burns a sickly green and
 * river water keeps dripping off it.
 */
/** Nguoi la GIA v10: khung 64 chan o y63 (da tai, mat trung, den long cam tay).
 *  Dung yen nhung doi chan tai cho cham (idle, walk0, walk1 xen ke) nhu dang bon chon. */
function drawCrowdStranger(ctx: CanvasRenderingContext2D, x: number, y: number, time: number) {
  const img = crowdSheetImg();
  if (!img) return;
  const cyc = Math.floor(time * 1.2) % 4;
  const f = cyc === 0 ? CROWD_STRANGER.idle : cyc === 1 ? CROWD_STRANGER.walk0 : cyc === 2 ? CROWD_STRANGER.idle : CROWD_STRANGER.walk1;
  footShadow(ctx, x, y, 20, 0.4);
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, f.sx, f.sy, 64, 64, x - 32, y - CROWD_STRANGER.feetY, 64, 64);
  ctx.imageSmoothingEnabled = prevSmooth;
}

export function drawStranger(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, fake: boolean) {
  // Nguoi la GIA (fake): than v10 (da tai, mat trung) thay cho dan lang FISHER cu;
  // nguoi la THAT (fake=false) giu nguyen dan lang cu de khong lo tell:
  // png=false de ve code cu, khong dung sheet PNG ngư dân (luat tu branch poi).
  const v10fake = fake && crowdSheetReady();
  if (v10fake) drawCrowdStranger(ctx, x, y, time);
  else drawVillager(ctx, x, y, 'FISHER', time, false, false);
  const sw = windSwayQ(time, 0, 1, 2.2) * 2; // P8: den long nguoi la dung dua theo gio
  // the stranger's lantern: a dark frame with a green (fake) or amber (real) flame, baked
  // (v10fake: khung da co den long ve san nen khong ve them; chi doi halo ve tam den khung)
  const lc = fake ? '120, 230, 170' : '255, 200, 110';
  const cx = (v10fake ? x - 18 : x - 11) + sw;
  const cy = v10fake ? y - 14 : y - 11;
  ctx.save();
  ctx.globalAlpha = 1;
  // Audit 6.3: 2 gradient chong nhau -> 1 sprite bake san (tam giua ~0.32 = 2 lop 0.18 chong)
  ctx.drawImage(haloSprite('stranger|' + (fake ? 1 : 0), 30, [[0, 'rgba(' + lc + ', 0.32)'], [1, 'rgba(' + lc + ', 0)']]), cx - 15, cy - 15, 30, 30);
  ctx.restore();
  if (!v10fake) {
    const b = bake(`stranger|lantern|${fake ? 1 : 0}`, 24, 32, 12, 28, (p) => {
      p.zoom(2);
      p.rect(1, 1, 2, 8, '#5a3f28'); // handle post
      p.rect(0, 3, 6, 7, '#1a1008'); // frame
      p.fx(1, 4, 4, 5, fake ? '#7ae0a0' : '#ffcf6a');
      p.rect(0, 10, 6, 1, '#1a1008');
      p.rect(0, 3, 6, 1, '#34281a'); // vien khung den
      p.px(3, 6, '#fff6c0'); // anh lua
    });
    blit(ctx, b, x - 11 + sw, y - 2, false, 1);
  }
  if (fake) {
    const k = (time * 1.4) % 1;
    ctx.fillStyle = 'rgba(190, 225, 235, 0.8)';
    ctx.fillRect(x + 4, y - 12 + Math.round(k * 10) * 2, 2, 2);
    ctx.fillRect(x - 6, y - 8 + Math.round(((k + 0.5) % 1) * 6) * 2, 2, 2);
    ctx.fillStyle = 'rgba(40, 60, 60, 0.5)';
    ctx.fillRect(x - 6, y, 14, 2);
  }
}

/** After the night lighting: the stranger's lantern flame, so its colour still reads in the dark */
export function drawStrangerGlow(ctx: CanvasRenderingContext2D, x: number, y: number, time: number, fake: boolean) {
  // v10fake: ngon lua + halo doi ve den long trong khung v10 (tam x-18, y-14) de lua xanh
  // van doc duoc ban dem; nguoi la that giu nguyen vi tri cu.
  const v10fake = fake && crowdSheetReady();
  const sw = windSwayQ(time, 0, 1, 2.2) * 2; // P8: cung nhip voi den long nguoi la
  const b = bake(`stranger|glow|${fake ? 1 : 0}`, 20, 16, 10, 14, (p) => {
    p.zoom(2);
    p.fx(2, 2, 6, 5, fake ? '#7ae0a0' : '#ffcf6a');
    p.rect(1, 1, 8, 1, fake ? '#3a8a5a' : '#c89a3a');
  });
  // quang den tron mem (radial gradient) thay cho rect vuong, giu mau va alpha 0,3
  const lc = fake ? '122, 224, 160' : '255, 207, 106';
  const cx = (v10fake ? x - 18 : x - 11) + sw;
  const cy = v10fake ? y - 14 : y - 11;
  ctx.save();
  ctx.globalAlpha = 1;
  // Audit 6.3: gradient moi khung -> sprite bake san
  ctx.drawImage(haloSprite('stranger-glow|' + (fake ? 1 : 0), 18, [[0, 'rgba(' + lc + ', 0.3)'], [1, 'rgba(' + lc + ', 0)']]), cx - 9, cy - 9, 18, 18);
  ctx.restore();
  if (v10fake) blit(ctx, b, x - 13 + sw, y - 4, false, 1);
  else blit(ctx, b, x - 9 + sw, y - 2, false, 1);
}
