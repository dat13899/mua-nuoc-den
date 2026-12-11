// loop4-forage check (node, no browser): foraging + trapping for
// the 3D game. Runtime test of the pure module
// src/renderer3d/forage3d.ts (bundled with esbuild, same pattern as
// check_farming3d.mjs) + static wiring asserts on
// src/renderer3d/main3d.ts and README.md (main3d touches
// document/THREE/WebGL at top level, so the DOM wiring itself is
// asserted statically; the eye-check after deploy covers the real
// behaviour).
//
// What it pins (numbers mirror the old 2D design + Zomboid vanilla):
// - forage: 40% base +4%/Survival level above Lv.1, +10% day
//   (06-18h) / -10% night, +4%/erosion stage (cap +16%), cap 85%;
//   table berries 40% 1-2 / mushroom 25% 1-2 / herbs 10% /
//   lemongrass 5% / branch 10% 1-2 / stone 5% / worm 5% 1-2;
//   15% of mushrooms are poisonous (eat raw: always sickens,
//   +30 poison fresh; cooking makes them safe);
// - erosion stage mirrors 2D (stage 1 day 31, 2 day 61, 3 day 121,
//   4 day 241); spoil: berries/mushroom 2 days, herbs/lemongrass
//   5 days (2D shelfLifeMin);
// - traps: max 5, snare 2 branch + 1 rope, bird trap 1 branch +
//   1 thread; daily check, base 25% +3%/level +15% grass +15%
//   water +15% worm / +10% berries bait +5%/animal nearby (cap
//   +15%), cap 85%; unbaited never catches; mouse any level, bird
//   Lv.2+, rabbit Lv.3+, squirrel Lv.5+; rabbit 2 meat + 1 pelt,
//   bird 1 meat + 2 feathers; 50% break after a catch;
//   per-zone save (snapshot/merge, same pattern as generators).
// Fail-on-old: FAILS on master d886b9b (no forage3d.ts at all).
// Run: node scripts/check_forage3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// --- bundle the pure module (fail-on-old: missing on master d886b9b) ---
const out = join(tmpdir(), 'check-forage3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-forage3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: forage3d module missing/unbundlable (old code has no foraging): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.rollForageFind !== 'function' || typeof M.tickTrapDay !== 'function') {
  console.log('FAIL: forage3d exports missing (rollForageFind / tickTrapDay)');
  process.exit(1);
}
const {
  FORAGE3D, TRAPS3D, TRAP_ANIMALS_3D, TRAP_CRAFT_3D, TRAP_KIND_NAME_3D,
  TRAP_KIND_ITEM_3D,
  erosionStageForDay3D, forageBonus3D, forageFindChance3D,
  isDayForageHour3D, rollForageFind, toxicMushroomEat3D,
  trapAnimalById3D, trapAnimalBonus3D, trapBaitBonus3D,
  trapBreaksAfterCatch3D, trapCatchChance3D, trapLabel3D,
  canPlaceTrapAt3D, newTrap3D, pickTrapAnimal3D, tickTrapDay,
  advanceTraps, snapshotTrapStore, trapsForZone, mergeTrapSave,
  tryTrapInteract3D, tryForageInteract3D,
  COOK_RECIPES_3D, COOKING_ITEMS, SPOIL_DAYS_3D, SPOILABLE_IDS_3D,
  spoilStage3D,
} = M;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Deterministic rng from a fixed draw sequence (repeats last). */
function seqRng(seq) {
  let i = 0;
  return () => seq[Math.min(i++, seq.length - 1)];
}

// --- erosion stage (mirrors 2D EROSION_STAGE_FIRST_DAY) -------------------
check('erosionStageForDay3D: day 1/30 -> 0, 31 -> 1, 61 -> 2, 121 -> 3, 241/500 -> 4',
  erosionStageForDay3D(1) === 0 && erosionStageForDay3D(30) === 0 &&
  erosionStageForDay3D(31) === 1 && erosionStageForDay3D(60) === 1 &&
  erosionStageForDay3D(61) === 2 && erosionStageForDay3D(121) === 3 &&
  erosionStageForDay3D(241) === 4 && erosionStageForDay3D(500) === 4, '');
check('forageBonus3D: stage 0 -> 0, 1 -> +4%, 4 -> +16% (capped), 9 -> +16%',
  approx(forageBonus3D(0), 0) && approx(forageBonus3D(1), 0.04) &&
  approx(forageBonus3D(4), 0.16) && approx(forageBonus3D(9), 0.16), '');
check('isDayForageHour3D: 06-17 day, 18/05 night',
  isDayForageHour3D(6) && isDayForageHour3D(17) && !isDayForageHour3D(18) && !isDayForageHour3D(5) && !isDayForageHour3D(23), '');

// --- forage find chance ------------------------------------------------------
check('forageFindChance3D: Lv.1 noon stage 0 -> 50% (40+10)',
  approx(forageFindChance3D(12, 1, 0), 0.5), forageFindChance3D(12, 1, 0));
check('forageFindChance3D: Lv.1 night stage 0 -> 30% (40-10)',
  approx(forageFindChance3D(2, 1, 0), 0.3), forageFindChance3D(2, 1, 0));
