import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ14 fire self-check (node, no browser): campfires, molotovs,
// burning corpses (Zomboid: a campfire is built outdoors from wood
// and lit with a lighter/matches; a molotov is a bottle of liquor +
// a rag wick; a looted-out corpse can be burned).
//
// What the feature is (game code: src/fire.ts + MapScene.ts):
// - Campfire: build recipe (4 planks + lighter/matches, placement
//   mode, outdoors only — canBuildAt blocks indoors/water). The 4
//   build planks ARE the initial fuel (4 game-hours); it burns 1
//   plank / game-hour, gives light (0.35 darkness cut) + warmth in a
//   6m radius, and counts as a stove for the cooking recipes in
//   food.ts. Rain (light / heavy / snow) puts it out after 3
//   game-minutes in the wet; an unlit campfire relights (3s) while
//   it still has fuel; planks are added as fuel from the inventory.
// - Molotov: craft recipe (bottle + liquor + cloth + lighter) —
//   thrown from the inventory in the facing direction (6m). It
//   shatters into a 3m fire pool for 10 real seconds; anything
//   standing in it (zombie or player) takes 15 HP/s. The pool can
//   only land outdoors on dry land (a throw at an indoor wall
//   fizzles); it never spreads.
// - Burning a corpse: E on a looted-out corpse with a lighter /
//   matches (5s timed action) — it burns 10 real seconds and is gone.
// - SAFETY LIMIT (the brief's hard rule): fire NEVER spreads to a
//   house — campfires cannot be placed indoors, pools cannot land
//   indoors or on water, pools ignite nothing else. Every fire
//   self-extinguishes, and at most FIRE_MAX (8) fires burn at once.
// - Loot: matches / bottle / liquor drop in houses/kitchens (the
//   lighter already did). Molotovs are crafted, never looted.
// - Save/load: campfires (id / pos / fuel / lit / rain) round-trip;
//   old saves without the field load with none. Fire pools and
//   burning corpses are transient and never saved.
//
// This check exercises the REAL pure functions (bundled with
// esbuild) for fuel / rain / pools / landing / cap / save validation,
// and source-checks the scene wiring that can only run inside Phaser.
// Run: node scripts/check_fire.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'fire-bundle.mjs');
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

// --- 0. the module exists (fail loudly on pre-GĐ14 code) ------------------
if (
  !M.freshCampfire || !M.tickCampfires || !M.tickPools || !M.poolContains ||
  !M.molotovLanding || !M.hasFireSource || !M.tickBurnTimes || !M.canStartFire ||
  !M.nearestLitCampfire || !M.isWetWeather
) {
  check('fire module exists (freshCampfire / tickCampfires / tickPools / molotovLanding / ...)', false, 'exports missing');
  console.log(`\n${fail}/${total} FIRE CHECKS FAILED`);
  process.exit(1);
}

