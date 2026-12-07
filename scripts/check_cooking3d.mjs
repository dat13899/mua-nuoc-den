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
// Fail-on-old: FAILS on master e111c0e (no cooking3d.ts at all).
// Run: node scripts/check_cooking3d.mjs
import { buildSync } from 'esbuild';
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
  pruneSpoilMap3D, refuelCampfire3D, resolveVeg3D,
  spoilStage3D, spoilSuffix3D, spoiledEat3D, rawMeatPoisons3D, nearCampfireWarmth3D,
} = M;

const rng0 = () => 0; // always poisons on a roll
const rng1 = () => 0.999; // never poisons on a roll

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

// --- campfire burn / refuel -------------------------------------------------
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
check('recipes: 4 (grilled meat/fish, soup, stew)', COOK_RECIPES_3D.length === 4, COOK_RECIPES_3D.map((r) => r.id).join());
check('recipes: every dish takes 10 game-minutes', COOK_RECIPES_3D.every((r) => r.minutes === 10), '');
check('recipes: XP 25/25/30/40',
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_meat').xp === 25 &&
  COOK_RECIPES_3D.find((r) => r.id === 'grilled_fish').xp === 25 &&
  COOK_RECIPES_3D.find((r) => r.id === 'soup').xp === 30 &&
  COOK_RECIPES_3D.find((r) => r.id === 'stew').xp === 40, '');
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

// --- spoilage ----------------------------------------------------------------
check('spoil: meat/fish 2 days, veg 4 days',
  SPOIL_DAYS_3D.raw_meat === 2 && SPOIL_DAYS_3D.fish === 2 &&
  SPOIL_DAYS_3D.cabbage === 4 && SPOIL_DAYS_3D.carrot === 4 &&
  SPOIL_DAYS_3D.potato === 4 && SPOIL_DAYS_3D.tomato === 4, JSON.stringify(SPOIL_DAYS_3D));
check('spoil: 6 spoilable ids, canned food not spoilable',
  SPOILABLE_IDS_3D.length === 6 && !SPOILABLE_IDS_3D.includes('canned_food'), SPOILABLE_IDS_3D.join());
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
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const html = readFileSync('index.html', 'utf8');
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
check('wire: save/load use cooking-prefixed fields', main.includes('cookingCampfires') && main.includes('cookingSpoil'), '');
check('wire: campfire burn + night noise run in animate()', main.includes('burnCampfire3D(f, debugFreezeTime') && main.includes('campfireNoiseDue3D(f, absGameMinutes()'), '');
check('wire: campfire warmth feeds nearHeat', main.includes('CAMPFIRE3D.warmRadius'), '');
check('wire: campfire refuel via [E] near the fire', main.includes('refuelCampfire3D(nearFire'), '');
check('wire: campfire visuals (stone ring + flame + light)', main.includes('campStoneMat') && main.includes('campFlameMat') && main.includes('CAMPFIRE3D.lightRadius'), '');
check('wire: index.html has the cooking modal', html.includes('id="modal-cook"') && html.includes('id="cook-list"'), '');
check('wire: no radio/battery items added by cooking', !main.includes("id: 'radio'") && !main.includes("id: 'battery'"), '');

console.log(`\ncheck_cooking3d: ${total - fail}/${total} passed`);
if (fail > 0) { console.log('check_cooking3d FAILED'); process.exit(1); }
console.log('check_cooking3d PASSED');
