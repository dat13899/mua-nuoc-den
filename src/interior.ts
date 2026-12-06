// GĐ2 — Doors, hollow-building collision and procedural interiors.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// A building is a hollow shell: only its walls block movement (a 0.5m band
// around the footprint boundary), not the whole footprint — that is what
// lets the player walk inside through a door. The door sits on the wall
// edge closest to a road (the "front"), and is a 1.4m-wide gap in the wall
// band while it is open. Closed doors block players and zombies alike
// (Zomboid: zombies cannot open closed doors, they only walk through
// doors that are already open).
//
// Interiors are generated from the footprint bbox + building category,
// deterministically per building (Zomboid house layouts are fixed per
// map; only the LOOT is re-rolled per run). Every generated element is
// validated with point-in-polygon so nothing lands outside oddly-shaped
// footprints. Rooms are split along the longer axis; divider walls have a
// 1.2m doorway gap; furniture is placed against room edges and blocks
// movement; containers are furniture with a loot type.

import type { MapBuilding } from './mapData';
import { distToSegment, mulberry32, pointInPoly, polyBBox } from './iso';
import type { ContainerType } from './items';

export const WALL_HALF = 0.25; // m: half-thickness of the wall band
export const DOOR_HALF_W = 0.7; // m: half-width of the door passage (1.4m door)
export const DOOR_DEPTH = 0.6; // m: passage reaches 0.6m in/out of the wall
// eye-fix4: door interact / barricade trigger radius (m), measured to
// the door OPENING segment (distToDoorOpening below), not the midpoint.
// Why 4m: in isometric view a player who is visually "right at the door"
// (character centre ~30px below the door's drawn centre on screen) is
// 2.0-3.8m from the midpoint in world units — the screen-to-world
// mapping inflates vertical screen gaps (a 30px straight-down screen gap
// is ~3.5m in world) and the door is drawn ~1m up the wall. The old
// 2.2m-to-midpoint trigger missed 75% of human approaches (eye-fix4
// probe: 5/20 doors near the spawn); 4.0m to the opening covers 20/20.
export const DOOR_REACH = 4.0;
export const FURN_BLOCK = 0.15; // m: furniture collision margin
export const WALL_BLOCK = 0.15; // m: interior-wall collision margin
export const DOORWAY_W = 1.2; // m: gap in interior divider walls

export interface DoorInfo {
  /** wall edge the door sits on: (x1, y1, x2, y2) */
  edge: [number, number, number, number];
  /** midpoint of the edge */
  mid: { x: number; y: number };
  /** outward unit normal (points away from the building centroid) */
  nx: number;
  ny: number;
  /** unit vector along the edge */
  ux: number;
  uy: number;
}

/** The door sits on the wall edge whose midpoint is closest to a road. */
export function computeDoor(b: MapBuilding, nearestRoadDist: (x: number, y: number) => number): DoorInfo {
  let best = { d: Infinity, i: 0 };
  for (let i = 0; i < b.poly.length; i++) {
    const [x1, y1] = b.poly[i];
    const [x2, y2] = b.poly[(i + 1) % b.poly.length];
    if (x1 === x2 && y1 === y2) continue;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const d = nearestRoadDist(mx, my);
    if (d < best.d) best = { d, i };
  }
  const [x1, y1] = b.poly[best.i];
  const [x2, y2] = b.poly[(best.i + 1) % b.poly.length];
  const mid = { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  const elen = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / elen;
  const uy = (y2 - y1) / elen;
  // outward normal: perpendicular to the edge, pointing away from centroid
  let cx = 0;
  let cy = 0;
  for (const [x, y] of b.poly) {
    cx += x;
    cy += y;
  }
  cx /= b.poly.length;
  cy /= b.poly.length;
  let nx = -uy;
  let ny = ux;
  if ((mid.x - cx) * nx + (mid.y - cy) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  return { edge: [x1, y1, x2, y2], mid, nx, ny, ux, uy };
}

/** True if the point is inside the door passage rectangle (straddles the wall). */
export function pointInDoorPassage(x: number, y: number, door: DoorInfo): boolean {
  const dx = x - door.mid.x;
  const dy = y - door.mid.y;
  const along = dx * door.ux + dy * door.uy; // along the edge
  const out = dx * door.nx + dy * door.ny; // outward along the normal
  return Math.abs(along) < DOOR_HALF_W && out > -DOOR_DEPTH && out < DOOR_DEPTH;
}

/** Distance from a point to the door OPENING — the 1.4m segment centred
 *  on the door midpoint along the wall edge. A doorway is an opening,
 *  not a point: standing beside the opening (but off its centre) is
 *  still standing at the door. */
export function distToDoorOpening(x: number, y: number, door: DoorInfo): number {
  const ax = door.mid.x - door.ux * DOOR_HALF_W;
  const ay = door.mid.y - door.uy * DOOR_HALF_W;
  const bx = door.mid.x + door.ux * DOOR_HALF_W;
  const by = door.mid.y + door.uy * DOOR_HALF_W;
  return distToSegment(x, y, ax, ay, bx, by);
}

/** Distance from a point to the footprint boundary (min over edges). */
export function distToBoundary(x: number, y: number, b: MapBuilding): number {
  let best = Infinity;
  for (let i = 0; i < b.poly.length; i++) {
    const [x1, y1] = b.poly[i];
    const [x2, y2] = b.poly[(i + 1) % b.poly.length];
    best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2));
  }
  return best;
}

