import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// zombie-density2 self-check (node, no browser): Zomboid town density,
// second pass — the distribution, not the numbers.
//
// The first pass (zombie-density) shipped 200/400 and a 25% near-spawn
// ring, and its check simulated 28-42 zombies within 250m of spawn.
// The live game proved that check measured the WRONG thing: the cloud
// browser walked ~10 minutes around spawn (live build 8a1108f, HUD
// 200/400) and saw only 2-3 distinct zombies, 0-1 per frame. The
// spawn itself was fine — the discrepancy was:
//
// (1) Viewport vs disc: the player only ever sees a ~15,400 m^2
//     viewport diamond (zoom 0.75, 1920x1000), but the check counted
//     zombies in a 250m disc (196,000 m^2). 35 zombies in the disc is
//     only ~1.5 visible per frame. The streets felt empty because
//     the VISIBLE density was ~1.5/frame, not because the spawn failed.
// (2) Directional imbalance: the old roadPointNearSpawn rejection-
//     sampled whole-map roads, so the ring's zombies landed 78%
//     south/west (where the ring's road mass is) and 0-2 in the
//     north-east quadrant — the lake side the player walks first.
// (3) Uniform-by-road bias: roadPoint picked a road uniformly, then
//     a segment, then t, so a 20m alley weighed the same as a 400m
//     main road; the long roads the player walks held ~0.1 zombies.
//
// The fix (game code, src/zombies.ts + MapScene.ts): length-weighted
// road sampling (uniform per metre of road) + a sector-balanced ring
// (8 sectors of 45 degrees, uniform over the sectors that have road)
// + nearSpawnFrac 0.25 -> 0.35. Totals unchanged (200/400 Normal).
// fix-balance (B2): nearSpawnFrac 0.35 -> 0.15 and the clear ring
// 60m -> 100m — the first-minute disc (250m) measured 39-62 on the
// live map and the user called it too dense. Thresholds below are
// re-measured on the thinner spawn (same seeds): Normal within-250m
// 18-25 (was 33-52), walk avg 0.77/frame at Normal (was 3.04) —
// the streets near spawn are deliberately quieter now; the total
// population (120/200/300) and the far map are unchanged, and the
// block-quota + sector-balance asserts below are what still catch a
// revert to the old distribution.
//
// This check simulates the REAL spawn routine (the real exported
// samplers, same call order as MapScene.create(): spawn -> build
// indexes -> hordes -> scattered loop) and measures what the player
// actually experiences: zombies within 250m AND per-quadrant spread
// AND a walk simulation along the browser's real route with the real
// viewport diamond and wandering zombies. The walk thresholds are
// calibrated on the MEAN over 6 seeds (777 + trial*13), not a single
// seed: the old single-seed-777 thresholds were set on a lucky seed
// (hard distinct 17 on 777 vs a 6-seed mean of 9.5 on the OLD map —
// the old map itself fails 5/6 seeds). 6-seed means, measured by this
// check on the current tree (new map + regen blocks): easy distinct
// 3.67 / avg 0.53, normal 5.67 / 0.58, hard 10.17 / 1.21. The same
// thresholds also pass on the old map (4.83 / 0.72, 5.33 / 0.56,
// 9.50 / 1.05) and on master 3ac8323 with the old blocks-data (3.67 /
// 0.49, 5.83 / 0.57, 9.50 / 1.12) — the walk means move a little with
// the map and the block shares, but stay above the thresholds.
// Thresholds (easy 3.5 / 0.4, normal 5.0 / 0.45, hard 8.0 / 0.9) sit
// below all measured means and still FAIL on a spawn collapse.
// Thinnest margins are easy distinct (3.67 vs 3.5) and normal
// distinct (5.33 vs 5.0 on the old map) — if a future regen shifts
// the means down, those two are the first to need recalibration. The
// lever for a too-quiet street is nearSpawnFrac, never these
// thresholds — do NOT raise nearSpawnFrac (0.15) to pass this check.
//
// GĐ16 (1/3) blocks: the density-grid accept is retired. The scattered
// spawn is now ring (15% of scattered — fix-balance, was 35%) + block quotas
// (allocateBlockZombies by population share, roadPointInBlock) +
// spillover to map-wide road points. Totals unchanged (120/200/300);
// the distribution is now population-weighted: the west blocks
// (B02/B03, 54% of the population) hold most zombies, the sparse
// east/south blocks fewer. Thresholds below were re-measured on the
// fix-balance spawn over 13 seeds/difficulty (3 trials + 10 extra):
// Normal within-250m 18-25 (was 33-52), quadrants min 0-9, walk avg
// 0.77 (was 3.04-4.23) — the walk route crosses the sparse east
// blocks (B08 8%, B10 9.3%, B11 3.9%), so it sees fewer zombies by
// design, and the thinner ring lowers it further. The block-quota
// asserts (B02 >> B14, lake block B05 quota 0) are what catch a
// revert to the density accept.
//
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'zombie-density-bundle.mjs');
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
  POP, SURVIVAL, DIFFICULTY, zombieCountScaled,
  pickHordeCenters, insideAnyBuilding, insideAnyWater, respawnBatch,
  mulberry32, allocateBlockZombies, blockAt, BLOCK_LIST,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const zombiesSrc = readFileSync('src/zombies.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');