check('forageFindChance3D: Lv.4 noon stage 1 -> 66% (40+12+10+4)',
  approx(forageFindChance3D(12, 4, 1), 0.66), forageFindChance3D(12, 4, 1));
check('forageFindChance3D: rises with Survival level',
  forageFindChance3D(12, 10, 0) > forageFindChance3D(12, 1, 0), '');
check('forageFindChance3D: capped at 85% (Lv.10 noon stage 4)',
  forageFindChance3D(12, 10, 4) === 0.85, forageFindChance3D(12, 10, 4));
check('FORAGE3D: 30 game-minutes per attempt, +10 XP (+5 on find)',
  FORAGE3D.minutes === 30 && FORAGE3D.xpPerAttempt === 10 && FORAGE3D.xpPerFind === 5, '');

// --- forage roll (deterministic sequences) ------------------------------------
check('rollForageFind: rng 0.9 fails at 50% (null)',
  rollForageFind(() => 0.9, 12, 1, 0) === null, '');
check('rollForageFind: [0.1, 0.1, 0.1] -> berries x1',
  JSON.stringify(rollForageFind(seqRng([0.1, 0.1, 0.1]), 12, 1, 0)) === JSON.stringify({ id: 'berries', count: 1 }), '');
check('rollForageFind: [0.1, 0.1, 0.9] -> berries x2',
  rollForageFind(seqRng([0.1, 0.1, 0.9]), 12, 1, 0)?.count === 2, '');
check('rollForageFind: [0.1, 0.5, 0.1, 0.1] -> toxic mushroom (15% band)',
  rollForageFind(seqRng([0.1, 0.5, 0.1, 0.1]), 12, 1, 0)?.id === 'mushroom_toxic', '');
check('rollForageFind: [0.1, 0.5, 0.1, 0.5] -> safe mushroom',
  rollForageFind(seqRng([0.1, 0.5, 0.1, 0.5]), 12, 1, 0)?.id === 'mushroom', '');
check('rollForageFind: [0.1, 0.7] -> herbs x1',
  JSON.stringify(rollForageFind(seqRng([0.1, 0.7]), 12, 1, 0)) === JSON.stringify({ id: 'herbs', count: 1 }), '');
check('rollForageFind: [0.1, 0.77] -> lemongrass x1',
  rollForageFind(seqRng([0.1, 0.77]), 12, 1, 0)?.id === 'lemongrass', '');
check('rollForageFind: [0.1, 0.85, 0.0] -> branch x1',
  rollForageFind(seqRng([0.1, 0.85, 0.0]), 12, 1, 0)?.id === 'branch', '');
check('rollForageFind: [0.1, 0.92] -> stone x1',
  rollForageFind(seqRng([0.1, 0.92]), 12, 1, 0)?.id === 'stone', '');
check('rollForageFind: [0.1, 0.97, 0.9] -> worm x2',
  JSON.stringify(rollForageFind(seqRng([0.1, 0.97, 0.9]), 12, 1, 0)) === JSON.stringify({ id: 'worm', count: 2 }), '');
{
  const mc = (hour, level, stage, seed, N = 20000) => {
    const rnd = mulberry32(seed);
    let found = 0;
    for (let i = 0; i < N; i++) if (rollForageFind(rnd, hour, level, stage)) found++;
    return found / N;
  };
  const rate = (name, got, want, tol = 0.02) =>
    check(`Monte Carlo ${name}: measured ${(100 * got).toFixed(1)}% vs design ${(100 * want).toFixed(0)}%`,
      Math.abs(got - want) < tol, `${(100 * got).toFixed(1)}%`);
  rate('noon Lv.1 find rate', mc(12, 1, 0, 801), 0.5);
  rate('night Lv.1 find rate', mc(2, 1, 0, 802), 0.3);
  rate('noon Lv.10 stage 4 find rate (capped)', mc(12, 10, 4, 803), 0.85);
  // Toxic share: ~15% of mushroom finds are poisonous.
  const rnd = mulberry32(804);
  let mush = 0, toxic = 0;
  for (let i = 0; i < 20000; i++) {
    const f = rollForageFind(rnd, 12, 1, 0);
    if (f && (f.id === 'mushroom' || f.id === 'mushroom_toxic')) { mush++; if (f.id === 'mushroom_toxic') toxic++; }
  }
  check(`toxic share of mushrooms ~15% (got ${(100 * toxic / mush).toFixed(1)}% of ${mush})`,
    toxic / mush > 0.12 && toxic / mush < 0.18, `${(100 * toxic / mush).toFixed(1)}%`);
}

// --- toxic mushroom eating ------------------------------------------------------
check('toxicMushroomEat3D: fresh +15 food, -5 hp, +30 poison (always sickens)',
  JSON.stringify(toxicMushroomEat3D('fresh')) === JSON.stringify({ food: 15, hp: -5, poison: 30 }), '');
check('toxicMushroomEat3D: stale +8/+40, rotten +5/+50',
  toxicMushroomEat3D('stale').food === 8 && toxicMushroomEat3D('stale').poison === 40 &&
  toxicMushroomEat3D('rotten').food === 5 && toxicMushroomEat3D('rotten').poison === 50, '');

