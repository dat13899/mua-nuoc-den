// GĐ16 (3/3) — Surface detail (lớp 2 của hướng "thế giới chi tiết").
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// What this layer is: flat ground dressing + wall/pole dressing that
// makes the streets read as lived-in — litter, road cracks, gutter
// puddles, wall-base grime/moss, utility poles, laundry lines strung
// between close houses, ground-floor wall AC boxes, small hanging shop
// signs. Muted Zomboid palette, low alpha for stains. VISUAL ONLY:
// every detail has no collision radius — nothing here blocks movement
// (that is the layer-3 job). Placement is seeded (one mulberry32
// stream, fixed seed) so the same map always gets the same details.
//
// Relationship to the existing prop pass (src/render.ts scatterProps):
// that pass already places 197 generic litter + 40 puddles as
// StreetProps. This layer adds FINER debris (paper / plastic bag /
// bottle, right on the curb line + dense near markets) and LOW-SPOT
// gutter puddles whose look follows the rain (see wetFactor), plus six
// kinds the prop pass does not have at all (crack / grime / pole /
// laundry / ac / sign). Counts below are for THIS layer only.
//
// Drawing: two hook points in MapScene (see the report — this module
// never touches MapScene itself):
//  - ground kinds (litter / crack / puddle / grime) are flat decals:
//    drawSurfaceDetails(g, details, view, wet, 'ground') on the ground
//    graphics, right after the ground-props loop in draw().
//  - raised kinds (pole / laundry / ac / sign) sit above the ground
//    and must join the depth sort like solid props, or the building
//    wall faces (drawn after the ground layer) would paint over them:
//    one entry per detail in the items list + drawSurfaceDetail(gg, d)
//    in the dispatch.
//
// Grime placement rule (GĐ16 grime fix): the iso camera looks from the
// south, so ground on the NORTH side of a house is hidden behind the
// house itself — grime is only scattered on visible wall faces
// (south / east / west, see isVisibleWallFace). North-facing grime
// (44 of 160 before the fix) was drawn but invisible even at max zoom.

import { PX_PER_M, distToSegment, mulberry32, pointInPoly, polyBBox, worldToScreen } from './iso';
import type { GameMap, MapBuilding } from './mapData';
import { computeDoor } from './interior';
import type { DoorInfo } from './interior';
import { insideAnyWater } from './zombies';
import { computeShopfronts } from './render';
import type { WeatherKind } from './weather';

export type SurfaceKind =
  | 'litter' | 'crack' | 'puddle' | 'grime'
  | 'pole' | 'laundry' | 'ac' | 'sign';

export interface SurfaceDetail {
  kind: SurfaceKind;
  /** anchor point, world metres (laundry: first endpoint) */
  x: number;
  y: number;
  /** laundry: second endpoint (other kinds: 0) */
  x2: number;
  y2: number;
  /** orientation: crack direction / wall direction / pole crossarm angle */
  angle: number;
  /** outward wall normal (ac / sign / grime; other kinds: 0) */
  nx: number;
  ny: number;
  /** size scale */
  s: number;
  /** length in metres (crack length / laundry span / pole height / grime width) */
  len: number;
  /** sub-variant (litter: 0 paper / 1 bag / 2 bottle; grime: 0 dirt / 1 moss / 2 damp) */
  v: number;
  /** muted palette colour */
  color: number;
  /** building index (wall kinds + laundry endpoints; -1 when none) */
  b1: number;
  b2: number;
}

/** Fixed seed — the surface never changes between runs. */
export const SURFACE_SEED = 20261212;

/** Per-kind placement targets (this layer only). */
export const SURFACE_TARGETS: Record<SurfaceKind, number> = {
  litter: 200,
  crack: 130,
  puddle: 50,
  grime: 160,
  pole: 120,
  laundry: 25,
  ac: 50,
  sign: 35,
};

/** Hard cap for the whole layer (task: ~600-900 details total). */
export const SURFACE_TOTAL_CAP = 900;

/** Minimum total the check requires (targets sum to 770; a shortfall
 * in one kind — e.g. too few close building pairs for laundry — must
 * not silently drop the layer below a lived-in density). */
export const SURFACE_TOTAL_MIN = 600;

const GROUND_KINDS: SurfaceKind[] = ['litter', 'crack', 'puddle', 'grime'];
const RAISED_KINDS: SurfaceKind[] = ['pole', 'laundry', 'ac', 'sign'];

const LITTER_COLORS = [0xd8d8c8, 0x9ab8c8, 0x4a5a3a]; // paper / bag / bottle
const GRIME_COLORS = [0x2a2620, 0x3a4a2a, 0x1e1e1c]; // dirt / moss / damp
const SIGN_COLORS = [0x2a6a6a, 0x8a2a2a, 0xc8a848, 0x2a4a6a];
const CLOTH_COLORS = [0xd8d8c8, 0x7a8aaa, 0x8a6a5a, 0x6a7a5a, 0xc8b878];
const AC_COLOR = 0xb8b8b0;
const POLE_COLOR = 0x3a3230;
const LINE_COLOR = 0x8a8578;
const CRACK_COLOR = 0x6a6a62; // worn dusty crack edge: light grey so it
// reads on black asphalt (0x3a3a3e) — GĐ16-visibility: was 0x2a2a28,
// a 1px near-black line on a near-black road, invisible even at max zoom
const PUDDLE_COLOR = 0x4a7a9a;

/** Market POI kinds (same set the stall pass uses). */
const MARKET_POI_KINDS = new Set(['marketplace', 'supermarket', 'convenience']);
/** Roads poles run along (same "major" set as the lamp walk + residential). */
const POLE_ROAD_TYPES = new Set(['primary', 'secondary', 'tertiary', 'residential']);

// --- small geometry helpers -------------------------------------------------

