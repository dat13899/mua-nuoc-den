import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ4 logic self-check (node, no browser): bundles src/crafting.ts,
// src/items.ts, src/interior.ts and src/zombies.ts with esbuild and
// asserts the crafting / carpentry / barricade / build / sleep logic.
// Run: node scripts/check_phase4.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase4-bundle.mjs');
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
  ITEM_DEFS, Inventory, makeItem, rollLoot,
  generateInterior, FURNITURE_NAME,
  NOISE_RADIUS, noiseHeard,
  RECIPES, recipeById, canCraft, consumeIngredients, grantResult,
  countOfDef, hasTool,
  DISMANTLE_PLANKS, DISMANTLE_TIME_SEC, DISMANTLE_TIME_AXE_SEC, dismantleYield,
  BARRICADE, freshBarricade, addPlank, removePlank, applyDoorDamage,
  canBuildAt, SLEEP, canSleep, sleepWakeAt,
} = M;

// --- new items ---------------------------------------------------------------
check('new items exist: saw / nails / plank / stick / sheet / lighter / axe / spear / torch',
  ['saw', 'nails', 'plank', 'stick', 'sheet', 'lighter', 'axe', 'spear', 'torch']
    .every((id) => ITEM_DEFS[id]), '');
check('saw is a 0.7kg tool; nails 0.1kg misc; plank 1.0kg misc; sheet 0.5kg misc',
  ITEM_DEFS.saw.kind === 'tool' && ITEM_DEFS.saw.weight === 0.7 &&
  ITEM_DEFS.nails.kind === 'misc' && ITEM_DEFS.nails.weight === 0.1 &&
  ITEM_DEFS.plank.kind === 'misc' && ITEM_DEFS.plank.weight === 1.0 &&
  ITEM_DEFS.sheet.kind === 'misc' && ITEM_DEFS.sheet.weight === 0.5, '');
check('axe: 28 dmg / 1.7m / 0.9s / 80 durability / 1.5kg (Zomboid fire axe)',
  ITEM_DEFS.axe.kind === 'weapon' && ITEM_DEFS.axe.damage === 28 &&
  ITEM_DEFS.axe.range === 1.7 && ITEM_DEFS.axe.cooldown === 0.9 &&
  ITEM_DEFS.axe.durability === 80 && ITEM_DEFS.axe.weight === 1.5, '');
check('stick: 8 dmg weapon, 10 durability, 0.4kg; spear: 18 dmg / 2.2m / 20 dur',
  ITEM_DEFS.stick.kind === 'weapon' && ITEM_DEFS.stick.damage === 8 &&
  ITEM_DEFS.stick.durability === 10 &&
  ITEM_DEFS.spear.damage === 18 && ITEM_DEFS.spear.range === 2.2 &&
  ITEM_DEFS.spear.durability === 20, '');
check('torch: 6 dmg, burns 360 game-min (6h) at 100/360 per min, light 0.25',
  ITEM_DEFS.torch.burnPerMin !== undefined &&
  approx(ITEM_DEFS.torch.burnPerMin * 360, 100, 0.01) &&
  ITEM_DEFS.torch.light === 0.25, ITEM_DEFS.torch.burnPerMin);
check('SURVIVAL: 6 sticks on the roads (food/water still 12)',
  SURVIVAL.stickCount === 6 && SURVIVAL.foodCount === 12 && SURVIVAL.waterCount === 12, '');

// --- loot tables carry the new items ------------------------------------------
const rolled = (type, n = 3000) => {
  const rng = M.mulberry32(1234);
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    for (const it of rollLoot(type, rng)) seen.add(it.defId);
  }
  return seen;
};
check('shelf loot can give saw / nails / plank / stick / lighter / axe',
  ['saw', 'nails', 'plank', 'stick', 'lighter', 'axe'].every((id) => rolled('shelf').has(id)),
  [...rolled('shelf')].join(','));
check('wardrobe loot can give a sheet',
  rolled('wardrobe').has('sheet'), [...rolled('wardrobe')].join(','));
check('cupboard (tủ bếp) loot can give a lighter and nails',
  rolled('cupboard').has('lighter') && rolled('cupboard').has('nails'), '');
check('desk (bàn làm việc) loot can give saw / nails / plank / axe',
  ['saw', 'nails', 'plank', 'axe'].every((id) => rolled('desk').has(id)), '');
