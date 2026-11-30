// Player body as hand-placed pixel maps (Stardew Valley style pilot, player only).
//
// REDO of step 1: the first 40x52 pass passed every numeric check yet looked
// squat and faceless live. Root cause found: the pipeline draws the 40x52
// sheet (1 sheet px = 1 world) into the virtual canvas at 0.5x, so every 1px
// feature (eyes, finish() outline, hat weave) fell into a 2:1 downsample and
// half the pixels were dropped by phase. This pass designs on a 20x26 grid
// and upscales each design pixel to a 2x2 sheet block, so the chain is integer
// all the way: 1 design px = 2 sheet px = 2 world = 1 virtual px = 4 CSS px
// at viewHeight 270 on a 1080p screen. Any integer design shift keeps the
// 2x2 blocks aligned, so poses cannot break the grid either.
//
// Proportions and face follow real Stardew farmer sheets (viewed before
// drawing: itch.io 16-frame farmer grid, 2000x2000, straw hat + red shirt +
// blue overalls; and the 4-frame walk webp): hat brim at forehead level, face
// fully below the brim, two 2x1-design-px eyes, pink cheeks, narrow shoulders,
// legs as long as the torso, brown boots. The nón lá itself is a shallow cone
// (pixilart Vietnam countryball ref for the cone + weave); no good top-down
// nón-lá farmer sprite was found online, so the cone shape is the one detail
// drawn from the Stardew straw-hat brim, not from a nón-lá character ref.
//
// Layout (design rows): hat y1-4, face y5-8 (eyes y6, mouth y7, chin y8),
// scarf y9 (= sheet rows 18-19, neckY), shoulders y10, belt y15, legs
// y16-22, boots on the foot row y23 (= sheet row 46, FOLK_FOOT). The front
// hand sits at design (14,13) = sheet (29,26), the gun mount. Two eyes at
// design (6-7,6) and (9-10,6) = sheet (12-15,12-13) and (18-21,12-13).
//
// Palette: 8 colours per operator. 'Y' is the eye: it reuses the shirt
// dark (navy/brown eyes, distinct from the near-black hair), except
// PHANTOM where it reuses the shirt light (pale eyes under the hood). Light comes from the top-left: 'L' is the warm/cyan-lit edge,
// 'K' the cool-shifted shadow side. No pure black (#000000) or pure white
// anywhere. Cheeks reuse 's' (warm skin shadow) as blush so no 9th colour
// is needed.

import type { OperatorId } from './types';

export interface FolkStyle {
  shirt: string;
  pants: string;
  skin: string;
  hat: 'NON_LA' | 'BANDANA' | 'TURBAN' | 'HOOD';
  hatColor: string;
}

export const FOLK: Record<OperatorId, FolkStyle> = {
  VANGUARD: { shirt: '#4a6db0', pants: '#4a3826', skin: '#d9a06c', hat: 'NON_LA', hatColor: '#f0d896' },
  TECHNICIAN: { shirt: '#9a6a38', pants: '#3a2c20', skin: '#e0aa72', hat: 'BANDANA', hatColor: '#4a8a6a' },
  PYRO: { shirt: '#b03a2a', pants: '#3a2c20', skin: '#e8b088', hat: 'TURBAN', hatColor: '#d84a38' },
  PHANTOM: { shirt: '#453e52', pants: '#241f28', skin: '#d9a06c', hat: 'HOOD', hatColor: '#4a4658' },
};

/** Per-operator map palette: S skin, s skin shadow/blush, A shirt, L shirt
 *  light (warm or cyan), K shirt dark (cool navy/violet), P pants, H hat,
 *  E darkest (hair/eye/mouth), Y eye. */
export const FOLK_PAL: Record<OperatorId, Record<string, string>> = {
  VANGUARD: { S: '#d9a06c', s: '#a86a42', A: '#4a6db0', L: '#82b4e6', K: '#2c3f6e', P: '#4a3826', H: '#f0d896', E: '#241812', Y: '#2c3f6e' },
  TECHNICIAN: { S: '#e0aa72', s: '#b07a48', A: '#9a6a38', L: '#c89a58', K: '#5e4024', P: '#3a2c20', H: '#4a8a6a', E: '#241812', Y: '#5e4024' },
  PYRO: { S: '#e8b088', s: '#b57e52', A: '#b03a2a', L: '#e06850', K: '#6e2018', P: '#3a2c20', H: '#d84a38', E: '#241812', Y: '#6e2018' },
  PHANTOM: { S: '#d9a06c', s: '#a86a42', A: '#453e52', L: '#6a6280', K: '#221e2c', P: '#241f28', H: '#4a4658', E: '#241812', Y: '#6a6280' },
};

