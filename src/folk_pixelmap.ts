// Player body as hand-placed pixel maps (Stardew Valley style pilot, player only).
//
// One 40x52 template (idle frame 0, no hat) + one sparse hat layer per operator.
// Each of the 16 sheet frames is composed by shifting template regions (legs, arms,
// torso, head, scarf) by the quantised Pose offsets - no shape calls, no realtime math:
// the maps are built once when the sheet bakes. 1 map px = 1 world unit; the frame is
// 40 wide, 52 tall, feet on row 46, centre column 18. The front hand sits at sheet
// (CX+11, 26) so the gun mount (player.ts) lands on it; the scarf band sits on rows
// 18-19 (neckY) and the head/shoulders of idle frame 0 sit inside the portrait crop
// (x 4..36, y 0..32 of the frame).
//
// Palette: 8 colours per operator. 'Y' is the eye: it reuses the darkest colour,
// except PHANTOM where it reuses the shirt light (pale eyes under the hood).
// Light comes from the top-left: 'L' is the warm-lit edge, 'K' the cool-shifted
// shadow side. No pure black (#000000) or pure white anywhere.

import type { OperatorId } from './types';

export interface FolkStyle {
  shirt: string;
  pants: string;
  skin: string;
  hat: 'NON_LA' | 'BANDANA' | 'TURBAN' | 'HOOD';
  hatColor: string;
}

export const FOLK: Record<OperatorId, FolkStyle> = {
  VANGUARD: { shirt: '#3d5488', pants: '#26221e', skin: '#c98e5c', hat: 'NON_LA', hatColor: '#e2cf96' },
  TECHNICIAN: { shirt: '#86643e', pants: '#2a2620', skin: '#d29a68', hat: 'BANDANA', hatColor: '#3a6a5a' },
  PYRO: { shirt: '#8e322b', pants: '#26221e', skin: '#e0ad80', hat: 'TURBAN', hatColor: '#c9443a' },
  PHANTOM: { shirt: '#2e2c36', pants: '#18171c', skin: '#c99468', hat: 'HOOD', hatColor: '#363440' },
};

/** Per-operator map palette: S skin, s skin shadow, A shirt, L shirt light (warm),
 *  K shirt dark (cool), P pants, H hat, E darkest (hair/eye/mouth), Y eye. */
export const FOLK_PAL: Record<OperatorId, Record<string, string>> = {
  VANGUARD: { S: '#c98e5c', s: '#a06848', A: '#3d5488', L: '#7590bd', K: '#2b3c60', P: '#26221e', H: '#e2cf96', E: '#1c1612', Y: '#1c1612' },
  TECHNICIAN: { S: '#d29a68', s: '#a87c50', A: '#86643e', L: '#ab8a5c', K: '#5a4630', P: '#2a2620', H: '#3a6a5a', E: '#1c1612', Y: '#1c1612' },
  PYRO: { S: '#e0ad80', s: '#b0825e', A: '#8e322b', L: '#b05244', K: '#5f2326', P: '#26221e', H: '#c9443a', E: '#1c1612', Y: '#1c1612' },
  PHANTOM: { S: '#c99468', s: '#a06e4a', A: '#2e2c36', L: '#4a4758', K: '#1e1c26', P: '#18171c', H: '#363440', E: '#1c1612', Y: '#4a4758' },
};

/** Centre column of the 40-wide frame; the foot row. Kept as names, not literals. */
export const FOLK_CX = 18;
export const FOLK_FOOT = 46;

/** Template: idle frame 0, no hat. 52 rows x 40 chars, '.' is transparent.
 *  Head y8-17 (eye 2x2 at x22-23, y13-14; nose sticks out to x25; mouth 1px at
 *  x23, y16), scarf band y18-19, shoulders y20, torso y20-31, belt y32-33,
 *  legs y34-45, feet y46-47. Back arm hangs at x9-11 (sleeve y20-24, bare
 *  forearm y25-28, fist y29-30); front arm bends forward from the shoulder
 *  (upper arm x25-27, forearm y26-27, hand x28-31 with the palm at (29, 26)). */
