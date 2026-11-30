// Player body as hand-placed pixel maps (Stardew Valley style pilot, player only).
//
// REDO 2 of step 1: round 1 (20x26 design, f4cbfbc) passed every numeric check
// yet still looked bad live (user zoom screenshot): the hat was still wider than
// the shoulders and flat pale yellow, the face a narrow strip under the brim, the
// body squat with short legs, the shirt a flat blue slab, the gun a black/red
// blob, and a big dark smear under the feet. Two root causes the round-1 fix
// missed: (1) the design grid itself was wrong — 20 wide x 26 tall is squatter
// than Stardew's 16x32, so no amount of shading could make the body tall and
// lean; (2) finish()'s 1-sheet-px outline is dropped by phase in the live 2:1
// downsample, so the sprite had no visible outline at game size. This pass
// redraws on the TRUE Stardew grid, 16 wide x 32 tall, and draws the outline
// INTO the design map (1 design px = 2 sheet px = 1 virtual px, survives the
// downsample whole); makeSheet therefore skips finish() for the folk sheet
// (tints and portrait are unaffected — they are built from the sheet canvas).
//
// REDO 3 (round 2 still failed the user's zoom screenshot, 2026-11-30): the
// eyes were two wide BLUE blocks (Y duplicated the navy shirt shadow, so at
// game size they read as sunglasses), the hair a flat brown helmet with no
// highlight or locks, the shirt/pants/skin flat single-colour slabs, the legs
// short, the torso + arms 14 wide, the boots the same dark brown as the pants,
// and the rifle a long thin tube floating off the chest with no visible hand.
// This pass: 1-design-px EYES in the darkest colour (1px dots, skin all
// around), round puffy hair with a sunlit 's' cluster top-left + 'E' shade
// bottom-right + side locks + a centre fringe dip, hue-shifted shading that
// must read at game size (shirt L edge + K fold line + K shadow band with an
// 'A' rim column so the E outline reads, pants 's' highlight stripe down the
// lit thigh, skin shadow under the hairline), longer legs (belt y16, legs
// y17-27) and a narrower body (torso 6 wide, arms tucked to x2-3/x11-12), tan
// boots with a sole row, and the rifle/shotgun shortened with two skin hands
// baked into the gun drawing itself (sprite_gen drawGunFlat) so a hand reads
// on the grip and on the fore-end at every aim angle.
//
// Proportions (Stardew farmer sheet, viewed before drawing): head (hair + face)
// y0-8, face y4-8 fully open, two 1-design-px dark eyes, narrow shoulders,
// torso y10-15, belt y16, LONG legs y17-27, boots y28-31. The nón lá
// is GONE (user instruction 2026-11-30): VANGUARD now wears big round warm-brown
// hair like the Stardew farmer — the hat was eating the face and breaking the
// head proportions, and no other hat replaces it. Bandana / turban / hood stay
// for the other three operators only because they leave the face fully open
// (bandana and turban end above the forehead, the hood frames the face from the
// sides); each was checked at game size in the preview.
//
// Layout (design rows): hair y0-3 + sideburns y4-6, face y4-8 (eyes y6, mouth
// y7, chin y8), scarf y9 (= sheet rows 18-19, neckY), shoulders y10, belt y17,
// legs y18-27, boots y28-31 (= sheet rows 62-63, FOLK_FOOT). The front hand sits
// at design (12-13,13) = sheet (24-27,26-27); the mount offset from the frame
// centre is +10 world, so FOLK_FRAME.handX stays 11 as before.
//
// Palette: 8 colours per operator. 'H' is hair (VANGUARD) or headgear (others);
// 'E' is the darkest colour and doubles as the in-map outline, hair base, boot
// soles, mouth and EYES. Light comes from the top-left: 'L' is the warm/cyan-lit
// edge, 'K' the cool-shifted shadow side (shirt), 'E' the shadow on the brown
// trousers (navy on brown read as a stripe, so trousers shade with E, not K).
// The trousers also carry a 1px 's' highlight stripe down the lit (left)
// thigh, and the shirt's shadow side ends in an 'A' rim column so the 'E'
// outline reads against mid-blue instead of dark navy. Boots are tan leather
// ('s' base, 'S' highlight, 'E' sole) so they separate from the dark trousers
// at game size. No pure black (#000000) or pure white anywhere. Cheeks reuse
// 's' (warm skin shadow) as blush so no 9th colour is needed.

import type { OperatorId } from './types';

export interface FolkStyle {
  shirt: string;
  pants: string;
  skin: string;
  hat: 'HAIR' | 'BANDANA' | 'TURBAN' | 'HOOD';
  hatColor: string;
}

