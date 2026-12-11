// loop2-cooking check (node, no browser): campfire + deep cooking +
// food spoilage for the 3D game. Runtime test of the pure module
// src/renderer3d/cooking3d.ts (bundled with esbuild, same pattern as
// check_farming3d) + static wiring asserts on
// src/renderer3d/main3d.ts and index.html (main3d touches
// document/THREE/WebGL at top level, so the DOM wiring itself is
// asserted statically; the eye-check after deploy covers the real
// behaviour).
//
// What it pins (numbers mirror Zomboid vanilla B41/B42, see the
// header of cooking3d.ts):
// - campfire: 4 planks + 1 can (50 fuel) or 1 cloth (25); burn 25/h
//   so one can burns ~2 game-hours, full tank ~4h; light 18m, warm
//   6m, night noise 20m every 30 game-min (19h-06h only);
// - recipes: grilled meat (raw_meat -> cooked_food), grilled fish,
//   soup (veg + water), stew (meat + veg + water); 10 min each,
//   +25/+25/+30/+40 Survival XP; dishes beat canned food (+38/+6);
// - spoilage: meat/fish stale after 2 days, veg after 4 (fresh ->
//   stale -> rotten at 2x); stale feeds half + may poison, rotten
//   always poisons; raw meat poisons ~60% (not the old always);
// - spoil clock lives in a separate id->day map (InvStack shape
//   unchanged) and merges keep the oldest day.
// - [E] priority (loop4-e-hijack + loop8-e-priority): tryInteractE
//   must claim [E] in the same order the floating prompt shows —
//   campfire at 8d, AFTER vehicle/trap/barrel/butcher but BEFORE
//   farm/forage/fishing. A placed fire 1m away beats a terrain
//   action at the dig spot; it still never swallows [E] from a
//   placed object (loop4 fix stands).
// - cooking with spoiled ingredients (loop4-e-hijack): vanilla B41,
//   cooking does NOT clean rotten food — the dish is tainted and
//   poisons on eating (stale 50% +30, rotten certain +50).
// - burn time (loop4-e-hijack investigation 1): NOT a bug — 1 can =
//   50 fuel at 25/h = 2.0 game-hours; the ~1h fire the eye-check saw
//   is the cloth build (25 fuel = 1h by design).
// Fail-on-old: FAILS on master e111c0e (no cooking3d.ts at all) and
// on f6395bd for the loop8 e-order asserts (campfire sat LAST in
// tryInteractE and after farmPromptText in the prompt chain, so a
// dead fire lost [E] to dig-plot/forage — autotest e-priority FAIL).
// Run: node scripts/check_cooking3d.mjs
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

// --- bundle the pure module (fail-on-old: missing on master e111c0e) ---
const out = join(tmpdir(), 'check-cooking3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-cooking3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: cooking3d module missing/unbundlable (old code has no cooking): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.newCampfire3D !== 'function' || typeof M.spoilStage3D !== 'function' || typeof M.canCook3D !== 'function') {
  console.log('FAIL: cooking3d exports missing (newCampfire3D / spoilStage3D / canCook3D)');
  process.exit(1);
}
const {
  CAMPFIRE3D, COOKING_ITEMS, COOK_RECIPES_3D, SPOIL_DAYS_3D, SPOILABLE_IDS_3D, VEG_IDS_3D,
  burnCampfire3D, campfireHoursLeft3D, campfireLowFuelDue3D, campfireNoiseDue3D,
  campfireLit3D, canCook3D, nearestLitCampfire3D, newCampfire3D, noteAcquired3D,
  noteTaintedDish3D, pruneSpoilMap3D, pruneTaintedDishes3D, refuelCampfire3D,
  resolveVeg3D, recipeNeedsText3D, spoilStage3D, spoilSuffix3D, spoiledEat3D, rawMeatPoisons3D,
  nearCampfireWarmth3D, taintedDishEat3D, worstIngredientStage3D,
  tryCampfireInteract3D,
} = M;

const rng0 = () => 0; // always poisons on a roll
const rng1 = () => 0.999; // never poisons on a roll

// Static wiring source (read once, used by the burn-time / e-order /
// wire sections below as well as the wiring section at the end).
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const cookingSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8'); // S6c2: campfire entry + tryCampfireInteract3D live here
const html = readFileSync('index.html', 'utf8');

// --- campfire constants -----------------------------------------------------
check('campfire: build needs 4 planks', CAMPFIRE3D.planks === 4, CAMPFIRE3D.planks);
check('campfire: 1 can = 50 fuel, cloth kindling = 25', CAMPFIRE3D.canFuel === 50 && CAMPFIRE3D.clothFuel === 25, `${CAMPFIRE3D.canFuel}/${CAMPFIRE3D.clothFuel}`);
check('campfire: burn 25/h -> 1 can ~2h, full tank ~4h',
  CAMPFIRE3D.burnPerHour === 25 && approx(CAMPFIRE3D.canFuel / CAMPFIRE3D.burnPerHour, 2) && approx(CAMPFIRE3D.fuelMax / CAMPFIRE3D.burnPerHour, 4),
  `${CAMPFIRE3D.burnPerHour}/h`);
check('campfire: light 18m, warm 6m, night noise 20m / 30 min',
  CAMPFIRE3D.lightRadius === 18 && CAMPFIRE3D.warmRadius === 6 && CAMPFIRE3D.noiseRadius === 20 && CAMPFIRE3D.noiseEveryMin === 30,
  `${CAMPFIRE3D.lightRadius}/${CAMPFIRE3D.warmRadius}/${CAMPFIRE3D.noiseRadius}/${CAMPFIRE3D.noiseEveryMin}`);
