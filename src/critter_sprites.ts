// Small animals drawn as baked pixel sprites (sprite_kit): hens and eggs, ducks, mud-flat critters,
// snails, stunned fish, the river dolphin. Each takes a foot point in world units and a facing
// (1 right, -1 left); sprites are drawn facing right and mirrored.

import { bake, blit, footShadow, sh } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ hens

export function drawHen(ctx: Ctx, x: number, y: number, face: number, brown: boolean, peck: boolean, step: number) {
  footShadow(ctx, x, y, 16, 0.28);
  const body = brown ? '#9a5426' : '#ece6d4';
  const dark = brown ? '#5a2a12' : '#a8a090';
  const head = brown ? '#b0662e' : '#f8f4e8';
  const b = bake(`hen|${brown ? 1 : 0}|${peck ? 1 : 0}|${step}`, 14, 13, 6, 12, (p) => {
    // legs and feet
    p.rect(5, 10, 1, 2, '#d8a040');
    p.rect(7 + (step ? 1 : 0), 10, 1, 2, '#d8a040');
    p.rect(4, 12, 3, 1, '#d8a040');
    p.rect(7 + (step ? 1 : 0), 12, 3, 1, '#d8a040');
    // a plump body, wing folded on the side and a cocked tail
    p.ball(6, 7, 5, 3.4, body);
    p.ellipse(5, 7, 3, 2, dark);
    p.rect(4, 6, 3, 1, sh(dark, 1.25));
    p.rect(1, 2, 2, 4, dark);
    p.rect(0, 1, 2, 2, brown ? '#2a3a2a' : '#c8c0b0');
    p.px(2, 1, brown ? '#3a5a3a' : '#e8e0d0');
    // head (down to the ground when pecking), red comb and wattle, beak and eye
    const hy = peck ? 7 : 2;
    const hx = peck ? 11 : 9;
    p.ball(hx, hy + 1, 2, 2, head);
    p.rect(hx - 1, hy - 1, 3, 1, '#d83a2a');
    p.px(hx, hy - 2, '#d83a2a');
    p.px(hx + 1, hy + 3, '#c82a1e');
    p.rect(hx + 2, hy + 1, 2, 1, '#e8b040');
    p.fx(hx + 1, hy, 1, 1, '#140a04');
  });
  blit(ctx, b, x, y, face < 0);
}

export function drawRoostingHen(ctx: Ctx, x: number, y: number, brown: boolean) {
  footShadow(ctx, x, y, 16, 0.28);
  const b = bake(`henroost|${brown ? 1 : 0}`, 12, 8, 6, 7, (p) => {
    const body = brown ? '#6a3a1c' : '#b0aa9c';
    p.ball(6, 4, 5, 3.2, body);
    p.ellipse(4, 4, 3, 1.6, sh(body, 0.75));
    p.rect(8, 1, 3, 1, '#a82a1e');
    p.px(1, 1, sh(body, 0.7));
  });
  blit(ctx, b, x, y);
}

export function drawEgg(ctx: Ctx, x: number, y: number) {
  const b = bake('egg', 5, 5, 2, 4, (p) => {
    p.ball(2, 2, 1.7, 2, '#f0e6d0');
    p.px(1, 1, '#ffffff');
  });
  footShadow(ctx, x, y + 2, 8, 0.25);
  blit(ctx, b, x, y);
}

// ------------------------------------------------------------------ ducks

export function drawDuckSprite(ctx: Ctx, x: number, y: number, face: number, waddle: number, night: boolean) {
  footShadow(ctx, x, y, 16, 0.28);
  const w = waddle ? 1 : 0;
  const b = bake(`duck|${w}|${night ? 1 : 0}`, 15, 13, 6, 12, (p) => {
    const white = night ? '#8a8a82' : '#f2eee2';
    const shade = night ? '#6a6a62' : '#c8c2b2';
    // webbed orange feet
    p.rect(4, 11, 3, 1, '#e89a3a');
    p.rect(7, 11 - w, 3, 1, '#e89a3a');
    p.rect(5, 9, 1, 2, '#d88a2a');
    p.rect(8, 9 - w, 1, 2, '#d88a2a');
    // a boat-shaped body with an upturned tail and a folded wing
    p.ball(6, 7, 5.5, 2.8, white);
    p.rect(0, 4, 2, 2, white);
    p.ellipse(5, 7, 3, 1.6, shade);
    p.rect(3, 6, 4, 1, sh(white, 1.08));
    // a long neck, round head, flat orange bill, beady eye
    p.rect(9, 2, 2, 5, white);
    p.ball(10, 2, 2.2, 2, white);
    p.rect(12, 2, 3, 1, '#f0a040');
    p.rect(12, 3, 2, 1, '#c87a2a');
    p.fx(10, 1, 1, 1, '#140a04');
  });
  blit(ctx, b, x, y, face < 0);
}

// ------------------------------------------------------------------ mud-flat critters

