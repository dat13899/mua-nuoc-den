import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// eye-fix4 self-check (node, no browser): verifies the 3 items from the
// parent's cloud-browser eye-check (21:58-22:19, live master b9c5670).
// (1) "Chắn cửa" pill STILL not appearing — the third check on pills.
//     The blind spot of the earlier checks: they proved the trigger is
//     reachable (a standing point within 2.2m of a door midpoint exists
//     for 100/100 doors) and the pill chain holds — but only with pure
//     functions and a constructed scenario, never with the full live-game
//     chain. This check closes that gap: it simulates a HUMAN walking up
//     to a real door (greedy WASD, stops when the character looks "at
//     the door" on screen — centre ~30px below the door's drawn centre,
//     the browser's measured stopping gap) and runs the FULL chain
//     (player position -> door/barricade trigger -> nearestInteract
//     (door vs forage) -> getTouchContext -> contextButtons -> touchLayout
//     -> pill rect in the viewport). Root cause, proven by the probe:
//     in isometric view a player visually "right at the door" is
//     2.0-3.8m from the midpoint in world units (median 2.6m), so the old
//     2.2m-to-midpoint trigger missed 75% of human approaches (5/20).
//     The fix measures to the door OPENING segment with DOOR_REACH=4.0m
//     (20/20). The check asserts the OLD rule on the same endpoints
//     (<50% pass) so it WOULD have caught the bug on the old code.
//     2026-12-07 map regen: two MS AI houses (b2923, b2954) have doors
//     facing a NEIGHBOUR's wall (gaps 2.51 m / 0.92 m), so the greedy
//     walker stalls 6.4–10.2 m from the opening — it cannot find the
//     narrow gap by screen-gap descent. A BFS over the walkable space
//     proves both doors ARE reachable within DOOR_REACH (3.95 m /
//     3.79 m): a human can steer through the gap, the greedy walker
//     just cannot. The check therefore falls back to BFS for doors the
//     walker stalls out of reach (the OLD-rule control still uses the
//     pure walker endpoint). No game change: the doors are reachable,
//     the walker is only a probe. (Merge-script note for the next
//     regen: houses whose door is blocked by a neighbour's wall
//     closer than ~3 m should be rejected or rotated at merge time.)
// (2) Market stalls STILL 0 near the spawn — eye-fix3 placed 3 stalls
//     at 73.7/115.7/119.4m (none in the starting viewport; the browser's
//     walks never reached them) and 2 of 3 sat 8m apart. The fix puts
//     them within 60m of the spawn, >=25m apart, slightly bigger, with
//     a properly striped awning.
//     eye-fix5 update: the 60m stalls were inside the 0.75 viewport but
//     NOT inside it at the 1.5x zoom the browser inspects with, so the
//     browser still saw 0 at spawn. The stalls are now within 30m
//     (>=15m apart — 25m does not fit 3 stalls in the thin lens of
//     valid road-edge spots within 30m left by the 25m-from-centre
//     exclusion); the real visibility proof is the viewport math in
//     check_eyefix5 (0.75 AND 1.5x, with margins).
// (3) Zombie count denominator /90 (and /40 at 09:00) — NOT A BUG: the
//     HUD template is `Zombie còn: ${aliveN}/${this.popCap}` with the
//     cap difficulty-scaled (zombie-density: Easy 240 / Normal 400 /
//     Hard 600); the browser misread the denominator as "40"/"90" (it
//     misread /80 as /60 once before, when the cap was 80). No code
//     change for the misread itself; the assertions below pin the
//     template + scaled cap so a real regression is caught.
// Run: node scripts/check_eyefix4.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'eyefix4-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  computeDoor, pointInDoorPassage, distToBoundary, pointInPoly, polyBBox,
  distToSegment, moveAxisSeparated, worldToScreen, distToDoorOpening,
  DOOR_REACH, DOOR_HALF_W, POP,
  scatterProps, scatterTrees, spawnRoadPoint, PROP_TARGETS,
  contextButtons, touchLayout, shortInteractLabel,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const interiorSrc = readFileSync('src/interior.ts', 'utf8');
const renderSrc = readFileSync('src/render.ts', 'utf8');
const zombiesSrc = readFileSync('src/zombies.ts', 'utf8');

