import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ5 logic self-check (node, no browser): bundles src/food.ts,
// src/items.ts, src/interior.ts and src/crafting.ts with esbuild and
// asserts the cooking / freshness / farming / fishing / foraging logic.
// Run: node scripts/check_phase5.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase5-bundle.mjs');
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
  ITEM_DEFS, Inventory, makeItem, rollLoot, itemDef,
  generateInterior, computeDoor, FURNITURE_NAME,
  RECIPES, canCraft, consumeIngredients, grantResult, countOfDef,
  DISMANTLE_PLANKS,
  // GĐ5
  FRESH, freshnessOf, freshnessState, eatValues,
  COOK_RECIPES, cookRecipeById,
  CROPS, CROP_IDS, CROP_FOOD, FARM, freshPlot, plotKey, growthMult, tickPlot,
  growthStage, isMature, harvestYield, plotLabel, canDigAt,
  FISHING, FISH, isGoodFishingHour, fishChance, rollCatch,
  FORAGE, forageRoll, digWormsRoll,
} = M;

// --- new items ---------------------------------------------------------------
check('GĐ5 food items exist with Zomboid-plausible hunger/weight',
  ITEM_DEFS.rice.hunger === 5 && ITEM_DEFS.rice.weight === 0.5 &&
  ITEM_DEFS.cooked_rice.hunger === 35 && ITEM_DEFS.soup.hunger === 30 && ITEM_DEFS.soup.thirst === 15 &&
  ITEM_DEFS.canned_heated.hunger === 35 && ITEM_DEFS.canned_beans.hunger === 20 &&
  ITEM_DEFS.fish_cooked.hunger === 25 && ITEM_DEFS.vegetables.hunger === 10 &&
  ITEM_DEFS.berries.hunger === 6 && ITEM_DEFS.mushroom.hunger === 8 && ITEM_DEFS.herbs.hunger === 4 &&
  ITEM_DEFS.cabbage.hunger === 18 && ITEM_DEFS.carrot.hunger === 10 &&
  ITEM_DEFS.potato.hunger === 15 && ITEM_DEFS.tomato.hunger === 12, '');
check('fish: roach 0.5kg/15, carp 1.2kg/25, catfish 1.8kg/35',
  ITEM_DEFS.fish_roach.weight === 0.5 && ITEM_DEFS.fish_roach.hunger === 15 &&
  ITEM_DEFS.fish_carp.weight === 1.2 && ITEM_DEFS.fish_carp.hunger === 25 &&
  ITEM_DEFS.fish_catfish.weight === 1.8 && ITEM_DEFS.fish_catfish.hunger === 35, '');
check('GĐ5 tools: hoe 1.5kg, trowel 0.3kg, rod 0.8kg, worm 0.05kg misc',
  ITEM_DEFS.hoe.kind === 'tool' && ITEM_DEFS.hoe.weight === 1.5 &&
  ITEM_DEFS.trowel.kind === 'tool' && ITEM_DEFS.trowel.weight === 0.3 &&
  ITEM_DEFS.fishing_rod.kind === 'tool' && ITEM_DEFS.fishing_rod.weight === 0.8 &&
  ITEM_DEFS.worm.kind === 'misc' && ITEM_DEFS.worm.weight === 0.05, '');
check('watering can: tool 0.5kg, waterCap 4 (Zomboid)',
  ITEM_DEFS.watering_can.kind === 'tool' && ITEM_DEFS.watering_can.weight === 0.5 &&
  ITEM_DEFS.watering_can.waterCap === 4, ITEM_DEFS.watering_can.waterCap);
check('seeds: 4 kinds, kind=seed, 0.05kg',
  CROP_IDS.every((c) => ITEM_DEFS[CROPS[c].seedId].kind === 'seed' && ITEM_DEFS[CROPS[c].seedId].weight === 0.05), '');