export const FOLK_TEMPLATE: readonly string[] = [
  "........................................",
  "........................................",
  "........................................",
  "........................................",
  "........................................",
  "........................................",
  "........................................",
  "........................................",
  "................EEEEEE..................",
  "...............EEEEEEEE.................",
  "..............EESSSSSSSS................",
  "..............EESSSSSSSSS...............",
  "..............EESSSSSSSSS...............",
  "..............EESSSSSSYYS...............",
  "..............EESSSSSSYYSS..............",
  "..............EESSSSSSsSSS..............",
  "..............EESSSSSSSES...............",
  "..............Essssssssss...............",
  "............HKHKHKHKHKHKHK..............",
  "............KHKHKHKHKHKHKH..............",
  "..........AALAAAAKsssKAAAAKK............",
  "..........AALAAAAAAAAAAAAAAA............",
  "..........AALAAAAAAAHAAAAAAA............",
  "..........AALAAAAAAAAAAAAAAA............",
  "..........AALAALAAAAAAAAAAAA............",
  "..........SSLAAAAALAAAAAAAAA............",
  "..........SSLAAAAAAAHAAAAAKSSSSS........",
  "..........SSLKAAKAAAAAAKAAKSSSSS........",
  "..........SSLAKAAAAAAAAAAKKKSSSS........",
  ".........SSSLAAAAAAAAAAAAKKK.SS.........",
  ".........SSSLAAAAAAAHAAAAKKK............",
  "...........LAAAAAAAAAAAAAAAKK...........",
  "...........PPPPPPPPHHPPPPPPPP...........",
  "...........PPPPPPPPPPPPPPPPPP...........",
  "...........PPPPPP..PPPPPP...............",
  "...........PPPPPP..PPPPPP...............",
  "...........PPEPPP..PPPPPP...............",
  "...........PPPPPP..PEPPPP...............",
  "...........PPPPEP..PPPPPP...............",
  "...........PPPPPP..PPEPPP...............",
  "...........PEPPPP..PPPPPP...............",
  "...........PPPPPP..PEPPPP...............",
  "...........PPPEPP..PPPPPP...............",
  "...........PPPPPP..PPPEPP...............",
  "...........PPPPPP..PPPPPP...............",
  "...........PPPPPP..PPPPPP...............",
  "..........SSSESSS..SSESSSS..............",
  "..........SSSSSS...SSSSS................",
  "........................................",
  "........................................",
  "........................................",
  "........................................",
];

/** Sparse layer from [row, x0, text] runs ('.' left out). */
function sparseLayer(rows: [number, number, string][]): string[] {
  const grid: string[][] = Array.from({ length: 52 }, () => new Array<string>(40).fill('.'));
  for (const [y, x0, row] of rows)
    for (let i = 0; i < row.length; i++) grid[y][x0 + i] = row[i];
  return grid.map((r) => r.join(''));
}