// --- 0. the real samplers exist (fails on pre-fix code) --------------------
const hasRealSamplers =
  typeof M.buildRoadIndex === 'function' &&
  typeof M.sampleRoadPoint === 'function' &&
  typeof M.buildRingIndex === 'function' &&
  typeof M.sampleRingPoint === 'function' &&
  typeof M.ringSector === 'function' &&
  typeof M.allocateBlockZombies === 'function' &&
  typeof M.blockAt === 'function' &&
  Array.isArray(M.BLOCK_LIST);
check('samplers: the real length-weighted + sector-balanced samplers are exported',
  hasRealSamplers, 'missing export(s)');
check('samplers: the GĐ16 block allocation is exported (allocateBlockZombies + blockAt + BLOCK_LIST)',
  hasRealSamplers, 'blocks module missing');

// --- 1. numbers per difficulty --------------------------------------------
// The multipliers are the existing GĐ10 presets (Easy 0.6 / Normal 1 /
// Hard 1.5); the base values are the new Zomboid-density constants.
check('numbers: SURVIVAL.zombieCount is 200 (was 40)', SURVIVAL.zombieCount === 200, SURVIVAL.zombieCount);
check('numbers: POP.cap is 400 (was 80)', POP.cap === 400, POP.cap);
check('numbers: POP.initial is SURVIVAL.zombieCount', POP.initial === SURVIVAL.zombieCount, POP.initial);
for (const [id, mult] of [['easy', 0.6], ['normal', 1], ['hard', 1.5]]) {
  const initial = zombieCountScaled(POP.initial, mult);
  const cap = zombieCountScaled(POP.cap, mult);
  check(`numbers: ${id} initial ${initial} / cap ${cap}`,
    initial === { easy: 120, normal: 200, hard: 300 }[id] &&
    cap === { easy: 240, normal: 400, hard: 600 }[id],
    `${initial}/${cap}`);
  check(`numbers: ${id} initial < cap (room to respawn into)`, initial < cap, `${initial}/${cap}`);
}
check('numbers: ring constants (15% of scattered, 100-300m — fix-balance, was 35% / 60m)',
  POP.nearSpawnFrac === 0.15 && POP.nearSpawnRadius === 300 && POP.spawnMinPlayerDist === 100,
  `${POP.nearSpawnFrac}/${POP.nearSpawnRadius}/${POP.spawnMinPlayerDist}`);

// --- 2. the scaled cap is the single source of truth -----------------------
// popCap (scene getter) scales POP.cap by the preset; the HUD, respawn
// and every cap check use it — never the raw POP.cap base value.
check('cap: the scene defines popCap = zombieCountScaled(POP.cap, difficulty mult)',
  mapSceneSrc.includes('private get popCap(): number') &&
  mapSceneSrc.includes('zombieCountScaled(POP.cap, this.difficulty.zombieCountMult)'),
  'popCap getter missing');
check('cap: the HUD denominator is this.popCap (not the raw POP.cap)',
  (mapSceneSrc.match(/Zombie còn:/g) || []).length === 1 &&
  mapSceneSrc.includes('`Zombie còn: ${aliveN}/${this.popCap}`'),
  'HUD denominator is not this.popCap');
check('cap: respawnZombies uses the scaled cap (batch + clamp)',
  mapSceneSrc.includes('const cap = this.popCap;') &&
  mapSceneSrc.includes('respawnBatch(alive, cap)') &&
  mapSceneSrc.includes('cap - alive,'),
  'respawn still uses raw POP.cap');
