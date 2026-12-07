// GĐ10 — Pure rendering helpers (no Phaser) so they can be
// unit-checked from node. MapScene imports these.
//
// 1. Building colour variety (GĐ0 debt: every house had the same red
//    roof + cream walls). Colours are picked DETERMINISTICALLY from
//    the building index (a hash, not random) so a building never
//    changes colour between runs or reloads. Palettes stay muted /
//    Zomboid-ish — no bright or cartoonish colours.
// 2. Road joint radii (GĐ0 debt: visible gaps where road segments
//    meet at a corner). A world-space circle of radius r maps to a
//    screen ellipse with rx = r*sqrt(2)*cos30*S, ry =
//    r*sqrt(2)*sin30*S (S = PX_PER_M); filling that ellipse at a
//    vertex exactly caps the joint.
// 3. Tree scatter: deterministic trees on grass, away from buildings,
//    water, roads and the spawn area.

import { PX_PER_M, distToSegment, mulberry32, pointInPoly, polyBBox } from './iso';
import type { GameMap } from './mapData';
import { computeDoor } from './interior';
import { insideAnyBuilding, insideAnyWater } from './zombies';

const COS30 = Math.cos(Math.PI / 6); // 0.866
const SIN30 = 0.5;

/** Deterministic palette pick from a building index. */
function pick<T>(palette: T[], index: number): T {
  const h = ((index * 2654435761) >>> 0) % palette.length;
  return palette[h];
}

/** Darken a 0xRRGGBB colour by a factor (0..1). */
export function darken(color: number, f: number): number {
  const r = Math.round(((color >> 16) & 0xff) * f);
  const g = Math.round(((color >> 8) & 0xff) * f);
  const b = Math.round((color & 0xff) * f);
  return (r << 16) | (g << 8) | b;
}

// --- building colours --------------------------------------------------------
// World variety: wider palettes so streets stop reading as identical
// boxes. Still muted / Zomboid-ish (no channel > 0xe0 — the GĐ10
// check enforces it). The Hanoi yellow-ochre wall (0xc8a848) is the
// signature tube-house colour from the Old Quarter reference photos
// (~/workspace/pilot-previews/hanoi-street-ref/tube-houses.jpg:
// yellow/cream walls, green shutters, big shop signs).
const ROOF_PALETTES: Record<string, number[]> = {
  // houses: red-brown / brown / grey-brown / dark red / ochre / terracotta / slate / moss
  house: [0xa85a40, 0x8a4a38, 0x7a5a44, 0x6a5a4a, 0x9a6a3a, 0xb06038, 0x4a4a52, 0x5a6a4a],
  apartments: [0x6a6a72, 0x5a6a72, 0x7a6a5a, 0x4a5a6a, 0x8a7a6a],
  commercial: [0x4a6a8a, 0x5a5a5a, 0x3a5a6a, 0x6a4a3a],
  school: [0x8a4a4a, 0x7a5a4a, 0x5a6a8a],
  industrial: [0x5a5a5a, 0x4a4a48, 0x6a5a4a],
  hospital: [0x5a707a, 0x6a7a82, 0x7a5a52],
  religious: [0x9a4834, 0x8a5232, 0x7a3e2e],
  government: [0x8a503a, 0x625a52, 0x7a4838],
};

const WALL_PALETTES: Record<string, number[]> = {
  house: [0xd8c8a8, 0xc8b89a, 0xd0c0a0, 0xcfc0a8, 0xc4b49a, 0xc8a848, 0xd8b878, 0xb8a888],
  apartments: [0xc8b8a0, 0xb8b0a0, 0xc0b8a8, 0xd0c8b8],
  commercial: [0xd0d0c8, 0xc0c8c8, 0xccc8b8, 0xd8c8a8],
  school: [0xd8c8b0, 0xc8b8a8, 0xd8c8a8],
  industrial: [0xb0b0a8, 0xa8a8a0],
  hospital: [0xd6dcd8, 0xc8d2ce, 0xd0d4cc],
  religious: [0xc8a44e, 0xb89648, 0xc4a058],
  government: [0xd2b45c, 0xc8ac58, 0xd4be78],
};

/** Roof colour for one building (varies within its category). */
export function roofColorFor(cat: string, index: number): number {
  return pick(ROOF_PALETTES[cat] ?? ROOF_PALETTES.house, index);
}

/** Wall colour for one building. `facing` is 'E' (the +x face,
 * lighter) or 'S' (the +y face, shaded darker — same hue). */
export function wallColorFor(cat: string, index: number, facing: 'E' | 'S'): number {
  const base = pick(WALL_PALETTES[cat] ?? WALL_PALETTES.house, index);
  return facing === 'S' ? darken(base, 0.82) : base;
}

// --- road joints ---------------------------------------------------------------
/** Screen-space ellipse radii (px) that cap a road joint of the
 * given road width (m). rx > ry always (isometric foreshortening). */
export function roadJointRadii(widthM: number): { rx: number; ry: number } {
  const r = Math.max(0.5, widthM / 2);
  return {
    rx: r * Math.SQRT2 * COS30 * PX_PER_M,
    ry: r * Math.SQRT2 * SIN30 * PX_PER_M,
  };
}

// --- trees ---------------------------------------------------------------------
export interface TreeSpot {
  x: number;
  y: number;
  /** canopy radius (m) */
  r: number;
  /** canopy colour (muted green) */
  color: number;
}

const TREE_COLORS = [0x4a6a3a, 0x3f5f33, 0x55703f, 0x46663a];

/** Tree spatial-grid cell (m) — shared with MapScene's treesNear(). */
export const TREE_CELL = 50;

/**
 * Scatter trees on grass: not inside a building or water, not on a
 * road (road half-width + 2.5m clearance), not within 20m of the map
 * centre (the spawn area), and at least 6m apart from each other.
 * Deterministic for a given seed (the map never changes).
 */