check('shelf lives: apple 2d, bread 3d, chips 30d, rice 60d, fish raw 1d, cooked 2d, potato 7d',
  ITEM_DEFS.apple.shelfLifeMin === 2 * 1440 &&
  ITEM_DEFS.bread.shelfLifeMin === 3 * 1440 &&
  ITEM_DEFS.chips.shelfLifeMin === 30 * 1440 &&
  ITEM_DEFS.rice.shelfLifeMin === 60 * 1440 &&
  ITEM_DEFS.fish_roach.shelfLifeMin === 1440 &&
  ITEM_DEFS.cooked_rice.shelfLifeMin === 2 * 1440 &&
  ITEM_DEFS.potato.shelfLifeMin === 7 * 1440, '');
check('canned food + water never spoil (no shelf life)',
  ITEM_DEFS.canned_food.shelfLifeMin === undefined &&
  ITEM_DEFS.canned_beans.shelfLifeMin === undefined &&
  ITEM_DEFS.water.shelfLifeMin === undefined, '');
check('makeItem stamps bornMin + empty watering can (water 0)',
  (() => {
    const a = makeItem('apple', 5000);
    const can = makeItem('watering_can', 5000);
    const knife = makeItem('knife', 5000);
    return a.bornMin === 5000 && can.water === 0 && can.bornMin === 5000 && knife.water === undefined;
  })(), '');

// --- loot tables carry the new items ------------------------------------------
const rolled = (type, n = 3000) => {
  const rng = M.mulberry32(1234);
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    for (const it of rollLoot(type, rng, 1000)) seen.add(it.defId);
  }
  return seen;
};
check('fridge loot can give vegetables / berries / tomato',
  ['vegetables', 'berries', 'tomato'].every((id) => rolled('fridge').has(id)), '');
check('cupboard loot can give rice / canned beans / all 4 seeds',
  ['rice', 'canned_beans', 'seeds_cabbage', 'seeds_carrot', 'seeds_potato', 'seeds_tomato']
    .every((id) => rolled('cupboard').has(id)), '');
check('shelf loot can give hoe / rod / trowel / watering can / worm / seeds',
  ['hoe', 'fishing_rod', 'trowel', 'watering_can', 'worm', 'seeds_cabbage']
    .every((id) => rolled('shelf').has(id)), '');
check('counter loot can give seeds / rod / worm / vegetables',
  ['seeds_cabbage', 'fishing_rod', 'worm', 'vegetables'].every((id) => rolled('counter').has(id)), '');
check('desk loot can give trowel / carrot seeds',
  rolled('desk').has('trowel') && rolled('desk').has('seeds_carrot'), '');
check('rollLoot stamps bornMin on every item',
  rollLoot('fridge', M.mulberry32(99), 7777).every((it) => it.bornMin === 7777), '');

// --- freshness ------------------------------------------------------------------
const apple = ITEM_DEFS.apple; // shelf life 2 days = 2880 min
check('freshness: 100 at birth, 50 at half life, 0 at end, 0 after',
  approx(freshnessOf(apple, 0, 0), 100) &&
  approx(freshnessOf(apple, 0, 1440), 50) &&
  approx(freshnessOf(apple, 0, 2880), 0) &&
  approx(freshnessOf(apple, 0, 5000), 0), freshnessOf(apple, 0, 1440));
check('freshness: non-perishable always 100, legacy (no bornMin) always 100',
  freshnessOf(ITEM_DEFS.canned_food, 0, 100000) === 100 &&
  freshnessOf(apple, undefined, 100000) === 100, '');
check('freshnessState: fresh "", stale "Hơi ôi", rotten "Đã hỏng"',
  freshnessState(100) === '' && freshnessState(49) === 'Hơi ôi' && freshnessState(0) === 'Đã hỏng', '');
check('eatValues: fresh apple gives full 8 hunger',
  (() => {
    const e = eatValues(apple, makeItem('apple', 0), 100, () => 0.9);
    return e.hunger === 8 && e.hpDelta === 0 && !e.poisoned;
  })(), '');