/** One hat layer per operator, stamped over the head: nón lá, bandana, khăn xếp, hood. */
export const FOLK_HATS: Record<FolkStyle['hat'], readonly string[]> = {
  NON_LA: sparseLayer([
    [2, 17, "HHH"],
    [3, 15, "HHHHHHH"],
    [4, 14, "HHHHHHHHH"],
    [5, 13, "HHHHHHHHHHH"],
    [6, 12, "HHHHHHHHHHHHH"],
    [7, 11, "HHHHHHHHHHHHHHH"],
    [8, 10, "HHHHHHHHHHHHHHHPP"],
    [9, 9, "HHHHHHHHHHHHHHHHHPP"],
    [10, 8, "HHHHHHHHHHHHHHHHHHPPP"],
    [11, 7, "PHHHHHHHHHHHHHHHHHHHHHP"],
    [12, 9, "E"],
    [14, 9, "E"],
    [16, 9, "E"],
  ]),
  BANDANA: sparseLayer([
    [8, 15, "HHHHHHHHH"],
    [9, 14, "HHHHKHHHHHH"],
    [10, 13, "HHH.......HH"],
    [11, 12, "H.H"],
    [12, 12, "H"],
    [13, 12, "H"],
    [14, 11, "K"],
  ]),
  TURBAN: sparseLayer([
    [4, 18, "HHH"],
    [5, 17, "HHHHH"],
    [6, 16, "HHHHHHH"],
    [7, 14, "HHHHHHHHHHH"],
    [8, 13, "HHKHHHKHHHKHH"],
    [9, 13, "HHHHKHHHKHHHH"],
    [10, 14, "HHHHHHHHHHH"],
    [11, 14, "HH........H"],
  ]),
  HOOD: sparseLayer([
    [4, 16, "HHHHHH"],
    [5, 14, "HHHHHHHHHH"],
    [6, 13, "HHHHHHHHHHHH"],
    [7, 13, "HHHHHHHHHHHHH"],
    [8, 13, "HHHHHHHHHHHKH"],
    [9, 13, "HHHssssssssHH"],
    [10, 13, "HHHssssssssHH"],
    [11, 13, "HHH........HH"],
    [12, 13, "HHH........HH"],
    [13, 13, "HHH........HH"],
    [14, 13, "HHH........HH"],
    [15, 13, "HHH........HH"],
    [16, 13, "HHH........HH"],
    [17, 13, "HHHHHHHHHHHHH"],
    [18, 13, "HHHHHHHHHHHHH"],
    [19, 13, "HHHHHHHHHHHHH"],
  ]),
};

/** PYRO's long braid down the back; PHANTOM's cloak edge behind the back arm. */
export const FOLK_BRAID: readonly string[] = sparseLayer([
    [12, 11, "EE"],
    [13, 11, "EE"],
    [14, 11, "EE"],
    [15, 11, "EE"],
    [16, 11, "EE"],
    [17, 11, "E"],
    [18, 11, "E"],
    [19, 11, "E"],
]);

export const FOLK_CLOAK: readonly string[] = sparseLayer([
    [20, 8, "HHHHHHK"],
    [21, 8, "HHHHHHK"],
    [22, 8, "HHHHHHK"],
    [23, 8, "HHHHHHK"],
    [24, 8, "HHHHHHK"],
    [25, 8, "HHHHHHK"],
    [26, 8, "HHHHHHK"],
    [27, 8, "HHHHHHK"],
    [28, 8, "HHHHHHK"],
    [29, 8, "HHHHHHK"],
    [30, 8, "HHHHHHK"],
    [31, 8, "HHHHHHK"],
]);

