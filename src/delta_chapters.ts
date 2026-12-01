// The one map of Mùa Nước Đen: Bến Đầu Nguồn, endless survival.
// A single layout, pure data plus an elevation function; DeltaWorld turns it into tide, floor and POIs.

import type { MapId } from './types';

export type RiverMapId = 'BEN_DAU_NGUON';
export const RIVER_MAPS: RiverMapId[] = ['BEN_DAU_NGUON'];
export const isRiverMap = (id: MapId): id is RiverMapId => (RIVER_MAPS as string[]).includes(id);

export type PoiKind = 'CACHE' | 'NOTE' | 'SHRINE' | 'BOAT' | 'SURVIVOR' | 'LANTERN' | 'BENCH' | 'GAUGE' | 'SKIFF' | 'BIG_CACHE' | 'RUINED_SHRINE' | 'GROVE_SHRINE';
export type SurvivorRole = 'HEALER' | 'LAMPWRIGHT';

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
  palmChance: 0.5,
  mangroveMax: 0.34,
};

export const CHAPTERS: Record<RiverMapId, ChapterLayout> = {
  BEN_DAU_NGUON: CH1,
};