/**
 * Is the point blocked by this building's walls?
 * - Outside the wall band: free. Inside the band: blocked,
 *   EXCEPT inside the door passage while the door is open.
 */
export function isWallBlocked(x: number, y: number, b: MapBuilding, door: DoorInfo, doorOpen: boolean): boolean {
  if (distToBoundary(x, y, b) >= WALL_HALF) return false;
  if (doorOpen && pointInDoorPassage(x, y, door)) return false;
  return true;
}

// --- eye-fix3: substepped movement (anti-tunnelling) ---------------------
/** Longest single axis-step allowed: well under the 0.5m wall band, so a
 *  low-FPS frame (dt up to ~0.25s, run step 1.6m+) can never jump a wall.
 *  At 60 FPS the run step is ~0.11m < 0.2m, so the fast path is a single
 *  substep and behaviour is identical to the old single-step move. */
export const MOVE_SUBSTEP_MAX = 0.2;

/** Axis-separated movement with substepping: the (dx, dy) direction is
 *  applied in slices of at most MOVE_SUBSTEP_MAX metres, each slice
 *  checked against `isBlocked` — the same slide-along-walls behaviour
 *  as the old single-step move, but a frame can no longer leap the
 *  0.5m wall band (eye-fix3: the player could walk through a closed
 *  wall at ~10 FPS — run step 0.65m > 0.5m band; the probe found
 *  960/62900 run approaches entered a building with doors closed at
 *  dt=0.1, and 0 at dt<=0.05). `dx, dy` need not be unit length;
 *  `step` is the total distance to travel along (dx, dy). The X move
 *  runs first, then Y — exactly the old order, just sliced, so at
 *  60 FPS (n=1) the result is bit-identical to the old code.
 *  GĐ50: when BOTH axes are blocked (an angled wall or a corner — the
 *  X-only and Y-only steps both land in the wall band, so the old
 *  code stood dead still; the browser eye-check stuck ~20 minutes on
 *  one wall corner) the move slides along the wall tangent instead
 *  (see wallTangent / slideStep below). The slide only engages on an
 *  exact dead stop, so every unobstructed or axis-aligned-wall move
 *  is bit-identical to the old code; the slide itself is substepped
 *  at MOVE_SUBSTEP_MAX and every landing is checked, so it cannot
 *  jump the band either.
 *  GĐ53: the GĐ50 slide does NOT cover building corners. The
 *  probe-sum tangent is skewed ~11° at a corner (the blocked arc
 *  wraps the vertex), so the tangent slide cuts into the band, and
 *  the only free directions have dot <= 0 against the intent, so
 *  the compass candidates (dot > 0.15) never try them — a probe on
 *  the real map sticks in 19–26% of corner approaches (doors: 0%).
 *  The corner fallback below retries the remaining compass
 *  directions (0 <= dot <= 0.15) at full step, but ONLY when a
 *  lookahead proves the slide leads somewhere the intent can go
 *  (cornerEscapeLeadsOut): sliding along a wall head-on never
 *  unblocks the intent, so a head-on push still stops dead (test 3),
 *  while sliding around a corner tip frees the intended direction
 *  within ~0.3m. The fallback cannot tunnel: slideStep substeps
 *  and checks every landing, and the lookahead only reads.
 *  Returns [x, y]. */
