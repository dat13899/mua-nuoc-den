/**
 * Crisp 5x7 Bitmap Pixel Font Renderer (zero blurry anti-aliased text on the pixel buffer).
 */

/**
 * Bang mau chuan cua Mua Nuoc Den (tong lang que song nuoc): moi mau dung
 * chung cho nhan vat chinh - da thit Nguoi Chim, toc uot, mat phat sang,
 * dat, song, den long, gach - deu lay tu day thay vi literal rai rac.
 * Khong dung lai bang KINGDOM_PALETTE_HEX cu (da xoa o buoc 10 phan 1):
 * tong plasma/neon cua no khong hop lang que.
 * Cac mau vien/rim-light/shade dung chung song o DELTA_FINISH va duoc
 * Pix.finish() (sprite_kit.ts) ap cho ca sprite bake lan sheet nhan vat.
 */
export const DELTA_PALETTE = {
  mud: '#9a7550', // dat bun bai boi (delta_world)
  riverDeep: '#3a6a78', // song sau (river_backdrop)
  riverShallow: '#8fbcae', // nuoc nong luc rong (delta_world)
  lantern: '#ffb84d', // vang den long / lua dau
  lanternSoft: '#ffd27a', // vang den long nhat
  brick: '#8a3a26', // do gach / that lung ao ba ba
  leaf: '#5f8e40', // xanh la rong reu
  weed: '#3f6a34', // rong reu sam
  skin: '#c98e5c', // da nguoi (dan lang)
  hair: '#1c1612', // toc den
  khanLight: '#ece4d2', // khan ran sang
  khanDark: '#262422', // khan ran toi
  drownedFlesh: '#8ea592', // da Nguoi Chim
  drownedFleshLight: '#a9bea8', // da Nguoi Chim cho sang
  drownedFleshDark: '#64796a', // da Nguoi Chim cho toi
  drownedFleshDeep: '#4a5c50', // da Nguoi Chim cho khuat
  drownedHair: '#1a2220', // toc uot den
  drownedHairLight: '#2c3a34', // toc uot cho bong nuoc
  drownedEye: '#f2ffb0', // mat phat sang (p.fx, khong vien)
  drownedDrip: '#a8d4dc', // nuoc ro
  drownedMaw: '#2a1418', // mieng / hoc toi
  tooth: '#d8d0b0', // rang / vo oc
} as const;

/**
 * He so finish() dung chung cho moi sprite: rim-light goc tren-trai
 * (vien tren sang nhat, vien trai sang vua), shade duoi, outline lanh toi.
 * Giu dung so cu - chi dat ten de bake va sheet nhan vat cung mot chuan.
 */
export const DELTA_FINISH = { rimTop: 1.2, rimLeft: 1.08, shade: 0.84, outline: 0.28, outlineBlue: 12 } as const;