export function scatterTrees(map: GameMap, seed = 20261210, target = 180): TreeSpot[] {
  const rnd = mulberry32(seed);
  const xs = map.buildings.flatMap((b) => b.poly.map((p) => p[0]));
  const ys = map.buildings.flatMap((b) => b.poly.map((p) => p[1]));
  const minX = Math.min(...xs) - 40;
  const maxX = Math.max(...xs) + 40;
  const minY = Math.min(...ys) - 40;
  const maxY = Math.max(...ys) + 40;
  // spatial index of road segments (TREE_CELL cells) so the "near a
  // road?" test only looks at nearby segments instead of all 1394 roads
  const CELL = TREE_CELL;
  const roadGrid = new Map<string, { x1: number; y1: number; x2: number; y2: number; w: number }[]>();
  const key = (cx: number, cy: number): string => `${cx},${cy}`;
  for (const r of map.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const seg = { x1: r.pts[i][0], y1: r.pts[i][1], x2: r.pts[i + 1][0], y2: r.pts[i + 1][1], w: r.w };
      const loX = Math.floor(Math.min(seg.x1, seg.x2) / CELL);
      const hiX = Math.floor(Math.max(seg.x1, seg.x2) / CELL);
      const loY = Math.floor(Math.min(seg.y1, seg.y2) / CELL);
      const hiY = Math.floor(Math.max(seg.y1, seg.y2) / CELL);
      for (let cx = loX; cx <= hiX; cx++) {
        for (let cy = loY; cy <= hiY; cy++) {
          const k = key(cx, cy);
          const list = roadGrid.get(k);
          if (list) list.push(seg);
          else roadGrid.set(k, [seg]);
        }
      }
    }
  }
  const nearRoad = (x: number, y: number): boolean => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        const list = roadGrid.get(key(gx, gy));
        if (!list) continue;
        for (const s of list) {
          if (distToSegment(x, y, s.x1, s.y1, s.x2, s.y2) < s.w / 2 + 2.5) return true;
        }
      }
    }
    return false;
  };
  const out: TreeSpot[] = [];
  let tries = 0;
  while (out.length < target && tries < target * 40) {
    tries++;
    const x = minX + rnd() * (maxX - minX);
    const y = minY + rnd() * (maxY - minY);
    if (Math.hypot(x, y) < 20) continue; // spawn area
    if (insideAnyBuilding(map, x, y) || insideAnyWater(map, x, y)) continue;
    if (nearRoad(x, y)) continue;
    let tooClose = false;
    for (const t of out) {
      if (Math.hypot(t.x - x, t.y - y) < 6) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    out.push({ x, y, r: 1.6 + rnd() * 1.4, color: TREE_COLORS[Math.floor(rnd() * TREE_COLORS.length)] });
  }
  return out;
}

// --- world variety: house details -------------------------------------------
// Deterministic per-building detail (a hash, not random) so a house
// never changes look between runs. Drawn by MapScene.drawBuilding.

/** Awning colours (muted green / dark red / navy / ochre). */
export const AWNING_COLORS = [0x3a6a4a, 0x7a3a2a, 0x2a4a6a, 0x8a6a2a];
/** Shop sign-band colours (off-white / teal / dark red). */
const SIGN_COLORS = [0xe8e4d8, 0x2a6a6a, 0x8a2a2a];

export interface HouseDetail {
  /** flat slab / pitched gable (rectangular footprints only) / flat + parapet rim */
  roofStyle: 'flat' | 'gable' | 'parapet';
  /** window rows on the facing walls (1, or 2 for taller houses) */
  windowRows: 1 | 2;
  /** green louvered shutters (Hanoi) vs dark glass */
  greenShutters: boolean;
  /** black rooftop water tank (Hanoi roofs are full of them) */
  waterTank: boolean;
  /** AC units under windows (0..2) */
  acUnits: number;
  /** balcony floors (apartments only) */
  balconies: number;
  /** laundry hanging on a balcony */
  laundry: boolean;
  /** shop / school / hospital sign band on the front wall */
  signBand: boolean;
  /** sign band colour */
  signColor: number;
  /** awning colour (shops only, 0 = none) */
  awning: number;
  /** school flag pole on the front corner */
  flag: boolean;
  /** hospital: white band + red cross (instead of a shop sign) */
  hospital: boolean;
}

/** The 4 distinct corners of a rectangular footprint, or null. OSM
 * footprints repeat the first point to close the way, so a rectangle
 * usually arrives as 5 points (p0..p3, p0) — a bare length check
 * (=== 4) would match almost nothing (3 of 1970 buildings). */
export function rectCorners(poly: [number, number][]): [number, number][] | null {
  const closed =
    poly.length > 1 &&
    poly[0][0] === poly[poly.length - 1][0] &&
    poly[0][1] === poly[poly.length - 1][1];
  const n = closed ? poly.length - 1 : poly.length;
  if (n !== 4) return null;
  return poly.slice(0, 4) as [number, number][];
}

/** Deterministic detail for one building. `shopfront` comes from
 * computeShopfronts (a nearby shop / hospital POI). */
export function houseDetailFor(
  bIdx: number,
  b: { poly: [number, number][]; h: number; cat: string },
  shopfront: 'shop' | 'hospital' | null,
): HouseDetail {
  const rnd = mulberry32((bIdx * 2654435761) >>> 0);
  const bb = polyBBox(b.poly);
  const w = bb.maxX - bb.minX;
  const d = bb.maxY - bb.minY;
  const aspect = Math.max(w, d) / Math.max(1, Math.min(w, d));
  let roofStyle: HouseDetail['roofStyle'] = 'flat';
  if (rectCorners(b.poly) && aspect >= 1.35 && b.h <= 8 && rnd() < 0.55) roofStyle = 'gable';
  else if (b.h >= 9) roofStyle = 'parapet';
  const hospital = shopfront === 'hospital';
  const shop = b.cat === 'commercial' || shopfront === 'shop';
  const balconies =
    b.cat === 'apartments' && b.h >= 6 ? Math.min(2, Math.floor(b.h / 3) - 1) : 0;
  return {
    roofStyle,
    windowRows: b.h >= 5.5 ? 2 : 1,
    greenShutters: rnd() < 0.4,
    waterTank: b.h >= 5 && rnd() < 0.35,
    acUnits: b.h >= 3 ? (rnd() < 0.5 ? 1 + (rnd() < 0.4 ? 1 : 0) : 0) : 0,
    balconies,
    laundry: balconies > 0 && rnd() < 0.5,
    signBand: b.cat === 'commercial' || b.cat === 'school' || shopfront !== null,
    signColor: hospital
      ? 0xf0f0e8
      : b.cat === 'school'
        ? 0xc8b860
        : SIGN_COLORS[Math.floor(rnd() * SIGN_COLORS.length)],
    awning: shop ? AWNING_COLORS[Math.floor(rnd() * AWNING_COLORS.length)] : 0,
    flag: b.cat === 'school',
    hospital,
  };
}