export const FOLK: Record<OperatorId, FolkStyle> = {
  VANGUARD: { shirt: '#4a6db0', pants: '#4a3826', skin: '#d9a06c', hat: 'HAIR', hatColor: '#6e3f1e' },
  TECHNICIAN: { shirt: '#9a6a38', pants: '#3a2c20', skin: '#e0aa72', hat: 'BANDANA', hatColor: '#4a8a6a' },
  PYRO: { shirt: '#b03a2a', pants: '#3a2c20', skin: '#e8b088', hat: 'TURBAN', hatColor: '#d84a38' },
  PHANTOM: { shirt: '#453e52', pants: '#241f28', skin: '#d9a06c', hat: 'HOOD', hatColor: '#4a4658' },
};

/** Per-operator map palette: S skin, s skin shadow/blush, A shirt, L shirt
 *  light (warm or cyan), K shirt dark (cool navy/violet), P pants, H hair /
 *  headgear, E darkest (hair base / outline / boot sole / mouth / eye). */
export const FOLK_PAL: Record<OperatorId, Record<string, string>> = {
  VANGUARD: { S: '#d9a06c', s: '#a86a42', A: '#4a6db0', L: '#82b4e6', K: '#2c3f6e', P: '#4a3826', H: '#6e3f1e', E: '#241812' },
  TECHNICIAN: { S: '#e0aa72', s: '#b07a48', A: '#9a6a38', L: '#c89a58', K: '#5e4024', P: '#3a2c20', H: '#4a8a6a', E: '#241812' },
  PYRO: { S: '#e8b088', s: '#b57e52', A: '#b03a2a', L: '#e06850', K: '#6e2018', P: '#3a2c20', H: '#d84a38', E: '#241812' },
  PHANTOM: { S: '#d9a06c', s: '#a86a42', A: '#453e52', L: '#6a6280', K: '#221e2c', P: '#241f28', H: '#4a4658', E: '#241812' },
};

/** Centre column of the 32-wide sheet frame; the foot row (sheet coords). */
export const FOLK_CX = 16;
export const FOLK_FOOT = 62;
/** Design grid: the template is drawn on this grid and upscaled 2x. */
export const FOLK_DW = 16;
export const FOLK_DH = 32;
/** Eyes in design coords: two 1-px dark dots on row 6 (x6 and x9: 2 skin px
 *  to each side, 2 skin px between — skin all around, never a blue slab). */
export const FOLK_EYES: readonly (readonly [number, number])[] = [[6, 6], [9, 6]];

/** Template: idle frame 0, no headgear. 32 rows x 16 chars, '.' is transparent.
 *  Rows y0-3 are the hair BASE in 'E' (darkest, same for every operator): each
 *  headgear layer stamps its own colours over it, so a layer that misses a
 *  pixel shows dark hair, never a hole. Face y4-8 (eyes 1px 'E' at (6,6) and
 *  (9,6) with skin all around, hairline shadow 's' at (9-10,4), cheeks 's' at
 *  (4,7)/(11,7), mouth 2px at (7-8,7), chin y8), scarf band y9, shoulders y10
 *  (x4-11), torso y11-15 x5-10 (lit edge L x5, fold line K x7 y12-14, button H
 *  at (7,11), shadow band K x9, rim column A x10 so the E outline reads),
 *  belt y16, legs y17-27 (lit thigh stripe 's' on the outer left edge, shade E
 *  on the inner edges), boots y28-31 (tan 's' with 'S' highlight, 'E' soles,
 *  1px gap between the boots). Back arm hangs at x2-3 (sleeve y10-12, bare
 *  forearm y13-14, fist y15); front arm bends forward from the shoulder
 *  (upper arm x11-12 y10-11, forearm + hand x12-13 y12-13). */
export const FOLK_TEMPLATE: readonly string[] = [
  '.......EE.......',
  '.....EEEEEE.....',
  '....EEEEEEEE....',
  '....EEEEEEEE....',
  '...ESSSSSssSE...',
  '...ESSSSSSSSE...',
  '...ESSESSESSE...',
  '....sSSEESSs....',
  '....sSSSSSSs....',
  '....HKHKHKHK....',
  '..AALAAAAKKAA...',
  '..AA.LAHAKAAA...',
  '..AA.LAKAKA.SS..',
  '..SS.LAKAKA.SS..',
  '..SS.LAKAKA.....',
  '..SS.LAAAKA.....',
  '.....PPHHPP.....',
  '.....sP..PP.....',
  '.....sE..EP.....',
  '.....sP..PP.....',
  '.....sE..EP.....',
  '.....sP..PP.....',
  '.....sE..EP.....',
  '.....sP..PP.....',
  '.....sE..EP.....',
  '.....sP..PP.....',
  '.....sE..EP.....',
  '.....PP..PP.....',
  '....Sss..Sss....',
  '....ssE..ssE....',
  '....ssE..ssE....',
  '....EEE..EEE....',
];