/** Centre column of the 40-wide sheet frame; the foot row (sheet coords). */
export const FOLK_CX = 18;
export const FOLK_FOOT = 46;
/** Design grid: the template is drawn on this grid and upscaled 2x. */
export const FOLK_DW = 20;
export const FOLK_DH = 26;
/** Eyes in design coords: two 2-wide x 1-tall blocks on row 6. */
export const FOLK_EYES: readonly (readonly [number, number])[] = [[6, 6], [9, 6]];

/** Template: idle frame 0, no hat. 26 rows x 20 chars, '.' is transparent.
 *  Hair y1-3, face y4-8 (eyes 2x1 at (6-7,6) and (9-10,6), cheeks 's' at
 *  (6,7)/(11,7), mouth 1px at (9,7), chin y8), scarf band y9, shoulders y10,
 *  torso y10-14 (pocket K y12-13, buttons H at (8,11)/(8,14)), belt y15,
 *  legs y16-22, boots y23. Back arm hangs at x2-3 (sleeve y10-12, bare
 *  forearm y13-14, fist y15); front arm bends forward from the shoulder
 *  (upper arm x15 y10-11, forearm y12, hand x14-15 y13). */
export const FOLK_TEMPLATE: readonly string[] = [
  '....................',
  '.......EEEE.........',
  '......EEEEEE........',
  '.....EEEEEEEE.......',
  '.....ESSSSSSSE......',
  '.....ESSSSSSSSS.....',
  '.....SYYSYYSSS......',
  '.....SsSSESsS.......',
  '.....SsSSSSSs.......',
  '.....HKHKHKHKH......',
  '..AAALAAAAAAAAKA....',
  '..AAALAAHAAAAAKA....',
  '..AAALAAAAKKKAKS....',
  '..SSALAAAAKAKASS....',
  '..SSALAAHAAAAAK.....',
  '..SSPPPPPHHPPPP.....',
  '......PPP..PPP......',
  '......PPP..PPP......',
  '......PPP..PPK......',
  '......PPK..PPK......',
  '......PPK..PPK......',
  '......PPK..PPK......',
  '......PPK..PPK......',
  '.....EEEE..EEEE.....',
  '....................',
  '....................',
];

/** Sparse layer from [row, x0, text] runs ('.' left out). */
function sparseLayer(rows: [number, number, string][]): string[] {
  const grid: string[][] = Array.from({ length: FOLK_DH }, () => new Array<string>(FOLK_DW).fill('.'));
  for (const [y, x0, row] of rows)
    for (let i = 0; i < row.length; i++) grid[y][x0 + i] = row[i];
  return grid.map((r) => r.join(''));
}

/** One hat layer per operator, stamped over the head. The nón lá is a shallow
 *  cone whose brim sits at forehead level (y4, front edge raised to y3) so
 *  the whole face stays visible; the bandana knots at the back, the turban
 *  wraps to y5, the hood leaves the face open at x6-12. */
export const FOLK_HATS: Record<FolkStyle['hat'], readonly string[]> = {
  NON_LA: sparseLayer([
    [1, 8, 'HHH'],
    [2, 7, 'HHsHH'],
    [3, 5, 'HHsHHHsHH'],
    [4, 3, 'HHsHHHsHHHsHHH'],
  ]),
  BANDANA: sparseLayer([
    [2, 6, 'HHHHHH'],
    [3, 5, 'HHHHHHHH'],
    [4, 5, 'HHKHHKHH'],
    [5, 4, 'HH'],
    [5, 12, 'H'],
    [6, 4, 'K'],
    [7, 4, 'H'],
  ]),
  TURBAN: sparseLayer([
    [1, 8, 'HHH'],
    [2, 6, 'HHHHHHH'],
    [3, 5, 'HHKHHHKHH'],
    [4, 5, 'HKHHKHHKH'],
    [5, 5, 'HHHHHHHH'],
  ]),
  HOOD: sparseLayer([
    [1, 7, 'HHHHH'],
    [2, 5, 'HHHHHHHHH'],
    [3, 4, 'HHHHHHHHHHH'],
    [4, 4, 'HHHHHHHHKKH'],
    [5, 4, 'HH'],
    [5, 13, 'HH'],
    [6, 4, 'HH'],
    [6, 13, 'HH'],
    [7, 4, 'HH'],
    [7, 13, 'HH'],
    [8, 4, 'HH'],
    [8, 13, 'HH'],
    [9, 4, 'HHHHHHHHHHH'],
    [10, 4, 'HHHHHHHHHHH'],
  ]),
};

