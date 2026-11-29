// Resource piles and village traps as baked pixel sprites (sprite_kit), drawn at their foot point.

import { bake, blit, footShadow, sh } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;
const WOOD = '#6a4a28';

// ------------------------------------------------------------------ resource piles

export function drawOilDrum(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 34);
  const b = bake('node|dau', 18, 12, 9, 11, (p) => {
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
  });
  blit(ctx, b, x, y);
}

export function drawScrap(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 34);
  const b = bake('node|sat', 18, 12, 9, 11, (p) => {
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
  });
  blit(ctx, b, x, y);
}

export function drawCoconutPile(ctx: Ctx, x: number, y: number, left: number) {
  footShadow(ctx, x, y, 26);
  const k = Math.max(0, Math.min(3, left));
  const b = bake(`node|dua|${k}`, 14, 9, 7, 8, (p) => {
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
  });
  blit(ctx, b, x, y);
}

// ------------------------------------------------------------------ traps

export function drawOilJar(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 32);
  const b = bake('trap|ludau', 18, 12, 9, 11, (p) => {
    // a toppled glazed jar, oil pooled black around its mouth
    p.ellipse(13, 10, 5, 1.6, '#100c08');
    p.ball(7, 6, 6, 4.4, '#5a3418');
    p.ball(5, 4, 2.6, 1.6, '#8a5428');
    p.rect(2, 5, 10, 1, '#c8a050');
    p.ellipse(13, 6, 1.6, 3, '#3a2210');
    p.ellipse(13, 6, 0.8, 2, '#0e0a06');
  });
  blit(ctx, b, x, y);
}

export function drawSpikes(ctx: Ctx, x: number, y: number, worn: number, bloody: boolean) {
  const wl = Math.min(3, Math.floor(worn * 4));
  const b = bake(`trap|chong|${wl}|${bloody ? 1 : 0}`, 24, 12, 12, 9, (p) => {
    // sharpened bamboo stakes slanting out of a dug strip of earth
    p.ellipse(12, 9, 11, 2.4, '#4a3420');
    p.dither(2, 8, 20, 3, '#3a2818', 2);
    for (let i = 0; i < 7; i++) {
      const sx = 2 + i * 3;
      const sy = 9 + (i % 2);
      const h = Math.max(2, 7 - wl * 2 - (i % 3));
      p.line(sx, sy, sx + 1, sy - h, '#b89a54');
      p.px(sx + 1, sy - h, '#e8d49a');
      if (bloody && i % 2 === 0) p.px(sx + 1, sy - h + 1, '#7a1e1e');
    }
  });
  blit(ctx, b, x, y);
}

export function drawScarecrow(ctx: Ctx, x: number, y: number, hurt: number, shake: number) {
  footShadow(ctx, x, y, 22);
  const torn = hurt > 0.5 ? 1 : 0;
  const b = bake(`trap|bunhin|${torn}`, 22, 30, 11, 29, (p) => {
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
  });
  blit(ctx, b, x + shake, y);
}

export function drawPaperLantern(ctx: Ctx, x: number, y: number, time: number) {
  const sw = Math.round(Math.sin(time * 2) * 1);
  const b = bake(`trap|dentroi|${sw}`, 12, 20, 6, 19, (p) => {
    p.rect(5, 9, 1, 11, WOOD);
    p.line(5, 9, 6 + sw, 6, '#3a2410');
    // a ribbed paper sky lantern, red band at the base, waiting for dusk
    p.ball(6 + sw, 3, 4, 3.4, '#f0e0b8');
    for (let k = 0; k < 3; k++) p.rect(3 + sw + k * 3, 0, 1, 7, '#d8c090');
    p.rect(3 + sw, 6, 7, 1, '#c8281e');
  });
  blit(ctx, b, x, y);
}