check('rollLoot only returns known defs (all 6 container types)',
  ['fridge', 'cupboard', 'wardrobe', 'shelf', 'desk', 'counter']
    .every((t) => {
      const rng = M.mulberry32(7);
      return rollLoot(t, rng).every((it) => ITEM_DEFS[it.defId]);
    }), '');

// --- recipes ------------------------------------------------------------------
check('42 recipes: 33 craft + 9 build (GĐ6 adds the splint, GĐ8 adds the rain collector, GĐ14 adds flashlight / hand radio / motion sensor + pipe / metal spear + molotov + 2 campfire builds + rip_fabric / sew_bag, GĐ15 adds the snare + cage trap builds, GĐ17 adds sheet_rope, GĐ52 adds the composter, GĐ71 adds 13 magazine recipes, GĐ74 adds the rabbit-hide pouch, GĐ75 adds the leather coat, GĐ77 adds sinew thread / bone knife / bone meal)',
  RECIPES.length === 42 &&
  RECIPES.filter((r) => !r.buildKind).length === 33 &&
  RECIPES.filter((r) => r.buildKind).length === 9, RECIPES.length);
const bandage = recipeById('bandage');
check('bandage: 1 cloth -> 1 bandage, 4s',
  bandage.ingredients.length === 1 && bandage.ingredients[0].id === 'cloth' &&
  bandage.ingredients[0].count === 1 && bandage.result.id === 'bandage' &&
  bandage.result.count === 1 && bandage.timeSec === 4, JSON.stringify(bandage));
const ripSheet = recipeById('rip_sheet');
check('rip sheet: 1 sheet -> 4 cloth, 3s',
  ripSheet.ingredients[0].id === 'sheet' && ripSheet.result.id === 'cloth' &&
  ripSheet.result.count === 4 && ripSheet.timeSec === 3, '');
const spear = recipeById('spear');
check('spear: 1 stick + kitchen knife as a KEPT tool, 8s',
  spear.ingredients.some((i) => i.id === 'stick' && i.consumed) &&
  spear.ingredients.some((i) => i.id === 'knife' && !i.consumed) &&
  spear.result.id === 'spear' && spear.timeSec === 8, JSON.stringify(spear.ingredients));
const torch = recipeById('torch');
check('torch: 1 stick + 1 cloth + lighter as a KEPT tool, 6s',
  torch.ingredients.some((i) => i.id === 'stick' && i.consumed) &&
  torch.ingredients.some((i) => i.id === 'cloth' && i.consumed) &&
  torch.ingredients.some((i) => i.id === 'lighter' && !i.consumed) &&
  torch.timeSec === 6, '');
const wall = recipeById('build_wall');
const floor = recipeById('build_floor');
const crate = recipeById('build_crate');
check('wall: 3 planks + 2 nails + hammer + saw, buildKind wall',
  wall.buildKind === 'wall' &&
  wall.ingredients.some((i) => i.id === 'plank' && i.count === 3 && i.consumed) &&
  wall.ingredients.some((i) => i.id === 'nails' && i.count === 2 && i.consumed) &&
  wall.ingredients.some((i) => i.id === 'hammer' && !i.consumed) &&
  wall.ingredients.some((i) => i.id === 'saw' && !i.consumed), JSON.stringify(wall.ingredients));
check('floor: 1 plank + 1 nail + hammer; crate: 4 planks + 4 nails + hammer + saw',
  floor.buildKind === 'floor' &&
  floor.ingredients.some((i) => i.id === 'plank' && i.count === 1) &&
  floor.ingredients.some((i) => i.id === 'nails' && i.count === 1) &&
  crate.buildKind === 'crate' &&
  crate.ingredients.some((i) => i.id === 'plank' && i.count === 4) &&
  crate.ingredients.some((i) => i.id === 'nails' && i.count === 4), '');
check('recipe ids are unique',
  new Set(RECIPES.map((r) => r.id)).size === RECIPES.length, '');

// --- canCraft / consume / grant -----------------------------------------------
const invWith = (...defIds) => {
  const inv = new Inventory();
  for (const id of defIds) inv.add(makeItem(id));
  return inv;
};
check('canCraft: missing ingredients are named with have/need ("Ván gỗ 2/3")',
  (() => {
    const inv = invWith('plank', 'plank', 'hammer', 'saw');
    const chk = canCraft(wall, inv);
    return !chk.ok && chk.missing.some((m) => m.includes('Ván gỗ 2/3')) &&
      chk.missing.some((m) => m.includes('Đinh 0/2'));
  })(), JSON.stringify(canCraft(wall, invWith('plank', 'plank', 'hammer', 'saw')).missing));