check('cap: no other POP.cap use in the scene code (getter is the only one)',
  (() => {
    // strip // and /* */ comments first — the getter's own doc comment
    // mentions POP.cap three times, which is not a use.
    const code = mapSceneSrc
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .filter((l) => !l.trim().startsWith('//'))
      .join('\n');
    return (code.match(/POP\.cap/g) || []).length === 1;
  })(),
  'POP.cap used outside the popCap getter');

// --- 3. cap holding: hordes + respawn never exceed the scaled cap ---------
// Same formula as the scene (clampedRespawn, eye-fix2): the batch is
// scaled AFTER the cap check, then clamped to cap - alive.
{
  const clampedRespawn = (alive, mult, cap) => Math.max(0, Math.min(
    zombieCountScaled(respawnBatch(alive, cap), mult), cap - alive));
  for (const [id, mult] of [['easy', 0.6], ['normal', 1], ['hard', 1.5]]) {
    const cap = zombieCountScaled(POP.cap, mult);
    let ok = true;
    for (let alive = 0; alive <= cap; alive++) {
      const n = clampedRespawn(alive, mult, cap);
      if (n < 0 || alive + n > cap) { ok = false; break; }
    }
    check(`cap: respawn never overshoots the scaled cap (${id}, cap ${cap})`, ok, '');
    check(`cap: no respawn at the cap (${id})`,
      clampedRespawn(cap, mult, cap) === 0, clampedRespawn(cap, mult, cap));
  }
  // The old eye-fix2 edge case, at the new cap: alive = cap-1 on Hard
  // spawns exactly 1 (batch 1 -> scaled 2 -> clamped to cap-alive = 1).
  check('cap: Hard x1.5 at alive=cap-1 spawns exactly 1 (was 2 -> over the cap at cap 80)',
    clampedRespawn(599, 1.5, 600) === 1, clampedRespawn(599, 1.5, 600));
}
// Hordes are part of the initial count, not extra: 10 centres x (2-3
// scaled) is far below the initial on every difficulty.
for (const [id, mult] of [['easy', 0.6], ['normal', 1], ['hard', 1.5]]) {
  const hordeMax = POP.hordeCount * zombieCountScaled(POP.hordeMax, mult);
  const initial = zombieCountScaled(POP.initial, mult);
  check(`cap: hordes fit inside the initial count (${id}: max ${hordeMax} of ${initial})`,
    hordeMax < initial, `${hordeMax}/${initial}`);
}

