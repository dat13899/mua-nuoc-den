// Small animals drawn as baked pixel sprites (sprite_kit): hens and eggs, ducks, mud-flat critters,
// snails, stunned fish, the river dolphin. Each takes a foot point in world units and a facing
// (1 right, -1 left); sprites are drawn facing right and mirrored.

import { bake, blit, footShadow, sh } from './sprite_kit';

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ hens

export function drawHen(ctx: Ctx, x: number, y: number, face: number, brown: boolean, peck: boolean, step: number) {
  // Ga nho dung ti le: bake 14x14 o mat do x2 = 14x14 world, ~27% chieu cao nguoi choi
  // (52 world). Cu la 14x13 virtual = 28x26 world, to gap doi.
  footShadow(ctx, x, y, 8, 0.28);
  const body = brown ? '#9a5426' : '#ece6d4';
  const dark = brown ? '#5a2a12' : '#a8a090';
  const head = brown ? '#b0662e' : '#f8f4e8';
  const b = bake(`hen|${brown ? 1 : 0}|${peck ? 1 : 0}|${step}`, 14, 14, 6, 12, (p) => {
    p.zoom(2);
    // legs and feet
    p.rect(2, 5, 1, 1, '#d8a040');
    p.rect(4 + (step ? 1 : 0), 5, 1, 1, '#d8a040');
    p.rect(1, 6, 2, 1, '#d8a040');
    p.rect(4 + (step ? 1 : 0), 6, 2, 1, '#d8a040');
    // a plump body, wing folded on the side and a cocked tail
    p.ball(3, 3, 3, 2, body);
    p.ellipse(2, 3, 2, 1, dark);
    p.rect(2, 2, 2, 1, sh(dark, 1.25));
    p.px(2, 4, dark); // dom long
    p.px(4, 4, dark);
    p.px(1, 2, sh(dark, 1.4));
    p.rect(0, 1, 1, 2, brown ? '#2a3a2a' : '#c8c0b0');
    // head (down to the ground when pecking), red comb and wattle, beak and eye
    if (peck) {
      p.ball(5, 4, 1, 1, head);
      p.rect(4, 3, 2, 1, '#d83a2a');
      p.px(6, 5, '#e8b040');
      p.fx(5, 4, 1, 1, '#140a04');
    } else {
      p.ball(5, 1, 1, 1, head);
      p.rect(4, 0, 2, 1, '#d83a2a');
      p.px(6, 3, '#c82a1e');
      p.rect(6, 1, 1, 1, '#e8b040');
      p.fx(5, 1, 1, 1, '#140a04');
    }
    p.rect(1.5, 3, 1, 0.5, sh(dark, 1.3)); // soi long canh
    p.px(3.5, 4.5, dark); // long bung
    p.px(0.5, 6, '#c88a30'); // ngon chan nho ra
    p.px(0.5, 1.5, sh(dark, 1.4)); // long duoi tach soi
    p.rect(2.5, 3.5, 2, 0.5, sh(dark, 1.15)); // hang long canh tren
    p.rect(2.5, 4.5, 2, 0.5, dark); // hang long canh duoi
    p.px(2.5, 5.5, '#c88a30'); // vay chan
    p.px(1.5, 2.5, sh(dark, 1.4)); // long vai sang
  });
  blit(ctx, b, x, y, face < 0, 1);
}

