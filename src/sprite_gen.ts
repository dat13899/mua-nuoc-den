// Character sprite sheets drawn in code for Mùa Nước Đen: the river folk you play and the Người Chìm.
// Every frame is painted into a small pixel buffer, then finished with a top-left rim light, a soft
// underside shade and a coloured dark outline (selout), so flat shapes read as lit, rounded figures.
// Emissive bits (eyes, drips, embers) go through `fx` and skip the outline.

import type { SpriteSheetMeta } from './assets';
import { OperatorId, ZombieType } from './types';
import { DELTA_PALETTE } from './palette';
import { Pix, shade, val } from './sprite_kit';

type Plot = (x: number, y: number, w: number, h: number, c: string) => void;

// ------------------------------------------------------------------ pixel kit

function makeSheet(fw: number, fh: number, cols: number, rows: number, draw: (g: Pix, f: number, row: number) => void): SpriteSheetMeta {
  const canvas = document.createElement('canvas');
  canvas.width = fw * cols;
  canvas.height = fh * rows;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    for (let row = 0; row < rows; row++)
      for (let f = 0; f < cols; f++) {
        const g = new Pix(fw, fh);
        draw(g, f, row);
        g.finish();
        ctx.putImageData(new ImageData(new Uint8ClampedArray(g.buf.buffer as ArrayBuffer), fw, fh), f * fw, row * fh);
      }
  }
  const tints: SpriteSheetMeta['tints'] = {};
  for (const [k, c] of [
    ['white', '#fff6e0'],
    ['ice', '#8fe8f4'],
    ['fire', '#ff8a3a'],
    ['mud', '#5e4222'],
    ['blood', '#3e4a26'],
    ['soot', '#16120e'],
  ] as const) {
    const t = document.createElement('canvas');
    t.width = canvas.width;
    t.height = canvas.height;
    const tctx = t.getContext('2d');
    if (!tctx) continue;
    tctx.drawImage(canvas, 0, 0);
    tctx.globalCompositeOperation = 'source-in';
    tctx.fillStyle = c;
    tctx.fillRect(0, 0, t.width, t.height);
    tints[k] = t;
  }
  return { img: canvas, frameW: fw, frameH: fh, cols, rows, tints };
}

// ------------------------------------------------------------------ river folk (player operators)

interface FolkStyle {
  shirt: string;
  pants: string;
  skin: string;
  hat: 'NON_LA' | 'BANDANA' | 'TURBAN' | 'HOOD';
  hatColor: string;
}

const FOLK: Record<OperatorId, FolkStyle> = {
  VANGUARD: { shirt: '#2fa89a', pants: '#26221e', skin: '#c98e5c', hat: 'NON_LA', hatColor: '#e2cf96' },
  TECHNICIAN: { shirt: '#86643e', pants: '#2a2620', skin: '#d29a68', hat: 'BANDANA', hatColor: '#3a6a5a' },
  PYRO: { shirt: '#8e322b', pants: '#26221e', skin: '#e0ad80', hat: 'TURBAN', hatColor: '#c9443a' },
  PHANTOM: { shirt: '#2e2c36', pants: '#18171c', skin: '#c99468', hat: 'HOOD', hatColor: '#363440' },
};

/**
 * Folk frame size and where the front hand / neck sit (sheet pixels). Villager scale: about
 * 22 pixels from hat to heel. player.ts mounts the weapon at the hand and the scarf at the neck.
 */
export const FOLK_FRAME = { w: 40, h: 52, handX: 11, handY: 26, neckY: 18 };
const CX = 18;
const FOOT = 46;
const HAIR = DELTA_PALETTE.hair;
const KHAN_L = DELTA_PALETTE.khanLight;
const KHAN_D = DELTA_PALETTE.khanDark;

interface Pose {
  a: number;
  aLift: number;
  b: number;
  bLift: number;
  bob: number;
  swing: number;
  blink: boolean;
  flap: number;
  dash: boolean;
  /** Body shifted back (recoil) or forward */
  lean?: number;
  hurt?: boolean;
}

function drawFolk(g: Pix, s: FolkStyle, p: Pose) {
  // Ve o 40x52 sheet px (x2 mat do so voi 20x26 cu): 1 sheet px = 1 world unit nen
  // nhan vat giu dung 52 world cao, chi them chi tiet that (mat, ao, khan, giay...).
  const cx = CX + (p.lean ?? 0);
  const skin = val(s.skin);
  const skinD = shade(skin, 0.78);
  const shirtD = shade(s.shirt, 0.7);
  const shirtL = shade(s.shirt, 1.22);
  const by = 20 + p.bob; // vai
  const hy = by - 12; // dinh dau

  if (s.hat === 'TURBAN') {
    // Bim toc dai sau lung, duoi bim dung dua theo buoc chan
    for (let i = 0; i < 12; i++) g.px(cx - 6 - (i > 6 ? p.flap : 0), hy + 8 + i, i % 2 ? HAIR : '#2e241c');
    g.px(cx - 6 - (p.flap > 0 ? 1 : 0), hy + 20, '#c9443a'); // day buoc bim do
  }
  if (s.hat === 'HOOD') g.rect(cx - 8 - p.flap, by, 6, 12 - p.flap, shade(s.hatColor, 0.8)); // ao choang

  // Quan den ong rong va chan tran di dep
  const leg = (dx: number, lift: number, back: boolean) => {
    const x = cx - 4 + dx + (back ? -2 : 2);
    const top = by + 12;
    const bot = FOOT - lift;
    const c = back ? shade(s.pants, 0.78) : val(s.pants);
    g.rect(x, top, 6, bot - top, c);
    if (!back) g.px(x + 2, top + 2, shade(s.pants, 1.6)); // nep gap ong quan
    if (!back) g.px(x + 2, top + 6, shade(s.pants, 0.85));
    if (!back) g.px(x + 3, top + 4, shade(s.pants, 0.8)); // nep gap goi
    g.rect(x, bot - 4, 6, 2, back ? shade(s.pants, 1.1) : shade(s.pants, 1.9)); // gau quan xan
    if (!back) g.px(x + 4, bot - 3, shade(s.pants, 1.4)); // soi chi so
    g.rect(x, bot, 6, 2, back ? shade(skin, 0.62) : skinD); // ban chan
    g.px(x + 1, bot, '#3a2a1a'); // quai dep
    g.px(x + 3, bot, '#3a2a1a'); // quai dep giua
    g.px(x + 4, bot, '#3a2a1a');
    if (!back) g.px(x + 2, bot + 1, skin); // ngon chan
  };
  leg(p.b, p.bLift, true);
  g.rect(cx - 8 + p.swing, by + 2, 4, 8, shirtD); // tay sau
  g.rect(cx - 8 + p.swing, by + 10, 4, 2, skinD);
  g.px(cx - 7 + p.swing, by + 9, shirtL); // co tay ao sau
  leg(p.a, p.aLift, false);

  // Ao ba ba: co tim, cuc, hai tui co nap, mieng va cham, that lung
  for (let r = 0; r < 14; r++) {
    const flare = r >= 10 ? 2 : 0;
    const x0 = cx - 6 - flare;
    const wd = 12 + flare * 2;
    g.rect(x0, by + r, wd, 1, s.shirt);
    g.px(x0, by + r, shirtL);
    g.rect(x0 + wd - 4, by + r, 4, 1, shirtD);
    if (r % 2 === 0) g.px(x0 + 3, by + r, shirtL); // duong det vai
  }
  g.rect(cx + 2, by + 2, 2, 12, shirtD); // nep ao
  // Day deo sung cheo qua vai, ve truoc khi ve cuc de cuc de len tren day
  g.line(cx + 5, by + 1, cx - 5, by + 13, '#3a2a1a');
  g.px(cx + 2, by + 4, '#e8dfc8'); // cuc
  g.px(cx + 2, by + 8, '#e8dfc8');
  g.px(cx + 2, by + 12, '#e8dfc8');
  // Co ao tim: hai mep co cheo xuong nep
  g.px(cx - 2, by, shirtD);
  g.px(cx - 1, by + 1, shirtD);
  g.px(cx + 3, by, shirtD);
  g.px(cx + 4, by + 1, shirtD);
  // Hai tui co nap, tui gan sang hon
  g.rect(cx - 4, by + 8, 4, 2, shirtD);
  g.px(cx - 4, by + 8, shirtL);
  g.rect(cx + 4, by + 8, 4, 2, shirtD);
  g.px(cx + 4, by + 8, shirtL);
  g.px(cx - 3, by + 10, shirtD); // chi may mieng tui
  g.px(cx + 5, by + 10, shirtD);
  // Mieng va bang vai khac, moi nguoi mot cho
  const patchY = by + 2 + (s.shirt.charCodeAt(2) % 3) * 2;
  g.rect(cx - 2, patchY, 2, 2, shade(s.pants, 1.8));
  g.px(cx - 1, patchY, shade(s.pants, 1.5));
  // That lung do gach that nut ben hong, duoi day dung dua
  g.rect(cx - 6, by + 12, 14, 2, DELTA_PALETTE.brick);
  g.px(cx - 6, by + 12, '#b0503a');
  g.rect(cx + 1, by + 12, 2, 2, '#e8c050'); // khoa that lung
  g.rect(cx - 8 - p.flap, by + 14, 2, 4, DELTA_PALETTE.brick);
  g.rect(cx - 8 - p.flap, by + 18, 2, 1, '#b0503a');
  g.px(cx - 4, by + 6, shirtD); // nep gap tren ao
  g.px(cx - 5, by + 3, shirtD); // duong may vai

  // Khan ran that o co: o caro hai hang, nut that va duoi khan
  for (let i = 0; i < 12; i++) {
    g.px(cx - 6 + i, by - 2, (i + p.flap) % 2 ? KHAN_L : KHAN_D);
    g.px(cx - 6 + i, by - 1, (i + 1 + p.flap) % 2 ? KHAN_L : KHAN_D);
  }
  g.rect(cx + 6, by - 2, 2, 2, KHAN_D); // nut that
  g.px(cx + 6 + p.flap, by, KHAN_L);
  g.px(cx + 6 + p.flap, by + 1, KHAN_L);

  // Dau: mat nhin sang phai, mat, long may, mui, mieng, tai, toc mai
  g.rect(cx - 4, hy, 10, 10, skin);
  g.rect(cx - 4, hy, 4, 8, HAIR); // toc sau gay
  g.rect(cx - 2, hy, 6, 2, HAIR); // mai truoc
  g.px(cx - 4, hy + 8, HAIR); // toc mai
  g.px(cx + 2, hy + 2, HAIR); // soi toc ru tran
  g.rect(cx - 4, hy + 4, 2, 3, skinD); // tai
  g.px(cx - 3, hy + 5, shade(skin, 0.6)); // trong tai
  g.px(cx + 1, hy + 3, HAIR); // long may
  g.px(cx + 2, hy + 3, HAIR);
  g.px(cx + 3, hy + 3, HAIR);
  g.px(cx + 4, hy + 2, skinD); // nep nhan tran
  g.rect(cx + 2, hy + 4, 2, 2, p.blink || p.hurt ? skinD : '#16100c'); // mat
  if (!p.blink && !p.hurt) g.fx(cx + 2, hy + 4, 1, 1, '#f4ecd8'); // anh mat
  g.rect(cx + 6, hy + 4, 2, 2, skin); // mui
  g.px(cx + 7, hy + 6, skinD);
  g.px(cx + 4, hy + 6, shade(skin, 1.12)); // go ma
  if (p.hurt) {
    g.rect(cx + 4, hy + 6, 2, 2, '#5a1a14'); // vet bam
    g.px(cx + 2, hy + 2, '#16100c');
  }
  g.rect(cx - 2, hy + 8, 8, 2, skinD); // cam va co
  g.rect(cx + 2, hy + 8, 3, 1, p.hurt ? '#5a1a14' : '#7a2a20'); // mieng (ve sau cam de khoi bi cam che)
  g.px(cx + 7, hy + 5, '#3a2418'); // lo mui
  g.px(cx + 3, hy + 9, shade(skin, 0.85)); // moi duoi

  switch (s.hat) {
    case 'NON_LA': {
      // Non la: 5 lop nan tre, vanh rong, day deo cam — G1 P2: moi hang rong
      // dan 1-2px (khong nhay 4px/2 hang) de het jaggy goc L (pxl lint 6 diem).
      const hw = [0, 1, 2, 3, 5, 6, 8, 9, 10, 10];
      for (let i = 0; i < 10; i++) {
        const y = hy - 6 + i;
        const x0 = cx - hw[i];
        const wd = hw[i] * 2 + 2;
        g.rect(x0, y, wd, 1, shade(s.hatColor, i % 2 ? 0.93 : 1));
        g.rect(x0, y, Math.ceil(wd * 0.35), 1, shade(s.hatColor, 1.1));
        g.rect(x0 + wd - Math.ceil(wd * 0.3), y, Math.ceil(wd * 0.3), 1, shade(s.hatColor, 0.74));
      }
      g.rect(cx - 11, hy + 3, 22, 1, '#7c6438'); // mep vanh
      g.px(cx - 2, hy + 3, '#a8845a'); // nan tre vanh
      g.px(cx + 2, hy + 3, '#a8845a');
      g.px(cx - 10, hy + 4, '#7c6438'); // day deo cam
      g.px(cx - 10, hy + 6, '#7c6438');
      g.px(cx - 10, hy + 8, '#7c6438');
      break;
    }
    case 'BANDANA':
      g.rect(cx - 4, hy - 2, 10, 4, s.hatColor);
      g.px(cx - 3, hy + 1, shade(s.hatColor, 1.25)); // nep gap khan
      g.px(cx - 6, hy, shade(s.hatColor, 0.8)); // nut that sau gay
      g.px(cx - 8 - p.flap, hy + 2, shade(s.hatColor, 0.8)); // duoi khan
      g.rect(cx, hy - 2, 6, 2, '#8a6a3a'); // kinh bao ho tren tran
      g.px(cx + 1, hy - 2, '#9ad0e0');
      g.px(cx + 4, hy - 2, '#9ad0e0');
      g.px(cx + 3, hy - 2, '#8a6a3a');
      break;
    case 'TURBAN':
      g.rect(cx - 6, hy - 4, 14, 6, s.hatColor);
      g.px(cx - 2, hy - 3, shade(s.hatColor, 0.72)); // nep khan
      g.px(cx + 2, hy - 2, shade(s.hatColor, 0.72));
      g.px(cx + 5, hy - 3, shade(s.hatColor, 0.72));
      g.rect(cx - 4, hy - 4, 10, 2, shade(s.hatColor, 1.25));
      g.fx(cx + 2, hy - 3, 2, 2, '#e8c040'); // hat cuom tren khan
      break;
    case 'HOOD':
      g.rect(cx - 2, hy - 4, 4, 2, s.hatColor); // chop mu
      g.rect(cx - 6, hy - 2, 14, 4, s.hatColor);
      g.rect(cx - 6, hy + 2, 6, 10, s.hatColor);
      g.rect(cx, hy + 2, 6, 4, shade(skin, 0.62));
      g.rect(cx, hy + 6, 8, 4, '#22202a'); // mat na
      g.fx(cx + 2, hy + 4, 2, 2, '#b8f0c4');
      break;
  }

  // Tay truoc dua ra cam sung: tay ao, co tay, ban tay co ngon
  if (p.dash) {
    g.rect(cx - 2, by + 2, 4, 8, s.shirt);
    g.rect(cx - 4, by + 10, 4, 2, skin);
  } else {
    g.rect(cx + 2, by + 2, 4, 6, s.shirt);
    g.rect(cx + 5, by + 6, 6, 3, s.shirt);
    g.rect(cx + 5, by + 8, 6, 2, shirtD); // co tay ao
    g.px(cx + 7, by + 7, shirtD); // nep gap tay ao truoc
    g.rect(cx + 10, by + 6, 4, 4, skin);
    g.px(cx + 13, by + 7, skinD); // ngon tay
    g.px(cx + 13, by + 9, skinD);
    g.px(cx + 10, by + 9, skin); // ngon cai
    g.px(cx + 12, by + 6, skinD); // khop ngon tay
  }
}