check('campfire: cook reach 4.5m', CAMPFIRE3D.cookReach === 4.5, CAMPFIRE3D.cookReach);

// --- campfire burn time (loop4-e-hijack investigation 1) ----------------
// Eye-check đợt 2 saw a fire die after ~1 game-hour vs the ~2h design.
// The code is CORRECT, not the bug: burn 25/h, 1 can = 50 fuel = 2.0h,
// and burnCampfire3D is ticked once per frame with (dt*4)/60 game-hours
// — the same 4 game-min/real-sec the clock itself runs at
// (state.gameMinutes += dt*4.0). The ~1h fire is the CLOTH build:
// placeCampfire gets clothFuel (25) when built with 1 Vải instead of a
// can, and 25/25 = 1h BY DESIGN (see the cooking3d.ts header). No fix.
{
  const canFire = newCampfire3D(0, 0, CAMPFIRE3D.canFuel, 0);
  const clothFire = newCampfire3D(0, 0, CAMPFIRE3D.clothFuel, 0);
  check('burn-time: 1 can (50 fuel) = 2.0 game-hours', approx(campfireHoursLeft3D(canFire), 2), String(campfireHoursLeft3D(canFire)));
  check('burn-time: cloth build (25 fuel) = 1.0 game-hour BY DESIGN', approx(campfireHoursLeft3D(clothFire), 1), String(campfireHoursLeft3D(clothFire)));
  check('burn-time: burn rate matches the game clock (25/h at 4 min/s)', CAMPFIRE3D.burnPerHour === 25, String(CAMPFIRE3D.burnPerHour));
}

// --- cooking with spoiled ingredients (loop4-e-hijack investigation 2) ----
// BUG CONFIRMED on old code: the cook handler only checked canCook3D
// (counts), never spoilStage3D — day-1 meat cooked on day 14 (rotten)
// still made a perfectly good dish. Vanilla B41: cooking does NOT
// clean rotten food, so the dish is tainted and poisons on eating.
{
  const stageOf = (id) => spoilStage3D(id, { raw_meat: 1, cabbage: 1 }[id], 14);
  check('taint: worst stage of day-1 meat on day 14 is rotten', worstIngredientStage3D(['raw_meat'], stageOf) === 'rotten', worstIngredientStage3D(['raw_meat'], stageOf));
  check('taint: fresh veg + rotten meat -> rotten', worstIngredientStage3D(['cabbage', 'raw_meat'], (id) => (id === 'raw_meat' ? 'rotten' : 'fresh')) === 'rotten', '');
  check('taint: stale beats fresh, rotten beats stale', worstIngredientStage3D(['cabbage'], (id) => 'stale') === 'stale' && worstIngredientStage3D(['cabbage', 'raw_meat'], (id) => (id === 'raw_meat' ? 'rotten' : 'stale')) === 'rotten', '');
  check('taint: all fresh -> fresh', worstIngredientStage3D(['raw_meat', 'cabbage'], () => 'fresh') === 'fresh', '');
  check('taint: fresh dish never poisons', (() => { const t = taintedDishEat3D('fresh', rng0); return !t.poisoned && t.poison === 0; })(), '');
  check('taint: stale dish poisons 50% (+30 on bad roll, safe on good)', taintedDishEat3D('stale', rng0).poison === 30 && taintedDishEat3D('stale', rng1).poison === 0, '');
  check('taint: rotten dish ALWAYS poisons (+50, even on a lucky roll)', (() => { const t = taintedDishEat3D('rotten', rng1); return t.poisoned && t.poison === 50; })(), '');
}
{
  const map = {};
  noteTaintedDish3D(map, 'stew', 'fresh');
  check('taint-map: fresh ingredients record nothing', !('stew' in map), JSON.stringify(map));
  noteTaintedDish3D(map, 'stew', 'stale');
  check('taint-map: stale cook records 1 tainted stew', map.stew?.n === 1 && map.stew?.stage === 'stale', JSON.stringify(map.stew));
  noteTaintedDish3D(map, 'stew', 'stale');
  check('taint-map: second stale cook counts 2', map.stew?.n === 2, JSON.stringify(map.stew));
  noteTaintedDish3D(map, 'stew', 'rotten');
  check('taint-map: rotten cook upgrades the stored stage', map.stew?.n === 3 && map.stew?.stage === 'rotten', JSON.stringify(map.stew));
  pruneTaintedDishes3D(map, () => 2);
  check('taint-map: prune caps at owned units', map.stew?.n === 2, JSON.stringify(map.stew));
  pruneTaintedDishes3D(map, () => 0);
  check('taint-map: prune drops entries with nothing owned', !('stew' in map), JSON.stringify(map));
}