/** Sparse layer from [row, x0, text] runs ('.' left out). */
function sparseLayer(rows: [number, number, string][]): string[] {
  const grid: string[][] = Array.from({ length: FOLK_DH }, () => new Array<string>(FOLK_DW).fill('.'));
  for (const [y, x0, row] of rows)
    for (let i = 0; i < row.length; i++) grid[y][x0 + i] = row[i];
  return grid.map((r) => r.join(''));
}

/** One head layer per operator, stamped over the head. The HAIR is a big round
 *  warm-brown dome (Stardew farmer): a sunlit 's' cluster on the top-left
 *  (rows 0-2, a diagonal band so it reads at game size, not 2 stray pixels),
 *  'E' shade on the bottom-right corner, side locks down to row 6 framing the
 *  face, and a centre fringe dip at (7-8,4) so the hairline is not a straight
 *  bar; the bandana knots at the back, the turban wraps down to y4, the hood
 *  leaves the face open at x5-10. Every layer fully covers the template hair
 *  base (y0 x7-8, y1 x5-10, y2-3 x4-11) so no dark base pixel peeks through
 *  — except the hood, whose y3 row is full-width. */
export const FOLK_HATS: Record<FolkStyle['hat'], readonly string[]> = {
  HAIR: sparseLayer([
    [0, 5, 'ssHHH'],
    [1, 4, 'sHHHHHHH'],
    [2, 3, 'sHHHHHHHHH'],
    [3, 3, 'HHHHHHHHHE'],
    [4, 3, 'H'],
    [4, 7, 'HH'],
    [4, 12, 'H'],
    [5, 3, 'H'],
    [5, 12, 'H'],
    [6, 3, 'H'],
    [6, 12, 'H'],
  ]),
  BANDANA: sparseLayer([
    [0, 6, 'HHHH'],
    [1, 4, 'HHHHHHHH'],
    [2, 3, 'HHHHHHHHHH'],
    [3, 3, 'HHKHHKHHHH'],
    [5, 2, 'H'],
    [6, 2, 'K'],
    [7, 2, 'H'],
  ]),
  TURBAN: sparseLayer([
    [0, 6, 'HHH'],
    [1, 4, 'HHHHHHHH'],
    [2, 3, 'HHKHHHKHHH'],
    [3, 3, 'HKHHKHHKHH'],
    [4, 3, 'HHHHHHHHHH'],
  ]),
  HOOD: sparseLayer([
    [0, 6, 'HHHH'],
    [1, 4, 'HHHHHHHH'],
    [2, 3, 'HHHHHHHHHH'],
    [3, 3, 'HHHHHHHHHH'],
    [4, 3, 'HH'],
    [4, 11, 'HH'],
    [5, 3, 'HH'],
    [5, 11, 'HH'],
    [6, 3, 'HH'],
    [6, 11, 'HH'],
    [7, 3, 'HH'],
    [7, 11, 'HH'],
    [8, 3, 'HH'],
    [8, 11, 'HH'],
    [9, 3, 'HHHHHHHHHH'],
  ]),
};

/** PYRO's long braid down the back; PHANTOM's cloak edge behind the back arm. */
export const FOLK_BRAID: readonly string[] = sparseLayer([
  [5, 1, 'EE'],
  [6, 1, 'EE'],
  [7, 1, 'EE'],
  [8, 1, 'EE'],
  [9, 1, 'EE'],
  [10, 2, 'E'],
  [11, 2, 'E'],
  [12, 2, 'E'],
  [13, 2, 'E'],
]);

export const FOLK_CLOAK: readonly string[] = sparseLayer([
  [10, 0, 'HH'],
  [11, 0, 'HH'],
  [12, 0, 'HK'],
  [13, 0, 'HK'],
  [14, 0, 'HK'],
  [15, 0, 'HK'],
  [16, 0, 'HK'],
  [17, 0, 'HK'],
  [18, 0, 'HK'],
  [19, 0, 'HK'],
]);