/** Closest points between two segments (correct when they do not
 * intersect — the closest pair is always an endpoint to the other
 * segment; intersecting pairs return d = 0 with the first endpoints). */
function segSegClosest(
  ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, dx: number, dy: number,
): { d: number; px: number; py: number; qx: number; qy: number } {
  const closestOn = (
    px: number, py: number, x1: number, y1: number, x2: number, y2: number,
  ): { x: number; y: number; d: number } => {
    const ex = x2 - x1;
    const ey = y2 - y1;
    const len2 = ex * ex + ey * ey;
    let t = 0;
    if (len2 > 0) t = Math.max(0, Math.min(1, ((px - x1) * ex + (py - y1) * ey) / len2));
    const x = x1 + t * ex;
    const y = y1 + t * ey;
    return { x, y, d: Math.hypot(px - x, py - y) };
  };
  let best = { d: Infinity, px: ax, py: ay, qx: cx, qy: cy };
  for (const [px, py, x1, y1, x2, y2, onFirst] of [
    [ax, ay, cx, cy, dx, dy, true],
    [bx, by, cx, cy, dx, dy, true],
    [cx, cy, ax, ay, bx, by, false],
    [dx, dy, ax, ay, bx, by, false],
  ] as const) {
    const c = closestOn(px, py, x1, y1, x2, y2);
    if (c.d < best.d) {
      best = onFirst
        ? { d: c.d, px, py, qx: c.x, qy: c.y }
        : { d: c.d, px: c.x, py: c.y, qx: px, qy: py };
    }
  }
  return best;
}

/** Outward unit normal of a wall edge (away from the polygon centroid). */
function edgeNormal(
  poly: [number, number][], i: number,
): { nx: number; ny: number; ux: number; uy: number } {
  const [x1, y1] = poly[i];
  const [x2, y2] = poly[(i + 1) % poly.length];
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of poly) {
    cx += x;
    cy += y;
  }
  cx /= poly.length;
  cy /= poly.length;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  let nx = -uy;
  let ny = ux;
  if ((mx - cx) * nx + (my - cy) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { nx, ny, ux, uy };
}

/**
 * Is this outward wall normal on a face the iso camera can see? The
 * camera looks from the south, so a face is visible when its outward
 * normal points south (ny > 0) or east / west (x-dominant). A north
 * face — normal pointing in -y and y-dominant — is hidden behind the
 * house: ground just outside it is occluded by the wall itself. A
 * 45° diagonal north face (|ny| == |nx|) counts as hidden — it is not
 * x-dominant. Used by the grime scatter (and exported for the check).
 */
export function isVisibleWallFace(n: { nx: number; ny: number }): boolean {
  return !(n.ny < 0 && Math.abs(n.ny) >= Math.abs(n.nx));
}

// --- spatial indexes (same pattern as render.ts) ------------------------------

interface RoadSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  angle: number;
}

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

function queryRoadGrid(
  grid: Map<string, RoadSeg[]>, cell: number, x: number, y: number, radius: number,
): RoadSeg[] {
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

/** Distance to the nearest road centreline + that road's width (brute
 * force over all segments — for checks and tools, not the scatter). */
export function nearestRoad(map: GameMap, x: number, y: number): { dist: number; w: number } {
  let best = Infinity;
  let w = 0;
  for (const r of map.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const d = distToSegment(x, y, r.pts[i][0], r.pts[i][1], r.pts[i + 1][0], r.pts[i + 1][1]);
      if (d < best) {
        best = d;
        w = r.w;
      }
    }
  }
  return { dist: best, w };
}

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

// --- scatter ------------------------------------------------------------------

/**
 * Place all surface details for the map. Deterministic: same map +
 * same seed -> byte-identical list (one mulberry32 stream, fixed
 * iteration order). All details are visual-only (no `r` collision
 * field anywhere): nothing here blocks movement, doors, or the spawn.
 */