check('eatValues: stale apple (40% fresh) gives half hunger (4)',
  (() => {
    const born = 0;
    const now = Math.floor(0.6 * 2880); // 40% fresh left
    const e = eatValues(apple, makeItem('apple', born), now, () => 0.9);
    return e.hunger === 4 && !e.poisoned;
  })(), '');
check('eatValues: rotten apple gives 0 hunger + food poisoning flag (GĐ61: no instant HP hit — the meter is the punishment)',
  (() => {
    const e = eatValues(apple, makeItem('apple', 0), 3000, () => 0.9);
    return e.hunger === 0 && e.hpDelta === 0 && e.poisoned;
  })(), '');
check('eatValues: mushroom poison — rng 0.1 poisons (flag only, no HP hit), rng 0.9 does not',
  (() => {
    const bad = eatValues(ITEM_DEFS.mushroom, makeItem('mushroom', 0), 10, () => 0.1);
    const good = eatValues(ITEM_DEFS.mushroom, makeItem('mushroom', 0), 10, () => 0.9);
    return bad.poisoned && bad.hpDelta === 0 && bad.hunger === 8 &&
      !good.poisoned && good.hpDelta === 0;
  })(), '');
check('eatValues: cooked rice (shelf 2d) rots after 2 days, canned never does',
  (() => {
    const cooked = eatValues(ITEM_DEFS.cooked_rice, makeItem('cooked_rice', 0), 3000, () => 0.9);
    const canned = eatValues(ITEM_DEFS.canned_food, makeItem('canned_food', 0), 30000, () => 0.9);
    return cooked.poisoned && canned.hunger === 30 && !canned.poisoned;
  })(), '');

// --- cooking recipes --------------------------------------------------------------
// GĐ10: a 7th recipe (boil rainwater) joined the original 6;
// GĐ15: an 8th (roast trapped game) joined it
check('11 cook recipes (6 GĐ5 + boil rainwater GĐ10 + roast game GĐ15 + 2 magazine recipes GĐ71), all need a stove',
  COOK_RECIPES.length === 11 && COOK_RECIPES.every((r) => r.needsStove === true), COOK_RECIPES.length);
check('cook rice: 1 rice + 1 water -> 1 cooked rice, 10s',
  (() => {
    const r = cookRecipeById('cook_rice');
    return r.timeSec === 10 && r.result.id === 'cooked_rice' && r.result.count === 1 &&
      r.ingredients.some((i) => i.id === 'rice' && i.count === 1 && i.consumed) &&
      r.ingredients.some((i) => i.id === 'water' && i.count === 1 && i.consumed);
  })(), '');
check('cook soup: 1 vegetables + 1 water -> 1 soup, 15s',
  (() => {
    const r = cookRecipeById('cook_soup');
    return r.timeSec === 15 && r.result.id === 'soup';
  })(), '');
check('cook fish: roach/carp -> 1 cooked, catfish -> 2 (big fish), 12s',
  cookRecipeById('cook_roach').result.count === 1 &&
  cookRecipeById('cook_carp').result.count === 1 &&
  cookRecipeById('cook_catfish').result.count === 2 &&
  cookRecipeById('cook_roach').timeSec === 12, '');
check('cook canned: 1 canned -> 1 heated (35 hunger vs 30), 8s',
  cookRecipeById('cook_canned').result.id === 'canned_heated' && cookRecipeById('cook_canned').timeSec === 8, '');
check('cook flow: canCraft -> consume -> grant (result stamped with bornMin)',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('rice', 0));
    inv.add(makeItem('water', 0));
    const r = cookRecipeById('cook_rice');
    if (!canCraft(r, inv).ok) return false;
    consumeIngredients(r, inv);
    const left = grantResult(r, inv, 5000);
    const got = inv.items.find((it) => it.defId === 'cooked_rice');
    return left.length === 0 && !!got && got.bornMin === 5000 && inv.items.length === 1;
  })(), '');