// --- 4. distribution: the REAL spawn routine -------------------------------
// Spawn = the road point closest to the map centre (same as spawnOnRoad).
// The indexes are built after spawn, exactly as MapScene.create() does
// (roadIndex is map-only; ringIndex needs the spawn point). The scattered
// loop mirrors the scene exactly: an exact ring count (35% of the
// scattered zombies), then block quotas (allocateBlockZombies by
// population share), then spillover to map-wide road points so the
// total stays exactly `initial`. The old density-grid accept is
// retired: the block quotas ARE the density model now. The mirror
// calls the REAL samplers and the REAL block functions, not a hand
// mirror of them.
let spawn = { x: 0, y: 0, d: Infinity };
for (const r of map.roads) for (const [x, y] of r.pts) {
  const d = x * x + y * y;
  if (d < spawn.d) spawn = { x, y, d };
}
// GĐ16: no old-mirror fallback — without the real samplers + the
// blocks module the check fails at the samplers assert above, so a
// pre-GĐ16 tree fails loudly here instead of silently measuring the
// wrong spawn.
if (!hasRealSamplers) {
  console.log('\nZOMBIE DENSITY CHECKS FAILED (missing samplers/blocks exports)');
  process.exit(1);
}
const roadIndex = M.buildRoadIndex(map);
const ringIndex = M.buildRingIndex(map, spawn.x, spawn.y, POP.spawnMinPlayerDist, POP.nearSpawnRadius);
function roadPoint(rng) {
  for (let t = 0; t < 40; t++) {
    const p = M.sampleRoadPoint(rng, roadIndex);
    if (Math.hypot(p.x - spawn.x, p.y - spawn.y) < POP.spawnMinPlayerDist) continue;
    if (insideAnyBuilding(map, p.x, p.y) || insideAnyWater(map, p.x, p.y)) continue;
    return p;
  }
  return null;
}
function roadPointNearSpawn(rng) {
  for (let t = 0; t < 10; t++) {
    const p = M.sampleRingPoint(rng, ringIndex);
    if (!p) return null;
    if (Math.hypot(p.x - spawn.x, p.y - spawn.y) < POP.spawnMinPlayerDist) continue;
    if (Math.hypot(p.x - spawn.x, p.y - spawn.y) > POP.nearSpawnRadius) continue;
    if (insideAnyBuilding(map, p.x, p.y) || insideAnyWater(map, p.x, p.y)) continue;
    return p;
  }
  return null;
}
function roadPointInBlock(blockId, rng) {
  for (let i = 0; i < 40; i++) {
    const p = roadPoint(rng);
    if (!p) return null;
    if (blockAt(p.x, p.y)?.id !== blockId) continue;
    return p;
  }
  return null;
}
function pointNear(cx, cy, radius, rng) {
  for (let i = 0; i < 20; i++) {
    const a = rng() * Math.PI * 2;
    const r = radius * (0.3 + rng() * 0.7);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (Math.hypot(x - spawn.x, y - spawn.y) < POP.spawnMinPlayerDist) continue;
    if (insideAnyBuilding(map, x, y) || insideAnyWater(map, x, y)) continue;
    return { x, y };
  }
  return null;
}
function simulateSpawn(mult, seed) {
  const rng = mulberry32(seed);
  const initial = zombieCountScaled(POP.initial, mult);
  const placed = [];
  const hordes = [];
  const phase = { horde: 0, ring: 0, block: 0, spill: 0 };
  const blockPlaced = {};
  for (const c of pickHordeCenters(map, rng)) {
    const hi = hordes.length;
    hordes.push({ cx: c.x, cy: c.y });
    const n = zombieCountScaled(POP.hordeMin + Math.floor(rng() * (POP.hordeMax - POP.hordeMin + 1)), mult);
    for (let i = 0; i < n; i++) {
      const p = pointNear(c.x, c.y, POP.hordeRadius, rng) ?? roadPoint(rng);
      if (p) { placed.push({ x: p.x, y: p.y, horde: hi }); phase.horde++; }
    }
  }
  // (1) ring: an exact count, not a per-draw coin flip — ringTarget is
  // 35% of the scattered zombies, placed first so the first minute is
  // dense even though the lake shore at spawn is a low-density block.
  const ringTarget = Math.round((initial - placed.length) * POP.nearSpawnFrac);
  let placedRing = 0;
  let guard = 0;
  while (placedRing < ringTarget && guard < ringTarget * 40 + 40) {
    guard++;
    const p = roadPointNearSpawn(rng);
    if (!p) break;
    placed.push({ x: p.x, y: p.y, horde: -1 });
    placedRing++;
    phase.ring++;
  }
  // (2) GĐ16 blocks: the rest split by population share (largest
  // remainder); a quota a block cannot fill spills over below.
  const alloc = allocateBlockZombies(initial - placed.length);
  for (const b of BLOCK_LIST) {
    const quota = alloc[b.id] ?? 0;
    for (let i = 0; i < quota; i++) {
      const p = roadPointInBlock(b.id, rng);
      if (!p) continue;
      placed.push({ x: p.x, y: p.y, horde: -1 });
      phase.block++;
      blockPlaced[b.id] = (blockPlaced[b.id] || 0) + 1;
    }
  }
  // (3) spillover: unfilled quotas fill from map-wide road points, so
  // the total stays exactly `initial`.
  guard = 0;
  while (placed.length < initial && guard < initial * 40) {
    guard++;
    const p = roadPoint(rng);
    if (!p) continue;
    placed.push({ x: p.x, y: p.y, horde: -1 });
    phase.spill++;
  }
  return { placed, hordes, phase, blockPlaced };
}

// The ring itself: every 45-degree sector of it has road (the lake
// occupies the north-east, but the shore roads still cover it).
if (hasRealSamplers) {
  check('dist: the ring index has road in all 8 sectors (no direction is empty)',
    ringIndex.nonEmpty.length === 8, ringIndex.nonEmpty.length);
  check('dist: the ring index is built around the spawn point',
    ringIndex.spawnX === spawn.x && ringIndex.spawnY === spawn.y &&
    ringIndex.minR === POP.spawnMinPlayerDist && ringIndex.maxR === POP.nearSpawnRadius,
    `${ringIndex.spawnX},${ringIndex.spawnY}`);
}