check('canCraft: a missing tool is named ("Búa (cần có)")',
  (() => {
    const chk = canCraft(wall, invWith('plank', 'plank', 'plank', 'nails', 'nails', 'saw'));
    return !chk.ok && chk.missing.includes('Búa (cần có)');
  })(), JSON.stringify(canCraft(wall, invWith('plank', 'plank', 'plank', 'nails', 'nails', 'saw')).missing));
check('canCraft: full kit -> ok, nothing missing',
  canCraft(wall, invWith('plank', 'plank', 'plank', 'nails', 'nails', 'hammer', 'saw')).ok === true, '');
check('consumeIngredients: tools are kept (knife survives the spear)',
  (() => {
    const inv = invWith('stick', 'knife');
    consumeIngredients(spear, inv);
    return countOfDef(inv, 'stick') === 0 && countOfDef(inv, 'knife') === 1;
  })(), '');
check('consumeIngredients + grantResult: 1 sheet -> 4 cloth, sheet gone',
  (() => {
    const inv = invWith('sheet');
    consumeIngredients(ripSheet, inv);
    const left = grantResult(ripSheet, inv);
    return countOfDef(inv, 'sheet') === 0 && countOfDef(inv, 'cloth') === 4 && left.length === 0;
  })(), '');
check('grantResult: a full bag returns the result as leftovers (nothing lost)',
  (() => {
    const inv = new Inventory();
    for (let i = 0; i < 12; i++) inv.add(makeItem('plank')); // 12kg = full
    const left = grantResult(ripSheet, inv);
    return left.length === 4 && countOfDef(inv, 'cloth') === 0 && left.every((it) => it.defId === 'cloth');
  })(), '');
check('grantResult: partial fit keeps what fits, returns the rest',
  (() => {
    const inv = new Inventory();
    for (let i = 0; i < 11; i++) inv.add(makeItem('plank')); // 11kg, 1kg free
    const left = grantResult(ripSheet, inv); // 4 cloth = 0.4kg, all fit
    return left.length === 0 && countOfDef(inv, 'cloth') === 4;
  })(), '');
check('hasTool: hammer in the bag -> true; empty bag -> false',
  hasTool(invWith('hammer'), 'hammer') === true && hasTool(new Inventory(), 'hammer') === false, '');
check('countOfDef counts by defId (not kind)',
  countOfDef(invWith('plank', 'plank', 'nails'), 'plank') === 2 &&
  countOfDef(invWith('plank', 'plank', 'nails'), 'nails') === 1, '');

// --- dismantle ------------------------------------------------------------------
check('DISMANTLE_PLANKS: bed 3 / wardrobe 3 / table, shelf, cupboard, desk, counter 2 / fridge null',
  DISMANTLE_PLANKS.bed === 3 && DISMANTLE_PLANKS.wardrobe === 3 &&
  DISMANTLE_PLANKS.table === 2 && DISMANTLE_PLANKS.shelf === 2 &&
  DISMANTLE_PLANKS.cupboard === 2 && DISMANTLE_PLANKS.desk === 2 &&
  DISMANTLE_PLANKS.counter === 2 && DISMANTLE_PLANKS.fridge === null, JSON.stringify(DISMANTLE_PLANKS));
check('dismantle time: 10s by hand, 6s with an axe',
  DISMANTLE_TIME_SEC === 10 && DISMANTLE_TIME_AXE_SEC === 6, '');
check('dismantleYield: bed -> 3 planks + 0/1 nail by coin flip',
  dismantleYield('bed', () => 0).planks === 3 && dismantleYield('bed', () => 0).nails === 1 &&
  dismantleYield('bed', () => 0.99).nails === 0, '');
check('dismantleYield: table -> 2 planks; fridge -> null (cannot dismantle)',
  dismantleYield('table', () => 0.5).planks === 2 && dismantleYield('fridge', () => 0) === null, '');
check('FURNITURE_NAME covers every dismantlable kind',
  ['bed', 'table', 'shelf', 'cupboard', 'wardrobe', 'desk', 'counter'].every((k) => FURNITURE_NAME[k]), '');

// --- barricades: planks absorb hits, then the door -------------------------------
const s0 = freshBarricade();
check('freshBarricade: 0 planks, plank 30 HP, door 100 HP',
  s0.planks === 0 && s0.plankHp === BARRICADE.plankHp && s0.doorHp === BARRICADE.doorHp &&
  BARRICADE.plankHp === 30 && BARRICADE.doorHp === 100, JSON.stringify(s0));