export function scatterSurfaceDetails(map: GameMap, seed = SURFACE_SEED): SurfaceDetail[] {
  const rnd = mulberry32(seed);
  const rGrid = buildRoadGrid(map, 50);
  const bGrid = buildBuildingGrid(map, 100);
  const shopfronts = computeShopfronts(map);
  const out: SurfaceDetail[] = [];
  const counts: Record<SurfaceKind, number> = {
    litter: 0, crack: 0, puddle: 0, grime: 0, pole: 0, laundry: 0, ac: 0, sign: 0,
  };

  const roadDist = (x: number, y: number): { dist: number; w: number } => {
    let best = Infinity;
    let w = 0;
    for (const s of queryRoadGrid(rGrid, 50, x, y, 60)) {
      const d = distToSegment(x, y, s.x1, s.y1, s.x2, s.y2);
      if (d < best) {
        best = d;
        w = s.w;
      }
    }
    return { dist: best, w };
  };
  const insideB = (x: number, y: number): boolean => {
    const cx = Math.floor(x / 100);
    const cy = Math.floor(y / 100);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const i of bGrid.get(`${gx},${gy}`) ?? []) {
          if (pointInPoly(x, y, map.buildings[i].poly)) return true;
        }
      }
    }
    return false;
  };
  const insideW = (x: number, y: number): boolean => insideAnyWater(map, x, y);
  const doors: DoorInfo[] = map.buildings.map((b) => computeDoor(b, (x, y) => roadDist(x, y).dist));
  // door APPROACH points (1.5m outside each door — where a person
  // stands to open it, the same points render.ts clears props from):
  // poles / AC / signs keep clear of these, so no doorway is ever
  // visually blocked.
  const doorPts = doors.map((d) => ({ x: d.mid.x + d.nx * 1.5, y: d.mid.y + d.ny * 1.5 }));
  const nearDoor = (x: number, y: number, r: number): boolean => {
    for (const p of doorPts) {
      if (Math.hypot(p.x - x, p.y - y) < r) return true;
    }
    return false;
  };
  const spawn = { x: 0, y: 0 }; // map centre = spawn area

  const base = (kind: SurfaceKind): SurfaceDetail => ({
    kind, x: 0, y: 0, x2: 0, y2: 0, angle: 0, nx: 0, ny: 0,
    s: 1, len: 0, v: 0, color: 0, b1: -1, b2: -1,
  });
  const push = (d: SurfaceDetail): void => {
    out.push(d);
    counts[d.kind]++;
  };

  // --- utility poles: walk every eligible road, evenly spaced ---------
  // (spacing = total eligible length / target, so the poles cover ALL
  // major + residential roads instead of filling the cap on the first
  // few, the way the lamp walk does). Poles stand just outside the
  // parked-car band (half-width + 2.45m) so no parked car spawns on
  // top of one, 2m clear of doors, 6m clear of the spawn point.
  {
    const eligible = map.roads.filter((r) => POLE_ROAD_TYPES.has(r.type) && r.w >= 4 && r.pts.length >= 2);
    let totalLen = 0;
    for (const r of eligible) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        totalLen += Math.hypot(r.pts[i + 1][0] - r.pts[i][0], r.pts[i + 1][1] - r.pts[i][1]);
      }
    }
    const step = totalLen / Math.max(1, SURFACE_TARGETS.pole);
    // Two passes: the even first pass covers every road (but building
    // fronts on the curb reject ~half the steps), the finer second pass
    // (half step, offset phase) tops the total up, still evenly spread.
    for (const pass of [0, 1]) {
      if (counts.pole >= SURFACE_TARGETS.pole) break;
      const passStep = pass === 0 ? step : step / 2;
      let side = rnd() < 0.5 ? 1 : -1;
      for (const r of eligible) {
        if (counts.pole >= SURFACE_TARGETS.pole) break;
        let acc = passStep * (pass === 0 ? 0.3 + rnd() * 0.4 : 0.7);
        for (let i = 0; i < r.pts.length - 1; i++) {
          const [x1, y1] = r.pts[i];
          const [x2, y2] = r.pts[i + 1];
          const len = Math.hypot(x2 - x1, y2 - y1);
          if (len < 1) continue;
          const dx = (x2 - x1) / len;
          const dy = (y2 - y1) / len;
          const nx = -dy;
          const ny = dx;
          let d = acc;
          while (d < len && counts.pole < SURFACE_TARGETS.pole) {
            // try a few variants at this step (the first building front
            // often sits right on the curb, so a single offset would
            // reject most steps): two offsets x two sides x a 15m nudge
            const variants: { off: number; sd: number; dd: number }[] = [];
            for (const off of [3.2, 2.7]) {
              for (const sd of [side, -side]) {
                variants.push({ off, sd, dd: 0 });
                variants.push({ off, sd, dd: 15 });
              }
            }
            let placed = false;
            for (const v of variants) {
              if (placed) break;
              const a = d + v.dd;
              if (a >= len) continue;
              const px = x1 + dx * a + nx * (r.w / 2 + v.off) * v.sd;
              const py = y1 + dy * a + ny * (r.w / 2 + v.off) * v.sd;
              // clear of EVERY nearby road's parked-car band
              let bandOk = true;
              for (const s of queryRoadGrid(rGrid, 50, px, py, 8)) {
                if (distToSegment(px, py, s.x1, s.y1, s.x2, s.y2) < s.w / 2 + 2.45 + 0.15) {
                  bandOk = false;
                  break;
                }
              }
              if (
                bandOk && !insideB(px, py) && !insideW(px, py)
                && !nearDoor(px, py, 2) && Math.hypot(px - spawn.x, py - spawn.y) >= 6
                && !out.some((o) => o.kind === 'pole' && Math.hypot(o.x - px, o.y - py) < 20)
              ) {
                const det = base('pole');
                det.x = px;
                det.y = py;
                det.angle = Math.atan2(dy, dx);
                det.len = 6; // pole height, metres
                det.color = POLE_COLOR;
                push(det);
                placed = true;
              }
            }
            d += passStep;
            side = -side;
          }
          acc = d - len;
        }
      }
    }
  }

  // --- laundry lines: between two buildings facing each other ---------
  // across a 2-8m gap (Hanoi alleys). One line per building at most;
  // endpoints sit on the two closest wall edges, line at 2.5m height.
  {
    const centroids = map.buildings.map((b) => {
      const bb = polyBBox(b.poly);
      return { x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 };
    });
    const cGrid = new Map<string, number[]>();
    for (let i = 0; i < centroids.length; i++) {
      const k = `${Math.floor(centroids[i].x / 10)},${Math.floor(centroids[i].y / 10)}`;
      const l = cGrid.get(k);
      if (l) l.push(i);
      else cGrid.set(k, [i]);
    }
    const used = new Set<number>();
    for (let i = 0; i < map.buildings.length && counts.laundry < SURFACE_TARGETS.laundry; i++) {
      if (used.has(i)) continue;
      const bi = map.buildings[i];
      if (bi.cat !== 'house' && bi.cat !== 'apartments' && bi.cat !== 'commercial') continue;
      const cx = Math.floor(centroids[i].x / 10);
      const cy = Math.floor(centroids[i].y / 10);
      let bestPair: { j: number; d: number; px: number; py: number; qx: number; qy: number } | null = null;
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          for (const j of cGrid.get(`${gx},${gy}`) ?? []) {
            if (j <= i || used.has(j)) continue;
            const bj = map.buildings[j];
            if (bj.cat !== 'house' && bj.cat !== 'apartments' && bj.cat !== 'commercial') continue;
            if (Math.hypot(centroids[i].x - centroids[j].x, centroids[i].y - centroids[j].y) > 14) continue;
            for (let a = 0; a < bi.poly.length; a++) {
              const [ax, ay] = bi.poly[a];
              const [bx, by] = bi.poly[(a + 1) % bi.poly.length];
              if (ax === bx && ay === by) continue;
              for (let c = 0; c < bj.poly.length; c++) {
                const [cX, cY] = bj.poly[c];
                const [dX, dY] = bj.poly[(c + 1) % bj.poly.length];
                if (cX === dX && cY === dY) continue;
                const cc = segSegClosest(ax, ay, bx, by, cX, cY, dX, dY);
                if (cc.d >= 2 && cc.d <= 8 && (!bestPair || cc.d < bestPair.d)) {
                  bestPair = { j, d: cc.d, px: cc.px, py: cc.py, qx: cc.qx, qy: cc.qy };
                }
              }
            }
          }
        }
      }
      if (!bestPair) continue;
      const { j, d, px, py, qx, qy } = bestPair;
      if (Math.hypot(px - spawn.x, py - spawn.y) < 6) continue;
      // endpoints sit exactly ON the wall edges, and ray-casting
      // classifies boundary points as inside the building — nudge each
      // end 0.15m into the gap so the line anchors just off the walls.
      // (Terraced houses sometimes share/overlap a wall in OSM, so the
      // nudged ends must still be validated: if either end lands inside
      // ANY building — a third one, or the overlap itself — drop the pair.)
      const ux = (qx - px) / d;
      const uy = (qy - py) / d;
      const ex = px + ux * 0.15;
      const ey = py + uy * 0.15;
      const ex2 = qx - ux * 0.15;
      const ey2 = qy - uy * 0.15;
      if (insideB(ex, ey) || insideB(ex2, ey2) || insideW(ex, ey) || insideW(ex2, ey2)) continue;
      const det = base('laundry');
      det.x = ex;
      det.y = ey;
      det.x2 = ex2;
      det.y2 = ey2;
      det.angle = Math.atan2(qy - py, qx - px);
      det.len = d;
      det.v = 2 + Math.floor(rnd() * 3); // 2-4 cloth pieces
      det.color = LINE_COLOR;
      det.b1 = i;
      det.b2 = j;
      push(det);
      used.add(i);
      used.add(j);
    }
  }

  // --- wall-attached kinds: AC boxes + hanging signs --------------------
  // Shared helper: the wall edge of a building whose midpoint is
  // closest to a road (the street-facing wall), excluding the door edge.
  const streetEdge = (
    b: MapBuilding, bIdx: number,
  ): { i: number; nx: number; ny: number; ux: number; uy: number; mid: { x: number; y: number } } | null => {
    const door = doors[bIdx];
    let best: { i: number; d: number } | null = null;
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      // the door edge is the one whose midpoint IS the door midpoint
      if (Math.hypot(mx - door.mid.x, my - door.mid.y) < 0.01) continue;
      const d = roadDist(mx, my).dist;
      if (!best || d < best.d) best = { i, d };
    }
    if (!best) return null;
    const n = edgeNormal(b.poly, best.i);
    const [x1, y1] = b.poly[best.i];
    const [x2, y2] = b.poly[(best.i + 1) % b.poly.length];
    return { i: best.i, ...n, mid: { x: (x1 + x2) / 2, y: (y1 + y2) / 2 } };
  };
  const shuffled = [...map.buildings.keys()];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  // AC boxes: ground-floor wall units (the houseDetail window units
  // live upstairs — these are the street-level boxes Hanoi walls are
  // covered in). One per building, 1.5m clear of the door.
  for (const bIdx of shuffled) {
    if (counts.ac >= SURFACE_TARGETS.ac) break;
    const b = map.buildings[bIdx];
    if (b.h < 3) continue;
    if (b.cat !== 'house' && b.cat !== 'apartments' && b.cat !== 'commercial') continue;
    const e = streetEdge(b, bIdx);
    if (!e) continue;
    if (roadDist(e.mid.x, e.mid.y).dist > 12) continue; // must face a street
    const [x1, y1] = b.poly[e.i];
    const [x2, y2] = b.poly[(e.i + 1) % b.poly.length];
    const t = 0.25 + rnd() * 0.5;
    const px = x1 + (x2 - x1) * t + e.nx * 0.15;
    const py = y1 + (y2 - y1) * t + e.ny * 0.15;
    if (insideB(px, py) || insideW(px, py)) continue;
    if (nearDoor(px, py, 1.5)) continue;
    if (Math.hypot(px - spawn.x, py - spawn.y) < 6) continue;
    const det = base('ac');
    det.x = px;
    det.y = py;
    det.angle = Math.atan2(e.uy, e.ux);
    det.nx = e.nx;
    det.ny = e.ny;
    det.len = 0.7; // box width along the wall
    det.color = AC_COLOR;
    det.b1 = bIdx;
    push(det);
  }
  // Hanging shop signs: small boards sticking out perpendicular to the
  // street-facing wall of a shop (commercial, or a shop POI on the
  // footprint — the same shopfront rule as the sign bands, which run
  // FLAT on the wall; these hang OUT from it, so they never duplicate).
  for (const bIdx of shuffled) {
    if (counts.sign >= SURFACE_TARGETS.sign) break;
    const b = map.buildings[bIdx];
    if (b.cat !== 'commercial' && !shopfronts.has(bIdx)) continue;
    const e = streetEdge(b, bIdx);
    if (!e) continue;
    if (roadDist(e.mid.x, e.mid.y).dist > 12) continue;
    const [x1, y1] = b.poly[e.i];
    const [x2, y2] = b.poly[(e.i + 1) % b.poly.length];
    const t = 0.25 + rnd() * 0.5;
    const px = x1 + (x2 - x1) * t + e.nx * 0.55;
    const py = y1 + (y2 - y1) * t + e.ny * 0.55;
    if (insideB(px, py) || insideW(px, py)) continue;
    if (nearDoor(px, py, 1.5)) continue;
    if (Math.hypot(px - spawn.x, py - spawn.y) < 6) continue;
    const det = base('sign');
    det.x = px;
    det.y = py;
    det.angle = Math.atan2(e.uy, e.ux);
    det.nx = e.nx;
    det.ny = e.ny;
    det.len = 0.9; // board width (sticks out from the wall)
    det.v = Math.floor(rnd() * SIGN_COLORS.length);
    det.color = SIGN_COLORS[det.v];
    det.b1 = bIdx;
    push(det);
  }

  // --- spawn cluster: the first streets must read as lived-in too ---
  // (a uniform scatter over 1.5x1.5km leaves ~4 details within 60m of
  // the spawn — the same lesson as the eye-fix2 prop cluster). These
  // count TOWARD the targets above; the global passes below top up.
  {
    const CLUSTER = { litter: 12, crack: 6, puddle: 4, grime: 6 };
    const segs: { x1: number; y1: number; x2: number; y2: number; w: number }[] = [];
    for (const r of map.roads) {
      if (r.w < 2 || r.pts.length < 2) continue;
      for (let i = 0; i < r.pts.length - 1; i++) {
        const [x1, y1] = r.pts[i];
        const [x2, y2] = r.pts[i + 1];
        if (distToSegment(0, 0, x1, y1, x2, y2) < 80) {
          segs.push({ x1, y1, x2, y2, w: r.w });
        }
      }
    }
    // a random point on a near-spawn segment + its sideways normal
    const segPoint = (): { bx: number; by: number; nx: number; ny: number; w: number } | null => {
      if (segs.length === 0) return null;
      const s = segs[Math.floor(rnd() * segs.length)];
      const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
      if (len < 2) return null;
      const t = rnd();
      return {
        bx: s.x1 + (s.x2 - s.x1) * t,
        by: s.y1 + (s.y2 - s.y1) * t,
        nx: -(s.y2 - s.y1) / len,
        ny: (s.x2 - s.x1) / len,
        w: s.w,
      };
    };
    let tries = 0;
    while (counts.litter < CLUSTER.litter && tries < 200) {
      tries++;
      const p = segPoint();
      if (!p) break;
      const side = rnd() < 0.5 ? 1 : -1;
      const off = (p.w / 2 + 0.3 + rnd() * 1.2) * side;
      const x = p.bx + p.nx * off;
      const y = p.by + p.ny * off;
      if (insideB(x, y) || insideW(x, y)) continue;
      const roll = rnd();
      const v = roll < 0.45 ? 0 : roll < 0.8 ? 1 : 2;
      const det = base('litter');
      det.x = x;
      det.y = y;
      det.angle = rnd() * Math.PI * 2;
      det.v = v;
      det.color = LITTER_COLORS[v];
      push(det);
    }
    tries = 0;
    while (counts.crack < CLUSTER.crack && tries < 200) {
      tries++;
      const p = segPoint();
      if (!p) break;
      const lat = (rnd() * 2 - 1) * (p.w / 2 + 1.5);
      const x = p.bx + p.nx * lat;
      const y = p.by + p.ny * lat;
      if (insideB(x, y) || insideW(x, y)) continue;
      const det = base('crack');
      det.x = x;
      det.y = y;
      det.angle = rnd() * Math.PI;
      det.len = 0.8 + rnd() * 1.4;
      det.color = CRACK_COLOR;
      push(det);
    }
    tries = 0;
    while (counts.puddle < CLUSTER.puddle && tries < 200) {
      tries++;
      const p = segPoint();
      if (!p) break;
      const side = rnd() < 0.5 ? 1 : -1;
      const off = (p.w / 2 - 0.6 + rnd() * 1.6) * side;
      const x = p.bx + p.nx * off;
      const y = p.by + p.ny * off;
      if (insideB(x, y) || insideW(x, y)) continue;
      const det = base('puddle');
      det.x = x;
      det.y = y;
      det.s = 0.7 + rnd() * 0.7;
      det.color = PUDDLE_COLOR;
      push(det);
    }
    tries = 0;
    const nearBuildings = map.buildings
      .map((b, i) => ({ b, i }))
      .filter(({ b }) => {
        const bb = polyBBox(b.poly);
        const cx = (bb.minX + bb.maxX) / 2;
        const cy = (bb.minY + bb.maxY) / 2;
        return Math.hypot(cx, cy) < 80;
      });
    while (counts.grime < CLUSTER.grime && tries < 200 && nearBuildings.length > 0) {
      tries++;
      const { b, i: bIdx } = nearBuildings[Math.floor(rnd() * nearBuildings.length)];
      const ei = Math.floor(rnd() * b.poly.length);
      const [x1, y1] = b.poly[ei];
      const [x2, y2] = b.poly[(ei + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const t = 0.05 + rnd() * 0.9;
      const n = edgeNormal(b.poly, ei);
      // GĐ16 grime fix: skip north faces — ground there is hidden
      // behind the house from the iso camera (see isVisibleWallFace).
      if (!isVisibleWallFace(n)) continue;
      const off = 0.1 + rnd() * 0.3;
      const px = x1 + (x2 - x1) * t + n.nx * off;
      const py = y1 + (y2 - y1) * t + n.ny * off;
      if (insideB(px, py) || insideW(px, py)) continue;
      const det = base('grime');
      det.x = px;
      det.y = py;
      det.angle = Math.atan2(n.uy, n.ux);
      det.nx = n.nx;
      det.ny = n.ny;
      det.len = 0.4 + rnd() * 0.5;
      det.s = 0.8 + rnd() * 0.5;
      det.v = Math.floor(rnd() * GRIME_COLORS.length);
      det.color = GRIME_COLORS[det.v];
      det.b1 = bIdx;
      push(det);
    }
  }

  // --- wall-base grime / moss / damp --------------------------------------
  {
    let tries = 0;
    while (counts.grime < SURFACE_TARGETS.grime && tries < SURFACE_TARGETS.grime * 40) {
      tries++;
      const bIdx = Math.floor(rnd() * map.buildings.length);
      const b = map.buildings[bIdx];
      const ei = Math.floor(rnd() * b.poly.length);
      const [x1, y1] = b.poly[ei];
      const [x2, y2] = b.poly[(ei + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const t = 0.05 + rnd() * 0.9;
      const n = edgeNormal(b.poly, ei);
      // GĐ16 grime fix: skip north faces — ground there is hidden
      // behind the house from the iso camera (see isVisibleWallFace).
      if (!isVisibleWallFace(n)) continue;
      const off = 0.1 + rnd() * 0.3;
      const px = x1 + (x2 - x1) * t + n.nx * off;
      const py = y1 + (y2 - y1) * t + n.ny * off;
      if (insideB(px, py) || insideW(px, py)) continue;
      const det = base('grime');
      det.x = px;
      det.y = py;
      det.angle = Math.atan2(n.uy, n.ux);
      det.nx = n.nx;
      det.ny = n.ny;
      det.len = 0.4 + rnd() * 0.5; // patch width along the wall
      det.s = 0.8 + rnd() * 0.5;
      det.v = Math.floor(rnd() * GRIME_COLORS.length);
      det.color = GRIME_COLORS[det.v];
      det.b1 = bIdx;
      push(det);
    }
  }

  // --- road cracks: on the road surface + the sidewalk strip --------------
  {
    const roadPool = map.roads.filter((r) => r.w >= 2 && r.pts.length >= 2);
    let tries = 0;
    while (counts.crack < SURFACE_TARGETS.crack && tries < SURFACE_TARGETS.crack * 60) {
      tries++;
      const r = roadPool[Math.floor(rnd() * roadPool.length)];
      const s = Math.floor(rnd() * (r.pts.length - 1));
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 2) continue;
      const t = rnd();
      const bx = x1 + (x2 - x1) * t;
      const by = y1 + (y2 - y1) * t;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      // lateral offset: anywhere from the road centre out to 1.5m past
      // the edge (road surface + sidewalk), either side
      const lat = (rnd() * 2 - 1) * (r.w / 2 + 1.5);
      const px = bx + nx * lat;
      const py = by + ny * lat;
      if (insideB(px, py) || insideW(px, py)) continue;
      const det = base('crack');
      det.x = px;
      det.y = py;
      det.angle = Math.atan2(y2 - y1, x2 - x1) + (rnd() - 0.5) * 1.0;
      det.len = 0.8 + rnd() * 1.4;
      det.color = CRACK_COLOR;
      push(det);
    }
  }

  // --- litter: curb line + dense near markets ------------------------------
  {
    const marketBases = map.pois.filter((p) => MARKET_POI_KINDS.has(p.kind));
    const roadPool = map.roads.filter((r) => r.w >= 2 && r.pts.length >= 2);
    let tries = 0;
    while (counts.litter < SURFACE_TARGETS.litter && tries < SURFACE_TARGETS.litter * 60) {
      tries++;
      let px = 0;
      let py = 0;
      if (marketBases.length > 0 && rnd() < 0.3) {
        const m = marketBases[Math.floor(rnd() * marketBases.length)];
        const a = rnd() * Math.PI * 2;
        const d = 1 + rnd() * 5;
        px = m.x + Math.cos(a) * d;
        py = m.y + Math.sin(a) * d;
      } else {
        const r = roadPool[Math.floor(rnd() * roadPool.length)];
        const s = Math.floor(rnd() * (r.pts.length - 1));
        const [x1, y1] = r.pts[s];
        const [x2, y2] = r.pts[s + 1];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 2) continue;
        const t = rnd();
        const bx = x1 + (x2 - x1) * t;
        const by = y1 + (y2 - y1) * t;
        const nx = -(y2 - y1) / len;
        const ny = (x2 - x1) / len;
        const side = rnd() < 0.5 ? 1 : -1;
        const off = (r.w / 2 + 0.3 + rnd() * 1.2) * side;
        px = bx + nx * off;
        py = by + ny * off;
      }
      if (insideB(px, py) || insideW(px, py)) continue;
      const roll = rnd();
      const v = roll < 0.45 ? 0 : roll < 0.8 ? 1 : 2; // paper / bag / bottle
      const det = base('litter');
      det.x = px;
      det.y = py;
      det.angle = rnd() * Math.PI * 2;
      det.v = v;
      det.color = LITTER_COLORS[v];
      push(det);
    }
  }

  // --- gutter puddles: low spots at the road edge ---------------------------
  {
    const roadPool = map.roads.filter((r) => r.w >= 3 && r.pts.length >= 2);
    let tries = 0;
    while (counts.puddle < SURFACE_TARGETS.puddle && tries < SURFACE_TARGETS.puddle * 60) {
      tries++;
      const r = roadPool[Math.floor(rnd() * roadPool.length)];
      const s = Math.floor(rnd() * (r.pts.length - 1));
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 2) continue;
      const t = rnd();
      const bx = x1 + (x2 - x1) * t;
      const by = y1 + (y2 - y1) * t;
      const nx = -(y2 - y1) / len;
      const ny = (x2 - x1) / len;
      const side = rnd() < 0.5 ? 1 : -1;
      const off = (r.w / 2 - 0.6 + rnd() * 1.6) * side;
      const px = bx + nx * off;
      const py = by + ny * off;
      if (insideB(px, py) || insideW(px, py)) continue;
      const det = base('puddle');
      det.x = px;
      det.y = py;
      det.s = 0.7 + rnd() * 0.7; // radius scale (base radius 0.55m)
      det.color = PUDDLE_COLOR;
      push(det);
    }
  }

  return out;
}