// --- forage spoil (cooking3d table) ----------------------------------------------
check('spoil: berries/mushroom 2 days, herbs/lemongrass 5 days (2D shelfLife)',
  SPOIL_DAYS_3D.berries === 2 && SPOIL_DAYS_3D.mushroom === 2 &&
  SPOIL_DAYS_3D.mushroom_toxic === 2 && SPOIL_DAYS_3D.herbs === 5 &&
  SPOIL_DAYS_3D.lemongrass === 5, JSON.stringify(SPOIL_DAYS_3D));
check('spoil: 17 spoilable ids now (6 old + 5 forage + 1 seasonal banh_chung + 1 hanoifood bread + 2 preserve salted meat/fish + 2 chicken egg/boiled_egg)',
  SPOILABLE_IDS_3D.length === 17 && SPOILABLE_IDS_3D.includes('berries') &&
  SPOILABLE_IDS_3D.includes('mushroom_toxic') && SPOILABLE_IDS_3D.includes('lemongrass') &&
  SPOILABLE_IDS_3D.includes('banh_chung') && SPOILABLE_IDS_3D.includes('bread') &&
  SPOILABLE_IDS_3D.includes('egg') && SPOILABLE_IDS_3D.includes('boiled_egg'), SPOILABLE_IDS_3D.join());
check('spoil: berries day 1-2 fresh, day 3 stale, day 5 rotten',
  spoilStage3D('berries', 1, 2) === 'fresh' && spoilStage3D('berries', 1, 3) === 'stale' &&
  spoilStage3D('berries', 1, 5) === 'rotten', '');
check('spoil: herbs day 5 fresh, day 6 stale, day 11 rotten',
  spoilStage3D('herbs', 1, 5) === 'fresh' && spoilStage3D('herbs', 1, 6) === 'stale' &&
  spoilStage3D('herbs', 1, 11) === 'rotten', '');
check('cooking: grilled_mushroom recipe exists (toxic mushroom -> safe dish)',
  COOK_RECIPES_3D.some((r) => r.id === 'grilled_mushroom' && r.needs.join() === 'mushroom_toxic' && r.makes === 'cooked_mushroom' && r.minutes === 10),
  COOK_RECIPES_3D.map((r) => r.id).join());
check('cooking: cooked_mushroom dish +30/+8 (safe, beats canned food)',
  COOKING_ITEMS.cooked_mushroom.food === 30 && COOKING_ITEMS.cooked_mushroom.hp === 8, '');

// --- trap defs -------------------------------------------------------------------
check('TRAPS3D: max 5 traps, reach 2.8m, base 25%, cap 85%, break 50%',
  TRAPS3D.maxTraps === 5 && TRAPS3D.reach === 2.8 && TRAPS3D.baseChance === 0.25 &&
  TRAPS3D.cap === 0.85 && TRAPS3D.breakChance === 0.5, '');
check('TRAP_CRAFT_3D: snare 2 branch + 1 rope, bird 1 branch + 1 thread, both Survival 1',
  TRAP_CRAFT_3D.snare.branch === 2 && TRAP_CRAFT_3D.snare.rope === 1 && TRAP_CRAFT_3D.snare.thread === 0 &&
  TRAP_CRAFT_3D.bird.branch === 1 && TRAP_CRAFT_3D.bird.rope === 0 && TRAP_CRAFT_3D.bird.thread === 1 &&
  TRAP_CRAFT_3D.snare.minSurvival === 1 && TRAP_CRAFT_3D.bird.minSurvival === 1, '');
check('TRAP_KIND_NAME_3D / items: snare = Bẫy thỏ / trap_snare, bird = Bẫy chim / trap_bird',
  TRAP_KIND_NAME_3D.snare === 'Bẫy thỏ' && TRAP_KIND_NAME_3D.bird === 'Bẫy chim' &&
  TRAP_KIND_ITEM_3D.snare === 'trap_snare' && TRAP_KIND_ITEM_3D.bird === 'trap_bird', '');
check('TRAP_ANIMALS_3D: mouse Lv.1/1 meat, bird Lv.2/1, rabbit Lv.3/2, squirrel Lv.5/1',
  trapAnimalById3D('mouse').minLevel === 1 && trapAnimalById3D('mouse').meat === 1 &&
  trapAnimalById3D('bird').minLevel === 2 && trapAnimalById3D('bird').meat === 1 &&
  trapAnimalById3D('rabbit').minLevel === 3 && trapAnimalById3D('rabbit').meat === 2 &&
  trapAnimalById3D('squirrel').minLevel === 5 && trapAnimalById3D('squirrel').meat === 1, '');

// --- trap catch chance ------------------------------------------------------------
check('trapCatchChance3D: Lv.1 no bonus -> 25%',
  approx(trapCatchChance3D(1, 0, 0, 0), 0.25), trapCatchChance3D(1, 0, 0, 0));
check('trapCatchChance3D: Lv.1 grass+water+worm bait -> 70%',
  approx(trapCatchChance3D(1, 0.3, 0.15, 0), 0.7), trapCatchChance3D(1, 0.3, 0.15, 0));