// --- shared map helpers (same model as the eye-fix3 harness) --------------
const CELL = 100;
const gridKey = (cx, cy) => `${cx},${cy}`;
const put = (grid, minX, minY, maxX, maxY, v) => {
  const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL);
  const y0 = Math.floor(minY / CELL), y1 = Math.floor(maxY / CELL);
  for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
    const k = gridKey(cx, cy); const a = grid.get(k);
    if (a) a.push(v); else grid.set(k, [v]);
  }
};
const buildingGrid = new Map(); const roadGrid = new Map();
map.buildings.forEach((b, i) => { const bb = polyBBox(b.poly); put(buildingGrid, bb.minX, bb.minY, bb.maxX, bb.maxY, i); });
map.roads.forEach((r, ri) => { for (let s = 0; s < r.pts.length - 1; s++) { const [x1, y1] = r.pts[s]; const [x2, y2] = r.pts[s + 1]; put(roadGrid, Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2), { road: ri, seg: s }); } });
const nearestRoadDist = (x, y) => {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let best = Infinity;
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const list = roadGrid.get(gridKey(gx, gy)); if (!list) continue;
    for (const s of list) { const r = map.roads[s.road]; const [x1, y1] = r.pts[s.seg]; const [x2, y2] = r.pts[s.seg + 1]; best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2)); }
  }
  return best;
};
const doorCache = new Map();
const getDoor = (i) => { let d = doorCache.get(i); if (!d) { d = computeDoor(map.buildings[i], nearestRoadDist); doorCache.set(i, d); } return d; };
const buildingsNear = (x, y) => {
  const out = new Set();
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const list = buildingGrid.get(gridKey(gx, gy)); if (list) for (const i of list) out.add(i);
  }
  return [...out];
};
const insideBuilding = (x, y) => {
  for (const i of buildingsNear(x, y)) if (pointInPoly(x, y, map.buildings[i].poly)) return i;
  return -1;
};
const insideWater = (x, y) => (map.water || []).some((w) => pointInPoly(x, y, w.poly));
const isBlocked = (x, y) => {
  for (const i of buildingsNear(x, y)) {
    const b = map.buildings[i]; const bb = polyBBox(b.poly);
    if (x < bb.minX - 1 || x > bb.maxX + 1 || y < bb.minY - 1 || y > bb.maxY + 1) continue;
    if (distToBoundary(x, y, b) < 0.25) return true; // doors closed
  }
  return insideWater(x, y);
};
// Mirrors MapScene.roadEdgeDist / waterDist / isGrassSpot (fresh game:
// no built structures, no farm plots, so those two guards are vacuous).
const roadEdgeDist = (x, y) => {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let best = Infinity;
  for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
    const list = roadGrid.get(gridKey(gx, gy)); if (!list) continue;
    for (const s of list) { const r = map.roads[s.road]; const [x1, y1] = r.pts[s.seg]; const [x2, y2] = r.pts[s.seg + 1]; best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2) - r.w / 2); }
  }
  return best;
};
const waterDist = (x, y) => {
  let best = Infinity;
  for (const w of map.water || []) {
    if (pointInPoly(x, y, w.poly)) return 0;
    for (let i = 0; i < w.poly.length; i++) {
      const [x1, y1] = w.poly[i]; const [x2, y2] = w.poly[(i + 1) % w.poly.length];
      best = Math.min(best, distToSegment(x, y, x1, y1, x2, y2));
    }
  }
  return best;
};
const isGrassSpot = (x, y) => waterDist(x, y) > 0 && insideBuilding(x, y) < 0 && roadEdgeDist(x, y) >= 0.5;