/** Portrait data URLs (head and shoulders of the idle frame), filled by buildFolkSheets for the menus and HUD */
export const folkPortraits: Partial<Record<OperatorId, string>> = {};

/**
 * 40x52 frames (x2 density, 1 sheet px = 1 world unit). Row 0: 8-frame walk. Row 1: frames 0-3
 * idle breathing (blink on 3), 4 dash lunge, 5 shooting stance, 6 hit. Feet rest on row 46.
 */
function folkSheet(style: FolkStyle): SpriteSheetMeta {
  return makeSheet(FOLK_FRAME.w, FOLK_FRAME.h, 8, 2, (g, f, row) => {
    if (row === 0) {
      const ph = (f / 8) * Math.PI * 2;
      const s = Math.sin(ph);
      const c = Math.cos(ph);
      drawFolk(g, style, {
        a: Math.round(s * 4),
        aLift: c > 0.4 ? 2 : 0,
        b: Math.round(-s * 4),
        bLift: c < -0.4 ? 2 : 0,
        bob: Math.abs(s) > 0.9 ? 2 : 0,
        swing: Math.round(s * 3),
        blink: false,
        flap: f % 4 < 2 ? 0 : 2,
        dash: false,
      });
    } else if (f === 4) {
      drawFolk(g, style, { a: 6, aLift: 2, b: -6, bLift: 0, bob: 2, swing: -2, blink: false, flap: 2, dash: true });
    } else if (f === 5) {
      // Shooting: braced stance, shoulders kicked back by the recoil
      drawFolk(g, style, { a: 4, aLift: 0, b: -4, bLift: 0, bob: 0, swing: -2, blink: false, flap: 2, dash: false, lean: -2 });
    } else if (f === 6) {
      // Hit: knocked back, wincing
      drawFolk(g, style, { a: -2, aLift: 2, b: -4, bLift: 0, bob: 2, swing: 4, blink: false, flap: 0, dash: false, lean: -2, hurt: true });
    } else {
      const i = f % 4;
      drawFolk(g, style, { a: 2, aLift: 0, b: -2, bLift: 0, bob: i >= 2 ? 2 : 0, swing: 0, blink: f === 3, flap: i % 2 ? 2 : 0, dash: false });
    }
  });
}

export function buildFolkSheets(): Record<OperatorId, SpriteSheetMeta> {
  const sheets = {} as Record<OperatorId, SpriteSheetMeta>;
  for (const id of Object.keys(FOLK) as OperatorId[]) {
    sheets[id] = folkSheet(FOLK[id]);
    const pc = document.createElement('canvas');
    pc.width = 16;
    pc.height = 16;
    const pctx = pc.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#6f9a4a';
      pctx.fillRect(0, 0, 16, 16);
      pctx.drawImage(sheets[id].img, 4, FOLK_FRAME.h, 32, 32, 0, 1, 16, 16);
      folkPortraits[id] = pc.toDataURL();
    }
  }
  return sheets;
}

// ------------------------------------------------------------------ Người Chìm (the drowned)

// Cac tong mau dung chung cua Nguoi Chim lay tu bang mau chuan DELTA_PALETTE (palette.ts).
const F = DELTA_PALETTE.drownedFlesh;
const FL = DELTA_PALETTE.drownedFleshLight;
const FD = DELTA_PALETTE.drownedFleshDark;
const FDD = DELTA_PALETTE.drownedFleshDeep;
const WEED = DELTA_PALETTE.weed;
const WEED_L = DELTA_PALETTE.leaf;
const EYE = DELTA_PALETTE.drownedEye; // pale luminous yellow-green: readable at night, still corpselike
const DRIP = DELTA_PALETTE.drownedDrip;
const MAW = DELTA_PALETTE.drownedMaw;
const HAIR_WET = DELTA_PALETTE.drownedHair;
const HAIR_WET_L = DELTA_PALETTE.drownedHairLight;
const TOOTH = DELTA_PALETTE.tooth;

export interface DrownedOpts {
  w: number;
  h: number;
  torsoW: number;
  torsoH: number;
  legH: number;
  head: number;
  lean: number;
  stride: number;
  reach: number;
  cloth: string;
  bloat?: number;
  belly?: boolean;
  net?: boolean;
  /** Audit5 B#1: silhouette rieng moi loai — cung 1 ham ve nhung dang khac nhau */
  variant?: 'walker' | 'runner' | 'swimmer' | 'grabber' | 'diver' | 'climber' | 'charger' | 'tank' | 'exploder';
}

