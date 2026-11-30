// The three chapters of Mùa Nước Đen, travelling upstream: Bến Đầu Nguồn → Rừng Đước → Đầu Nguồn.
// Each chapter is pure data plus an elevation function; DeltaWorld turns it into tide, floor and POIs.

import type { MapId } from './types';

export type RiverMapId = 'BEN_DAU_NGUON' | 'RUNG_DUOC' | 'DAU_NGUON';
export const RIVER_MAPS: RiverMapId[] = ['BEN_DAU_NGUON', 'RUNG_DUOC', 'DAU_NGUON'];
export const isRiverMap = (id: MapId): id is RiverMapId => (RIVER_MAPS as string[]).includes(id);

export type PoiKind = 'CACHE' | 'NOTE' | 'SHRINE' | 'BOAT' | 'SURVIVOR' | 'LANTERN' | 'BENCH' | 'GAUGE' | 'SKIFF';
export type SurvivorRole = 'HEALER' | 'LAMPWRIGHT' | 'FISHER';

export interface PoiSpec {
  id: string;
  kind: PoiKind;
  x: number;
  y: number;
  page?: string;
  name?: string;
  role?: SurvivorRole;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Houses only: see WallProp.houseStyle */
  style?: number;
}

export interface Seg {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface ChapterLayout {
  id: RiverMapId;
  chapter: 1 | 2 | 3;
  village: { x: number; y: number; r: number };
  houses: Rect[];
  boardwalks: Rect[];
  paths: Seg[];
  /** Small dished hollows (e.g. buried caches): forced elevation discs */
  stamps: { x: number; y: number; r: number; e: number }[];
  /** The seed this layout was generated from (generated worlds only): DeltaWorld grows its
   *  houses and groves from it, so the same seed always grows the same village */
  seed?: number;
  pois: PoiSpec[];
  lanterns: [number, number][];
  barrels: { x: number; y: number; v: 'FUEL' | 'CRYO' }[];
  /** Raw ground height 0..1 (water floods below the tide line, ~0.12 at ebb, ~0.43+ at flood) */
  elevation: (x: number, y: number) => number;
  ground: 'DELTA' | 'MANGROVE' | 'BLIGHT';
  water: 'RIVER' | 'BLACK';
  /** Chapter 3: wading in black water at night burns */
  blackWaterHurts: boolean;
  /** Zombie composition starts as if this many waves had already passed */
  waveOffset: number;
  /** Boss on the final night, and which */
  finalBoss: 'TYRANT' | 'OVERLORD';
  palmChance: number;
  mangroveMax: number;
}

// ------------------------------------------------------------------ shared noise helpers

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Carve a channel: lower `e` toward `bed` within `half` of the centre line, sloping out over `slope`. */
const carve = (e: number, dist: number, half: number, slope: number, bed: number) =>
  Math.min(e, bed + (e - bed) * Math.pow(smooth(half * 0.5, half + slope, dist), 1.2));

/** Raise a plateau toward `top` within radius r. */
const rise = (e: number, dist: number, r: number, top: number) => {
  const s = smooth(r * 0.6, r, dist);
  return Math.max(e, top * (1 - s) + e * s);
};

// ------------------------------------------------------------------ Chapter 1: Bến Đầu Nguồn

export const riverY = (x: number) => 1420 + 100 * Math.sin(x / 380 + 0.7);
const canalX = (y: number) => 1760 + 50 * Math.sin(y / 150);

const CH1: ChapterLayout = {
  id: 'BEN_DAU_NGUON',
  chapter: 1,
  village: { x: 1200, y: 760, r: 330 },
  houses: [
    { x: 960, y: 560, w: 150, h: 84 },
    { x: 1300, y: 540, w: 176, h: 92 },
    { x: 930, y: 860, w: 140, h: 84 },
    { x: 1350, y: 870, w: 150, h: 84 },
    { x: 1980, y: 940, w: 130, h: 74 },
  ],
  boardwalks: [
    { x: 1182, y: 1000, w: 44, h: 300 },
    { x: 1150, y: 1282, w: 108, h: 28 },
    { x: 1610, y: 540, w: 260, h: 34 },
  ],
  paths: [
    { x0: 1200, y0: 760, x1: 560, y1: 940 },
    { x0: 560, y0: 940, x1: 360, y1: 960 },
    { x0: 1200, y0: 760, x1: 1640, y1: 560 },
    { x0: 1640, y0: 560, x1: 2060, y1: 520 },
    { x0: 1200, y0: 760, x1: 2050, y1: 1000 },
    { x0: 1200, y0: 760, x1: 620, y1: 560 },
  ],
  stamps: [
    { x: 900, y: 1215, r: 26, e: 0.24 },
    { x: 2000, y: 1585, r: 26, e: 0.24 },
    { x: 1760, y: 760, r: 26, e: 0.24 },
  ],
  pois: [
    { id: 'note_stele', kind: 'NOTE', x: 1090, y: 760, page: 'stele' },
    { id: 'note_bottle', kind: 'NOTE', x: 610, y: 600, page: 'bottle' },
    { id: 'note_scarecrow', kind: 'NOTE', x: 2060, y: 470, page: 'scarecrow' },
    { id: 'note_pier', kind: 'NOTE', x: 1204, y: 1272, page: 'pier' },
    { id: 'note_radio', kind: 'NOTE', x: 340, y: 1010, page: 'radio' },
    { id: 'cache_west', kind: 'CACHE', x: 900, y: 1215, page: 'cache' },
    { id: 'cache_east', kind: 'CACHE', x: 2000, y: 1585, page: 'cache' },
    { id: 'cache_canal', kind: 'CACHE', x: 1760, y: 760, page: 'cache' },
    { id: 'boat', kind: 'BOAT', x: 1500, y: 1320, page: 'boat' },
    { id: 'shrine', kind: 'SHRINE', x: 560, y: 1492, page: 'shrine' },
    { id: 'survivor_healer', kind: 'SURVIVOR', x: 2045, y: 1040, page: 'healer', name: 'Bà Tư', role: 'HEALER' },
    { id: 'survivor_lamp', kind: 'SURVIVOR', x: 1680, y: 560, page: 'lampwright', name: 'Chú Sáu', role: 'LAMPWRIGHT' },
    { id: 'bench', kind: 'BENCH', x: 1300, y: 712, page: 'bench' },
    // Second-layer secret: the radio digits 7·3·1 point at the 73 mark on the pier's tide gauge
    { id: 'gauge', kind: 'GAUGE', x: 1246, y: 1296, page: 'source' },
  ],
  lanterns: [
    [1200, 530],
    [1500, 740],
    [1290, 975],
    [1090, 985],
    [880, 760],
    [1140, 660],
  ],
  barrels: [
    { x: 1110, y: 1040, v: 'FUEL' },
    { x: 1290, y: 1060, v: 'FUEL' },
    { x: 860, y: 620, v: 'FUEL' },
    { x: 1560, y: 660, v: 'FUEL' },
    { x: 1460, y: 1130, v: 'CRYO' },
    { x: 1520, y: 1150, v: 'CRYO' },
    { x: 760, y: 1180, v: 'CRYO' },
  ],
  elevation: (x, y) => {
    let e = 0.56 + (valueNoise(x / 260, y / 260) - 0.5) * 0.22 + (valueNoise(x / 90 + 40, y / 90) - 0.5) * 0.08;
    const halfW = 150 + 35 * Math.sin(x / 250);
    const riverT = smooth(halfW * 0.55, halfW + 230, Math.abs(y - riverY(x)));
    e = Math.min(e, 0.02 + (e - 0.02) * Math.pow(riverT, 1.25));
    if (y > 420) {
      const canalT = smooth(30, 150, Math.abs(x - canalX(y)));
      const fadeIn = smooth(400, 520, y);
      e = Math.min(e, 0.06 + (e - 0.06) * (1 - fadeIn * (1 - canalT)));
    }
    e = Math.min(e, 0.08 + (e - 0.08) * smooth(70, 190, Math.hypot(x - 480, y - 470))); // lotus pond
    e = rise(e, Math.hypot(x - 1200, y - 760), 330, 0.8); // village
    e = Math.max(e, 0.62 * (1 - smooth(55, 95, Math.hypot(x - 560, y - 1500)))); // shrine islet
    if (Math.abs(x - 560) < 20 && y > 1250 && y < 1470) e = Math.max(e, 0.15); // low-tide sandbar
    if (Math.abs(x - 1500) < 44 && Math.abs(y - 1320) < 16) e = Math.max(e, 0.135); // sunken boat
    return e;
  },
  ground: 'DELTA',
  water: 'RIVER',
  blackWaterHurts: false,
  waveOffset: 0,
  finalBoss: 'TYRANT',
  palmChance: 0.5,
  mangroveMax: 0.34,
};

// ------------------------------------------------------------------ Chapter 2: Rừng Đước

const chA = (y: number) => 560 + 110 * Math.sin(y / 230);
const chB = (y: number) => 1760 + 90 * Math.sin(y / 200 + 1);
const chC = (x: number) => 1260 + 80 * Math.sin(x / 260);

const CH2: ChapterLayout = {
  id: 'RUNG_DUOC',
  chapter: 2,
  village: { x: 1180, y: 760, r: 310 },
  houses: [
    { x: 1030, y: 600, w: 130, h: 80 },
    { x: 1250, y: 610, w: 140, h: 84 },
    { x: 1240, y: 850, w: 130, h: 78 },
  ],
  boardwalks: [
    { x: 1150, y: 960, w: 44, h: 220 }, // pier down to the cross channel
    { x: 1390, y: 742, w: 250, h: 30 }, // walkway east, stops short of the deep channel
  ],
  paths: [
    { x0: 1180, y0: 760, x1: 860, y1: 700 },
    { x0: 1180, y0: 760, x1: 1180, y1: 560 },
  ],
  stamps: [
    { x: 820, y: 1450, r: 26, e: 0.24 },
    { x: 1500, y: 1470, r: 26, e: 0.24 },
    { x: 2150, y: 420, r: 26, e: 0.24 },
  ],
  pois: [
    { id: 'mg_sign', kind: 'NOTE', x: 1100, y: 790, page: 'mg_arrival' },
    { id: 'mg_skiff', kind: 'SKIFF', x: 960, y: 1100, page: 'mg_skiff' },
    { id: 'mg_tree', kind: 'SHRINE', x: 300, y: 900, page: 'mg_tree' },
    { id: 'mg_fisher', kind: 'SURVIVOR', x: 2060, y: 1000, page: 'mg_fisher', name: 'Ông Năm', role: 'FISHER' },
    { id: 'mg_nest', kind: 'NOTE', x: 2080, y: 1600, page: 'mg_nest' },
    { id: 'mg_map', kind: 'NOTE', x: 320, y: 560, page: 'mg_map' },
    { id: 'mg_cache1', kind: 'CACHE', x: 820, y: 1450, page: 'cache' },
    { id: 'mg_cache2', kind: 'CACHE', x: 1500, y: 1470, page: 'cache' },
    { id: 'mg_cache3', kind: 'CACHE', x: 2150, y: 420, page: 'cache' },
    { id: 'mg_bench', kind: 'BENCH', x: 1290, y: 740, page: 'bench' },
  ],
  lanterns: [
    [1180, 540],
    [1400, 700],
    [1330, 960],
    [1060, 960],
    [960, 760],
    [1110, 690],
  ],
  barrels: [
    { x: 1080, y: 880, v: 'FUEL' },
    { x: 1320, y: 560, v: 'FUEL' },
    { x: 1620, y: 860, v: 'CRYO' },
    { x: 1600, y: 900, v: 'CRYO' },
  ],
  elevation: (x, y) => {
    // Low, soggy ground: most of the forest floor floods at high tide
    let e = 0.42 + (valueNoise(x / 200, y / 200) - 0.5) * 0.26 + (valueNoise(x / 70 + 9, y / 70) - 0.5) * 0.08;
    e = carve(e, Math.abs(x - chA(y)), 80, 150, -0.05);
    e = carve(e, Math.abs(x - chB(y)), 90, 150, -0.05);
    e = carve(e, Math.abs(y - chC(x)), 70, 140, -0.03);
    e = rise(e, Math.hypot(x - 1180, y - 760), 310, 0.82); // floating-market island
    e = rise(e, Math.hypot(x - 300, y - 760), 260, 0.62); // west island (ancient tree, old map)
    e = rise(e, Math.hypot(x - 2080, y - 980), 150, 0.6); // fisher's hummock beyond the deep channel
    return e;
  },
  ground: 'MANGROVE',
  water: 'RIVER',
  blackWaterHurts: false,
  waveOffset: 1,
  finalBoss: 'TYRANT',
  palmChance: 0.15,
  mangroveMax: 0.5,
};

// ------------------------------------------------------------------ Chapter 3: Đầu Nguồn

const CH3: ChapterLayout = {
  id: 'DAU_NGUON',
  chapter: 3,
  village: { x: 1200, y: 1380, r: 230 },
  houses: [
    { x: 1060, y: 1250, w: 120, h: 70 },
    { x: 1300, y: 1240, w: 130, h: 74 },
  ],
  boardwalks: [{ x: 1180, y: 990, w: 44, h: 170 }], // causeway toward the lake
  paths: [
    { x0: 1200, y0: 1380, x1: 700, y1: 1300 },
    { x0: 1200, y0: 1380, x1: 1750, y1: 1320 },
  ],
  stamps: [
    { x: 700, y: 900, r: 26, e: 0.24 },
    { x: 1720, y: 880, r: 26, e: 0.24 },
    { x: 1500, y: 1600, r: 26, e: 0.24 },
  ],
  pois: [
    { id: 'src_gate', kind: 'NOTE', x: 1110, y: 1400, page: 'src_gate' },
    { id: 'src_bones', kind: 'NOTE', x: 1200, y: 240, page: 'src_bones' },
    { id: 'src_altar', kind: 'SHRINE', x: 1200, y: 640, page: 'src_altar' },
    { id: 'src_cache1', kind: 'CACHE', x: 700, y: 900, page: 'cache' },
    { id: 'src_cache2', kind: 'CACHE', x: 1720, y: 880, page: 'cache' },
    { id: 'src_bench', kind: 'BENCH', x: 1320, y: 1400, page: 'bench' },
    { id: 'src_sunken', kind: 'NOTE', x: 1080, y: 1000, page: 'src_sunken' },
    { id: 'src_well', kind: 'NOTE', x: 1050, y: 1500, page: 'src_well' },
    { id: 'src_fisher', kind: 'SURVIVOR', x: 1750, y: 1320, page: 'src_fisher', name: 'Bà Sáu', role: 'FISHER' },
    { id: 'src_cache3', kind: 'CACHE', x: 1500, y: 1600, page: 'cache' },
  ],
  lanterns: [
    [1200, 1180],
    [980, 1380],
    [1420, 1380],
    [1060, 1520],
    [1340, 1520],
  ],
  barrels: [
    { x: 1000, y: 1120, v: 'CRYO' },
    { x: 1400, y: 1110, v: 'CRYO' },
    { x: 1120, y: 1500, v: 'FUEL' },
    { x: 1290, y: 1500, v: 'FUEL' },
  ],
  elevation: (x, y) => {
    let e = 0.5 + (valueNoise(x / 220, y / 220) - 0.5) * 0.24 + (valueNoise(x / 60, y / 60 + 3) - 0.5) * 0.06;
    // The black lake: the source. Deep at all tides.
    const dl = Math.hypot(x - 1200, (y - 640) * 1.15);
    e = Math.min(e, -0.12 + (e + 0.12) * smooth(230, 460, dl));
    // Its outflow running east
    e = carve(e, Math.abs(y - (900 + 60 * Math.sin(x / 210))) + Math.max(0, 1300 - x) * 2, 60, 120, 0.0);
    // Altar islet in the middle of the lake, reachable only over ice or at the lowest ebb by a sunken causeway
    e = Math.max(e, 0.6 * (1 - smooth(40, 70, Math.hypot(x - 1200, y - 640))));
    if (Math.abs(x - 1200) < 18 && y > 690 && y < 1000) e = Math.max(e, 0.14);
    e = rise(e, Math.hypot(x - 1200, y - 1380), 230, 0.82); // ruined temple camp
    return e;
  },
  ground: 'BLIGHT',
  water: 'BLACK',
  blackWaterHurts: true,
  waveOffset: 2,
  finalBoss: 'OVERLORD',
  palmChance: 0.05,
  mangroveMax: 0.3,
};

export const CHAPTERS: Record<RiverMapId, ChapterLayout> = {
  BEN_DAU_NGUON: CH1,
  RUNG_DUOC: CH2,
  DAU_NGUON: CH3,
};

/** Next chapter after this one, or null after the last. */
export const nextChapter = (id: RiverMapId): RiverMapId | null => RIVER_MAPS[RIVER_MAPS.indexOf(id) + 1] ?? null;