check('trapCatchChance3D: Lv.1 berries bait -> 35% (25+10)',
  approx(trapCatchChance3D(1, 0, 0.1, 0), 0.35), '');
check('trapCatchChance3D: rises with Survival level (+3%/level)',
  approx(trapCatchChance3D(4, 0, 0, 0), 0.34), trapCatchChance3D(4, 0, 0, 0));
check('trapCatchChance3D: capped at 85% (Lv.10, all bonuses)',
  trapCatchChance3D(10, 0.3, 0.15, 0.15) === 0.85, trapCatchChance3D(10, 0.3, 0.15, 0.15));
check('trapBaitBonus3D: worm +15%, berries +10%, none 0',
  approx(trapBaitBonus3D('worm'), 0.15) && approx(trapBaitBonus3D('berries'), 0.1) &&
  trapBaitBonus3D(null) === 0, '');
check('trapAnimalBonus3D: 0 -> 0, 1 -> +5%, 3 -> +15% (capped), 10 -> +15%',
  trapAnimalBonus3D(0) === 0 && approx(trapAnimalBonus3D(1), 0.05) &&
  approx(trapAnimalBonus3D(3), 0.15) && approx(trapAnimalBonus3D(10), 0.15), '');

// --- trap animal pick ---------------------------------------------------------------
check('pickTrapAnimal3D: Lv.1 snare -> always mouse',
  pickTrapAnimal3D(() => 0.99, 1, 'snare') === 'mouse', '');
check('pickTrapAnimal3D: Lv.3 snare rng 0.9 -> rabbit (mouse .55 / rabbit .30)',
  pickTrapAnimal3D(() => 0.9, 3, 'snare') === 'rabbit', '');
check('pickTrapAnimal3D: Lv.2 bird trap rng 0.5 -> bird (mouse .30 / bird .35)',
  pickTrapAnimal3D(() => 0.5, 2, 'bird') === 'bird', '');
check('pickTrapAnimal3D: Lv.1 bird trap -> mouse (bird needs Lv.2)',
  pickTrapAnimal3D(() => 0.99, 1, 'bird') === 'mouse', '');
check('trapBreaksAfterCatch3D: rng 0.4 breaks, 0.6 survives (50%)',
  trapBreaksAfterCatch3D(() => 0.4) === true && trapBreaksAfterCatch3D(() => 0.6) === false, '');

// --- canPlaceTrapAt ------------------------------------------------------------------
const grassWorld = {
  isWater: () => false,
  isInsideBuilding: () => false,
  roadEdgeDist: () => 5,
  builtNear: () => false,
  trapNear: () => false,
  inBounds: () => true,
};
check('canPlaceTrapAt: grass is OK', canPlaceTrapAt3D(10.5, 10.5, grassWorld, 0).ok, '');
check('canPlaceTrapAt: refuses at 5 traps (max)',
  !canPlaceTrapAt3D(10.5, 10.5, grassWorld, 5).ok &&
  canPlaceTrapAt3D(10.5, 10.5, grassWorld, 4).ok, '');
check('canPlaceTrapAt: refuses water / indoors / road / built-on / another trap / out of bounds',
  !canPlaceTrapAt3D(10.5, 10.5, { ...grassWorld, isWater: () => true }, 0).ok &&
  !canPlaceTrapAt3D(10.5, 10.5, { ...grassWorld, isInsideBuilding: () => true }, 0).ok &&
  !canPlaceTrapAt3D(10.5, 10.5, { ...grassWorld, roadEdgeDist: () => 0 }, 0).ok &&
  !canPlaceTrapAt3D(10.5, 10.5, { ...grassWorld, builtNear: () => true }, 0).ok &&
  !canPlaceTrapAt3D(10.5, 10.5, { ...grassWorld, trapNear: () => true }, 0).ok &&
  !canPlaceTrapAt3D(10.5, 10.5, { ...grassWorld, inBounds: () => false }, 0).ok, '');

