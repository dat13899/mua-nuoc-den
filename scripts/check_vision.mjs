import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// fix-vision-night check (node, no browser): A8 removes the player
// 110-degree vision cone (vanilla sees 360°; darkness only fades with
// distance) and B4 rebalances night sight (player 12 -> 19m, zombie
// 30 -> 20m). Run: node scripts/check_vision.mjs
// Fail-on-old: this check FAILS on master 63694bf (cone still there,
// night ranges 12m / 30m).
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'vision-bundle.mjs');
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
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  VISION_DAY_RANGE_M,
  VISION_NIGHT_RANGE_M,
  effectiveVisionRange,
  isPointInVisionRange,
  canPlayerSeePoint,
  castVisionPolygon,
  markExploredAround,
  collectDynamicLights,
  darknessAfterLights,
  fovShroudAlpha,
  buildFovShadowQuads,
  buildShadowRingQuads,
  buildClippedLightBeam,
  ZOMBIE_TYPES,
  ZOMBIE_SIGHT_NIGHT_M,
  sightRangeOf,
  canHear,
  canSmell,
  inSightCone,
  SURVIVAL,
} = M;

const visionSrc = readFileSync('src/vision.ts', 'utf8');
const lightingSrc = readFileSync('src/zomboidLighting.ts', 'utf8');
const sceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const zombiesSrc = readFileSync('src/zombies.ts', 'utf8');

// --- A8: the player FOV cone is GONE -----------------------------------------
check('A8 cone removed: no VISION_FOV_DEG / VISION_HALF_* / VISION_REAR_RADIUS_M export',
  M.VISION_FOV_DEG === undefined && M.VISION_HALF_RAD === undefined &&
  M.VISION_HALF_COS === undefined && M.VISION_REAR_RADIUS_M === undefined &&
  M.isPointInVisionCone === undefined, '');
check('A8 cone removed: no cone constant left in src/vision.ts',
  !visionSrc.includes('VISION_FOV_DEG') && !visionSrc.includes('VISION_HALF_COS') &&
  !visionSrc.includes('VISION_REAR_RADIUS_M') && !visionSrc.includes('isPointInVisionCone('), '');

// Fail-on-old: on master 63694bf the cone is still there and
// isPointInVisionRange does not exist — stop here with a clear
// failure instead of crashing on the missing function.
if (typeof isPointInVisionRange !== 'function') {
  console.log('\nOLD CODE: isPointInVisionRange is missing (player cone still present) — remaining vision checks cannot run');
  console.log(`\n${fail} VISION CHECK(S) FAILED (of ${total})`);
  process.exit(1);
}

// --- A8: 360-degree player vision ---------------------------------------------
check('A8 360deg: zombie 6m BEHIND the player is visible (was hidden by the cone)',
  isPointInVisionRange(0, 0, 1, 0, -6, 0, 20) === true, '');
check('A8 360deg: zombie 18m behind AND 18m to the side are visible',
  isPointInVisionRange(0, 0, 1, 0, -18, 0, 20) === true &&
  isPointInVisionRange(0, 0, 1, 0, 0, 18, 20) === true, '');
check('A8 range still gates: 21m in any direction is NOT visible',
  isPointInVisionRange(0, 0, 1, 0, -21, 0, 20) === false &&
  isPointInVisionRange(0, 0, 1, 0, 0, 21, 20) === false &&
  isPointInVisionRange(0, 0, 1, 0, 21, 0, 20) === false, '');
check('A8 facing is irrelevant now: same result facing east or west',
  isPointInVisionRange(0, 0, -1, 0, -10, 0, 20) === isPointInVisionRange(0, 0, 1, 0, -10, 0, 20), '');
const wall = [{ x1: 5, y1: -5, x2: 5, y2: 5 }];
check('A8 walls still block: zombie behind a wall is NOT visible even in front',
  canPlayerSeePoint(0, 0, 1, 0, 10, 0, 20, wall) === false &&
  canPlayerSeePoint(0, 0, 1, 0, 3, 0, 20, wall) === true, '');
check('A8 walls still block BEHIND the player too (LOS is direction-free)',
  canPlayerSeePoint(0, 0, 1, 0, -10, 0, 20, [{ x1: -5, y1: -5, x2: -5, y2: 5 }]) === false &&
  canPlayerSeePoint(0, 0, 1, 0, -3, 0, 20, [{ x1: -5, y1: -5, x2: -5, y2: 5 }]) === true, '');