/** Upright drowned villager, 6-frame shamble: hunched, one arm reaching, rotted clothes, river weed for hair */
export function drawDrowned(g: Pix, o: DrownedOpts, f: number) {
  g.zoom(2);
  const ph = (f / 6) * Math.PI * 2;
  const cx = Math.floor(o.w / 2) - 1;
  const foot = o.h - 3;
  const bob = Math.abs(Math.sin(ph)) > 0.85 ? 1 : 0;
  const hip = foot - o.legH + bob;
  const top = hip - o.torsoH + 1;
  const bloat = o.bloat ?? 0;
  const clothD = shade(o.cloth, 0.68);
  const clothL = shade(o.cloth, 1.2);
  const lw = 3 + (bloat > 2 ? 2 : 0);

  const leg = (back: boolean) => {
    const sgn = back ? -1 : 1;
    const dx = Math.round(Math.sin(ph) * o.stride * sgn);
    const lift = Math.cos(ph) * sgn > 0.5 ? 1 : 0;
    const lx = cx - 2 + dx + (back ? -1 : 1);
    g.rect(lx, hip, lw, foot - hip - lift, back ? FDD : FD);
    const rag = Math.round(o.legH * 0.5);
    g.rect(lx, hip, lw, rag, back ? shade(clothD, 0.8) : clothD);
    g.px(lx + ((f + (back ? 1 : 0)) % lw), hip + rag, clothD);
    g.rect(lx, foot - 1 - lift, lw + 1, 2, back ? shade(FDD, 0.85) : FDD);
    if (!back) g.px(lx + 1.5, hip + 2.5, FDD); // vet nut chay doc chan
  };
  leg(true);

  // Back arm dangles and sways
  const swing = Math.round(Math.sin(ph + 1) * 1.5);
  const shoulderL = cx - (o.torsoW >> 1) + o.lean;
  const armLen = Math.round(o.torsoH * 0.85);
  g.rect(shoulderL - 1 + swing, top + 2, 2 + (bloat > 2 ? 1 : 0), armLen, FDD);
  g.rect(shoulderL - 1 + swing, top + 2 + armLen, 2, 2, shade(FDD, 0.85));

  leg(false);

  // Torso, sheared forward into a hunch, bulging when bloated
  let hemX = 0;
  let hemW = 0;
  for (let r = 0; r < o.torsoH; r++) {
    const shift = Math.round(o.lean * (1 - r / o.torsoH));
    const bulge = bloat ? Math.round(bloat * Math.sin((Math.PI * (r + 1)) / (o.torsoH + 1))) : 0;
    const x0 = cx - (o.torsoW >> 1) + shift - bulge;
    const wd = o.torsoW + bulge * 2;
    const skinRow = r < 2;
    g.rect(x0, top + r, wd, 1, skinRow ? F : o.cloth);
    g.px(x0, top + r, skinRow ? FL : clothL);
    g.rect(x0 + wd - Math.ceil(wd * 0.3), top + r, Math.ceil(wd * 0.3), 1, skinRow ? FD : clothD);
    if (!skinRow && (r * 7 + x0 * 3) % 5 === 0) g.rect(x0 + 2 + (r % 3), top + r, 2, 1, FD); // tears show skin
    if (o.net)
      for (let i = 0; i < wd; i++) {
        const xx = x0 + i;
        if ((xx + r) % 4 === 0 || (xx - r + 400) % 4 === 0) g.px(xx, top + r, '#3a3426');
      }
    hemX = x0;
    hemW = wd;
  }
  // Da rua o mat do 2x: vet nut, vảy bong va mang thit thoi lo ro tren nguc
  g.px(cx - 2.5, top + 2.5, FDD);
  g.px(cx + 1.5, top + 4.5, FDD);
  g.rect(cx - 1.5, top + 3.5, 2, 0.5, shade(FD, 0.85));
  g.px(cx + 2.5, top + 1.5, FL);
  g.px(cx - 0.5, top + 5.5, shade(FDD, 0.9));
  for (let i = 0; i < hemW; i++) if ((i * 3 + f) % 4 === 0) g.rect(hemX + i, top + o.torsoH, 1, 1 + (i % 2), clothD); // hanging threads
  if (o.net)
    for (const [bx, by] of [
      [2, 3],
      [5, 6],
      [1, 8],
    ])
      g.px(cx - 4 + bx, top + by, '#d8d0b8'); // barnacles
  if (o.net) {
    g.px(cx - 2.5, top + 5.5, '#d8d0b8'); // nut luoi rach
    g.px(cx + 3.5, top + 2.5, '#3a3426'); // soi luoi dut
    g.px(cx - 0.5, top + 7.5, '#d8d0b8');
  }
  if (o.belly) {
    const ey = top + Math.round(o.torsoH * 0.6);
    // Audit5 B#1: EXPLODER bung phinh to han (pufferfish) — doc duoc ngay tu xa
    const bellyRx = o.variant === 'exploder' ? (o.torsoW >> 1) + 5 : (o.torsoW >> 1) + bloat - 2;
    const bellyRy = o.variant === 'exploder' ? Math.round(o.torsoH * 0.5) : Math.round(o.torsoH * 0.34);
    g.ellipse(cx + 1, ey, bellyRx, bellyRy, '#b6c47a');
    g.rect(cx - 2, ey + 2, 7, 1, '#8e9c5a');
    g.px(cx - 1, ey - 1, '#6a5a78');
    g.px(cx + 3, ey, '#6a5a78');
    g.fx(cx - 1 + (f % 3), ey - (f % 2), 2, 2, '#eaff9a');
    g.fx(cx + 3, ey + 1 - ((f >> 1) % 2), 1, 1, '#f4ffc0');
    // Mach mau noi tren bung chuong: gan xanh do chay ngang qua lop da cang
    g.px(cx - 1.5, ey + 0.5, '#7a2a3a');
    g.px(cx + 1.5, ey + 1.5, '#7a2a3a');
    g.rect(cx - 0.5, ey - 0.5, 1, 0.5, '#a83a4a');
    g.px(cx + 2.5, ey - 1.5, '#7a2a3a');
  }

  // Head sunk forward between the shoulders
  const hcx = cx + (o.torsoW >> 1) - 1 + o.lean;
  // G1 A122: EXPLODER dau nho han len tren bung (+4) de lo mat (cu bung nuot dau)
  const hcy = top - o.head + 2 - (o.variant === 'exploder' ? 4 : 0);
  g.ellipse(hcx, hcy, o.head, o.head + 0.5, F);
  g.rect(hcx - 1, hcy + o.head - 1, o.head + 1, 2, FD);
  g.rect(hcx + 1, hcy - 1, 3, 2, FDD); // sunken sockets
  g.rect(hcx + o.head - 2, hcy + 1, 3, 2 + (f % 3 === 0 ? 1 : 0), MAW);
  g.px(hcx + o.head - 1, hcy + 1, TOOTH);
  // Wet black hair plastered to the skull, hanging in strands past the shoulders, tangled with river weed
  const crown = hcy - o.head - 1;
  const hw = Math.ceil(o.head * 2) + 1;
  for (let k = 0; k < hw; k++) {
    const x = hcx - o.head - 1 + k;
    const front = k >= hw - 3;
    const len = front ? 2 + ((k + f) % 2) : 3 + ((k * 5 + 3) % 5) + (k < 3 ? 5 : 0);
    const tip = (k + f) % 3 === 0 ? 1 : 0;
    g.rect(x, crown + (front ? 1 : 0), 1, len, k % 3 === 1 ? HAIR_WET_L : HAIR_WET);
    if (!front) g.px(x + tip, crown + len, k % 4 === 2 ? WEED_L : HAIR_WET);
  }
  g.rect(hcx - o.head, crown, hw - 2, 1, HAIR_WET_L); // wet sheen on the crown
  g.px(hcx - o.head + 1, crown + 2, WEED);
  g.px(hcx - o.head + 2, crown + 4, WEED_L);
  g.px(hcx - o.head + 0.5, crown + 2.5, WEED_L); // rong bam ke toc
  g.px(hcx + 0.5, crown + 1.5, HAIR_WET_L); // soi toc uot loe ra
  g.px(hcx - 1.5, crown + 5.5, WEED);
  g.fx(hcx + 1, hcy - 1, 2, 1, EYE);
  g.fx(hcx + 3, hcy - 1, 1, 1, shade(EYE, 0.75));
  g.fx(hcx + 0.5, hcy - 1.5, 1, 0.5, shade(EYE, 0.6)); // quang mat phat sang
  g.fx(hcx + 2.5, hcy - 0.5, 0.5, 0.5, EYE);

  // Front arm reaching for you, clawed fingers twitching
  const ay = top + 3 + (f % 3 === 0 ? 1 : 0) - Math.round(o.lean / 2);
  const ax = hcx - 1;
  const thick = 2 + (bloat > 1 ? 1 : 0);
  g.rect(ax, ay, o.reach, thick, F);
  g.rect(ax, ay + thick - 1, o.reach, 1, FD);
  g.rect(ax + o.reach, ay - 1, 2, thick + 1, FD);
  g.px(ax + o.reach + 2, ay - 1, FDD);
  g.px(ax + o.reach + 2, ay + 1 + (f % 2), FDD);
  g.px(ax + o.reach + 1.5, ay + 0.5, TOOTH); // mong vuot nhon
  g.px(ax + o.reach + 0.5, ay + thick - 0.5, TOOTH);

  // Audit5 B#1: silhouette rieng theo loai (chi dung mau DELTA_PALETTE, khong nhan mau tu do, khong trang tinh).
  // Mau that tham chieu: SWIMMER boi ech dang thap + vay; DIVER gu + bong bong; CLIMBER tay chan dai
  // nhu vuon; GRABBER 1 tay dai han; CHARGER sung trau nuoc + vai u; RUNNER khan bay; TANK giap.
  if (o.variant === 'swimmer') {
    // Vay lung + tay cheo det (ban tay det rong nhu mai cheo)
    g.line(cx - (o.torsoW >> 1) + 1, top + 1, cx - (o.torsoW >> 1) - 2, top - 2, WEED);
    g.line(cx - (o.torsoW >> 1) + 2, top + 1, cx - (o.torsoW >> 1) - 1, top - 3, WEED_L);
    g.rect(ax + o.reach - 1, ay - 1, 4, thick + 2, F);
    g.rect(ax + o.reach - 1, ay + thick + 1, 4, 1, FD);
    g.px(ax + o.reach + 3, ay, TOOTH);
  }
  if (o.variant === 'exploder') {
    // G1 A122: mat to 2x2 #eaff9a (de len mat mac dinh 2x1) + 2 gai nho tren
    // bung — ca noc that co gai; giu bung vang (tin hieu manh nhat nhom).
    g.fx(hcx - 1, hcy - 1, 2, 2, '#eaff9a');
    g.fx(hcx + 2, hcy - 1, 2, 2, '#eaff9a');
    g.fx(hcx + 1, hcy - 1, 1, 2, FDD); // khe toi giua 2 mat (de len mat mac dinh)
    const ey = top + Math.round(o.torsoH * 0.6);
    g.line(cx - 3, ey - 3, cx - 3, ey - 6, TOOTH);
    g.line(cx + 5, ey - 2, cx + 5, ey - 5, TOOTH);
    g.px(cx - 3, ey - 6, TOOTH);
    g.px(cx + 5, ey - 5, TOOTH);
  }
  if (o.variant === 'diver') {
    // Binh hoi tren lung: than binh dung co soc sang doc + van tren dinh
    // + day gap khuc dan toi mieng (G1-04) — phai doc ra binh, khong phai gu toi.
    g.ellipse(cx - 3, top + 2, 3, 4, FDD);
    g.rect(cx - 5, top, 1, 6, FL); // soc sang doc than binh
    g.rect(cx - 4, top - 2, 2, 2, TOOTH); // van binh
    g.px(cx - 3, top - 3, TOOTH);
    g.line(cx - 3, top - 2, hcx - 3, hcy - 2, DRIP); // day hoi (gap khuc)
    g.line(hcx - 3, hcy - 2, hcx - 1, hcy + 1, DRIP);
    // Bong bong TO 2x2, 4-5 bong (cu chi 1px, khong thay o co choi)
    for (let k = 0; k < 4; k++) g.fx(hcx - 2 + k * 2, hcy - 4 - ((f + k * 2) % 4), 2, 2, DRIP);
    g.fx(hcx + 4, hcy - 6 - (f % 3), 2, 2, DRIP);
  }
  if (o.variant === 'climber') {
    // Tay chan dai thoang xuong dat + mong vuot (vuon leo cay)
    g.line(shoulderL - 1 + swing, top + 2 + armLen, shoulderL - 2 + swing, foot - 1, FD, 2);
    g.px(shoulderL - 2 + swing, foot - 1, TOOTH);
    g.px(shoulderL - 1 + swing, foot - 1, TOOTH);
    g.line(ax + 1, ay + 1, ax + 2, foot - 2, F, 2);
    g.px(ax + 2, foot - 2, TOOTH);
  }
  if (o.variant === 'grabber') {
    // Tay truoc dai han, TO them 1px + ban vuot 3 mong cong xuong (G1-04):
    // mong ve trong khung (tay da cham mep sheet) thay vi vuon ra ngoai bi cat.
    g.rect(ax, ay - 1, o.reach, thick + 2, F);
    g.rect(ax, ay + thick + 1, o.reach, 1, FD);
    for (let k = 0; k < 3; k++) g.line(ax + o.reach - 3, ay - 1 + k, ax + o.reach - 1, ay + 1 + k, TOOTH);
    g.rect(shoulderL - 1 + swing, top + 2, 2, 3, FDD);
  }
  if (o.variant === 'charger') {
    // Sung trau dam lay that (Bubalus bubalis): moc ngang ra 2 ben roi cong
    // len thanh nua vong tron, gan nhu cung mat phang voi tran — khong phai gai nhon.
    g.line(hcx - 3, hcy - 1, hcx - 7, hcy - 2, TOOTH);
    g.line(hcx - 7, hcy - 2, hcx - 8, hcy - 5, TOOTH);
    g.line(hcx + 3, hcy - 1, hcx + 7, hcy - 2, TOOTH);
    g.line(hcx + 7, hcy - 2, hcx + 8, hcy - 5, TOOTH);
    g.px(hcx - 8, hcy - 5, TOOTH);
    g.px(hcx + 8, hcy - 5, TOOTH);
    g.ellipse(cx, top + 1, (o.torsoW >> 1) + 1, 2, FDD);
  }
  if (o.variant === 'runner') {
    // Khan rach bay sau gay khi chay — G1-04: dai them 2px + do dam hon (brick)
    g.line(hcx - o.head - 1, hcy - 1, hcx - o.head - 6, hcy - 2 - (f % 2), DELTA_PALETTE.brick);
    g.line(hcx - o.head - 1, hcy, hcx - o.head - 5, hcy + 1, DELTA_PALETTE.brick);
    g.px(hcx - o.head - 6, hcy - 2 - (f % 2), DELTA_PALETTE.brick);
  }
  if (o.variant === 'tank') {
    // Tam giap dong tren nguc + dinh tan
    g.rect(cx - (o.torsoW >> 1) + 1, top + 3, o.torsoW - 1, 2, FDD);
    g.rect(cx - (o.torsoW >> 1) + 1, top + 6, o.torsoW - 1, 2, FDD);
    g.px(cx - 1, top + 3, TOOTH);
    g.px(cx + 2, top + 6, TOOTH);
  }

  // Water running off
  g.fx(hcx - o.head, hcy + ((f * 2) % 7), 1, 1, DRIP);
  g.fx(hemX + 1, top + o.torsoH + 1 + ((f * 3) % 5), 1, 1, DRIP);
}

/**
 * A drowned body dragging itself on all fours (spitter / stalker): hips high at the back, shoulders low,
 * head craned up with hair hanging to the mud. `roots` grows mangrove roots through it instead of skin.
 */