check('BARRICADE: max 4 planks, 1 plank + 2 nails each, 3s to add / 2s to remove',
  BARRICADE.maxPlanks === 4 && BARRICADE.nailsPerPlank === 2 &&
  BARRICADE.addTimeSec === 3 && BARRICADE.removeTimeSec === 2, JSON.stringify(BARRICADE));
const s1 = freshBarricade();
addPlank(s1); addPlank(s1); addPlank(s1); addPlank(s1);
check('addPlank: 4 planks max, the 5th is refused',
  s1.planks === 4 && addPlank(s1) === false && s1.planks === 4, s1.planks);
const s2 = freshBarricade();
addPlank(s2);
check('applyDoorDamage: 10 dmg chips the plank (30->20), door untouched',
  (() => {
    const r = applyDoorDamage(s2, 10);
    return !r.plankBroken && !r.doorBroken && s2.plankHp === 20 && s2.doorHp === 100 && s2.planks === 1;
  })(), JSON.stringify(s2));
check('applyDoorDamage: 30 dmg breaks the plank, door still untouched',
  (() => {
    const r = applyDoorDamage(s2, 30);
    return r.plankBroken && !r.doorBroken && s2.planks === 0 && s2.doorHp === 100;
  })(), JSON.stringify(s2));
check('applyDoorDamage: after the planks, 100 dmg breaks the door',
  (() => {
    const r = applyDoorDamage(s2, 100);
    return r.doorBroken && s2.doorHp === 0;
  })(), JSON.stringify(s2));
check('applyDoorDamage: overkill does not go negative, a broken door stays broken',
  (() => {
    const r = applyDoorDamage(s2, 50);
    return r.doorBroken && s2.doorHp === 0 && s2.plankHp === 0;
  })(), JSON.stringify(s2));
const s3 = freshBarricade();
addPlank(s3); addPlank(s3);
check('removePlank: 2 -> 1, plank HP resets to 30; empty -> false',
  removePlank(s3) === true && s3.planks === 1 && s3.plankHp === 30 &&
  removePlank(s3) === true && s3.planks === 0 && removePlank(s3) === false, JSON.stringify(s3));
check('removePlank on a full barricade: planks 4 -> 3, HP reset',
  (() => {
    const s = freshBarricade();
    for (let i = 0; i < 4; i++) addPlank(s);
    applyDoorDamage(s, 10); // plank 30 -> 20
    removePlank(s);
    return s.planks === 3 && s.plankHp === 30;
  })(), '');
check('barricade math: a shambler (10 dmg/hit) needs 3 hits per plank, 4 planks + door = 22 hits',
  (() => {
    const s = freshBarricade();
    for (let i = 0; i < 4; i++) addPlank(s);
    let hits = 0;
    while (s.doorHp > 0 && hits < 100) {
      applyDoorDamage(s, 10);
      hits++;
    }
    return hits === 22; // 3 hits x 4 planks (30hp) + 10 hits door (100hp)
  })(), '');

// --- build placement -------------------------------------------------------------
const world = {
  isWater: (x, y) => x >= 90 && x <= 110 && y >= 90 && y <= 110, // a pond
  isInsideBuilding: (x, y) => x >= 0 && x <= 10 && y >= 0 && y <= 10, // a house
  builtNear: (x, y, r) => Math.hypot(x - 50, y - 50) < r, // one built wall at (50,50)
  actorNear: (x, y, r) => Math.hypot(x - 30, y - 30) < r, // the player at (30,30)
  inBounds: (x, y) => x >= -750 && x <= 750 && y >= -750 && y <= 750,
};
check('canBuildAt: open field -> ok',
  canBuildAt(60, 60, world).ok === true, JSON.stringify(canBuildAt(60, 60, world)));
check('canBuildAt: on water -> no',
  canBuildAt(100, 100, world).ok === false && canBuildAt(100, 100, world).reason.includes('nước'), JSON.stringify(canBuildAt(100, 100, world)));
check('canBuildAt: inside a building -> no',
  canBuildAt(5, 5, world).ok === false && canBuildAt(5, 5, world).reason.includes('trong nhà'), '');
check('canBuildAt: too close to another built piece (0.9m) -> no',
  canBuildAt(50.5, 50, world).ok === false, JSON.stringify(canBuildAt(50.5, 50, world)));
check('canBuildAt: 1m away from a built piece -> ok',
  canBuildAt(51, 50, world).ok === true, '');
