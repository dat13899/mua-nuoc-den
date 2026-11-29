// Spirits of the delta as baked pixel sprites (sprite_kit): Ma Nắng, the noon ghost; the ma xó imp;
// fear hallucinations. They are drawn translucent and wavering, sliced into bands that sway apart
// like heat haze.

import { bake, blit, footShadow, type Baked } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

/** Draw a baked sprite in horizontal bands, each nudged sideways: a heat-haze or ghostly waver */
function waver(ctx: Ctx, b: Baked, x: number, y: number, time: number, amp: number, band = 3) {
  const X = Math.round(x / 2) * 2 - b.ax * 2;
  const Y = Math.round(y / 2) * 2 - b.ay * 2;
  for (let r = 0; r < b.img.height; r += band) {
    const off = Math.round(Math.sin(time * 7 + r * 0.45) * amp) * 2;
    const h = Math.min(band, b.img.height - r);
    ctx.drawImage(b.img, 0, r, b.img.width, h, X + off, Y + r * 2, b.img.width * 2, h * 2);
  }
}

// ------------------------------------------------------------------ Ma Nắng

export function drawMaNang(ctx: Ctx, x: number, y: number, time: number, fade: number) {
  const arm = Math.floor(time * 2) % 2;
  const b = bake(`manang|${arm}`, 20, 32, 10, 31, (p) => {
    // a pale woman in a white áo bà ba and black trousers, a nón lá low over her face,
    // long black hair down her back, her feet never quite touching the ground
    p.rect(7, 22, 2, 7, '#24242a');
    p.rect(11, 22, 2, 7, '#24242a');
    p.rect(6, 28, 3, 1, '#d8d4c8');
    p.rect(11, 28, 3, 1, '#d8d4c8');
    p.rect(5, 12, 10, 11, '#f6f4ea');
    p.rect(5, 12, 2, 11, '#ffffff');
    p.rect(13, 13, 2, 10, '#d8d6cc');
    for (let k = 0; k < 3; k++) p.px(10, 14 + k * 3, '#c8c4b8'); // buttons
    p.rect(4, 7, 2, 14, '#141418'); // hair falling behind
    p.rect(8, 9, 5, 3, '#e8e0d4'); // the pale chin and neck under the hat
    p.px(10, 10, '#8a2a2a');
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
  const b = bake(`maxo|${f}|${hurt ? 1 : 0}|${loot ? 1 : 0}`, 20, 20, 9, 19, (p) => {
    const skin = hurt ? '#ffffff' : '#241a2a';
    const lit = hurt ? '#ffffff' : '#3e2e46';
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
    if (loot) {
      // a stolen sack slung over the shoulder
      p.ball(15, 7, 3.4, 3, '#a8884a');
      p.rect(14, 3, 2, 2, '#6a4a24');
      p.px(16, 8, '#8a6a34');
    }
  });
  ctx.globalAlpha = 0.9;
  blit(ctx, b, x, y + Math.round(Math.sin(t * 12)) * 2);
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------------ fear hallucinations and lurkers (art pass 10)

export function drawHallucination(ctx: Ctx, x: number, y: number, alpha: number) {
  // Old size was 22x42 world = 11x21 virtual px. The 12x26 bake was 30x50 world.
  const b = bake('spirit|hallucin', 11, 21, 5, 20, (p) => {
    p.ball(5, 3, 2.6, 2.2, '#0a0e12'); // head
    p.rect(2, 6, 7, 14, '#0a0e12'); // hunched body
    p.rect(0, 8, 2, 6, '#0a0e12'); // hanging arm
    p.rect(8, 9, 2, 1, '#0a0e12'); // arm stretched out
    p.fx(5, 3, 1, 1, '#e4fff0'); // one pale eye
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  blit(ctx, b, x, y);
  ctx.restore();
}

export function drawLurkerEyes(ctx: Ctx, x: number, y: number, blink: boolean) {
  // Old eyes were 2x2 world each, 12 world apart = 6x1 virtual px.
  // The 14x4 bake was 24x6 world, 2-3x too big.
  const b = bake(`spirit|lurker|${blink ? 1 : 0}`, 6, 2, 3, 1, (p) => {
    if (!blink) {
      p.fx(1, 0, 1, 1, '#9fe8b0');
      p.fx(4, 0, 1, 1, '#9fe8b0');
    }
    p.rect(0, 1, 2, 1, '#1a2a22');
    p.rect(4, 1, 2, 1, '#1a2a22');
  });
  blit(ctx, b, x, y);
}

// ------------------------------------------------------------------ ma lai (art pass 12)

export function drawMaLaiSprite(ctx: Ctx, x: number, y: number, height: number, sway: number, hurt: boolean, fade: number) {
  // a flying head with trailing entrails, lit by marsh-gas glow
  const b = bake(`malai|${sway}|${hurt ? 1 : 0}`, 20, 26, 10, 7, (p) => {
    const skin = hurt ? '#ffffff' : '#d8d0c0';
    const hair = hurt ? '#ffffff' : '#0a0808';
    const gut = hurt ? '#ffffff' : '#c86a6a';
    // entrails dangling and swinging below the head
    p.rect(8, 12, 2, 2, hurt ? '#ffffff' : '#c87a7a');
    p.rect(6 + sway, 14, 4, 3, hurt ? '#ffffff' : '#8a1a1a');
    p.rect(8 + sway, 14, 2, 1, hurt ? '#ffffff' : '#d83a3a');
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
  });
  ctx.save();
  ctx.globalAlpha = 0.35 * fade;
  ctx.fillStyle = '#08100c';
  ctx.fillRect(Math.round(x / 2) * 2 - 6, Math.round(y / 2) * 2, 12, 4);
  // quang sang tron mem (radial gradient) thay cho rect vuong: ban dem rect cu
  // de lai vien vuong mo quanh ma lai (cung ho loi khung xam cua rua vang)
  const cx = Math.round(x / 2) * 2;
  const cy = Math.round((y - height) / 2) * 2 + 1;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 17);
  g.addColorStop(0, `rgba(154, 255, 176, ${0.18 * fade})`);
  g.addColorStop(1, 'rgba(154, 255, 176, 0)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = g;
  ctx.fillRect(cx - 17, cy - 17, 34, 34);
  ctx.globalAlpha = fade;
  blit(ctx, b, x, y - height);
  ctx.restore();
}

// ------------------------------------------------------------------ Thuồng Luồng head

/** The serpent's head: blunt snout, gaping jaw while striking, horn nubs, glowing eyes.
    The coiling body stays live — it follows the head's continuous rise and lunge. */
export function drawSerpentHead(ctx: Ctx, x: number, y: number, open: number, hurt: boolean) {
  const b = bake(`serp|head|${open}|${hurt ? 1 : 0}`, 18, 16, 9, 8, (p) => {
    const flash = (c: string) => (hurt ? '#ffffff' : c);
    const X = (rx: number) => Math.round(9 + rx / 2);
    const Y = (ry: number) => Math.round(8 + ry / 2);
    const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)), c);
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
  });
  blit(ctx, b, x, y);
}