export function drawCrawler(g: Pix, o: { w: number; h: number; body: string; roots?: boolean; bile?: boolean; kind?: 'spitter' | 'stalker' | 'burrower' }, f: number) {
  g.zoom(2);
  const ph = (f / 6) * Math.PI * 2;
  const foot = o.h - 3;
  const step = Math.round(Math.sin(ph) * 2);
  const rise = Math.abs(Math.sin(ph)) > 0.85 ? 1 : 0;
  // Hong/vai nam gon trong khung 1px moi ben de finish() ve duoc outline.
  // G1-04: ha thap lung STALKER 2px de gai dai gap doi khong cham mep tren.
  const drop = o.kind === 'stalker' ? 2 : 0;
  const hipX = Math.round(o.w * 0.3) + 1;
  const hipY = foot - 9 + rise + drop;
  const shX = o.w - Math.round(o.w * 0.32) - 1;
  const shY = foot - 7 - rise + drop;
  const skin = o.roots ? '#5a4a36' : F;
  const limb = o.roots ? '#4a3a2a' : FD;
  const limbFar = o.roots ? '#33281e' : FDD;
  const limbs = (far: boolean) => {
    const c = far ? limbFar : limb;
    const s = far ? -step : step;
    const off = far ? -2 : 0;
    // Chan sau rut ngan de ban chan khong cham mep trai (chan xa kep sat goi hon).
    const drag = far ? 4 : 6;
    // Hind leg: thigh down and back to the knee, shin dragging flat behind
    g.line(hipX + off, hipY + 1, hipX - 3 + off + s, foot - 1, c, 2);
    g.line(hipX - 3 + off + s, foot - 1, hipX - drag + off + s, foot, c, 2);
    // Arm planted ahead, elbow bent outward
    g.line(shX + off, shY + 1, shX + 2 + off - s, shY + 4, c, 2);
    g.line(shX + 2 + off - s, shY + 4, shX + 4 + off - s, foot, c, 2);
    g.rect(shX + 3 + off - s, foot - 1, 3, 2, far ? limbFar : FDD);
  };
  limbs(true);
  if (o.roots)
    for (let i = 0; i < 3; i++) g.line(hipX - 2, hipY + i, hipX - 6 - ((i + f) % 3), foot - 2 + i, '#33281e'); // trailing roots
  // Sloping torso in rags, spine knuckles along the top
  g.line(hipX, hipY, shX, shY, o.body, 5);
  g.line(hipX, hipY + 2, shX, shY + 2, shade(o.body, 0.72), 2);
  for (let i = 1; i < 6; i++) {
    const x = Math.round(hipX + ((shX - hipX) * i) / 6);
    const y = Math.round(hipY + ((shY - hipY) * i) / 6) - 3;
    g.px(x, y, o.roots ? '#6a5a40' : FL);
  }
  // Vay/gai doc song lung, thay ro o mat do 2x
  for (let i = 0; i < 3; i++) g.px(hipX + 2 + i * 4.5, hipY - 1.5 - (i % 2) * 0.5, o.roots ? '#7a6a48' : FL);
  if (o.roots) g.px(hipX + 6.5, hipY + 1.5, '#4a5a2a'); // re non moc qua lung
  if (!o.roots) {
    g.line(hipX + 1, hipY, hipX + 6, hipY - 1, '#4a4436', 3); // torn shirt over the back
    g.px(hipX + 3, hipY + 2, '#4a4436');
  } else {
    for (let i = 0; i < 3; i++) g.line(hipX + 2 + i * 3, hipY - 2, hipX + 4 + i * 3, hipY + 3, '#33281e'); // bark bands
  }
  limbs(false);
  // Head craned up and forward, wet hair hanging down to the ground
  const hx = shX + 4;
  // Audit5 B#2: SPITTER dau ngang cao han han (ngam ban) so voi 2 loai bo kia
  const hy = shY - 3 + rise - (o.kind === 'spitter' ? 3 : 0); // dau ha xuong 1px: dinh dau + toc khong cham mep tren
  g.ellipse(hx, hy, 3.5, 3.5, skin);
  g.rect(hx, hy - 1, 3, 2, FDD);
  for (let k = 0; k < 5; k++) {
    const x = hx - 3 + k;
    const len = 4 + ((k * 3 + f) % 3) + (k < 2 ? 3 : 0);
    g.rect(x, hy - 3, 1, len, k % 2 ? HAIR_WET : HAIR_WET_L);
  }
  if (o.bile) {
    g.rect(hx + 1, hy + 2, 3, 3 + (f % 2), MAW);
    g.px(hx + 2, hy + 2, TOOTH);
    g.fx(hx + 3, hy + 5 + (f % 3), 1, 2, '#b8e060');
    g.fx(hx + 2, foot - 1, 2, 1, '#8ab040');
    g.px(hx + 1.5, hy + 2.5, TOOTH); // rang nanh duoi
    g.fx(hx + 2.5, hy + 6.5, 0.5, 0.5, '#d8f080'); // giot mat xanh roi
    g.px(hx + 2.5, hy + 1.5, '#e8e0c8'); // rang cua tren
  } else {
    g.rect(hx + 1, hy + 2, 3, 1, MAW);
  }
  // Audit5 B#2: 3 dang bo tach biet — SPITTER tui mat vang phinh sau lung (coc/ech);
  // STALKER re duoc moc xuyen lung thanh gai; BURROWER 2 tay cao truoc (chuot chui).
  if (o.kind === 'spitter') {
    g.ellipse(hipX + 5, hipY - 4, 5, 4, DELTA_PALETTE.leaf);
    g.ellipse(hipX + 5, hipY - 5, 3, 2, DELTA_PALETTE.drownedEye);
    g.px(hipX + 3, hipY - 6, DELTA_PALETTE.drownedEye);
    g.px(hipX + 7, hipY - 3, DELTA_PALETTE.drownedEye);
  }
  if (o.kind === 'stalker') {
    // G1-04: gai re dai gap doi, cheo ra 2 ben de khong cham mep tren + dau gai sang WEED_L
    for (let i = 0; i < 4; i++) {
      const sx = hipX + 2 + i * 4;
      const sy = hipY - 2 - (i % 2);
      const lean = i % 2 ? 2 : -2;
      g.line(sx, sy, sx + lean, sy - 5 - (i % 2), WEED);
      g.px(sx + lean, sy - 5 - (i % 2), WEED_L);
    }
  }
  if (o.kind === 'burrower') {
    // 2 tay cao truoc, mong vuot xoe nhu ban cao dat
    for (let k = -1; k <= 1; k++) g.line(shX + 4, foot - 2, shX + 8, foot - 5 + k * 2, TOOTH);
    g.line(shX + 2, shY + 4, shX + 6, foot - 2, FDD, 2);
    g.px(shX + 6, foot - 4, DELTA_PALETTE.mud);
    g.px(shX + 8, foot - 2, DELTA_PALETTE.mud);
    // Vet bun sau lung (G1-04): ve bun keo dai phia sau than
    g.rect(hipX - 8, foot - 2, 7, 2, DELTA_PALETTE.mud);
    g.px(hipX - 9, foot - 1, DELTA_PALETTE.mud);
    g.px(hipX - 3, foot - 3, DELTA_PALETTE.mud);
  }
  g.fx(hx + 1, hy - 1, 2, 1, o.roots ? '#e8d070' : EYE);
  g.fx(hx + 3, hy - 1, 1, 1, o.roots ? '#c8a850' : shade(EYE, 0.75));
  g.fx(hx + 0.5, hy - 1.5, 1, 0.5, o.roots ? '#c8a850' : shade(EYE, 0.6)); // quang mat
  g.px(hx + 4.5, hy + 3.5, FDD); // mong vuot ban tay chong dat
  g.fx(hipX + 4 + ((f * 3) % 8), hipY + 4, 1, 1, DRIP);
}

/** Bà Đồng Nước: long wet hair over the face, áo dài dragging, incense raised to call the river */
function drawSummoner(g: Pix, f: number) {
  g.zoom(2);
  const sway = f % 3 === 0 ? 0 : f % 3 === 1 ? 1 : -1;
  const robe = '#3a2a4a';
  const robeD = '#271c34';
  const cx = 9;
  const foot = 25;
  for (let r = 0; r < 9; r++) {
    const wd = 5 + Math.floor(r / 2);
    g.rect(cx - (wd >> 1) + (r > 6 ? sway : 0), foot - 9 + r, wd, 1, robe);
    g.rect(cx + (wd >> 1) - 2 + (r > 6 ? sway : 0), foot - 9 + r, 2, 1, robeD);
  }
  // Hoa van theu hinh thoi tren ao choang, that lung dong vang
  for (let k = 0; k < 4; k++) g.px(cx - 2 + k * 1.5, foot - 7 + (k % 2), '#6a4a7a');
  g.px(cx - 0.5, foot - 12.5, '#c8a850'); // chuoi hat co
  g.px(cx + 0.5, foot - 12.5, '#c8a850');
  g.rect(cx - 3.5, foot - 10.5, 7, 0.5, '#c8a850');
  g.rect(cx, foot - 9, 1, 9, '#4c3a5e');
  g.rect(cx - 3, foot - 16, 6, 8, robe);
  g.rect(cx + 1, foot - 16, 2, 8, robeD);
  g.ellipse(cx, foot - 19, 2.5, 3, F);
  g.rect(cx - 3, foot - 23, 6, 2, '#141016');
  for (let k = 0; k < 6; k++) {
    const len = 5 + ((k * 7) % 4) + (k > 1 && k < 4 ? 3 : 0);
    g.rect(cx - 3 + k + (k > 3 ? sway : 0), foot - 22, 1, len, k % 2 ? '#141016' : '#221a26');
  }
  g.fx(cx + 1, foot - 19, 2, 1, EYE);
  g.fx(cx + 0.5, foot - 19.5, 1, 0.5, shade(EYE, 0.6)); // quang mat duoi toc
  g.px(cx - 3.5, foot - 20.5, '#221a26'); // soi toc phu mat
  g.line(cx + 3, foot - 15, cx + 6, foot - 19 + sway, F);
  g.rect(cx + 6, foot - 19 + sway, 2, 2, FD);
  for (let i = 0; i < 3; i++) {
    g.line(cx + 6 + i, foot - 20 + sway, cx + 7 + i, foot - 23 + sway, '#8a4a2a');
    g.fx(cx + 7 + i, foot - 24 + sway, 1, 1, '#ffb84d');
  }
  for (let i = 0; i < 2; i++) g.fx(cx + 7 + ((i + f) % 3), foot - 26 + sway - i, 1, 1, '#bdb6c6');
  g.fx(cx + 7.5, foot - 24.5, 0.5, 0.5, '#ffdc8a'); // than nhang chay sang
  g.rect(cx - 4, foot - 15, 1, 5, FD);
  g.fx(cx - 4, foot - 9 + ((f * 2) % 5), 1, 1, DRIP);
}

/** Kẻ Ném (40x56 — Audit5 B#9: to gap doi cu, tay gio + vien da + vet quy dao doc duoc o co choi) */
export function drawThrower(g: Pix, f: number) {
  g.zoom(2);
  const cx = 10;
  const foot = 27;
  const wind = f % 3 === 0 ? 0 : f % 3 === 1 ? 1 : -1;
  // Chan ngan, chac — dang dung vung de nem
  g.rect(cx - 5, foot - 4, 4, 4, '#3a2e1e');
  g.rect(cx + 1, foot - 4, 4, 4, '#3a2e1e');
  g.rect(cx - 5, foot - 1, 4, 1, FDD);
  g.rect(cx + 1, foot - 1, 4, 1, FDD);
  // Than vai rong, nau dat, that lung da
  g.rect(cx - 6, foot - 14, 12, 10, '#6a5a3a');
  g.rect(cx + 3, foot - 14, 3, 10, '#4a3e26');
  g.rect(cx - 6, foot - 14, 12, 2, '#7a6a4a');
  g.rect(cx - 6, foot - 6, 12, 2, '#4a3e26');
  g.px(cx - 4, foot - 12, '#8a7a5a');
  g.px(cx + 1, foot - 10, '#8a7a5a');
  // Tay trai buong xuong, nam chat
  g.rect(cx - 8, foot - 12, 2, 8, '#a8b89a');
  g.rect(cx - 8, foot - 5, 3, 3, F);
  // Tay phai GIO CAO qua dau cam da — canh tay dai + co bap, dung dua lay da
  g.line(cx + 4, foot - 12, cx + 7 + wind, foot - 22, '#a8b89a');
  g.rect(cx + 5 + wind, foot - 22, 4, 3, '#a8b89a');
  g.rect(cx + 6 + wind, foot - 23, 3, 2, F);
  // Vien da TO tren tay — khoi da xam-nau co diem sang, thay ro o co choi
  g.rect(cx + 5 + wind, foot - 28, 5, 5, '#8a7a5a');
  g.rect(cx + 6 + wind, foot - 28, 3, 2, '#b8a888');
  g.px(cx + 5 + wind, foot - 26, '#5a4a36');
  g.px(cx + 8 + wind, foot - 24, '#5a4a36');
  // Vet quy dao nem: 3 cham mo dan phia tren tay (huong nem)
  g.fx(cx + 8 + wind, foot - 30 - (f % 2), 1, 1, DRIP);
  g.fx(cx + 10 + wind, foot - 32, 1, 1, DRIP);
  // Dau + toc den dai che mot ben mat, mat nhin theo huong nem
  g.ellipse(cx, foot - 18, 5, 5, F);
  g.rect(cx - 5, foot - 23, 10, 3, '#141016');
  g.rect(cx - 5, foot - 21, 2, 8, '#141016');
  g.px(cx - 4, foot - 16, HAIR_WET);
  g.fx(cx - 2, foot - 19, 2, 2, EYE);
  g.fx(cx + 2, foot - 19, 2, 2, EYE);
  g.px(cx + 4, foot - 16, FDD); // mieng nghien rang
}

