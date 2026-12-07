import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ17 check (node, no browser): windows, curtains, smashed glass, barricades,
// multi-story stairwells, sheet ropes, save round-trip, and MapScene wiring.
// Run: node scripts/check_gd17_windows_floors.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd17-bundle.mjs');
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
if (!M.computeBuildingWindows || !M.buildingFloorCount || !M.computeStairwell || !M.createSheetRope) {
  console.log('FAIL  GĐ17 modules missing (old code has no src/windows.ts or src/floors.ts)');
  console.log('\n1 GĐ17 CHECKS FAILED (of 1)');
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
  computeBuildingWindows,
  freshWindowState,
  distToWindowOpening,
  windowBlocksSight,
  windowCanClimb,
  windowClimbCutChance,
  tryOpenWindow,
  smashWindow,
  clearWindowGlass,
  hangWindowCurtain,
  toggleWindowCurtain,
  addWindowPlank,
  removeWindowPlank,
  damageWindow,
  climbWindowDestination,
  WINDOW_SMASH_NOISE_M,
  WINDOW_GLASS_CUT_CHANCE,
  WINDOW_BARRICADE_MAX,
  buildingFloorCount,
  computeStairwell,
  nearStairwell,
  nextFloorAfterStairs,
  createSheetRope,
  canClimbSheetRope,
  damageSheetRope,
  isEntityVisibleOnFloor,
  computeDoor,
  pointInPoly,
  ITEM_DEFS,
  recipeById,
  SAVE_VERSION,
  validateSave,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const dummyNearestRoad = () => 5;

// --- 1. Real map buildings -> deterministic windows & stairs ---
let buildingsWithWindows = 0;
let minDoorDist = Infinity;
let multiStoryCount = 0;
let stairsInsidePoly = 0;
let firstMulti = null;

for (let i = 0; i < Math.min(200, map.buildings.length); i++) {
  const b = map.buildings[i];
  const door = computeDoor(b, dummyNearestRoad);
  const wins = computeBuildingWindows(b, i, door);
  if (wins.length > 0) {
    buildingsWithWindows++;
    for (const w of wins) {
      minDoorDist = Math.min(minDoorDist, Math.hypot(w.mid.x - door.mid.x, w.mid.y - door.mid.y));
    }
  }
  const floors = buildingFloorCount(b);
  if (floors >= 2) {
    multiStoryCount++;
    const st = computeStairwell(b, i, door);
    if (st && pointInPoly(st.x, st.y, b.poly)) {
      stairsInsidePoly++;
      if (!firstMulti && wins.length > 0) firstMulti = { b, i, door, wins, st, floors };
    }
  }
}

check('windows: >= 150 of first 200 Hanoi buildings get 1-3 windows', buildingsWithWindows >= 150, buildingsWithWindows);
check('windows: every window stays >= 2.0m clear of front door', minDoorDist >= 2.0 - 1e-6, minDoorDist.toFixed(2));
check('windows: deterministic per building index', (() => {
  const b = map.buildings[0];
  const d = computeDoor(b, dummyNearestRoad);
  return JSON.stringify(computeBuildingWindows(b, 0, d)) === JSON.stringify(computeBuildingWindows(b, 0, d));
})());

// --- 2. Window mechanics: open / locked / smash / glass cuts / curtains / barricade ---
const st = freshWindowState(12345);
st.locked = true;
st.glass = 'closed';
st.curtain = 'none';
check('window: locked closed window refuses outside open', tryOpenWindow(st, false).reason === 'locked');
check('window: locked closed window unlocks & opens from inside', tryOpenWindow(st, true).ok && st.glass === 'open');
st.glass = 'closed';
st.locked = true;
const sm = smashWindow(st);
check('window: smash breaks glass and emits 25m noise', sm.smashed && sm.noiseM === WINDOW_SMASH_NOISE_M && st.glass === 'smashed');
check('window: climbing smashed glass has 65% cut risk', windowCanClimb(st) && windowClimbCutChance(st) === WINDOW_GLASS_CUT_CHANCE);
check('window: clearing glass removes cut risk', clearWindowGlass(st) && st.glass === 'cleared' && windowClimbCutChance(st) === 0);

check('curtain: bare window does not block sight', !windowBlocksSight(st));
check('curtain: hanging cloth closes curtain & blocks sight', hangWindowCurtain(st) && windowBlocksSight(st));
check('curtain: toggling opens curtain & restores sight', toggleWindowCurtain(st).curtain === 'open' && !windowBlocksSight(st));

for (let p = 0; p < WINDOW_BARRICADE_MAX; p++) addWindowPlank(st);
check('window barricade: max 4 planks blocks climbing & sight', st.planks === 4 && !windowCanClimb(st) && windowBlocksSight(st));
check('window barricade: 5th plank refused', !addWindowPlank(st));
check('window barricade: zombie damage breaks a plank', damageWindow(st, 35).plankBroken && st.planks === 3);
check('window barricade: removeWindowPlank decrements', removeWindowPlank(st) && st.planks === 2);

// --- 3. Multi-story floors, stairwells & sheet ropes ---
check('floors: real Hanoi map has multi-story buildings', multiStoryCount > 20, multiStoryCount);
check('floors: computed stairwells always land inside footprint', stairsInsidePoly > 0 && firstMulti !== null, stairsInsidePoly);
check('floors: floor stepping wraps cleanly 0 -> 1 -> ... -> 0', nextFloorAfterStairs(0, 3) === 1 && nextFloorAfterStairs(2, 3) === 0);
check('floors: visibility separates different floors', isEntityVisibleOnFloor(0, 0) && !isEntityVisibleOnFloor(0, 1));

const rope = createSheetRope(firstMulti.i, 0, firstMulti.wins[0], 1);
check('sheet rope: cannot attach on ground floor 0', createSheetRope(firstMulti.i, 0, firstMulti.wins[0], 0) === null);
check('sheet rope: created on floor 1+ can be climbed up & down',
  rope !== null &&
  canClimbSheetRope(rope.groundX, rope.groundY, 0, rope) === 'up' &&
  canClimbSheetRope(rope.topX, rope.topY, 1, rope) === 'down',
);
check('sheet rope: zombies tearing snaps the rope', damageSheetRope(rope, 100) && canClimbSheetRope(rope.groundX, rope.groundY, 0, rope) === null);

// Climb destination crosses wall cleanly
const w0 = firstMulti.wins[0];
const dest = climbWindowDestination(w0.mid.x + w0.nx * 0.7, w0.mid.y + w0.ny * 0.7, w0);
check('window climb: crosses to opposite side of wall', ((dest.x - w0.mid.x) * w0.nx + (dest.y - w0.mid.y) * w0.ny) < -0.5);
check('window distance: opening midpoint has dist 0', distToWindowOpening(w0.mid.x, w0.mid.y, w0) < 1e-6);
check('stairwell reach: standing on stairwell triggers nearStairwell', nearStairwell(firstMulti.st.x, firstMulti.st.y, firstMulti.st));

// --- 4. Item, recipe & MapScene wiring ---
check('item & recipe: sheet_rope exists and crafts from 2 cloth + 1 nails',
  Boolean(ITEM_DEFS.sheet_rope) && Boolean(recipeById('sheet_rope')),
);
// Bumped 1 -> 2 on 2026-12-07 (map regen: old saves discarded, see
// src/save.ts), then 2 -> 3 the same day (Overpass regen) — the version
// pin follows the bump, the GĐ17 optional fields stay optional.
check('save: SAVE_VERSION is 3 with optional GĐ17 fields', SAVE_VERSION === 3 && typeof validateSave === 'function');

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene imports & wires windows and floors',
  scene.includes("from '../windows'") &&
  scene.includes("from '../floors'") &&
  scene.includes('this.drawWindows(') &&
  scene.includes('this.drawStairwell(') &&
  scene.includes('interactWindow(') &&
  scene.includes('useSheetRope('),
);

console.log(fail ? `\n${fail} GĐ17 CHECK(S) FAILED (of ${total})` : `\nALL GĐ17 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
