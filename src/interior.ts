// GĐ2 — Doors, hollow-building collision and procedural interiors.
// Pure TypeScript so it can be unit-checked from node.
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
import { distToSegment, mulberry32, pointInPoly, polyBBox, polyCentroid } from './iso';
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
export const MIN_WALL_SEG = 0.3; // m: drop divider-wall pieces shorter than this (3D drops < 0.15m)

export interface DoorInfo {
  /** wall edge the door sits on: (x1, y1, x2, y2) */
  edge: [number, number, number, number];
  /** midpoint of the edge */
  mid: { x: number; y: number };
  /** outward unit normal (signed-area winding — correct for concave
   *  houses; see computeDoor) */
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
  // Outward normal from the signed-area winding — the SAME convention
  // as the wall builder in cityMesh.ts (outward is (wSign*uy, -wSign*ux)).
  // The polygon centroid is NOT a safe interior reference: for concave
  // L-shaped houses it can sit outside the house and flip the normal
  // inward — which put the door passage, sign and ground-floor band
  // inside the house (đợt 27 computedoor: 59 doors pointed inward).
  let signedArea = 0;
  for (let i = 0; i < b.poly.length; i++) {
    const [px1, py1] = b.poly[i];
    const [px2, py2] = b.poly[(i + 1) % b.poly.length];
    signedArea += px1 * py2 - px2 * py1;
  }
  const wSign = signedArea >= 0 ? 1 : -1;
  const nx = wSign * uy;
  const ny = -wSign * ux;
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
  x: number; // centre, metres (world space)
  y: number;
  w: number; // footprint, metres — extent along the rot axis
  h: number; // extent across the rot axis
  /** World angle (radians, [0, π)) of the furniture's w-axis: the
   *  piece is generated axis-aligned in the house's local frame and
   *  rotated by the house orientation, so a bed in a 30° house has
   *  rot ≈ 30° (or 120° when placed against a side wall, where w/h
   *  are swapped). An undirected axis — rot and rot + 180° are the
   *  same box. Renderers rotate the mesh/sprite by this angle
   *  (three.js: rotation.y = −rot); collision rotates the point into
   *  the piece's frame (isFurnitureBlocked). Old saves / hand-built
   *  pieces without rot are treated as rot = 0. */
  rot: number;
  container?: ContainerType;
  /** GĐ8: a stove is either electric (needs power) or gas (works
   * without power) — 25% of stoves are gas, fixed per building. */
  gas?: boolean;
}

export interface Room {
  /** World-space AXIS-ALIGNED BOUNDING BOX of the room (the room
   *  itself is rotated by Interior.rot, so for a rotated house the
   *  AABB is loose — adjacent rooms' AABBs overlap. The CENTRE is
   *  exact, so use it for labels; nothing does point-in-room tests
   *  on these rects. Kept as an AABB so the type is unchanged. */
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
  /** House orientation θ (radians, [−π/4, π/4)) — the angle of the
   *  house's longest edge, see houseOrientation. Rooms are split
   *  and furniture is placed in the local frame rotated by θ, then
   *  rotated back to world, so walls + furniture follow the house. */
  rot: number;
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
 * House orientation θ (radians, [−π/4, π/4)): the angle of the LONGEST
 * polygon edge, reduced mod 90° into the range closest to the world
 * axes.
 * - The longest edge is the house's dominant direction (its walls run
 *   parallel to it, and rooms split along the longer axis) — far more
 *   stable than the door edge, which can be any short side of the
 *   house and says nothing about the long axis.
 * - Reduced mod π/2 because a rectangle's edges are 90° apart: the
 *   frame (θ, θ+90°) is parallel to the house edges for ANY
 *   representative. The representative is chosen in [−45°, 45°) so
 *   the local frame HUGS the world frame: axis-aligned houses get
 *   θ = 0 and keep their EXACT old layout, and a house 0.5° off axis
 *   gets θ = −0.5° instead of 89.5° (same frame as undirected lines,
 *   but the generation — edge labels, rng picks — stays aligned with
 *   the old code instead of shuffling furniture onto different
 *   walls). The generator splits along the longer local axis either
 *   way, so the frame only needs to be parallel to the house edges.
 * - Deterministic: the first longest edge wins ties (a square's
 *   edges all reduce to 0 either way).
 * Local frame: X = (cos θ, sin θ), Y = (−sin θ, cos θ) — a pure
 * rotation, so point-in-polygon / distances are preserved.
 */