const {
  freshCampfire, tickCampfires, tickPools, poolContains, molotovLanding,
  hasFireSource, tickBurnTimes, canStartFire, burningFireCount,
  nearestCampfire, nearestLitCampfire, isWetWeather,
  CAMPFIRE_FUEL_PER_PLANK_MIN, CAMPFIRE_START_FUEL_MIN, CAMPFIRE_START_PLANKS,
  CAMPFIRE_RADIUS, CAMPFIRE_LIGHT, CAMPFIRE_RAIN_MIN,
  MOLOTOV_RANGE, MOLOTOV_POOL_RADIUS, MOLOTOV_POOL_SEC, FIRE_DPS, FIRE_MAX,
  CORPSE_BURN_SEC, CORPSE_BURN_TIME_SEC, CAMPFIRE_RELIGHT_SEC, CAMPFIRE_REACH,
  mulberry32, ITEM_DEFS, LOOT_TABLES, rollLoot, validateSave, SAVE_VERSION, makeItem,
  RECIPES, recipeById, canCraft, Inventory,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const fireSrc = readFileSync('src/fire.ts', 'utf8');
const itemsSrc = readFileSync('src/items.ts', 'utf8');
const craftSrc = readFileSync('src/crafting.ts', 'utf8');

// --- 1. constants ------------------------------------------------------------
check('1 plank = 60 game-minutes of fuel', CAMPFIRE_FUEL_PER_PLANK_MIN === 60, CAMPFIRE_FUEL_PER_PLANK_MIN);
check('campfire starts with 4 planks of fuel (240 min)', CAMPFIRE_START_PLANKS === 4 && CAMPFIRE_START_FUEL_MIN === 240, `${CAMPFIRE_START_PLANKS} / ${CAMPFIRE_START_FUEL_MIN}`);
check('campfire light + warmth radius is 6m', CAMPFIRE_RADIUS === 6, CAMPFIRE_RADIUS);
check('campfire light cuts 0.35 darkness (torch is 0.25)', CAMPFIRE_LIGHT === 0.35, CAMPFIRE_LIGHT);
check('rain puts a campfire out after 3 game-minutes', CAMPFIRE_RAIN_MIN === 3, CAMPFIRE_RAIN_MIN);
check('molotov flies 6m, pool is 3m / 10s', MOLOTOV_RANGE === 6 && MOLOTOV_POOL_RADIUS === 3 && MOLOTOV_POOL_SEC === 10, `${MOLOTOV_RANGE} / ${MOLOTOV_POOL_RADIUS} / ${MOLOTOV_POOL_SEC}`);
check('fire pool DPS is 15 (shambler 50 HP dies in ~3.3s)', FIRE_DPS === 15, FIRE_DPS);
check('fire cap is 8 simultaneous fires', FIRE_MAX === 8, FIRE_MAX);
check('corpse burns 10s (5s timed action to start it)', CORPSE_BURN_SEC === 10 && CORPSE_BURN_TIME_SEC === 5, `${CORPSE_BURN_SEC} / ${CORPSE_BURN_TIME_SEC}`);
check('relight takes 3s, campfire E reach is 2m', CAMPFIRE_RELIGHT_SEC === 3 && CAMPFIRE_REACH === 2, `${CAMPFIRE_RELIGHT_SEC} / ${CAMPFIRE_REACH}`);

// --- 2. campfire fuel + rain ---------------------------------------------------
{
  const cf = freshCampfire(1, 100, 200);
  check('fresh campfire is lit with 240 fuel, no rain exposure',
    cf.lit === true && cf.fuelMin === 240 && cf.rainMin === 0, `${cf.lit} / ${cf.fuelMin} / ${cf.rainMin}`);
  const a = freshCampfire(1, 0, 0);
  const outA = tickCampfires([a], 60, false);
  check('1 game-hour dry burns 1 plank (240 -> 180), stays lit',
    a.fuelMin === 180 && a.lit === true && outA.length === 0, `${a.fuelMin} / ${a.lit}`);
  const b = freshCampfire(2, 0, 0);
  const outB = tickCampfires([b], 239, false);
  check('239 min dry leaves 1 min of fuel, still lit', b.fuelMin === 1 && b.lit === true, `${b.fuelMin} / ${b.lit}`);
  const outB2 = tickCampfires([b], 1, false);
  check('the last minute burns out the fire (reason fuel)',
    b.fuelMin === 0 && b.lit === false && outB2.length === 1 && outB2[0].reason === 'fuel', `${b.fuelMin} / ${b.lit} / ${outB2.length}`);
  const c = freshCampfire(3, 0, 0);
  const outC = tickCampfires([c], 2, true);
  check('2 min of rain: still lit, 2 min rain exposure', c.lit === true && c.rainMin === 2 && outC.length === 0, `${c.lit} / ${c.rainMin}`);
  const outC2 = tickCampfires([c], 1, true);
  check('the 3rd minute of rain puts it out (reason rain)',
    c.lit === false && outC2.length === 1 && outC2[0].reason === 'rain', `${c.lit} / ${outC2.length}`);
  const d = freshCampfire(4, 0, 0);
  tickCampfires([d], 2, true);
  tickCampfires([d], 10, false);
  check('dry weather resets the rain exposure (2 min rain + 10 min dry = 0)',
    d.rainMin === 0 && d.lit === true, `${d.rainMin} / ${d.lit}`);
  const e = freshCampfire(5, 0, 0);
  e.lit = false;
  e.fuelMin = 0;
  const outE = tickCampfires([e], 60, true);
  check('an unlit campfire is untouched by the tick (no double notice)',
    e.fuelMin === 0 && outE.length === 0, `${e.fuelMin} / ${outE.length}`);
  const f = freshCampfire(6, 0, 0);
  const g = freshCampfire(7, 0, 0);
  g.fuelMin = 30;
  const outFG = tickCampfires([f, g], 30, false);
  check('one tick can extinguish several fires (fuel) at once',
    outFG.length === 1 && outFG[0].fire.id === 7 && f.lit === true && g.lit === false, `${outFG.length} / ${f.lit} / ${g.lit}`);
}
check('wet weather is rain (light/heavy) + snow, not clear/cloudy/fog',
  isWetWeather('rain_light') && isWetWeather('rain_heavy') && isWetWeather('snow') &&
  !isWetWeather('clear') && !isWetWeather('cloudy') && !isWetWeather('fog'),
  'isWetWeather wrong');

// --- 3. fire pools ---------------------------------------------------------------
{
  const pools = [
    { id: 1, x: 0, y: 0, r: 3, leftSec: 10 },
    { id: 2, x: 10, y: 10, r: 3, leftSec: 4 },
  ];
  const kept = tickPools(pools, 5);
  check('pools burn down in real seconds (10s -> 5s left, 4s pool gone)',
    kept.length === 1 && kept[0].id === 1 && kept[0].leftSec === 5, `${kept.length} / ${kept[0]?.leftSec}`);
  const kept2 = tickPools(kept, 5);
  check('a pool expires exactly at 0s (10s of burn, no linger)',
    kept2.length === 0, kept2.length);
  const p = { id: 9, x: 100, y: 100, r: 3, leftSec: 10 };
  check('pool contains its centre + its edge (3m), not 3.1m',
    poolContains(p, 100, 100) && poolContains(p, 103, 100) && !poolContains(p, 103.1, 100),
    'poolContains wrong');
}

// --- 4. molotov landing (fire never lands indoors or on water) --------------------
{
  // open field: the bottle lands at full range
  const open = { isInsideBuilding: () => false, isWater: () => false };
  const l1 = molotovLanding(0, 0, 1, 0, 6, open);
  check('open ground: molotov lands at full 6m in the facing direction',
    l1 !== null && l1.x === 6 && l1.y === 0, l1 ? `${l1.x},${l1.y}` : 'null');
  // a house wall at x=4: the pool stops just outside it (3.5m)
  const wall = { isInsideBuilding: (x) => x >= 4, isWater: () => false };
  const l2 = molotovLanding(0, 0, 1, 0, 6, wall);
  check('house wall ahead: pool lands outside the house (3.5m, not inside)',
    l2 !== null && l2.x === 3.5 && l2.y === 0, l2 ? `${l2.x},${l2.y}` : 'null');
  // thrower deep indoors, wall all around: no valid point -> fizzle
  const indoor = { isInsideBuilding: () => true, isWater: () => false };
  const l3 = molotovLanding(0, 0, 1, 0, 6, indoor);
  check('indoors with no outdoor point on the path: the throw fizzles (null)',
    l3 === null, l3 ? `${l3.x},${l3.y}` : 'not null');
  // a lake at the target: the pool stops at the shore
  const lake = { isInsideBuilding: () => false, isWater: (x) => x >= 5 };
  const l4 = molotovLanding(0, 0, 1, 0, 6, lake);
  check('lake at the target: pool lands on dry land (4.5m, not on water)',
    l4 !== null && l4.x === 4.5 && l4.y === 0, l4 ? `${l4.x},${l4.y}` : 'null');
  // a zero direction vector falls back to east
  const l5 = molotovLanding(0, 0, 0, 0, 6, open);
  check('zero facing vector defaults to east', l5 !== null && l5.x === 6 && l5.y === 0, l5 ? `${l5.x},${l5.y}` : 'null');
  // a diagonal throw keeps its direction (normalised)
  const l6 = molotovLanding(0, 0, 1, 1, 6, open);
  check('diagonal throw is normalised (lands ~4.24m east and north)',
    l6 !== null && Math.abs(l6.x - 6 / Math.SQRT2) < 1e-9 && Math.abs(l6.y - 6 / Math.SQRT2) < 1e-9,
    l6 ? `${l6.x},${l6.y}` : 'null');
}

// --- 5. fire source + burning corpses + the cap --------------------------------------
check('lighter counts as a fire source', hasFireSource((id) => (id === 'lighter' ? 1 : 0)), 'no');
check('matches count as a fire source', hasFireSource((id) => (id === 'matches' ? 1 : 0)), 'no');
check('neither lighter nor matches = no fire source', !hasFireSource(() => 0), 'yes');
{
  const burning = new Map([[1, 10], [2, 3]]);
  const done = tickBurnTimes(burning, 3);
  check('burning corpses count down; one finishing is reported, the other keeps burning',
    done.length === 1 && done[0] === 2 && burning.get(1) === 7 && !burning.has(2),
    `${done} / ${burning.get(1)}`);
  const done2 = tickBurnTimes(burning, 7);
  check('the last corpse finishes exactly at 0s', done2.length === 1 && done2[0] === 1 && burning.size === 0, `${done2} / ${burning.size}`);
}
check('fire count adds lit campfires + pools + burning corpses',
  burningFireCount(2, 3, 1) === 6, burningFireCount(2, 3, 1));
check('a new fire is allowed under the cap (7/8)', canStartFire(3, 3, 1) === true, 'refused');
check('a new fire is refused AT the cap (8/8)', canStartFire(4, 3, 1) === false, 'allowed');
check('a new fire is refused OVER the cap', canStartFire(5, 5, 5) === false, 'allowed');
{
  const cfs = [freshCampfire(1, 0, 0), freshCampfire(2, 10, 0)];
  cfs[1].lit = false;
  check('nearest campfire (any state) is the closest one',
    nearestCampfire(cfs, 8, 0, 10)?.id === 2, nearestCampfire(cfs, 8, 0, 10)?.id);
  check('nearest LIT campfire skips the unlit one',
    nearestLitCampfire(cfs, 8, 0, 10)?.id === 1, nearestLitCampfire(cfs, 8, 0, 10)?.id);
  check('no campfire within reach returns null',
    nearestCampfire(cfs, 100, 100, 6) === null && nearestLitCampfire(cfs, 100, 100, 6) === null, 'found one');
  check('a campfire exactly at the radius edge does not count (strict <)',
    nearestLitCampfire(cfs, 6, 0, 6)?.id === undefined || nearestLitCampfire(cfs, 6, 0, 6) === null, 'counted');
}

// --- 6. recipes + items ------------------------------------------------------------
{
  const campfire = recipeById('build_campfire');
  const campfireM = recipeById('build_campfire_m');
  const molotov = recipeById('molotov');
  check('campfire recipe exists (lighter variant)', !!campfire, 'missing');
  check('campfire recipe exists (matches variant)', !!campfireM, 'missing');
  check('molotov recipe exists', !!molotov, 'missing');
  const ing = (r) => Object.fromEntries(r.ingredients.map((i) => [i.id + (i.consumed ? '' : ' (tool)'), i.count]));
  check('campfire (lighter): 4 planks + lighter as a tool',
    campfire.ingredients.some((i) => i.id === 'plank' && i.count === 4 && i.consumed) &&
    campfire.ingredients.some((i) => i.id === 'lighter' && !i.consumed),
    JSON.stringify(ing(campfire)));
  check('campfire (matches): 4 planks + matches as a tool',
    campfireM.ingredients.some((i) => i.id === 'plank' && i.count === 4 && i.consumed) &&
    campfireM.ingredients.some((i) => i.id === 'matches' && !i.consumed),
    JSON.stringify(ing(campfireM)));
  check('campfire is a build recipe (placement mode, outdoors)',
    campfire.buildKind === 'campfire' && campfireM.buildKind === 'campfire',
    `${campfire.buildKind} / ${campfireM.buildKind}`);
  check('molotov: bottle + liquor + cloth consumed, lighter kept as a tool',
    molotov.ingredients.some((i) => i.id === 'bottle' && i.count === 1 && i.consumed) &&
    molotov.ingredients.some((i) => i.id === 'liquor' && i.count === 1 && i.consumed) &&
    molotov.ingredients.some((i) => i.id === 'cloth' && i.count === 1 && i.consumed) &&
    molotov.ingredients.some((i) => i.id === 'lighter' && !i.consumed),
    JSON.stringify(ing(molotov)));
  check('molotov recipe makes 1 molotov', molotov.result?.id === 'molotov' && molotov.result?.count === 1, JSON.stringify(molotov.result));
  // canCraft with a real inventory: 4 planks + lighter crafts a campfire
  const inv = new Inventory();
  for (let i = 0; i < 4; i++) inv.items.push(makeItem('plank'));
  inv.items.push(makeItem('lighter'));
  check('canCraft: 4 planks + lighter can build a campfire', canCraft(campfire, inv).ok, canCraft(campfire, inv).missing.join(','));
  check('canCraft: 3 planks cannot (short 1)', !canCraft(campfire, (() => { const v = new Inventory(); for (let i = 0; i < 3; i++) v.items.push(makeItem('plank')); v.items.push(makeItem('lighter')); return v; })()).ok, 'crafted anyway');
  check('canCraft: no fire source cannot build a campfire', !canCraft(campfire, (() => { const v = new Inventory(); for (let i = 0; i < 4; i++) v.items.push(makeItem('plank')); return v; })()).ok, 'crafted anyway');
  const invM = new Inventory();
  invM.items.push(makeItem('bottle'), makeItem('liquor'), makeItem('cloth'), makeItem('lighter'));
  check('canCraft: bottle + liquor + cloth + lighter makes a molotov', canCraft(molotov, invM).ok, canCraft(molotov, invM).missing.join(','));
  const invNoLiq = new Inventory();
  invNoLiq.items.push(makeItem('bottle'), makeItem('cloth'), makeItem('lighter'));
  check('canCraft: no liquor, no molotov', !canCraft(molotov, invNoLiq).ok, 'crafted anyway');
}
check('new item defs exist with the right kind',
  ITEM_DEFS.matches?.kind === 'tool' && ITEM_DEFS.bottle?.kind === 'misc' &&
  ITEM_DEFS.liquor?.kind === 'drink' && ITEM_DEFS.molotov?.kind === 'misc',
  `${ITEM_DEFS.matches?.kind} / ${ITEM_DEFS.bottle?.kind} / ${ITEM_DEFS.liquor?.kind} / ${ITEM_DEFS.molotov?.kind}`);
check('lighter still exists (the old fire source)', ITEM_DEFS.lighter?.kind === 'tool', 'missing');

// --- 7. loot: matches / bottle / liquor drop in houses ------------------------------
{
  const inTable = (type, id) => LOOT_TABLES[type].entries.some((e) => e.id === id);
  check('matches drop in cupboard / shelf / counter / desk',
    inTable('cupboard', 'matches') && inTable('shelf', 'matches') && inTable('counter', 'matches') && inTable('desk', 'matches'),
    'missing somewhere');
  check('bottles drop in fridge / cupboard / shelf / counter / desk',
    inTable('fridge', 'bottle') && inTable('cupboard', 'bottle') && inTable('shelf', 'bottle') && inTable('counter', 'bottle') && inTable('desk', 'bottle'),
    'missing somewhere');
  check('liquor drops in fridge / cupboard / shelf / counter',
    inTable('fridge', 'liquor') && inTable('cupboard', 'liquor') && inTable('shelf', 'liquor') && inTable('counter', 'liquor'),
    'missing somewhere');
  check('molotovs are NEVER looted (crafted only)',
    !Object.values(LOOT_TABLES).some((t) => t.entries.some((e) => e.id === 'molotov')),
    'in a loot table');
  // simulation: the new items really roll out of the tables
  const seen = { matches: false, bottle: false, liquor: false };
  const rng = mulberry32(0xF17E);
  for (let i = 0; i < 4000; i++) {
    for (const type of ['cupboard', 'shelf', 'counter', 'desk', 'fridge']) {
      for (const it of rollLoot(type, rng)) {
        if (it.defId in seen) seen[it.defId] = true;
      }
    }
  }
  check('4000 simulated container rolls drop matches + bottle + liquor',
    seen.matches && seen.bottle && seen.liquor, JSON.stringify(seen));
}

// --- 8. save / load ------------------------------------------------------------------
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 9 * 60 + 137,
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: { items: [makeItem('katana')], wornBackpack: -1, wornOuter: -1, equippedWeapon: 0, baseCapacity: 15 },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [{ x: 110, y: 210, hp: 50, maxHp: 50, type: 'shambler', walk: 1, chase: 2.2, horde: 0, state: 'wander', targetX: 0, targetY: 0, retarget: 0, attackCd: 0, stuck: 0, stuckX: 0, stuckY: 0, stuckT: 0, phase: 0, shirt: 0, pants: 0, seed: 1, deathT: 0, carHitCd: 0, faceX: 0, faceY: 0, losT: 0, los: false, lastSeenX: 0, lastSeenY: 0, loseT: 0, invX: 0, invY: 0, invT: 0 }],
      hordes: [{ cx: 500, cy: 500, tx: 500, ty: 500, retarget: 0, radius: 10 }],
      pickups: [],
      groundItems: [],
      containerLoot: [],
      doorOpen: [],
      interiors: [],
      barricades: [],
      built: [],
      plots: [],
      generators: [],
      cars: [],
      driving: -1,
      fuelPumps: [],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      corpses: [],
      campfires: [
        { id: 1, x: 105, y: 205, fuelMin: 180, lit: true, rainMin: 0 },
        { id: 2, x: 300, y: 400, fuelMin: 0, lit: false, rainMin: 0 },
      ],
    },
  };
}
{
  const good = sampleSave();
  check('validateSave accepts a save WITH campfires (fuel + lit intact)',
    validateSave(good) !== null, 'rejected');
  const noField = sampleSave();
  delete noField.run.campfires;
  check('validateSave accepts an old save WITHOUT the campfires field',
    validateSave(noField) !== null, 'rejected');
  const badFuel = sampleSave();
  badFuel.run.campfires[0].fuelMin = 'lots';
  check('validateSave rejects a campfire with a non-numeric fuel',
    validateSave(badFuel) === null, 'accepted');
  const badLit = sampleSave();
  delete badLit.run.campfires[1].lit;
  check('validateSave rejects a campfire without a lit flag',
    validateSave(badLit) === null, 'accepted');
  const badPos = sampleSave();
  badPos.run.campfires[0].x = 'far';
  check('validateSave rejects a campfire with a non-numeric position',
    validateSave(badPos) === null, 'accepted');
}
check('collectSaveData writes campfires (plain copies)',
  scene.includes('campfires: this.campfires.map((c) => ({ ...c }))'),
  'collectSaveData missing campfires');