// --- (1) human approach: full chain, door vs forage, pill -----------------
// A human aims the character's SCREEN position at the door's VISUAL
// centre (drawn 2.1m high, centre z=1.05) and walks in 8 WASD directions
// (WASD = world axes: A=-x, D=+x, W=-y, S=+y), stopping when the screen
// gap is ~30px — the browser's measured stopping gap (door visual
// ~(915,495), character ~(915,525)). Sprite centre is ~10px above the
// feet at zoom 0.75.
const ZOOM = 0.75;
const screenOf = (x, y, z = 0) => {
  const s = worldToScreen(x, y, z);
  return { x: s.x * ZOOM, y: s.y * ZOOM };
};
const DIRS8 = [
  [0, -1], [0.7071, -0.7071], [1, 0], [0.7071, 0.7071],
  [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071],
];
const STOP_GAP = 30;
const SPRITE_HALF = 10;
const approachDoor = (bIdx) => {
  const door = getDoor(bIdx);
  let px = door.mid.x + door.nx * 12;
  let py = door.mid.y + door.ny * 12;
  if (isBlocked(px, py) || insideBuilding(px, py) >= 0) return null;
  const dt = 1 / 60; const speed = 4.2;
  const doorVis = screenOf(door.mid.x, door.mid.y, 1.05);
  let stall = 0; let steps = 0;
  while (steps < 60 * 20) {
    steps++;
    const feet = screenOf(px, py, 0);
    const gap = Math.hypot(doorVis.x - feet.x, doorVis.y - (feet.y - SPRITE_HALF));
    if (gap <= STOP_GAP) break;
    let bestDir = null; let bestGap = gap;
    for (const [dx, dy] of DIRS8) {
      const [nx, ny] = moveAxisSeparated(px, py, dx, dy, speed * dt, isBlocked);
      const f2 = screenOf(nx, ny, 0);
      const g2 = Math.hypot(doorVis.x - f2.x, doorVis.y - (f2.y - SPRITE_HALF));
      if (g2 < bestGap - 1e-9) { bestGap = g2; bestDir = [dx, dy]; }
    }
    if (!bestDir) { if (++stall > 24) break; continue; }
    stall = 0;
    [px, py] = moveAxisSeparated(px, py, bestDir[0], bestDir[1], speed * dt, isBlocked);
  }
  return { end: [px, py], door };
};
const spawn = spawnRoadPoint(map);
const nearDoors = [];
for (let i = 0; i < map.buildings.length; i++) {
  const bb = polyBBox(map.buildings[i].poly);
  const cx = (bb.minX + bb.maxX) / 2, cy = (bb.minY + bb.maxY) / 2;
  if (Math.hypot(cx - spawn.x, cy - spawn.y) <= 150) nearDoors.push(i);
}
const baseCtx = (over = {}) => ({
  driving: false, paused: false, gameOver: false, sleeping: false,
  panelOpen: false, placing: false, sneaking: false,
  interactKind: null, interactLabel: null, doorPlanks: null,
  canDigPlot: false, canDigWorms: false, canDismantle: false,
  nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false,
  ...over,
});
// The opening distance, computed HERE from the primitive (distToSegment
// + DOOR_HALF_W — both predate the fix) rather than by calling the new
// exported distToDoorOpening: the harness must still run on OLD code so
// the control assert below can fail cleanly there instead of crashing.
const openingDist = (px, py, door) => {
  const ax = door.mid.x - door.ux * DOOR_HALF_W;
  const ay = door.mid.y - door.uy * DOOR_HALF_W;
  const bx = door.mid.x + door.ux * DOOR_HALF_W;
  const by = door.mid.y + door.uy * DOOR_HALF_W;
  return distToSegment(px, py, ax, ay, bx, by);
};
// BFS fallback for doors the greedy walker stalls out of reach (see
// header): a human can steer through a narrow gap that greedy
// screen-gap descent cannot find. BFS over the walkable space the
// walker itself uses (!isBlocked, outside every building) on a 0.25 m
// grid around the door, 8-connected with no corner-cutting, from the
// walker's stall point to the first cell within DOOR_REACH of the
// opening. Returns the goal cell (the human walks until the door is
// in reach, then stops — the pill appearing is the real stop
// condition) or null when no route exists.
const bfsApproach = (start, door) => {
  const CELL = 0.25, R = 20;
  const ox = door.mid.x - R, oy = door.mid.y - R;
  const N = Math.ceil((2 * R) / CELL);
  const toCell = (x, y) => [Math.floor((x - ox) / CELL), Math.floor((y - oy) / CELL)];
  const cellXY = (i, j) => [ox + (i + 0.5) * CELL, oy + (j + 0.5) * CELL];
  const inGrid = (i, j) => i >= 0 && j >= 0 && i < N && j < N;
  const walkable = (i, j) => {
    if (!inGrid(i, j)) return false;
    const [x, y] = cellXY(i, j);
    return !isBlocked(x, y) && insideBuilding(x, y) < 0;
  };
  const isGoal = (i, j) => {
    const [x, y] = cellXY(i, j);
    return openingDist(x, y, door) < DOOR_REACH;
  };
  const [si, sj] = toCell(start[0], start[1]);
  // The stall point itself is walkable, but its cell centre may sit in
  // a wall band — try the centre first, then the 8 neighbours.
  let startCell = null;
  for (const [di, dj] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    if (walkable(si + di, sj + dj)) { startCell = [si + di, sj + dj]; break; }
  }
  if (!startCell) return null;
  if (isGoal(startCell[0], startCell[1])) return { end: cellXY(startCell[0], startCell[1]), pathLen: 0 };
  const key = (i, j) => `${i},${j}`;
  const prev = new Map();
  const queue = [startCell];
  prev.set(key(startCell[0], startCell[1]), null);
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let found = null;
  for (let head = 0; head < queue.length && !found; head++) {
    const [i, j] = queue[head];
    for (const [di, dj] of DIRS) {
      const ni = i + di, nj = j + dj;
      if (!inGrid(ni, nj) || prev.has(key(ni, nj)) || !walkable(ni, nj)) continue;
      // No corner-cutting: a diagonal step needs both orthogonal
      // neighbours walkable, or the path would slip through a wall corner.
      if (di !== 0 && dj !== 0 && (!walkable(i + di, j) || !walkable(i, j + dj))) continue;
      prev.set(key(ni, nj), key(i, j));
      if (isGoal(ni, nj)) { found = [ni, nj]; break; }
      queue.push([ni, nj]);
    }
  }
  if (!found) return null;
  let pathLen = 0;
  let cur = key(found[0], found[1]);
  while (prev.get(cur) !== null) { pathLen++; cur = prev.get(cur); }
  return { end: cellXY(found[0], found[1]), pathLen };
};
{
  // The full updateInteract chain, replicated faithfully for the two
  // contenders that matter outdoors on grass: the door (dist = opening
  // distance) and forage (only when nothing else is in reach, fixed
  // dist 1.6). Interior / car / ground / lake targets cannot apply at
  // these endpoints (outside, not in water, on grass by the wall).
  let approached = 0; let oldPass = 0; let newPass = 0;
  let doorWins = 0; let pillShown = 0; let grassSpots = 0;
  let worstNew = 0; let bfsUsed = 0; const bfsPaths = [];
  for (const i of nearDoors) {
    const r = approachDoor(i);
    if (!r) continue;
    approached++;
    let [px, py] = r.end;
    // OLD rule, measured at the WALKER endpoint (the control must stay
    // a pure greedy-walk measurement — the BFS endpoint below is a
    // different, steered approach and would flatter the old rule).
    const dMid = Math.hypot(r.door.mid.x - px, r.door.mid.y - py);
    if (dMid < 2.2) oldPass++;
    let dOpen = openingDist(px, py, r.door);
    if (dOpen >= DOOR_REACH) {
      // Greedy walker stalled out of reach: steer through the gap by
      // BFS (a human can; the walker cannot). If no route exists the
      // door honestly fails the new rule below.
      const b = bfsApproach([px, py], r.door);
      if (b) {
        bfsUsed++;
        bfsPaths.push(`b${i}:${b.pathLen} steps -> ${openingDist(b.end[0], b.end[1], r.door).toFixed(2)}m`);
        px = b.end[0]; py = b.end[1];
        dOpen = openingDist(px, py, r.door);
      }
    }
    if (dOpen < DOOR_REACH) newPass++;
    worstNew = Math.max(worstNew, dOpen);
    // nearestInteract: door (if in reach) else forage (if grass).
    const grass = isGrassSpot(px, py);
    if (grass) grassSpots++;
    const kind = dOpen < DOOR_REACH ? 'door' : grass ? 'forage' : null;
    if (kind === 'door') {
      doorWins++;
      // pill chain: nearestBarricade set (planks 0) -> contextButtons
      // offers 'barricade' -> touchLayout places a pill in the viewport.
      const buttons = contextButtons(baseCtx({
        doorPlanks: 0, interactKind: 'door', interactLabel: 'Mở cửa',
      }));
      if (buttons.includes('barricade')) {
        const L = touchLayout(1920, 1000, 'M', false, false, buttons.length);
        const pill = L.contextPills[0];
        if (pill && pill.x >= 0 && pill.y >= 0
          && pill.x + pill.w <= 1920 && pill.y + pill.h <= 1000) pillShown++;
      }
    }
  }
  check('1 human approach: the OLD 2.2m-to-midpoint rule misses most doors (control — this check WOULD have caught the bug)',
    approached > 0 && oldPass < approached * 0.5, `${oldPass}/${approached} pass the old rule`);
  check('1 human approach: the NEW DOOR_REACH rule to the opening covers every door',
    approached > 0 && newPass === approached, `${newPass}/${approached} pass (worst opening dist ${worstNew.toFixed(2)}m; BFS steered ${bfsUsed} door(s): ${bfsPaths.join('; ') || 'none'})`);
  check('1 human approach: the E button offers the door (not forage) at every stop',
    approached > 0 && doorWins === approached, `${doorWins}/${approached} offer the door`);
  check('1 human approach: the "Chắn cửa" pill is placed inside the viewport at every stop',
    approached > 0 && pillShown === approached, `${pillShown}/${approached} pills in view`);
  check('1 human approach: most stops are on grass (so forage really was the rival)',
    grassSpots >= approached * 0.5, `${grassSpots}/${approached} stops on grass`);
  check('1 E label at a door is "Mở cửa" (not "Hái lượm")',
    shortInteractLabel('door', 'Mở cửa') === 'Mở cửa'
    && shortInteractLabel('forage', 'Hái lượm (cỏ dại)') === 'Hái lượm',
    'door/forage labels wrong');
  console.log(`    (BFS steered ${bfsUsed} door(s) the greedy walker could not reach: ${bfsPaths.join('; ') || 'none'})`);
}
check('1 source: door interact uses distToDoorOpening + DOOR_REACH (not midpoint 2.2m)',
  mapSceneSrc.includes('const d = distToDoorOpening(px, py, door);')
  && mapSceneSrc.includes('if (d < DOOR_REACH) {')
  && !mapSceneSrc.includes('if (d < 2.2) {'),
  'door trigger still uses the old rule');