check('cook flow: missing water blocks the rice recipe (lists what is short)',
  (() => {
    const inv = new Inventory();
    inv.add(makeItem('rice', 0));
    const chk = canCraft(cookRecipeById('cook_rice'), inv);
    return !chk.ok && chk.missing.some((m) => m.includes('Chai nước'));
  })(), '');

// --- farming ----------------------------------------------------------------------
check('crops: cabbage 7d, carrot 10d, potato 12d, tomato 14d (Zomboid)',
  CROPS.cabbage.growthDays === 7 && CROPS.carrot.growthDays === 10 &&
  CROPS.potato.growthDays === 12 && CROPS.tomato.growthDays === 14, '');
check('crop yields: cabbage 2-3, carrot 2-4, potato 2-4, tomato 2-3',
  CROPS.cabbage.yieldMin === 2 && CROPS.cabbage.yieldMax === 3 &&
  CROPS.carrot.yieldMin === 2 && CROPS.carrot.yieldMax === 4 &&
  CROPS.potato.yieldMin === 2 && CROPS.potato.yieldMax === 4 &&
  CROPS.tomato.yieldMin === 2 && CROPS.tomato.yieldMax === 3, '');
check('crop food mapping: cabbage->cabbage, carrot->carrot, potato->potato, tomato->tomato',
  CROP_FOOD.cabbage === 'cabbage' && CROP_FOOD.carrot === 'carrot' &&
  CROP_FOOD.potato === 'potato' && CROP_FOOD.tomato === 'tomato', '');
check('growthMult: >=50 -> 1, 25-49 -> 0.7, 1-24 -> 0.3, 0 -> 0',
  growthMult(100) === 1 && growthMult(50) === 1 && growthMult(49) === 0.7 &&
  growthMult(25) === 0.7 && growthMult(24) === 0.3 && growthMult(1) === 0.3 &&
  growthMult(0) === 0, '');
check('tickPlot: 1 day at full water grows cabbage by 1/7, water drains 20',
  (() => {
    const p = freshPlot(0.5, 0.5);
    p.crop = 'cabbage';
    p.water = 100;
    tickPlot(p, 1440);
    return approx(p.progress, 1 / 7) && approx(p.water, 80) && p.dryDays === 0;
  })(), `progress/water`);
check('tickPlot: dry soil does not grow; 3 dry days kill the plant',
  (() => {
    const p = freshPlot(0.5, 0.5);
    p.crop = 'carrot';
    p.water = 0;
    tickPlot(p, 1440);
    tickPlot(p, 1440);
    const before = p.progress === 0 && !p.dead && approx(p.dryDays, 2);
    tickPlot(p, 1440);
    return before && p.dead && p.progress === 0;
  })(), '');
check('tickPlot: watering resets dryDays and growth resumes',
  (() => {
    const p = freshPlot(0.5, 0.5);
    p.crop = 'potato';
    p.water = 0;
    tickPlot(p, 1440); // 1 dry day
    p.water = 100; // watered
    tickPlot(p, 1440);
    return p.dryDays === 0 && !p.dead && p.progress > 0;
  })(), '');
check('growthStage: 0 seed, 1 at 20%, 4 at 80%+, mature at 100%',
  (() => {
    const p = freshPlot(0.5, 0.5);
    p.crop = 'tomato';
    p.progress = 0;
    const s0 = growthStage(p) === 0;
    p.progress = 0.2;
    const s1 = growthStage(p) === 1;
    p.progress = 0.85;
    const s4 = growthStage(p) === 4;
    p.progress = 1;
    return s0 && s1 && s4 && isMature(p) && growthStage(p) === 4;
  })(), '');
check('isMature: false before 100%, false when dead, false with no crop',
  (() => {
    const p = freshPlot(0.5, 0.5);
    p.crop = 'cabbage';
    p.progress = 0.99;
    const a = !isMature(p);
    p.progress = 1;
    p.dead = true;
    const b = !isMature(p);
    const q = freshPlot(1.5, 1.5);
    return a && b && !isMature(q);
  })(), '');