/** Lân Tinh (24x32): đốm lửa ma hình giọt nước — xanh lam/cyan, mắt phát sáng, đuôi lửa uốn */
export function drawWisp(g: Pix, f: number) {
  g.zoom(2);
  const cx = 6;
  const sway = f % 3 === 0 ? 0 : f % 3 === 1 ? 1 : -1;
  // Duoi lua uon luon phia duoi — G1 P2: 3 doan cung truc x (khong le cheo)
  // de het jaggy goc L (pxl lint 8 diem o duoi); van dung dua theo khung.
  g.rect(cx - 1 + sway, 11, 2, 2, '#2a9ab0');
  g.rect(cx - 1 + sway, 13, 2, 2, '#4ac8dc');
  g.rect(cx - 1 + sway, 15, 2, 1, '#2a9ab0');
  // Thân lửa hình giọt nước: ngoài xanh đậm, giữa cyan, lõi trắng nóng
  g.ellipse(cx, 7, 3.5, 5, '#2a9ab0');
  g.ellipse(cx, 7.5, 2.5, 4, '#7ad8e8');
  g.ellipse(cx, 8, 1.5, 2.5, '#bdeef7');
  g.px(cx, 7, '#e8fbff');
  // Ngọn lửa nhọn phía trên, nghiêng theo khung
  g.rect(cx - 1 + sway, 1.5, 2, 2, '#7ad8e8');
  g.px(cx + sway, 0.5, '#bdeef7');
  // Mắt phát sáng (2 đốm trắng-cyan) + quầng sáng
  g.fx(cx - 1.5, 6, 1.5, 1.5, '#e8fbff');
  g.fx(cx + 1, 6, 1.5, 1.5, '#e8fbff');
  g.px(cx - 1.5, 6, '#e8fbff');
  g.px(cx + 1, 6, '#e8fbff');
  // Tia sáng lấp lánh quanh thân
  g.fx(cx - 4, 4 + ((f * 2) % 5), 1, 1, '#7ad8e8');
  g.fx(cx + 3.5, 8 - ((f * 2) % 4), 1, 1, '#bdeef7');
}

/** Thủy Quái (152x88 — Audit5 B#8: dung thang nhu ca tre khung lo ngoi day:
 * dau ngang o tren cung (mat to + mieng rong + rau mep), than dung, vay/tay 2 ben, chan ngan duoi day.
 * Mau that: ca tre khung lo (Netuma thalassina) mat loi vang, rau dai, vay lung; truyen Onamazu. */
export function drawTyrant(g: Pix, f: number) {
  g.zoom(2);
  const ph = (f / 6) * Math.PI * 2;
  const sway = Math.round(Math.sin(ph) * 2);
  const open = f % 3 === 0 ? 2 : f % 3 === 1 ? 1 : 0;
  const body = '#4e6658';
  const bodyD = '#3a4e44';
  const belly = '#7d8e74';
  const cx = 38;
  // Duoi ca quet sang trai o giua than (van la ca, nhung dung)
  g.ellipse(16, 26 + sway, 8, 10, bodyD);
  for (let i = -3; i <= 3; i++) g.line(22, 26, 10, 26 + sway + i * 3, '#2f4038');
  g.line(20, 22, 12, 18 + sway, WEED);
  // Chan ngan vung chai duoi day
  for (const lx of [28, 44]) {
    g.rect(lx + sway, 38, 6, 5, body);
    g.rect(lx + sway - 1, 42, 8, 2, bodyD);
    g.px(lx + sway + 1, 42, TOOTH);
    g.px(lx + sway + 5, 42, TOOTH);
  }
  // Than dung: bau duc hinh trung, bung nhat phia truoc
  g.ellipse(cx, 26, 14, 13, body);
  g.ellipse(cx + 1, 30, 10, 8, belly);
  for (let i = 0; i < 14; i++) {
    const x = 26 + ((i * 37) % 24);
    const y = 16 + ((i * 13) % 18);
    g.rect(x, y, 2, 1, bodyD);
  }
  // Vay lung doc song lung + rong reu + hau
  for (let x = 26; x <= 46; x += 4) {
    g.line(x, 15, x - 2, 9 + ((x >> 2) % 2), '#2f4038');
    g.rect(x - 2, 12, 3, 3, '#3a5246');
  }
  for (let i = 0; i < 5; i++) g.rect(28 + i * 4, 15, 1, 4 + (i % 3), i % 2 ? WEED : WEED_L);
  for (const [x, y] of [[30, 20], [31, 21], [44, 22], [45, 23], [36, 33]]) g.px(x, y, '#cfc8b0');
  // Vay/tay 2 ben: vay nguc to xoe ra + mong vuot o dau vay
  g.ellipse(22, 28 + sway, 5, 8, body);
  g.ellipse(54, 28 - sway, 5, 8, body);
  g.line(20, 34 + sway, 16, 38 + sway, TOOTH);
  g.line(56, 34 - sway, 60, 38 - sway, TOOTH);
  g.px(22, 20 + sway, '#5a7a68');
  g.px(54, 20 - sway, '#5a7a68');
  // DAU NGANG o tren cung: dau ca to, mat loi vang 2 ben, mieng rong co rang
  g.ellipse(cx, 9, 11, 7, '#566f60');
  g.rect(cx - 11, 9, 3, 5, '#566f60'); // mang phinh 2 ben
  g.rect(cx + 8, 9, 3, 5, '#566f60');
  for (let k = 0; k < 3; k++) g.px(cx - 11, 10 + k, '#2f4038');
  for (let k = 0; k < 3; k++) g.px(cx + 10, 10 + k, '#2f4038');
  // Mat to, loi, nhin thang ve phia truoc
  g.fx(cx - 5, 6, 3, 3, '#f0e090');
  g.fx(cx + 3, 6, 3, 3, '#f0e090');
  g.fx(cx - 4, 7, 1, 1, '#1a1410');
  g.fx(cx + 4, 7, 1, 1, '#1a1410');
  g.px(cx - 4, 6, '#f0f0e0');
  g.px(cx + 4, 6, '#f0f0e0');
  // Mieng rong mo theo khung, rang 2 ham
  g.rect(cx - 8, 12, 16, 2 + open, MAW);
  for (let x = cx - 8; x < cx + 8; x += 2) g.px(x, 12, TOOTH);
  for (let x = cx - 7; x < cx + 7; x += 3) g.px(x, 13 + open, TOOTH);
  // Rau mep dai ru xuong 2 ben mieng
  g.line(cx - 9, 13, cx - 11, 20 + sway, '#2c3a30');
  g.line(cx + 9, 13, cx + 11, 20 - sway, '#2c3a30');
  g.line(cx - 5, 14 + open, cx - 6, 19, '#2c3a30');
  g.fx(cx - 4 + ((f * 5) % 12), 36, 1, 1, DRIP);
  g.fx(cx + 8, 20 + open + ((f * 2) % 6), 1, 1, DRIP);
}

/** Mẹ Nước Đen (76x30): a mound of black hair and water lilies with a pale face inside */
export function drawOverlord(g: Pix, f: number) {
  g.zoom(2);
  const sway = f % 3 === 0 ? 0 : f % 3 === 1 ? 1 : -1;
  g.ellipse(38, 19, 35, 9, '#141016');
  g.ellipse(38, 13, 22, 8, '#1a1520');
  for (let x = 6; x < 72; x += 3) {
    const top = 19 - Math.round(Math.sqrt(Math.max(0, 1 - ((x - 38) / 35) ** 2)) * 8);
    g.line(x, top + 1, x + ((x + f) % 3) - 1, 27, (x >> 1) % 2 ? '#2e2636' : '#241e2c');
  }
  // Soi toc ru le te tren mat dat, thay ro o mat do 2x
  for (let x = 10; x < 68; x += 7) g.px(x + 0.5, 22.5, '#3a3048');
  for (let x = 14; x < 64; x += 9) g.px(x + 0.5, 25.5, '#2e2636');
  // Hair spreading over the ground at the edges
  for (let i = 0; i < 4; i++) {
    g.line(7, 24 + i, 2 + sway, 27 + (i % 2), '#141016');
    g.line(69, 24 + i, 73 - sway, 27 + (i % 2), '#141016');
  }
  // Face, half hidden by the parting — G1 A127: mat to gap doi (~20px sheet),
  // mat 2x3, vien toc re ro 2 ben; giu nguyen u toc + sen hong.
  g.ellipse(38, 13, 10, 8, '#c8ccc0');
  g.rect(34, 18, 8, 2, '#a8ac9c'); // cam
  // Hair parted in the middle and falling across both sides of the face
  for (let i = 0; i < 4; i++) {
    g.line(37 - i, 4, 29 - i + (i === 0 ? sway : 0), 20, i % 2 ? '#241e2c' : '#141016');
    g.line(39 + i, 4, 47 + i - (i === 0 ? sway : 0), 20, i % 2 ? '#241e2c' : '#141016');
  }
  g.rect(35, 19, 6, 1 + (f % 2), '#5a1a2a'); // moi tham
  g.px(36.5, 19.5, '#e8d0d0'); // rang lo ra khoi moi tham
  g.px(39.5, 19.5, '#e8d0d0');
  g.fx(33, 11, 2, 3, EYE);
  g.fx(41, 11, 2, 3, EYE);
  g.fx(32.5, 10.5, 0.5, 1, shade(EYE, 0.6)); // quang mat phat sang
  g.fx(40.5, 10.5, 0.5, 1, shade(EYE, 0.6));
  g.px(38.5, 14.5, '#a8ac9c'); // song mui
  // Lilies and pads
  for (const [x, y] of [
    [14, 15],
    [26, 7],
    [52, 8],
    [62, 15],
  ]) {
    g.ellipse(x, y + 2, 3, 1.5, WEED);
    g.rect(x - 1, y - 1, 3, 2, '#e8b8c8');
    g.px(x, y - 2, '#f6dce4');
    g.px(x - 2, y, '#d898ac');
    g.px(x + 2, y, '#d898ac');
    g.px(x, y, '#f0d060');
    g.px(x + 1.5, y + 0.5, '#c87890'); // gan canh hoa
    g.px(x - 1.5, y - 0.5, '#f6dce4');
  }
  g.fx(20 + ((f * 7) % 36), 26, 1, 1, DRIP);
}

/** First-frame thumbnails of each enemy (data URLs) for the codex */
export const drownedThumbs: Partial<Record<ZombieType, string>> = {};