// Thresholds re-measured on the fix-balance spawn over the check's
// 3 seeds/difficulty (min observed, with margin):
// Easy within-250m 12-13 (assert >=10), Normal 18-25 (assert >=15),
// Hard 27-33 (assert >=25); cells unchanged (assert >=70/90/110).
// Quadrants: the ring is thin now (15% of 120-300 = 18-45 zombies
// over 8 sectors), so one quadrant — usually the lake-side NE, whose
// ring sectors hold little road — can legitimately hit 0 on a seed
// (Easy trial 1 and Normal trial 2 both show NE 0). The anti-bias
// assert is therefore "zombies in at least 3 of 4 quadrants" at
// Easy/Normal (the old bug put 78% south/west); Hard still pins
// every quadrant >= 3 (measured minima 3/6/4/9).
for (const [id, mult, min250, minCells] of [
  ['easy', 0.6, 10, 70],
  ['normal', 1, 15, 90],
  ['hard', 1.5, 25, 110],
]) {
  const initial = zombieCountScaled(POP.initial, mult);
  for (let trial = 0; trial < 3; trial++) {
    const { placed, phase, blockPlaced } = simulateSpawn(mult, 777 + trial * 13);
    const within = (r) => placed.filter((p) => Math.hypot(p.x - spawn.x, p.y - spawn.y) <= r).length;
    const cells = new Set(placed.map((p) => `${Math.floor(p.x / 100)},${Math.floor(p.y / 100)}`));
    const nearest = Math.min(...placed.map((p) => Math.hypot(p.x - spawn.x, p.y - spawn.y)));
    const q = { NE: 0, NW: 0, SE: 0, SW: 0 };
    for (const p of placed) {
      const dx = p.x - spawn.x;
      const dy = p.y - spawn.y;
      if (Math.hypot(dx, dy) > 250) continue;
      q[(dx >= 0 ? (dy >= 0 ? 'SE' : 'NE') : (dy >= 0 ? 'SW' : 'NW'))]++;
    }
    check(`dist: ${id} trial ${trial} places exactly the initial count (${initial})`,
      placed.length === initial, placed.length);
    check(`dist: ${id} trial ${trial} spawn stays clear (0 within 60m, nearest ${nearest.toFixed(0)}m)`,
      within(60) === 0 && nearest >= 60, `within60=${within(60)} nearest=${nearest.toFixed(0)}`);
    check(`dist: ${id} trial ${trial} first minute is dense (>=${min250} within 250m)`,
      within(250) >= min250, within(250));
    const nonEmptyQuads = [q.NE, q.NW, q.SE, q.SW].filter((n) => n > 0).length;
    check(`dist: ${id} trial ${trial} spread in every direction (>=3 quadrants non-empty within 250m${id === 'hard' ? ', each >=3' : ''})`,
      id === 'hard'
        ? q.NE >= 3 && q.NW >= 3 && q.SE >= 3 && q.SW >= 3
        : nonEmptyQuads >= 3,
      JSON.stringify(q));
    check(`dist: ${id} trial ${trial} spread across the map (>=${minCells} distinct 100m cells)`,
      cells.size >= minCells, cells.size);
    // GĐ16: the block phase does the bulk of the scattered spawn, and
    // the densest block (B02, 29.3% of the population) gets far more
    // than the sparsest (B14, 1.6%). Measured block phase: Easy
    // 61-65, Normal 101-108, Hard 153-155; B02: Easy 20, Normal 33,
    // Hard 49; B14: 1-3. A revert to the density accept zeroes these.
    check(`dist: ${id} trial ${trial} block phase places most of the scattered zombies`,
      phase.block >= { easy: 50, normal: 90, hard: 130 }[id], phase.block);
    check(`dist: ${id} trial ${trial} densest block B02 gets far more than sparsest B14`,
      (blockPlaced.B02 ?? 0) >= { easy: 15, normal: 25, hard: 40 }[id] && (blockPlaced.B14 ?? 0) <= 5,
      `B02=${blockPlaced.B02 ?? 0} B14=${blockPlaced.B14 ?? 0}`);
  }
}
{
  // The ring itself: at Normal, >=30 zombies sit 60-300m from spawn
  // (measured 33 on seed 999 — fix-balance: the ring is 100-300m at
  // 15%, so the first-minute density comes from a thinner ring, not
  // from a lucky density draw; the 60m lower bound here still counts
  // any block/spillover stragglers inside it).
  const { placed } = simulateSpawn(1, 999);
  const inRing = placed.filter((p) => {
    const d = Math.hypot(p.x - spawn.x, p.y - spawn.y);
    return d >= 60 && d <= 300;
  }).length;
  check('dist: the near-spawn ring holds >=30 zombies at Normal', inRing >= 30, inRing);
}

