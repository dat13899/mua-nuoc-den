// GĐ10 — Pure rendering helpers so they can be
// unit-checked from node. cityMesh.ts imports these.
//
// 1. Building colour variety (GĐ0 debt: every house had the same red
//    roof + cream walls). Colours are picked DETERMINISTICALLY from
//    the building index (a hash, not random) so a building never
//    changes colour between runs or reloads. Palettes stay muted /
//    Zomboid-ish — no bright or cartoonish colours.
// 2. Tree scatter: deterministic trees on grass, away from buildings,
//    water, roads and the spawn area.

import { distToSegment, mulberry32, polyBBox } from './iso';
import type { GameMap } from './mapData';
import { insideAnyBuilding, insideAnyWater } from './zombies';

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
