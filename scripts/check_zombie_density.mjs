// zombie-density self-check (node, no browser): Zomboid town density.
// The user asked why the game has so few zombies vs real Zomboid.
// Old numbers were an early-prototype choice (40 start / cap 80 on a
// 1.5x1.5km map with 1,970 buildings — ~1 zombie per 25 buildings;
// the browser kept confirming it: "no zombies in the spawn viewport,
// only 1 on the west road").
// New numbers (Normal): 200 at spawn, cap 400 (Easy 120/240, Hard
// 300/600 via the existing difficulty multipliers). A quarter of the
// scattered zombies land in the first-minute ring (60-300m from spawn)
// so the player meets zombies almost immediately, while spawn itself
// stays clear (>=60m, the existing respawn rule). Hordes stay part of
// the initial count (never extra beyond it); respawn still refills
// toward the (difficulty-scaled) cap; the HUD shows the scaled cap.
// Run: node scripts/check_zombie_density.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = '/tmp/zombie-density-bundle.mjs';
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(out);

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
  buildDensityGrid, densityAt, spawnAcceptProb, DENSITY_CELL,
  pickHordeCenters, insideAnyBuilding, insideAnyWater, respawnBatch,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const zombiesSrc = readFileSync('src/zombies.ts', 'utf8');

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
check('numbers: ring constants (25% of scattered, 60-300m)',
  POP.nearSpawnFrac === 0.25 && POP.nearSpawnRadius === 300 && POP.spawnMinPlayerDist === 60,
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

// --- 4. distribution: mirror of MapScene.spawnZombies ----------------------
// Spawn = the road point closest to the map centre (same as spawnOnRoad).
// roadPoint mirror: uniform road, uniform segment, uniform t; rejects
// <60m from spawn and points inside a building/water (the scene also
// rejects blocked tiles — a small effect on roads, ignored here).
// roadPointNearSpawn mirror: rejection sampling on roadPoint, <=300m.
// The scattered loop mirrors the scene exactly, including the ring
// bias (25% near-spawn, skipping the density accept) and the guard.
let spawn = { x: 0, y: 0, d: Infinity };
for (const r of map.roads) for (const [x, y] of r.pts) {
  const d = x * x + y * y;
  if (d < spawn.d) spawn = { x, y, d };
}
const grid = buildDensityGrid(map);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function roadPoint(rng) {
  for (let t = 0; t < 40; t++) {
    const r = map.roads[Math.floor(rng() * map.roads.length)];
    const seg = Math.floor(rng() * (r.pts.length - 1));
    const u = rng();
    const x = r.pts[seg][0] + (r.pts[seg + 1][0] - r.pts[seg][0]) * u;
    const y = r.pts[seg][1] + (r.pts[seg + 1][1] - r.pts[seg][1]) * u;
    if (Math.hypot(x - spawn.x, y - spawn.y) < POP.spawnMinPlayerDist) continue;
    if (insideAnyBuilding(map, x, y) || insideAnyWater(map, x, y)) continue;
    return { x, y };
  }
  return null;
}
function roadPointNearSpawn(rng) {
  for (let i = 0; i < 40; i++) {
    const p = roadPoint(rng);
    if (!p) continue;
    if (Math.hypot(p.x - spawn.x, p.y - spawn.y) <= POP.nearSpawnRadius) return p;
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
  for (const c of pickHordeCenters(map, rng)) {
    const n = zombieCountScaled(POP.hordeMin + Math.floor(rng() * (POP.hordeMax - POP.hordeMin + 1)), mult);
    for (let i = 0; i < n; i++) {
      const p = pointNear(c.x, c.y, POP.hordeRadius, rng) ?? roadPoint(rng);
      if (p) placed.push(p);
    }
  }
  let guard = 0;
  while (placed.length < initial && guard < initial * 40) {
    guard++;
    const near = rng() < POP.nearSpawnFrac;
    const p = near ? roadPointNearSpawn(rng) : roadPoint(rng);
    if (!p) continue;
    if (!near) {
      const d = densityAt(grid, DENSITY_CELL, p.x, p.y);
      if (rng() > spawnAcceptProb(d)) continue;
    }
    placed.push(p);
  }
  return placed;
}
// Thresholds measured over 4 seeds/difficulty (min observed, with margin):
// Normal within-250m 28-42 (assert >=20), cells 101-115 (assert >=80);
// Easy within-250m 16-25 (assert >=12), cells 76-85 (assert >=60);
// Hard within-250m 41-61 (assert >=30), cells 124-142 (assert >=100).
// Without the ring the old 200-count sim gave only 6-10 within 250m.
for (const [id, mult, min250, minCells] of [
  ['easy', 0.6, 12, 60],
  ['normal', 1, 20, 80],
  ['hard', 1.5, 30, 100],
]) {
  const initial = zombieCountScaled(POP.initial, mult);
  for (let trial = 0; trial < 3; trial++) {
    const placed = simulateSpawn(mult, 777 + trial * 13);
    const within = (r) => placed.filter((p) => Math.hypot(p.x - spawn.x, p.y - spawn.y) <= r).length;
    const cells = new Set(placed.map((p) => `${Math.floor(p.x / 100)},${Math.floor(p.y / 100)}`));
    const nearest = Math.min(...placed.map((p) => Math.hypot(p.x - spawn.x, p.y - spawn.y)));
    check(`dist: ${id} trial ${trial} places exactly the initial count (${initial})`,
      placed.length === initial, placed.length);
    check(`dist: ${id} trial ${trial} spawn stays clear (0 within 60m, nearest ${nearest.toFixed(0)}m)`,
      within(60) === 0 && nearest >= 60, `within60=${within(60)} nearest=${nearest.toFixed(0)}`);
    check(`dist: ${id} trial ${trial} first minute is dense (>=${min250} within 250m)`,
      within(250) >= min250, within(250));
    check(`dist: ${id} trial ${trial} spread across the map (>=${minCells} distinct 100m cells)`,
      cells.size >= minCells, cells.size);
  }
}
{
  // The ring itself: at Normal, >=40 zombies sit 60-300m from spawn
  // (measured 56-62 over 4 seeds) — the first-minute density comes
  // from the ring, not from a lucky density draw.
  const placed = simulateSpawn(1, 999);
  const inRing = placed.filter((p) => {
    const d = Math.hypot(p.x - spawn.x, p.y - spawn.y);
    return d >= 60 && d <= 300;
  }).length;
  check('dist: the near-spawn ring holds >=40 zombies at Normal', inRing >= 40, inRing);
}

// --- 5. the scene actually uses the ring (source) ---------------------------
check('dist: spawnZombies uses the ring (nearSpawnFrac + roadPointNearSpawn)',
  mapSceneSrc.includes('rng() < POP.nearSpawnFrac') &&
  mapSceneSrc.includes('this.roadPointNearSpawn(rng)') &&
  mapSceneSrc.includes('private roadPointNearSpawn('),
  'ring wiring missing in MapScene');
check('dist: ring placements skip the density accept (the ring IS the boost)',
  mapSceneSrc.includes('if (!near) {'),
  'ring still density-gated');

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

console.log(fail ? `\n${fail}/${total} ZOMBIE DENSITY CHECKS FAILED` : `\nALL ZOMBIE DENSITY CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
