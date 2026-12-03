// Village landmarks as baked pixel sprites (sprite_kit): the festival stage
// with its two sparring players. (The communal hall was removed in fixleft
// step 6; its boons live on at the invisible yard anchor.)

import { bake, blit } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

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