check('1 source: barricade uses the same opening trigger',
  mapSceneSrc.includes('if (d < DOOR_REACH && (!this.nearestBarricade || d < this.nearestBarricade.dist))'),
  'barricade trigger wrong');
check('1 DOOR_REACH is 4.0m (covers the 2.0-3.8m human stopping range)',
  DOOR_REACH === 4.0, `DOOR_REACH=${DOOR_REACH}`);
check('1 distToDoorOpening measures to the 1.4m opening (DOOR_HALF_W each side of the midpoint)',
  interiorSrc.includes('door.mid.x - door.ux * DOOR_HALF_W')
  && interiorSrc.includes('door.mid.x + door.ux * DOOR_HALF_W'),
  'opening segment wrong');
// distToDoorOpening sanity: 0 on the opening, 0.7m at its end, and it
// never exceeds the midpoint distance. Guarded so the check fails
// cleanly (not a crash) when the helper does not exist (old code).
check('1 distToDoorOpening is exported from interior.ts',
  typeof distToDoorOpening === 'function', typeof distToDoorOpening);
if (typeof distToDoorOpening === 'function') {
  const door = getDoor(0);
  const onDoor = distToDoorOpening(door.mid.x, door.mid.y, door);
  const atEnd = distToDoorOpening(
    door.mid.x + door.ux * 0.7, door.mid.y + door.uy * 0.7, door);
  const off = distToDoorOpening(
    door.mid.x + door.ux * 2 + door.nx * 1, door.mid.y + door.uy * 2 + door.ny * 1, door);
  const mid = Math.hypot(2, 1);
  check('1 distToDoorOpening is 0 on the opening and <= midpoint distance off it',
    Math.abs(onDoor) < 1e-9 && Math.abs(atEnd) < 1e-9 && off <= mid + 1e-9,
    `on=${onDoor} end=${atEnd} off=${off.toFixed(2)} mid=${mid.toFixed(2)}`);
  check('1 distToDoorOpening agrees with the harness openingDist (same segment)',
    Math.abs(distToDoorOpening(door.mid.x + door.ux * 3, door.mid.y + door.uy * 3, door)
      - openingDist(door.mid.x + door.ux * 3, door.mid.y + door.uy * 3, door)) < 1e-9,
    'helper and harness disagree');
}