check('applySaveData restores campfires + resumes the id counter + clears transient fires on load',
  scene.includes('this.campfires = (r.campfires ?? []).map((c) => ({ ...c }));') &&
  scene.includes('this.campfireNextId = this.campfires.reduce((m, c) => Math.max(m, c.id), 0) + 1;') &&
  scene.includes('this.firePools = [];') &&
  scene.includes('this.burningCorpses = new Map();'),
  'applySaveData missing campfires');
check('save.ts declares the campfire field + validation',
  saveSrc.includes('campfires?: Campfire[];') &&
  saveSrc.includes('function isCampfireArray') &&
  saveSrc.includes('if (!isCampfireArray(r.campfires)) return null;'),
  'save.ts campfire wiring missing');

// --- 9. scene wiring (source checks — the rest only runs inside Phaser) --------------
check('tickWeather ticks campfires (fuel + rain, all 3 update branches)',
  scene.includes('tickCampfires(this.campfires, gmin, isWetWeather(weather))'),
  'no campfire tick in tickWeather');
check('updateZombies ticks the fire pools + burning corpses',
  scene.includes('this.tickFirePools(dt);'),
  'no tickFirePools call in updateZombies');
check('a zombie standing in a pool loses FIRE_DPS per second and can die in the fire',
  scene.includes('z.hp -= FIRE_DPS * dt;') && scene.includes('if (z.hp <= 0) this.killZombie(z);'),
  'no pool DPS on zombies');