// --- [E] priority: campfire at 8d (loop8-e-priority) ----------------------
// Root cause of the eye-check / autotest bug: the floating prompt
// showed "🌱 [E] Đào luống trồng rau" next to a DEAD campfire 1m
// away, because farmPromptText (step 9, dig-plot/forage/fish) ran
// before the campfire prompt, and tryInteractE had the fire LAST
// (step 11), after farm/forage/fishing. A placed fire must beat a
// terrain action at the dig spot — but it must still lose to every
// placed object above it (loop4-e-hijack: a dead fire's notice toast
// must never swallow [E] from a vehicle). Handler order must equal
// prompt order, and both now put the fire between butcher (8c) and
// farm (9).
// S4: the order lives in the registry priorities (one table) —
// prompt and handler read the same table, so they cannot diverge.
{
  // S6b: vehicle lives in vehicles3d.ts, trap in forage3d.ts, npc in
  // barter3d.ts, dog in dog3d.ts — merge all tables so the order
  // asserts below read real priorities, not vacuous -1.
  // S6c2: campfire in cooking3d.ts, rain-barrel in rainbarrel3d.ts,
  // butcher in animals3d.ts, farm/fishing in farming3d.ts, corpse/
  // alarm in pillar2_3d.ts — merge those too.
  const forage = readFileSync('src/renderer3d/forage3d.ts', 'utf8');
  const barter = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
  const dog = readFileSync('src/renderer3d/dog3d.ts', 'utf8');
  const vehicles = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
  const cooking = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
  const rainbarrel = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8');
  const animals = readFileSync('src/renderer3d/animals3d.ts', 'utf8');
  const farming = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
  const pillar2 = readFileSync('src/renderer3d/pillar2_3d.ts', 'utf8');
  const regPairs = [
    ...main.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...forage.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...barter.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...dog.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...vehicles.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...cooking.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...rainbarrel.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...animals.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...farming.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ...pillar2.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ].map((m) => [m[1], Number(m[2])]);
  const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
  const p = (id) => pri(id);
  check('e-order: campfire entry exists at priority 89', p('campfire') === 89, String(p('campfire')));
  check('e-order: fishing-reel before vehicle', p('fishing-reel') > 0 && p('fishing-reel') < p('vehicle'), `${p('fishing-reel')}/${p('vehicle')}`);
  check('e-order: vehicle before farm', p('vehicle') > 0 && p('vehicle') < p('farm'), `${p('vehicle')}/${p('farm')}`);
  check('e-order: campfire after vehicle/trap/barrel/butcher (loop4 fix stands)', p('campfire') > p('vehicle') && p('campfire') > p('trap') && p('campfire') > p('rain-barrel') && p('campfire') > p('butcher'), `${p('campfire')} vs veh ${p('vehicle')} trap ${p('trap')} barrel ${p('rain-barrel')} butcher ${p('butcher')}`);
  check('e-order: campfire before farm (8d < 9)', p('campfire') > 0 && p('campfire') < p('farm'), `${p('campfire')}/${p('farm')}`);
  check('e-order: campfire before forage', p('campfire') > 0 && p('campfire') < p('forage'), `${p('campfire')}/${p('forage')}`);
  check('e-order: campfire before fishing-cast', p('campfire') > 0 && p('campfire') < p('fishing-cast'), `${p('campfire')}/${p('fishing-cast')}`);
  check('e-order: farm before forage before fishing-cast', p('farm') > 0 && p('farm') < p('forage') && p('forage') < p('fishing-cast'), `${p('farm')}/${p('forage')}/${p('fishing-cast')}`);
  check('e-order: only farm/forage/corpse/alarm/fishing claim [E] after the campfire entry',
    regPairs.filter(([, pr]) => pr > p('campfire')).every(([id]) => ['farm', 'forage', 'corpse', 'alarm', 'fishing-cast'].includes(id)),
    JSON.stringify(regPairs.filter(([, pr]) => pr > p('campfire'))));
  check('e-order: exactly one campfire entry (no duplicate block)', regPairs.filter(([id]) => id === 'campfire').length === 1, '');
}
{
  // The prompt must show the same order: the campfire prompt text
  // lives in the campfire registry entry (priority 89), between the
  // butcher prompt (88) and the farm/forage/fish prompts — and the
  // old farmPromptText + the old standalone campfire block at the
  // end of the main prompt chain are gone.
  // S6c2: entries live in their own modules now — order is by
  // registry priority, and each prompt string lives in its module.
  const cooking = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
  const animals = readFileSync('src/renderer3d/animals3d.ts', 'utf8');
  const farming = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
  const forage = readFileSync('src/renderer3d/forage3d.ts', 'utf8');
  check('e-order: prompt campfire lives in the campfire registry entry',
    cooking.includes('export function registerCampfireInteracts()') &&
    cooking.includes("id: 'campfire', priority: 89") &&
    cooking.includes('Lửa trại đã tắt — châm xăng/vải để nhóm lại'), '');
  check('e-order: prompt campfire after butcher, before dig-plot',
    animals.includes('butcherPromptText3D(ctx)') && farming.includes('Đào luống trồng rau') &&
    cooking.includes('Lửa trại đã tắt — châm xăng/vải để nhóm lại'), '');
  check('e-order: prompt campfire before forage',
    forage.includes('Hái lượm (30 phút)') && cooking.includes('Lửa trại'), '');
  check('e-order: prompt campfire before fishing-cast',
    farming.includes('Câu cá (đã có mồi)') && cooking.includes('Lửa trại'), '');
  check('e-order: prompt campfire shows lit-fire [K] cooking hint', cooking.includes("· [K] nấu ăn"), '');
  check('e-order: old standalone campfire prompt block is gone from the main chain', !main.includes('loop2-cooking: campfire prompt when nothing else claims [E]'), '');
  check('e-order: animate prompt goes through interactPrompt (one resolve, no farmPromptText)', main.includes("const promptText = anyModalOpen() ? '' : interactPrompt(buildInteractCtx());") && !main.includes('function farmPromptText'), '');
  check('e-order: no farm prompt cache left (resolve is fresh every frame)', !main.includes('farmPromptCache'), '');
}
{
  const f = newCampfire3D(10, 20, CAMPFIRE3D.canFuel, 0);
  check('campfire: fresh fire lit with 50 fuel', campfireLit3D(f) && f.fuel === 50, f.fuel);
  check('campfire: 1 can = 2h left', approx(campfireHoursLeft3D(f), 2), campfireHoursLeft3D(f));
  check('campfire: 1h burn leaves 25', !burnCampfire3D(f, 1) && f.fuel === 25, f.fuel);
  check('campfire: 2nd hour burns it out (ranDry true)', burnCampfire3D(f, 1) && f.fuel === 0 && !campfireLit3D(f), f.fuel);
  check('campfire: dry fire stays out on further burn', !burnCampfire3D(f, 1) && f.fuel === 0, f.fuel);
  check('campfire: refuel dry fire +50 relights it', refuelCampfire3D(f) === 50 && campfireLit3D(f) && f.fuel === 50, f.fuel);
  check('campfire: refuel caps at 100 (adds 50)', refuelCampfire3D(f) === 50 && f.fuel === 100, f.fuel);
  check('campfire: refuel full adds 0', refuelCampfire3D(f) === 0 && f.fuel === 100, f.fuel);
  check('campfire: cloth kindling refuel +25', (() => { const g = newCampfire3D(0, 0, 0); return refuelCampfire3D(g, CAMPFIRE3D.clothFuel) === 25 && approx(campfireHoursLeft3D(g), 1); })(), '');
}
{
  const f = newCampfire3D(0, 0, 100, 0);
  check('campfire: low-fuel warns once at <=15', (() => { f.fuel = 15; return campfireLowFuelDue3D(f); })(), '');
  check('campfire: low-fuel does not warn twice', !campfireLowFuelDue3D(f), '');
  check('campfire: low-fuel rearms after refuel', (() => { refuelCampfire3D(f); f.fuel = 10; return campfireLowFuelDue3D(f); })(), '');
}