export function houseOrientation(poly: [number, number][]): number {
  let bestLen = -1;
  let bestAng = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > bestLen) {
      bestLen = len;
      bestAng = Math.atan2(y2 - y1, x2 - x1);
    }
  }
  // Reduce mod π/2 into [−π/4, π/4): shift by 45°, wrap, shift back.
  let t = (bestAng + Math.PI / 4) % (Math.PI / 2);
  if (t < 0) t += Math.PI / 2;
  return t - Math.PI / 4;
}

/**
 * Generate an interior for one building. Deterministic per building
 * (seed = building index): same layout every run, like Zomboid's fixed
 * map. `door` is needed so furniture never blocks the entrance.
 *
 * LOCAL FRAME (fix-interior-orientation): the rooms / divider walls /
 * furniture used to be generated in the building's AXIS-ALIGNED bbox,
 * so for a house whose polygon is rotated ~30° (most of Hanoi — the
 * streets run diagonal) the walls and furniture came out horizontal /
 * vertical in world space, skewed against the house — visible in the
 * 3D cutaway as a crooked divider wall and sideways beds / tables.
 * Now the polygon is rotated into its local frame (houseOrientation),
 * the SAME generation runs there, and the results are rotated back
 * to world. Furniture records its world angle in `rot`.
 */
// --- Đợt 16: nội thất tầng trên riêng ---------------------------------------
// Tầng trệt giữ nguyên seed (bIdx + 1) để loot key/save cũ không đổi.
// Tầng trên dùng seed riêng (stride lớn để không trùng seed tầng trệt
// của nhà khác: bIdx tối đa ~11k < 1.000.003), thưa đồ hơn, có tầng
// trống hẳn, và đồ/tường ngăn tránh vùng cầu thang.
export const UPPER_FLOOR_SEED_STRIDE = 1000003;
/** Tầng trên trống hẳn (không có đồ nội thất nào): 18% số tầng. */
export const UPPER_FLOOR_EMPTY_CHANCE = 0.18;
/** Tầng trên thưa đồ: mỗi món có 30% bị bỏ qua (trên seed riêng). */
export const UPPER_FLOOR_SPARSE_SKIP = 0.3;
/** Vùng cầu thang giữ trống trên tầng trên (m): cầu thang 1,6×1,6 +
 *  0,4m biên mỗi phía — đồ đè lên đây sẽ chặn chỗ đứng [E] lên/xuống. */
export const UPPER_FLOOR_STAIR_CLEAR = 2.4;
/** Tường ngăn không được cắt qua trong 1,0m quanh tâm cầu thang. */
export const UPPER_FLOOR_STAIR_WALL_CLEAR = 1.0;

/** Seed nội thất của 1 nhà ở 1 tầng (tầng 0 = seed gốc bIdx + 1). */
export function interiorSeedForFloor(bIdx: number, floor: number): number {
  return (bIdx + 1) + Math.max(0, Math.floor(floor)) * UPPER_FLOOR_SEED_STRIDE;
}

export interface InteriorGenOpts {
  /** Tầng (0 = trệt). Tầng > 0: thưa đồ + có tầng trống + tránh cầu thang. */
  floor?: number;
  /** Vùng cầu thang (world coords) cần giữ trống trên tầng > 0. */
  stairKeepOut?: { x: number; y: number; w: number; h: number };
}