// --- shopfront matching ------------------------------------------------------
// A building reads as a shop when it IS commercial, or when a shop /
// hospital POI sits on or just outside its footprint (POIs are points;
// a restaurant POI usually falls inside the shop's footprint).

const SHOP_POI_KINDS = new Set([
  'restaurant', 'cafe', 'fast_food', 'convenience', 'supermarket', 'clothes',
  'books', 'shoes', 'chemist', 'mobile_phone', 'computer', 'beauty',
  'hairdresser', 'massage', 'toys', 'furniture', 'bicycle', 'motorcycle',
  'car', 'food_court', 'beverages', 'wine', 'biergarten', 'marketplace',
]);

/** distance from a point to a bbox (0 when inside it) */
function distToBBox(x: number, y: number, bb: { minX: number; minY: number; maxX: number; maxY: number }): number {
  const dx = Math.max(bb.minX - x, 0, x - bb.maxX);
  const dy = Math.max(bb.minY - y, 0, y - bb.maxY);
  return Math.hypot(dx, dy);
}

/** Map building index -> 'shop' | 'hospital' for buildings that read
 * as a shopfront. Deterministic; computed once per run. */
export function computeShopfronts(map: GameMap): Map<number, 'shop' | 'hospital'> {
  const out = new Map<number, 'shop' | 'hospital'>();
  const CELL = 50;
  const poiGrid = new Map<string, typeof map.pois>();
  for (const p of map.pois) {
    const k = `${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`;
    const l = poiGrid.get(k);
    if (l) l.push(p);
    else poiGrid.set(k, [p]);
  }
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    if (b.cat === 'commercial') {
      out.set(i, 'shop');
      continue;
    }
    const bb = polyBBox(b.poly);
    const cx = (bb.minX + bb.maxX) / 2;
    const cy = (bb.minY + bb.maxY) / 2;
    let found: 'shop' | 'hospital' | null = null;
    for (let gx = Math.floor(cx / CELL) - 1; gx <= Math.floor(cx / CELL) + 1; gx++) {
      for (let gy = Math.floor(cy / CELL) - 1; gy <= Math.floor(cy / CELL) + 1; gy++) {
        for (const p of poiGrid.get(`${gx},${gy}`) ?? []) {
          if (distToBBox(p.x, p.y, bb) > 9) continue;
          if (p.kind === 'hospital') found = 'hospital';
          else if (SHOP_POI_KINDS.has(p.kind) && found === null) found = 'shop';
        }
      }
    }
    if (found) out.set(i, found);
  }
  return out;
}

// --- spatial helpers (shared by the prop scatter) ----------------------------

/** Generic point grid: build once, query a radius around (x, y). */
function buildPointGrid<T extends { x: number; y: number }>(pts: T[], cell: number): Map<string, T[]> {
  const grid = new Map<string, T[]>();
  for (const p of pts) {
    const k = `${Math.floor(p.x / cell)},${Math.floor(p.y / cell)}`;
    const l = grid.get(k);
    if (l) l.push(p);
    else grid.set(k, [p]);
  }
  return grid;
}

function queryPointGrid<T extends { x: number; y: number }>(
  grid: Map<string, T[]>,
  cell: number,
  x: number,
  y: number,
  radius: number,
): T[] {
  const out: T[] = [];
  const x0 = Math.floor((x - radius) / cell);
  const x1 = Math.floor((x + radius) / cell);
  const y0 = Math.floor((y - radius) / cell);
  const y1 = Math.floor((y + radius) / cell);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      const l = grid.get(`${cx},${cy}`);
      if (l) out.push(...l);
    }
  }
  return out;
}

interface RoadSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  angle: number;
}

/** Road segments indexed by cell, so "near a road?" only looks nearby. */
function buildRoadGrid(map: GameMap, cell: number): Map<string, RoadSeg[]> {
  const grid = new Map<string, RoadSeg[]>();
  for (const r of map.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x1, y1] = r.pts[i];
      const [x2, y2] = r.pts[i + 1];
      const seg: RoadSeg = { x1, y1, x2, y2, w: r.w, angle: Math.atan2(y2 - y1, x2 - x1) };
      const loX = Math.floor(Math.min(x1, x2) / cell);
      const hiX = Math.floor(Math.max(x1, x2) / cell);
      const loY = Math.floor(Math.min(y1, y2) / cell);
      const hiY = Math.floor(Math.max(y1, y2) / cell);
      for (let cx = loX; cx <= hiX; cx++) {
        for (let cy = loY; cy <= hiY; cy++) {
          const k = `${cx},${cy}`;
          const l = grid.get(k);
          if (l) l.push(seg);
          else grid.set(k, [seg]);
        }
      }
    }
  }
  return grid;
}

/** Segments whose bbox overlaps the (x±radius, y±radius) square (deduped). */
function queryRoadGrid(grid: Map<string, RoadSeg[]>, cell: number, x: number, y: number, radius: number): RoadSeg[] {
  const out: RoadSeg[] = [];
  const seen = new Set<RoadSeg>();
  const x0 = Math.floor((x - radius) / cell);
  const x1 = Math.floor((x + radius) / cell);
  const y0 = Math.floor((y - radius) / cell);
  const y1 = Math.floor((y + radius) / cell);
  for (let cx = x0; cx <= x1; cx++) {
    for (let cy = y0; cy <= y1; cy++) {
      for (const s of grid.get(`${cx},${cy}`) ?? []) {
        if (!seen.has(s)) {
          seen.add(s);
          out.push(s);
        }
      }
    }
  }
  return out;
}

/** { distance to the nearest road centreline, that road's width } */
function roadDistAt(grid: Map<string, RoadSeg[]>, cell: number, x: number, y: number): { dist: number; w: number } {
  let best = Infinity;
  let w = 0;
  for (const s of queryRoadGrid(grid, cell, x, y, 60)) {
    const d = distToSegment(x, y, s.x1, s.y1, s.x2, s.y2);
    if (d < best) {
      best = d;
      w = s.w;
    }
  }
  return { dist: best, w };
}