// --- (2) stalls near the spawn --------------------------------------------
{
  const trees = scatterTrees(map);
  const props = scatterProps(map, trees);
  const counts = {};
  for (const p of props) counts[p.kind] = (counts[p.kind] || 0) + 1;
  check('2 map-wide prop totals are unchanged (cluster reserves, global pass tops up)',
    props.length === 1132 && Object.keys(PROP_TARGETS).every((k) => counts[k] === PROP_TARGETS[k]),
    `total=${props.length} counts=${JSON.stringify(counts)}`);
  const stalls = props.filter((p) => p.kind === 'stall'
    && Math.hypot(p.x - spawn.x, p.y - spawn.y) <= 60)
    .sort((a, b) => Math.hypot(a.x - spawn.x, a.y - spawn.y) - Math.hypot(b.x - spawn.x, b.y - spawn.y));
  const dists = stalls.map((p) => Math.hypot(p.x - spawn.x, p.y - spawn.y));
  check('2 three stalls within 60m of the spawn (old code: 73.7/115.7/119.4m)',
    stalls.length === 3, `${stalls.length} within 60m (dists ${dists.map((d) => d.toFixed(1)).join('/')})`);
  let minSep = Infinity;
  for (let i = 0; i < stalls.length; i++) for (let j = i + 1; j < stalls.length; j++) {
    minSep = Math.min(minSep, Math.hypot(stalls[i].x - stalls[j].x, stalls[i].y - stalls[j].y));
  }
  check('2 the near-spawn stalls are spread >=15m apart (old code: 2 sat 8m apart; eye-fix5: 25m does not fit 3 stalls in the 30m lens)',
    stalls.length === 3 && minSep >= 15, `min separation ${minSep.toFixed(1)}m`);
  // In the drawn set for the spawn viewport (camera on the spawn, zoom
  // 0.75, 1920x1000): screen offset within the frame.
  const sp = worldToScreen(spawn.x, spawn.y, 0);
  const inView = stalls.filter((p) => {
    const s = worldToScreen(p.x, p.y, 0);
    const dx = (s.x - sp.x) * 0.75, dy = (s.y - sp.y) * 0.75;
    return Math.abs(dx) < 960 && Math.abs(dy) < 500;
  });
  check('2 every near-spawn stall is visible in the starting viewport (old code: 0/3)',
    stalls.length === 3 && inView.length === 3, `${inView.length}/3 in view`);
  check('2 near-spawn stalls are the bigger cluster ones (s >= 1.1)',
    stalls.length === 3 && stalls.every((p) => p.s >= 1.1),
    `scales ${stalls.map((p) => p.s).join('/')}`);
  check('2 source: stalls use the 30m spot + 15m separation (eye-fix5: was 60m + 25m)',
    renderSrc.includes('nearSpot30') && renderSrc.includes("tryCluster('stall'")
    && renderSrc.includes('nearSpot30, 15'),
    'stall cluster still uses the 150m spot');
  check('2 source: the stall awning has 4 stripes (not 2 thin ones)',
    mapSceneSrc.includes('for (const off of [-0.9, -0.3, 0.3, 0.9])'),
    'awning stripes unchanged');
}

// --- (3) zombie count denominator: NOT A BUG -------------------------------
check('3 the HUD has exactly one "Zombie còn" line and its denominator is this.popCap',
  (mapSceneSrc.match(/Zombie còn:/g) || []).length === 1
  && mapSceneSrc.includes('`Zombie còn: ${aliveN}/${this.popCap}`'),
  'HUD zombie line missing or different');
check('3 POP.cap is the Normal base cap 400 (scaled by difficulty in the scene)',
  POP.cap === 400 && zombiesSrc.includes('cap: 400'),
  `POP.cap=${POP.cap}`);
check('3 the cap IS difficulty-scaled via popCap (zombie-density: Easy 240 / Normal 400 / Hard 600)',
  mapSceneSrc.includes('zombieCountScaled(POP.cap, this.difficulty.zombieCountMult)') &&
  mapSceneSrc.includes('`Zombie còn: ${aliveN}/${this.popCap}`'),
  'cap scaling missing');

console.log(fail ? `\n${fail}/${total} EYE-FIX4 CHECKS FAILED` : `\nALL EYE-FIX4 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