/** PYRO's long braid down the back; PHANTOM's cloak edge behind the back arm. */
export const FOLK_BRAID: readonly string[] = sparseLayer([
  [6, 4, 'EE'],
  [7, 4, 'EE'],
  [8, 4, 'EE'],
  [9, 4, 'EE'],
  [10, 4, 'EE'],
  [11, 4, 'E'],
  [12, 4, 'E'],
  [13, 4, 'E'],
]);

export const FOLK_CLOAK: readonly string[] = sparseLayer([
  [10, 2, 'HH'],
  [11, 2, 'HH'],
  [12, 2, 'HH'],
  [13, 2, 'HH'],
  [14, 2, 'HH'],
  [15, 2, 'HK'],
  [16, 2, 'HK'],
  [17, 2, 'HK'],
  [18, 2, 'HK'],
  [19, 2, 'HK'],
]);

/** Khăn rằn tail hanging from the neck knot, swinging with the stride. */
export const FOLK_TAIL: readonly string[] = sparseLayer([
  [10, 14, 'H'],
  [11, 14, 'K'],
  [12, 15, 'H'],
]);

export interface Pose {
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

/** The one pose table for the sheet, in DESIGN pixels (half the old sheet
 *  numbers): row 0 is the 8-frame walk, row 1 holds idle breathing (0-3,
 *  blink on 3), the dash lunge (4), the shooting stance (5) and the hit (6).
 *  Same frame meanings the old shape-drawn folkSheet used. */
export function folkPose(f: number, row: number): Pose {
  if (row === 0) {
    const ph = (f / 8) * Math.PI * 2;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    return {
      a: Math.round(s * 2),
      aLift: c > 0.4 ? 1 : 0,
      b: Math.round(-s * 2),
      bLift: c < -0.4 ? 1 : 0,
      bob: Math.abs(s) > 0.9 ? 1 : 0,
      swing: Math.round(s * 2),
      blink: false,
      flap: f % 4 < 2 ? 0 : 1,
      dash: false,
    };
  }
  if (f === 4) {
    return { a: 3, aLift: 1, b: -3, bLift: 0, bob: 1, swing: -1, blink: false, flap: 1, dash: true };
  }
  if (f === 5) {
    // Shooting: braced stance, shoulders kicked back by the recoil
    return { a: 2, aLift: 0, b: -2, bLift: 0, bob: 0, swing: -1, blink: false, flap: 1, dash: false, lean: -1 };
  }
  if (f === 6) {
    // Hit: knocked back, wincing
    return { a: -1, aLift: 1, b: -2, bLift: 0, bob: 1, swing: 2, blink: false, flap: 0, dash: false, lean: -1, hurt: true };
  }
  const i = f % 4;
  return { a: 1, aLift: 0, b: -1, bLift: 0, bob: i >= 2 ? 1 : 0, swing: 0, blink: f === 3, flap: i % 2 ? 1 : 0, dash: false };
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Template regions in DESIGN coords (x1/y1 exclusive). The torso is split
 * so it never carries a copy of either arm: the arm rects are stamped
 * separately and would otherwise leave a ghost behind when the arm moves
 * (dash) or swings (walk).
 */
const R = {
  head: { x0: 5, y0: 1, x1: 14, y1: 9 },
  torso: [
    { x0: 4, y0: 10, x1: 15, y1: 16 },
    { x0: 15, y0: 14, x1: 16, y1: 16 },
  ],
  armBack: { x0: 2, y0: 10, x1: 4, y1: 16 },
  armFront: [
    { x0: 15, y0: 10, x1: 16, y1: 13 },
    { x0: 14, y0: 13, x1: 16, y1: 14 },
  ],
  legBackBody: { x0: 5, y0: 16, x1: 9, y1: 23 },
  legBackFoot: { x0: 5, y0: 23, x1: 9, y1: 24 },
  legFrontBody: { x0: 10, y0: 16, x1: 14, y1: 23 },
  legFrontFoot: { x0: 10, y0: 23, x1: 15, y1: 24 },
  scarf: { x0: 5, y0: 9, x1: 14, y1: 10 },
  hat: { x0: 2, y0: 0, x1: 18, y1: 11 },
  braid: { x0: 4, y0: 6, x1: 6, y1: 14 },
  cloak: { x0: 2, y0: 10, x1: 4, y1: 20 },
  tail: { x0: 13, y0: 10, x1: 16, y1: 13 },
};

/** Compose one 40x52 frame map from the template: shift each region by its
 *  Pose offset on the 20x26 design grid, then upscale 2x so every design
 *  pixel becomes a 2x2 sheet block (survives the 2:1 world-to-virtual
 *  downsample exactly). */
export function folkFrameMap(style: FolkStyle, p: Pose): string[] {
  const lean = p.lean ?? 0;
  const grid: string[][] = Array.from({ length: FOLK_DH }, () => new Array<string>(FOLK_DW).fill('.'));
  const stamp = (src: readonly string[], r: Rect, dx: number, dy: number): void => {
    for (let y = r.y0; y < r.y1; y++)
      for (let x = r.x0; x < r.x1; x++) {
        const ch = src[y][x];
        if (ch === '.' || ch === undefined) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= FOLK_DW || ty >= FOLK_DH) continue;
        grid[ty][tx] = ch;
      }
  };
  if (style.hat === 'TURBAN') stamp(FOLK_BRAID, R.braid, lean - p.flap, p.bob);
  if (style.hat === 'HOOD') stamp(FOLK_CLOAK, R.cloak, lean - p.flap, p.bob);
  stamp(FOLK_TEMPLATE, R.legBackBody, lean + p.b, p.bob - p.bLift);
  stamp(FOLK_TEMPLATE, R.legBackFoot, lean + p.b, -p.bLift);
  stamp(FOLK_TEMPLATE, R.legFrontBody, lean + p.a, p.bob - p.aLift);
  stamp(FOLK_TEMPLATE, R.legFrontFoot, lean + p.a, -p.aLift);
  stamp(FOLK_TEMPLATE, R.armBack, lean + p.swing, p.bob);
  for (const r of R.torso) stamp(FOLK_TEMPLATE, r, lean, p.bob);
  const armDx = lean + (p.dash ? -3 : 0);
  for (const r of R.armFront) stamp(FOLK_TEMPLATE, r, armDx, p.bob);
  stamp(FOLK_TEMPLATE, R.scarf, lean, p.bob);
  stamp(FOLK_TAIL, R.tail, lean + p.flap, p.bob);
  stamp(FOLK_TEMPLATE, R.head, lean, p.bob);
  stamp(FOLK_HATS[style.hat], R.hat, lean, p.bob);
  // Eyes: blink closes them to a lid line, hurt squeezes them shut and
  // bruises both cheeks. Both eyes move with lean/bob like the head.
  const ey = FOLK_EYES[0][1] + p.bob;
  for (const [ex0] of FOLK_EYES) {
    const ex = ex0 + lean;
    if (p.blink) {
      grid[ey][ex] = 'S';
      grid[ey][ex + 1] = 'S';
      grid[ey + 1][ex] = 's';
      grid[ey + 1][ex + 1] = 's';
    } else if (p.hurt) {
      grid[ey][ex] = 's';
      grid[ey][ex + 1] = 's';
      grid[ey + 1][ex] = 's';
      grid[ey + 1][ex + 1] = 's';
    }
  }
  if (p.hurt) {
    grid[ey + 2][6 + lean] = 'E';
    grid[ey + 2][11 + lean] = 'E';
  }
  // Upscale 2x: each design pixel becomes a 2x2 sheet block.
  const out: string[] = [];
  for (let y = 0; y < FOLK_DH; y++) {
    const row = grid[y].map((ch) => ch + ch).join('');
    out.push(row, row);
  }
  return out;
}