check('harvestYield stays inside min..max over 500 seeded rolls',
  (() => {
    const rng = M.mulberry32(42);
    for (let i = 0; i < 500; i++) {
      const y = harvestYield('carrot', rng);
      if (y < 2 || y > 4) return false;
    }
    return true;
  })(), '');
check('plotLabel: empty / growing / mature / dead',
  (() => {
    const e = freshPlot(0.5, 0.5);
    const g = freshPlot(1.5, 0.5);
    g.crop = 'cabbage';
    g.progress = 0.45;
    g.water = 60;
    const m = freshPlot(2.5, 0.5);
    m.crop = 'tomato';
    m.progress = 1;
    const d = freshPlot(3.5, 0.5);
    d.crop = 'carrot';
    d.dead = true;
    return plotLabel(e) === 'Luống trống (trồng hạt)' &&
      plotLabel(g).startsWith('Luống: Bắp cải 45%') &&
      plotLabel(m).includes('đã chín') &&
      plotLabel(d).includes('đã chết');
  })(), '');
const openWorld = {
  isWater: () => false,
  isInsideBuilding: () => false,
  roadEdgeDist: () => 10,
  builtNear: () => false,
  plotNear: () => false,
  inBounds: () => true,
};
check('canDigAt: open grass is OK',
  canDigAt(10.5, 10.5, openWorld).ok, '');
check('canDigAt: rejects water / building / road / built tile / existing plot / out of bounds',
  !canDigAt(0, 0, { ...openWorld, isWater: () => true }).ok &&
  !canDigAt(0, 0, { ...openWorld, isInsideBuilding: () => true }).ok &&
  !canDigAt(0, 0, { ...openWorld, roadEdgeDist: () => 0 }).ok &&
  !canDigAt(0, 0, { ...openWorld, builtNear: () => true }).ok &&
  !canDigAt(0, 0, { ...openWorld, plotNear: () => true }).ok &&
  !canDigAt(0, 0, { ...openWorld, inBounds: () => false }).ok, '');
check('plotKey is stable for a tile centre', plotKey(10.5, -3.5) === '10.5,-3.5', '');

// --- fishing ----------------------------------------------------------------------
check('fishChance: 0.35 midday, 0.55 at dawn (06:00) and dusk (18:00)',
  approx(fishChance(12), 0.35) && approx(fishChance(6), 0.55) &&
  approx(fishChance(18), 0.55) && approx(fishChance(3), 0.35) && approx(fishChance(22), 0.35), fishChance(6));
check('isGoodFishingHour: 05-08 and 17-20 only',
  isGoodFishingHour(5) && isGoodFishingHour(7) && !isGoodFishingHour(8) &&
  isGoodFishingHour(17) && isGoodFishingHour(19) && !isGoodFishingHour(20) &&
  !isGoodFishingHour(12), '');
check('rollCatch: ~35% caught at midday over 2000 seeded casts',
  (() => {
    const rng = M.mulberry32(7);
    let caught = 0;
    for (let i = 0; i < 2000; i++) if (rollCatch(rng, 12)) caught++;
    return caught > 600 && caught < 800;
  })(), '');
check('rollCatch: ~55% caught at dawn over 2000 seeded casts',
  (() => {
    const rng = M.mulberry32(7);
    let caught = 0;
    for (let i = 0; i < 2000; i++) if (rollCatch(rng, 6)) caught++;
    return caught > 1000 && caught < 1200;
  })(), '');
check('rollCatch: species split at level 0 is roach ~59 / dace ~41, no carp or catfish (GĐ70: species gated by level — carp needs 2, catfish 4)',
  (() => {
    const rng = M.mulberry32(11);
    const n = { fish_roach: 0, fish_dace: 0, fish_carp: 0, fish_catfish: 0 };
    let total = 0;
    for (let i = 0; i < 5000; i++) {
      const c = rollCatch(rng, 12);
      if (c) {
        n[c.id]++;
        total++;
      }
    }
    const r = n.fish_roach / total;
    const d = n.fish_dace / total;
    return r > 0.53 && r < 0.65 && d > 0.35 && d < 0.47 && n.fish_carp === 0 && n.fish_catfish === 0;
  })(), '');