export function buildDrownedSheets(): { zombies: Partial<Record<ZombieType, SpriteSheetMeta>>; overlord: SpriteSheetMeta } {
  // Zombie v2 ve bang sheet PNG (assets.ts finishZombieSheets), ham nay
  // khong con duoc goi — chi giu lai 16 muc ve-bang-code cu. Loai moi (dot 2)
  // chi ton tai duoi dang sheet PNG nen record la Partial theo thiet ke
  // (codex lay thumb tu drownedThumbs do finishZombieSheets dien tu sheet PNG).
  const drowned = (o: DrownedOpts) => makeSheet(o.w * 2, o.h * 2, 6, 1, (g, f) => drawDrowned(g, o, f));
  const crawler = (o: { w: number; h: number; body: string; roots?: boolean; bile?: boolean; kind?: 'spitter' | 'stalker' | 'burrower' }) =>
    makeSheet(o.w * 2, o.h * 2, 6, 1, (g, f) => drawCrawler(g, o, f));
  const out = {
    zombies: {
      [ZombieType.WALKER]: drowned({ w: 22, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 3, lean: 1, stride: 1, reach: 4, cloth: '#55553f', variant: 'walker' }),
      [ZombieType.RUNNER]: drowned({ w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 8, head: 2.5, lean: 3, stride: 2, reach: 5, cloth: '#6a3c30', variant: 'runner' }),
      [ZombieType.SWIMMER]: drowned({ w: 28, h: 24, torsoW: 8, torsoH: 6, legH: 6, head: 2.5, lean: 4, stride: 3, reach: 6, cloth: '#2a6a72', variant: 'swimmer' }),
      [ZombieType.GRABBER]: drowned({ w: 26, h: 28, torsoW: 6, torsoH: 8, legH: 8, head: 2.5, lean: 2, stride: 1, reach: 11, cloth: '#7a8a6a', variant: 'grabber' }),
      [ZombieType.DIVER]: drowned({ w: 26, h: 26, torsoW: 7, torsoH: 7, legH: 7, head: 2.5, lean: 2, stride: 1, reach: 4, cloth: '#1e3a5a', variant: 'diver' }),
      [ZombieType.CLIMBER]: drowned({ w: 24, h: 32, torsoW: 5, torsoH: 6, legH: 12, head: 2.5, lean: 4, stride: 3, reach: 5, cloth: '#3a4a2a', variant: 'climber' }),
      [ZombieType.BURROWER]: crawler({ w: 28, h: 18, body: '#4a3826', roots: true, kind: 'burrower' }),
      [ZombieType.WISP]: makeSheet(24, 32, 6, 1, (g, f) => drawWisp(g, f)),
      [ZombieType.CHARGER]: drowned({ w: 30, h: 30, torsoW: 10, torsoH: 9, legH: 8, head: 3.5, lean: 2, stride: 2, reach: 6, cloth: '#5a3a28', bloat: 2, variant: 'charger' }),
      [ZombieType.THROWER]: makeSheet(40, 56, 6, 1, (g, f) => drawThrower(g, f)),
      // Vo Tan dot 2 (17-21): placeholder ve bang code — art that la sheet PNG
      // (assets.ts pixelZombieSheets); ham nay khong con duoc goi tu v2
      // (assets.ts:286), chi giu du Record<ZombieType> cho trinh bien dich.
      // Mau cloth deu la mau da co trong file (0 mau moi).
      [ZombieType.LEECHER]: drowned({ w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#55553f', variant: 'walker' }),
      [ZombieType.SLAMMER]: drowned({ w: 34, h: 31, torsoW: 12, torsoH: 10, legH: 7, head: 3.5, lean: 1, stride: 1, reach: 5, cloth: '#3e4a52', bloat: 2, variant: 'tank' }),
      [ZombieType.BLINDER]: drowned({ w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#7a6a48', variant: 'walker' }),
      [ZombieType.SCREAMER]: drowned({ w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#1e3a5a', variant: 'walker' }),
      [ZombieType.MENDER]: drowned({ w: 24, h: 26, torsoW: 6, torsoH: 7, legH: 7, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#4a6a22', variant: 'walker' }),
      [ZombieType.TANK]: drowned({ w: 34, h: 31, torsoW: 12, torsoH: 10, legH: 7, head: 3.5, lean: 1, stride: 1, reach: 5, cloth: '#3e4a52', bloat: 3, net: true, variant: 'tank' }),
      [ZombieType.EXPLODER]: drowned({ w: 28, h: 26, torsoW: 8, torsoH: 8, legH: 6, head: 2.5, lean: 1, stride: 1, reach: 4, cloth: '#4e3c2a', bloat: 2, belly: true, variant: 'exploder' }),
      [ZombieType.SPITTER]: crawler({ w: 26, h: 20, body: F, bile: true, kind: 'spitter' }),
      [ZombieType.STALKER]: crawler({ w: 26, h: 17, body: '#2f4038', roots: true, kind: 'stalker' }),
      [ZombieType.SUMMONER]: makeSheet(40, 56, 6, 1, (g, f) => drawSummoner(g, f)),
      [ZombieType.BOSS]: makeSheet(152, 88, 6, 1, (g, f) => drawTyrant(g, f)),
    },
    overlord: makeSheet(152, 60, 6, 1, (g, f) => drawOverlord(g, f)),
  };
  for (const [type, sheet] of Object.entries(out.zombies) as [ZombieType, SpriteSheetMeta][]) {
    const c = document.createElement('canvas');
    c.width = sheet.frameW;
    c.height = sheet.frameH;
    c.getContext('2d')?.drawImage(sheet.img, 0, 0, sheet.frameW, sheet.frameH, 0, 0, sheet.frameW, sheet.frameH);
    drownedThumbs[type] = c.toDataURL();
  }
  return out;
}

// ------------------------------------------------------------------ weapon icons (HUD, codex, armory)

const WOOD = '#8a5f3a';
const WOOD_D = '#5a3f28';
const IRON = '#4a4a50';
const IRON_L = '#8a8a90';

/** 40x20 pixel icons for each weapon (20x10 ve o mat do gap doi), as data URLs (filled once at startup). */
export const weaponIcons: Partial<Record<string, string>> = {};

export function buildWeaponIcons() {
  const make = (draw: (p: Plot) => void): string => {
    const c = document.createElement('canvas');
    c.width = 40;
    c.height = 20;
    const ctx = c.getContext('2d');
    if (!ctx) return '';
    draw((x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(x * 2, y * 2, w * 2, h * 2);
    });
    return c.toDataURL();
  };
  weaponIcons.PISTOL = make((p) => {
    p(6, 3, 9, 2, IRON);
    p(6, 3, 9, 1, IRON_L);
    p(6, 5, 3, 4, WOOD);
    p(6, 8, 3, 1, WOOD_D);
    p(9, 5, 2, 1, IRON);
    p(7, 4.5, 7, 0.5, '#2a2a30'); // ranh nong
    p(7, 3.5, 0.5, 0.5, '#c9a24a'); // oc vit truoc
    p(13, 3.5, 0.5, 0.5, '#c9a24a'); // oc vit sau
    p(6.5, 6, 0.5, 2, WOOD_D); // van go bang
    p(7.5, 5.5, 0.5, 2, WOOD_D);
    p(9, 6.5, 2, 0.5, IRON); // vong co sung
    p(14.5, 3, 0.5, 2, '#1a1a1e'); // dau nong
  });
  weaponIcons.SHOTGUN = make((p) => {
    p(7, 3, 13, 1, IRON_L);
    p(7, 4, 13, 1, IRON);
    p(1, 4, 7, 2, WOOD);
    p(0, 5, 3, 3, WOOD);
    p(0, 7, 3, 1, WOOD_D);
    p(9, 5, 4, 1, WOOD);
    p(7, 3.5, 13, 0.5, '#2a2a30'); // ranh nong doi
    p(11, 3.5, 0.5, 0.5, '#c9a24a'); // oc vit
    p(1.5, 5, 0.5, 2, WOOD_D); // van go bang
    p(3.5, 4.5, 0.5, 1.5, WOOD_D);
    p(10.5, 5, 0.5, 1, WOOD_D); // khia op tay
    p(19.5, 3, 0.5, 2, '#1a1a1e'); // dau nong
  });
  weaponIcons.RIFLE = make((p) => {
    p(6, 3, 14, 1, IRON);
    p(1, 4, 10, 2, WOOD);
    p(0, 5, 3, 3, WOOD);
    p(8, 2, 3, 1, IRON_L);
    p(10, 6, 2, 2, IRON);
    p(7, 3.5, 12, 0.5, '#2a2a30'); // ranh nong
    p(6.5, 2.5, 0.5, 0.5, '#1a1a1e'); // thuoc ngam sau
    p(4, 4.5, 0.5, 0.5, '#c9a24a'); // oc vit
    p(2.5, 4.5, 0.5, 1, WOOD_D); // van go
    p(5.5, 5, 0.5, 1, WOOD_D);
    p(10.5, 6.5, 0.5, 1, IRON_L); // khia bang dan
    p(11.5, 6.5, 0.5, 1, IRON_L);
    p(19.5, 3, 0.5, 1, '#1a1a1e'); // dau nong
  });
  weaponIcons.GRENADE_LAUNCHER = make((p) => {
    p(8, 2, 10, 4, IRON);
    p(8, 2, 10, 1, IRON_L);
    p(17, 2, 2, 4, '#2a2a2a');
    p(1, 4, 8, 2, WOOD);
    p(0, 5, 3, 3, WOOD);
    p(9, 3.5, 8, 0.5, '#2a2a30'); // ranh ong
    p(9, 5, 8, 0.5, '#2a2a30');
    p(10, 2.5, 0.5, 0.5, '#c9a24a'); // oc vit
    p(2.5, 4.5, 0.5, 1, WOOD_D); // van go
    p(16.5, 2, 0.5, 4, IRON_L); // vanh nong
  });
  weaponIcons.FLAMETHROWER = make((p) => {
    p(1, 2, 6, 6, '#a8322a');
    p(1, 2, 6, 1, '#d9443a');
    p(7, 4, 10, 2, IRON);
    p(17, 3, 2, 4, IRON_L);
    p(19, 4, 1, 2, '#ffb84d');
    p(4.5, 3, 1, 1, '#e8e0d0'); // dong ho ap suat
    p(4.5, 3, 0.5, 0.5, '#c8281e'); // kim dong ho
    p(9, 4.5, 0.5, 1, '#2a2a30'); // khia ong
    p(12, 4.5, 0.5, 1, '#2a2a30');
    p(15, 4.5, 0.5, 1, '#2a2a30');
    p(17.5, 3.5, 0.5, 0.5, '#c9a24a'); // oc vit voi
    p(19.5, 4.5, 0.5, 1, '#fff0c0'); // loi lua pilot
  });
  weaponIcons.TESLA_CANNON = make((p) => {
    p(2, 4, 8, 3, WOOD);
    p(10, 3, 8, 4, '#b87333');
    for (let x = 11; x < 18; x += 2) p(x, 3, 1, 4, '#8a5222');
    p(18, 2, 1, 1, '#bde8ff');
    p(19, 4, 1, 1, '#bde8ff');
    p(18, 6, 1, 1, '#bde8ff');
    p(3.5, 4.5, 0.5, 2, WOOD_D); // van go
    p(10.5, 3.5, 0.5, 0.5, '#e8c040'); // oc vit dong
    p(13.5, 3, 0.5, 4, '#e8a860'); // vong cuon sang
    p(18.5, 3, 0.5, 0.5, '#e8fbff'); // tia dien
    p(18.5, 5, 0.5, 0.5, '#e8fbff');
  });
  weaponIcons.RAILGUN = make((p) => {
    p(1, 4, 8, 2, WOOD);
    p(8, 4, 10, 1, IRON);
    p(17, 3, 3, 3, IRON_L); // harpoon head
    p(19, 4, 1, 1, '#e8e0d0');
    p(3, 6, 9, 1, '#c9b27a'); // rope
    p(9, 4.5, 8, 0.5, '#2a2a30'); // ranh ray
    p(9.5, 4, 0.5, 0.5, '#c9a24a'); // oc vit
    p(2.5, 4.5, 0.5, 1, WOOD_D); // van go
    p(4.5, 6, 0.5, 1, '#8a7a3a'); // khia day thung
    p(7.5, 6, 0.5, 1, '#8a7a3a');
    p(10.5, 6, 0.5, 1, '#8a7a3a');
    p(17.5, 3.5, 0.5, 0.5, '#e8fbff'); // mui lao sang
  });
  weaponIcons.MINIGUN = make((p) => {
    p(6, 2, 12, 1, IRON_L);
    p(6, 3, 12, 1, IRON);
    p(6, 4, 12, 1, IRON_L);
    p(6, 5, 12, 1, IRON);
    p(2, 2, 5, 5, IRON);
    p(3, 7, 2, 3, '#c9a24a'); // ammo belt
    p(7, 2.5, 10, 0.5, '#2a2a30'); // ranh nong
    p(7, 4.5, 10, 0.5, '#2a2a30');
    p(3.5, 3.5, 0.5, 0.5, '#c9a24a'); // oc vit than
    p(4.5, 5.5, 0.5, 0.5, '#c9a24a');
    p(3.5, 8, 0.5, 1, '#8a6a1a'); // khia day dan
    p(4.5, 8, 0.5, 1, '#8a6a1a');
    p(17.5, 2, 0.5, 4, '#1a1a1e'); // dau nong
  });
  // GĐ4: icon 4 súng mở bằng Hồn
  weaponIcons.ROGUE_SHOTGUN = make((p) => {
    p(4, 4, 8, 2, '#6a3a1a'); // bang cua ngan
    p(4, 4, 8, 1, '#8a5a30');
    p(12, 3, 8, 1, IRON_L);
    p(12, 4, 8, 1, IRON);
    p(12, 3.5, 8, 0.5, '#2a2a30'); // ranh nong doi
    p(14, 5, 3, 1, '#c9a24a'); // dai dong
    p(5, 6, 2, 3, '#6a3a1a'); // tay cam
    p(19.5, 3, 0.5, 2, '#1a1a1e'); // dau nong
    p(9, 5, 0.5, 1, '#c9a24a'); // oc vit
  });
  weaponIcons.ROGUE_RIFLE = make((p) => {
    p(2, 4, 7, 2, WOOD);
    p(2, 4, 7, 1, '#b07a44');
    p(9, 4, 11, 1, IRON); // nong dai
    p(9, 3.5, 11, 0.5, IRON_L);
    p(11, 2, 4, 1, IRON); // ong ngam
    p(12, 2, 1, 1, '#bde8ff'); // kinh ngam
    p(15, 5, 3, 1, '#8a5a30'); // op tay
    p(6, 6, 2, 3, WOOD_D); // tay cam
    p(19.5, 3.5, 0.5, 1, '#1a1a1e'); // dau nong
  });
  weaponIcons.ROGUE_DUAL = make((p) => {
    p(4, 2, 9, 1, IRON_L);
    p(4, 3, 9, 1, IRON); // nong tren
    p(4, 5, 9, 1, IRON_L);
    p(4, 6, 9, 1, IRON); // nong duoi
    p(5, 7, 2, 2, WOOD); // tay cam tren
    p(8, 7, 2, 2, WOOD_D); // tay cam duoi
    p(13, 2.5, 0.5, 1, '#c9a24a');
    p(13, 5.5, 0.5, 1, '#c9a24a');
  });
  weaponIcons.ROGUE_CROSSBOW = make((p) => {
    p(2, 4, 10, 2, WOOD); // bang no
    p(2, 4, 10, 1, '#b07a44');
    p(10, 2, 2, 6, IRON); // canh no
    p(8, 1, 1, 2, IRON_L); // canh tren
    p(8, 7, 1, 2, IRON_L); // canh duoi
    p(12, 4, 7, 1, '#8a6a3a'); // ten
    p(18.5, 4, 1, 1, '#e8e0c8'); // mui ten
    p(5, 6, 2, 2, WOOD_D); // tay cam
  });
  // Y tuong 3 (2026-12-05): 2 icon khung Hon moi.
  weaponIcons.ROGUE_MORTAR = make((p) => {
    p(2, 3, 14, 3, '#c89a3a'); // than coi dong
    p(2, 3, 14, 1, '#e8c040');
    p(16, 2, 2, 5, IRON); // vong mieng nong
    p(4, 6, 6, 2, '#8a5a30'); // de go
    p(5, 8, 2, 1, '#8a5a30'); // chan chong
    p(18.5, 4, 1, 1, '#1a1a1e'); // dau nong
  });
  weaponIcons.ROGUE_WATER_CANNON = make((p) => {
    p(2, 4, 12, 2, IRON); // than bom
    p(2, 4, 12, 1, IRON_L);
    p(6, 1, 5, 3, '#bde8ff'); // binh nuoc xanh
    p(6, 1, 5, 1, '#e8fbff');
    p(14, 4, 5, 1, '#bde8ff'); // voi phun
    p(19, 4, 1, 1, '#e8fbff'); // giot nuoc o dau voi
    p(5, 6, 2, 3, '#8a5a30'); // tay cam
  });
  // Y tuong 7 (2026-12-05): icon khung HIEM Sung Luoi — nong luoi cuon
  // (day thung mau be) + cuon luoi tren lung sung.
  weaponIcons.ROGUE_NET_GUN = make((p) => {
    p(2, 4, 12, 2, IRON); // than sung
    p(2, 4, 12, 1, IRON_L);
    p(6, 1, 6, 3, DELTA_PALETTE.tooth); // cuon luoi tren than
    p(6, 1, 6, 1, DELTA_PALETTE.khanLight);
    p(7, 2, 1, 1, DELTA_PALETTE.mud); // mat luoi
    p(10, 2, 1, 1, DELTA_PALETTE.mud);
    p(14, 4, 5, 1, DELTA_PALETTE.tooth); // nong luoi
    p(19, 4, 1, 1, DELTA_PALETTE.khanLight); // dau luoi
    p(5, 6, 2, 3, '#8a5a30'); // tay cam
  });
}

// ------------------------------------------------------------------ held guns, pre-rotated

/**
 * Each held gun is drawn once flat (pointing right, grip at GUN_GRIP) with outline and shading,
 * then baked at 32 angles by nearest-neighbour rotation so it stays pixel-crisp in the hand.
 * Index = round(angle / 2π · 32); frames are 80x80 with the grip at the centre
 * (sung ve o mat do gap doi: GUN_W/H nhan doi, player.ts van ve dest 80x80).
 */
const GUN_W = 56;
const GUN_H = 22;
const GUN_GRIP = { x: 12, y: 12 };
const GUN_FRAME = 80;
export const GUN_ANGLES = 32;

function drawGunFlat(g: Pix, type: string) {
  g.zoom(2);
  const WOOD = '#8a5a30';
  const WOOD_L = '#b07a44';
  const IRON = '#45454e';
  const IRON_L = '#8e8e98';
  const BRASS = '#c89a3a';
  switch (type) {
    case 'PISTOL':
      // an old revolver, hand-sized: short barrel, a wooden grip, a glint on the cylinder
      g.rect(5, 6, 2, 3, WOOD); // grip
      g.px(5, 6, WOOD_L);
      g.rect(6, 4, 3, 2, IRON); // cylinder
      g.px(7, 4, IRON_L);
      g.rect(9, 4, 4, 1, IRON); // barrel
      g.rect(9, 4, 4, 1, IRON_L);
      g.px(12, 5, IRON);
      g.px(8, 6, IRON); // trigger
      g.rect(9, 4.5, 4, 0.5, '#2a2a30'); // ranh nong
      g.px(7.5, 4.5, BRASS); // oc vit o dan
      g.rect(5.5, 7, 0.5, 2, '#5a3f28'); // van go bang
      g.px(6.5, 3.5, IRON_L); // thuoc ngam
      g.rect(12.5, 4, 0.5, 1, '#1a1a1e'); // dau nong
      break;
    case 'SHOTGUN':
      g.rect(0, 5, 8, 4, WOOD); // stock
      g.rect(0, 5, 8, 1, WOOD_L);
      g.rect(8, 4, 5, 3, WOOD);
      g.rect(10, 3, 16, 2, IRON); // twin barrels
      g.rect(10, 3, 16, 1, IRON_L);
      g.rect(12, 5, 8, 2, WOOD_L); // fore-end
      g.px(25, 3, '#1a1a1e');
      g.px(25, 4, '#1a1a1e');
      g.rect(10, 3.5, 16, 0.5, '#2a2a30'); // ranh nong doi
      g.rect(1.5, 6, 0.5, 2, '#5a3f28'); // van go bang
      g.rect(4.5, 5.5, 0.5, 2, '#5a3f28');
      g.px(9.5, 4.5, BRASS); // oc vit
      g.rect(13.5, 5, 0.5, 2, '#6a4a2a'); // khia op tay
      g.px(9, 7, IRON); // co sung
      break;
    case 'RIFLE':
      g.rect(0, 5, 7, 3, WOOD);
      g.rect(0, 5, 7, 1, WOOD_L);
      g.rect(7, 4, 9, 3, IRON);
      g.rect(7, 4, 9, 1, IRON_L);
      g.rect(10, 7, 3, 3, IRON); // curved magazine
      g.px(12, 9, IRON_L);
      g.rect(16, 4, 10, 1, IRON);
      g.rect(14, 5, 6, 1, WOOD_L); // handguard
      g.px(25, 3, IRON_L); // front sight
      g.rect(2, 8, 12, 1, '#6a4a2a'); // sling
      g.rect(16, 4.5, 10, 0.5, '#2a2a30'); // ranh nong
      g.px(7.5, 3.5, IRON_L); // thuoc ngam sau
      g.rect(1.5, 6, 0.5, 1.5, '#5a3f28'); // van go
      g.rect(10.5, 7.5, 0.5, 2, IRON_L); // khia bang dan
      g.rect(11.5, 7.5, 0.5, 2, IRON_L);
      g.px(8.5, 5.5, BRASS); // oc vit
      g.rect(25.5, 4, 0.5, 1, '#1a1a1e'); // dau nong
      break;
    case 'GRENADE_LAUNCHER':
      g.rect(0, 5, 7, 4, WOOD);
      g.rect(0, 5, 7, 1, WOOD_L);
      g.rect(7, 3, 15, 5, IRON);
      g.rect(7, 3, 15, 1, IRON_L);
      g.rect(21, 2, 2, 7, '#2a2a30'); // fat muzzle
      g.rect(12, 8, 3, 2, IRON);
      g.px(16, 2, BRASS);
      g.rect(8, 4.5, 13, 0.5, '#2a2a30'); // ranh ong
      g.rect(8, 6.5, 13, 0.5, '#2a2a30');
      g.px(9.5, 3.5, BRASS); // oc vit
      g.rect(1.5, 6, 0.5, 2, '#5a3f28'); // van go
      g.rect(20.5, 2, 0.5, 7, IRON_L); // vanh nong
      g.px(7.5, 8, IRON); // co sung
      break;
    case 'FLAMETHROWER':
      g.rect(0, 2, 6, 8, '#a8322a'); // fuel jug
      g.rect(0, 2, 6, 1, '#d8544a');
      g.rect(1, 4, 4, 1, '#e8c070');
      g.rect(6, 5, 16, 2, IRON); // pipe
      g.rect(6, 5, 16, 1, IRON_L);
      g.rect(21, 4, 3, 4, BRASS); // nozzle
      g.fx(24, 5, 2, 2, '#ff8c1a'); // pilot flame: orange, like a real oil flame
      g.fx(25, 5, 1, 1, '#ffd27a');
      g.rect(2.5, 2.5, 1, 1, '#e8e0d0'); // dong ho ap suat
      g.px(2.5, 2.5, '#c8281e'); // kim dong ho
      g.rect(8.5, 5.5, 0.5, 1, '#2a2a30'); // khia ong
      g.rect(12.5, 5.5, 0.5, 1, '#2a2a30');
      g.rect(16.5, 5.5, 0.5, 1, '#2a2a30');
      g.rect(0.5, 8.5, 1, 1, '#5a1a14'); // van binh
      g.px(22.5, 4.5, '#8a6a1a'); // oc vit voi
      break;
    case 'TESLA_CANNON':
      g.rect(0, 5, 7, 3, WOOD);
      g.rect(7, 3, 4, 6, '#2a2a30'); // battery
      g.px(8, 3, '#d83a2a');
      g.rect(11, 4, 12, 4, '#b87333'); // copper coil
      for (let x = 12; x < 23; x += 2) g.rect(x, 4, 1, 4, '#7a4a1e');
      g.rect(23, 5, 2, 2, IRON_L);
      g.fx(25, 4, 1, 1, '#bde8ff');
      g.fx(25, 7, 1, 1, '#bde8ff');
      g.rect(1.5, 6, 0.5, 1.5, '#5a3f28'); // van go
      g.rect(13.5, 4, 0.5, 4, '#e8a860'); // vong cuon sang
      g.px(8.5, 8, BRASS); // oc vit pin
      g.px(25.5, 5.5, '#e8fbff'); // tia dien giua hai cuc
      break;
    case 'RAILGUN':
      g.rect(0, 5, 8, 3, WOOD);
      g.rect(0, 5, 8, 1, WOOD_L);
      g.rect(8, 4, 14, 2, IRON);
      g.rect(8, 4, 14, 1, IRON_L);
      g.rect(20, 3, 6, 4, '#d8d0b8'); // harpoon head
      g.px(26, 4, '#f0e8d0');
      g.px(26, 5, '#f0e8d0');
      g.rect(3, 8, 14, 1, '#c9b27a'); // rope coil
      g.rect(4, 9, 4, 1, '#c9b27a');
      g.rect(9, 4.5, 12, 0.5, '#2a2a30'); // ranh ray
      g.rect(1.5, 6, 0.5, 1.5, '#5a3f28'); // van go
      g.px(9.5, 4, BRASS); // oc vit
      g.rect(5.5, 8, 0.5, 1, '#8a7a3a'); // khia day thung
      g.rect(9.5, 8, 0.5, 1, '#8a7a3a');
      g.rect(13.5, 8, 0.5, 1, '#8a7a3a');
      g.px(21.5, 3.5, '#e8fbff'); // mui lao sang
      g.px(25.5, 5.5, '#e8fbff');
      break;
    case 'ROGUE_SHOTGUN':
      // sung san cua ngan: bang go toi, nong doi ngan, dai dong
      g.rect(0, 5, 7, 4, '#6a3a1a');
      g.rect(0, 5, 7, 1, '#8a5a30');
      g.rect(7, 4, 4, 3, '#6a3a1a');
      g.rect(11, 3, 13, 2, IRON);
      g.rect(11, 3, 13, 1, IRON_L);
      g.rect(11, 3.5, 13, 0.5, '#2a2a30');
      g.rect(14, 5, 4, 2, BRASS);
      g.px(23.5, 3, '#1a1a1e');
      g.px(23.5, 4, '#1a1a1e');
      g.px(8.5, 4.5, BRASS);
      g.rect(1.5, 6, 0.5, 2, '#5a3f28');
      g.px(8, 7, IRON);
      break;
    case 'ROGUE_RIFLE':
      // sung ban tia: nong dai manh, ong ngam, bang dan
      g.rect(0, 5, 7, 3, WOOD);
      g.rect(0, 5, 7, 1, WOOD_L);
      g.rect(7, 4, 9, 3, IRON);
      g.rect(7, 4, 9, 1, IRON_L);
      g.rect(16, 4, 12, 1, IRON);
      g.rect(11, 2, 5, 1, IRON);
      g.px(13, 2, '#bde8ff');
      g.rect(14, 5, 6, 1, WOOD_L);
      g.rect(10, 7, 3, 3, IRON);
      g.px(27.5, 4, '#1a1a1e');
      g.rect(16, 4.5, 12, 0.5, '#2a2a30');
      g.px(8.5, 5.5, BRASS);
      break;
    case 'ROGUE_DUAL':
      // luc doi: hai khau luc chong len nhau
      g.rect(5, 3, 3, 3, WOOD);
      g.rect(5, 7, 3, 3, WOOD);
      g.rect(8, 3, 6, 2, IRON);
      g.rect(8, 3, 6, 1, IRON_L);
      g.rect(8, 7, 6, 2, IRON);
      g.rect(8, 7, 6, 1, IRON_L);
      g.px(13.5, 3, '#1a1a1e');
      g.px(13.5, 7, '#1a1a1e');
      g.px(9, 4, BRASS);
      g.px(9, 8, BRASS);
      break;
    case 'ROGUE_CROSSBOW':
      // no lien thanh: bang go, canh no, ten san
      g.rect(0, 5, 10, 3, WOOD);
      g.rect(0, 5, 10, 1, WOOD_L);
      g.rect(10, 2, 2, 8, IRON);
      g.rect(8, 0, 2, 3, IRON_L);
      g.rect(8, 9, 2, 3, IRON_L);
      g.rect(11, 4, 12, 1, '#8a6a3a');
      g.px(23, 4, '#e8e0c8');
      g.rect(12, 5, 1, 2, IRON);
      g.px(6, 8, IRON);
      break;
    case 'ROGUE_MORTAR':
      // Y tuong 3: sung coi duc tu coi dong gia gao — ong dong day,
      // de go, vong mieng nong sat
      g.rect(2, 3, 20, 5, BRASS); // than coi dong
      g.rect(2, 3, 20, 1, '#e8c040'); // anh sang tren than
      g.rect(2, 7, 20, 1, '#8a6a1a'); // bong duoi than
      g.rect(22, 2, 2, 7, IRON); // vong mieng nong
      g.px(23, 2, IRON_L);
      g.rect(4, 8, 8, 2, WOOD); // de go
      g.rect(4, 8, 8, 1, WOOD_L);
      g.rect(10, 10, 2, 1, WOOD); // chan chong
      g.px(14, 4, '#1a1a1e'); // dinh tam
      g.px(6, 5, '#e8c040'); // oc dong
      break;
    case 'ROGUE_WATER_CANNON':
      // Y tuong 3: voi rong bom nuoc song — than bom sat, binh nuoc
      // xanh, voi phun (chi dung mau da co trong file: #bde8ff/#e8fbff)
      g.rect(2, 4, 14, 3, IRON); // than bom
      g.rect(2, 4, 14, 1, IRON_L);
      g.rect(6, 1, 6, 3, '#bde8ff'); // binh nuoc xanh
      g.rect(6, 1, 6, 1, '#e8fbff');
      g.rect(16, 4, 8, 1, '#bde8ff'); // voi phun
      g.px(24, 4, '#e8fbff'); // giot nuoc o dau voi
      g.rect(5, 7, 2, 3, WOOD); // tay cam
      g.px(5, 7, WOOD_L);
      break;
    case 'ROGUE_NET_GUN':
      // Y tuong 7: sung luoi — than sat, cuon luoi mau be tren than,
      // nong luoi (ong dan luoi) + day thung quan quanh nong
      g.rect(2, 4, 14, 3, IRON); // than sung
      g.rect(2, 4, 14, 1, IRON_L);
      g.rect(6, 1, 6, 3, DELTA_PALETTE.tooth); // cuon luoi
      g.rect(6, 1, 6, 1, DELTA_PALETTE.khanLight);
      g.px(7, 2, DELTA_PALETTE.mud); // mat luoi
      g.px(10, 2, DELTA_PALETTE.mud);
      g.rect(16, 4, 8, 1, DELTA_PALETTE.tooth); // nong luoi
      g.px(24, 4, DELTA_PALETTE.khanLight); // dau luoi
      g.rect(5, 7, 2, 3, WOOD); // tay cam
      g.px(5, 7, WOOD_L);
      break;
    default: // MINIGUN
      g.rect(1, 3, 9, 6, IRON);
      g.rect(1, 3, 9, 1, IRON_L);
      g.rect(10, 3, 15, 1, IRON_L); // barrel cluster
      g.rect(10, 5, 15, 1, IRON_L);
      g.rect(10, 7, 15, 1, IRON_L);
      g.rect(10, 4, 15, 1, IRON);
      g.rect(10, 6, 15, 1, IRON);
      g.rect(14, 2, 2, 7, '#2a2a30'); // clamp
      g.rect(3, 9, 3, 2, BRASS); // ammo belt
      g.px(6, 10, BRASS);
      g.rect(11, 3.5, 13, 0.5, '#2a2a30'); // ranh nong
      g.rect(11, 5.5, 13, 0.5, '#2a2a30');
      g.px(2.5, 4, BRASS); // oc vit than
      g.px(7.5, 7.5, BRASS);
      g.rect(3.5, 9.5, 0.5, 1, '#8a6a1a'); // khia day dan
      g.rect(4.5, 9.5, 0.5, 1, '#8a6a1a');
      g.rect(24.5, 3, 0.5, 5, '#1a1a1e'); // dau nong
      break;
  }
  drawFolkMods(g, type);
}

/**
 * River-folk repairs and trinkets on every gun: nothing here came from a factory. A red rag on the
 * pistol, twine and spare shells on the shotgun, a khăn rằn sling and tally notches on the rifle,
 * tape and a tin-can sight on the launcher, a bicycle pump on the fuel jug, loose battery leads on
 * the tesla, a bamboo line reel on the harpoon gun and a hand crank on the minigun.
 */
function drawFolkMods(g: Pix, type: string) {
  const ROPE = '#d8c890';
  const TAPE = '#8a8a80';
  switch (type) {
    case 'PISTOL':
      g.rect(4, 10, 3, 1, '#c83a2a');
      g.px(3, 10, '#a82a1e');
      g.px(7, 10, '#a82a1e');
      g.px(5, 9, '#e8c040');
      g.px(6.5, 9.5, '#e8c040'); // hat dong thu hai tren khan
      break;
    case 'SHOTGUN':
      g.rect(18, 3, 2, 2, ROPE);
      g.px(18, 3, '#f0e0b0');
      for (let x = 1; x < 6; x += 2) {
        g.rect(x, 6, 1, 2, '#c83a2a');
        g.px(x, 6, '#e8c040');
      }
      g.rect(6, 6, 1, 2, '#c83a2a'); // vien dan du phong thu sau
      g.px(6, 6, '#e8c040');
      break;
    case 'RIFLE':
      for (let x = 2; x < 14; x++) g.px(x, 8, x % 2 ? '#e8e0d0' : '#2a2622');
      g.px(2, 6, '#3a2410');
      g.px(4, 6, '#3a2410');
      g.px(6, 6, '#3a2410');
      g.px(8, 6, '#3a2410'); // khac thu tu
      break;
    case 'GRENADE_LAUNCHER':
      g.rect(13, 3, 2, 5, TAPE);
      g.rect(13, 3, 1, 5, '#a8a89e');
      g.rect(9, 1, 2, 2, '#b8bcc0');
      g.px(9, 1, '#e8ecf0');
      g.px(10.5, 1.5, '#e8ecf0'); // dinh tam lon thiec
      break;
    case 'FLAMETHROWER':
      g.rect(2, 0, 1, 2, '#45454e');
      g.rect(1, 0, 3, 1, '#2a2a30');
      g.px(6, 9, '#1a1a1e');
      g.px(7, 10, '#1a1a1e');
      g.px(8, 10, '#1a1a1e');
      g.px(5.5, 9.5, '#1a1a1e'); // ong dan them
      break;
    case 'TESLA_CANNON':
      g.px(9, 2, '#d83a2a');
      g.px(10, 1, '#d83a2a');
      g.px(11, 1, '#d83a2a');
      g.px(8, 9, '#1a1a1e');
      g.px(9, 10, '#1a1a1e');
      g.px(10, 10, '#1a1a1e');
      g.px(11.5, 0.5, '#d83a2a'); // dau day dien thua
      break;
    case 'RAILGUN':
      g.rect(4, 2, 3, 3, '#6a8a32');
      g.px(5, 3, '#c8c060');
      g.px(5, 1, '#4a6a22');
      g.px(6.5, 2.5, '#c8c060'); // mat cuon chi
      break;
    case 'ROGUE_MORTAR':
      // Y tuong 3: day thung buoc quanh coi + vach khac dem tren de go
      g.rect(18, 3, 2, 5, ROPE);
      g.rect(18.5, 4, 1, 0.5, '#f0e0b0');
      g.px(5, 9, '#3a2410');
      g.px(7, 9, '#3a2410');
      g.px(9, 9, '#3a2410'); // khac thu tu
      break;
    case 'ROGUE_WATER_CANNON':
      // Y tuong 3: khan ran xanh quat quanh binh nuoc + day thung
      g.rect(6, 2, 6, 1, '#bde8ff');
      g.px(6, 2, '#e8fbff');
      g.px(11, 2, '#e8fbff');
      g.rect(16, 5, 2, 1, ROPE);
      break;
    case 'ROGUE_NET_GUN':
      // Y tuong 7: day luoi mau be quat quanh cuon luoi tren than
      g.rect(6, 2, 6, 1, DELTA_PALETTE.tooth);
      g.px(6, 2, DELTA_PALETTE.khanLight);
      g.px(11, 2, DELTA_PALETTE.khanLight);
      g.rect(16, 5, 2, 1, ROPE);
      break;
    default:
      g.rect(8, 9, 1, 1, '#45454e');
      g.rect(8, 10, 3, 1, '#8a5a30');
      g.rect(18, 3, 2, 5, ROPE);
      g.rect(18.5, 4, 1, 0.5, '#f0e0b0'); // nut day thung
      break;
  }
}

/** type -> 32 canvases per side: [facing right frames, facing left (mirrored) frames] */
export const heldGuns: Record<string, { right: HTMLCanvasElement[]; left: HTMLCanvasElement[] }> = {};

export function buildHeldGuns(types: string[]) {
  for (const type of types) {
    const g = new Pix(GUN_W, GUN_H);
    drawGunFlat(g, type);
    g.finish();
    const src = g.buf;
    const bake = (mirror: boolean): HTMLCanvasElement[] => {
      const out: HTMLCanvasElement[] = [];
      for (let i = 0; i < GUN_ANGLES; i++) {
        const a = (i / GUN_ANGLES) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const c = document.createElement('canvas');
        c.width = GUN_FRAME;
        c.height = GUN_FRAME;
        const ctx = c.getContext('2d');
        if (ctx) {
          const img = ctx.createImageData(GUN_FRAME, GUN_FRAME);
          const dst = new Uint32Array(img.data.buffer);
          const h = GUN_FRAME / 2;
          for (let y = 0; y < GUN_FRAME; y++)
            for (let x = 0; x < GUN_FRAME; x++) {
              // Inverse rotate the destination pixel into the flat gun
              const dx = x - h + 0.5;
              const dy = y - h + 0.5;
              const u = Math.floor(ca * dx + sa * dy + GUN_GRIP.x);
              let v = Math.floor(-sa * dx + ca * dy + GUN_GRIP.y);
              if (mirror) v = GUN_H - 1 - v + (2 * GUN_GRIP.y - (GUN_H - 1));
              if (u < 0 || v < 0 || u >= GUN_W || v >= GUN_H) continue;
              const p = src[v * GUN_W + u];
              if (p) dst[y * GUN_FRAME + x] = p;
            }
          ctx.putImageData(img, 0, 0);
        }
        out.push(c);
      }
      return out;
    };
    heldGuns[type] = { right: bake(false), left: bake(true) };
  }
}