// --- A8: visibility polygon is a full 360deg circle, wall-clipped -------------
const poly = castVisionPolygon(0, 0, 1, 0, 20, wall, 32);
check('A8 polygon: 360deg circle — reaches ~20m in ALL four directions (east clipped by wall)',
  Math.abs(poly[0].x - 5) < 0.05 && // east: clipped at wall x=5
  Math.abs(poly[8].y - 20) < 0.05 && // north (angle PI/2)
  Math.abs(poly[16].x + 20) < 0.05 && // west (angle PI)
  Math.abs(poly[24].y + 20) < 0.05, // south (angle 3PI/2)
  `${poly[0].x.toFixed(1)}/${poly[8].y.toFixed(1)}/${poly[16].x.toFixed(1)}/${poly[24].y.toFixed(1)}`);
check('A8 polygon: ray count + 1 points, closed (first == last)',
  poly.length === 33 && Math.abs(poly[0].x - poly[32].x) < 1e-9 && Math.abs(poly[0].y - poly[32].y) < 1e-9, poly.length);

// --- A8: fog of war reveals 360deg, walls still block --------------------------
const explored = new Set();
markExploredAround(explored, 0, 0, 1, 0, 16, wall);
check('A8 fog of war: cells behind the player are explored (360deg)',
  explored.has('-4,0') && explored.has('0,-2') && explored.has('0,2'), ''); // (-8,0)/(0,-4)/(0,4) -> keys divide by 2m cells
check('A8 fog of war: cells behind the wall stay unexplored',
  !explored.has('4,0') && !explored.has('6,0'), '');

// --- A8: distance-graded shroud (no cone edge any more) -----------------------
const dayA = fovShroudAlpha(12, 'clear', false, 6, 18.5);
const nightA = fovShroudAlpha(23, 'clear', true, 6, 18.5);
check('A8 shroud: base alpha unchanged (day ~0.28 < night, capped <= 0.62)',
  dayA >= 0.22 && dayA < nightA && nightA <= 0.62, JSON.stringify({ dayA, nightA }));
const ringIn = castVisionPolygon(0, 0, 1, 0, 11, [], 24);
const ringOut = castVisionPolygon(0, 0, 1, 0, 16, [], 24);
const ring = buildShadowRingQuads(ringIn, ringOut);
check('A8 shroud ring: one quad per edge, inner verts at 11m / outer at 16m (graded bands)',
  ring.length === 25 &&
  ring.every((q) => Math.abs(Math.hypot(q[0].x, q[0].y) - 11) < 0.01 && Math.abs(Math.hypot(q[1].x, q[1].y) - 16) < 0.01), ring.length);
check('A8 shroud ring: wall-clipped rings follow the wall (no light leak past it)',
  (() => {
    const wIn = castVisionPolygon(0, 0, 1, 0, 11, [{ x1: 8, y1: -10, x2: 8, y2: 10 }], 24);
    const wOut = castVisionPolygon(0, 0, 1, 0, 16, [{ x1: 8, y1: -10, x2: 8, y2: 10 }], 24);
    const wRing = buildShadowRingQuads(wIn, wOut);
    return wRing.length === 25 && wRing.every((q) => q[0].x <= 8.01 && q[1].x <= 8.01);
  })(), '');
check('A8 shroud wiring: MapScene draws graded rings + outer band, no cone polygon',
  sceneSrc.includes('buildShadowRingQuads(') &&
  sceneSrc.includes('buildFovShadowQuads(') &&
  sceneSrc.includes('shroudA * 0.3') && sceneSrc.includes('shroudA * 0.6') &&
  !sceneSrc.includes('VISION_FOV_DEG'), '');
check('A8 shroud: zomboidLighting exports the ring builder',
  typeof buildShadowRingQuads === 'function' && lightingSrc.includes('buildShadowRingQuads'), '');

// --- A8 edge case: flashlight is still its own directional cone ---------------
check('A8 flashlight: beam cone constants + wall-clipped beam untouched',
  M.FLASHLIGHT_HALF_COS !== undefined && M.FLASHLIGHT_CONE_RANGE_M === 24 &&
  (() => {
    const beam = buildClippedLightBeam(0, 0, 1, 0, 18, 0.35, [{ x1: 6, y1: -10, x2: 6, y2: 10 }], 10);
    return beam.length === 12 && beam.every((p) => p.x <= 6.01);
  })(), '');