/** Khăn rằn tail hanging from the neck knot, swinging with the stride. */
export const FOLK_TAIL: readonly string[] = sparseLayer([
    [20, 26, "H"],
    [21, 26, "K"],
    [22, 27, "H"],
    [23, 27, "K"],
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

/** The one pose table for the sheet: row 0 is the 8-frame walk, row 1 holds idle
 *  breathing (0-3, blink on 3), the dash lunge (4), the shooting stance (5) and
 *  the hit (6). Same numbers the old shape-drawn folkSheet used. */
export function folkPose(f: number, row: number): Pose {
  if (row === 0) {
    const ph = (f / 8) * Math.PI * 2;
    const s = Math.sin(ph);
    const c = Math.cos(ph);
    return {
      a: Math.round(s * 4),
      aLift: c > 0.4 ? 2 : 0,
      b: Math.round(-s * 4),
      bLift: c < -0.4 ? 2 : 0,
      bob: Math.abs(s) > 0.9 ? 2 : 0,
      swing: Math.round(s * 3),
      blink: false,
      flap: f % 4 < 2 ? 0 : 2,
      dash: false,
    };
  }
  if (f === 4) {
    return { a: 6, aLift: 2, b: -6, bLift: 0, bob: 2, swing: -2, blink: false, flap: 2, dash: true };
  }
  if (f === 5) {
    // Shooting: braced stance, shoulders kicked back by the recoil
    return { a: 4, aLift: 0, b: -4, bLift: 0, bob: 0, swing: -2, blink: false, flap: 2, dash: false, lean: -2 };
  }
  if (f === 6) {
    // Hit: knocked back, wincing
    return { a: -2, aLift: 2, b: -4, bLift: 0, bob: 2, swing: 4, blink: false, flap: 0, dash: false, lean: -2, hurt: true };
  }
  const i = f % 4;
  return { a: 2, aLift: 0, b: -2, bLift: 0, bob: i >= 2 ? 2 : 0, swing: 0, blink: f === 3, flap: i % 2 ? 2 : 0, dash: false };
}

interface Rect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Template regions (x1/y1 exclusive). The torso is split so it never carries a
 * copy of either arm: the arm rects are stamped separately and would otherwise
 * leave a ghost behind when the arm moves (dash) or swings (walk).
 */
const R = {
  head: { x0: 13, y0: 8, x1: 26, y1: 18 },
  torso: [
    { x0: 12, y0: 20, x1: 25, y1: 34 },
    { x0: 11, y0: 31, x1: 12, y1: 34 },
    { x0: 25, y0: 20, x1: 29, y1: 21 },
    { x0: 25, y0: 28, x1: 28, y1: 34 },
  ],
  armBack: { x0: 9, y0: 20, x1: 12, y1: 31 },
  armFront: [
    { x0: 25, y0: 21, x1: 28, y1: 26 },
    { x0: 25, y0: 26, x1: 32, y1: 28 },
    { x0: 28, y0: 28, x1: 32, y1: 30 },
  ],
  legBackBody: { x0: 10, y0: 34, x1: 17, y1: FOLK_FOOT },
  legBackFoot: { x0: 10, y0: FOLK_FOOT, x1: 17, y1: FOLK_FOOT + 2 },
  legFrontBody: { x0: 18, y0: 34, x1: 26, y1: FOLK_FOOT },
  legFrontFoot: { x0: 18, y0: FOLK_FOOT, x1: 26, y1: FOLK_FOOT + 2 },
  scarf: { x0: 12, y0: 18, x1: 26, y1: 20 },
  hat: { x0: 7, y0: 0, x1: 30, y1: 20 },
  braid: { x0: 10, y0: 12, x1: 14, y1: 20 },
  cloak: { x0: 8, y0: 20, x1: 15, y1: 32 },
  tail: { x0: 25, y0: 20, x1: 28, y1: 24 },
};

/** Compose one 52x40 frame map from the template: shift each region by its Pose offset. */
export function folkFrameMap(style: FolkStyle, p: Pose): string[] {
  const lean = p.lean ?? 0;
  const grid: string[][] = Array.from({ length: 52 }, () => new Array<string>(40).fill('.'));
  const stamp = (src: readonly string[], r: Rect, dx: number, dy: number): void => {
    for (let y = r.y0; y < r.y1; y++)
      for (let x = r.x0; x < r.x1; x++) {
        const ch = src[y][x];
        if (ch === '.' || ch === undefined) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= 40 || ty >= 52) continue;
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
  const armDx = lean + (p.dash ? -6 : 0);
  for (const r of R.armFront) stamp(FOLK_TEMPLATE, r, armDx, p.bob);
  stamp(FOLK_TEMPLATE, R.scarf, lean, p.bob);
  stamp(FOLK_TAIL, R.tail, lean + p.flap, p.bob);
  stamp(FOLK_TEMPLATE, R.head, lean, p.bob);
  stamp(FOLK_HATS[style.hat], R.hat, lean, p.bob);
  // Eyes: blink closes them to a lid line, hurt squeezes them shut and bruises the cheek.
  const ex = FOLK_CX + 4 + lean;
  const ey = 13 + p.bob;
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
    grid[ey + 2][ex - 1] = 'E';
    grid[ey + 2][ex] = 'E';
  }
  return grid.map((row) => row.join(''));
}