export function moveAxisSeparated(
  x: number, y: number, dx: number, dy: number, step: number,
  isBlocked: (x: number, y: number) => boolean,
): [number, number] {
  const ox = x;
  const oy = y;
  [x, y] = axisMove(x, y, dx, dy, step, isBlocked);
  // GĐ50 — wall slide: only when the move made NO progress at all.
  // (A partial move means one axis was free, i.e. the old code already
  // slid along that axis; adding a slide on top would double-count
  // that axis and let the player move faster than the input.)
  if (step > 0 && x === ox && y === oy && (dx !== 0 || dy !== 0)) {
    // Candidates, most aligned with the intended direction first:
    // the estimated wall tangent, then the 8 compass directions (a
    // corner skews the probe-sum tangent, so a compass direction
    // along one of the two walls can still be free).
    const cands: [number, number, number][] = [];
    const t = wallTangent(x, y, isBlocked);
    if (t) {
      const dot = dx * t[0] + dy * t[1];
      if (Math.abs(dot) > 0.05) {
        const sgn = dot > 0 ? 1 : -1;
        cands.push([t[0] * sgn, t[1] * sgn, Math.abs(dot)]);
      }
    }
    for (const [px, py] of WALL_SLIDE_PROBE_DIRS) {
      const dot = dx * px + dy * py;
      if (dot > 0.15) cands.push([px, py, dot]);
    }
    cands.sort((a, b) => b[2] - a[2]);
    for (const [tx, ty, dot] of cands) {
      const [nx2, ny2] = slideStep(x, y, tx, ty, step * dot, isBlocked);
      if (nx2 !== x || ny2 !== y) {
        x = nx2;
        y = ny2;
        break;
      }
    }
    // GĐ53 — corner fallback (see header comment): the remaining
    // compass directions (perpendicular to the intent, dot 0..0.15)
    // at full step, but only when the lookahead proves the slide
    // rounds a corner (the intended direction becomes walkable).
    // Backward directions (dot < 0) are never tried: sliding away
    // from the wall trivially "unblocks" the intent by giving the
    // player room to walk back into it.
    if (x === ox && y === oy) {
      const rest: [number, number, number][] = [];
      for (const [px, py] of WALL_SLIDE_PROBE_DIRS) {
        const dot = dx * px + dy * py;
        if (dot >= 0 && dot <= 0.15) rest.push([px, py, dot]);
      }
      rest.sort((a, b) => b[2] - a[2]);
      for (const [tx, ty] of rest) {
        if (!cornerEscapeLeadsOut(x, y, dx, dy, step, tx, ty, isBlocked)) continue;
        const [nx2, ny2] = slideStep(x, y, tx, ty, step, isBlocked);
        if (nx2 !== x || ny2 !== y) {
          x = nx2;
          y = ny2;
          break;
        }
      }
    }
  }
  return [x, y];
}

/** The X-then-Y substepped axis move, without any slide: the shared
 *  core of moveAxisSeparated and the GĐ53 corner lookahead. */
function axisMove(
  x: number, y: number, dx: number, dy: number, step: number,
  isBlocked: (x: number, y: number) => boolean,
): [number, number] {
  const n = Math.max(1, Math.ceil(step / MOVE_SUBSTEP_MAX));
  const s = step / n;
  for (let i = 0; i < n; i++) {
    const nx = x + dx * s;
    if (!isBlocked(nx, y)) x = nx;
  }
  for (let i = 0; i < n; i++) {
    const ny = y + dy * s;
    if (!isBlocked(x, ny)) y = ny;
  }
  return [x, y];
}

// --- GĐ50: wall slide -------------------------------------------------------
/** Probe radius for the wall-tangent estimate: the player pressed
 *  against a wall sits 0.25–0.45m from the edge (any further and the
 *  axis steps would not be blocked), so a 0.35m probe reaches into the
 *  band on the wall side while staying clear on the open side. */
export const WALL_SLIDE_PROBE_R = 0.35;
export const WALL_SLIDE_PROBE_DIRS: [number, number][] = [
  [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071],
  [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071],
];