export function drawRoostingHen(ctx: Ctx, x: number, y: number, brown: boolean) {
  // Ga ngu tren o: bake 12x8 o mat do x2 = 12x8 world, theo ti le ga moi (cu 12x8 virtual = 24x16 world).
  footShadow(ctx, x, y, 8, 0.28);
  const b = bake(`henroost|${brown ? 1 : 0}`, 12, 8, 6, 6, (p) => {
    p.zoom(2);
    const body = brown ? '#6a3a1c' : '#b0aa9c';
    p.ball(3, 2, 2, 1, body);
    p.rect(2, 2, 2, 1, sh(body, 0.75));
    p.rect(4, 0, 2, 1, '#a82a1e');
    p.px(0, 1, sh(body, 0.7));
    p.rect(4.5, 1, 1, 0.5, '#3a2410'); // mat nham lim dim
    p.px(2.5, 2.5, sh(body, 1.3)); // soi long lung
    p.px(1.5, 1.5, sh(body, 0.7)); // chom long duoi
    p.px(5.5, 0.5, '#c82a1e'); // go mao do tuoi
    p.rect(2.5, 2.5, 2, 0.5, sh(body, 0.7)); // nep canh gap
    p.px(4.5, 2.5, sh(body, 1.25)); // long nguc sang
    p.px(0.5, 2.5, sh(body, 0.7)); // long duoi
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawEgg(ctx: Ctx, x: number, y: number, gold = false) {
  const b = bake(gold ? 'egg|gold' : 'egg', 10, 10, 4, 8, (p) => {
    p.zoom(2);
    p.ball(2, 2, 1.7, 2, gold ? '#ffd24a' : '#f0e6d0');
    p.px(1, 1, gold ? '#fff0a0' : '#ece4d2');
    if (gold) p.fx(3, 0, 1, 1, '#fff0a0');
    p.px(2.5, 3.5, gold ? '#c89a20' : '#d8c8a8'); // dom vo trung
    p.px(1.5, 2.5, '#ece4d2'); // vet sang vo
    p.px(3.5, 1.5, gold ? '#ffe080' : '#e8dcc0'); // dom vo tren
    p.px(3.5, 2.5, gold ? '#b8901a' : '#c8b898'); // dom vo
    p.rect(1.5, 3, 1, 0.5, gold ? '#d8a820' : '#d8c8a8'); // van vo
  });
  footShadow(ctx, x, y + 2, 8, 0.25);
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ ducks

export function drawDuckSprite(ctx: Ctx, x: number, y: number, face: number, waddle: number, night: boolean) {
  footShadow(ctx, x, y, 16, 0.28);
  const w = waddle ? 1 : 0;
  const b = bake(`duck|${w}|${night ? 1 : 0}`, 30, 26, 12, 24, (p) => {
    p.zoom(2);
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
    p.px(4, 8, shade); // van long canh
    p.px(6, 8, shade);
    p.px(8, 8, shade);
    p.rect(3, 6, 4, 1, sh(white, 1.08));
    // a long neck, round head, flat orange bill, beady eye
    p.rect(9, 2, 2, 5, white);
    p.ball(10, 2, 2.2, 2, white);
    p.rect(12, 2, 3, 1, '#f0a040');
    p.rect(12, 3, 2, 1, '#c87a2a');
    p.px(13, 2, '#a86a1e'); // lo mui tren mo
    p.fx(10, 1, 1, 1, '#140a04');
    p.fx(10.5, 0.5, 0.5, 0.5, '#ece4d2'); // tia sang trong mat
    p.px(13.5, 2.5, '#c87a2a'); // ranh mo
    p.rect(5.5, 6.5, 2, 0.5, shade); // soi long canh
    p.px(4.5, 11.5, '#c87a2a'); // ke mang chan
    p.px(11.5, 2.5, '#a86a1e'); // lo mui thu hai
    p.rect(4.5, 7.5, 3, 0.5, shade); // hang long canh duoi
    p.px(6.5, 5.5, sh(white, 1.1)); // long lung sang
    p.px(5.5, 10.5, '#c87a2a'); // vay chan
    p.px(1.5, 4.5, white); // long duoi
  });
  blit(ctx, b, x, y, face < 0, 1);
}

// ------------------------------------------------------------------ mud-flat critters

export function drawCrab(ctx: Ctx, x: number, y: number, t: number) {
  const leg = Math.floor(t * 12) % 2;
  const b = bake(`crab|${leg}`, 24, 14, 12, 12, (p) => {
    p.zoom(2);
    // ba khía: a squarish purple-brown shell, one big claw raised, scuttling legs
    for (let k = 0; k < 3; k++) {
      p.px(1 + leg, 3 + k, '#6a2a1e');
      p.px(10 - leg, 3 + k, '#6a2a1e');
    }
    p.px(1 + leg, 6, '#3a1408'); // ngon chan
    p.px(10 - leg, 6, '#3a1408');
    p.box(3, 2, 6, 4, '#8a3a2a');
    p.rect(3, 2, 6, 1, '#b85a3a');
    p.px(4, 3, '#5a1e12'); // van vo
    p.px(7, 4, '#5a1e12');
    p.px(5, 5, '#b85a3a');
    p.px(6, 3, '#c86a44');
    p.rect(2, 0, 2, 2, '#c84a2e');
    p.rect(8, 1, 2, 2, '#a83a26');
    p.px(2, 1, '#2a1408'); // khia cua cang lon
    p.px(9, 2, '#2a1408'); // khia cua cang nho
    p.px(3, 0, '#e86a4a');
    p.fx(4, 1, 1, 1, '#f0e0a0');
    p.fx(7, 1, 1, 1, '#f0e0a0');
    p.px(4.5, 1.5, '#ece4d2'); // tia sang mat trai
    p.px(7.5, 1.5, '#ece4d2'); // tia sang mat phai
    p.px(5.5, 2.5, '#d86a4a'); // gai mai
    p.px(2.5, 0.5, '#f0a080'); // rang cang lon
    p.px(5.5, 3.5, '#5a1e12'); // van vo giua
    p.rect(3.5, 5, 5, 0.5, '#7a2a1e'); // mep vo duoi
    p.px(2.5, 1.5, '#e86a4a'); // gai cang lon
    p.px(8.5, 2.5, '#c84a2e'); // khop cang nho
    p.px(1.5, 4.5, '#6a2a1e'); // khop chan
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawEel(ctx: Ctx, x: number, y: number, t: number) {
  const f = Math.floor(t * 10) % 4;
  const b = bake(`eel|${f}`, 36, 12, 18, 8, (p) => {
    p.zoom(2);
    for (let k = 0; k < 16; k++) {
      const yy = 2 + Math.round(Math.sin(k * 0.7 + f * 1.57) * 1.2);
      p.rect(1 + k, yy, 1, 2, k > 13 ? '#5a4a22' : '#3a3420');
      if (k % 2 === 0) p.px(1 + k, yy, '#6a5a32');
      if (k > 1 && k < 13 && k % 2 === 0) p.px(1 + k, yy - 1, '#7a6a3a'); // vay lung
      if (k < 13 && k % 3 === 0) p.px(1 + k, yy + 2, '#8a7a4a'); // bung sang
      if (k % 4 === 1) p.px(1 + k, yy + 0.5, '#a89868'); // cham bung
      if (k % 4 === 3) p.px(1 + k + 0.5, yy + 1.5, '#5a4a22'); // vay sam
    }
    p.rect(15, 2 + Math.round(Math.sin(14 * 0.7 + f * 1.57) * 1.2) - 1, 2, 3, '#4a3a20'); // dau to hon than
    p.px(14, 2 + Math.round(Math.sin(14 * 0.7 + f * 1.57) * 1.2), '#1a1408'); // mang
    p.fx(15, 2 + Math.round(Math.sin(14 * 0.7 + f * 1.57) * 1.2), 1, 1, '#e8d080');
    p.px(0.5, 2.5, '#5a4a22'); // chop duoi nhon
    p.px(1.5, 3.5, '#6a5a32'); // chop duoi duoi
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawMudskipper(ctx: Ctx, x: number, y: number, face: number, hopping: boolean) {
  footShadow(ctx, x, y, 12, 0.22);
  const b = bake(`keo|${hopping ? 1 : 0}`, 22, 14, 10, 12, (p) => {
    p.zoom(2);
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
    p.px(8.5, by - 0.5, '#ece4d2'); // tia sang trong mat
    p.px(3.5, by + 1.5, '#a8986a'); // dom lung
    p.px(6.5, by + 2.5, '#3a2e1a'); // vay nguc
    p.px(4.5, by + 0.5, '#9a8a62'); // soc lung sang
    p.px(6.5, by + 3.5, '#4a3a22'); // ngon vay nguc
    p.px(9.5, by + 1.5, '#7a6a42'); // vay lung sau
    p.px(0.5, by + 1.5, '#3a2e1a'); // duoi
  });
  blit(ctx, b, x, y - (hopping ? 4 : 0), face < 0, 1);
}

// ------------------------------------------------------------------ golden apple snail

/** Mực ống đêm: thân trắng trong, mắt to, xúc tu quẫy — tụ về ánh đèn soi trên sông sâu */
export function drawSquid(ctx: Ctx, x: number, y: number, t: number) {
  const wig = Math.floor(t * 8) % 2;
  const b = bake(`squid|${wig}`, 20, 20, 10, 18, (p) => {
    p.zoom(2);
    // the mantle, pale and translucent-looking
    p.box(3, 1, 4, 5, '#d8d0c0');
    p.rect(3, 1, 4, 1, '#f0ead8');
    p.px(4, 2, '#8a8078'); // van than
    p.px(6, 4, '#8a8078');
    // two big eyes
    p.px(3, 3, '#1a1008');
    p.px(6, 3, '#1a1008');
    // fins on top
    p.px(2, 1, '#b8a898');
    p.px(7, 1, '#b8a898');
    // tentacles waving below
    for (let k = 0; k < 4; k++) p.px(3 + k, 7 + (k % 2 === wig ? 1 : 0), '#c8bcb0');
    p.px(4, 8, '#a89888');
    p.px(5, 8, '#a89888');
    p.px(3.5, 3.5, '#ece4d2'); // tia sang mat trai
    p.px(6.5, 3.5, '#ece4d2'); // tia sang mat phai
    p.px(4.5, 5.5, '#b8a898'); // cham muc tren than
    p.px(5.5, 7.5, '#d8ccc0'); // giac hut xuc tu
    p.px(4.5, 1.5, '#f0ead8'); // chop dau sang
    p.px(5.5, 4.5, '#8a8078'); // cham muc duoi
    p.px(3.5, 6.5, '#a89888'); // khop xuc tu
    p.px(6.5, 8.5, '#c8bcb0'); // dau xuc tu
    p.px(2.5, 2.5, '#b8a898'); // vay ben
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawPrawn(ctx: Ctx, x: number, y: number, t: number) {
  const wig = Math.floor(t * 6) % 2;
  const b = bake(`prawn|${wig}`, 24, 16, 12, 14, (p) => {
    p.zoom(2);
    // a big blue-clawed freshwater prawn, curled body, long antennae, claws raised
    p.ball(6, 4, 4, 2, '#7a8a9a');
    p.rect(2, 3, 6, 2, '#9aaab8');
    p.dither(3, 4, 6, 1, '#5a6a78', 2);
    p.line(1, 2, 0, 0, '#4a5a68');
    p.line(11, 2, 12, 0, '#4a5a68');
    p.line(1, 5, 0, 6 + wig, '#3a6a8a');
    p.line(10, 5, 11, 6 + wig, '#3a6a8a');
    p.ball(0, 6 + wig, 1, 1, '#2a5a7a');
    p.ball(11, 6 + wig, 1, 1, '#2a5a7a');
    p.fx(3, 3, 1, 1, '#141008');
    p.px(3.5, 3.5, '#ece4d2'); // tia sang trong mat
    p.px(6.5, 4.5, '#3a4a58'); // dot vo
    p.px(9.5, 3.5, '#b8c8d8'); // soc vo
    p.px(5.5, 3.5, '#5a6a78'); // dot vo thu hai
    p.px(8.5, 4.5, '#6a7a88'); // soc vo
    p.px(2.5, 2.5, '#4a5a68'); // goc rau
    p.px(10.5, 5.5, '#2a5a7a'); // gai cang
    p.px(6.5, 5.5, '#7a8a9a'); // chan boi
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawWaterSnake(ctx: Ctx, x: number, y: number, t: number) {
  const wig = Math.floor(t * 5) % 2;
  const b = bake(`watersnake|${wig}`, 40, 16, 20, 14, (p) => {
    p.zoom(2);
    // a banded water snake slithering on the bank, head raised, forked tongue out
    p.line(1, 5, 6, 5 + wig, '#3a5a2a', 2);
    p.line(6, 5 + wig, 12, 5, '#4a6a32', 2);
    p.line(12, 5, 17, 5 + wig, '#3a5a2a', 2);
    p.line(17, 5 + wig, 19, 4, '#5a7a3a', 2);
    for (const bx of [4, 9, 14]) p.px(bx, 5, '#c8d85a');
    p.ball(19, 4, 2, 2, '#6a8a42');
    p.fx(19, 3, 1, 1, '#141008');
    p.line(20, 4, 22, 3 + wig, '#c8402a', 1);
    p.line(20, 4, 22, 5 - wig, '#c8402a', 1);
    p.px(19.5, 3.5, '#ece4d2'); // tia sang trong mat
    p.px(9.5, 4.5, '#e8f06a'); // khoang vang giua than
    p.px(1.5, 4.5, '#6a8a42'); // vay duoi
    p.px(6.5, 5.5, '#c8d85a'); // khoang vang thu hai
    p.px(16.5, 5.5, '#d8e86a'); // khoang gan dau
    p.px(18.5, 4.5, '#5a7a3a'); // vay dau
    p.px(19.5, 4.5, '#c8402a'); // mieng
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawSnail(ctx: Ctx, x: number, y: number, face: number) {
  const b = bake('snail', 16, 12, 8, 10, (p) => {
    p.zoom(2);
    p.rect(0, 4, 7, 1, '#9a8060'); // soft foot
    p.px(7, 3, '#9a8060');
    p.ball(3, 2.5, 2.8, 2.4, '#b8862a');
    p.px(3, 2, '#5a3a14');
    p.px(2, 1, '#5a3a14');
    p.px(4, 3, '#5a3a14');
    p.px(1, 3, '#5a3a14'); // vong xoan vo
    p.px(4, 4, '#5a3a14');
    p.px(2, 1, '#e8c060');
    p.rect(5, 0, 1, 2, '#9a8060'); // rau mat
    p.rect(6, 1, 1, 1, '#9a8060');
    p.fx(5, 0, 1, 1, '#1a1008');
    p.fx(6, 1, 1, 1, '#1a1008');
    p.px(5.5, 0.5, '#ece4d2'); // tia sang trong mat
    p.px(3.5, 2.5, '#e8c060'); // vong xoan sang
    p.px(1.5, 4.5, '#b89070'); // mep chan
    p.px(2.5, 3.5, '#5a3a14'); // vong xoan duoi
    p.px(4.5, 1.5, '#8a5a20'); // van vo sang
    p.px(6.5, 3.5, '#9a8060'); // dau oc
    p.px(5.5, 4.5, '#8a7050'); // nep chan truoc
  });
  blit(ctx, b, x, y, face < 0, 1);
}

// ------------------------------------------------------------------ stunned fish

export function drawStunFish(ctx: Ctx, x: number, y: number, flop: number, land: boolean) {
  const f = flop % 2;
  if (land) footShadow(ctx, x, y + 2, 14, 0.25);
  const b = bake(`sfish|${f}`, 22, 12, 10, 8, (p) => {
    p.zoom(2);
    // belly-up: a silver belly, dark back below, the tail flicking
    p.ball(5, 2.5, 4, 1.8, '#d8e0e4');
    p.rect(2, 3, 6, 1, '#7a8890');
    p.rect(9, 1 + f, 2, 3, '#8a98a0');
    p.px(2, 2, '#e8c840');
    p.fx(2, 2, 1, 1, '#1a1a1a');
    p.px(2.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(5.5, 1.5, '#f0f4f6'); // vay bac
    p.px(7.5, 2.5, '#9aa8b0'); // vay lung
    p.px(4.5, 3.5, '#b8c4c8'); // vay bung
    p.px(8.5, 1.5, '#7a8890'); // vay lung
    p.px(3.5, 1.5, '#e8f0f0'); // lung bac sang
    p.px(6.5, 3.5, '#8a98a0'); // vay bung
  });
  blit(ctx, b, x, y, false, 1);
}

// ------------------------------------------------------------------ river dolphin (cá nược)

export function drawDolphin(ctx: Ctx, x: number, y: number, rise: number) {
  const r = Math.max(0, Math.min(4, Math.round(rise / 2)));
  const b = bake(`dolphin|${r}`, 48, 20, 24, 16, (p) => {
    p.zoom(2);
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
    if (top + 3 <= 8) p.px(18.5, top + 2.5, '#ece4d2'); // tia sang trong mat
    if (top + 1 <= 8) p.px(6.5, top + 1.5, '#8a9aa4'); // vet nuoc tren lung
    if (top + 2 <= 8) p.px(15.5, top + 1.5, '#3a4a54'); // lo tho
    if (top + 2 <= 8) p.px(12.5, top + 1.5, '#7a8a94'); // nep da lung
    if (top + 2 <= 8) p.px(11.5, top + 2.5, '#8a9aa4'); // dom lung
    if (top + 3 <= 8) p.px(17.5, top + 3.5, '#5e6e78'); // ham
  });
  blit(ctx, b, x, y, false, 1);
  ctx.fillStyle = 'rgba(220, 235, 245, 0.6)';
  ctx.fillRect(Math.round(x / 2) * 2 - 22, Math.round(y / 2) * 2, 44, 2);
}

// ------------------------------------------------------------------ rats, the village cat, frogs, crows

export function drawRat(ctx: Ctx, x: number, y: number, face: number, fed: boolean, step: number) {
  const b = bake(`rat|${fed ? 1 : 0}|${step}`, 28, 12, 14, 10, (p) => {
    p.zoom(2);
    // a sleek grey-brown rat, pink naked tail, a grain of rice in its mouth once it has fed
    p.line(0, 4, 4, 3, '#c89a8a');
    p.ball(7, 3, 3.4, 1.8, '#5a5248');
    p.rect(5, 2, 4, 1, '#7a7266');
    p.ball(11, 3, 1.8, 1.4, '#6a6258');
    p.px(12, 1, '#c89a8a');
    p.px(13, 3, '#2a1a1a');
    p.px(5 + step, 5, '#4a4238');
    p.px(9 - step, 5, '#4a4238');
    p.fx(11, 2, 1, 1, '#141010');
    if (fed) p.px(13, 4, '#f0e8d0');
    p.px(11.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(13.5, 2.5, '#c8b8a8'); // rau mep
    p.px(7.5, 4.5, '#6a6258'); // long lung
    p.px(8.5, 1.5, '#7a7266'); // long lung sang
    p.px(10.5, 4.5, '#4a4238'); // chan sau
    p.px(12.5, 1.5, '#c89a8a'); // tai trong
    p.px(3.5, 3.5, '#c89a8a'); // khop duoi
    p.px(13.5, 3.5, '#f0e8d0'); // rang cua
  });
  blit(ctx, b, x, y, face < 0, 1);
}

export function drawCat(ctx: Ctx, x: number, y: number, face: number, asleep: boolean, leg: number, tail: number) {
  footShadow(ctx, x, y, 18, 0.28);
  const fur = '#c8782a';
  const stripe = '#8a4a1a';
  const b = bake(`cat|${asleep ? 1 : 0}|${leg}|${tail}`, 32, 24, 14, 22, (p) => {
    p.zoom(2);
    if (asleep) {
      // curled in a ball, tail wrapped round, ears up
      p.ball(7, 8, 5, 3, fur);
      for (let k = 0; k < 3; k++) p.rect(4 + k * 3, 6, 1, 3, stripe);
      p.ball(11, 7, 2.4, 2, fur);
      p.px(10, 4, fur);
      p.px(12, 4, fur);
      p.line(2, 10, 9, 10, stripe);
      p.rect(10, 7, 2, 1, '#5a2a0a');
      p.px(10.5, 7.5, '#2a1408'); // mat nham
      p.px(6.5, 8.5, '#f0d0a0'); // long bung
      p.px(8.5, 6.5, stripe); // van lung khi cuon
      p.px(12.5, 8.5, '#f0d0a0'); // mom
      return;
    }
    // a lean ginger mouser stalking: tiger stripes, tail up and twitching, green-gold eyes
    p.rect(3 + leg, 8, 1, 3, fur);
    p.rect(5 - leg, 8, 1, 3, fur);
    p.rect(9 + leg, 8, 1, 3, fur);
    p.rect(11 - leg, 8, 1, 3, fur);
    p.ball(7, 6, 5, 2.4, fur);
    for (let k = 0; k < 3; k++) p.rect(4 + k * 3, 4, 1, 3, stripe);
    p.rect(4, 8, 6, 1, '#f0d0a0');
    p.ball(13, 4, 2.4, 2.2, fur);
    p.px(11, 1, fur);
    p.px(14, 1, fur);
    p.px(15, 5, '#e8a8a0');
    p.fx(13, 4, 1, 1, '#c8e030');
    p.line(2, 6, 0, 1 + tail, fur);
    p.px(0, 1 + tail, stripe);
    p.px(13.5, 4.5, '#ece4d2'); // tia sang trong mat
    p.px(15.5, 4.5, '#f0e8d8'); // rau mep
    p.px(12.5, 6.5, '#f0d0a0'); // long cam
    p.px(8.5, 5.5, stripe); // van hong
    p.px(11.5, 2.5, '#8a4a1a'); // van tran
    p.px(7.5, 8.5, '#f0d0a0'); // long bung
    p.px(1.5, 3.5, '#8a4a1a'); // chop duoi
  });
  blit(ctx, b, x, y, face < 0, 1);
}

export function drawFrog(ctx: Ctx, x: number, y: number, hop: boolean) {
  const b = bake(`frog|${hop ? 1 : 0}`, 20, 16, 10, 14, (p) => {
    p.zoom(2);
    // a squat green frog, gold-rimmed eyes on top, legs folded (or flung out mid-hop)
    p.ball(5, 4, 3.4, 2.4, '#4a7a2a');
    p.rect(3, 3, 4, 1, '#6a9a3a');
    p.dither(3, 5, 4, 1, '#3a5a1e', 2);
    if (hop) {
      p.line(1, 5, 0, 7, '#4a7a2a');
      p.line(8, 5, 9, 7, '#4a7a2a');
    } else {
      p.rect(1, 5, 2, 2, '#3e6a24');
      p.rect(7, 5, 2, 2, '#3e6a24');
    }
    p.ball(3, 2, 1, 1, '#e8e030');
    p.ball(7, 2, 1, 1, '#e8e030');
    p.fx(3, 2, 1, 1, '#141008');
    p.fx(7, 2, 1, 1, '#141008');
    p.rect(4, 5, 2, 1, '#c8c890');
    p.px(3.5, 2.5, '#ece4d2'); // tia sang mat trai
    p.px(7.5, 2.5, '#ece4d2'); // tia sang mat phai
    p.px(5.5, 4.5, '#2a4a16'); // dom lung
    p.px(1.5, 6.5, '#6a9a3a'); // ngon chan
    p.px(4.5, 3.5, '#6a9a3a'); // soc lung
    p.px(6.5, 5.5, '#3a5a1e'); // dom bung
    p.px(2.5, 1.5, '#e8e030'); // mi mat
    p.px(8.5, 6.5, '#4a7a2a'); // ngon chan sau
  });
  blit(ctx, b, x, y - (hop ? 4 : 0), false, 1);
}

export function drawCricket(ctx: Ctx, x: number, y: number, chirp: boolean) {
  const b = bake(`cricket|${chirp ? 1 : 0}`, 18, 14, 8, 12, (p) => {
    p.zoom(2);
    // a brown field cricket, long hind legs folded, antennae up, wings rubbing when it chirps
    p.ball(4, 4, 3, 2, '#5a4020');
    p.rect(2, 3, 4, 1, '#7a5a30');
    p.dither(2, 4, 4, 1, '#3e2c14', 2);
    p.line(1, 1, 0, 0, '#3e2c14');
    p.line(7, 1, 8, 0, '#3e2c14');
    if (chirp) {
      p.rect(2, 2, 4, 1, '#a88040');
    } else {
      p.line(1, 5, 0, 6, '#4a3418');
      p.line(7, 5, 8, 6, '#4a3418');
    }
    p.fx(2, 3, 1, 1, '#141008');
    p.fx(6, 3, 1, 1, '#141008');
    p.px(2.5, 3.5, '#ece4d2'); // tia sang trong mat
    p.px(4.5, 2.5, '#8a6a38'); // gan canh
    p.px(7.5, 5.5, '#3e2c14'); // gai chan sau
    p.px(3.5, 4.5, '#7a5a30'); // soc lung
    p.px(5.5, 3.5, '#a88040'); // gan canh
    p.px(1.5, 1.5, '#3e2c14'); // goc rau
    p.px(7.5, 6.5, '#4a3418'); // gai chan
  });
  blit(ctx, b, x, y - (chirp ? 2 : 0), false, 1);
}

export function drawCicada(ctx: Ctx, x: number, y: number, sing: boolean) {
  const b = bake(`cicada|${sing ? 1 : 0}`, 24, 18, 12, 16, (p) => {
    p.zoom(2);
    // ve sầu xanh nâu, cánh trong veo xếp trên lưng, kêu râm ran buổi trưa
    p.ball(6, 5, 4, 3, '#4a6a2a');
    p.rect(3, 4, 6, 2, '#6a8a3a');
    p.dither(3, 5, 6, 2, '#2a4a16', 2);
    p.line(2, 3, 0, 1, '#2a4a16');
    p.line(10, 3, 12, 1, '#2a4a16');
    p.ellipse(4, 3, 3, 2, '#c8d8a0');
    p.ellipse(8, 3, 3, 2, '#c8d8a0');
    p.ball(10, 4, 2, 2, '#3a5a1e');
    p.fx(11, 3, 1, 1, '#141008');
    if (sing) {
      p.rect(4, 2, 4, 1, '#e8f0c0');
    }
    p.px(11.5, 3.5, '#ece4d2'); // tia sang trong mat
    p.px(4.5, 2.5, '#8a9a5a'); // gan canh trai
    p.px(8.5, 2.5, '#8a9a5a'); // gan canh phai
    p.px(6.5, 4.5, '#8a9a5a'); // gan giua canh
    p.px(3.5, 5.5, '#2a4a16'); // dom bung
    p.px(10.5, 5.5, '#5a7a2a'); // chan sau
    p.px(11.5, 4.5, '#e8f0c0'); // mat kep sang
  });
  blit(ctx, b, x, y - (sing ? 2 : 0), false, 1);
}

export function drawDragonfly(ctx: Ctx, x: number, y: number, flutter: boolean) {
  const b = bake(`dragonfly|${flutter ? 1 : 0}`, 28, 20, 14, 18, (p) => {
    p.zoom(2);
    // chuồn chuồn ớt đỏ, thân dài đỏ rực, 4 cánh trong veo xòe ngang
    p.line(7, 8, 7, 2, '#d8402a', 1);
    p.ball(7, 2, 2, 2, '#e8503a');
    p.fx(8, 1, 1, 1, '#141008');
    p.ellipse(3, 4, 4, 2, '#c8d8e8');
    p.ellipse(11, 4, 4, 2, '#c8d8e8');
    p.ellipse(4, 6, 3, 1, '#a8c8d8');
    p.ellipse(10, 6, 3, 1, '#a8c8d8');
    if (flutter) {
      p.ellipse(3, 3, 4, 2, '#e8f0f8');
      p.ellipse(11, 3, 4, 2, '#e8f0f8');
    }
    p.px(8.5, 1.5, '#ece4d2'); // tia sang trong mat
    p.px(3.5, 4.5, '#e8f0f8'); // gan canh trai
    p.px(11.5, 4.5, '#e8f0f8'); // gan canh phai
    p.px(7.5, 5.5, '#f06a4a'); // dot than
    p.px(7.5, 6.5, '#f06a4a'); // dot than
    p.px(5.5, 5.5, '#c8d8e8'); // gan canh duoi trai
    p.px(9.5, 5.5, '#c8d8e8'); // gan canh duoi phai
    p.px(6.5, 1.5, '#d8402a'); // rau
  });
  blit(ctx, b, x, y - (flutter ? 2 : 0), false, 1);
}

export function drawButterfly(ctx: Ctx, x: number, y: number, flutter: boolean) {
  const b = bake(`butterfly|${flutter ? 1 : 0}`, 28, 20, 14, 18, (p) => {
    p.zoom(2);
    // bướm vàng: thân mảnh, 2 cánh vàng tươi vỗ lên xuống, đốm đen viền cánh
    p.line(7, 8, 7, 3, '#6a4a20', 1);
    p.ball(7, 2, 2, 2, '#4a3010');
    p.fx(8, 1, 1, 1, '#141008');
    p.ellipse(3, 4, 4, 3, '#f0c040');
    p.ellipse(11, 4, 4, 3, '#f0c040');
    p.px(1, 3, '#8a5a10');
    p.px(13, 3, '#8a5a10');
    p.px(2, 5, '#8a5a10');
    p.px(12, 5, '#8a5a10');
    if (flutter) {
      p.ellipse(3, 3, 4, 2, '#f8d060');
      p.ellipse(11, 3, 4, 2, '#f8d060');
    }
    p.px(8.5, 1.5, '#ece4d2'); // tia sang trong mat
    p.px(3.5, 4.5, '#c89020'); // gan canh trai
    p.px(11.5, 4.5, '#c89020'); // gan canh phai
    p.px(6.5, 0.5, '#6a4a20'); // rau
    p.px(4.5, 5.5, '#f8d060'); // dom canh trai
    p.px(10.5, 5.5, '#f8d060'); // dom canh phai
    p.px(7.5, 5.5, '#8a6a30'); // dot than
    p.px(5.5, 3.5, '#d8a820'); // vien canh
  });
  blit(ctx, b, x, y - (flutter ? 3 : 0), false, 1);
}

export function drawCrow(ctx: Ctx, x: number, y: number, face: number, hop: boolean) {
  const b = bake(`crow|${hop ? 1 : 0}`, 24, 18, 12, 16, (p) => {
    p.zoom(2);
    // a glossy black crow with a heavy beak and a blue-green sheen on the wing
    p.rect(4, 7, 1, 2, '#2a2a2a');
    p.rect(6, 7, 1, 2, '#2a2a2a');
    p.ball(5, 5, 4, 2.4, '#141218');
    p.rect(2, 4, 4, 1, '#2a3a40');
    p.rect(0, 5, 2, 2, '#141218');
    p.ball(9, 2, 2, 1.8, '#141218');
    p.rect(11, 2, 1, 1, '#4a4a40');
    p.px(10, 3, '#3a3a34');
    p.fx(9, 1, 1, 1, '#c8c060');
    p.px(9.5, 1.5, '#ece4d2'); // tia sang trong mat
    p.px(3.5, 4.5, '#3a4a50'); // anh xanh luc tren canh
    p.px(11.5, 2.5, '#1a1a18'); // lo mui tren mo
    p.px(6.5, 5.5, '#2a3a40'); // anh xanh canh
    p.px(1.5, 6.5, '#2a2a30'); // long duoi
    p.px(10.5, 1.5, '#4a4a40'); // goc mo
    p.px(4.5, 8.5, '#1a1a1a'); // mong chan
  });
  blit(ctx, b, x, y - (hop ? 2 : 0), face < 0, 1);
}

// ------------------------------------------------------------------ storks and sparrows (art pass 8)

export function drawStork(ctx: Ctx, x: number, y: number, flap: boolean) {
  // Screen-space bird (b.x/b.y are virtual screen px, no camera transform here):
  // draw the baked image at half size in virtual px, NOT via blit() (blit assumes world
  // coords and would double the size and halve the position). Old size on screen
  // was ~11x10 virtual px; bake 22x18 o mat do x2, ve 11x9 tren man hinh nhu cu.
  const b = bake(`stork|${flap ? 1 : 0}`, 22, 18, 10, 8, (p) => {
    p.zoom(2);
    p.line(9, 4, 10, 4, '#2a2018'); // trailing legs
    p.line(8, 5, 9, 6, '#2a2018');
    p.ball(5, 4, 3, 1.6, '#f2f2ec'); // body
    p.rect(3, 3, 3, 1, '#d8d8cc'); // folded wing shading
    p.line(7, 4, 9, 2, '#f2f2ec'); // neck up to the head
    p.ball(9, 2, 1.2, 1, '#f2f2ec');
    p.rect(10, 2, 1, 1, '#e8a040'); // orange bill
    p.fx(9, 2, 1, 1, '#14100c');
    if (flap) {
      p.line(4, 3, 3, 0, '#f2f2ec'); // wing raised
    } else {
      p.line(4, 5, 3, 8, '#e8e8dc'); // wing down
    }
    p.px(9.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(5.5, 3.5, '#c8c8bc'); // long canh
    p.px(10.5, 2.5, '#c87828'); // lo mui tren mo
    p.px(6.5, 4.5, '#d8d8cc'); // long bung
    p.px(8.5, 3.5, '#f2f2ec'); // co
    p.px(4.5, 2.5, '#e8e8dc'); // chop canh
    p.px(9.5, 5.5, '#2a2018'); // khop chan
  });
  ctx.drawImage(b.img, Math.round(x) - b.ax, Math.round(y) - b.ay, b.img.width / 2, b.img.height / 2);
}

export function drawSparrow(ctx: Ctx, x: number, y: number, face: number, variant: number) {
  // Old size was 6x4 world (4x2 body + 2x2 head) = 3x2 virtual px on screen.
  // The 7x6 bake was 14x12 world, ~2-3x too big. Bake 6x4 o mat do x2 keeps the old size.
  const b = bake(`sparrow|${variant}`, 6, 4, 2, 2, (p) => {
    p.zoom(2);
    p.px(0, 1, '#6a4a2a'); // body
    p.px(1, 1, '#a8845a'); // pale belly
    p.px(2, 0, '#7a5a34'); // head
    p.fx(2, 0, 1, 1, '#140a04');
    if (variant === 2) p.px(1, 0, '#8a6a42'); // wings up, taking off
    else if (variant === 1) p.px(0, 0, '#8a6a42'); // wing half-raised mid-hop
    p.px(2.5, 0.5, '#ece4d2'); // tia sang trong mat
    p.px(1.5, 1.5, '#c8a878'); // long bung
    p.px(0.5, 0.5, '#8a6a42'); // canh
    p.px(0.5, 1.5, '#8a6a42'); // duoi
    p.px(1.5, 0.5, '#c8a878'); // ma
  });
  blit(ctx, b, x, y - (variant ? 2 : 0), face < 0, 1);
}

// ------------------------------------------------------------------ golden turtle and clams (art pass 9)

export function drawGoldenTurtle(ctx: Ctx, x: number, y: number) {
  // Rùa Vàng surfacing: a golden domed shell, pale head stretched out, blessing glow.
  // Eye-checked size: bake 16x8 o mat do x2 = 16x8 world, ~0.3x a 52-world person long (was 68x24 world).
  const b = bake('turtle|vang', 16, 8, 8, 6, (p) => {
    p.zoom(2);
    p.ellipse(4, 2, 3, 1.4, '#8a6a1a');
    p.ball(4, 2, 2.6, 1.2, '#e8c040');
    p.rect(3, 1, 1, 1, '#c89a20');
    p.rect(5, 1, 1, 1, '#c89a20');
    p.px(2, 2, '#b8901e'); // duong vay mai
    p.px(4, 1, '#b8901e');
    p.px(6, 2, '#b8901e');
    p.fx(3, 1, 1, 1, '#fff0a0'); // anh vang lap lanh tren mai
    p.ball(7, 2, 1, 0.8, '#a8a060');
    p.fx(7, 2, 1, 1, '#1a1008');
    p.rect(0, 2, 1, 1, '#8a6a1a'); // tail
    p.px(7.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(4.5, 2.5, '#d8a820'); // vay mai giua
    p.px(2.5, 1.5, '#f0d060'); // vien mai sang
    p.px(5.5, 1.5, '#c89a20'); // vay mai phai
    p.px(3.5, 2.5, '#8a6a1a'); // ranh mai
    p.px(6.5, 1.5, '#a8a060'); // co
    p.px(1.5, 2.5, '#6a5210'); // chan sau
  });
  // Soft oval glow, not a rectangle: the old 80x34 fillRect read as a grey frame.
  ctx.save();
  ctx.globalAlpha = 0.16;
  ctx.fillStyle = '#ffd870';
  ctx.beginPath();
  ctx.ellipse(Math.round(x / 2) * 2, Math.round(y / 2) * 2 - 2, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  blit(ctx, b, x, y, false, 1);
}

export function drawClam(ctx: Ctx, x: number, y: number, bubble: number) {
  // Old size was 8x10 world = 4x5 virtual px. The 6x6 bake was 12x12 world. Bake 8x10 o mat do x2 giu 8x10 world.
  const b = bake(`clam|${bubble}`, 8, 10, 4, 8, (p) => {
    p.zoom(2);
    p.ellipse(2, 3, 2, 1.2, '#2a1e14');
    p.rect(1, 2, 2, 1, '#4a3a28');
    p.px(1, 2, '#6a5238'); // van vo
    p.px(3, 2, '#6a5238');
    p.px(2, 4, '#5a4630');
    p.px(2, 1, '#8a7a5a'); // voi hut nuoc
    p.px(1 + bubble, 1 - bubble, '#c8d0d0');
    if (bubble > 0) p.px(2, 0, '#c8d0d0');
    p.px(2.5, 3.5, '#7a6248'); // van vo duoi
    p.px(3.5, 2.5, '#8a7a5a'); // mep vo
    p.px(1.5, 1.5, '#e8e0d0'); // bot nuoc
    p.px(2.5, 1.5, '#5a4630'); // ranh vo
    p.px(0.5, 3.5, '#4a3a28'); // mep vo trai
    p.px(3.5, 3.5, '#4a3a28'); // mep vo phai
    p.px(2.5, 4.5, '#6a5238'); // chan vui cat
  });
  blit(ctx, b, x, y, false, 1);
}
// ------------------------------------------------------------------ crocodiles (art pass 12)

export function drawCroc(ctx: Ctx, x: number, y: number, face: number, state: string, open: number, tail: number, hurt: boolean) {
  const w = hurt ? '#f0f0f0' : '#3a4a2a';
  const dark = hurt ? '#ece4d2' : '#26301a';
  const belly = hurt ? '#ece4d2' : '#c8c090';
  if (state === 'DEAD') {
    const Z = 16 / 7;
    const b = bake('croc|dead', 96, 32, 48, 9, (p) => {
      p.zoom(Z);
      p.rect(1, 2, 40, 4, '#3a3a2a');
      p.rect(6, 0, 25, 2, '#c8c0a0');
      p.px(20.5, 1.5, '#8a8078'); // vay bung
      p.px(10.5, 0.5, '#e8e0c8'); // vet sang bung
      p.px(30.5, 2.5, '#5a5a4a'); // chan gap
      p.px(15.5, 3.5, '#5a5a4a'); // vay lung
      p.px(28.5, 0.5, '#e8e0c8'); // vet sang bung
      p.px(38.5, 3.5, '#3a3a2a'); // duoi
      // Pha 2b: vay bung them, gai lung, vet bun duoi than.
      p.zoom(1);
      const Bd = (v: number) => Math.round(v * Z);
      for (let k = 0; k < 6; k++) p.rect(Bd(8 + k * 5), Bd(1), 1, 1, '#8a8078'); // vay bung them
      p.rect(Bd(12), Bd(0), 2, 1, '#5a5a4a'); // gai lung them
      p.rect(Bd(24), Bd(0), 2, 1, '#5a5a4a');
      p.rect(Bd(34), Bd(4), 3, 1, '#5a5a4a'); // vet bun duoi than
    });
    blit(ctx, b, x, y, face < 0, 0.875);
    return;
  }
  if (state === 'LURK') {
    // only the eyes, snout and a ripple on the water
    const Z = 8 / 3;
    const b = bake('croc|lurk', 96, 32, 48, 11, (p) => {
      p.zoom(Z);
      p.rect(12, 0, 4, 3, '#3a4a2a');
      p.rect(20, 0, 4, 3, '#3a4a2a');
      p.fx(13, 0, 1, 1, '#e8c030');
      p.fx(21, 0, 1, 1, '#e8c030');
      p.rect(30, 2, 6, 2, '#3a4a2a');
      p.px(35, 2, '#1a1a10');
      p.px(13.5, 0.5, '#ece4d2'); // tia sang mat trai
      p.px(21.5, 0.5, '#ece4d2'); // tia sang mat phai
      p.px(31.5, 2.5, '#6a7a52'); // gon nuoc truoc mui
      p.px(14.5, 1.5, '#3a4a2a'); // mi mat
      p.px(32.5, 3.5, '#5a6a3a'); // gon nuoc
      p.px(25.5, 2.5, '#2a3a22'); // song nuoc
      // Pha 2b: gon nuoc them, song nuoc, lo mui, mi mat.
      p.zoom(1);
      const Bl = (v: number) => Math.round(v * Z);
      p.rect(Bl(28), Bl(2), 2, 1, '#5a6a3a'); // gon nuoc them
      p.rect(Bl(38), Bl(3), 2, 1, '#5a6a3a');
      p.rect(Bl(16), Bl(3), 2, 1, '#2a3a22'); // song nuoc them
      p.rect(Bl(33), Bl(2), 1, 1, '#1a1a10'); // lo mui them
      p.rect(Bl(12), Bl(1), 2, 1, '#3a4a2a'); // mi mat them
      p.rect(Bl(20), Bl(1), 2, 1, '#3a4a2a');
    });
    blit(ctx, b, x, y, face < 0, 0.75);
    return;
  }
  // BASK / LUNGE: armoured body, scutes, splayed legs, long snout with teeth
  const Z = 20 / 9;
  const b = bake(`croc|${state}|${open}|${tail}|${hurt ? 1 : 0}`, 160, 32, 80, 27, (p) => {
    p.zoom(Z);
    // tail tapering back, ridged
    for (let k = 0; k < 8; k++) {
      const tx = 2 + k * 3;
      const ty = 6 + (k > 3 ? tail : 0);
      p.rect(tx, ty, 4, 5 - Math.floor(k / 2), hurt ? '#ece4d2' : '#2e3a22');
      p.rect(tx, ty, 4, 1, hurt ? '#ece4d2' : '#4a5a32');
    }
    // body: armoured back, pale belly, legs
    p.box(18, 4, 28, 8, w);
    for (let k = 0; k < 6; k++) p.rect(20 + k * 4, 4, 2, 2, dark);
    p.rect(20, 11, 23, 1, belly);
    p.rect(18, 9, 5, 3, dark);
    p.rect(36, 9, 5, 3, dark);
    p.px(18, 10, belly);
    p.px(36, 10, belly);
    // head: long snout, jaw open while lunging, a yellow eye
    p.box(44, 4, 20, 7, w);
    p.rect(44, 4, 20, 1, hurt ? '#ece4d2' : '#4a5a32');
    if (open) {
      p.rect(46, 11, 16, 3, '#7a2a2a');
      for (let k = 0; k < 4; k++) p.px(48 + k * 4, 11, '#f0ead8');
    }
    p.rect(46, 9 + open, 16, 2, w);
    for (let k = 0; k < 4; k++) p.px(48 + k * 4, 8 + open, '#f0ead8');
    p.fx(50, 3, 1, 1, '#e8c030');
    p.px(62, 5, '#1a1a10');
    p.px(50.5, 3.5, '#ece4d2'); // tia sang trong mat
    p.px(24.5, 5.5, '#5a6a3a'); // vay lung
    p.px(62.5, 5.5, '#2a2a1a'); // lo mui thu hai
    p.px(30.5, 6.5, '#26301a'); // gai lung
    p.px(40.5, 10.5, '#c8c090'); // vay bung
    p.px(18.5, 11.5, '#f0ead8'); // mong chan
    p.px(58.5, 6.5, '#4a5a32'); // nep mom
    // Pha 2b: gai duoi them, vay bung, mong chan, rang duoi, vet bun chan.
    p.zoom(1);
    const Bc = (v: number) => Math.round(v * Z);
    for (let k = 0; k < 8; k++) p.rect(Bc(3 + k * 3), Bc(6 + (k > 3 ? tail : 0)), 1, 1, '#4a5a32'); // gai duoi them
    for (let k = 0; k < 5; k++) p.rect(Bc(22 + k * 4), Bc(12), 1, 1, '#c8c090'); // vay bung them
    p.rect(Bc(19), Bc(11), 1, 1, '#f0ead8'); // mong chan them
    p.rect(Bc(37), Bc(11), 1, 1, '#f0ead8');
    if (open) p.rect(Bc(52), Bc(12), 2, 1, '#f0ead8'); // rang duoi khi ha mom
    p.rect(Bc(20), Bc(13), 2, 1, '#26301a'); // vet bun chan truoc
    p.rect(Bc(38), Bc(13), 2, 1, '#26301a'); // vet bun chan sau
  });
  blit(ctx, b, x, y, face < 0, 0.9);
}

// ------------------------------------------------------------------ water buffalo

/** Big grey buffalo with swept-back horns; a child with a flute on its back by day */
export function drawBuffaloSprite(ctx: Ctx, x: number, y: number, face: number, step: number, headQ: number, twQ: number, kid: boolean, peck: boolean) {
  const leg = step === 1 ? 2 : step === 3 ? -2 : 0;
  const head = headQ * 2;
  const tw = twQ * 2;
  // Eye-checked scale (not the old size): shoulder ~0.85x a 52-world person, length ~1.4x.
  // The old drawing was ~1.6-1.8x person tall, so world coords are scaled by 0.73 here.
  const S = 0.73;
  const Z = 16 / 7;
  const b = bake(`buf|${step}|${headQ}|${twQ}|${kid ? 1 : 0}|${peck ? 1 : 0}`, 128, 128, 64, 114, (p) => {
    p.zoom(Z);
    const X = (rx: number) => Math.round(28 + (rx * S) / 2);
    const Y = (ry: number) => Math.round(50 + (ry * S) / 2);
    const Wd = (w: number) => Math.max(1, Math.round((w * S) / 2));
    const Hd = (h: number) => Math.max(1, Math.round((h * S) / 2));
    const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(X(rx), Y(ry), Wd(w), Hd(h), c);
    const O = '#14100e';
    const B = '#4a4a50';
    const L = '#6a6a72';
    const D = '#34343a';
    // legs
    for (const [lx, d] of [[-30, leg], [-18, -leg], [16, leg], [28, -leg]] as const) {
      r(O, lx - 1, -24, 10, 24 + d);
      r(D, lx, -22, 8, 20 + d);
      r('#1a1a1a', lx, -2 + d, 8, 2);
    }
    // barrel body with a mud-caked belly and a hint of ribs
    r(O, -40, -56, 80, 36);
    r(B, -38, -54, 76, 32);
    r(L, -36, -54, 60, 8);
    r('#5a4a3a', -36, -28, 72, 6);
    for (let k = 0; k < 4; k++) r(D, -12 + k * 8, -46, 2, 12);
    // Bun kho tren lung va bung, kho duoi nang
    p.dither(X(-34), Y(-52), Wd(64), Hd(4), '#3a3a34', 3);
    p.dither(X(-34), Y(-30), Wd(66), Hd(4), '#6a5a42', 3);
    // tail with a tuft
    r(D, -44, -52, 4, 20 + tw);
    r('#1a1a1a', -46, -34 + tw, 6, 6);
    // head lowered when grazing or goring, big swept horns, ears, a nose ring rope
    const hy = -60 + head;
    r(O, 32, hy, 22, 24);
    r(B, 34, hy + 2, 18, 20);
    r(L, 34, hy + 2, 18, 4);
    r('#8a8a90', 46, hy + 16, 8, 6);
    r('#1a1a1a', 50, hy + 18, 2, 2);
    r('#1a1008', 42, hy + 8, 2, 2);
    r('#f0f0e8', 41, hy + 7, 1, 1); // tia sang trong mat
    r(D, 28, hy + 6, 6, 4);
    r('#6a5a4a', 29, hy + 7, 3, 2); // trong tai
    const horn = '#d8ccb0';
    const hornD = '#a89878';
    r(horn, 26, hy - 2, 30, 4);
    r(horn, 20, hy - 6, 8, 4);
    r(horn, 16, hy - 12, 6, 6);
    r(hornD, 26, hy, 30, 2);
    r(hornD, 14, hy - 14, 4, 4);
    r(hornD, 24, hy - 2, 2, 4); // van sung
    r(hornD, 34, hy - 2, 2, 4);
    r(hornD, 44, hy - 2, 2, 4);
    r('#c8a050', 52, hy + 20, 2, 8);
    if (kid) {
      // a white egret perched on the rump, now and then pecking at a fly
      const pk = peck ? 2 : 0;
      r('#e8e8e0', -32, -66, 10, 8);
      r('#ece4d2', -30, -66, 6, 4);
      r('#e8e8e0', -24, -74 + pk, 4, 8);
      r('#ece4d2', -24, -78 + pk, 6, 4);
      r('#e8c030', -18, -76 + pk, 6, 2);
      r('#2a2a2a', -30, -58, 2, 4);
      r('#2a2a2a', -26, -58, 2, 4);
      // a child sitting astride, playing a sáo trúc
      r(O, -6, -74, 14, 20);
      r('#e8e0d0', -4, -72, 10, 16);
      r('#2a2420', -8, -58, 6, 6);
      r('#2a2420', 8, -58, 6, 6);
      r(O, -4, -86, 12, 12);
      r('#d8a878', -2, -84, 8, 10);
      r('#1a1210', -2, -86, 8, 4);
      r('#8a6a34', 6, -78, 14, 2);
    }
    p.px(X(42) + 0.5, Y(hy + 8) + 0.5, '#ece4d2'); // tia sang trong mat trau
    r('#7a7a82', -20, -50, 4, 2); // long roi tren lung
    if (kid) p.px(X(-21) + 0.5, Y(-77 + (peck ? 2 : 0)) + 0.5, '#1a1a1a'); // mat co trang dau lung
    r('#5a5a62', -10, -48, 6, 2); // nep da vai
    r('#3a3a40', 20, -30, 8, 2); // nep da hong
    p.px(X(50) + 0.5, Y(hy + 20) + 0.5, '#8a6a3a'); // khoen mui
    p.px(X(30) + 0.5, Y(hy - 4) + 0.5, '#c8b890'); // chop sung
    if (kid) r('#d8d8d0', -30, -64, 4, 2); // canh co gap
    // Pha 2b: van sung, suon, long duoi, mong sang, bun chan, ruoi tren lung.
    p.zoom(1);
    const BX = (rx: number) => Math.round(X(rx) * Z);
    const BY = (ry: number) => Math.round(Y(ry) * Z);
    for (const rx of [30, 38, 46]) p.rect(BX(rx), BY(hy - 1), 1, 2, '#a89878'); // van sung them
    p.rect(BX(-20), BY(-46), 1, Math.round(12 * Z), D); // suon them
    p.rect(BX(20), BY(-46), 1, Math.round(12 * Z), D);
    p.rect(BX(-45), BY(-32 + tw), 1, 3, '#1a1a1a'); // long duoi them
    p.rect(BX(-46), BY(-30 + tw), 1, 2, '#1a1a1a');
    for (const [lx, d] of [[-30, leg], [-18, -leg], [16, leg], [28, -leg]] as const) {
      p.rect(BX(lx + 2), BY(-3 + d), 1, 1, '#7a7a82'); // mong sang
      p.rect(BX(lx), BY(-8 + d), 2, 1, '#5a4a3a'); // bun chan
    }
    p.rect(BX(-10), BY(-56), 1, 1, '#1a1a1a'); // ruoi tren lung
    p.rect(BX(-9), BY(-57), 1, 1, '#e8e8e0'); // canh ruoi
  });
  blit(ctx, b, x, y, face < 0, 0.875);
}

// ------------------------------------------------------------------ companion dog (body only; head stays live)

export type DogPose = 'lie' | 'sit' | 'stand';

/** The dog's body for one pose; the head (tilt, blink, tongue, hearts, fetch) is drawn live */
// NOTE: the dog body is baked at x2 density: 1 Pix px = 1 world unit (blit scale 1),
// so the old world-unit coords below map 1:1 into the bake and keep the fixed sizes
// (lie 40x14, sit 28x22, stand 34x24 world) with twice the pixel detail.
export function drawDogBody(ctx: Ctx, x: number, y: number, face: number, pose: DogPose, opt: { breathe?: number; dazed?: boolean; wag?: number; legA?: number; shakeX?: number; bob?: number }) {
  const wag = opt.wag ?? 0;
  if (pose === 'lie') {
    const breathe = opt.breathe ?? 0;
    // Bake 40x14 o mat do x2 (truoc 20x7): giu 40x14 world, them long, ngon chan, chom duoi
    const b = bake(`dog|lie|${breathe}|${opt.dazed ? 1 : 0}`, 40, 14, 20, 12, (p) => {
      const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(20 + rx, 12 + ry, w, h, c);
      r('#3a2410', -14, -10 + breathe, 28, 10 - breathe);
      r('#c8913c', -12, -8 + breathe, 24, 6 - breathe);
      r('#e8c07a', -10, -4, 12, 2);
      r('#3a2410', 8, -12, 12, 10);
      r('#c8913c', 10, -12, 8, 8);
      r('#e8c07a', 16, -8, 4, 4);
      r('#1a1008', 18, -8, 2, 2);
      r('#8a5a24', 8, -12, 4, 4);
      r('#c8913c', -18, -6, 6, 4);
      p.dither(8, 4 + breathe, 24, 3, '#8a5a24', 3); // long vang tren lung
      p.px(35, 10, '#1a1008'); // ngon chan truoc gap lai
      p.px(37, 10, '#1a1008');
      p.px(2, 7, '#e8c07a'); // chom long duoi
      p.px(3, 8, '#e8c07a');
      p.px(12, 4 + breathe, '#e8c07a'); // vet long sang tren vai
      p.px(14, 5 + breathe, '#e8c07a');
      p.px(39, 5, '#1a1008'); // mui den o chop mom
      p.px(37, 7, '#8a5a24'); // mep mieng
      p.px(29, 1, '#c86a5a'); // trong tai
      p.rect(28, 8, 10, 1, '#a8322a'); // vong co do luc nam
      p.px(33, 9, '#ffd24a'); // chuong nho tren vong co
      p.px(8, 10, '#1a1008'); // ngon chan sau gap lai
      p.px(12, 10, '#8a5a24'); // nep bung
    });
    blit(ctx, b, x, y, face < 0, 1);
    return;
  }
  if (pose === 'sit') {
    // Bake 28x22 o mat do x2 (truoc 14x11): giu 28x22 world, them long nguc, ngon chan, duoi
    const b = bake(`dog|sit|${wag}`, 28, 22, 14, 20, (p) => {
      const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(14 + rx, 20 + ry, w, h, c);
      r('#3a2410', -10, -8, 14, 8);
      r('#c8913c', -8, -8, 10, 6);
      r('#8a5a24', 4, -10, 4, 10);
      r('#8a5a24', 8, -10, 4, 10);
      r('#3a2410', -8, -20, 18, 14);
      r('#c8913c', -6, -20, 14, 12);
      r('#e8c07a', 2, -18, 6, 8);
      r('#c8913c', -14, -4 + wag * 2, 6, 2); // tail sweeping the dust
      p.dither(6, 0, 14, 4, '#8a5a24', 3); // long nguc
      p.px(16, 18, '#1a1008'); // ngon chan truoc
      p.px(20, 18, '#1a1008');
      p.px(0, 15 + wag * 2, '#e8c07a'); // chom long duoi
      p.px(1, 16 + wag * 2, '#e8c07a');
      p.px(10, 2, '#e8c07a'); // vet long sang tren nguc
      p.px(12, 3, '#e8c07a');
      p.px(5, 14, '#8a5a24'); // nep dui sau
      p.px(19, 19, '#1a1008'); // dem chan truoc
      p.px(23, 19, '#1a1008');
    });
    blit(ctx, b, x, y, face < 0, 1);
    return;
  }
  const legA = opt.legA ?? 0;
  const shakeX = opt.shakeX ?? 0;
  const bob = opt.bob ?? 0;
  // Bake 34x24 o mat do x2 (truoc 17x12): giu 34x24 world, them song lung, ngon chan, chom duoi
  const b = bake(`dog|stand|${legA}|${shakeX}|${bob}|${wag}`, 34, 24, 18, 22, (p) => {
    const r = (c: string, rx: number, ry: number, w: number, h: number) => p.rect(18 + rx, 22 + ry, w, h, c);
    r('#3a2410', -10 + legA, -6, 4, 6);
    r('#3a2410', 6 - legA, -6, 4, 6);
    r('#8a5a24', -8 - legA, -6, 4, 6);
    r('#8a5a24', 8 + legA, -6, 4, 6);
    r('#3a2410', -12 + shakeX, -16 + bob, 24, 12);
    r('#c8913c', -10 + shakeX, -16 + bob, 20, 10);
    r('#e8c07a', -8 + shakeX, -10 + bob, 16, 2);
    r('#e8c07a', -10 + shakeX, -16 + bob, 14, 2);
    r('#c8913c', -16, -20 + bob + wag * 2, 4, 6);
    r('#e8c07a', -18, -22 + bob + wag * 2, 4, 4);
    p.dither(8, 6 + bob, 20, 3, '#8a5a24', 3); // long doc song lung
    p.px(8 + legA, 20, '#1a1008'); // ngon chan
    p.px(24 - legA, 20, '#1a1008');
    p.px(10 - legA, 20, '#1a1008');
    p.px(26 + legA, 20, '#1a1008');
    p.px(0, 0 + bob + wag * 2, '#e8c07a'); // chom long duoi
    p.px(1, 1 + bob + wag * 2, '#e8c07a');
    p.px(14 + shakeX, 6 + bob, '#e8c07a'); // vet long sang tren hong
    p.px(9 + legA, 17, '#8a5a24'); // soc chan truoc
    p.px(25 - legA, 17, '#8a5a24');
    p.px(9 + legA, 21, '#1a1008'); // dem chan
    p.px(25 - legA, 21, '#1a1008');
    p.px(12 + shakeX, 16 + bob, '#8a5a24'); // nep bung
  });
  blit(ctx, b, x, y, face < 0, 1);
}

// ------------------------------------------------------------------ leaping fish (baked; was live fillRect in wildlife.ts)

/** Ca nhay khoi mat nuoc: lung bac, bung sang, duoi vay theo khung (0 len / 1 xuong) */
export function drawLeapFish(ctx: Ctx, x: number, y: number, face: number, frame: number) {
  const b = bake(`leapfish|${frame}`, 16, 10, 8, 6, (p) => {
    p.zoom(2);
    p.ball(4, 2, 3, 1.6, '#c8d8d8'); // than bac
    p.rect(2, 1, 5, 1, '#7a9a9a'); // lung xam
    p.rect(3, 3, 4, 1, '#e8f0f0'); // bung sang
    if (frame === 0) p.rect(0, 0, 2, 3, '#9ab0b0'); // duoi vat len
    else p.rect(0, 2, 2, 3, '#9ab0b0'); // duoi dap xuong
    p.fx(6, 2, 1, 1, '#141a1a'); // mat
    p.px(6.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(4.5, 1.5, '#e8f0f0'); // vay lung
    p.px(2.5, 3.5, '#9ab0b0'); // vay bung
    p.px(3.5, 2.5, '#d8e0e0'); // vay giua
    p.px(5.5, 0.5, '#7a9a9a'); // vay lung
    p.px(1.5, 2.5, '#9ab0b0'); // vay nguc
    p.px(5.5, 2.5, '#5a7a7a'); // khe mang
    p.px(0.5, 1.5, '#7a9a9a'); // khia vay duoi
    p.px(0.5, 2.5, '#7a9a9a');
    p.fx(7.5, 0.5, 1, 1, '#d8f4f8'); // giot nuoc ban khoi vay
    p.fx(1.5, 4.5, 1, 1, '#d8f4f8'); // giot nuoc duoi bung
  });
  blit(ctx, b, x, y, face < 0, 1);
}

export function drawGrasshopper(ctx: Ctx, x: number, y: number, hop: boolean) {
  const b = bake(`grasshopper|${hop ? 1 : 0}`, 28, 24, 14, 22, (p) => {
    p.zoom(2);
    // cào cào xanh: thân dài, chân sau to nhảy cao, râu dài
    p.line(7, 6, 7, 10, '#4a8a2a', 2);
    p.ball(7, 4, 2, 2, '#3a6a1e');
    p.fx(6, 3, 1, 1, '#141008');
    p.line(6, 3, 4, 1, '#2a4a14', 1);
    p.line(8, 3, 10, 1, '#2a4a14', 1);
    p.line(5, 8, 2, hop ? 4 : 11, '#3a6a1e', 1);
    p.line(9, 8, 12, hop ? 4 : 11, '#3a6a1e', 1);
    p.line(7, 8, 7, 11, '#5a9a3a', 1);
    p.px(6, 5, '#7ac85a');
    p.px(8, 6, '#7ac85a');
    p.px(6.5, 3.5, '#ece4d2'); // tia sang trong mat
    p.px(7.5, 7.5, '#6ab84a'); // khop chan sau
    p.px(5.5, 5.5, '#8ad86a'); // soc lung
    p.px(6.5, 5.5, '#5a9a3a'); // soc bung
    p.px(8.5, 4.5, '#7ac85a'); // ma
    p.px(4.5, 9.5, '#3a6a1e'); // gai chan giua trai
    p.px(9.5, 9.5, '#3a6a1e'); // gai chan giua phai
  });
  blit(ctx, b, x, y - (hop ? 3 : 0), false, 1);
}

export function drawLadybug(ctx: Ctx, x: number, y: number, crawl: boolean) {
  const b = bake(`ladybug|${crawl ? 1 : 0}`, 24, 20, 12, 18, (p) => {
    p.zoom(2);
    // bọ cánh cam: mai đỏ tròn bóng, chấm đen 7 nốt, đầu đen, chân nhỏ
    p.ellipse(6, 5, 5, 4, '#e84a3a');
    p.ellipse(6, 4, 4, 3, '#f05a4a');
    p.px(6, 2, '#f08a7a');
    p.px(4, 4, '#141008');
    p.px(8, 4, '#141008');
    p.px(6, 5, '#141008');
    p.px(4, 7, '#141008');
    p.px(8, 7, '#141008');
    p.line(6, 1, 6, 9, '#141008', 1);
    p.ball(6, 1, 1, 1, '#141008');
    p.line(2, 7, 1, crawl ? 9 : 8, '#141008', 1);
    p.line(10, 7, 11, crawl ? 9 : 8, '#141008', 1);
    p.px(6.5, 2.5, '#ece4d2'); // vet sang tren mai
    p.px(5.5, 0.5, '#141008'); // rau trai
    p.px(6.5, 0.5, '#141008'); // rau phai
    p.px(9.5, 6.5, '#141008'); // cham mai duoi
    p.px(4.5, 5.5, '#141008'); // cham nho trai
    p.px(7.5, 6.5, '#141008'); // cham nho phai
    p.px(6.5, 8.5, '#c82a1e'); // mep mai
    p.px(5.5, 1.5, '#f08a7a'); // vet sang mai
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawTokay(ctx: Ctx, x: number, y: number, call: boolean) {
  const b = bake('tokay|' + (call ? 1 : 0), 28, 24, 14, 22, (p) => {
    p.zoom(2);
    // tac ke: da xam cam co dom den, dau to mat lo, chan co ngon dinh, duoi dai
    p.line(7, 4, 7, 10, '#8a7a5a', 2);
    p.ball(7, 3, 2, 2, '#a89878');
    p.fx(5, 2, 1, 1, '#141008');
    p.fx(9, 2, 1, 1, '#141008');
    p.px(6, 4, '#3a2a1a');
    p.px(8, 4, '#3a2a1a');
    p.px(7, 5, '#3a2a1a');
    // chan bam vach
    p.line(5, 6, 2, 8, '#8a7a5a', 1);
    p.line(9, 6, 12, 8, '#8a7a5a', 1);
    p.line(5, 9, 3, 11, '#8a7a5a', 1);
    p.line(9, 9, 11, 11, '#8a7a5a', 1);
    // duoi dai cuon xuong
    p.line(7, 10, 7, 11, '#a89878', 1);
    p.px(6, 7, '#c8b890');
    p.px(8, 8, '#c8b890');
    if (call) {
      p.fx(7, 0, 1, 1, '#ffd27a');
    }
    p.px(5.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(7.5, 6.5, '#d8c8a0'); // dom bung
    p.px(6.5, 9.5, '#c8b890'); // van duoi
    p.px(6.5, 2.5, '#a89878'); // ma
    p.px(6.5, 7.5, '#3a2a1a'); // dom lung
    p.px(7.5, 3.5, '#c8b890'); // cam
    p.px(3.5, 9.5, '#8a7a5a'); // ngon chan
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawKienVang(ctx: Ctx, x: number, y: number, crawl: boolean) {
  const b = bake('kienvang|' + (crawl ? 1 : 0), 24, 20, 12, 18, (p) => {
    p.zoom(2);
    // kien vang: than 3 dot nau vang, dau to co ham, 6 chan khoe, rau dai cong ve truoc
    p.ball(4, 5, 2, 2, '#c89028');
    p.ball(7, 5, 2, 2, '#e8a838');
    p.ball(10, 5, 2, 2, '#f0c858');
    p.fx(10, 4, 1, 1, '#141008');
    p.line(11, 4, 13, 2, '#8a5a1a', 1);
    p.line(10, 3, 11, 1, '#8a5a1a', 1);
    p.line(11, 5, 13, 6, '#8a5a1a', 1);
    p.line(4, 7, 2, 9, '#a87820', 1);
    p.line(7, 7, 6, 9, '#a87820', 1);
    p.line(7, 3, 6, 1, '#a87820', 1);
    p.line(4, 3, 2, 1, '#a87820', 1);
    if (crawl) {
      p.px(3, 4, '#f0d878');
      p.px(8, 4, '#f0d878');
    }
    p.px(10.5, 4.5, '#ece4d2'); // tia sang trong mat
    p.px(7.5, 5.5, '#d89a28'); // khop bung
    p.px(4.5, 4.5, '#e8b848'); // long to nguc
    p.px(5.5, 4.5, '#e8a838'); // eo
    p.px(8.5, 5.5, '#f0c858'); // dot bung
    p.px(11.5, 5.5, '#8a5a1a'); // ham
    p.px(2.5, 6.5, '#a87820'); // gai chan
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawDungBeetle(ctx: Ctx, x: number, y: number, crawl: boolean) {
  const b = bake(`dungbeetle|${crawl ? 1 : 0}`, 24, 20, 12, 18, (p) => {
    p.zoom(2);
    // bo hung: mai den bong tron nhu hat dau, chan khoe dao dat, sung nho
    p.ellipse(6, 5, 5, 4, '#1a1410');
    p.ellipse(6, 4, 4, 3, '#2a2218');
    p.px(5, 3, '#4a4030');
    p.px(7, 3, '#4a4030');
    p.line(6, 1, 6, 0, '#1a1410', 1);
    p.px(5, 0, '#1a1410');
    p.px(7, 0, '#1a1410');
    p.line(2, 7, 1, crawl ? 9 : 8, '#1a1410', 1);
    p.line(10, 7, 11, crawl ? 9 : 8, '#1a1410', 1);
    p.line(3, 8, 2, 9, '#1a1410', 1);
    p.line(9, 8, 10, 9, '#1a1410', 1);
    p.px(5.5, 3.5, '#ece4d2'); // vet sang mai
    p.px(6.5, 6.5, '#3a3020'); // ranh mai
    p.px(4.5, 8.5, '#1a1410'); // gai chan
    p.px(4.5, 4.5, '#2a2218'); // ranh mai trai
    p.px(7.5, 5.5, '#2a2218'); // ranh mai phai
    p.px(6.5, 1.5, '#4a4030'); // dau
    p.px(3.5, 8.5, '#1a1410'); // gai chan sau
  });
  blit(ctx, b, x, y, false, 1);
}

export function drawMantis(ctx: Ctx, x: number, y: number, hop: boolean) {
  const b = bake('mantis|' + (hop ? 1 : 0), 28, 28, 14, 26, (p) => {
    p.zoom(2);
    // bọ ngựa xanh: đầu tam giác mắt to, hai càng trước gập như lưỡi hái, thân dài
    p.line(7, 5, 7, 12, '#4a8a2a', 2);
    p.ball(7, 3, 2, 2, '#3a6a1e');
    p.fx(5, 2, 1, 1, '#141008');
    p.fx(9, 2, 1, 1, '#141008');
    p.line(6, 2, 5, 0, '#2a4a14', 1);
    p.line(8, 2, 9, 0, '#2a4a14', 1);
    // hai càng trước gập như lưỡi hái
    p.line(5, 6, 2, hop ? 2 : 5, '#3a6a1e', 1);
    p.line(9, 6, 12, hop ? 2 : 5, '#3a6a1e', 1);
    p.px(2, hop ? 2 : 5, '#5a9a3a');
    p.px(12, hop ? 2 : 5, '#5a9a3a');
    // chân sau
    p.line(5, 9, 3, 12, '#3a6a1e', 1);
    p.line(9, 9, 11, 12, '#3a6a1e', 1);
    p.px(6, 6, '#7ac85a');
    p.px(8, 7, '#7ac85a');
    p.px(5.5, 2.5, '#ece4d2'); // tia sang trong mat
    p.px(7.5, 10.5, '#5a9a3a'); // dot bung
    p.px(2.5, (hop ? 2 : 5) + 0.5, '#8ad86a'); // gai cang trai
    p.px(6.5, 4.5, '#5a9a3a'); // nguc
    p.px(7.5, 9.5, '#6ab84a'); // dot bung
    p.px(4.5, 5.5, '#5a9a3a'); // gai cang
    p.px(10.5, 10.5, '#3a6a1e'); // gai chan sau
  });
  blit(ctx, b, x, y - (hop ? 2 : 0), false, 1);
}