/** True when (x, y) is clear of every nearby road's parked-car band:
 * cars park at half-width + 1.3m with half-width up to 1.15m, so the
 * band ends at half-width + 2.45m; a prop of radius r must sit at
 * least that far (plus its own radius) from every centreline, or a
 * parked car could spawn on top of it. */
function roadBandClear(grid: Map<string, RoadSeg[]>, cell: number, x: number, y: number, r: number): boolean {
  for (const s of queryRoadGrid(grid, cell, x, y, 8)) {
    if (distToSegment(x, y, s.x1, s.y1, s.x2, s.y2) < s.w / 2 + 2.45 + r) return false;
  }
  return true;
}

/** Buildings indexed by footprint bbox (CELL cells) for cheap
 * inside-building tests during scatter (a linear scan over 1970
 * buildings per candidate would be ~50M ops). */
function buildBuildingGrid(map: GameMap, cell: number): Map<string, number[]> {
  const grid = new Map<string, number[]>();
  for (let i = 0; i < map.buildings.length; i++) {
    const bb = polyBBox(map.buildings[i].poly);
    for (let cx = Math.floor(bb.minX / cell); cx <= Math.floor(bb.maxX / cell); cx++) {
      for (let cy = Math.floor(bb.minY / cell); cy <= Math.floor(bb.maxY / cell); cy++) {
        const k = `${cx},${cy}`;
        const l = grid.get(k);
        if (l) l.push(i);
        else grid.set(k, [i]);
      }
    }
  }
  return grid;
}

function insideBuildingAt(grid: Map<string, number[]>, map: GameMap, cell: number, x: number, y: number): boolean {
  const cx = Math.floor(x / cell);
  const cy = Math.floor(y / cell);
  for (let gx = cx - 1; gx <= cx + 1; gx++) {
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (const i of grid.get(`${gx},${gy}`) ?? []) {
        if (pointInPoly(x, y, map.buildings[i].poly)) return true;
      }
    }
  }
  return false;
}

/** Door approach points: 1.5m outside each building's door, i.e. the
 * spot a person stands to open it. Props must keep clear of these so
 * no door is ever blocked. Mirrors MapScene.getDoor (computeDoor). */
export function doorApproachPoints(map: GameMap): { x: number; y: number }[] {
  const rGrid = buildRoadGrid(map, 50);
  const nearestRoadDist = (x: number, y: number): number => {
    let best = Infinity;
    for (const s of queryRoadGrid(rGrid, 50, x, y, 60)) {
      best = Math.min(best, distToSegment(x, y, s.x1, s.y1, s.x2, s.y2));
    }
    return best;
  };
  const out: { x: number; y: number }[] = [];
  for (const b of map.buildings) {
    const d = computeDoor(b, nearestRoadDist);
    out.push({ x: d.mid.x + d.nx * 1.5, y: d.mid.y + d.ny * 1.5 });
  }
  return out;
}

/** The spawn road point (mirrors MapScene.spawnOnRoad: the road vertex
 * nearest the map centre). Props keep 6m clear of it. */
export function spawnRoadPoint(map: GameMap): { x: number; y: number } {
  let best = { d: Infinity, x: 0, y: 0 };
  for (const r of map.roads) {
    for (const [x, y] of r.pts) {
      const d = x * x + y * y;
      if (d < best.d) best = { d, x, y };
    }
  }
  return { x: best.x, y: best.y };
}

// --- street props ------------------------------------------------------------
// Deterministic scatter (fixed seed) so the streets never change
// between runs. Reference: the Hanoi photos — motorbikes parked dense
// along both sidewalks, market stalls with striped awnings, blue
// plastic stools, bins, benches by the lakes, street lamps, billboards,
// bushes, grass tufts, puddles, litter.

export type PropKind =
  | 'bike' | 'bicycle' | 'stall' | 'bin' | 'bench' | 'lamp' | 'billboard'
  | 'bush' | 'tuft' | 'puddle' | 'litter';

export interface StreetProp {
  kind: PropKind;
  x: number;
  y: number;
  /** facing angle (radians; road direction for road-edge props) */
  angle: number;
  /** collision radius in metres (0 = walk-through decoration) */
  r: number;
  /** colour variant (muted palette) */
  color: number;
  /** size scale */
  s: number;
}

/** Prop spatial-grid cell (m) — shared with MapScene's propsNear(). */
export const PROP_CELL = 50;

export const PROP_TARGETS: Record<PropKind, number> = {
  bike: 176, bicycle: 36, stall: 20, bin: 171, bench: 24, lamp: 55,
  billboard: 14, bush: 192, tuft: 207, puddle: 40, litter: 197,
};

/** eye-fix2: props clustered where the player actually walks — the
 *  spawn area and the major roads. (The old targets spread 584 props
 *  over 126 km of road = 1 road-edge prop per ~850 m, so a player
 *  walking 100-200 m of street saw none; only lamps, placed every
 *  ~45 m along major roads, were visible.) */
export const SPAWN_CLUSTER_TARGETS: Partial<Record<PropKind, number>> = {
  bike: 10, bicycle: 4, bin: 8, bush: 12, tuft: 24, litter: 16,
  // eye-fix3: stalls / benches / billboards were 0 near the spawn (the
  // global passes put them by markets / lakes / major roads, none of
  // which is guaranteed near the spawn) — reserve a few of the global
  // totals for the starting streets so they feel lived-in.
  stall: 3, bench: 3, billboard: 2,
};
/** Cap for the major-road walk pass (set above the counts the walk can
 *  place at its step/rejection rate, so the walk covers ALL major roads
 *  instead of filling the cap on the first few; the global passes below
 *  top the rest up over all roads). */
export const MAJOR_ROAD_TARGETS: Partial<Record<PropKind, number>> = {
  bike: 130, bin: 130, bush: 180, tuft: 180, litter: 180,
};

/** Collision radius per kind (0 = decoration, never blocks). */
export const PROP_RADIUS: Record<PropKind, number> = {
  bike: 0.45, bicycle: 0.35, stall: 0.9, bin: 0.3, bench: 0.5, lamp: 0.25,
  billboard: 0.4, bush: 0, tuft: 0, puddle: 0, litter: 0,
};

