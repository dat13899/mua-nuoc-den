import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ3 logic self-check (node, no browser): bundles src/zombies.ts,
// src/survival.ts and src/iso.ts with esbuild and asserts the pure
// helpers + tuning math. Run: node scripts/check_phase3.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase3-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  SURVIVAL,
  ZOMBIE_TYPES, ZOMBIE_SIGHT_NIGHT_M, rollZombieType, chaseSpeedOf, walkSpeedOf, sightRangeOf,
  segmentsIntersect, segmentIntersectsPoly, segmentBlockedByPolys, segmentBlockedByWalls,
  canSee, inSightCone, canHear, canSmell,
  NOISE_RADIUS, noiseHeard,
  POP, DENSITY_CELL, hordeCenterCandidates, pickHordeCenters, buildDensityGrid, densityAt, spawnAcceptProb,
  nextHordeTarget, driftTowards, respawnBatch, pickRespawnPoint,
  insideAnyBuilding, insideAnyWater, nearestRoadPoint,
  mulberry32, pointInPoly,
} = M;

// --- type table: shambler == GĐ1 numbers -------------------------------------
const sh = ZOMBIE_TYPES.shambler;
check('shambler hp 50 / walk 1.0 / chase 2.2 (GĐ1 kept)',
  sh.hp === 50 && sh.walkSpeed === 1.0 && sh.chaseSpeed === 2.2, `${sh.hp}/${sh.walkSpeed}/${sh.chaseSpeed}`);
check('shambler bite 10 dmg / 1.2s / 1.2m (GĐ1 kept)',
  sh.attackDamage === 10 && sh.attackCooldown === 1.2 && sh.attackRange === 1.2, '');
check('shambler sight 25 day / 20 night, cone 120deg, rear 4m (fix-vision-night B4: night 30 -> 20)',
  sh.sightDay === 25 && sh.sightNight === 20 && sh.sightConeCos === 0.5 && sh.rearSight === 4, '');
check('shambler hear 8 walk / 20 run, smell 5m (GĐ1 kept)',
  sh.hearWalk === 8 && sh.hearRun === 20 && sh.smell === 5, '');
check('shambler SURVIVAL fields still match the type table (except night sight, rebalanced by fix-vision-night B4)',
  SURVIVAL.zombieHp === sh.hp && SURVIVAL.zombieWalkSpeed === sh.walkSpeed &&
  SURVIVAL.zombieChaseSpeed === sh.chaseSpeed && SURVIVAL.zombieSight === sh.sightDay, '');
check('zombie night sight lives in ZOMBIE_SIGHT_NIGHT_M = 20, NOT SURVIVAL (SURVIVAL.zombieSightNight stays 30, pinned)',
  ZOMBIE_SIGHT_NIGHT_M === 20 && sh.sightNight === ZOMBIE_SIGHT_NIGHT_M && SURVIVAL.zombieSightNight === 30, '');

// --- runner / crawler ---------------------------------------------------------
const ru = ZOMBIE_TYPES.runner;
const cr = ZOMBIE_TYPES.crawler;
check('runner chase 4.5: catches a walker (4.2) but not a runner (6.5)',
  ru.chaseSpeed > SURVIVAL.walkSpeed && ru.chaseSpeed < SURVIVAL.runSpeed, ru.chaseSpeed);
check('runner night chase 4.5*1.18 = 5.31 < player run 6.5',
  approx(chaseSpeedOf('runner', true), 5.31, 0.01) && chaseSpeedOf('runner', true) < SURVIVAL.runSpeed,
  chaseSpeedOf('runner', true));
check('runner keener senses: sight 30/23 > shambler 25/20, dmg 12 > 10 (fix-vision-night B4: runner night 35 -> 23)',
  ru.sightDay === 30 && ru.sightNight === 23 && ru.attackDamage === 12, '');
check('runner wanders slowly (1.2) — only the chase is fast',
  ru.walkSpeed === 1.2 && walkSpeedOf('runner', false) === 1.2, ru.walkSpeed);
check('crawler chase 0.6: can never catch a walking player',
  cr.chaseSpeed === 0.6 && cr.chaseSpeed < SURVIVAL.walkSpeed, cr.chaseSpeed);
check('crawler weaker (hp 40, dmg 8) and shorter-sighted (15/20, 90deg cone)',
  cr.hp === 40 && cr.attackDamage === 8 && cr.sightDay === 15 && cr.sightNight === 20 && cr.sightConeCos === 0.7, '');
check('walkSpeedOf applies the night multiplier (shambler 1.0 -> 1.18)',
  approx(walkSpeedOf('shambler', true), 1.18, 0.01), walkSpeedOf('shambler', true));
check('sightRangeOf: shambler 25 day / 20 night (fix-vision-night B4)',
  sightRangeOf('shambler', false) === 25 && sightRangeOf('shambler', true) === 20, '');