check('canBuildAt: too close to the player (0.8m) -> no',
  canBuildAt(30.5, 30, world).ok === false, '');
check('canBuildAt: outside the map -> no',
  canBuildAt(800, 0, world).ok === false, '');
check('canBuildAt: on the water edge (x=90) -> no; just outside (x=89) -> ok',
  canBuildAt(90, 100, world).ok === false && canBuildAt(89, 100, world).ok === true, '');

// --- sleep -------------------------------------------------------------------------
check('SLEEP: tired below 50, restore 0.25/min, 10x clock, wake 07:00',
  SLEEP.tiredThreshold === 50 && SLEEP.restorePerMin === 0.25 &&
  SLEEP.timeMult === 10 && SLEEP.wakeHour === 7, JSON.stringify(SLEEP));
check('canSleep: 50 yes / 51 no / 0 yes / 100 no',
  canSleep(50) === true && canSleep(51) === false &&
  canSleep(0) === true && canSleep(100) === false, '');
check('sleepWakeAt: 22:00 -> 07:00 next day (420 + 1440 = 1860)',
  sleepWakeAt(22 * 60) === 420 + 1440, sleepWakeAt(22 * 60));
check('sleepWakeAt: 02:00 (night) -> 07:00 same day (420)',
  sleepWakeAt(2 * 60) === 420, sleepWakeAt(2 * 60));
check('sleepWakeAt: 08:00 (day) -> +4h (720)',
  sleepWakeAt(8 * 60) === 12 * 60, sleepWakeAt(8 * 60));
check('sleepWakeAt: 12:00 (day) -> +4h (960)',
  sleepWakeAt(12 * 60) === 16 * 60, sleepWakeAt(12 * 60));
check('sleepWakeAt: 20:00 is night (>=18:00) -> 07:00 next day (1860)',
  sleepWakeAt(20 * 60) === 420 + 1440, sleepWakeAt(20 * 60));
check('sleep math: 0.25/min x 9h (540 min) restores 135 -> a full night tops up fatigue',
  SLEEP.restorePerMin * 540 > 100, SLEEP.restorePerMin * 540);
check('sleep math: a 4h day nap restores 60 fatigue (0.25 x 240)',
  SLEEP.restorePerMin * 240 === 60, '');

// --- noise from carpentry -------------------------------------------------------------
check('noise radii: dismantle 20m / break 25m (swing 8 / door 15 kept)',
  NOISE_RADIUS.dismantle === 20 && NOISE_RADIUS.break === 25 &&
  NOISE_RADIUS.swing === 8 && NOISE_RADIUS.door === 15, JSON.stringify(NOISE_RADIUS));
check('noiseHeard: dismantling heard at 19m, not at 21m; breaking heard at 24m',
  noiseHeard(19, 'dismantle') === true && noiseHeard(21, 'dismantle') === false &&
  noiseHeard(24, 'break') === true && noiseHeard(26, 'break') === false, '');

// --- interior furniture ids stay stable (GĐ4 fix) ------------------------------------
const house = {
  poly: [[0, 0], [12, 0], [12, 10], [0, 10]],
  cat: 'house',
  h: 6,
};
const door = { mid: { x: 6, y: 0 }, ux: 1, uy: 0, nx: 0, ny: -1 };
const it = generateInterior(house, 42, door);
check('generateInterior: furniture ids are f0, f1, ... and unique',
  it.furniture.length > 0 &&
  it.furniture.every((f, i) => f.id === `f${i}`) &&
  new Set(it.furniture.map((f) => f.id)).size === it.furniture.length,
  it.furniture.map((f) => f.id).join(','));
check('generateInterior: removing one piece does not change the others\' ids',
  (() => {
    const idsBefore = it.furniture.map((f) => f.id);
    const removed = it.furniture.splice(1, 1)[0];
    const idsAfter = it.furniture.map((f) => f.id);
    return removed.id === 'f1' &&
      idsAfter.every((id) => idsBefore.includes(id)) &&
      idsAfter.length === idsBefore.length - 1;
  })(), '');
check('generateInterior: a house has a bed (for sleeping)',
  generateInterior(house, 42, door).furniture.some((f) => f.kind === 'bed'), '');

// --- real map: the new loot is reachable from real containers -------------------------
const realMap = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
check('real map: houses exist to loot and barricade',
  realMap.buildings.filter((b) => b.cat === 'house').length > 1000, '');

unlinkSync(out);
console.log(fail === 0 ? '\nALL OK' : `\n${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