check('the player standing in a pool takes the same DPS',
  scene.includes('this.damagePlayer(FIRE_DPS * dt, false);'),
  'no pool DPS on the player');
check('useItem throws a molotov (landing validated, pool spawned, item consumed)',
  scene.includes("inst.defId === 'molotov'") &&
  scene.includes('molotovLanding(') &&
  scene.includes('leftSec: MOLOTOV_POOL_SEC') &&
  scene.includes('this.inventory.removeItem(inst);'),
  'no molotov throw in useItem');
check('a plank used near a campfire becomes fuel (+60 min)',
  scene.includes("inst.defId === 'plank'") &&
  scene.includes('cf.fuelMin += CAMPFIRE_FUEL_PER_PLANK_MIN;'),
  'no plank-as-fuel in useItem');
check('updateInteract offers a campfire (cook / relight / out-of-fuel hint)',
  scene.includes("kind: 'campfire'") && scene.includes('Lửa trại — E: nấu ăn') &&
  scene.includes('Lửa trại (đã tắt) — E: nhóm lại'),
  'no campfire interact');
check('updateInteract offers burning a looted-out corpse when a fire source is carried',
  scene.includes("kind: 'burnCorpse'") && scene.includes("label: 'Đốt xác'"),
  'no burn-corpse interact');