/** Estimate the wall tangent at a blocked point. Probes `isBlocked` in
 *  8 directions at WALL_SLIDE_PROBE_R: a straight wall blocks a
 *  symmetric arc, so the blocked probes sum along the wall NORMAL and
 *  the tangent is its perpendicular. Returns a unit tangent, or null
 *  when nothing is blocked nearby (open ground) or the blockage is
 *  symmetric (wedged at a corner tip — no single wall to slide on;
 *  the caller falls back to the compass candidates). The estimate is
 *  exact for a straight wall (the blocked arc is symmetric about the
 *  normal however the wall is angled) and only approximate near a
 *  corner, where the compass fallback covers it. */
export function wallTangent(
  x: number, y: number,
  isBlocked: (x: number, y: number) => boolean,
): [number, number] | null {
  let nx = 0;
  let ny = 0;
  let n = 0;
  for (const [px, py] of WALL_SLIDE_PROBE_DIRS) {
    if (isBlocked(x + px * WALL_SLIDE_PROBE_R, y + py * WALL_SLIDE_PROBE_R)) {
      nx += px;
      ny += py;
      n++;
    }
  }
  if (n === 0) return null;
  const len = Math.hypot(nx, ny);
  if (len < 0.5) return null; // symmetric blockage — no clear normal
  return [-ny / len, nx / len];
}

/** Slide along the unit direction (tx, ty) for `mag` metres, in
 *  substeps of at most MOVE_SUBSTEP_MAX, each landing checked against
 *  `isBlocked`. Unlike the X-then-Y passes this moves diagonally
 *  (both components at once) — which is exactly what a diagonal wall
 *  needs, since an axis step into it is blocked on BOTH axes. Safe
 *  against tunnelling by the same 1-Lipschitz argument as eye-fix3:
 *  every landing is checked, and a ≤0.2m step from a free point
 *  (≥0.25m outside the band) cannot land inside a building — the
 *  signed distance to the wall can change by at most the step length.
 *  Returns the new position (unchanged when the first substep is
 *  blocked, e.g. the wall curves into the slide path). */
function slideStep(
  x: number, y: number, tx: number, ty: number, mag: number,
  isBlocked: (x: number, y: number) => boolean,
): [number, number] {
  const m = Math.max(1, Math.ceil(mag / MOVE_SUBSTEP_MAX));
  const ss = mag / m;
  for (let i = 0; i < m; i++) {
    const nx = x + tx * ss;
    const ny = y + ty * ss;
    if (!isBlocked(nx, ny)) {
      x = nx;
      y = ny;
    } else break;
  }
  return [x, y];
}

// --- GĐ53: corner-escape lookahead ------------------------------------------
/** How far the corner lookahead simulates the slide: rounding a
 *  corner tip frees the intended direction within ~0.3m (measured
 *  on the traced pocket); sliding along a straight wall never does,
 *  however far it goes. */
export const CORNER_ESCAPE_LOOKAHEAD = 0.5;
/** Max simulated slide steps (one step = one frame's slide). */
const CORNER_ESCAPE_MAX_STEPS = 8;

/** GĐ53: does sliding along (tx, ty) from a dead stop lead around
 *  a corner — i.e. does the intended direction (dx, dy) become
 *  walkable (the plain axis move makes progress) from some point
 *  along the slide? Simulates the slide in frame-sized steps (up to
 *  CORNER_ESCAPE_LOOKAHEAD) and tests the intent at each step.
 *  Read-only: it never moves the player, it only probes isBlocked.
 *  Head-on into a wall: sliding along the wall never unblocks the
 *  intent, so this returns false and the player stays stopped.
 *  Around a corner tip: the intent frees up once past the vertex. */
function cornerEscapeLeadsOut(
  x: number, y: number, dx: number, dy: number, step: number,
  tx: number, ty: number,
  isBlocked: (x: number, y: number) => boolean,
): boolean {
  let px = x;
  let py = y;
  let travelled = 0;
  for (let i = 0; i < CORNER_ESCAPE_MAX_STEPS && travelled < CORNER_ESCAPE_LOOKAHEAD; i++) {
    const [nx, ny] = slideStep(px, py, tx, ty, step, isBlocked);
    if (nx === px && ny === py) return false; // slide exhausted
    travelled += Math.hypot(nx - px, ny - py);
    px = nx;
    py = ny;
    const [ax, ay] = axisMove(px, py, dx, dy, step, isBlocked);
    if (ax !== px || ay !== py) return true;
  }
  return false;
}