// --- spawn distribution --------------------------------------------------------
check('spawn weights sum to 1.0 (day and night)',
  approx(sh.spawnWeightDay + ru.spawnWeightDay + cr.spawnWeightDay, 1) &&
  approx(sh.spawnWeightNight + ru.spawnWeightNight + cr.spawnWeightNight, 1), '');
check('runner 5% day / 8% night, crawler 8% both',
  ru.spawnWeightDay === 0.05 && ru.spawnWeightNight === 0.08 &&
  cr.spawnWeightDay === 0.08 && cr.spawnWeightNight === 0.08, '');
const dist = (night, n = 4000) => {
  const rng = mulberry32(night ? 777 : 123);
  const c = { shambler: 0, runner: 0, crawler: 0 };
  for (let i = 0; i < n; i++) c[rollZombieType(rng, night)]++;
  return { shambler: c.shambler / n, runner: c.runner / n, crawler: c.crawler / n };
};
const dd = dist(false);
const dn = dist(true);
check('day distribution ~87/5/8 (4000 rolls)',
  dd.shambler > 0.84 && dd.shambler < 0.90 && dd.runner > 0.03 && dd.runner < 0.08 &&
  dd.crawler > 0.05 && dd.crawler < 0.12, JSON.stringify(dd));
check('night: runners more common than by day, shamblers still dominant',
  dn.runner > dd.runner && dn.runner > 0.05 && dn.runner < 0.12 && dn.shambler > 0.8, JSON.stringify(dn));

// --- LOS geometry ---------------------------------------------------------------
check('segmentsIntersect: crossing X -> true',
  segmentsIntersect(0, 0, 10, 0, 5, -5, 5, 5) === true, '');
check('segmentsIntersect: parallel -> false',
  segmentsIntersect(0, 0, 10, 0, 0, 1, 10, 1) === false, '');
check('segmentsIntersect: touching at an endpoint -> true',
  segmentsIntersect(0, 0, 10, 0, 10, 0, 10, 10) === true, '');
check('segmentsIntersect: T-junction (endpoint on segment) -> true',
  segmentsIntersect(0, 0, 10, 0, 5, 0, 5, 5) === true, '');
check('segmentsIntersect: collinear overlap -> true',
  segmentsIntersect(0, 0, 10, 0, 5, 0, 15, 0) === true, '');
check('segmentsIntersect: disjoint -> false',
  segmentsIntersect(0, 0, 2, 0, 5, 5, 6, 6) === false, '');
const rect = [[0, 0], [10, 0], [10, 10], [0, 10]];
check('segmentIntersectsPoly: through the house -> true',
  segmentIntersectsPoly(-5, 5, 15, 5, rect) === true, '');
check('segmentIntersectsPoly: outside -> false',
  segmentIntersectsPoly(20, 20, 30, 30, rect) === false, '');
check('segmentIntersectsPoly: starts inside, exits -> true',
  segmentIntersectsPoly(5, 5, 15, 5, rect) === true, '');
check('segmentIntersectsPoly: fully inside -> false (no edge crossed)',
  segmentIntersectsPoly(2, 2, 8, 8, rect) === false, '');
check('segmentBlockedByPolys: through the house -> blocked',
  segmentBlockedByPolys(-5, 5, 15, 5, [rect]) === true, '');
check('segmentBlockedByPolys: open field -> clear',
  segmentBlockedByPolys(-5, -5, -5, 15, [rect]) === false, '');
check('segmentBlockedByPolys: endpoint inside the house -> blocked',
  segmentBlockedByPolys(5, 5, 20, 5, [rect]) === true, '');
check('segmentBlockedByPolys: both endpoints inside -> blocked',
  segmentBlockedByPolys(2, 2, 8, 8, [rect]) === true, '');
const walls = [[5, 0, 5, 4], [5, 6, 5, 10]]; // divider with a 4-6 doorway gap
check('segmentBlockedByWalls: through the wall -> blocked',
  segmentBlockedByWalls(0, 2, 10, 2, walls) === true, '');
check('segmentBlockedByWalls: through the doorway gap -> clear',
  segmentBlockedByWalls(0, 5, 10, 5, walls) === false, '');
check('segmentBlockedByWalls: through the upper wall -> blocked',
  segmentBlockedByWalls(0, 8, 10, 8, walls) === true, '');

// --- senses ----------------------------------------------------------------------
check('canSee: in front at 20m, clear -> true',
  canSee('shambler', false, 20, true, false) === true, '');
check('canSee: behind at 20m -> false (outside the 120deg cone)',
  canSee('shambler', false, 20, false, false) === false, '');
check('canSee: behind at 3m -> true (rear sight 4m)',
  canSee('shambler', false, 3, false, false) === true, '');
