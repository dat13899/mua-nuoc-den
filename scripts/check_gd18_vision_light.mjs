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
  VISION_REAR_RADIUS_M,
  effectiveVisionRange,
  isPointInVisionCone,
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

check('vision range: noon clear = 38m, midnight clear = 12m',
  dayClear === VISION_DAY_RANGE_M && nightClear === VISION_NIGHT_RANGE_M, `${dayClear}/${nightClear}`);
check('vision range: flashlight extends night vision', nightFlash > nightClear + 10, nightFlash);
check('vision range: fog cuts visibility significantly', dayFog < dayClear * 0.65, dayFog);
check('vision range: eagle_eyed > normal > short_sighted', dayEagle > dayClear && dayShort < dayClear);

// --- 2. Forward 110-deg cone & 2.5m rear awareness ---
check('cone: target directly ahead within range is visible', isPointInVisionCone(0, 0, 1, 0, 10, 0, 20));
check('cone: target directly behind at 6m is NOT visible', !isPointInVisionCone(0, 0, 1, 0, -6, 0, 20));
check('cone: target directly behind within 2.5m rear awareness IS visible',
  isPointInVisionCone(0, 0, 1, 0, -(VISION_REAR_RADIUS_M - 0.3), 0, 20));
check('cone: target outside 55-deg half-angle is hidden', !isPointInVisionCone(0, 0, 1, 0, 2, 10, 20));

// --- 3. Occluder walls block LOS & clip visibility polygon ---
const wall = [{ x1: 5, y1: -5, x2: 5, y2: 5 }];
check('occlusion: wall blocks zombie behind it', !canPlayerSeePoint(0, 0, 1, 0, 10, 0, 20, wall));
check('occlusion: target in front of wall remains visible', canPlayerSeePoint(0, 0, 1, 0, 3, 0, 20, wall));
const poly = castVisionPolygon(0, 0, 1, 0, 20, wall, 32);
const midRay = poly[Math.floor(32 / 2)];
check('vision polygon: center ray clips cleanly at wall x=5', Math.abs(midRay.x - 5) < 0.05, midRay.x.toFixed(2));

// --- 4. Explored grid ---
const explored = new Set();
const added = markExploredAround(explored, 0, 0, 1, 0, 16, wall);
check('explored grid: marks visible cells in front of wall', added > 0 && explored.size === added, added);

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
check('wiring: MapScene uses vision cone occlusion & dynamic lights',
  scene.includes("from '../vision'") &&
  scene.includes('canPlayerSeePoint(') &&
  scene.includes('collectDynamicLights(') &&
  scene.includes('drawDynamicLightingAndRipples('),
);

console.log(fail ? `\n${fail} GĐ18 CHECK(S) FAILED (of ${total})` : `\nALL GĐ18 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