// --- interiors -------------------------------------------------------------
export interface Furniture {
  /** stable id within the building (f0, f1, ...): survives dismantling
   * of OTHER furniture — container loot is keyed by it (GĐ4 fix: the
   * old index-based key shifted when a piece was removed). */
  id: string;
  kind: 'bed' | 'table' | 'fridge' | 'cupboard' | 'wardrobe' | 'shelf' | 'counter' | 'desk' | 'stove' | 'sink' | 'tv'; // GĐ5: stove; GĐ8: sink + tv
  x: number; // centre, metres
  y: number;
  w: number; // footprint, metres
  h: number;
  container?: ContainerType;
  /** GĐ8: a stove is either electric (needs power) or gas (works
   * without power) — 25% of stoves are gas, fixed per building. */
  gas?: boolean;
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}

export interface Interior {
  rooms: Room[];
  /** divider walls, already cut at their doorway gaps (segments) */
  walls: [number, number, number, number][];
  furniture: Furniture[];
}

interface FurnSpec {
  kind: Furniture['kind'];
  w: number;
  h: number;
  container?: ContainerType;
}

const FURN: Record<string, FurnSpec> = {
  bed: { kind: 'bed', w: 2.0, h: 1.0 },
  table: { kind: 'table', w: 1.5, h: 0.8 },
  fridge: { kind: 'fridge', w: 0.8, h: 0.8, container: 'fridge' },
  cupboard: { kind: 'cupboard', w: 1.0, h: 0.5, container: 'cupboard' },
  wardrobe: { kind: 'wardrobe', w: 1.2, h: 0.6, container: 'wardrobe' },
  shelf: { kind: 'shelf', w: 1.5, h: 0.5, container: 'shelf' },
  counter: { kind: 'counter', w: 2.0, h: 0.6, container: 'counter' },
  desk: { kind: 'desk', w: 1.2, h: 0.6, container: 'desk' },
  stove: { kind: 'stove', w: 0.9, h: 0.6 }, // GĐ5: cooking station (not a container)
  sink: { kind: 'sink', w: 0.8, h: 0.5 }, // GĐ8: tap — drink when water is on
  tv: { kind: 'tv', w: 1.2, h: 0.5 }, // GĐ8: television — Life and Living shows
};

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
  margin: number,
): boolean {
  return (
    Math.abs(a.x - b.x) * 2 < a.w + b.w + margin * 2 &&
    Math.abs(a.y - b.y) * 2 < a.h + b.h + margin * 2
  );
}

/**
 * Generate an interior for one building. Deterministic per building
 * (seed = building index): same layout every run, like Zomboid's fixed
 * map. `door` is needed so furniture never blocks the entrance.
 */