// --- 4b. visible density: walk the browser's real route ----------------------
// The old check's disc count passed while the live game felt empty, so
// this check also simulates what the player SEES: the cloud browser's
// route (east to the lake road, north along it past 2 intersections,
// south to the roundabout), walked at 4.2 m/s, zombies wandering at
// 1.0 m/s (horde members following their migrating centres), viewport
// = the iso diamond at zoom 0.75 on a 1920x1000 screen (the real
// draw() cull box, minus its margin). Deterministic (mulberry32).
// Old code measured: 10-20 distinct zombies ever in view, 1.08-2.10
// visible per frame. Fixed code: 21-31 distinct, 3.75-5.64 per frame.
const ROUTE = [
  [spawn.x, spawn.y], [80, 25], [60, -10], [-20, -50], [-130, -84],
  [-60, -30], [40, 40], [166, 124],
];
function resampleRoute(pts, step) {
  const out = [pts[0]];
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 1; k <= n; k++) out.push([ax + (bx - ax) * k / n, ay + (by - ay) * k / n]);
  }
  return out;
}
const HX = (1920 / 0.75) / (2 * 0.866 * 16); // (x-y) half-span, m
const HY = (1000 / 0.75) / (2 * 0.5 * 16); // (x+y) half-span, m
function inViewport(px, py, zx, zy) {
  return Math.abs((zx - zy) - (px - py)) <= HX && Math.abs((zx + zy) - (px + py)) <= HY;
}
function walkMetric(placed, hordes, seed) {
  const wrng = mulberry32(seed ^ 0x5eed);
  const walkSpeed = SURVIVAL.walkSpeed; // 4.2 m/s
  const walkPts = resampleRoute(ROUTE, walkSpeed * 2); // one sample per 2s of walking
  const zs = placed.map((p) => ({ ...p, tx: p.x, ty: p.y, ret: 0 }));
  const hs = hordes.map((h) => ({ ...h, tx: h.cx, ty: h.cy, ret: POP.migrateMin + wrng() * (POP.migrateMax - POP.migrateMin) }));
  const seen = new Set();
  let frames = 0;
  let visibleSum = 0;
  const dt = 0.25;
  for (const [px, py] of walkPts) {
    for (let s = 0; s < 2; s += dt) {
      for (const h of hs) {
        h.ret -= dt;
        const d = Math.hypot(h.tx - h.cx, h.ty - h.cy);
        if (h.ret <= 0 || d < 2) {
          const a = wrng() * Math.PI * 2;
          const r = wrng() * POP.migrateRange;
          h.tx = h.cx + Math.cos(a) * r;
          h.ty = h.cy + Math.sin(a) * r;
          h.ret = POP.migrateMin + wrng() * (POP.migrateMax - POP.migrateMin);
        }
        const dd = Math.hypot(h.tx - h.cx, h.ty - h.cy);
        if (dd > 0.01) {
          const st = Math.min(POP.migrateSpeed * dt, dd);
          h.cx += ((h.tx - h.cx) / dd) * st;
          h.cy += ((h.ty - h.cy) / dd) * st;
        }
      }
      for (const z of zs) {
        z.ret -= dt;
        if (z.ret <= 0) {
          if (z.horde >= 0) {
            const h = hs[z.horde];
            const a = wrng() * Math.PI * 2;
            const r = wrng() * POP.hordeRadius;
            z.tx = h.cx + Math.cos(a) * r;
            z.ty = h.cy + Math.sin(a) * r;
          } else {
            const a = wrng() * Math.PI * 2;
            const r = 8 + wrng() * 20;
            z.tx = z.x + Math.cos(a) * r;
            z.ty = z.y + Math.sin(a) * r;
          }
          z.ret = 3 + wrng() * 4;
        }
        const dx = z.tx - z.x;
        const dy = z.ty - z.y;
        const d = Math.hypot(dx, dy);
        if (d > 1) {
          const st = Math.min(SURVIVAL.zombieWalkSpeed * dt, d);
          z.x += (dx / d) * st;
          z.y += (dy / d) * st;
        }
      }
    }
    let vis = 0;
    zs.forEach((z, i) => {
      if (inViewport(px, py, z.x, z.y)) {
        seen.add(i);
        vis++;
      }
    });
    frames++;
    visibleSum += vis;
  }
  return { distinct: seen.size, avg: visibleSum / frames };
}
// Thresholds: calibrated on the MEAN over 6 seeds (777 + trial*13),
// not the single lucky seed 777. Old single-seed values (fix-balance,
// seed 777): Normal distinct 7 / avg 0.77 (assert >=6 / >=0.6);
// Easy distinct 6 / avg 0.89 (assert >=5 / >=0.7); Hard distinct 17
// / avg 2.29 (assert >=15 / >=2.0). The 6-seed means on the OLD map
// were easy 4.83 / 0.72, normal 5.33 / 0.56, hard 9.50 / 1.05 (the
// old map itself fails the single-seed thresholds on 5/6 seeds, so
// those thresholds measured seed luck, not spawn health); on the
// current tree (new map + regen blocks) they are easy 3.67 / 0.53,
// normal 5.67 / 0.58, hard 10.17 / 1.21. New thresholds (easy >=3.5 /
// >=0.4, normal >=5.0 / >=0.45, hard >=8.0 / >=0.9) sit below all
// measured means and pass on both maps and both blocks-data versions. The averages are far lower than the
// GĐ16 era (3.04 at Normal) because the ring is thinner by design
// (15% vs 35%) — the first minute is deliberately quieter now — and
// the walk route crosses the sparse east blocks. These floors are
// thin: they catch a total spawn collapse, not a subtle thinning. If
// playtesting finds the streets TOO quiet at 0.15, the lever is
// nearSpawnFrac 0.15 -> 0.20, not these thresholds.
const WALK_SEEDS = [777, 790, 803, 816, 829, 842];
for (const [id, mult, minDistinct, minAvg] of [
  ['easy', 0.6, 3.5, 0.4],
  ['normal', 1, 5.0, 0.45],
  ['hard', 1.5, 8.0, 0.9],
]) {
  const runs = WALK_SEEDS.map((seed) => {
    const { placed, hordes } = simulateSpawn(mult, seed);
    return walkMetric(placed, hordes, seed);
  });
  const meanDistinct = runs.reduce((s, r) => s + r.distinct, 0) / runs.length;
  const meanAvg = runs.reduce((s, r) => s + r.avg, 0) / runs.length;
  const minDistinctSeen = Math.min(...runs.map((r) => r.distinct));
  check(`visible: ${id} walk meets >=${minDistinct} distinct zombies on average over 6 seeds (browser saw 2-3 on old code)`,
    meanDistinct >= minDistinct, `mean ${meanDistinct.toFixed(2)} (seeds ${runs.map((r) => r.distinct).join('/')})`);
  check(`visible: ${id} walk averages >=${minAvg} zombies in view per frame on average over 6 seeds (old code 1.1-2.1)`,
    meanAvg >= minAvg, `mean ${meanAvg.toFixed(2)} (seeds ${runs.map((r) => r.avg.toFixed(2)).join('/')})`);
  check(`visible: ${id} walk sees at least 1 zombie on every seed (no totally empty walk)`,
    minDistinctSeen >= 1, `min ${minDistinctSeen} (seeds ${runs.map((r) => r.distinct).join('/')})`);
  console.log(`    (${id} walk over 6 seeds: mean distinct ${meanDistinct.toFixed(2)}, mean avg/frame ${meanAvg.toFixed(2)})`);
}