// --- foraging / worms ----------------------------------------------------------------
check('forageRoll: ~40% berries / 25% mushrooms / 10% herbs / 5% lemongrass / 20% nothing over 3000 rolls (GĐ61: lemongrass splits the old herbs band 2:1)',
  (() => {
    const rng = M.mulberry32(21);
    const n = { berries: 0, mushroom: 0, herbs: 0, lemongrass: 0, none: 0 };
    for (let i = 0; i < 3000; i++) {
      const r = forageRoll(rng);
      if (!r) n.none++;
      else n[r.id]++;
    }
    const f = (k) => n[k] / 3000;
    return f('berries') > 0.34 && f('berries') < 0.46 &&
      f('mushroom') > 0.19 && f('mushroom') < 0.31 &&
      f('herbs') > 0.06 && f('herbs') < 0.14 &&
      f('lemongrass') > 0.02 && f('lemongrass') < 0.08 &&
      f('none') > 0.15 && f('none') < 0.25;
  })(), '');
check('forageRoll: berries/mushrooms give 1-2, herbs/lemongrass give 1',
  (() => {
    const rng = M.mulberry32(99);
    for (let i = 0; i < 500; i++) {
      const r = forageRoll(rng);
      if (!r) continue;
      if ((r.id === 'herbs' || r.id === 'lemongrass') && r.count !== 1) return false;
      if ((r.id === 'berries' || r.id === 'mushroom') && (r.count < 1 || r.count > 2)) return false;
    }
    return true;
  })(), '');
check('digWormsRoll: ~25% nothing, otherwise 1-3 worms',
  (() => {
    const rng = M.mulberry32(55);
    let zero = 0;
    let bad = 0;
    for (let i = 0; i < 2000; i++) {
      const n = digWormsRoll(rng);
      if (n === 0) zero++;
      if (n < 0 || n > 3) bad++;
    }
    return zero > 400 && zero < 600 && bad === 0;
  })(), '');

// --- stove in interiors ---------------------------------------------------------------
const house = { poly: [[0, 0], [12, 0], [12, 8], [0, 8]], h: 3, cat: 'house', type: 'house' };
const roadSouth = (x, y) => Math.hypot(x - 6, y - 20);
const door = computeDoor(house, roadSouth);
const bigHouse = { poly: [[0, 0], [18, 0], [18, 12], [0, 12]], h: 6, cat: 'house', type: 'house' };
const bigDoor = computeDoor(bigHouse, roadSouth);
let stoveHouses = 0;
for (let s = 0; s < 20; s++) {
  const it = generateInterior(bigHouse, 1000003 + s, bigDoor);
  if (it.furniture.some((f) => f.kind === 'stove')) stoveHouses++;
}
check('big houses get a stove in the kitchen (most seeds)',
  stoveHouses >= 15, `${stoveHouses}/20`);
const shop = { poly: [[0, 0], [20, 0], [20, 10], [0, 10]], h: 4, cat: 'commercial', type: 'retail' };
const shopInt = generateInterior(shop, 1000003, computeDoor(shop, roadSouth));
check('shops do NOT get a stove', !shopInt.furniture.some((f) => f.kind === 'stove'), '');
check('stove cannot be dismantled (null) and has a name',
  DISMANTLE_PLANKS.stove === null && FURNITURE_NAME.stove === 'Bếp', '');
check('stove is inside the footprint when placed',
  (() => {
    const it = generateInterior(bigHouse, 1000003, bigDoor);
    const st = it.furniture.find((f) => f.kind === 'stove');
    return !!st && M.pointInPoly(st.x, st.y, bigHouse.poly);
  })(), '');

console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