export function generateInterior(b: MapBuilding, seed: number, door: DoorInfo): Interior {
  const rng = mulberry32(seed);
  const bb = polyBBox(b.poly);
  const bw = bb.maxX - bb.minX;
  const bh = bb.maxY - bb.minY;
  const area = bw * bh;
  const cat = b.cat;
  const horizontal = bw >= bh; // split along the longer axis
  const long = horizontal ? bw : bh;

  // --- rooms ---
  const rooms: Room[] = [];
  const walls: [number, number, number, number][] = [];
  const doorwayKeepOuts: { x: number; y: number; w: number; h: number }[] = [];
  const isShop = cat === 'commercial' || cat === 'industrial';
  const isSchool = cat === 'school';
  if (isShop || area < 30 || long < 7) {
    // open plan: one big room (shop floor / warehouse / studio)
    rooms.push({
      x: bb.minX,
      y: bb.minY,
      w: bw,
      h: bh,
      label: isShop ? 'Cửa hàng' : 'Phòng',
    });
  } else if (long < 14) {
    // two rooms
    const cut = (horizontal ? bb.minX : bb.minY) + long * (0.4 + rng() * 0.2);
    rooms.push(roomA(bb, horizontal, cut, isSchool ? 'Lớp học' : 'Phòng khách'));
    rooms.push(roomB(bb, horizontal, cut, isSchool ? 'Lớp học' : 'Phòng ngủ'));
    const d = dividerWall(bb, horizontal, cut, rng);
    walls.push(...d.segs);
    doorwayKeepOuts.push(d.gap);
  } else {
    // three rooms
    const cut1 = (horizontal ? bb.minX : bb.minY) + long * (0.28 + rng() * 0.08);
    const cut2 = (horizontal ? bb.minX : bb.minY) + long * (0.62 + rng() * 0.08);
    rooms.push(roomA(bb, horizontal, cut1, 'Phòng khách'));
    rooms.push(roomMid(bb, horizontal, cut1, cut2, isSchool ? 'Lớp học' : 'Bếp'));
    rooms.push(roomB(bb, horizontal, cut2, 'Phòng ngủ'));
    const d1 = dividerWall(bb, horizontal, cut1, rng);
    const d2 = dividerWall(bb, horizontal, cut2, rng);
    walls.push(...d1.segs, ...d2.segs);
    doorwayKeepOuts.push(d1.gap, d2.gap);
  }

  // --- furniture ---
  const furniture: Furniture[] = [];
  const doorKeepOut = { x: door.mid.x, y: door.mid.y, w: 3.0, h: 3.0 };

  const tryPlace = (room: Room, spec: FurnSpec): boolean => {
    // candidate spots: against the room edges, seeded jitter
    for (let t = 0; t < 8; t++) {
      const edge = Math.floor(rng() * 4); // 0=N 1=S 2=W 3=E
      const along = 0.15 + rng() * 0.7; // fraction along the edge
      let cx = 0;
      let cy = 0;
      let w = spec.w;
      let h = spec.h;
      if (edge === 0) {
        cx = room.x + room.w * along;
        cy = room.y + h / 2 + 0.3;
      } else if (edge === 1) {
        cx = room.x + room.w * along;
        cy = room.y + room.h - h / 2 - 0.3;
      } else if (edge === 2) {
        cx = room.x + w / 2 + 0.3;
        cy = room.y + room.h * along;
        const tmp = w;
        w = h;
        h = tmp;
      } else {
        cx = room.x + room.w - w / 2 - 0.3;
        cy = room.y + room.h * along;
        const tmp = w;
        w = h;
        h = tmp;
      }
      // must fit inside the room and inside the real footprint
      if (cx - w / 2 < room.x + 0.2 || cx + w / 2 > room.x + room.w - 0.2) continue;
      if (cy - h / 2 < room.y + 0.2 || cy + h / 2 > room.y + room.h - 0.2) continue;
      if (!pointInPoly(cx, cy, b.poly)) continue;
      if (
        !pointInPoly(cx - w / 2 + 0.1, cy - h / 2 + 0.1, b.poly) ||
        !pointInPoly(cx + w / 2 - 0.1, cy + h / 2 - 0.1, b.poly)
      ) {
        continue;
      }
      const cand = { x: cx, y: cy, w, h };
      if (rectsOverlap(cand, doorKeepOut, 0)) continue;
      if (doorwayKeepOuts.some((g) => rectsOverlap(cand, g, 0))) continue;
      if (furniture.some((f) => rectsOverlap(cand, f, 0.3))) continue;
      // stable id: index at generation time — never changes when another
      // piece is dismantled (GĐ4)
      // GĐ8: 25% of stoves are gas (work without power); the rest are
      // electric. Fixed per building (seeded rng), like the layout.
      furniture.push({
        id: `f${furniture.length}`,
        kind: spec.kind,
        x: cx,
        y: cy,
        w,
        h,
        container: spec.container,
        gas: spec.kind === 'stove' ? rng() < 0.25 : undefined,
      });
      return true;
    }
    return false;
  };

  const roomByLabel = (label: string): Room | undefined => rooms.find((r) => r.label === label);
  const anyRoom = (): Room => rooms[Math.floor(rng() * rooms.length)];

  if (isShop) {
    const shop = rooms[0];
    const nShelves = 2 + Math.floor(rng() * 3); // 2-4 shelves
    for (let i = 0; i < nShelves; i++) tryPlace(shop, FURN.shelf);
    tryPlace(shop, FURN.counter);
    if (rng() < 0.5) tryPlace(shop, FURN.desk);
  } else if (isSchool) {
    for (const r of rooms) {
      const nDesks = 1 + Math.floor(rng() * 2);
      for (let i = 0; i < nDesks; i++) tryPlace(r, FURN.desk);
      tryPlace(r, FURN.shelf);
    }
  } else {
    // house / apartments
    // GĐ5: the kitchen (or the living room in a 2-room house) gets the
    // stove — every house can cook. The stove is NOT a container and
    // cannot be dismantled (fixed appliance, like the fridge).
    const kitchen = roomByLabel('Bếp') ?? roomByLabel('Phòng khách') ?? anyRoom();
    const bedroom = roomByLabel('Phòng ngủ') ?? anyRoom();
    const living = roomByLabel('Phòng khách') ?? anyRoom();
    tryPlace(kitchen, FURN.fridge);
    tryPlace(kitchen, FURN.cupboard);
    tryPlace(kitchen, FURN.stove);
    tryPlace(kitchen, FURN.table);
    // GĐ8: the kitchen gets a sink (tap water), the living room a TV
    tryPlace(kitchen, FURN.sink);
    tryPlace(bedroom, FURN.bed);
    tryPlace(bedroom, FURN.wardrobe);
    if (rng() < 0.6) tryPlace(bedroom, FURN.desk);
    tryPlace(living, FURN.table);
    tryPlace(living, FURN.shelf);
    tryPlace(living, FURN.tv);
    if (rooms.length === 1) {
      // studio: everything in the one room
      tryPlace(rooms[0], FURN.fridge);
      tryPlace(rooms[0], FURN.cupboard);
    }
  }
  return { rooms, walls, furniture };
}