const BIKE_COLORS = [0x1a1a1e, 0xd8d8d0, 0x8a2a2a, 0x3a3a4a, 0x8a8a8a];
const BILLBOARD_COLORS = [0x2a4a6a, 0x8a2a2a, 0x2a6a4a];
const BUSH_COLORS = [0x3d5c2e, 0x4a6a3a, 0x55703f];
const LITTER_COLORS = [0xd8d8c8, 0x6a8aaa, 0xc89848];

/**
 * Scatter street props. Placement rules (all deterministic):
 * - never inside a building or water, never within 25m of the map
 *   centre or 6m of the spawn road point;
 * - solid props keep 2m clear of every door approach point (so no
 *   door is blocked), 1.5m clear of tree trunks, and don't overlap
 *   each other (centre distance >= sum of radii + 0.3m);
 * - road-edge props (bike / bicycle / bin / lamp / billboard) sit
 *   2.6-4.0m outside the road centreline — and clear of EVERY nearby
 *   road's parked-car band (a crossing road's band counts too: cars
 *   park at half-width + 1.3m, half-width up to 1.15m, so the band
 *   ends at half-width + 2.45m, plus the prop's own radius);
 * - stalls sit near market / supermarket / convenience POIs, benches
 *   by the lakes, puddles mostly on the road surface.
 */