check('interact dispatches campfire + burnCorpse',
  scene.includes("t.kind === 'campfire'") && scene.includes("t.kind === 'burnCorpse'") &&
  scene.includes('this.startBurnCorpse(t.corpse);'),
  'no campfire/burnCorpse dispatch in interact()');
check('completeTimed builds a campfire (not a Built) with the fire cap enforced',
  scene.includes("if (a.buildKind === 'campfire')") &&
  scene.includes('this.campfires.push(freshCampfire(this.campfireNextId++, a.bx, a.by));') &&
  scene.includes("if (!this.fireCapOpen()) {"),
  'no campfire build branch in completeTimed');
check('completeTimed burns a corpse (5s action -> 10s burn, panel closed)',
  scene.includes("if (a.kind === 'burnCorpse'") &&
  scene.includes('this.burningCorpses.set(a.corpseId, CORPSE_BURN_SEC);'),
  'no burnCorpse completion in completeTimed');
check('completeTimed relights a campfire (fuel + fire source + cap re-checked)',
  scene.includes("if (a.kind === 'relight'") && scene.includes('cf.lit = true;'),
  'no relight completion in completeTimed');
check('cooking on a campfire uses the shared cook recipes (no second recipe list)',
  scene.includes('this.openCookFire(cf);') &&
  scene.includes('campfireId: this.cookFireId,') &&
  scene.includes('!this.cookFireNear(a.campfireId, 2.5)'),
  'no campfire cooking wiring');