export function drawFlyingSkyLantern(ctx: Ctx, x: number, y: number, alpha: number) {
  // a paper sky lantern already aloft: glowing amber body, red base band, live flame
  const b = bake('trap|dentroi|bay', 16, 20, 8, 10, (p) => {
    p.ball(8, 8, 6, 7, '#ffb848');
    p.rect(4, 4, 8, 2, '#ffe8b0');
    p.rect(4, 12, 8, 2, '#ffe8b0');
    for (let k = 0; k < 3; k++) p.rect(5 + k * 3, 2, 1, 14, '#e8a040');
    p.rect(4, 14, 8, 2, '#c8281e');
    p.rect(6, 16, 4, 2, '#5a2a14');
    p.fx(7, 7, 2, 4, '#fff8e0');
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  blit(ctx, b, x, y);
  ctx.restore();
}

export function drawOldBomb(ctx: Ctx, x: number, y: number) {
  // an old unexploded bomb half-buried in the field, red marker stake beside it
  const b = bake('trap|bomb', 14, 14, 7, 12, (p) => {
    p.rect(10, 0, 1, 11, '#5a3a1e'); // marker stake
    p.rect(9, 0, 4, 3, '#c8281e'); // red flag
    p.ellipse(7, 11, 7, 2, '#3a3428'); // disturbed mud
    p.ball(7, 9, 5, 3, '#5a4a32'); // rusted casing
    p.rect(4, 7, 6, 2, '#7a6a48');
    p.rect(9, 5, 2, 2, '#4a3a24'); // fuse cap
    p.px(5, 8, '#8a7a52');
  });
  blit(ctx, b, x, y);
}

export function drawFirecrackers(ctx: Ctx, x: number, y: number, live: boolean) {
  const b = bake(`trap|phao|${live ? 1 : 0}`, 10, 22, 2, 21, (p) => {
    p.bamboo(1, 1, 2, 21, '#7a5a2e', 5);
    if (live) {
      // a long braid of red paper firecrackers on a fuse
      p.line(3, 2, 5, 3, '#3a2410');
      for (let k = 0; k < 8; k++) {
        p.rect(3 + (k % 2) * 3, 3 + k * 2, 3, 2, '#c8281e');
        p.px(3 + (k % 2) * 3, 3 + k * 2, '#e8c050');
      }
    } else {
      p.rect(3, 2, 3, 3, '#2a2a2a');
      p.px(5, 5, '#c8281e');
    }
  });
  blit(ctx, b, x, y);
}

export function drawCatBed(ctx: Ctx, x: number, y: number) {
  footShadow(ctx, x, y, 30);
  const b = bake('trap|meo', 18, 16, 9, 15, (p) => {
    // a little thatch lean-to over a woven basket lined with an old rag
    p.rect(1, 3, 1, 12, WOOD);
    p.rect(16, 3, 1, 12, WOOD);
    for (let k = 0; k < 3; k++) p.rect(0, 2 + k, 18, 1, k ? '#b89858' : '#d8b868');
    p.dither(0, 2, 18, 3, '#9a7a40', 3);
    p.ellipse(9, 12, 6, 2.6, '#a8884a');
    for (let k = 0; k < 6; k++) p.px(4 + k * 2, 12 + (k % 2), '#7a5a2e');
    p.ellipse(9, 11, 4, 1.4, '#c84a3a');
  });
  blit(ctx, b, x, y);
}

export function drawFirePit(ctx: Ctx, x: number, y: number, time: number) {
  footShadow(ctx, x, y, 34);
  const b = bake('trap|lua', 18, 8, 9, 7, (p) => {
    // a ring of river stones round crossed logs and glowing coals
    for (let k = 0; k < 8; k++) p.ball(2 + k * 2, 5 + (k % 2), 1.4, 1.2, k % 2 ? '#6a6258' : '#8a8274');
    p.line(4, 4, 14, 2, '#4a2a14', 2);
    p.line(4, 2, 14, 4, '#5a3418', 2);
    p.fx(7, 3, 4, 1, '#ff6a1a');
  });
  blit(ctx, b, x, y);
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
  const b = bake(`trap|hophap|${ready ? 1 : 0}`, 22, 42, 11, 41, (p) => {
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
    p.dither(5, 30, 12, 4, '#5a7a4a', 4); // moss
    if (ready) {
      p.fx(9, 10, 2, 1, '#ffd040');
      p.fx(12, 10, 2, 1, '#ffd040');
    }
  });
  blit(ctx, b, x, y);
}