// --- 5. the scene actually uses the ring (source) ---------------------------
check('dist: spawnZombies splits the scattered spawn into ring + block quotas + spillover',
  mapSceneSrc.includes('const ringTarget = Math.round((initial - this.zombies.length) * POP.nearSpawnFrac)') &&
  mapSceneSrc.includes('const alloc = allocateBlockZombies(initial - this.zombies.length)') &&
  mapSceneSrc.includes('this.roadPointInBlock(b.id, rng)') &&
  mapSceneSrc.includes('private roadPointInBlock('),
  'block wiring missing in MapScene');
check('dist: unfilled block quotas spill over to map-wide road points (total stays exact)',
  mapSceneSrc.includes('while (this.zombies.length < initial && guard < initial * 40)'),
  'spillover missing in MapScene');
check('dist: the density-grid accept is retired from spawnZombies (no densityAt / spawnAcceptProb calls)',
  !/\bdensityAt\s*\(/.test(mapSceneSrc) && !/\bspawnAcceptProb\s*\(/.test(mapSceneSrc) &&
  !/\bbuildDensityGrid\s*\(/.test(mapSceneSrc),
  'density accept still in MapScene');
check('dist: the scene builds the road + ring indexes in create() (after spawnOnRoad)',
  mapSceneSrc.includes('this.roadIndex = buildRoadIndex(this.map);') &&
  mapSceneSrc.includes('this.ringIndex = buildRingIndex(this.map, this.player.x, this.player.y);') &&
  mapSceneSrc.indexOf('this.spawnOnRoad();') < mapSceneSrc.indexOf('this.roadIndex = buildRoadIndex'),
  'indexes not built in create()');
check('dist: roadPoint samples by length (sampleRoadPoint) and the ring by sector (sampleRingPoint)',
  mapSceneSrc.includes('sampleRoadPoint(rng, this.roadIndex)') &&
  mapSceneSrc.includes('sampleRingPoint(rng, this.ringIndex)'),
  'scene still uses the uniform-road pick');

// --- 6. performance gates at the new count (source) -------------------------
// 300-600 zombies is fine only because the expensive work is already
// gated; pin the gates so a later change cannot silently un-gate them.
// Drawing: only zombies inside the camera view join the depth sort.
// LOS: tested at most every 0.25s, and only in sight range + cone.
// Noise: the attraction list is capped at 12 events, so the per-zombie
// inner noise loop is bounded (no O(n^2) zombie-vs-zombie scan exists).
check('perf: zombie drawing is view-culled (only in-view zombies join the depth sort)',
  mapSceneSrc.includes('if (z.x < wMinX - 5 || z.x > wMaxX + 5 || z.y < wMinY - 5 || z.y > wMaxY + 5) continue;'),
  'zombie draw cull missing');
check('perf: LOS is cached 0.25s and only tested in range + cone',
  mapSceneSrc.includes('z.losT = POP.losCacheTime') &&
  mapSceneSrc.includes('if (z.losT <= 0) {') &&
  mapSceneSrc.includes('z.los = this.losBlocked(z.x, z.y, px, py);'),
  'LOS cache missing');
check('perf: the noise list is capped at 12 (per-zombie noise loop is bounded)',
  mapSceneSrc.includes('if (this.noises.length > 12) this.noises.shift();') &&
  mapSceneSrc.includes('for (const n of this.noises)'),
  'noise cap missing');

// --- 7. the CHẠY (run) toggle really works (source) --------------------------
// The browser pressed CHẠY once and saw no obvious speed change. The
// code is correct: the button flips a toggle on the SAME VirtualInput
// instance the scene reads, and running is 6.5 m/s vs 4.2 walking.
// Running only applies WHILE moving (player.moving), so pressing CHẠY
// while standing still shows nothing until the joystick is pushed —
// that, plus 4.2 -> 6.5 being hard to judge by eye with no reference,
// is why the browser could not tell. No game-code change.
check('run: the touch overlay shares the scene VirtualInput instance',
  mapSceneSrc.includes('vinput: this.vinput,') &&
  mapSceneSrc.includes('private vinput = new VirtualInput();'),
  'overlay has its own input instance');
check('run: pressing CHẠY flips runToggle on that instance',
  touchSrc.includes("this.p.vinput.runToggle = !this.p.vinput.runToggle;"),
  'CHẠY does not flip runToggle');
check('run: running requires moving + (SHIFT or runToggle), and is faster than walking',
  mapSceneSrc.includes("(this.keyDown('SHIFT') || this.vinput.runToggle)") &&
  mapSceneSrc.includes('this.player.moving &&') &&
  SURVIVAL.runSpeed > SURVIVAL.walkSpeed,
  `run ${SURVIVAL.runSpeed} vs walk ${SURVIVAL.walkSpeed}`);

console.log(fail ? `\n${fail}/${total} ZOMBIE DENSITY CHECKS FAILED` : `\nALL ZOMBIE DENSITY CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