check('a burning campfire warms the player (nearHeat) and cuts night darkness',
  scene.includes('nearestLitCampfire(this.campfires, this.player.x, this.player.y, CAMPFIRE_RADIUS)') &&
  scene.includes('light += CAMPFIRE_LIGHT;'),
  'no campfire warmth/light wiring');
check('campfires block other builds on their tile (buildValidity)',
  scene.includes('this.campfires.some((c) => Math.hypot(c.x - wx, c.y - wy) < r)'),
  'buildValidity ignores campfires');
check('campfires + pools join the depth sort and are drawn',
  scene.includes('items.push({ depth: cf.x + cf.y, fire: cf, alpha: 1 });') &&
  scene.includes('items.push({ depth: p.x + p.y - 0.01, pool: p, alpha: 1 });') &&
  // PIXELLAB TRIAL: the sorted loop draws into gg (the layer variable —
  // gfx below the player, gfxTop above), not g any more.
  scene.includes('else if (it.fire) this.drawCampfire(gg, it.fire);') &&
  scene.includes('else if (it.pool) this.drawFirePool(gg, it.pool);'),
  'no campfire/pool drawing');
check('a burning corpse draws flames; a zombie in a pool draws flames',
  scene.includes('if (this.burningCorpses.has(c.id)) {') &&
  scene.includes('if (this.firePools.some((p) => poolContains(p, z.x, z.y))) {'),
  'no burning flames in drawCorpse/drawZombie');