check('canSee: behind at 5m -> false (beyond rear sight)',
  canSee('shambler', false, 5, false, false) === false, '');
check('canSee: in front at 26m day -> false (beyond 25m sight)',
  canSee('shambler', false, 26, true, false) === false, '');
check('canSee: in front at 18m night -> true (20m night sight, fix-vision-night B4)',
  canSee('shambler', true, 18, true, false) === true, '');
check('canSee: in front at 22m night -> false (beyond 20m night sight)',
  canSee('shambler', true, 22, true, false) === false, '');
check('canSee: blocked by a building -> false',
  canSee('shambler', false, 10, true, true) === false, '');
check('inSightCone: straight ahead true, behind false, 45deg true, 90deg false',
  inSightCone(1, 0, 1, 0, 'shambler') === true &&
  inSightCone(-1, 0, 1, 0, 'shambler') === false &&
  inSightCone(1, 1, 1, 0, 'shambler') === true &&
  inSightCone(0, 1, 1, 0, 'shambler') === false, '');
check('canHear: walking 7m true / 9m false, running 15m true / 21m false, still false',
  canHear('shambler', 7, true, false) === true &&
  canHear('shambler', 9, true, false) === false &&
  canHear('shambler', 15, true, true) === true &&
  canHear('shambler', 21, true, true) === false &&
  canHear('shambler', 2, false, false) === false, '');
check('canSmell: 4m true / 6m false; bleeding extends to 10m true / 13m false',
  canSmell('shambler', 4, false) === true &&
  canSmell('shambler', 6, false) === false &&
  canSmell('shambler', 10, true) === true &&
  canSmell('shambler', 13, true) === false, '');

// --- noise ------------------------------------------------------------------------
check('noise radii: swing 8 / door 15 / gunshot 60',
  NOISE_RADIUS.swing === 8 && NOISE_RADIUS.door === 15 && NOISE_RADIUS.gunshot === 60, '');
check('noiseHeard: swing 7m yes / 9m no; door 14m yes; gunshot 59m yes / 61m no',
  noiseHeard(7, 'swing') === true && noiseHeard(9, 'swing') === false &&
  noiseHeard(14, 'door') === true && noiseHeard(59, 'gunshot') === true &&
  noiseHeard(61, 'gunshot') === false, '');

// --- population constants ----------------------------------------------------------
check('POP: initial 200 = SURVIVAL.zombieCount, cap 400 > initial',
  POP.initial === SURVIVAL.zombieCount && POP.initial === 200 && POP.cap === 400, `${POP.initial}/${POP.cap}`);
check('POP: 10 hordes x 2-3 = 20-30 zombies, fits the initial 200',
  POP.hordeCount * POP.hordeMin >= 20 && POP.hordeCount * POP.hordeMax <= POP.initial, '');
check('POP: migrate 60-120s, drift 0.5 m/s, range 250m, lose sight 3s, look 2.5s',
  POP.migrateMin === 60 && POP.migrateMax === 120 && POP.migrateSpeed === 0.5 &&
  POP.migrateRange === 250 && POP.loseSightAfter === 3 && POP.investigateLook === 2.5, '');

// --- migration helpers --------------------------------------------------------------
const moved = driftTowards(0, 0, 10, 0, 1, 3);
check('driftTowards: 1 m/s for 3s -> (3, 0)', approx(moved.x, 3) && approx(moved.y, 0), JSON.stringify(moved));
const arrived = driftTowards(0, 0, 2, 0, 1, 20);
check('driftTowards: never overshoots the target', approx(arrived.x, 2) && approx(arrived.y, 0), JSON.stringify(arrived));
check('driftTowards: already there -> stays', JSON.stringify(driftTowards(5, 5, 5, 5, 1, 1)) === '{"x":5,"y":5}', '');
const tgt = nextHordeTarget(mulberry32(9), 0, 0, [
  { x: 100, y: 0, weight: 1 },
  { x: 0, y: 200, weight: 1 },
  { x: 1000, y: 1000, weight: 5 },
]);
check('nextHordeTarget: picks a candidate within 250m (not the far one)',
  Math.hypot(tgt.x, tgt.y) < 250, JSON.stringify(tgt));
const tgt2 = nextHordeTarget(mulberry32(9), 0, 0, [{ x: 1000, y: 1000, weight: 5 }]);
check('nextHordeTarget: no candidate nearby -> random point within 150m',
  Math.hypot(tgt2.x, tgt2.y) < 150, JSON.stringify(tgt2));

// --- respawn ---------------------------------------------------------------------------
check('respawnBatch: 0 at cap, 1 near cap, 2 when below 25% of cap',
  respawnBatch(400) === 0 && respawnBatch(399) === 1 && respawnBatch(399, 400) === 1 &&
  respawnBatch(99) === 2 && respawnBatch(100) === 1, `${respawnBatch(400)}/${respawnBatch(399)}/${respawnBatch(99)}`);