// --- daily trap ticks -----------------------------------------------------------------
const noBonus = () => ({ siteBonus: 0, animalBonus: 0 });
const fullBonus = () => ({ siteBonus: 0.3, animalBonus: 0.15 });
{
  // Baited trap, Lv.10, full bonuses: 85% — rng 0.1 catches a mouse.
  const t = newTrap3D(1, 10.5, 10.5, 'snare', 1, 'hoang-cau', 0.3);
  t.bait = 'worm';
  const caught = tickTrapDay([t], 2, 10, fullBonus, seqRng([0.1, 0.1]));
  check('tickTrapDay: baited trap catches (85% roll, rng 0.1)',
    caught.length === 1 && t.caught === 'mouse' && t.bait === null && t.lastCheckDay === 2, `${t.caught}/${t.bait}/${t.lastCheckDay}`);
  // Unbaited trap never rolls: check stays pending.
  const u = newTrap3D(2, 12.5, 10.5, 'snare', 1, 'hoang-cau', 0);
  const caughtU = tickTrapDay([u], 2, 10, fullBonus, seqRng([0.01, 0.01]));
  check('tickTrapDay: unbaited trap never catches, check stays pending',
    caughtU.length === 0 && u.caught === null && u.lastCheckDay === 1, `${u.lastCheckDay}`);
  // Already-caught trap is left alone.
  const c = newTrap3D(3, 14.5, 10.5, 'bird', 1, 'hoang-cau', 0);
  c.bait = 'berries'; c.caught = 'bird'; c.lastCheckDay = 1;
  tickTrapDay([c], 2, 10, fullBonus, seqRng([0.01]));
  check('tickTrapDay: trap holding a catch is not re-rolled', c.caught === 'bird' && c.lastCheckDay === 1, '');
  // Miss keeps the bait for tomorrow.
  const m = newTrap3D(4, 16.5, 10.5, 'snare', 1, 'hoang-cau', 0);
  m.bait = 'berries';
  const caughtM = tickTrapDay([m], 2, 1, noBonus, seqRng([0.99]));
  check('tickTrapDay: miss (rng 0.99 > 35%) keeps bait, advances check day',
    caughtM.length === 0 && m.bait === 'berries' && m.lastCheckDay === 2, `${m.bait}/${m.lastCheckDay}`);
  // Same-day re-tick is a no-op (one check per day, even on approach).
  const caughtAgain = tickTrapDay([m], 2, 1, noBonus, seqRng([0.01]));
  check('tickTrapDay: same-day re-tick is a no-op', caughtAgain.length === 0 && m.lastCheckDay === 2, '');
}
{
  // advanceTraps: 3 missed days advance the check day to today.
  const t = newTrap3D(1, 10.5, 10.5, 'snare', 1, 'hoang-cau', 0);
  t.bait = 'worm';
  const caught = advanceTraps([t], 3, 4, 1, noBonus, seqRng([0.99]));
  check('advanceTraps(3 days, all miss): lastCheckDay reaches today, no catch',
    caught.length === 0 && t.lastCheckDay === 4, `${t.lastCheckDay}`);
  // Miss, miss, catch on day 3.
  const t2 = newTrap3D(2, 12.5, 10.5, 'bird', 1, 'hoang-cau', 0);
  t2.bait = 'berries';
  const caught2 = advanceTraps([t2], 3, 4, 1, noBonus, seqRng([0.99, 0.99, 0.1, 0.1]));
  check('advanceTraps(3 days): catches on day 3 (rng 0.1 < 35%)',
    caught2.length === 1 && t2.caught === 'mouse' && t2.lastCheckDay === 4, `${t2.caught}/${t2.lastCheckDay}`);
  check('advanceTraps(0 days) is a no-op', (() => {
    const t3 = newTrap3D(3, 14.5, 10.5, 'snare', 1, 'hoang-cau', 0);
    t3.bait = 'worm';
    return advanceTraps([t3], 0, 4, 1, noBonus, seqRng([0.01])).length === 0 && t3.lastCheckDay === 1;
  })(), '');
}

// --- trap labels -----------------------------------------------------------------------
{
  const t = newTrap3D(1, 0.5, 0.5, 'snare', 1, 'hoang-cau', 0);
  check('trapLabel3D: unbaited mentions no bait', trapLabel3D(t).includes('chưa có mồi'), trapLabel3D(t));
  t.bait = 'worm';
  check('trapLabel3D: baited mentions bait', trapLabel3D(t).includes('Giun'), trapLabel3D(t));
  t.caught = 'rabbit'; t.bait = null;
  check('trapLabel3D: caught mentions the rabbit + harvest', trapLabel3D(t).includes('Thỏ') && trapLabel3D(t).includes('thu hoạch'), trapLabel3D(t));
}

// --- per-zone save store (loop3-gen-vanish pattern) ----------------------------------------
{
  const a = newTrap3D(1, 10.5, 10.5, 'snare', 1, 'hoang-cau', 0.15);
  a.bait = 'worm';
  const b = newTrap3D(2, 20.5, 20.5, 'bird', 1, 'pho-co', 0);
  let store = snapshotTrapStore([], 'hoang-cau', [a]);
  store = snapshotTrapStore(store, 'pho-co', [b]);
  check('snapshotTrapStore: keeps both zones', store.length === 2, `${store.length}`);
  check('trapsForZone: filters by zone', trapsForZone(store, 'hoang-cau').length === 1 && trapsForZone(store, 'pho-co')[0].kind === 'bird', '');
  // Re-snapshot one zone replaces only that zone's entries.
  const a2 = newTrap3D(1, 10.5, 10.5, 'snare', 1, 'hoang-cau', 0.15);
  a2.bait = null; a2.caught = 'mouse';
  store = snapshotTrapStore(store, 'hoang-cau', [a2]);
  check('snapshotTrapStore: re-snapshot replaces the zone, keeps the other',
    store.length === 2 && trapsForZone(store, 'hoang-cau')[0].caught === 'mouse' &&
    trapsForZone(store, 'pho-co').length === 1, '');
  // Merge a save: dedup < 0.6 m, zone-less entries take the save zone.
  const merged = mergeTrapSave(store, [
    { x: 10.5, z: 10.5, kind: 'snare', zone: 'hoang-cau' },
    { x: 30.5, z: 30.5, kind: 'bird' },
    { x: 40.5, z: 40.5, kind: 'not-a-trap' },
    { x: NaN, z: 1, kind: 'snare' },
  ], 'bach-mai');
  check('mergeTrapSave: dedups the near-duplicate, adds the new one in the save zone, drops junk',
    merged.length === 3 && merged.some((t) => t.x === 30.5 && t.zone === 'bach-mai'), `${merged.length}`);
  check('mergeTrapSave: bad kind / NaN coords dropped',
    !merged.some((t) => t.x === 40.5) && !merged.some((t) => Number.isNaN(t.x)), '');
}