export function scatterProps(map: GameMap, trees: TreeSpot[], seed = 20261211): StreetProp[] {
  const rnd = mulberry32(seed);
  const bGrid = buildBuildingGrid(map, 100);
  const rGrid = buildRoadGrid(map, 50);
  const doorGrid = buildPointGrid(doorApproachPoints(map), 50);
  const treeGrid = buildPointGrid(trees, 50);
  const solidGrid = new Map<string, StreetProp[]>();
  const out: StreetProp[] = [];
  const counts: Record<PropKind, number> = {
    bike: 0, bicycle: 0, stall: 0, bin: 0, bench: 0, lamp: 0,
    billboard: 0, bush: 0, tuft: 0, puddle: 0, litter: 0,
  };
  const spawn = spawnRoadPoint(map);
  const xs = map.buildings.flatMap((b) => b.poly.map((p) => p[0]));
  const ys = map.buildings.flatMap((b) => b.poly.map((p) => p[1]));
  const minX = Math.min(...xs) - 40;
  const maxX = Math.max(...xs) + 40;
  const minY = Math.min(...ys) - 40;
  const maxY = Math.max(...ys) + 40;

  const insideB = (x: number, y: number): boolean => insideBuildingAt(bGrid, map, 100, x, y);
  const insideW = (x: number, y: number): boolean => insideAnyWater(map, x, y);
  const clearOf = (x: number, y: number, doorClear: number): boolean => {
    if (Math.hypot(x, y) < 25) return false;
    if (Math.hypot(x - spawn.x, y - spawn.y) < 6) return false;
    if (insideB(x, y) || insideW(x, y)) return false;
    for (const d of queryPointGrid(doorGrid, 50, x, y, doorClear)) {
      if (Math.hypot(d.x - x, d.y - y) < doorClear) return false;
    }
    for (const t of queryPointGrid(treeGrid, 50, x, y, 1.5)) {
      if (Math.hypot(t.x - x, t.y - y) < 1.5) return false;
    }
    return true;
  };
  const solidClear = (x: number, y: number, r: number): boolean => {
    for (const p of queryPointGrid(solidGrid, 5, x, y, 3)) {
      if (Math.hypot(p.x - x, p.y - y) < p.r + r + 0.3) return false;
    }
    return true;
  };
  const place = (
    kind: PropKind, x: number, y: number, angle: number,
    color: number, s: number, doorClear: number, bandClear = false,
  ): boolean => {
    const r = PROP_RADIUS[kind];
    if (!clearOf(x, y, doorClear)) return false;
    // solid props must also clear every nearby road's parked-car band
    if (bandClear && !roadBandClear(rGrid, 50, x, y, r)) return false;
    if (r > 0 && !solidClear(x, y, r)) return false;
    const prop: StreetProp = { kind, x, y, angle, r, color, s };
    out.push(prop);
    counts[kind]++;
    if (r > 0) {
      const k = `${Math.floor(x / 5)},${Math.floor(y / 5)}`;
      const l = solidGrid.get(k);
      if (l) l.push(prop);
      else solidGrid.set(k, [prop]);
    }
    return true;
  };
  const roadDist = (x: number, y: number): { dist: number; w: number } => roadDistAt(rGrid, 50, x, y);

  // --- road-edge spot: a point offset from a random road segment -------
  const roadPool = (minW: number, types?: Set<string>): { pts: [number, number][]; w: number }[] =>
    map.roads.filter((r) => r.w >= minW && (!types || types.has(r.type)) && r.pts.length >= 2);
  const edgeSpot = (
    pool: { pts: [number, number][]; w: number }[],
  ): { x: number; y: number; angle: number; w: number } | null => {
    if (pool.length === 0) return null;
    const r = pool[Math.floor(rnd() * pool.length)];
    const s = Math.floor(rnd() * (r.pts.length - 1));
    const [x1, y1] = r.pts[s];
    const [x2, y2] = r.pts[s + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 2) return null;
    const t = rnd();
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    const side = rnd() < 0.5 ? 1 : -1;
    const off = r.w / 2 + 2.6 + rnd() * 1.4;
    return { x: bx + nx * off * side, y: by + ny * off * side, angle: Math.atan2(y2 - y1, x2 - x1), w: r.w };
  };

  // --- lamps: every ~45m along major roads, alternating sides ---------
  const MAJOR = new Set(['primary', 'secondary', 'tertiary']);
  for (const r of map.roads) {
    if (!MAJOR.has(r.type) || r.w < 5) continue;
    let acc = 22 + rnd() * 10; // first lamp part-way along the road
    let side = rnd() < 0.5 ? 1 : -1;
    for (let s = 0; s < r.pts.length - 1 && counts.lamp < PROP_TARGETS.lamp; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1) continue;
      const dx = (x2 - x1) / len;
      const dy = (y2 - y1) / len;
      const nx = -dy;
      const ny = dx;
      let d = acc;
      while (d < len && counts.lamp < PROP_TARGETS.lamp) {
        const px = x1 + dx * d + nx * (r.w / 2 + 2.8) * side;
        const py = y1 + dy * d + ny * (r.w / 2 + 2.8) * side;
        place('lamp', px, py, Math.atan2(dy, dx), 0x3a3a3a, 1, 2, true);
        d += 45 + rnd() * 10;
        side = -side;
      }
      acc = d - len;
    }
  }

  // --- eye-fix2: spawn cluster — props along the roads near the spawn --
  // (every player starts here; the old scatter left 4 props within 60m
  // of the spawn, so the first streets looked empty). Same place() rules
  // as everywhere else (door/tree/road-band clearance, 6m spawn clear).
  // Segments are pre-filtered to those within 200m of the spawn, so
  // every try lands in range (a random road+segment pick mostly missed).
  const clusterSegs: { r: { pts: [number, number][]; w: number }; s: number }[] = [];
  for (const r of map.roads) {
    for (let s = 0; s < r.pts.length - 1; s++) {
      const mx = (r.pts[s][0] + r.pts[s + 1][0]) / 2;
      const my = (r.pts[s][1] + r.pts[s + 1][1]) / 2;
      if (Math.hypot(mx - spawn.x, my - spawn.y) < 200) clusterSegs.push({ r, s });
    }
  }
  const clusterSpot = (): { x: number; y: number; angle: number; w: number } | null => {
    if (clusterSegs.length === 0) return null;
    const { r, s } = clusterSegs[Math.floor(rnd() * clusterSegs.length)];
    const [x1, y1] = r.pts[s];
    const [x2, y2] = r.pts[s + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 2) return null;
    const t = rnd();
    const bx = x1 + (x2 - x1) * t;
    const by = y1 + (y2 - y1) * t;
    const nx = -(y2 - y1) / len;
    const ny = (x2 - x1) / len;
    const side = rnd() < 0.5 ? 1 : -1;
    const off = r.w / 2 + 2.6 + rnd() * 1.4;
    return { x: bx + nx * off * side, y: by + ny * off * side, angle: Math.atan2(y2 - y1, x2 - x1), w: r.w };
  };
  // eye-fix3: tighter spot for stalls / benches / billboards — the 200m
  // cluster lets a long segment carry a prop to ~208m, but the task wants
  // these few showpieces within ~150m of the spawn. Reject spots beyond
  // the radius so the tries land inside it.
  // eye-fix4: stalls get an even tighter 60m spot — at 150m they landed
  // 74-119m out (none in the starting viewport, and the browser's walks
  // never reached them); 60m is a short walk from the spawn in any
  // direction. Benches/billboards stay at 150m (the eye-check found
  // those already).
  type Spot = { x: number; y: number; angle: number; w: number } | null;
  // `offMin/offSpan` — the road-edge offset band (metres past the road
  // half-width). The default 2.6-4.0m suits small props (bike r=0.45,
  // bin r=0.3), but a stall (r=0.9) must clear the parked-car band,
  // which ends at half-width + 2.45m + r = half-width + 3.35m — so
  // only 46% of default offsets clear a stall's own road, and near a
  // junction the crossing road's band rejects most of the rest. That
  // is why the 30m stall cluster placed only 1 of 3 stalls (the other
  // two slots were topped up far away by the global pass).
  const nearSpotFn = (radius: number, offMin = 2.6, offSpan = 1.4) => {
    // eye-fix5: filter segments by CLOSEST APPROACH to the spawn, not
    // by midpoint. The midpoint filter excluded long segments that pass
    // right by the spawn — the spawn road itself (78,-6)-(17,5) has its
    // midpoint 31m out, so it was out of the 30m pool even though it
    // runs through the spawn, leaving only one 12m segment (too short
    // for 3 stalls 15m apart, so only 1 placed).
    const segs = clusterSegs.filter(({ r, s }) => {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      return distToSegment(spawn.x, spawn.y, x1, y1, x2, y2) < radius;
    });
    return (): Spot => {
      if (segs.length === 0) return null;
      const { r, s } = segs[Math.floor(rnd() * segs.length)];
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 2) return null;
      const t = rnd();
      const bx = x1 + (x2 - x1) * t;
      const by = y1 + (y2 - y1) * t;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const side = rnd() < 0.5 ? 1 : -1;
      const off = r.w / 2 + offMin + rnd() * offSpan;
      const spot = { x: bx + nx * off * side, y: by + ny * off * side, angle: Math.atan2(y2 - y1, x2 - x1), w: r.w };
      return Math.hypot(spot.x - spawn.x, spot.y - spawn.y) <= radius ? spot : null;
    };
  };
  const nearSpot = nearSpotFn(150);
  // eye-fix5: stalls use the 30m spot, not 60m. The 60m stalls
  // (36.7/41.1/54.1m) were geometrically inside the 0.75 spawn
  // viewport, but the browser inspects at 1.5x zoom (and a phone
  // viewport is smaller still): at 1.5x the north stall fell just
  // beyond the top edge, the south one off the left edge, and the
  // east one sat in the bottom-right corner under the touch buttons
  // — so the browser saw 0 stalls at spawn and found only 1 within
  // 60m on foot. 30m keeps every stall inside the viewport at 0.75
  // AND at 1.5x (verified by the viewport math in check_eyefix5).
  // Stalls also use a wider road-edge offset (3.6-4.6m past the
  // half-width, clearing the parked-car band with margin — see
  // nearSpotFn) so the cluster can actually place all 3.
  const nearSpot30 = nearSpotFn(30, 3.6, 1.0);
  const tryCluster = (
    kind: PropKind, color: () => number, s: () => number,
    target: number, bandClear: boolean,
    spotFn: () => { x: number; y: number; angle: number; w: number } | null = clusterSpot,
    // eye-fix4: keep same-kind showpieces apart (the old 150m stall pass
    // put 2 of 3 stalls 8m apart in the SW, wasting the coverage).
    minSameSep = 0,
  ): void => {
    let tries = 0;
    while (counts[kind] < target && tries < target * 80) {
      tries++;
      const spot = spotFn();
      if (!spot) continue;
      if (minSameSep > 0 && out.some((p) => p.kind === kind
        && Math.hypot(p.x - spot.x, p.y - spot.y) < minSameSep)) continue;
      place(kind, spot.x, spot.y, spot.angle + (rnd() - 0.5) * 0.3, color(), s(), 2, bandClear);
    }
  };
  tryCluster('bike', () => BIKE_COLORS[Math.floor(rnd() * BIKE_COLORS.length)], () => 0.9 + rnd() * 0.25, SPAWN_CLUSTER_TARGETS.bike ?? 0, true);
  tryCluster('bicycle', () => BIKE_COLORS[Math.floor(rnd() * BIKE_COLORS.length)], () => 0.9 + rnd() * 0.2, SPAWN_CLUSTER_TARGETS.bicycle ?? 0, true);
  tryCluster('bin', () => 0x3a3a3e, () => 1, SPAWN_CLUSTER_TARGETS.bin ?? 0, true);
  tryCluster('bush', () => BUSH_COLORS[Math.floor(rnd() * BUSH_COLORS.length)], () => 0.8 + rnd() * 0.7, SPAWN_CLUSTER_TARGETS.bush ?? 0, false);
  tryCluster('tuft', () => 0x5d8347, () => 0.8 + rnd() * 0.5, SPAWN_CLUSTER_TARGETS.tuft ?? 0, false);
  tryCluster('litter', () => LITTER_COLORS[Math.floor(rnd() * LITTER_COLORS.length)], () => 1, SPAWN_CLUSTER_TARGETS.litter ?? 0, false);
  // eye-fix3: a few stalls / benches / billboards on the starting
  // streets (same road-edge spots + placement rules as the rest of the
  // cluster; the global passes below top the totals up elsewhere).
  // Benches/billboards use the tighter 150m spot so they are actually
  // near the spawn, not just somewhere in the 200m cluster. Stalls use
  // the eye-fix5 30m spot + 15m separation + a bigger scale (the old
  // 60m stalls landed 37-54m out — inside the 0.75 viewport, but
  // outside it at the 1.5x zoom the browser inspects with, and outside
  // a phone viewport too — so the browser saw 0 stalls at spawn).
  // 15m separation, not 25m: the 25m-from-map-centre exclusion leaves
  // only a thin lens of valid road-edge spots within 30m of the spawn,
  // and 25m apart does not fit 3 stalls in it (only 1 placed).
  tryCluster('stall', () => AWNING_COLORS[Math.floor(rnd() * AWNING_COLORS.length)], () => 1.15, SPAWN_CLUSTER_TARGETS.stall ?? 0, true, nearSpot30, 15);
  tryCluster('bench', () => 0x7a5a3a, () => 1, SPAWN_CLUSTER_TARGETS.bench ?? 0, true, nearSpot);
  tryCluster('billboard', () => BILLBOARD_COLORS[Math.floor(rnd() * BILLBOARD_COLORS.length)], () => 1, SPAWN_CLUSTER_TARGETS.billboard ?? 0, true, nearSpot);

  // --- eye-fix2: major-road walk — bikes/bins/bushes/tufts/litter -----
  // every ~55m (solid) / ~35m (ground) along primary/secondary/tertiary
  // roads, alternating sides — the same density trick that made lamps
  // the only props the eye-check could actually see. Capped at
  // MAJOR_ROAD_TARGETS (above what the walk can place, so it covers all
  // major roads); the global passes below top the rest up over all roads.
  {
    const cap = (kind: PropKind): number => MAJOR_ROAD_TARGETS[kind] ?? 0;
    for (const r of map.roads) {
      if (!MAJOR.has(r.type) || r.w < 5) continue;
      let accSolid = 20 + rnd() * 15;
      let accGround = 12 + rnd() * 10;
      let side = rnd() < 0.5 ? 1 : -1;
      let solidAlt = false; // bike <-> bin
      let groundAlt = 0; // bush -> tuft -> litter
      for (let s = 0; s < r.pts.length - 1; s++) {
        const [x1, y1] = r.pts[s];
        const [x2, y2] = r.pts[s + 1];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 1) continue;
        const dx = (x2 - x1) / len;
        const dy = (y2 - y1) / len;
        const nx = -dy;
        const ny = dx;
        // Try to place at distance `at` along this segment, `offBase` (+
        // jitter) metres from the road edge on `sideSign`; retry once 4m
        // further along with a fresh offset if the spot is rejected
        // (building frontage / door / parked-car band — the walk only
        // visits each position once, so a single rejection would
        // otherwise leave a gap in the street).
        const walkPlace = (
          kind: PropKind, at: number, offBase: number, offJit: number,
          sideSign: number, angle: number, color: number, sc: number,
          doorClear: number, bandClear: boolean,
        ): void => {
          for (const da of [0, 4]) {
            const a = at + da;
            if (a >= len) return;
            const off = offBase + rnd() * offJit;
            const px = x1 + dx * a + nx * off * sideSign;
            const py = y1 + dy * a + ny * off * sideSign;
            if (place(kind, px, py, angle, color, sc, doorClear, bandClear)) return;
          }
        };
        let d = accSolid;
        while (d < len) {
          const kind: PropKind = solidAlt ? 'bin' : 'bike';
          if (counts[kind] < cap(kind)) {
            walkPlace(
              kind, d, r.w / 2 + 2.6, 1.4, side,
              Math.atan2(dy, dx) + (rnd() - 0.5) * 0.3,
              kind === 'bike' ? BIKE_COLORS[Math.floor(rnd() * BIKE_COLORS.length)] : 0x3a3a3e,
              kind === 'bike' ? 0.9 + rnd() * 0.25 : 1, 2, true,
            );
          }
          solidAlt = !solidAlt;
          side = -side;
          d += 55 + rnd() * 8;
        }
        accSolid = d - len;
        let g = accGround;
        while (g < len) {
          const kind: PropKind = groundAlt === 0 ? 'bush' : groundAlt === 1 ? 'tuft' : 'litter';
          if (counts[kind] < cap(kind)) {
            walkPlace(
              kind, g, r.w / 2 + 3.8, 2, -side, rnd() * Math.PI * 2,
              kind === 'bush' ? BUSH_COLORS[Math.floor(rnd() * BUSH_COLORS.length)]
                : kind === 'tuft' ? 0x5d8347
                : LITTER_COLORS[Math.floor(rnd() * LITTER_COLORS.length)],
              kind === 'bush' ? 0.8 + rnd() * 0.7 : kind === 'tuft' ? 0.8 + rnd() * 0.5 : 1,
              0.8, false,
            );
          }
          groundAlt = (groundAlt + 1) % 3;
          g += 35 + rnd() * 8;
        }
        accGround = g - len;
      }
    }
  }

  // --- road-edge props: bikes / bicycles / bins / billboards -----------
  const edgePool = roadPool(3);
  const billPool = roadPool(5, new Set(['primary', 'secondary']));
  const tryKind = (
    kind: PropKind,
    color: () => number,
    s: () => number,
    pool: { pts: [number, number][]; w: number }[],
  ): void => {
    let tries = 0;
    while (counts[kind] < PROP_TARGETS[kind] && tries < PROP_TARGETS[kind] * 60) {
      tries++;
      const spot = edgeSpot(pool);
      if (!spot) continue;
      place(kind, spot.x, spot.y, spot.angle + (rnd() - 0.5) * 0.3, color(), s(), 2, true);
    }
  };
  tryKind('bike', () => BIKE_COLORS[Math.floor(rnd() * BIKE_COLORS.length)], () => 0.9 + rnd() * 0.25, edgePool);
  tryKind('bicycle', () => BIKE_COLORS[Math.floor(rnd() * BIKE_COLORS.length)], () => 0.9 + rnd() * 0.2, edgePool);
  tryKind('bin', () => 0x3a3a3e, () => 1, edgePool);
  tryKind('billboard', () => BILLBOARD_COLORS[Math.floor(rnd() * BILLBOARD_COLORS.length)], () => 1, billPool);

  // --- stalls: near market / supermarket / convenience POIs -------------
  const stallBases: { x: number; y: number }[] = [];
  for (const p of map.pois) {
    if (p.kind === 'marketplace' || p.kind === 'supermarket' || p.kind === 'convenience') {
      stallBases.push({ x: p.x, y: p.y });
    }
  }
  for (const b of map.buildings) {
    if (b.cat === 'commercial') {
      const bb = polyBBox(b.poly);
      stallBases.push({ x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 });
    }
  }
  {
    let tries = 0;
    while (counts.stall < PROP_TARGETS.stall && tries < PROP_TARGETS.stall * 80 && stallBases.length > 0) {
      tries++;
      const base = stallBases[Math.floor(rnd() * stallBases.length)];
      const a = rnd() * Math.PI * 2;
      const d = 2 + rnd() * 3;
      const x = base.x + Math.cos(a) * d;
      const y = base.y + Math.sin(a) * d;
      const rd = roadDist(x, y);
      if (rd.dist < rd.w / 2 + 0.5) continue; // stalls sit off the road
      place('stall', x, y, rnd() * Math.PI * 2, AWNING_COLORS[Math.floor(rnd() * AWNING_COLORS.length)], 1, 2, true);
    }
  }

  // --- benches: by the lakes --------------------------------------------
  {
    const verts: { x: number; y: number; cx: number; cy: number }[] = [];
    for (const w of map.water) {
      const bb = polyBBox(w.poly);
      const cx = (bb.minX + bb.maxX) / 2;
      const cy = (bb.minY + bb.maxY) / 2;
      for (const [x, y] of w.poly) verts.push({ x, y, cx, cy });
    }
    let tries = 0;
    while (counts.bench < PROP_TARGETS.bench && tries < PROP_TARGETS.bench * 80 && verts.length > 0) {
      tries++;
      const v = verts[Math.floor(rnd() * verts.length)];
      const a = Math.atan2(v.y - v.cy, v.x - v.cx);
      const d = 2 + rnd() * 2;
      const x = v.x + Math.cos(a) * d;
      const y = v.y + Math.sin(a) * d;
      const rd = roadDist(x, y);
      if (rd.dist < rd.w / 2 + 0.5) continue;
      place('bench', x, y, a + Math.PI / 2, 0x7a5a3a, 1, 2, true);
    }
  }

  // --- ground props: bushes / tufts / puddles / litter ------------------
  const randomPoint = (): { x: number; y: number } => ({
    x: minX + rnd() * (maxX - minX),
    y: minY + rnd() * (maxY - minY),
  });
  const tryGround = (kind: PropKind, color: () => number, s: () => number): void => {
    let tries = 0;
    while (counts[kind] < PROP_TARGETS[kind] && tries < PROP_TARGETS[kind] * 60) {
      tries++;
      const { x, y } = randomPoint();
      const rd = roadDist(x, y);
      if (rd.dist < rd.w / 2 + 0.3) continue; // off the road surface
      place(kind, x, y, rnd() * Math.PI * 2, color(), s(), 0.8);
    }
  };
  tryGround('bush', () => BUSH_COLORS[Math.floor(rnd() * BUSH_COLORS.length)], () => 0.8 + rnd() * 0.7);
  tryGround('tuft', () => 0x5d8347, () => 0.8 + rnd() * 0.5);
  tryGround('litter', () => LITTER_COLORS[Math.floor(rnd() * LITTER_COLORS.length)], () => 1);
  // puddles: 60% on the road surface, 40% on grass near a road
  {
    let tries = 0;
    while (counts.puddle < PROP_TARGETS.puddle && tries < PROP_TARGETS.puddle * 60) {
      tries++;
      if (rnd() < 0.6) {
        // on the road surface: a point on a random segment, offset
        // sideways by less than half the road width
        const r = edgePool[Math.floor(rnd() * edgePool.length)];
        const sIdx = Math.floor(rnd() * (r.pts.length - 1));
        const [x1, y1] = r.pts[sIdx];
        const [x2, y2] = r.pts[sIdx + 1];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 2) continue;
        const tt = rnd();
        const bx = x1 + (x2 - x1) * tt;
        const by = y1 + (y2 - y1) * tt;
        const sgn = rnd() < 0.5 ? 1 : -1;
        const off = rnd() * (r.w / 2 - 0.6) * sgn;
        const px = bx + (-(y2 - y1) / len) * off;
        const py = by + ((x2 - x1) / len) * off;
        place('puddle', px, py, 0, 0x4a7a9a, 0.8 + rnd() * 0.8, 1.5);
      } else {
        const { x, y } = randomPoint();
        const rd = roadDist(x, y);
        if (rd.dist < rd.w / 2 + 0.5 || rd.dist > rd.w / 2 + 3) continue;
        place('puddle', x, y, 0, 0x4a7a9a, 0.8 + rnd() * 0.8, 1.5);
      }
    }
  }
  return out;
}