export function drawCrab(ctx: Ctx, x: number, y: number, t: number) {
  const leg = Math.floor(t * 12) % 2;
  const b = bake(`crab|${leg}`, 12, 7, 6, 6, (p) => {
    // ba khía: a squarish purple-brown shell, one big claw raised, scuttling legs
    for (let k = 0; k < 3; k++) {
      p.px(1 + leg, 3 + k, '#6a2a1e');
      p.px(10 - leg, 3 + k, '#6a2a1e');
    }
    p.box(3, 2, 6, 4, '#8a3a2a');
    p.rect(3, 2, 6, 1, '#b85a3a');
    p.rect(2, 0, 2, 2, '#c84a2e');
    p.rect(8, 1, 2, 2, '#a83a26');
    p.fx(4, 1, 1, 1, '#f0e0a0');
    p.fx(7, 1, 1, 1, '#f0e0a0');
  });
  blit(ctx, b, x, y);
}

export function drawEel(ctx: Ctx, x: number, y: number, t: number) {
  const f = Math.floor(t * 10) % 4;
  const b = bake(`eel|${f}`, 18, 6, 9, 4, (p) => {
    for (let k = 0; k < 16; k++) {
      const yy = 2 + Math.round(Math.sin(k * 0.7 + f * 1.57) * 1.2);
      p.rect(1 + k, yy, 1, 2, k > 13 ? '#5a4a22' : '#3a3420');
      if (k % 2 === 0) p.px(1 + k, yy, '#6a5a32');
    }
    p.fx(15, 2 + Math.round(Math.sin(14 * 0.7 + f * 1.57) * 1.2), 1, 1, '#e8d080');
  });
  blit(ctx, b, x, y);
}

export function drawMudskipper(ctx: Ctx, x: number, y: number, face: number, hopping: boolean) {
  footShadow(ctx, x, y, 12, 0.22);
  const b = bake(`keo|${hopping ? 1 : 0}`, 11, 7, 5, 6, (p) => {
    const by = hopping ? 1 : 3;
    // a slick grey-brown body, propped on its pectoral fins, eyes popping on top
    p.ball(5, by + 1.5, 4.5, 1.6, '#6a5a3a');
    p.rect(1, by + 1, 8, 1, '#8a7a52');
    p.dither(2, by + 2, 6, 1, '#4a3e26', 2);
    p.rect(0, by, 2, 3, '#5a4a30');
    p.rect(5, by + 3, 2, 2 - (hopping ? 0 : 1), '#4a3a22');
    p.rect(1, by - 1, 3, 1, '#7a6a42'); // dorsal fin
    p.ball(8, by - 0.5, 1, 1, '#8a7a52');
    p.fx(8, by - 1, 1, 1, '#141008');
  });
  blit(ctx, b, x, y - (hopping ? 4 : 0), face < 0);
}

// ------------------------------------------------------------------ golden apple snail

export function drawSnail(ctx: Ctx, x: number, y: number, face: number) {
  const b = bake('snail', 8, 6, 4, 5, (p) => {
    p.rect(0, 4, 7, 1, '#9a8060'); // soft foot
    p.px(7, 3, '#9a8060');
    p.ball(3, 2.5, 2.8, 2.4, '#b8862a');
    p.px(3, 2, '#5a3a14');
    p.px(2, 1, '#5a3a14');
    p.px(4, 3, '#5a3a14');
    p.px(2, 1, '#e8c060');
  });
  blit(ctx, b, x, y, face < 0);
}

// ------------------------------------------------------------------ stunned fish

export function drawStunFish(ctx: Ctx, x: number, y: number, flop: number, land: boolean) {
  const f = flop % 2;
  if (land) footShadow(ctx, x, y + 2, 14, 0.25);
  const b = bake(`sfish|${f}`, 11, 6, 5, 4, (p) => {
    // belly-up: a silver belly, dark back below, the tail flicking
    p.ball(5, 2.5, 4, 1.8, '#d8e0e4');
    p.rect(2, 3, 6, 1, '#7a8890');
    p.rect(9, 1 + f, 2, 3, '#8a98a0');
    p.px(2, 2, '#e8c840');
    p.fx(2, 2, 1, 1, '#1a1a1a');
  });
  blit(ctx, b, x, y);
}

// ------------------------------------------------------------------ river dolphin (cá nược)

export function drawDolphin(ctx: Ctx, x: number, y: number, rise: number) {
  const r = Math.max(0, Math.min(4, Math.round(rise / 2)));
  const b = bake(`dolphin|${r}`, 24, 10, 12, 8, (p) => {
    // only the part above water: a blunt grey head, rounded back and a small dorsal fin
    const top = 8 - r * 2;
    for (let k = 0; k < 20; k++) {
      const arc = Math.round(Math.sin((k / 19) * Math.PI) * 2);
      const yy = top + 2 - arc;
      if (yy > 8) continue;
      p.rect(2 + k, yy, 1, 9 - yy, k > 15 ? '#7a8a94' : '#5e6e78');
      p.px(2 + k, yy, '#9aaab4');
    }
    if (top + 1 <= 8) p.rect(10, top, 2, 2, '#4e5e68');
    if (top + 3 <= 8) p.fx(18, top + 2, 1, 1, '#141a1e');
  });
  blit(ctx, b, x, y);
  ctx.fillStyle = 'rgba(220, 235, 245, 0.6)';
  ctx.fillRect(Math.round(x / 2) * 2 - 22, Math.round(y / 2) * 2, 44, 2);
}