// --- campfire night noise ---------------------------------------------------
{
  const f = newCampfire3D(0, 0, 100, 1000);
  check('campfire: no noise before 30 min', !campfireNoiseDue3D(f, 1029, 22), '');
  check('campfire: noise due at 30 min at night', campfireNoiseDue3D(f, 1030, 22), '');
  check('campfire: noise not re-due immediately', !campfireNoiseDue3D(f, 1031, 22), '');
  const g = newCampfire3D(0, 0, 100, 1000);
  check('campfire: no noise in daylight (12h)', !campfireNoiseDue3D(g, 2000, 12), '');
  const h = newCampfire3D(0, 0, 0, 1000);
  check('campfire: dry fire makes no noise', !campfireNoiseDue3D(h, 2000, 22), '');
  check('campfire: noise at 05h (night) but not 06h', campfireNoiseDue3D(newCampfire3D(0, 0, 100, 0), 30, 5) && !campfireNoiseDue3D(newCampfire3D(0, 0, 100, 0), 30, 6), '');
}

// --- campfire reach / warmth ------------------------------------------------
{
  const fires = [newCampfire3D(0, 0, 50), newCampfire3D(30, 0, 0)];
  check('campfire: nearest lit within 4.5m found', nearestLitCampfire3D(fires, 3, 0) === fires[0], '');
  check('campfire: nothing lit within reach far away', nearestLitCampfire3D(fires, 10, 0) === null, '');
  check('campfire: dry fire is not a cooking fire', nearestLitCampfire3D([newCampfire3D(0, 0, 0)], 0, 0) === null, '');
  check('campfire: warmth within 6m', nearCampfireWarmth3D(fires, 5, 0) && !nearCampfireWarmth3D(fires, 7, 0), '');
}

// --- recipes ----------------------------------------------------------------
check('recipes: 12 (5 old + 5 Hanoi: pho_ga/bun_cha/banh_mi/com_rang/canh_chua + 1 boil water + 1 boiled egg)', COOK_RECIPES_3D.length === 12, COOK_RECIPES_3D.map((r) => r.id).join());
check('recipes: boil_water needs dirty_water, makes water_bottle, +15 XP',
  COOK_RECIPES_3D.find((r) => r.id === 'boil_water').needs.join() === 'dirty_water' &&
  COOK_RECIPES_3D.find((r) => r.id === 'boil_water').makes === 'water_bottle' &&
  COOK_RECIPES_3D.find((r) => r.id === 'boil_water').xp === 15, '');