// --- S5: tryTrapInteract3D with a mock host --------------------------------
// The moved [E] action runs in node against a fake world: inventory map,
// live trap list, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const inv = new Map([['trap_snare', 1], ['worm', 1], ['berries', 0]]);
    const traps = [];
    const toasts = [];
    let nextId = 1;
    const host = {
      nearestTrap: (_x, _z) => traps[0] ?? null,
      digSpot: () => ({ x: 0, z: 0 }),
      isForageGround: () => over.forageGround ?? true,
      placeCheck: () => over.placeCheck ?? { ok: true, reason: '' },
      trapCount: () => traps.length,
      blockedByContainerOrDoor: () => over.blockedByDoor ?? false,
      checkOnApproach: () => {},
      siteBonusAt: () => 0.15,
      animalBonus: () => 0,
      survivalLevel: () => 1,
      nextTrapId: () => nextId++,
      addTrap: (t) => { traps.push(t); },
      removeTrap: (t) => { const i = traps.indexOf(t); if (i >= 0) traps.splice(i, 1); },
      trapChanged: () => {},
      fits: () => over.fits ?? true,
      itemWeight: () => 0.2,
      itemName: (id) => id,
      addItem: (id, qty) => { inv.set(id, (inv.get(id) ?? 0) + qty); return true; },
      removeItem: (id, qty) => { const n = inv.get(id) ?? 0; if (n < qty) return false; inv.set(id, n - qty); return true; },
      toast: (m) => { toasts.push(m); },
      chime: () => {},
      addSurvivalXp: () => {},
      persist: () => {},
      blocked: () => over.blocked ?? false,
      zoneSlug: () => 'pho-co',
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      trap: host,
    };
    return { inv, traps, toasts, host, ctx };
  };
  // Place a held snare.
  const w1 = makeWorld();
  check('S5 tryTrapInteract3D: places a held snare on forage ground',
    tryTrapInteract3D(w1.ctx) === true && w1.traps.length === 1 && w1.traps[0].kind === 'snare' &&
    (w1.inv.get('trap_snare') ?? 0) === 0 && w1.toasts.some((m) => m.includes('Đã đặt Bẫy thỏ')),
    `${w1.traps.length} traps, toasts=${w1.toasts.join('|')}`);
  // Bait it with a worm (worm first).
  check('S5 tryTrapInteract3D: baits an unbaited trap with a worm',
    tryTrapInteract3D(w1.ctx) === true && w1.traps[0].bait === 'worm' && (w1.inv.get('worm') ?? 0) === 0, '');
  // A baited trap reports its catch chance.
  check('S5 tryTrapInteract3D: baited trap reports the daily chance',
    tryTrapInteract3D(w1.ctx) === true && w1.toasts.some((m) => m.includes('tỉ lệ dính')), '');
  // Collect a caught rabbit: 2 meat + 1 pelt, trap unbaited again.
  // (The trap itself may break 50% after a catch — hold the object
  // reference instead of reading traps[0] after the call.)
  const w2 = makeWorld();
  tryTrapInteract3D(w2.ctx);
  const w2trap = w2.traps[0];
  w2trap.caught = 'rabbit';
  check('S5 tryTrapInteract3D: collects a caught rabbit (2 meat + 1 pelt)',
    tryTrapInteract3D(w2.ctx) === true && w2trap.caught === null &&
    (w2.inv.get('raw_meat') ?? 0) === 2 && (w2.inv.get('rabbit_pelt') ?? 0) === 1, '');
  // Overweight bag refuses the harvest (no partial add, no dupe).
  const w3 = makeWorld({ fits: false });
  tryTrapInteract3D(w3.ctx);
  w3.traps[0].caught = 'mouse';
  check('S5 tryTrapInteract3D: overweight bag refuses the harvest',
    tryTrapInteract3D(w3.ctx) === true && w3.traps[0].caught === 'mouse' &&
    (w3.inv.get('raw_meat') ?? 0) === 0 && w3.toasts.some((m) => m.includes('Túi quá nặng')), '');
  // No trap held and none near: nothing to do.
  const w4 = makeWorld();
  w4.inv.set('trap_snare', 0);
  check('S5 tryTrapInteract3D: no trap held, none near -> false',
    tryTrapInteract3D(w4.ctx) === false && w4.traps.length === 0, '');
  // Blocked world (dead / driving / no map): nothing happens.
  const w5 = makeWorld({ blocked: true });
  check('S5 tryTrapInteract3D: blocked world -> false, no trap placed',
    tryTrapInteract3D(w5.ctx) === false && w5.traps.length === 0, '');
  // A container/door in reach claims [E] before a placed trap.
  const w6 = makeWorld({ blockedByDoor: true });
  tryTrapInteract3D(w6.ctx);
  check('S5 tryTrapInteract3D: container/door near a placed trap -> [E] yields (false)',
    tryTrapInteract3D(w6.ctx) === false, '');
  // Unbaited trap with no bait in the bag is picked back up.
  const w7 = makeWorld();
  tryTrapInteract3D(w7.ctx);
  w7.inv.set('worm', 0);
  check('S5 tryTrapInteract3D: unbaited trap + no bait -> picked back up',
    tryTrapInteract3D(w7.ctx) === true && w7.traps.length === 0 && (w7.inv.get('trap_snare') ?? 0) === 1, '');
}

