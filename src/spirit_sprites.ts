// Spirits of the delta as baked pixel sprites (sprite_kit): Ma Nắng, the noon ghost; the ma xó imp;
// fear hallucinations. They are drawn translucent and wavering, sliced into bands that sway apart
// like heat haze.

import { bake, blit, footShadow, haloSprite, type Baked } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

/** Draw a baked sprite in horizontal bands, each nudged sideways: a heat-haze or ghostly waver */
function waver(ctx: Ctx, b: Baked, x: number, y: number, time: number, amp: number, band = 3) {
  // Bake x2 (1 px = 1 world) nen dich ve ti le 1, dai song = 6 px bake = 3 world cu
  const X = Math.round(x / 2) * 2 - b.ax;
  const Y = Math.round(y / 2) * 2 - b.ay;
  for (let r = 0; r < b.img.height; r += band * 2) {
    const off = Math.round(Math.sin(time * 7 + r * 0.45) * amp) * 2;
    const h = Math.min(band * 2, b.img.height - r);
    ctx.drawImage(b.img, 0, r, b.img.width, h, X + off, Y + r, b.img.width, h);
  }
}

// ------------------------------------------------------------------ Ma Nắng

export function drawMaNang(ctx: Ctx, x: number, y: number, time: number, fade: number) {
  const arm = Math.floor(time * 2) % 2;
  const b = bake(`manang|${arm}`, 40, 64, 20, 62, (p) => {
    p.zoom(2);
    // a pale woman in a white áo bà ba and black trousers, a nón lá low over her face,
    // long black hair down her back, her feet never quite touching the ground
    p.rect(7, 22, 2, 7, '#24242a');
    p.rect(11, 22, 2, 7, '#24242a');
    p.rect(6, 28, 3, 1, '#d8d4c8');
    p.rect(11, 28, 3, 1, '#d8d4c8');
    p.rect(5, 12, 10, 11, '#f6f4ea');
    p.rect(5, 12, 2, 11, '#ece4d2');
    p.rect(13, 13, 2, 10, '#d8d6cc');
    for (let k = 0; k < 3; k++) p.px(10, 14 + k * 3, '#c8c4b8'); // buttons
    p.rect(4, 7, 2, 14, '#141418'); // hair falling behind
    p.rect(8, 9, 5, 3, '#e8e0d4'); // the pale chin and neck under the hat
    p.px(10, 10, '#8a2a2a');
    p.fx(9.5, 9.5, 0.5, 0.5, '#e8f0ff'); // mat trang duoi vanh non
    p.px(9.5, 10.5, '#c8a0a0'); // moi nhat
    p.px(4.5, 12.5, '#2a2a34'); // soi toc loe khoi lung
    p.rect(9.5, 12, 1, 0.5, '#d8d6cc'); // co ao
    p.px(14.5, 12.5, '#c8c4b8'); // vien tay ao
    p.px(6.5, 22.5, '#d8d6cc'); // gau ao
    // the nón lá: a wide cone with a faded ribbon
    for (let k = 0; k < 6; k++) p.rect(10 - k * 2 + 1, 2 + k, k * 4, 1, k % 2 ? '#e0d098' : '#ecdca8');
    p.rect(1, 8, 18, 1, '#b8a870');
    p.px(10, 1, '#d8c890');
    // one arm at her side, the other raised and beckoning
    p.rect(4, 13, 2, 8, '#f6f4ea');
    p.rect(14, 10 - arm, 2, 5, '#f6f4ea');
    p.rect(15, 8 - arm, 2, 2, '#e8e0d4');
  });
  ctx.globalAlpha = fade * (0.6 + 0.2 * Math.sin(time * 3));
  waver(ctx, b, x, y - 4 - Math.round(Math.sin(time * 1.5) * 2), time, 1.2);
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ ma xó

export function drawMaXo(ctx: Ctx, x: number, y: number, t: number, hurt: boolean, loot: boolean) {
  footShadow(ctx, x, y, 18, 0.3);
  const f = Math.floor(t * 12) % 2;
  const b = bake(`maxo|${f}|${hurt ? 1 : 0}|${loot ? 1 : 0}`, 40, 40, 18, 38, (p) => {
    p.zoom(2);
    const skin = hurt ? '#ece4d2' : '#241a2a';
    const lit = hurt ? '#ece4d2' : '#3e2e46';
    // a hunched little imp: knobbly limbs, pot belly, ragged ears and two stubby horns
    p.rect(5, 15, 2, 4 - f, skin);
    p.rect(10, 15, 2, 3 + f, skin);
    p.ball(8, 12, 4.5, 3.8, skin);
    p.ellipse(7, 11, 2, 1.6, lit);
    p.ball(8, 6, 4, 3.4, skin);
    p.rect(3, 4, 2, 2, skin);
    p.rect(12, 4, 2, 2, skin);
    p.px(5, 1, '#c8b890');
    p.px(5, 2, '#a89870');
    p.px(11, 1, '#c8b890');
    p.px(11, 2, '#a89870');
    p.rect(2, 9, 2, 5, skin); // long arms
    p.rect(13, 9, 2, 4, skin);
    p.fx(6, 6, 2, 1, '#e8f0a0');
    p.fx(10, 6, 2, 1, '#e8f0a0');
    p.fx(6, 6, 1, 1, '#ff5a3a');
    p.fx(10, 6, 1, 1, '#ff5a3a');
    p.rect(7, 8, 3, 1, '#8a1a1a'); // a grin
    p.px(8, 9, '#f0f0e0');
    p.px(7.5, 8.5, '#f0f0e0'); // rang cua
    p.px(9.5, 8.5, '#f0f0e0');
    p.fx(6.5, 6.5, 0.5, 0.5, '#ece4d2'); // tia sang mat
    p.px(8.5, 12.5, '#1a1220'); // ron bung
    p.px(5.5, 18.5, '#e8e0c8'); // mong chan
    p.px(5.5, 0.5, '#e8d8a0'); // chop sung
    if (loot) {
      // a stolen sack slung over the shoulder
      p.ball(15, 7, 3.4, 3, '#a8884a');
      p.rect(14, 3, 2, 2, '#6a4a24');
      p.px(16, 8, '#8a6a34');
      p.px(15.5, 6.5, '#6a4a24'); // chi khau bao
      p.px(16.5, 5.5, '#d8b878'); // mieng bao lo tien
    }
  });
  ctx.globalAlpha = 0.9;
  blit(ctx, b, x, y + Math.round(Math.sin(t * 12)) * 2, false, 1);
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ fear hallucinations and lurkers (art pass 10)

export function drawHallucination(ctx: Ctx, x: number, y: number, alpha: number) {
  // Old size was 22x42 world = 11x21 virtual px. The 12x26 bake was 30x50 world.
  const b = bake('spirit|hallucin', 22, 42, 10, 40, (p) => {
    p.zoom(2);
    p.ball(5, 3, 2.6, 2.2, '#0a0e12'); // head
    p.rect(2, 6, 7, 14, '#0a0e12'); // hunched body
    p.rect(0, 8, 2, 6, '#0a0e12'); // hanging arm
    p.rect(8, 9, 2, 1, '#0a0e12'); // arm stretched out
    p.fx(5, 3, 1, 1, '#e4fff0'); // one pale eye
    p.fx(7.5, 3.5, 0.5, 0.5, '#9fe8c0'); // mat thu hai mo hon
    p.rect(3.5, 9, 3, 0.5, '#1c262c'); // xuong suon
    p.rect(3.5, 12, 3, 0.5, '#1c262c');
    p.px(0.5, 13.5, '#0a0e12'); // ngon tay dai
    p.px(5.5, 0.5, '#0a0e12'); // soi toc dung
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  blit(ctx, b, x, y, false, 1);
  ctx.restore();
}

export function drawLurkerEyes(ctx: Ctx, x: number, y: number, blink: boolean) {
  // Old eyes were 2x2 world each, 12 world apart = 6x1 virtual px.
  // The 14x4 bake was 24x6 world, 2-3x too big.
  const b = bake(`spirit|lurker|${blink ? 1 : 0}`, 12, 4, 6, 2, (p) => {
    p.zoom(2);
    if (!blink) {
      p.fx(1, 0, 1, 1, '#9fe8b0');
      p.fx(4, 0, 1, 1, '#9fe8b0');
    }
    p.rect(0, 1, 2, 1, '#1a2a22');
    p.rect(4, 1, 2, 1, '#1a2a22');
    if (!blink) {
      p.fx(1.5, 0.5, 0.5, 0.5, '#ece4d2'); // tia sang trong mat
      p.fx(4.5, 0.5, 0.5, 0.5, '#ece4d2');
    }
    p.rect(0, 1.5, 6, 0.5, '#0e1a14'); // bong mi duoi
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ ma lai (art pass 12)

export function drawMaLaiSprite(ctx: Ctx, x: number, y: number, height: number, sway: number, hurt: boolean, fade: number) {
  // a flying head with trailing entrails, lit by marsh-gas glow
  const b = bake(`malai|${sway}|${hurt ? 1 : 0}`, 40, 52, 20, 14, (p) => {
    p.zoom(2);
    const skin = hurt ? '#ece4d2' : '#d8d0c0';
    const hair = hurt ? '#ece4d2' : '#0a0808';
    const gut = hurt ? '#ece4d2' : '#c86a6a';
    // entrails dangling and swinging below the head
    p.rect(8, 12, 2, 2, hurt ? '#ece4d2' : '#c87a7a');
    p.rect(6 + sway, 14, 4, 3, hurt ? '#ece4d2' : '#8a1a1a');
    p.rect(8 + sway, 14, 2, 1, hurt ? '#ece4d2' : '#d83a3a');
    for (let k = 0; k < 4; k++) p.rect(8 + sway, 16 + k * 2, 2, 1, k % 2 ? '#e8a0a0' : gut);
    // the head: long wet black hair, pale face, red eyes, a too-wide mouth
    p.rect(0, 0, 10, 8, hair);
    p.rect(0, 0, 2, 8, hair);
    p.rect(18, 0, 2, 8, hair);
    p.ball(10, 4, 6, 5, skin);
    p.rect(4, 2, 12, 1, '#f0e8d8');
    p.fx(6, 4, 1, 1, '#ff3a2a');
    p.fx(13, 4, 1, 1, '#ff3a2a');
    p.rect(7, 8, 6, 1, '#3a0a0a');
    p.rect(9, 8, 2, 1, '#f0f0e0');
    p.px(10.5, 8.5, '#ece4d2'); // rang nanh
    p.px(12.5, 8.5, '#ece4d2');
    p.fx(6.5, 4.5, 0.5, 0.5, '#ff8a7a'); // tia sang mat do
    p.px(2.5, 4.5, '#1e1414'); // soi toc mai
    p.px(17.5, 5.5, '#1e1414');
    p.px(8.5, 17.5, '#8a1a1a'); // nut that ruot
    p.fx(3.5, 6.5, 0.5, 0.5, '#e8c050'); // bong tai vang
  });
  ctx.save();
  ctx.globalAlpha = 0.35 * fade;
  ctx.fillStyle = '#08100c';
  ctx.fillRect(Math.round(x / 2) * 2 - 6, Math.round(y / 2) * 2, 12, 4);
  // quang sang tron mem (radial gradient) thay cho rect vuong: ban dem rect cu
  // de lai vien vuong mo quanh ma lai (cung ho loi khung xam cua rua vang)
  const cx = Math.round(x / 2) * 2;
  const cy = Math.round((y - height) / 2) * 2 + 1;
  // Audit 6.3: gradient moi khung -> sprite bake san (fade dat bang globalAlpha)
  ctx.globalAlpha = fade;
  ctx.drawImage(haloSprite('malai', 34, [[0, 'rgba(154, 255, 176, 0.18)'], [1, 'rgba(154, 255, 176, 0)']]), cx - 17, cy - 17, 34, 34);
  ctx.globalAlpha = fade;
  blit(ctx, b, x, y - height, false, 1);
  ctx.restore();
}

// ------------------------------------------------------------------ Thuồng Luồng head

/** The serpent's head: blunt snout, gaping jaw while striking, horn nubs, glowing eyes.
    The coiling body stays live — it follows the head's continuous rise and lunge. */
export function drawSerpentHead(ctx: Ctx, x: number, y: number, open: number, hurt: boolean) {
  const b = bake(`serp|head|${open}|${hurt ? 1 : 0}`, 36, 32, 18, 16, (p) => {
    p.zoom(2);
    const flash = (c: string) => (hurt ? '#ece4d2' : c);
    // rx/ry la world so voi tam dau: x2 thi 1 world = 1 px bake, neo (18,16)
    const X = (rx: number) => Math.round(18 + rx);
    const Y = (ry: number) => Math.round(16 + ry);
    const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), c);
    r(flash('#060a08'), -16, -14, 32, 24 + open);
    r(flash('#4a8a5a'), -14, -12, 28, 10);
    r(flash('#7aba7a'), -14, -12, 28, 2);
    r(flash('#e0dcac'), -14, -2 + open, 28, 6);
    r(flash('#5a0e0e'), -10, -2, 20, open);
    r(flash('#e8e0c8'), -10, -2, 2, 2);
    r(flash('#e8e0c8'), 8, -2, 2, 2);
    r(flash('#f8d040'), -8, -10, 4, 2);
    r(flash('#f8d040'), 4, -10, 4, 2);
    r(flash('#c8b07a'), -12, -18, 4, 4);
    r(flash('#c8b07a'), 8, -18, 4, 4);
    // Chi tiet them o x2: vay, lo mui, tia sang mat, nhanh rang
    p.px(10.5, 6.5, '#5a9a6a');
    p.px(14.5, 8.5, '#5a9a6a');
    p.px(24.5, 7.5, '#5a9a6a');
    p.px(8.5, 4.5, '#1a2a1a'); // lo mui
    p.px(27.5, 4.5, '#1a2a1a');
    p.fx(11.5, 6.5, 0.5, 0.5, '#ece4d2'); // tia sang mat
    p.fx(8.5, 15.5, 0.5, 0.5, '#ece4d2'); // nhanh rang
    p.px(7.5, 0.5, '#e8d8a0'); // vong sung
    p.px(28.5, 0.5, '#e8d8a0');
  });
  blit(ctx, b, x, y, false, 1);
}