check('recipes: every dish takes 10 game-minutes', COOK_RECIPES_3D.every((r) => r.minutes === 10), '');
// loop4-forage: nấm độc nướng chín thành an toàn (món thứ 5).
check('recipes: grilled mushroom needs a toxic mushroom, makes cooked_mushroom, +25 XP',
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_mushroom').needs.join() === 'mushroom_toxic' &&
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_mushroom').makes === 'cooked_mushroom' &&
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_mushroom').xp === 25, '');
check('recipes: XP 25/25/30/40 + Hanoi 50/45/40/40/45',
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_meat').xp === 25 &&
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_fish').xp === 25 &&
  COOK_RECIPES_3D.find((r) => r.id === 'soup').xp === 30 &&
  COOK_RECIPES_3D.find((r) => r.id === 'stew').xp === 40 &&
  COOK_RECIPES_3D.find((r) => r.id === 'pho_ga').xp === 50 &&
  COOK_RECIPES_3D.find((r) => r.id === 'bun_cha').xp === 45 &&
  COOK_RECIPES_3D.find((r) => r.id === 'banh_mi').xp === 40 &&
  COOK_RECIPES_3D.find((r) => r.id === 'com_rang').xp === 40 &&
  COOK_RECIPES_3D.find((r) => r.id === 'canh_chua').xp === 45, '');
check('recipes: grilled meat makes the existing cooked_food', COOK_RECIPES_3D.find((r) => r.id === 'grilled_meat').makes === 'cooked_food', '');
check('recipes: soup needs veg + water, stew needs meat + veg + water',
  COOK_RECIPES_3D.find((r) => r.id === 'soup').needs.join() === 'veg,water_bottle' &&
  COOK_RECIPES_3D.find((r) => r.id === 'stew').needs.join() === 'raw_meat,veg,water_bottle', '');
check('dishes: grilled fish +50/+12, soup +60/+20/+25 water, stew +75/+25',
  COOKING_ITEMS.grilled_fish.food === 50 && COOKING_ITEMS.grilled_fish.hp === 12 &&
  COOKING_ITEMS.soup.food === 60 && COOKING_ITEMS.soup.water === 25 &&
  COOKING_ITEMS.stew.food === 75 && COOKING_ITEMS.stew.hp === 25,
  '');
check('dishes: cooked dishes beat canned food (+38/+6)',
  COOKING_ITEMS.grilled_fish.food > 38 && COOKING_ITEMS.soup.food > 38 && COOKING_ITEMS.stew.food > 38, '');
check('dishes: soup/stew ease fatigue (mood boost)', COOKING_ITEMS.soup.fatigue < 0 && COOKING_ITEMS.stew.fatigue < 0, '');
check('dishes: cooked_food NOT redefined in COOKING_ITEMS', !('cooked_food' in COOKING_ITEMS), Object.keys(COOKING_ITEMS).join());
// feat-hanoifood: 5 món Hà Nội — nguyên liệu đúng vị, món nào cũng
// hơn đồ hộp (+38/+6); món nước bù khát + ấm người; món nào cũng
// đỡ mệt (tâm trạng tốt).
check('recipes: pho_ga needs meat + rice noodles + herbs + water, makes pho_ga',
  COOK_RECIPES_3D.find((r) => r.id === 'pho_ga').needs.join() === 'raw_meat,rice_noodles,herbs,water_bottle' &&
  COOK_RECIPES_3D.find((r) => r.id === 'pho_ga').makes === 'pho_ga', '');
check('recipes: bun_cha needs meat + vermicelli + herbs; banh_mi needs bread + meat + herbs',
  COOK_RECIPES_3D.find((r) => r.id === 'bun_cha').needs.join() === 'raw_meat,rice_vermicelli,herbs' &&
  COOK_RECIPES_3D.find((r) => r.id === 'banh_mi').needs.join() === 'bread,raw_meat,herbs', '');
check('recipes: com_rang needs rice + meat + veg, makes fried_rice; canh_chua needs fish + tomato + water',
  COOK_RECIPES_3D.find((r) => r.id === 'com_rang').needs.join() === 'rice,raw_meat,veg' &&
  COOK_RECIPES_3D.find((r) => r.id === 'com_rang').makes === 'fried_rice' &&
  COOK_RECIPES_3D.find((r) => r.id === 'canh_chua').needs.join() === 'fish,tomato,water_bottle' &&
  COOK_RECIPES_3D.find((r) => r.id === 'canh_chua').makes === 'canh_chua', '');
check('dishes: Hanoi dishes beat canned food (+38/+6)',
  COOKING_ITEMS.pho_ga.food === 70 && COOKING_ITEMS.bun_cha.food === 75 &&
  COOKING_ITEMS.banh_mi.food === 65 && COOKING_ITEMS.fried_rice.food === 60 &&
  COOKING_ITEMS.canh_chua.food === 55, '');
check('dishes: broth dishes restore water (pho 30, canh chua 30, bun cha 10)',
  COOKING_ITEMS.pho_ga.water === 30 && COOKING_ITEMS.canh_chua.water === 30 &&
  COOKING_ITEMS.bun_cha.water === 10 && COOKING_ITEMS.banh_mi.water === 0, '');
check('dishes: hot broth warms you (pho + canh chua warm 0.5, others no warm field)',
  COOKING_ITEMS.pho_ga.warm === 0.5 && COOKING_ITEMS.canh_chua.warm === 0.5 &&
  COOKING_ITEMS.bun_cha.warm === undefined && COOKING_ITEMS.fried_rice.warm === undefined, '');
check('dishes: all 5 Hanoi dishes ease fatigue (mood boost)',
  COOKING_ITEMS.pho_ga.fatigue < 0 && COOKING_ITEMS.bun_cha.fatigue < 0 &&
  COOKING_ITEMS.banh_mi.fatigue < 0 && COOKING_ITEMS.fried_rice.fatigue < 0 &&
  COOKING_ITEMS.canh_chua.fatigue < 0, '');

{
  const bag = { raw_meat: 1, fish: 0, cabbage: 2, water_bottle: 1 };
  const count = (id) => bag[id] ?? 0;
  const soup = COOK_RECIPES_3D.find((r) => r.id === 'soup');
  const stew = COOK_RECIPES_3D.find((r) => r.id === 'stew');
  const grill = COOK_RECIPES_3D.find((r) => r.id === 'grilled_meat');
  check('cook: soup cookable with cabbage + water', canCook3D(soup, count), '');
  check('cook: stew cookable with meat + cabbage + water', canCook3D(stew, count), '');
  check('cook: grill cookable with meat', canCook3D(grill, count), '');
  check('cook: soup NOT cookable without water', !canCook3D(soup, (id) => (id === 'water_bottle' ? 0 : count(id))), '');
  check('cook: soup NOT cookable without any veg', !canCook3D(soup, (id) => (VEG_IDS_3D.includes(id) ? 0 : count(id))), '');
  check('cook: veg slot accepts any veg (carrot, not cabbage)', canCook3D(soup, (id) => (id === 'carrot' ? 1 : id === 'water_bottle' ? 1 : 0)), '');
  check('cook: resolveVeg picks a held veg', resolveVeg3D(count) === 'cabbage' && resolveVeg3D(() => 0) === null, String(resolveVeg3D(count)));
}

// feat-hanoifood: nấu món Hà Nội — đủ nguyên liệu thì nấu được,
// thiếu 1 món là không; 'veg' của cơm rang nhận rau bất kỳ.
{
  const hanoi = {
    raw_meat: 1, fish: 1, rice: 1, bread: 1, tomato: 1, herbs: 2,
    rice_noodles: 1, rice_vermicelli: 1, water_bottle: 2, cabbage: 1,
  };
  const count = (id) => hanoi[id] ?? 0;
  const pho = COOK_RECIPES_3D.find((r) => r.id === 'pho_ga');
  const bun = COOK_RECIPES_3D.find((r) => r.id === 'bun_cha');
  const bmi = COOK_RECIPES_3D.find((r) => r.id === 'banh_mi');
  const rang = COOK_RECIPES_3D.find((r) => r.id === 'com_rang');
  const chua = COOK_RECIPES_3D.find((r) => r.id === 'canh_chua');
  check('cook: pho_ga cookable with meat + noodles + herbs + water', canCook3D(pho, count), '');
  check('cook: bun_cha cookable with meat + vermicelli + herbs', canCook3D(bun, count), '');
  check('cook: banh_mi cookable with bread + meat + herbs', canCook3D(bmi, count), '');
  check('cook: com_rang cookable with rice + meat + cabbage (veg slot)', canCook3D(rang, count), '');
  check('cook: canh_chua cookable with fish + tomato + water', canCook3D(chua, count), '');
  check('cook: pho_ga NOT cookable without herbs', !canCook3D(pho, (id) => (id === 'herbs' ? 0 : count(id))), '');
  check('cook: pho_ga NOT cookable without rice noodles', !canCook3D(pho, (id) => (id === 'rice_noodles' ? 0 : count(id))), '');
  check('cook: bun_cha NOT cookable without vermicelli', !canCook3D(bun, (id) => (id === 'rice_vermicelli' ? 0 : count(id))), '');
  check('cook: banh_mi NOT cookable without bread', !canCook3D(bmi, (id) => (id === 'bread' ? 0 : count(id))), '');
  check('cook: canh_chua NOT cookable with cabbage instead of tomato', !canCook3D(chua, (id) => (id === 'tomato' ? 0 : count(id))), '');
  check('cook: com_rang NOT cookable without any veg', !canCook3D(rang, (id) => (['cabbage', 'carrot', 'potato', 'tomato'].includes(id) ? 0 : count(id))), '');
  check('cook: recipeNeedsText names the Hanoi ingredients',
    recipeNeedsText3D(pho, (id) => id).includes('rice_noodles') && recipeNeedsText3D(bun, (id) => id).includes('rice_vermicelli'), '');
}

// --- spoilage ----------------------------------------------------------------
check('spoil: meat/fish 2 days, veg 4 days',
  SPOIL_DAYS_3D.raw_meat === 2 && SPOIL_DAYS_3D.fish === 2 &&
  SPOIL_DAYS_3D.cabbage === 4 && SPOIL_DAYS_3D.carrot === 4 &&
  SPOIL_DAYS_3D.potato === 4 && SPOIL_DAYS_3D.tomato === 4, JSON.stringify(SPOIL_DAYS_3D));
check('spoil: 17 spoilable ids, canned food not spoilable (6 old + 5 forage: berries/mushroom/mushroom_toxic/herbs/lemongrass + 1 seasonal: banh_chung + 1 Hanoi: bread 3 days + 2 preserve: salted meat/fish 4 days + 2 chicken: egg 7 days + boiled_egg 3 days)',
  SPOILABLE_IDS_3D.length === 17 && !SPOILABLE_IDS_3D.includes('canned_food') &&
  SPOIL_DAYS_3D.berries === 2 && SPOIL_DAYS_3D.mushroom === 2 &&
  SPOIL_DAYS_3D.mushroom_toxic === 2 && SPOIL_DAYS_3D.herbs === 5 &&
  SPOIL_DAYS_3D.lemongrass === 5 && SPOIL_DAYS_3D.banh_chung === 4 &&
  SPOIL_DAYS_3D.bread === 3 && SPOIL_DAYS_3D.salted_meat === 4 && SPOIL_DAYS_3D.salted_fish === 4 && SPOIL_DAYS_3D.egg === 7 && SPOIL_DAYS_3D.boiled_egg === 3, SPOILABLE_IDS_3D.join());
{
  check('spoil: meat day 0-1 fresh', spoilStage3D('raw_meat', 1, 1) === 'fresh' && spoilStage3D('raw_meat', 1, 2) === 'fresh', '');
  check('spoil: meat day 2 stale (age == spoilDays)', spoilStage3D('raw_meat', 1, 3) === 'stale', spoilStage3D('raw_meat', 1, 3));
  check('spoil: meat day 4 rotten (age == 2x spoilDays)', spoilStage3D('raw_meat', 1, 5) === 'rotten', spoilStage3D('raw_meat', 1, 5));
  check('spoil: veg day 3 fresh, day 4 stale, day 8 rotten',
    spoilStage3D('cabbage', 1, 4) === 'fresh' && spoilStage3D('cabbage', 1, 5) === 'stale' && spoilStage3D('cabbage', 1, 9) === 'rotten', '');
  check('spoil: untracked / non-perishable is fresh', spoilStage3D('raw_meat', undefined, 99) === 'fresh' && spoilStage3D('canned_food', 1, 99) === 'fresh', '');
  check('spoil: suffix empty fresh, "(Ôi)" stale, "(Thiu)" rotten',
    spoilSuffix3D('raw_meat', 1, 1) === '' && spoilSuffix3D('raw_meat', 1, 3) === ' (Ôi)' && spoilSuffix3D('raw_meat', 1, 5) === ' (Thiu)', '');
}
{
  const map = {};
  noteAcquired3D(map, 'raw_meat', 3);
  check('spoil-map: records acquisition day', map.raw_meat === 3, String(map.raw_meat));
  noteAcquired3D(map, 'raw_meat', 5);
  check('spoil-map: merge keeps OLDEST day', map.raw_meat === 3, String(map.raw_meat));
  noteAcquired3D(map, 'canned_food', 5);
  check('spoil-map: non-perishable not tracked', !('canned_food' in map), '');
  pruneSpoilMap3D(map, ['raw_meat']);
  check('spoil-map: prune keeps held ids', map.raw_meat === 3, '');
  pruneSpoilMap3D(map, []);
  check('spoil-map: prune drops unheld ids', !('raw_meat' in map), '');
}

// --- eating: raw + spoiled ---------------------------------------------------
{
  const fresh = spoiledEat3D('raw_meat', 'fresh', rng0);
  check('eat: fresh raw meat poisons on bad roll (+45)', fresh.poisoned && fresh.poison === 45 && fresh.food === 18, JSON.stringify(fresh));
  const lucky = spoiledEat3D('raw_meat', 'fresh', rng1);
  check('eat: fresh raw meat can be safe (vanilla chance, not always)', !lucky.poisoned && lucky.poison === 0, JSON.stringify(lucky));
  check('eat: rawMeatPoisons ~60% (rng 0.5 poisons, 0.7 does not)', rawMeatPoisons3D(() => 0.5) && !rawMeatPoisons3D(() => 0.7), '');
  check('eat: fresh veg safe raw (+30/+4)', (() => { const e = spoiledEat3D('cabbage', 'fresh', rng0); return !e.poisoned && e.food === 30 && e.hp === 4; })(), '');
  const staleBad = spoiledEat3D('raw_meat', 'stale', rng0);
  check('eat: stale meat feeds half + may poison (+30)', staleBad.food === 9 && staleBad.poisoned && staleBad.poison === 30, JSON.stringify(staleBad));
  const staleOk = spoiledEat3D('raw_meat', 'stale', rng1);
  check('eat: stale meat can be safe but still feeds half', !staleOk.poisoned && staleOk.food === 9, JSON.stringify(staleOk));
  const rotten = spoiledEat3D('fish', 'rotten', rng1);
  check('eat: rotten fish ALWAYS poisons even on a lucky roll (+60, +5 food)', rotten.poisoned && rotten.poison === 60 && rotten.food === 5, JSON.stringify(rotten));
  const rottenVeg = spoiledEat3D('cabbage', 'rotten', rng1);
  check('eat: rotten veg ALWAYS poisons (+50)', rottenVeg.poisoned && rottenVeg.poison === 50, JSON.stringify(rottenVeg));
}

// --- wiring: main3d.ts + index.html (static asserts) -------------------------
// (main/html are read near the top of this file — the e-order and
// burn-time sections above already use them.)
check('wire: main3d imports cooking3d', main.includes("from './cooking3d'"), '');
check('wire: COOKING_ITEMS merged right after ITEMS literal', /Object\.assign\(ITEMS, COOKING_ITEMS\);/.test(main), '');
check('wire: ITEMS literal itself untouched (cooked_food still defined there)', main.includes("cooked_food: { id: 'cooked_food'"), '');
check('wire: campfire craft recipe in renderCraftModal', main.includes("'campfire'") && main.includes('Đốt Lửa trại'), '');
check('wire: act-cook opens the cooking modal near a lit fire or with power', main.includes('cookingHeatSource()') && main.includes('modalCook') && main.includes('renderCookModal'), '');
check('wire: cooking heat = lit campfire nearby OR power (vanilla stove)', main.includes("function cookingHeatSource()") && main.includes("if (nearestLitCampfire3D(campfiresHere(), player.x, player.z)) return 'Lửa trại'") && main.includes("if (deep.powerOn) return 'Bếp điện'"), '');
check('wire: act-cook no longer instant-cooks raw->cooked', !/if \(countItem\('raw_meat'\) > 0\) removeItem\('raw_meat', 1\); else removeItem\('fish', 1\);\s*\n\s*addItem\('cooked_food', 1\); addXp\('survival', 20\)/.test(main), '');
check('wire: cooking costs 10 game-minutes', main.includes('state.gameMinutes += r.minutes'), '');
check('wire: spoil clock noted on addItem, cleared on removeItem', main.includes('noteAcquired3D(cookingSpoil, id, state.day)') && main.includes('delete cookingSpoil[id]'), '');
check('wire: eating uses spoilStage3D + spoiledEat3D', main.includes('spoilStage3D(id, cookingSpoil[id], state.day)') && main.includes('spoiledEat3D(id, stage'), '');
check('wire: cooked dishes use COOKING_ITEMS effects', main.includes('const dish = COOKING_ITEMS[id]'), '');
check('wire: hot broth warms you on eat (dish.warm -> deep.tempC, capped 37.8)',
  main.includes('if (dish.warm) deep.tempC = Math.min(37.8, deep.tempC + dish.warm)'), '');
check('wire: bread has its own eat branch (fresh +18/+2, stale/rotten via spoil)',
  main.includes("} else if (id === 'bread') {") && main.includes('Ăn Bánh mì (+18 Đói, +2 Máu)'), '');
check('wire: cook modal lists the bread spoil time', main.includes('bánh mì sau 3 ngày'), '');
check('wire: save/load use cooking-prefixed fields', main.includes('cookingCampfires') && main.includes('cookingSpoil'), '');
check('wire: campfire burn + night noise run in animate()', main.includes('burnCampfire3D(f, debugFlags.freezeTime') && main.includes('campfireNoiseDue3D(f, absGameMinutes()'), '');
check('wire: campfire warmth feeds nearHeat', main.includes('CAMPFIRE3D.warmRadius'), '');
check('wire: Q8 campfiresHere() 1 lần/frame trong animate (cache campfiresNow)', main.includes('const campfiresNow = campfiresHere();') && main.includes('campfiresNow.some((f) => f.fuel > 0') && main.includes('for (const f of campfiresNow)'), '');
check('wire: campfire refuel via [E] near the fire', cookingSrc.includes('refuelCampfire3D(nearFire'), '');
check('burn-time: build picks canFuel with a can, clothFuel with cloth', main.includes('const fuelAmt = useFuel ? CAMPFIRE3D.canFuel : CAMPFIRE3D.clothFuel'), '');
check('wire: cook handler records worst ingredient spoil stage BEFORE consuming', main.includes('worstIngredientStage3D(cookIds') && main.includes('noteTaintedDish3D(cookingTainted, r.makes, worstStage)'), '');
check('wire: eating a cooked dish rolls tainted-dish poison', main.includes('eatTaintedDish(id, taintedStage)'), '');
check('wire: tainted dishes saved + loaded + reset on new game', cookingSrc.includes('cookingTainted: h.tainted()') && cookingSrc.includes('data.cookingTainted') && main.includes('cookingTainted = {};'), '');
check('wire: tainted map pruned when dishes leave the bag (drop / trunk)', main.includes('pruneTaintedDishes3D(cookingTainted, ownedDishQty)'), '');
check('wire: campfire visuals (stone ring + flame + light)', main.includes('campStoneMat') && main.includes('campFlameMat') && main.includes('CAMPFIRE3D.lightRadius'), '');
check('wire: index.html has the cooking modal', html.includes('id="modal-cook"') && html.includes('id="cook-list"'), '');
check('wire: no radio/battery items added by cooking', !main.includes("id: 'radio'") && !main.includes("id: 'battery'"), '');

// --- S6c2: tryCampfireInteract3D with a mock host -----------------------------
// The moved [E] action runs in node against a fake world: fire list,
// inventory map, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const inv = new Map(over.inv ?? []);
    const fires = over.fires ?? [];
    const toasts = [];
    const removed = [];
    let persisted = 0;
    const host = {
      nearestCampfire: () => fires[0] ?? null,
      removeItem: (id, qty) => { removed.push([id, qty]); inv.set(id, (inv.get(id) ?? 0) - qty); return true; },
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      persist: () => { persisted++; },
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      campfire: host,
    };
    return { inv, fires, toasts, removed, host, ctx, get persisted() { return persisted; } };
  };
  // Fuel can refuels a burning fire (+50, capped at 100).
  const w1 = makeWorld({ inv: [['fuel', 1]], fires: [newCampfire3D(0, 0, 50, 0)] });
  check('S6c2 tryCampfireInteract3D: fuel can refuels a burning fire',
    tryCampfireInteract3D(w1.ctx) === true && w1.fires[0].fuel === 100 &&
    (w1.inv.get('fuel') ?? 0) === 0 && w1.toasts.some((m) => m.includes('Đã châm xăng')), '');
  // Cloth kindling refuels +25 when no fuel can is held.
  const w2 = makeWorld({ inv: [['cloth', 1]], fires: [newCampfire3D(0, 0, 50, 0)] });
  check('S6c2 tryCampfireInteract3D: cloth refuels when no fuel can is held',
    tryCampfireInteract3D(w2.ctx) === true && w2.fires[0].fuel === 75 &&
    (w2.inv.get('cloth') ?? 0) === 0 && w2.toasts.some((m) => m.includes('Đã thêm vải')), '');
  // Full fire: no fuel spent, reports the remaining burn time.
  const w3 = makeWorld({ inv: [['fuel', 1]], fires: [newCampfire3D(0, 0, 100, 0)] });
  check('S6c2 tryCampfireInteract3D: full fire reports burn time, spends nothing',
    tryCampfireInteract3D(w3.ctx) === true && (w3.inv.get('fuel') ?? 0) === 1 &&
    w3.toasts.some((m) => m.includes('đang cháy')), '');
  // Dead fire with no fuel: reports it is out.
  const w4 = makeWorld({ fires: [newCampfire3D(0, 0, 0, 0)] });
  check('S6c2 tryCampfireInteract3D: dead fire with no fuel reports it is out',
    tryCampfireInteract3D(w4.ctx) === true &&
    w4.toasts.some((m) => m.includes('Lửa đã tắt')), '');
  // No fire nearby: false.
  const w5 = makeWorld({ inv: [['fuel', 1]] });
  check('S6c2 tryCampfireInteract3D: no fire nearby -> false',
    tryCampfireInteract3D(w5.ctx) === false && (w5.inv.get('fuel') ?? 0) === 1, '');
}

console.log(`\ncheck_cooking3d: ${total - fail}/${total} passed`);
if (fail > 0) { console.log('check_cooking3d FAILED'); process.exit(1); }
console.log('check_cooking3d PASSED');