// --- S6c2: tryForageInteract3D with a mock host ------------------------------
// The moved [E] action runs in node against a fake world: inventory map,
// clock/medical recorders, toast sink. Math.random is stubbed with a
// fixed draw sequence for the find roll (restored after each test).
{
  const makeWorld = (over = {}) => {
    const inv = new Map();
    const toasts = [];
    const clockCalls = [];
    const medCalls = [];
    const xpCalls = [];
    const gameOvers = [];
    let persisted = 0;
    const host = {
      isForageGround: (_x, _z) => over.forageGround ?? true,
      survivalLevel: () => over.level ?? 1,
      advanceClock: (mins) => { clockCalls.push(mins); },
      advanceMedical: (mins) => { medCalls.push(mins); return over.medicalDeath ?? false; },
      gameOver: (msg) => { gameOvers.push(msg); },
      addItem: (id, qty) => {
        if (over.addItemFail) return false;
        inv.set(id, (inv.get(id) ?? 0) + qty);
        return true;
      },
      addSurvivalXp: (n) => { xpCalls.push(n); },
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      persist: () => { persisted++; },
      blocked: () => over.blocked ?? false,
      driving: () => over.driving ?? false,
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      forage: host,
    };
    return { inv, toasts, clockCalls, medCalls, xpCalls, gameOvers, host, ctx, get persisted() { return persisted; } };
  };
  const withRandom = (seq, fn) => {
    const real = Math.random;
    Math.random = seqRng(seq);
    try { return fn(); } finally { Math.random = real; }
  };
  // Day hour on forage ground: clock +30, medical tick +30, true.
  const w1 = makeWorld();
  check('S6c2 tryForageInteract3D: day forage advances clock + medical 30 min',
    tryForageInteract3D(w1.ctx) === true && w1.clockCalls.join() === '30' && w1.medCalls.join() === '30', '');
  // Not forage ground: nothing happens.
  const w2 = makeWorld({ forageGround: false });
  check('S6c2 tryForageInteract3D: not forage ground -> false, no clock advance',
    tryForageInteract3D(w2.ctx) === false && w2.clockCalls.length === 0, '');
  // Blocked world: nothing happens.
  const w3 = makeWorld({ blocked: true });
  check('S6c2 tryForageInteract3D: blocked world -> false',
    tryForageInteract3D(w3.ctx) === false && w3.clockCalls.length === 0, '');
  // Forced find (draw 0.1 < 50% chance, then 0.1 -> berries): item + XP.
  const w4 = makeWorld();
  const r4 = withRandom([0.1, 0.1, 0.5], () => tryForageInteract3D(w4.ctx));
  check('S6c2 tryForageInteract3D: forced find adds berries + find XP',
    r4 === true && (w4.inv.get('berries') ?? 0) >= 1 && w4.xpCalls.includes(FORAGE3D.xpPerFind) &&
    w4.toasts.some((m) => m.includes('Hái được')), `${[...w4.inv.entries()]}`);
  // Forced miss (draw 0.9 >= 50%): true, no item, toast says nothing found.
  const w5 = makeWorld();
  const r5 = withRandom([0.9], () => tryForageInteract3D(w5.ctx));
  check('S6c2 tryForageInteract3D: forced miss -> true, no item, toast reports the chance',
    r5 === true && w5.inv.size === 0 && w5.toasts.some((m) => m.includes('không tìm thấy gì')), '');
  // Forced toxic mushroom (find, 0.5 -> mushroom branch, 0.1 < 15% toxic).
  const w6 = makeWorld();
  const r6 = withRandom([0.1, 0.5, 0.1], () => tryForageInteract3D(w6.ctx));
  check('S6c2 tryForageInteract3D: forced toxic mushroom warns about poison',
    r6 === true && (w6.inv.get('mushroom_toxic') ?? 0) >= 1 &&
    w6.toasts.some((m) => m.includes('Nấm độc')), '');
  // Medical tick kills (Knox): game over, no find roll.
  const w7 = makeWorld({ medicalDeath: true });
  check('S6c2 tryForageInteract3D: Knox death during forage -> game over',
    tryForageInteract3D(w7.ctx) === true && w7.gameOvers.some((m) => m.includes('nhiễm Knox')) &&
    w7.inv.size === 0, '');
  // Bag full (addItem fails): still true, no find XP.
  const w8 = makeWorld({ addItemFail: true });
  const r8 = withRandom([0.1, 0.1, 0.5], () => tryForageInteract3D(w8.ctx));
  check('S6c2 tryForageInteract3D: bag full -> true, no find XP',
    r8 === true && !w8.xpCalls.includes(FORAGE3D.xpPerFind), '');
}