check('A8 flashlight: darkness cut still works inside the beam, not behind the player',
  (() => {
    const lights = collectDynamicLights({
      px: 0, py: 0, faceX: 1, faceY: 0,
      flashlightOn: true, torchOn: false, cars: [], campfires: [],
      firePools: [], poles: [], hour: 23, gridPowerOn: false, activeGenerators: [],
    });
    return lights.length === 1 && lights[0].kind === 'flashlight' &&
      darknessAfterLights(8, 0, 0.6, lights) < 0.25 && // inside beam: lit
      darknessAfterLights(-8, 0, 0.6, lights) === 0.6; // behind player: beam does NOT reach
  })(), '');

// --- B4: player night sight 12 -> 19m, day unchanged ---------------------------
check('B4 player night sight: 19m (was 12m)',
  VISION_NIGHT_RANGE_M === 19 && effectiveVisionRange(23, 'clear', false, false, false, false) === 19,
  `${VISION_NIGHT_RANGE_M}/${effectiveVisionRange(23, 'clear', false, false, false, false)}`);
check('B4 player day sight unchanged: 38m',
  VISION_DAY_RANGE_M === 38 && effectiveVisionRange(12, 'clear', false, false, false, false) === 38, '');
check('B4 player night sight still beats the walk: flashlight extends it further',
  effectiveVisionRange(23, 'clear', false, false, true, false) > 19 + 10, '');

// --- B4: zombie night sight 30 -> 20m, day unchanged ---------------------------
check('B4 zombie night sight: shambler 20m (was 30m), runner 23m (was 35m), crawler 20m (unchanged)',
  ZOMBIE_TYPES.shambler.sightNight === 20 && ZOMBIE_TYPES.runner.sightNight === 23 &&
  ZOMBIE_TYPES.crawler.sightNight === 20 && ZOMBIE_SIGHT_NIGHT_M === 20,
  `${ZOMBIE_TYPES.shambler.sightNight}/${ZOMBIE_TYPES.runner.sightNight}/${ZOMBIE_TYPES.crawler.sightNight}`);
check('B4 zombie day sight unchanged: shambler 25 / runner 30 / crawler 15',
  ZOMBIE_TYPES.shambler.sightDay === 25 && ZOMBIE_TYPES.runner.sightDay === 30 &&
  ZOMBIE_TYPES.crawler.sightDay === 15, '');
check('B4 zombie night sight no longer out-ranges the player much: shambler 20 vs player 19',
  sightRangeOf('shambler', true) === 20 && sightRangeOf('shambler', true) - VISION_NIGHT_RANGE_M === 1, '');
check('B4 zombie night sight: sightRangeOf matches the table, day and night',
  sightRangeOf('runner', true) === 23 && sightRangeOf('runner', false) === 30 &&
  sightRangeOf('crawler', true) === 20 && sightRangeOf('crawler', false) === 15, '');
check('B4 zombie: SURVIVAL.zombieSightNight untouched (30) — only the live table in zombies.ts changed',
  SURVIVAL.zombieSightNight === 30 && zombiesSrc.includes('ZOMBIE_SIGHT_NIGHT_M = 20'), '');

// --- B4 edge cases: zombie hearing / smell / sight cone UNCHANGED --------------
check('B4 zombie hearing unchanged: walk 8m / run 20m (shambler)',
  canHear('shambler', 7, true, false) === true && canHear('shambler', 9, true, false) === false &&
  canHear('shambler', 15, true, true) === true && canHear('shambler', 21, true, true) === false, '');
check('B4 zombie smell unchanged: 5m, 12m while bleeding',
  canSmell('shambler', 4, false) === true && canSmell('shambler', 6, false) === false &&
  canSmell('shambler', 10, true) === true && canSmell('shambler', 13, true) === false, '');
check('B4 zombie sight cone unchanged: 120deg shambler/runner, rear 4m (only the RANGE moved)',
  ZOMBIE_TYPES.shambler.sightConeCos === 0.5 && ZOMBIE_TYPES.runner.sightConeCos === 0.5 &&
  ZOMBIE_TYPES.shambler.rearSight === 4 &&
  inSightCone(1, 0, 1, 0, 'shambler') === true && inSightCone(-1, 0, 1, 0, 'shambler') === false, '');

console.log(fail ? `\n${fail} VISION CHECK(S) FAILED (of ${total})` : `\nALL VISION CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
