import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ18 check (node, no browser): vision cone occlusion, wall/curtain blocking,
// rear awareness circle, explored grid, streetlights power/generator switching,
// dynamic light falloff, and MapScene wiring.
// Run: node scripts/check_gd18_vision_light.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd18-bundle.mjs');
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
if (!M.canPlayerSeePoint || !M.castVisionPolygon || !M.collectDynamicLights || !M.isStreetlightActive) {
  console.log('FAIL  GĐ18 module missing (old code has no src/vision.ts)');
  console.log('\n1 GĐ18 CHECKS FAILED (of 1)');
  process.exit(1);
}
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
  isStreetlightActive,
  collectDynamicLights,
  darknessAfterLights,
} = M;

// --- 1. Vision range scaling ---
const dayClear = effectiveVisionRange(12, 'clear', false, false, false, false);
const nightClear = effectiveVisionRange(23, 'clear', false, false, false, false);
const nightFlash = effectiveVisionRange(23, 'clear', false, false, true, false);
const dayFog = effectiveVisionRange(12, 'fog', false, false, false, false);
const dayEagle = effectiveVisionRange(12, 'clear', true, false, false, false);
const dayShort = effectiveVisionRange(12, 'clear', false, true, false, false);

check('vision range: noon clear = 38m, midnight clear = 19m (fix-vision-night B4: 12 -> 19)',
  dayClear === VISION_DAY_RANGE_M && nightClear === VISION_NIGHT_RANGE_M, `${dayClear}/${nightClear}`);
check('vision range: flashlight extends night vision', nightFlash > nightClear + 10, nightFlash);
check('vision range: fog cuts visibility significantly', dayFog < dayClear * 0.65, dayFog);
check('vision range: eagle_eyed > normal > short_sighted', dayEagle > dayClear && dayShort < dayClear);

// --- 2. 360-degree vision (fix-vision-night A8: NO cone — vanilla sees all around) ---
check('360 vision: target directly ahead within range is visible', isPointInVisionRange(0, 0, 1, 0, 10, 0, 20));
check('360 vision: target directly BEHIND at 6m IS visible (no cone any more)',
  isPointInVisionRange(0, 0, 1, 0, -6, 0, 20));
check('360 vision: target behind at 18m (near max range) IS visible',
  isPointInVisionRange(0, 0, 1, 0, -18, 0, 20));
check('360 vision: target to the SIDE (90deg) IS visible',
  isPointInVisionRange(0, 0, 1, 0, 0, 10, 20));
check('360 vision: target beyond range is NOT visible in any direction',
  !isPointInVisionRange(0, 0, 1, 0, -21, 0, 20) && !isPointInVisionRange(0, 0, 1, 0, 0, 21, 20));

// --- 3. Occluder walls block LOS & clip visibility polygon ---
const wall = [{ x1: 5, y1: -5, x2: 5, y2: 5 }];
check('occlusion: wall blocks zombie behind it', !canPlayerSeePoint(0, 0, 1, 0, 10, 0, 20, wall));
check('occlusion: target in front of wall remains visible', canPlayerSeePoint(0, 0, 1, 0, 3, 0, 20, wall));
const poly = castVisionPolygon(0, 0, 1, 0, 20, wall, 32);
check('vision polygon: east ray clips cleanly at wall x=5', Math.abs(poly[0].x - 5) < 0.05, poly[0].x.toFixed(2));
const backRay = poly[Math.floor(32 / 2)]; // angle PI: straight behind the player
check('vision polygon: 360deg — ray straight BEHIND reaches full 20m (no wall there)',
  Math.abs(backRay.x + 20) < 0.05 && Math.abs(backRay.y) < 0.05, `${backRay.x.toFixed(2)},${backRay.y.toFixed(2)}`);

// --- 4. Explored grid (360deg since fix-vision-night A8) ---
const explored = new Set();
const added = markExploredAround(explored, 0, 0, 1, 0, 16, wall);
check('explored grid: marks visible cells in front of wall', added > 0 && explored.size === added, added);
check('explored grid: 360deg — cells BEHIND the player are revealed too',
  explored.has('-4,0') && explored.has('-6,0'), [...explored].filter((k) => k.startsWith('-')).slice(0, 5).join(' '));
check('explored grid: cells behind the wall stay hidden (LOS still blocks)',
  !explored.has('4,0') && !explored.has('6,0'), '');

// --- 5. Streetlights & dynamic lighting ---
check('streetlight: off at noon even with power on', !isStreetlightActive(12, true, 0, 0, []));
check('streetlight: on at 22:00 when grid power is on', isStreetlightActive(22, true, 0, 0, []));
check('streetlight: off at 22:00 after blackout with no generator', !isStreetlightActive(22, false, 0, 0, []));
check('streetlight: on at 22:00 after blackout within 20m of running generator',
  isStreetlightActive(22, false, 10, 0, [{ x: 0, y: 0 }]));
check('streetlight: off at 22:00 when generator is 35m away',
  !isStreetlightActive(22, false, 35, 0, [{ x: 0, y: 0 }]));

const lights = collectDynamicLights({
  px: 0,
  py: 0,
  faceX: 1,
  faceY: 0,
  flashlightOn: true,
  torchOn: false,
  cars: [{ x: 10, y: 0, angle: 0, lights: true, started: true }],
  campfires: [{ x: -6, y: 0, lit: true }],
  firePools: [],
  poles: [{ x: 20, y: 0 }],
  hour: 22,
  gridPowerOn: true,
  activeGenerators: [],
});
check('lights: collects flashlight + headlight + campfire + streetlight', lights.length === 4, lights.length);
check('lights: darkness cut near lit campfire & inside flashlight beam',
  darknessAfterLights(-6, 0, 0.6, lights) < 0.15 &&
  darknessAfterLights(8, 0, 0.6, lights) < 0.25 &&
  darknessAfterLights(0, 40, 0.6, lights) === 0.6,
);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene uses 360deg vision (no cone) & dynamic lights',
  scene.includes("from '../vision'") &&
  scene.includes('canPlayerSeePoint(') &&
  scene.includes('collectDynamicLights(') &&
  scene.includes('drawDynamicLightingAndRipples('),
);

console.log(fail ? `\n${fail} GĐ18 CHECK(S) FAILED (of ${total})` : `\nALL GĐ18 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