// --- wiring in the live game ---------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotest driver sống ở đây
const forage3d = readFileSync('src/renderer3d/forage3d.ts', 'utf8');
const farmingSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8'); // S6c2: farm/fishing entries live here
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

check('wiring: main3d imports forage3d', main3d.includes("from './forage3d'"), '');
check('wiring: catalog has all 11 forage/trap items',
  ['berries', 'mushroom', 'mushroom_toxic', 'herbs', 'lemongrass', 'branch', 'stone',
   'trap_snare', 'trap_bird', 'rabbit_pelt', 'feather']
    .every((id) => main3d.includes(`id: '${id}'`)), '');
check('wiring: lemongrass is a med that cuts poison (-12)',
  sliceBetween(main3d, "id === 'lemongrass'", "function renderInventoryModal").includes('deep.poison = Math.max(0, deep.poison - 12)'), '');
check('wiring: toxic mushroom eaten raw always poisons (toxicMushroomEat3D)',
  main3d.includes("id === 'mushroom_toxic'") && main3d.includes('toxicMushroomEat3D(stage)'), '');
check('wiring: registry routes traps (80), then farming (90), then foraging (95), then fishing-cast (100)',
  (() => {
    // S5: the trap entry lives in forage3d.ts (registerTrapInteracts),
    // S6c2: farm + fishing-cast live in farming3d.ts — merge all
    // tables, sort by priority.
    const regPairs = [
      ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...forage3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...farmingSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ].map((m) => [m[1], Number(m[2])]).sort((a, b) => a[1] - b[1]);
    const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
    return pri('trap') === 80 && pri('farm') === 90 && pri('forage') === 95 && pri('fishing-cast') === 100;
  })(), '');
check('wiring: S5 trap entry lives in forage3d.ts, registered at boot in main3d.ts',
  forage3d.includes('export function registerTrapInteracts()') &&
  forage3d.includes("id: 'trap', priority: 80") &&
  main3d.includes('registerTrapInteracts();') &&
  !main3d.includes('function tryTrapInteract('), '');
check('wiring: autotest drives the trap through the real module action (S11: autotest3d.ts)',
  autoSrc.includes('tryTrapInteract3D(this.h.buildInteractCtx())'), '');
check('wiring: farm plot digging declines on forage ground (parks forage instead)',
  sliceBetween(farmingSrc, 'export function tryFarmInteract3D', 'export function registerFarmInteracts').includes('isForageGround(spot.x, spot.z)) return false'), '');
check('wiring: forage advances the clock 30 game-minutes + medical tick',
  sliceBetween(forage3d, 'export function tryForageInteract3D', 'export function registerForageInteracts').includes('FORAGE3D.minutes') &&
  sliceBetween(forage3d, 'export function tryForageInteract3D', 'export function registerForageInteracts').includes('advanceMedical(FORAGE3D.minutes)'), '');
check('wiring: forage prompt shows on park/grass landuse',
  /id: 'forage', priority: 95, group: 'terrain'/.test(forage3d) && forage3d.includes("prompt: () => '🌿 [E] Hái lượm (30 phút)'"), '');
check('wiring: traps tick every frame on day change (worldSim.tickTrapDays in animate, S10d)',
  main3d.includes('worldSim.tickTrapDays();'), '');
check('wiring: trap rolls on approach (worldSim.checkTrapOnApproach in animate, S10d)',
  main3d.includes('worldSim.checkTrapOnApproach(nearT)'), '');
check('wiring: trap collect gives meat + pelt/feather, 50% break (trapBreaksAfterCatch3D)',
  forage3d.includes('trapBreaksAfterCatch3D(Math.random)') && main3d.includes("'rabbit_pelt'") && main3d.includes("'feather'"), '');
check('wiring: baiting prefers worms, then berries (trap bait)',
  sliceBetween(forage3d, 'function tryTrapInteract3D', 'function registerTrapInteracts').includes("countItem('worm') > 0") &&
  sliceBetween(forage3d, 'function tryTrapInteract3D', 'function registerTrapInteracts').includes("countItem('berries') > 0"), '');
check('wiring: trap placement is gated on forage ground (no [E] steal in town)',
  sliceBetween(forage3d, 'function tryTrapInteract3D', 'function registerTrapInteracts').includes('isForageGround(spot.x, spot.z)) return false'), '');
check('wiring: craft modal has both trap recipes + trap list',
  main3d.includes("id: 'trap_snare'") && main3d.includes("id: 'trap_bird'") &&
  main3d.includes('Bẫy đã đặt'), '');
check('wiring: save stores traps, load merges them (no version bump)',
  forage3d.includes('traps: ctx.traps!.traps()') && forage3d.includes('mergeTrapSave([], data.traps') &&
  main3d.includes('v: 5,'), '');
check('wiring: loadZone rebuilds trap visuals on both paths',
  main3d.includes('refreshTrapVisuals();'), '');
check('wiring: README documents 3D foraging/trapping',
  readme.includes('Hái lượm & bẫy thú 3D'), '');

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
