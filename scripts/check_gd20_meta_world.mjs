import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ20 check (node, no browser): paper map annotations, survivor safehouses +
// annotated maps, shared-world legacy respawn, and MapScene wiring.
// Run: node scripts/check_gd20_meta_world.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'gd20-bundle.mjs');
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
if (!M.addMapNote || !M.pickSafehouses || !M.revealNextSafehouse || !M.buildLegacyWorldFromRun) {
  console.log('FAIL  GĐ20 modules missing (old code has no src/worldmap.ts / safehouse.ts / legacy.ts)');
  console.log('\n1 GĐ20 CHECKS FAILED (of 1)');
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
  addMapNote,
  removeNearestMapNote,
  worldToMapPixel,
  mapPixelToWorld,
  pickSafehouses,
  revealNextSafehouse,
  SAFEHOUSE_LOOT,
  buildLegacyWorldFromRun,
  ITEM_DEFS,
  makeItem,
  PC_CONTROL_ROWS,
  ALLOWED_CODE_SHARING,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

// --- 1. Paper map notes & projection ---
const notes = [];
check('worldmap: refuses adding note without a pen', addMapNote(notes, 1, 10, 20, 'base', 'Nhà chính', false).reason === 'no_pen');
const added = addMapNote(notes, 1, 10, 20, 'base', 'Nhà chính', true);
check('worldmap: adds note with pen', added.ok && notes.length === 1 && notes[0].label === 'Nhà chính');
check('worldmap: refuses removing note without eraser', removeNearestMapNote(notes, 10, 20, 30, false).reason === 'no_eraser');
check('worldmap: removes note with eraser', removeNearestMapNote(notes, 12, 22, 30, true).ok && notes.length === 0);

const bbox = { minX: -500, minY: -500, maxX: 500, maxY: 500 };
const rect = { x: 100, y: 50, w: 400, h: 400 };
const pt = worldToMapPixel(0, 0, bbox, rect);
const back = mapPixelToWorld(pt.px, pt.py, bbox, rect);
check('worldmap: worldToMapPixel <-> mapPixelToWorld round-trips accurately',
  Math.abs(back.wx) < 1e-6 && Math.abs(back.wy) < 1e-6);

// --- 2. Survivor Safehouses & Annotated Maps ---
const houses = pickSafehouses(map, 19930709, 5);
check('safehouses: picks 5 deterministic Hoàng Cầu safehouses', houses.length === 5, houses.length);
let minPair = Infinity;
for (let i = 0; i < houses.length; i++) {
  for (let j = i + 1; j < houses.length; j++) {
    minPair = Math.min(minPair, Math.hypot(houses[i].x - houses[j].x, houses[i].y - houses[j].y));
  }
}
check('safehouses: well-spaced >= 180m apart', minPair >= 180 - 1e-6, minPair.toFixed(1));
check('safehouses: deterministic for same seed', JSON.stringify(houses) === JSON.stringify(pickSafehouses(map, 19930709, 5)));
const rev = revealNextSafehouse(houses, notes, 2);
check('annotated_map: reveals next safehouse and pins safehouse marker on paper map',
  rev.safehouse !== null && rev.safehouse.revealed && notes.some((n) => n.icon === 'safehouse'));
check('safehouse loot: rich non-empty survivor cache & all entry IDs exist in ITEM_DEFS',
  SAFEHOUSE_LOOT.emptyChance === 0 &&
  SAFEHOUSE_LOOT.entries.length >= 8 &&
  SAFEHOUSE_LOOT.entries.every((e) => Boolean(ITEM_DEFS[e.id])));

// --- 3. Shared-world Legacy Respawn ---
const dummyRun = {
  runSeed: 99,
  clockMin: 5 * 1440 + 600,
  kills: 42,
  player: { x: 120, y: -80, facing: 0, health: 0, hunger: 50, thirst: 50, fatigue: 50, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
  character: { occupation: 'carpenter', traits: [], shirtColor: 0, accentColor: 0 },
  skills: {},
  inventory: { items: [makeItem('axe', 540), makeItem('canned_food', 540)], wornBackpack: -1, wornOuter: -1, equippedWeapon: 0 },
  medical: {},
  zombies: [],
  hordes: [],
  pickups: [],
  groundItems: [],
  containerLoot: [],
  doorOpen: [['12', true]],
  interiors: [],
  barricades: [],
  built: [{ x: 10, y: 10, kind: 'wall', loot: [] }],
  plots: [],
  generators: [],
  cars: [],
  bikes: [],
  driving: -1,
  fuelPumps: [],
  radioOn: false,
  radioMin: 0,
  lastForecastDay: 1,
  mapNotes: notes,
  safehouses: houses,
  explored: ['0,0', '1,0'],
};
const leg = buildLegacyWorldFromRun(dummyRun, 'normal', 6, 'Thợ mộc');
check('legacy: preserves clock, built base, map notes, safehouses & converts dead player gear to LegacyZombie',
  leg.clockMin === dummyRun.clockMin &&
  leg.built.length === 1 &&
  leg.legacyZombies.length === 1 &&
  leg.legacyZombies[0].gear.length === 2 &&
  leg.legacyZombies[0].x === 120 &&
  leg.legacyZombies[0].y === -80,
);

// --- 4. Items, Controls & MapScene wiring ---
const itemsSrc = readFileSync('src/items.ts', 'utf8');
check('items: pen, eraser & annotated_map defined and reachable in LOOT_TABLES',
  Boolean(ITEM_DEFS.pen) && Boolean(ITEM_DEFS.eraser) && Boolean(ITEM_DEFS.annotated_map) &&
  itemsSrc.includes("{ id: 'pen'") &&
  itemsSrc.includes("{ id: 'eraser'") &&
  itemsSrc.includes("{ id: 'annotated_map'"));
check('controls: P bound to paper map & documented in ALLOWED_CODE_SHARING',
  PC_CONTROL_ROWS.some((r) => r.codes.includes('P') && r.ctx === 'world') &&
  Array.isArray(ALLOWED_CODE_SHARING.P) && ALLOWED_CODE_SHARING.P.length === 2);

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('wiring: MapScene integrates worldMap, safehouses & legacy world while keeping deleteSave()',
  scene.includes("from '../worldmap'") &&
  scene.includes("from '../safehouse'") &&
  scene.includes("from '../legacy'") &&
  scene.includes('openWorldMap(') &&
  scene.includes('applyLegacyWorld(') &&
  scene.includes('writeLegacyWorld(') &&
  scene.includes('deleteSave()'),
);

console.log(fail ? `\n${fail} GĐ20 CHECK(S) FAILED (of ${total})` : `\nALL GĐ20 CHECKS PASSED (${total} asserts)`);
process.exit(fail ? 1 : 0);