const inViewHalf = (x, y) => x > 0; // right half is "in view"
const rp = pickRespawnPoint(mulberry32(3), [{ x: 100, y: 0 }, { x: -100, y: 0 }, { x: 30, y: 0 }], 0, 0, inViewHalf);
check('pickRespawnPoint: picks the only valid point (far + out of view)',
  rp !== null && rp.x === -100 && rp.y === 0, JSON.stringify(rp));
check('pickRespawnPoint: null when nothing qualifies',
  pickRespawnPoint(mulberry32(3), [{ x: 100, y: 0 }, { x: 30, y: 0 }], 0, 0, inViewHalf) === null, '');
check('pickRespawnPoint: respects the 60m minimum (59m is too close)',
  pickRespawnPoint(mulberry32(3), [{ x: -59, y: 0 }], 0, 0, () => false) === null, '');

// --- real map: hordes, density, walkability ----------------------------------------------
const realMap = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const centres = pickHordeCenters(realMap, mulberry32(42));
check('real map: 10 horde centres', centres.length === 10, centres.length);
let spreadOk = true;
for (let i = 0; i < centres.length; i++) {
  for (let j = i + 1; j < centres.length; j++) {
    if (Math.hypot(centres[i].x - centres[j].x, centres[i].y - centres[j].y) < 55) spreadOk = false;
  }
}
check('real map: horde centres spread apart (>=55m)', spreadOk, '');
let centresOk = true;
for (const c of centres) {
  if (insideAnyBuilding(realMap, c.x, c.y)) centresOk = false;
  if (insideAnyWater(realMap, c.x, c.y)) centresOk = false;
}
check('real map: horde centres are outdoors (not in a building or the lake)', centresOk, '');
const busyPts = [];
for (const p of realMap.pois) {
  if (['supermarket', 'restaurant', 'cafe', 'fast_food', 'food_court', 'school', 'marketplace', 'cinema', 'hospital', 'police', 'bank', 'convenience', 'clothes', 'fuel'].includes(p.kind)) busyPts.push(p);
}
for (const b of realMap.buildings) {
  if (b.cat === 'commercial' || b.cat === 'school') {
    let cx = 0;
    let cy = 0;
    for (const [x, y] of b.poly) {
      cx += x;
      cy += y;
    }
    busyPts.push({ x: cx / b.poly.length, y: cy / b.poly.length });
  }
}
let nearBusy = true;
for (const c of centres) {
  const d = Math.min(...busyPts.map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
  if (d > 80) nearBusy = false;
}
check('real map: every horde centre is near a busy place (<=80m)', nearBusy, '');
const grid = buildDensityGrid(realMap);
check('real map: density grid has cells', grid.size > 100, grid.size);
const comD = [];
const houseD = [];
for (const b of realMap.buildings) {
  let cx = 0;
  let cy = 0;
  for (const [x, y] of b.poly) {
    cx += x;
    cy += y;
  }
  const d = densityAt(grid, DENSITY_CELL, cx / b.poly.length, cy / b.poly.length);
  if (b.cat === 'commercial') comD.push(d);
  else if (b.cat === 'house') houseD.push(d);
}
const avg = (a) => a.reduce((s, v) => s + v, 0) / a.length;
check('real map: commercial areas denser than residential (avg)',
  avg(comD) > avg(houseD), `${avg(comD).toFixed(2)} vs ${avg(houseD).toFixed(2)}`);
check('densityAt: unknown cell = 0', densityAt(grid, DENSITY_CELL, 99999, 99999) === 0, '');
check('spawnAcceptProb: busy cell ~1, empty cell 0.15 floor, never >1',
  approx(spawnAcceptProb(12), 1) && approx(spawnAcceptProb(0), 0.15) && spawnAcceptProb(100) <= 1, '');
check('nearestRoadPoint: a point inside a building maps onto a road',
  (() => {
    const b = realMap.buildings[0];
    let cx = 0;
    let cy = 0;
    for (const [x, y] of b.poly) {
      cx += x;
      cy += y;
    }
    cx /= b.poly.length;
    cy /= b.poly.length;
    if (!insideAnyBuilding(realMap, cx, cy)) return true; // centroid already outdoors
    const p = nearestRoadPoint(realMap, cx, cy);
    return !insideAnyBuilding(realMap, p.x, p.y) && Math.hypot(p.x - cx, p.y - cy) < 100;
  })(), '');
check('hordeCenterCandidates: all candidates outdoors after nudging',
  hordeCenterCandidates(realMap).every((c) => !insideAnyBuilding(realMap, c.x, c.y) && !insideAnyWater(realMap, c.x, c.y)), '');

unlinkSync(out);
console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