export function generateInterior(b: MapBuilding, seed: number, door: DoorInfo, opts?: InteriorGenOpts): Interior {
  const rng = mulberry32(seed);
  const theta = houseOrientation(b.poly);
  const c = polyCentroid(b.poly);
  const ct = Math.cos(theta);
  const st = Math.sin(theta);
  const toLocal = (x: number, y: number): [number, number] => {
    const dx = x - c.x;
    const dy = y - c.y;
    return [dx * ct + dy * st, -dx * st + dy * ct];
  };
  const toWorld = (u: number, v: number): [number, number] => [
    c.x + u * ct - v * st,
    c.y + u * st + v * ct,
  ];
  // Everything below runs in the local frame: the rotated polygon,
  // its bbox, and the door midpoint. For θ = 0 this is just the world
  // frame shifted by the centroid, so axis-aligned houses keep their
  // exact old layout (all generation is relative to the bbox).
  const polyL = b.poly.map(([x, y]) => toLocal(x, y));
  const bb = polyBBox(polyL);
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
    const d = dividerWall(polyL, horizontal, cut, rng);
    walls.push(...d.segs);
    if (d.gap) doorwayKeepOuts.push(d.gap);
  } else {
    // three rooms
    const cut1 = (horizontal ? bb.minX : bb.minY) + long * (0.28 + rng() * 0.08);
    const cut2 = (horizontal ? bb.minX : bb.minY) + long * (0.62 + rng() * 0.08);
    rooms.push(roomA(bb, horizontal, cut1, 'Phòng khách'));
    rooms.push(roomMid(bb, horizontal, cut1, cut2, isSchool ? 'Lớp học' : 'Bếp'));
    rooms.push(roomB(bb, horizontal, cut2, 'Phòng ngủ'));
    const d1 = dividerWall(polyL, horizontal, cut1, rng);
    const d2 = dividerWall(polyL, horizontal, cut2, rng);
    walls.push(...d1.segs, ...d2.segs);
    if (d1.gap) doorwayKeepOuts.push(d1.gap);
    if (d2.gap) doorwayKeepOuts.push(d2.gap);
  }

  // --- furniture ---
  const furniture: Furniture[] = [];
  // door keep-out in local coords (a 3x3 square — rotation-invariant)
  const [dmx, dmy] = toLocal(door.mid.x, door.mid.y);
  const doorKeepOut = { x: dmx, y: dmy, w: 3.0, h: 3.0 };
  // Đợt 16 — tầng trên: seed riêng đã tách ở caller; tầng trống hẳn
  // (18%) hoặc thưa đồ (mỗi món 30% bị bỏ), và đồ tránh cầu thang.
  // Tầng trệt (floor 0) KHÔNG roll gì thêm — rng stream y hệt cũ.
  const floorNum = opts?.floor ?? 0;
  const emptyFloor = floorNum > 0 && rng() < UPPER_FLOOR_EMPTY_CHANCE;
  const stairKeepOutL = opts?.stairKeepOut
    ? (() => {
        const [skx, sky] = toLocal(opts.stairKeepOut!.x, opts.stairKeepOut!.y);
        return { x: skx, y: sky, w: opts.stairKeepOut!.w, h: opts.stairKeepOut!.h };
      })()
    : null;

  const tryPlace = (room: Room, spec: FurnSpec): boolean => {
    if (emptyFloor) return false;
    if (floorNum > 0 && rng() < UPPER_FLOOR_SPARSE_SKIP) return false;
    // candidate spots: against the room edges, seeded jitter
    for (let t = 0; t < 8; t++) {
      const edge = Math.floor(rng() * 4); // 0=N 1=S 2=W 3=E
      const along = 0.15 + rng() * 0.7; // fraction along the edge
      let cx = 0;
      let cy = 0;
      let w = spec.w;
      let h = spec.h;
      // swapped = the piece's w-axis lies along local Y (placed
      // against a W/E wall) instead of local X (N/S wall) — its
      // world angle is then theta + 90° (see the push below).
      let swapped = false;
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
        swapped = true;
      } else {
        cx = room.x + room.w - w / 2 - 0.3;
        cy = room.y + room.h * along;
        const tmp = w;
        w = h;
        h = tmp;
        swapped = true;
      }
      // must fit inside the room and inside the real footprint
      // (local frame: the piece is axis-aligned here, so the
      // axis-aligned corner checks are exact; polyL is the house
      // polygon rotated into the local frame)
      if (cx - w / 2 < room.x + 0.2 || cx + w / 2 > room.x + room.w - 0.2) continue;
      if (cy - h / 2 < room.y + 0.2 || cy + h / 2 > room.y + room.h - 0.2) continue;
      if (!pointInPoly(cx, cy, polyL)) continue;
      if (
        !pointInPoly(cx - w / 2 + 0.1, cy - h / 2 + 0.1, polyL) ||
        !pointInPoly(cx + w / 2 - 0.1, cy + h / 2 - 0.1, polyL)
      ) {
        continue;
      }
      const cand = { x: cx, y: cy, w, h };
      if (rectsOverlap(cand, doorKeepOut, 0)) continue;
      if (stairKeepOutL && rectsOverlap(cand, stairKeepOutL, 0)) continue;
      if (doorwayKeepOuts.some((g) => rectsOverlap(cand, g, 0))) continue;
      if (furniture.some((f) => rectsOverlap(cand, f, 0.3))) continue;
      // stable id: index at generation time — never changes when another
      // piece is dismantled (GĐ4)
      // GĐ8: 25% of stoves are gas (work without power); the rest are
      // electric. Fixed per building (seeded rng), like the layout.
      // world angle of the w-axis, normalised to [0, π) (an undirected
      // axis — rot and rot + 180° are the same box): the local frame
      // sits at theta to the world, and a swapped piece's w-axis lies
      // along local Y (theta + 90°).
      let rot = theta + (swapped ? Math.PI / 2 : 0);
      if (rot < 0) rot += Math.PI;
      furniture.push({
        id: `f${furniture.length}`,
        kind: spec.kind,
        x: cx, // local coords — rotated back to world at the return
        y: cy,
        w,
        h,
        rot,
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
  // --- rotate the local results back to world ---
  // Đợt 16 — tầng trên: tường ngăn không được cắt qua vùng cầu
  // thang (người chơi vừa lên tầng đứng đúng đó — tường đè lên
  // chỗ đứng vừa xấu vừa che cầu thang trong cutaway). Tầng trệt
  // giữ nguyên (không lọc — layout cũ không đổi).
  const wallsKept = stairKeepOutL
    ? walls.filter(([x1, y1, x2, y2]) =>
        distToSegment(stairKeepOutL.x, stairKeepOutL.y, x1, y1, x2, y2) >= UPPER_FLOOR_STAIR_WALL_CLEAR)
    : walls;
  // Walls are segments: rotating the endpoints is exact, and
  // isInteriorWallBlocked (distToSegment) needs no change.
  const wallsW = wallsKept.map(([x1, y1, x2, y2]) => {
    const [wx1, wy1] = toWorld(x1, y1);
    const [wx2, wy2] = toWorld(x2, y2);
    return [wx1, wy1, wx2, wy2] as [number, number, number, number];
  });
  // Rooms become world AABBs (see the Room comment: centre exact).
  const roomsW = rooms.map((r) => {
    const corners = [
      toWorld(r.x, r.y),
      toWorld(r.x + r.w, r.y),
      toWorld(r.x + r.w, r.y + r.h),
      toWorld(r.x, r.y + r.h),
    ];
    const xs = corners.map(([x]) => x);
    const ys = corners.map(([, y]) => y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    return {
      x: minX,
      y: minY,
      w: Math.max(...xs) - minX,
      h: Math.max(...ys) - minY,
      label: r.label,
    };
  });
  // Furniture: rotate the centre back; w/h/rot are already world-frame.
  const furnitureW = furniture.map((f) => {
    const [wx, wy] = toWorld(f.x, f.y);
    return { ...f, x: wx, y: wy };
  });
  return { rooms: roomsW, walls: wallsW, furniture: furnitureW, rot: theta };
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

/** Inside-intervals of a cut line through a polygon (local frame).
 *  `horizontal` = the wall runs vertically (x = cut, cross coord = y),
 *  matching dividerWall's convention (split along the longer axis).
 *  Crossings use the half-open rule so a vertex exactly on the cut
 *  line is counted once; sorted crossings pair up (even-odd) into
 *  the intervals where the line is inside the polygon. An edge lying
 *  exactly on the cut line contributes no crossing (its endpoints
 *  are handled by the neighbouring edges). */
function cutLineIntervals(
  poly: [number, number][],
  horizontal: boolean,
  cut: number,
): [number, number][] {
  const crossings: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const u1 = horizontal ? x1 : y1;
    const u2 = horizontal ? x2 : y2;
    const v1 = horizontal ? y1 : x1;
    const v2 = horizontal ? y2 : x2;
    // half-open: the edge crosses if it enters the cut line from
    // below (u1 < cut <= u2) or leaves it downward (u2 < cut <= u1)
    if ((u1 < cut && u2 >= cut) || (u2 < cut && u1 >= cut)) {
      const t = (cut - u1) / (u2 - u1);
      crossings.push(v1 + t * (v2 - v1));
    }
  }
  crossings.sort((a, b) => a - b);
  const intervals: [number, number][] = [];
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    const a = crossings[i];
    const b = crossings[i + 1];
    if (b - a > 1e-9) intervals.push([a, b]);
  }
  return intervals;
}

/** Divider wall at `cut`, clipped to the footprint: the wall only runs
 *  where the cut line is INSIDE the polygon. The old code ran it across
 *  the whole bbox, so on L-shaped / concave houses the divider stuck
 *  out past the outer wall (visible in the 3D cutaway, and it blocked
 *  the player outside the house since collision uses the same segments).
 *  The doorway gap sits in the longest inside interval; if that interval
 *  cannot hold the 1.2m gap plus >= MIN_WALL_SEG of wall on each side,
 *  the cut only grazes the house and the wall is dropped (open plan at
 *  that cut). One rng() call per divider, same as before, so the rng
 *  stream (and furniture layouts elsewhere) is unchanged. */
function dividerWall(
  poly: [number, number][],
  horizontal: boolean,
  cut: number,
  rng: () => number,
): { segs: [number, number, number, number][]; gap: { x: number; y: number; w: number; h: number } | null } {
  const intervals = cutLineIntervals(poly, horizontal, cut);
  let bestIdx = -1;
  for (let i = 0; i < intervals.length; i++) {
    if (bestIdx < 0 || intervals[i][1] - intervals[i][0] > intervals[bestIdx][1] - intervals[bestIdx][0]) {
      bestIdx = i;
    }
  }
  const u = rng();
  if (bestIdx < 0 || intervals[bestIdx][1] - intervals[bestIdx][0] < DOORWAY_W + 2 * MIN_WALL_SEG) {
    return { segs: [], gap: null };
  }
  const [a, b] = intervals[bestIdx];
  const lo = a + DOORWAY_W / 2 + MIN_WALL_SEG;
  const hi = b - DOORWAY_W / 2 - MIN_WALL_SEG;
  const gapCentre = lo + (hi - lo) * (0.3 + u * 0.4);
  const g0 = gapCentre - DOORWAY_W / 2;
  const g1 = gapCentre + DOORWAY_W / 2;
  // keep-out rect around the doorway so furniture never blocks the passage
  const gap = horizontal
    ? { x: cut, y: gapCentre, w: 1.8, h: DOORWAY_W + 0.6 }
    : { x: gapCentre, y: cut, w: DOORWAY_W + 0.6, h: 1.8 };
  const segs: [number, number, number, number][] = [];
  const push = (s0: number, s1: number, inBest: boolean): void => {
    if (inBest) {
      if (g0 - s0 >= MIN_WALL_SEG) segs.push(horizontal ? [cut, s0, cut, g0] : [s0, cut, g0, cut]);
      if (s1 - g1 >= MIN_WALL_SEG) segs.push(horizontal ? [cut, g1, cut, s1] : [g1, cut, s1, cut]);
    } else if (s1 - s0 >= MIN_WALL_SEG) {
      segs.push(horizontal ? [cut, s0, cut, s1] : [s0, cut, s1, cut]);
    }
  };
  intervals.forEach(([i0, i1], i) => push(i0, i1, i === bestIdx));
  return { segs, gap };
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

/** Blocked by a piece of furniture (point inside its footprint +
 *  margin)? The test runs in the piece's own (rotated) frame: a bed
 *  in a 30° house blocks its rotated footprint — not its
 *  axis-aligned bounding box. The old AABB test blocked the empty
 *  corners outside a rotated piece and let the player clip its long
 *  sides. rot = 0 reproduces the old test exactly (cos 0 = 1,
 *  sin 0 = 0), and pieces without rot (old saves) are treated as 0.
 *  `margin` defaults to FURN_BLOCK (2D); the 3D player collision
 *  passes its own 0.22. */
export function isFurnitureBlocked(
  x: number,
  y: number,
  furniture: Furniture[],
  margin = FURN_BLOCK,
): boolean {
  for (const f of furniture) {
    const rot = f.rot ?? 0;
    const dx = x - f.x;
    const dy = y - f.y;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    // local coords: lx along the w-axis, ly along the h-axis
    const lx = dx * c + dy * s;
    const ly = -dx * s + dy * c;
    if (Math.abs(lx) < f.w / 2 + margin && Math.abs(ly) < f.h / 2 + margin) {
      return true;
    }
  }
  return false;
}