const FONT_5X7: Record<string, readonly number[]> = {
  '0': [0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110],
  '1': [0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  '2': [0b01110, 0b10001, 0b00001, 0b00110, 0b01000, 0b10000, 0b11111],
  '3': [0b11110, 0b00001, 0b00001, 0b01110, 0b00001, 0b00001, 0b11110],
  '4': [0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010],
  '5': [0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110],
  '6': [0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110],
  '7': [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000],
  '8': [0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110],
  '9': [0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100],
  A: [0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  B: [0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110],
  C: [0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110],
  D: [0b11100, 0b10010, 0b10001, 0b10001, 0b10001, 0b10010, 0b11100],
  E: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111],
  F: [0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000],
  G: [0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01110],
  H: [0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001],
  I: [0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110],
  J: [0b00111, 0b00010, 0b00010, 0b00010, 0b10010, 0b10010, 0b01100],
  K: [0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001],
  L: [0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111],
  M: [0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001],
  N: [0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001],
  O: [0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  P: [0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000],
  Q: [0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101],
  R: [0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001],
  S: [0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110],
  T: [0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100],
  U: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110],
  V: [0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100],
  W: [0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b11011, 0b10001],
  X: [0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001],
  Y: [0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100],
  Z: [0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111],
  '+': [0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000],
  '-': [0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000],
  '!': [0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100],
  '.': [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00100],
  ':': [0b00000, 0b00100, 0b00000, 0b00000, 0b00000, 0b00100, 0b00000],
  '/': [0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000],
  '%': [0b11001, 0b11010, 0b00010, 0b00100, 0b01000, 0b01011, 0b10011],
  '$': [0b00100, 0b01111, 0b10100, 0b01110, 0b00101, 0b11110, 0b00100],
  '[': [0b01110, 0b01000, 0b01000, 0b01000, 0b01000, 0b01000, 0b01110],
  ']': [0b01110, 0b00010, 0b00010, 0b00010, 0b00010, 0b00010, 0b01110],
  '(': [0b00100, 0b01000, 0b10000, 0b10000, 0b10000, 0b01000, 0b00100],
  ')': [0b00100, 0b00010, 0b00001, 0b00001, 0b00001, 0b00010, 0b00100],
  '*': [0b00000, 0b10101, 0b01110, 0b11111, 0b01110, 0b10101, 0b00000],
  ' ': [0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00000],
};

function stripDiacriticsUpper(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/Đ/g, 'D')
    .replace(/đ/g, 'D')
    .toUpperCase();
}

/**
 * Draws a razor-sharp 5x7 pixel bitmap string on exact integer pixel coordinates.
 * Eliminates anti-aliased system font mixels over pixel art.
 */
export function drawPixelText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  scale: number = 1,
  align: 'center' | 'left' = 'center',
  shadow: boolean = true
) {
  const clean = stripDiacriticsUpper(text);
  const step = 6 * scale;
  const totalW = clean.length * step - scale;
  const startX = align === 'center' ? Math.round(x - totalW * 0.5) : Math.round(x);
  const startY = Math.round(y);

  const renderPass = (ox: number, oy: number, fill: string) => {
    ctx.fillStyle = fill;
    for (let i = 0; i < clean.length; i++) {
      const ch = clean[i];
      const glyph = FONT_5X7[ch];
      if (!glyph) continue;
      const gx = startX + i * step + ox;
      for (let r = 0; r < 7; r++) {
        const bits = glyph[r];
        if (bits === 0) continue;
        for (let c = 0; c < 5; c++) {
          if ((bits & (1 << (4 - c))) !== 0) {
            ctx.fillRect(gx + c * scale, startY + r * scale + oy, scale, scale);
          }
        }
      }
    }
  };

  if (shadow) {
    renderPass(scale, scale, '#060812');
  }
  renderPass(0, 0, color);
}

/**
 * Bresenham crisp 1px/k-px pixel line drawer for lasers, tracers, lightning.
 */
export function drawPixelLine(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  pxSize: number = 1
) {
  let ix0 = Math.round(x0 / pxSize);
  let iy0 = Math.round(y0 / pxSize);
  const ix1 = Math.round(x1 / pxSize);
  const iy1 = Math.round(y1 / pxSize);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;

  ctx.fillStyle = color;
  let steps = 0;
  while (steps++ < 900) {
    ctx.fillRect(ix0 * pxSize, iy0 * pxSize, pxSize, pxSize);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
  }
}

/** Quantizes world coordinate to exact 2-unit pixel grid (for 1:1 480x270 buffer at scale 0.5) */
export function snapWorldPx(val: number): number {
  return Math.round(val * 0.5) * 2;
}

/** Soft oval contact shadow under a character's feet, in stacked pixel rows (ctx already at the feet) */
export function drawContactShadow(ctx: CanvasRenderingContext2D, halfW: number, alpha = 0.42): void {
  const hw = Math.max(6, Math.round(halfW / 2) * 2);
  ctx.fillStyle = `rgba(26, 18, 10, ${alpha})`;
  ctx.fillRect(-hw + 4, -4, hw * 2 - 8, 2);
  ctx.fillRect(-hw, -2, hw * 2, 4);
  ctx.fillRect(-hw + 4, 2, hw * 2 - 8, 2);
}