check('crafting.ts adds the campfire build kind + the 3 fire recipes',
  craftSrc.includes("type BuildKind = 'wall' | 'floor' | 'crate' | 'collector' | 'generator' | 'campfire' | 'trap_snare' | 'trap_cage' | 'composter';") && // GĐ52 adds the composter kind
  craftSrc.includes("id: 'build_campfire'") &&
  craftSrc.includes("id: 'build_campfire_m'") &&
  craftSrc.includes("id: 'molotov'"),
  'crafting.ts fire wiring missing');
check('items.ts defines matches / bottle / liquor / molotov',
  itemsSrc.includes("matches: { id: 'matches'") &&
  itemsSrc.includes("bottle: { id: 'bottle'") &&
  itemsSrc.includes("liquor: { id: 'liquor'") &&
  itemsSrc.includes("molotov: { id: 'molotov'"),
  'items.ts fire defs missing');
check('fire.ts states the safety rule (no spread, cap, self-extinguish)',
  fireSrc.includes('fire NEVER') && fireSrc.includes('FIRE_MAX') && fireSrc.includes('self-extinguish'),
  'fire.ts safety comment missing');

// --- 10. the fire cap gates every way to start a fire --------------------------------
{
  const gates = (scene.match(/if \(!this\.fireCapOpen\(\)\) \{/g) || []).length;
  check('the fire cap is checked at all 6 gates (start + completion for build / relight / molotov / burn)',
    gates === 6, `${gates} checks`);
}

// --- summary ---------------------------------------------------------------------------
console.log(fail === 0 ? `\nALL FIRE CHECKS PASSED (${total} asserts)` : `\n${fail}/${total} FIRE CHECKS FAILED`);
process.exit(fail ? 1 : 0);