// --- rain ---------------------------------------------------------------------

/**
 * How wet the ground looks (0..1) for a weather kind. The parent passes
 * wetFactor(this.currentWeather()) into drawSurfaceDetails — puddles
 * grow + darken with rain, and dry out (faint) when it stops.
 */
export function wetFactor(kind: WeatherKind): number {
  switch (kind) {
    case 'rain_heavy':
      return 1;
    case 'rain_light':
      return 0.5;
    case 'snow':
      return 0.3;
    default:
      return 0;
  }
}

// --- drawing --------------------------------------------------------------------

/** Minimal graphics surface the draw functions need — Phaser's
 * Graphics satisfies this structurally, and a recording stub does in
 * the node check. */
export interface SurfaceGraphics {
  fillStyle(color: number, alpha?: number): void;
  lineStyle(width: number, color: number, alpha?: number): void;
  fillEllipse(x: number, y: number, w: number, h: number): void;
  fillCircle(x: number, y: number, r: number): void;
  fillPoints(points: { x: number; y: number }[], close?: boolean): void;
  lineBetween(x1: number, y1: number, x2: number, y2: number): void;
}

export interface SurfaceView {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** Screen radii of a world-space circle of radius r (same iso math as
 * roadJointRadii in render.ts: rx = r*sqrt(2)*cos30*S). */
function groundEllipseRadii(r: number): { rx: number; ry: number } {
  const rx = r * PX_PER_M * 1.1;
  const ry = rx * 0.577;
  return { rx, ry };
}

/** Draw ONE detail (any kind). Used by the depth-sort dispatch for
 * raised kinds; the batch function below is the ground-pass entry. */
export function drawSurfaceDetail(g: SurfaceGraphics, d: SurfaceDetail, wet: number): void {
  switch (d.kind) {
    case 'litter': {
      const c = Math.cos(d.angle);
      const s = Math.sin(d.angle);
      if (d.v === 0) {
        // paper scrap: a small pale quad, rotated (0.30 x 0.20m —
        // GĐ16-visibility: was 0.20 x 0.13m, unreadable at zoom 1)
        const hw = 0.15;
        const hh = 0.1;
        const corners = [
          [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh],
        ].map(([ox, oy]) => worldToScreen(d.x + ox * c - oy * s, d.y + ox * s + oy * c, 0));
        g.fillStyle(d.color, 0.9);
        g.fillPoints(corners, true);
      } else if (d.v === 1) {
        // plastic bag: a pale flattened blob (0.52m wide —
        // GĐ16-visibility: was 0.34m)
        const p = worldToScreen(d.x, d.y, 0);
        const { rx, ry } = groundEllipseRadii(0.26);
        g.fillStyle(d.color, 0.75);
        g.fillEllipse(p.x, p.y, rx * 2, ry * 2);
      } else {
        // bottle: a tiny dark capsule (0.36m — GĐ16-visibility: was 0.24m)
        const p = worldToScreen(d.x, d.y, 0);
        const { rx, ry } = groundEllipseRadii(0.18);
        g.fillStyle(d.color, 0.9);
        g.fillEllipse(p.x, p.y, rx * 2, ry * 2);
      }
      break;
    }
    case 'crack': {
      // zigzag polyline, 3 segments, 2px light-grey worn edge
      // (GĐ16-visibility: was 1px / alpha 0.55 / near-black — invisible
      // on black asphalt even at max zoom)
      const c = Math.cos(d.angle);
      const s = Math.sin(d.angle);
      const nx = -s;
      const ny = c;
      const segLen = d.len / 3;
      let px = d.x;
      let py = d.y;
      g.lineStyle(2, d.color, 0.8);
      for (let i = 0; i < 3; i++) {
        const jit = (i === 0 ? 0 : (i % 2 === 0 ? 0.15 : -0.15));
        const qx = px + c * segLen + nx * jit;
        const qy = py + s * segLen + ny * jit;
        const a = worldToScreen(px, py, 0);
        const b = worldToScreen(qx, qy, 0);
        g.lineBetween(a.x, a.y, b.x, b.y);
        px = qx;
        py = qy;
      }
      break;
    }
    case 'puddle': {
      // blue-grey ellipse; rain makes it bigger + darker (wet 0..1)
      // (GĐ16-visibility: base radius 0.55 -> 0.9m, dry alpha 0.3 -> 0.5 —
      // was a faint ~14px smudge at zoom 1, missed even in light rain)
      const p = worldToScreen(d.x, d.y, 0);
      const r = 0.9 * d.s * (1 + 0.25 * wet);
      const { rx, ry } = groundEllipseRadii(r);
      g.fillStyle(d.color, 0.5 + 0.25 * wet);
      g.fillEllipse(p.x, p.y, rx * 2, ry * 2);
      g.fillStyle(0x8ab8d8, 0.12 + 0.1 * wet);
      g.fillEllipse(p.x, p.y, rx * 1.2, ry * 1.2);
      break;
    }
    case 'grime': {
      // dark patch at the wall base: outer wash + darker core
      // (GĐ16-visibility: alpha 0.22/0.18 -> 0.45/0.35, radius x1.5 —
      // was a faint smudge on brown yard, invisible even cropped 2x)
      const p = worldToScreen(d.x, d.y, 0);
      const { rx, ry } = groundEllipseRadii((d.len / 2) * d.s * 1.5);
      g.fillStyle(d.color, 0.45);
      g.fillEllipse(p.x, p.y, rx * 2, ry * 2);
      g.fillStyle(0x141210, 0.35);
      g.fillEllipse(p.x, p.y, rx * 1.2, ry * 1.2);
      break;
    }
    case 'pole': {
      // vertical pole + crossarm (raised: depth-sorted, not ground)
      const base = worldToScreen(d.x, d.y, 0);
      const top = worldToScreen(d.x, d.y, d.len);
      g.lineStyle(2, d.color, 1);
      g.lineBetween(base.x, base.y, top.x, top.y);
      const ca = d.angle + Math.PI / 2;
      const cx = Math.cos(ca) * 0.7;
      const cy = Math.sin(ca) * 0.7;
      const l = worldToScreen(d.x - cx, d.y - cy, 5.2);
      const r2 = worldToScreen(d.x + cx, d.y + cy, 5.2);
      g.lineStyle(1, d.color, 1);
      g.lineBetween(l.x, l.y, r2.x, r2.y);
      g.fillStyle(0x1a1a1a, 1);
      g.fillCircle(top.x, top.y, 1.5);
      break;
    }
    case 'laundry': {
      // line at 2.5m + 2-4 cloth pieces hanging below it
      const a = worldToScreen(d.x, d.y, 2.5);
      const b = worldToScreen(d.x2, d.y2, 2.5);
      g.lineStyle(1, d.color, 0.9);
      g.lineBetween(a.x, a.y, b.x, b.y);
      const dx = d.x2 - d.x;
      const dy = d.y2 - d.y;
      const ll = Math.hypot(dx, dy) || 1;
      const ux = dx / ll;
      const uy = dy / ll;
      for (let i = 0; i < d.v; i++) {
        const f = (i + 0.5) / d.v;
        const mx = d.x + dx * f;
        const my = d.y + dy * f;
        const hw = 0.175;
        const tl = worldToScreen(mx - ux * hw, my - uy * hw, 2.5);
        const tr = worldToScreen(mx + ux * hw, my + uy * hw, 2.5);
        const br = worldToScreen(mx + ux * hw, my + uy * hw, 2.0);
        const bl = worldToScreen(mx - ux * hw, my - uy * hw, 2.0);
        g.fillStyle(CLOTH_COLORS[i % CLOTH_COLORS.length], 0.95);
        g.fillPoints([tl, tr, br, bl], true);
      }
      break;
    }
    case 'ac': {
      // wall box, front face + vent line (raised: depth-sorted)
      const ux = Math.cos(d.angle);
      const uy = Math.sin(d.angle);
      const hw = d.len / 2;
      const tl = worldToScreen(d.x - ux * hw, d.y - uy * hw, 1.05);
      const tr = worldToScreen(d.x + ux * hw, d.y + uy * hw, 1.05);
      const br = worldToScreen(d.x + ux * hw, d.y + uy * hw, 0.55);
      const bl = worldToScreen(d.x - ux * hw, d.y - uy * hw, 0.55);
      g.fillStyle(d.color, 1);
      g.fillPoints([tl, tr, br, bl], true);
      const v1 = worldToScreen(d.x - ux * hw * 0.7, d.y - uy * hw * 0.7, 0.8);
      const v2 = worldToScreen(d.x + ux * hw * 0.7, d.y + uy * hw * 0.7, 0.8);
      g.lineStyle(1, 0x6a6a62, 0.9);
      g.lineBetween(v1.x, v1.y, v2.x, v2.y);
      break;
    }
    case 'sign': {
      // bracket out from the wall + board hanging below it (raised)
      const bx = d.x;
      const by = d.y;
      const w1 = worldToScreen(bx - d.nx * 0.55, by - d.ny * 0.55, 2.3);
      const w2 = worldToScreen(bx, by, 2.3);
      g.lineStyle(1, 0x3a3a3a, 1);
      g.lineBetween(w1.x, w1.y, w2.x, w2.y);
      const hw = d.len / 2;
      const tl = worldToScreen(bx - d.nx * hw, by - d.ny * hw, 2.3);
      const tr = worldToScreen(bx + d.nx * hw, by + d.ny * hw, 2.3);
      const br = worldToScreen(bx + d.nx * hw, by + d.ny * hw, 1.7);
      const bl = worldToScreen(bx - d.nx * hw, by - d.ny * hw, 1.7);
      g.fillStyle(d.color, 1);
      g.fillPoints([tl, tr, br, bl], true);
      const t1 = worldToScreen(bx - d.nx * hw * 0.7, by - d.ny * hw * 0.7, 2.0);
      const t2 = worldToScreen(bx + d.nx * hw * 0.7, by + d.ny * hw * 0.7, 2.0);
      g.lineStyle(1, 0xe8e4d8, 0.8);
      g.lineBetween(t1.x, t1.y, t2.x, t2.y);
      break;
    }
  }
}

/**
 * Draw a batch of details in one layer ('ground' = flat decals on the
 * ground graphics; 'raised' = poles / laundry / AC / signs, drawn in
 * the depth-sorted pass). View-culled with a 2m margin; `wet` is
 * wetFactor(currentWeather) — see the module header for hook points.
 */
export function drawSurfaceDetails(
  g: SurfaceGraphics,
  details: SurfaceDetail[],
  view: SurfaceView,
  wet: number,
  layer: 'ground' | 'raised' = 'ground',
): void {
  const kinds = layer === 'ground' ? GROUND_KINDS : RAISED_KINDS;
  for (const d of details) {
    if (!kinds.includes(d.kind)) continue;
    const x0 = Math.min(d.x, d.x2 || d.x) - 2;
    const x1 = Math.max(d.x, d.x2 || d.x) + 2;
    const y0 = Math.min(d.y, d.y2 || d.y) - 2;
    const y1 = Math.max(d.y, d.y2 || d.y) + 2;
    if (x1 < view.minX || x0 > view.maxX || y1 < view.minY || y0 > view.maxY) continue;
    drawSurfaceDetail(g, d, wet);
  }
}