/** Khăn rằn tail hanging from the neck knot, swinging with the stride. */
export const FOLK_TAIL: readonly string[] = sparseLayer([
  [10, 13, 'H'],
  [11, 13, 'K'],
  [12, 14, 'H'],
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

/** The one pose table for the sheet, in DESIGN pixels: row 0 is the 8-frame
 *  walk, row 1 holds idle breathing (0-3, blink on 3), the dash lunge (4),
 *  the shooting stance (5) and the hit (6). Same frame meanings the old
 *  shape-drawn folkSheet used. The back-arm swing is only ±1 design px: at
 *  ±2 the arm slid off the grid (x-1) on the back swing and hid behind the
 *  torso on the forward swing. */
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
      swing: Math.round(s * 1),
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
 * (dash) or swings (walk). Redo 3: torso 6 wide (x5-10) + shoulder row
 * x4-11, belt y16, legs x5-6/x9-10 y17-27, boots x4-6/x9-11 y28-31; the
 * back arm moved to x2-3 and the front arm to x11-13 so the whole body is
 * 2 design px narrower; the tail moved to x13-14 so it never covers the
 * front hand at (12-13,13).
 */
const R = {
  head: { x0: 3, y0: 0, x1: 13, y1: 9 },
  torso: [{ x0: 4, y0: 10, x1: 12, y1: 17 }],
  armBack: { x0: 2, y0: 10, x1: 4, y1: 16 },
  armFront: [
    { x0: 11, y0: 10, x1: 13, y1: 12 },
    { x0: 12, y0: 12, x1: 14, y1: 14 },
  ],
  legBackBody: { x0: 5, y0: 17, x1: 7, y1: 28 },
  legBackFoot: { x0: 4, y0: 28, x1: 7, y1: 32 },
  legFrontBody: { x0: 9, y0: 17, x1: 11, y1: 28 },
  legFrontFoot: { x0: 9, y0: 28, x1: 12, y1: 32 },
  scarf: { x0: 4, y0: 9, x1: 12, y1: 10 },
  hat: { x0: 0, y0: 0, x1: 16, y1: 11 },
  braid: { x0: 1, y0: 5, x1: 3, y1: 14 },
  cloak: { x0: 0, y0: 10, x1: 2, y1: 20 },
  tail: { x0: 13, y0: 10, x1: 15, y1: 13 },
};

/** Compose one 32x64 frame map from the template: shift each region by its
 *  Pose offset on the 16x32 design grid, ring the silhouette with a 1-design-px
 *  outline in 'E' (the darkest colour), then upscale 2x so every design
 *  pixel becomes a 2x2 sheet block (survives the 2:1 world-to-virtual
 *  downsample exactly). The outline is drawn from the pre-outline grid so it
 *  never chains wider than 1 design px; there is no row under the soles, so
 *  no outline is added below the feet. */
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
  // Eyes: 1-design-px dark dots from the template; blink closes each to a
  // lid line, hurt squeezes them shut and bruises both cheeks. Both eyes
  // move with lean/bob like the head.
  const ey = FOLK_EYES[0][1] + p.bob;
  for (const [ex0] of FOLK_EYES) {
    const ex = ex0 + lean;
    if (p.blink) {
      grid[ey][ex] = 'S';
      grid[ey + 1][ex] = 's';
    } else if (p.hurt) {
      grid[ey][ex] = 's';
      grid[ey + 1][ex] = 's';
    }
  }
  if (p.hurt) {
    grid[ey + 2][4 + lean] = 'E';
    grid[ey + 2][11 + lean] = 'E';
  }
  // In-map outline: every empty design cell touching the silhouette (4-neigh)
  // becomes 'E'. 1 design px = 2 sheet px = 1 virtual px, so it stays a solid
  // 1px ring at game size, unlike finish()'s 1-sheet-px ring.
  const outlined: string[][] = grid.map((r) => r.slice());
  for (let y = 0; y < FOLK_DH; y++)
    for (let x = 0; x < FOLK_DW; x++) {
      if (grid[y][x] !== '.') continue;
      const near =
        (y > 0 && grid[y - 1][x] !== '.') ||
        (y < FOLK_DH - 1 && grid[y + 1][x] !== '.') ||
        (x > 0 && grid[y][x - 1] !== '.') ||
        (x < FOLK_DW - 1 && grid[y][x + 1] !== '.');
      if (near) outlined[y][x] = 'E';
    }
  // Upscale 2x: each design pixel becomes a 2x2 sheet block.
  const out: string[] = [];
  for (let y = 0; y < FOLK_DH; y++) {
    const row = outlined[y].map((ch) => ch + ch).join('');
    out.push(row, row);
  }
  return out;
}