function roomA(
  bb: { minX: number; minY: number; maxX: number; maxY: number },
  horizontal: boolean,
  cut: number,
  label: string,
): Room {
  return horizontal
    ? { x: bb.minX, y: bb.minY, w: cut - bb.minX, h: bb.maxY - bb.minY, label }
    : { x: bb.minX, y: bb.minY, w: bb.maxX - bb.minX, h: cut - bb.minY, label };
}

function roomB(
  bb: { minX: number; minY: number; maxX: number; maxY: number },
  horizontal: boolean,
  cut: number,
  label: string,
): Room {
  return horizontal
    ? { x: cut, y: bb.minY, w: bb.maxX - cut, h: bb.maxY - bb.minY, label }
    : { x: bb.minX, y: cut, w: bb.maxX - bb.minX, h: bb.maxY - cut, label };
}

function roomMid(
  bb: { minX: number; minY: number; maxX: number; maxY: number },
  horizontal: boolean,
  cut1: number,
  cut2: number,
  label: string,
): Room {
  return horizontal
    ? { x: cut1, y: bb.minY, w: cut2 - cut1, h: bb.maxY - bb.minY, label }
    : { x: bb.minX, y: cut1, w: bb.maxX - bb.minX, h: cut2 - cut1, label };
}

/** Divider wall across the bbox at `cut`, with a doorway gap. */
function dividerWall(
  bb: { minX: number; minY: number; maxX: number; maxY: number },
  horizontal: boolean,
  cut: number,
  rng: () => number,
): { segs: [number, number, number, number][]; gap: { x: number; y: number; w: number; h: number } } {
  const cross0 = horizontal ? bb.minY : bb.minX;
  const cross1 = horizontal ? bb.maxY : bb.maxX;
  const gapCentre = cross0 + (cross1 - cross0) * (0.3 + rng() * 0.4);
  const g0 = gapCentre - DOORWAY_W / 2;
  const g1 = gapCentre + DOORWAY_W / 2;
  // keep-out rect around the doorway so furniture never blocks the passage
  const gap = horizontal
    ? { x: cut, y: gapCentre, w: 1.8, h: DOORWAY_W + 0.6 }
    : { x: gapCentre, y: cut, w: DOORWAY_W + 0.6, h: 1.8 };
  if (horizontal) {
    // vertical wall at x = cut, from minY..g0 and g1..maxY
    return { segs: [[cut, cross0, cut, g0], [cut, g1, cut, cross1]], gap };
  }
  return { segs: [[cross0, cut, g0, cut], [g1, cut, cross1, cut]], gap };
}

/** Blocked by an interior divider wall (within WALL_BLOCK of a segment)? */
export function isInteriorWallBlocked(
  x: number,
  y: number,
  walls: [number, number, number, number][],
): boolean {
  for (const [x1, y1, x2, y2] of walls) {
    if (distToSegment(x, y, x1, y1, x2, y2) < WALL_BLOCK) return true;
  }
  return false;
}

/** Blocked by a piece of furniture (point inside its footprint + margin)? */
export function isFurnitureBlocked(x: number, y: number, furniture: Furniture[]): boolean {
  for (const f of furniture) {
    if (
      Math.abs(x - f.x) < f.w / 2 + FURN_BLOCK &&
      Math.abs(y - f.y) < f.h / 2 + FURN_BLOCK
    ) {
      return true;
    }
  }
  return false;
}
