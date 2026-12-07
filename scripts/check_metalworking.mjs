import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ14 metalworking self-check (node, no browser): bundles src/metalworking.ts,
// src/skills.ts, src/items.ts, src/crafting.ts and src/save.ts with esbuild and
// asserts the Zomboid welding rules — the Metalworking skill (0-10, same XP
// curve), steel plates twice as tough as wooden planks, weld body repair
// (L2, better than scrap), the two forged weapons + wear, workshop loot,
// save/load of the skill + steel-plated doors, and the scene wiring.
// Run: node scripts/check_metalworking.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts uses it at call time, like check_e2e)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const out = __checkJoin(__checkTmpdir(), 'metalworking-bundle.mjs');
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

const {
  // metalworking.ts
  METAL,
  metalPlateHpForLevel,
  metalworkingTimeMult,
  weldBodyRepairAmount,
  canWeldPlate,
  canWeldRepair,
  isWorkshopBuilding,
  // skills.ts
  SKILL_IDS,
  SKILL_NAME,
  SKILL_XP,
  MAX_SKILL_LEVEL,
  freshSkills,
  gainXp,
  skillLevel,
  plankHpForLevel,
  // items.ts
  ITEM_DEFS,
  LOOT_TABLES,
  WORKSHOP_LOOT,
  BOOK_SKILLS,
  bookDefId,
  rollLoot,
  makeItem,
  wearPerHit,
  Inventory,
  // crafting.ts
  BARRICADE,
  RECIPES,
  recipeById,
  canCraft,
  consumeIngredients,
  grantResult,
  freshBarricade,
  addPlank,
  removePlank,
  addMetalPlate,
  removeMetalPlate,
  applyDoorDamage,
  // vehicles.ts
  bodyRepairAmount,
  // touch.ts
  TOUCH_ACTION_KEY,
  TOUCH_ACTION_LABEL,
  contextButtons,
  MAX_METAL_PLATES_PER_DOOR,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const touchSrc = readFileSync('src/touch.ts', 'utf8');
const craftingSrc = readFileSync('src/crafting.ts', 'utf8');

// --- the skill: 15th skill (Tailoring is the 16th, Trapping the 17th), same XP curve as the other 14 ---
check('SKILL_IDS has 17 skills and includes metalworking', SKILL_IDS.length === 17 && SKILL_IDS.includes('metalworking') && SKILL_IDS.includes('tailoring') && SKILL_IDS.includes('trapping'), SKILL_IDS.length);
check("SKILL_NAME.metalworking is 'Kim khí'", SKILL_NAME.metalworking === 'Kim khí', SKILL_NAME.metalworking);
check('freshSkills starts Metalworking at 0/0', (() => {
  const s = freshSkills();
  return s.metalworking.level === 0 && s.metalworking.xp === 0;
})(), '');
check('gainXp: Metalworking levels on the same curve (100 XP -> level 1, 200 more -> level 2)', (() => {
  const s = freshSkills();
  const g1 = gainXp(s, 'metalworking', 100);
  const g2 = gainXp(s, 'metalworking', 200);
  return g1 === 1 && s.metalworking.level === 2 && s.metalworking.xp === 0 && g2 === 1;
})(), '');
check('gainXp: Metalworking caps at 10 (leftover XP discarded)', (() => {
  const s = freshSkills();
  s.metalworking.level = 10;
  const g = gainXp(s, 'metalworking', 500);
  return g === 0 && s.metalworking.level === 10 && s.metalworking.xp === 0;
})(), '');
check('SKILL_XP metalworking pacing is positive (~10 plates / ~9 welds to level 1)', (() => {
  const { metalworkingBarricade, metalworkingUnbarricade, metalworkingWeldRepair, metalworkingCraft } = SKILL_XP;
  return (
    metalworkingBarricade > 0 &&
    metalworkingUnbarricade > 0 &&
    metalworkingWeldRepair > 0 &&
    metalworkingCraft > 0 &&
    100 / metalworkingBarricade <= 12 &&
    100 / metalworkingWeldRepair <= 10
  );
})(), JSON.stringify({ b: SKILL_XP.metalworkingBarricade, w: SKILL_XP.metalworkingWeldRepair }));
check('GĐ15 adds the 5 Metalworking volumes (books for the new skill; see check_books for the full rules)', BOOK_SKILLS.includes('metalworking') && ITEM_DEFS[bookDefId('metalworking', 1)]?.bookSkill === 'metalworking' && ITEM_DEFS[bookDefId('metalworking', 5)]?.bookVolume === 5, '');

// --- steel plates: twice a wooden plank, fewer per door ---------------------
check('METAL constants: max 2 plates/door, 2 sheets + 1 gas per plate, 1 sheet back on removal', (() => {
  return (
    METAL.maxPlates === 2 &&
    METAL.sheetsPerPlate === 2 &&
    METAL.gasPerWeld === 1 &&
    METAL.sheetsReturnedPerPlate === 1 &&
    METAL.weldTimeSec === 8 &&
    METAL.unplateTimeSec === 6
  );
})(), JSON.stringify(METAL));
check('metalPlateHpForLevel: 60 at 0, 66 at 1, 72 at 2, 120 at 10', (() => {
  return (
    metalPlateHpForLevel(0) === 60 &&
    metalPlateHpForLevel(1) === 66 &&
    metalPlateHpForLevel(2) === 72 &&
    metalPlateHpForLevel(10) === 120
  );
})(), `${metalPlateHpForLevel(0)}/${metalPlateHpForLevel(1)}/${metalPlateHpForLevel(2)}/${metalPlateHpForLevel(10)}`);
check('a steel plate is exactly 2x a wooden plank at the same skill level (0, 5, 10)', (() => {
  return [0, 5, 10].every((lv) => metalPlateHpForLevel(lv) === 2 * plankHpForLevel(lv));
})(), '');
check('metalworkingTimeMult: 1.0 at 0, 0.95 at 1, 0.5 floor at 10', (() => {
  return (
    metalworkingTimeMult(0) === 1 && metalworkingTimeMult(1) === 0.95 && metalworkingTimeMult(10) === 0.5
  );
})(), `${metalworkingTimeMult(0)}/${metalworkingTimeMult(1)}/${metalworkingTimeMult(10)}`);
check('canWeldPlate gates plates at Metalworking 1', !canWeldPlate(0) && canWeldPlate(1) && canWeldPlate(10), '');
check('canWeldRepair gates body welds at Metalworking 2', !canWeldRepair(0) && !canWeldRepair(1) && canWeldRepair(2) && canWeldRepair(10), '');
check('weldBodyRepairAmount: 21 at L2, 30 at L5, 45 at L10', (() => {
  return weldBodyRepairAmount(2) === 21 && weldBodyRepairAmount(5) === 30 && weldBodyRepairAmount(10) === 45;
})(), `${weldBodyRepairAmount(2)}/${weldBodyRepairAmount(5)}/${weldBodyRepairAmount(10)}`);
check('a weld repair always restores more body than a scrap patch at the same level (2, 5, 10)', (() => {
  return [2, 5, 10].every((lv) => weldBodyRepairAmount(lv) > bodyRepairAmount(lv));
})(), '');
check('isWorkshopBuilding: commercial + industrial only (house/school/apartments are not)', (() => {
  return (
    isWorkshopBuilding('commercial') &&
    isWorkshopBuilding('industrial') &&
    !isWorkshopBuilding('house') &&
    !isWorkshopBuilding('school') &&
    !isWorkshopBuilding('apartments') &&
    !isWorkshopBuilding('')
  );
})(), '');

// --- barricades: steel is the outermost layer -------------------------------
check('freshBarricade has 0 steel plates at 60 HP', (() => {
  const s = freshBarricade();
  return s.metal === 0 && s.metalHp === 60 && s.planks === 0 && s.plankHp === 30 && s.doorHp === 100;
})(), '');
check('BARRICADE metal constants match METAL (60 HP, max 2, 2 sheets)', (() => {
  return (
    BARRICADE.metalPlateHp === METAL.plateHpBase &&
    BARRICADE.maxMetalPlates === METAL.maxPlates &&
    BARRICADE.metalSheetsPerPlate === METAL.sheetsPerPlate
  );
})(), '');
check('addMetalPlate: 2 plates max, third fails, HP is the passed value', (() => {
  const s = freshBarricade();
  const a = addMetalPlate(s, 66);
  const b = addMetalPlate(s, 66);
  const c = addMetalPlate(s, 66);
  return a && b && !c && s.metal === 2 && s.metalHp === 66;
})(), '');
check('removeMetalPlate: removes, fails at 0, remaining plate resets to full HP', (() => {
  const s = freshBarricade();
  if (removeMetalPlate(s, 66)) return false;
  addMetalPlate(s, 66);
  addMetalPlate(s, 66);
  s.metalHp = 10; // half-broken outer plate
  if (!removeMetalPlate(s, 66)) return false;
  return s.metal === 1 && s.metalHp === 66;
})(), '');
check('applyDoorDamage: steel absorbs first — a 10-dmg hit leaves planks + door untouched', (() => {
  const s = freshBarricade();
  addPlank(s, 30);
  addMetalPlate(s, 60);
  const r = applyDoorDamage(s, 10, 30, 60);
  return !r.metalBroken && !r.plankBroken && !r.doorBroken && s.metalHp === 50 && s.planks === 1 && s.plankHp === 30 && s.doorHp === 100;
})(), '');
check('applyDoorDamage: a 60-dmg hit breaks one plate and stops (no overflow to planks)', (() => {
  const s = freshBarricade();
  addPlank(s, 30);
  addMetalPlate(s, 60);
  addMetalPlate(s, 60);
  const r = applyDoorDamage(s, 60, 30, 60);
  return r.metalBroken && !r.plankBroken && !r.doorBroken && s.metal === 1 && s.metalHp === 60 && s.planks === 1 && s.doorHp === 100;
})(), '');
check('applyDoorDamage: after both plates break, the next hit breaks a plank, then the door', (() => {
  const s = freshBarricade();
  addPlank(s, 30);
  addMetalPlate(s, 60);
  applyDoorDamage(s, 60, 30, 60);
  const r1 = applyDoorDamage(s, 30, 30, 60);
  const r2 = applyDoorDamage(s, 100, 30, 60);
  return r1.plankBroken && !r1.metalBroken && s.planks === 0 && r2.doorBroken && s.doorHp === 0;
})(), '');
check('applyDoorDamage: wood-only doors behave exactly as before (plank breaks at 30)', (() => {
  const s = freshBarricade();
  addPlank(s, 30);
  const r = applyDoorDamage(s, 30, 30, 60);
  return r.plankBroken && !r.metalBroken && s.planks === 0 && s.doorHp === 100;
})(), '');
check('applyDoorDamage: a broken door is a no-op (doorBroken true, nothing changes)', (() => {
  const s = freshBarricade();
  s.doorHp = 0;
  const before = JSON.stringify(s);
  const r = applyDoorDamage(s, 50, 30, 60);
  return r.doorBroken && JSON.stringify(s) === before;
})(), '');

// --- items: welding kit + two forged weapons --------------------------------
check('metal_sheet: misc, 1.0 kg', ITEM_DEFS.metal_sheet?.kind === 'misc' && ITEM_DEFS.metal_sheet?.weight === 1.0, '');
check('gas_canister: misc, 2.0 kg', ITEM_DEFS.gas_canister?.kind === 'misc' && ITEM_DEFS.gas_canister?.weight === 2.0, '');
check('welding_torch: tool, 1.0 kg', ITEM_DEFS.welding_torch?.kind === 'tool' && ITEM_DEFS.welding_torch?.weight === 1.0, '');
check('pipe: weapon 22 dmg / 1.7m / 0.7s / 40 durability / 1.4 knockback / 1.3 kg', (() => {
  const d = ITEM_DEFS.pipe;
  return d?.kind === 'weapon' && d.damage === 22 && d.range === 1.7 && d.cooldown === 0.7 && d.durability === 40 && d.knockback === 1.4 && d.weight === 1.3;
})(), JSON.stringify(ITEM_DEFS.pipe));
check('metal_spear: weapon 24 dmg / 2.4m / 0.85s / 35 durability / 1.2 knockback / 1.4 kg', (() => {
  const d = ITEM_DEFS.metal_spear;
  return d?.kind === 'weapon' && d.damage === 24 && d.range === 2.4 && d.cooldown === 0.85 && d.durability === 35 && d.knockback === 1.2 && d.weight === 1.4;
})(), JSON.stringify(ITEM_DEFS.metal_spear));
check('pipe beats the baseball bat (22 > 20 dmg, 40 > 25 durability)', (() => {
  const bat = ITEM_DEFS.bat;
  const pipe = ITEM_DEFS.pipe;
  return pipe.damage > bat.damage && pipe.durability > bat.durability;
})(), '');
check('metal_spear beats the wooden spear (24 > 18 dmg, 2.4 > 2.2 range, 35 > 20 durability)', (() => {
  const sp = ITEM_DEFS.spear;
  const ms = ITEM_DEFS.metal_spear;
  return ms.damage > sp.damage && ms.range > sp.range && ms.durability > sp.durability;
})(), '');
check('wearPerHit: pipe loses 2.5 condition/hit, metal_spear ~2.86 (weapons wear like the others)', (() => {
  return Math.abs(wearPerHit(ITEM_DEFS.pipe) - 2.5) < 1e-9 && Math.abs(wearPerHit(ITEM_DEFS.metal_spear) - 100 / 35) < 1e-9;
})(), `${wearPerHit(ITEM_DEFS.pipe)}/${wearPerHit(ITEM_DEFS.metal_spear)}`);

// --- recipes: forged weapons -------------------------------------------------
check('pipe recipe: 1 sheet + 1 gas consumed, torch kept (tool), 10s, flagged metalwork', (() => {
  const r = recipeById('pipe');
  if (!r || !r.metalwork || r.timeSec !== 10 || !r.result || r.result.id !== 'pipe') return false;
  const sheet = r.ingredients.find((i) => i.id === 'metal_sheet');
  const gas = r.ingredients.find((i) => i.id === 'gas_canister');
  const torch = r.ingredients.find((i) => i.id === 'welding_torch');
  return sheet?.count === 1 && sheet.consumed && gas?.count === 1 && gas.consumed && torch?.count === 1 && !torch.consumed;
})(), '');
check('metal_spear recipe: 1 sheet + 1 stick + 1 gas consumed, torch kept, 12s, flagged metalwork', (() => {
  const r = recipeById('metal_spear');
  if (!r || !r.metalwork || r.timeSec !== 12 || !r.result || r.result.id !== 'metal_spear') return false;
  const sheet = r.ingredients.find((i) => i.id === 'metal_sheet');
  const stick = r.ingredients.find((i) => i.id === 'stick');
  const gas = r.ingredients.find((i) => i.id === 'gas_canister');
  const torch = r.ingredients.find((i) => i.id === 'welding_torch');
  return sheet?.count === 1 && sheet.consumed && stick?.count === 1 && stick.consumed && gas?.count === 1 && gas.consumed && torch?.count === 1 && !torch.consumed;
})(), '');
check('canCraft: pipe needs the whole kit (torch / sheet / gas each gate it)', (() => {
  const inv = new Inventory();
  inv.items.push(makeItem('welding_torch'), makeItem('metal_sheet'), makeItem('gas_canister'));
  const r = recipeById('pipe');
  if (!canCraft(r, inv).ok) return false;
  inv.items.pop(); // gas gone
  if (canCraft(r, inv).ok) return false;
  inv.items.push(makeItem('gas_canister'));
  const torchIdx = inv.items.findIndex((it) => it.defId === 'welding_torch');
  inv.removeAt(torchIdx);
  return !canCraft(r, inv).ok;
})(), '');
check('crafting a pipe consumes the sheet + gas, keeps the torch, grants the pipe', (() => {
  const inv = new Inventory();
  inv.items.push(makeItem('welding_torch'), makeItem('metal_sheet'), makeItem('gas_canister'));
  const r = recipeById('pipe');
  consumeIngredients(r, inv);
  const left = grantResult(r, inv);
  const ids = inv.items.map((it) => it.defId);
  return left.length === 0 && ids.includes('welding_torch') && ids.includes('pipe') && !ids.includes('metal_sheet') && !ids.includes('gas_canister');
})(), '');
check('the four metalwork recipes are pipe + metal spear + the two GĐ71 forged blades', (() => {
  const mw = RECIPES.filter((r) => r.metalwork).map((r) => r.id);
  return JSON.stringify(mw.sort()) === JSON.stringify(['axe_steel', 'knife_steel', 'metal_spear', 'pipe']);
})(), RECIPES.filter((r) => r.metalwork).map((r) => r.id).join(','));

// --- loot: workshops are THE welding source ----------------------------------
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
function tableWeight(table, id) {
  return table.entries.filter((e) => e.id === id).reduce((s, e) => s + e.w, 0);
}
function tableTotal(table) {
  return table.entries.reduce((s, e) => s + e.w, 0);
}
check('WORKSHOP_LOOT exists: 1-3 items, 10% empty, sheet/gas/torch/pipe inside', (() => {
  if (!WORKSHOP_LOOT) return false;
  const ids = new Set(WORKSHOP_LOOT.entries.map((e) => e.id));
  return (
    WORKSHOP_LOOT.countMin === 1 &&
    WORKSHOP_LOOT.countMax === 3 &&
    WORKSHOP_LOOT.emptyChance === 0.1 &&
    ['metal_sheet', 'gas_canister', 'welding_torch', 'pipe'].every((id) => ids.has(id))
  );
})(), '');
check('workshop weights beat the shelf for every welding-kit item', (() => {
  return ['metal_sheet', 'gas_canister', 'welding_torch'].every(
    (id) => tableWeight(WORKSHOP_LOOT, id) > tableWeight(LOOT_TABLES.shelf, id),
  );
})(), '');
check('the kit is also findable outside workshops (shelf/desk/counter/trunk, at low weight)', (() => {
  return (
    tableWeight(LOOT_TABLES.shelf, 'metal_sheet') > 0 &&
    tableWeight(LOOT_TABLES.shelf, 'welding_torch') > 0 &&
    tableWeight(LOOT_TABLES.desk, 'metal_sheet') > 0 &&
    tableWeight(LOOT_TABLES.counter, 'metal_sheet') > 0 &&
    tableWeight(LOOT_TABLES.trunk, 'welding_torch') > 0
  );
})(), '');
function rollStats(table, rolls, type) {
  const rng = mulberry32(20261206);
  let sheets = 0;
  let torches = 0;
  let gas = 0;
  let withSheet = 0;
  for (let i = 0; i < rolls; i++) {
    const got = rollLoot(type, rng, undefined, table);
    let hadSheet = false;
    for (const it of got) {
      if (it.defId === 'metal_sheet') {
        sheets++;
        hadSheet = true;
      }
      if (it.defId === 'welding_torch') torches++;
      if (it.defId === 'gas_canister') gas++;
    }
    if (hadSheet) withSheet++;
  }
  return { rolls, sheets, torches, gas, withSheet };
}
function expectedPerRoll(table, id, avgPerPick) {
  return (
    (1 - table.emptyChance) *
    ((table.countMin + table.countMax) / 2) *
    (tableWeight(table, id) / tableTotal(table)) *
    avgPerPick
  );
}
const ws = rollStats(WORKSHOP_LOOT, 4000, 'shelf');
check('workshop rolls yield sheet metal at the table rate (measured vs expected)', (() => {
  const observed = ws.sheets / ws.rolls;
  const expected = expectedPerRoll(WORKSHOP_LOOT, 'metal_sheet', 1.5);
  return Math.abs(observed - expected) < 0.08;
})(), `observed ${(ws.sheets / ws.rolls).toFixed(3)} vs expected ${expectedPerRoll(WORKSHOP_LOOT, 'metal_sheet', 1.5).toFixed(3)}`);
check('workshop rolls yield torches at the table rate (measured vs expected)', (() => {
  const observed = ws.torches / ws.rolls;
  const expected = expectedPerRoll(WORKSHOP_LOOT, 'welding_torch', 1);
  return Math.abs(observed - expected) < 0.06;
})(), `observed ${(ws.torches / ws.rolls).toFixed(3)} vs expected ${expectedPerRoll(WORKSHOP_LOOT, 'welding_torch', 1).toFixed(3)}`);
check('workshop rolls: a sheet in >25% of rolls, a torch in >5%', ws.withSheet / ws.rolls > 0.25 && ws.torches / ws.rolls > 0.05, `${(ws.withSheet / ws.rolls).toFixed(2)}/${(ws.torches / ws.rolls).toFixed(2)}`);
const sh = rollStats(LOOT_TABLES.shelf, 4000, 'shelf');
check('shelf rolls yield sheet metal far less often than workshop rolls', (() => {
  return sh.sheets / sh.rolls < ws.sheets / ws.rolls / 3;
})(), `shelf ${(sh.sheets / sh.rolls).toFixed(3)} vs workshop ${(ws.sheets / ws.rolls).toFixed(3)}`);

// --- save/load: skill + steel-plated doors round-trip ------------------------
// Minimal valid save (same shape collectSaveData emits; see check_e2e).
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 677,
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: {
        strength: { level: 3, xp: 45 },
        fitness: { level: 2, xp: 0 },
        metalworking: { level: 4, xp: 30 },
      },
      inventory: {
        items: [makeItem('katana'), makeItem('metal_sheet'), makeItem('gas_canister'), makeItem('welding_torch'), makeItem('pipe')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15,
      },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [],
      hordes: [],
      pickups: [],
      groundItems: [],
      containerLoot: [],
      doorOpen: [],
      interiors: [],
      barricades: [['3', { planks: 1, plankHp: 30, doorHp: 100, metal: 2, metalHp: 84 }]],
      built: [],
      plots: [],
      generators: [],
      cars: [],
      driving: -1,
      fuelPumps: [],
      radioOn: false,
      radioMin: 0,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
    },
  };
}
check('a save WITH Metalworking + a steel-plated door validates', validateSave(sampleSave()) !== null, '');
check('an old save WITHOUT the metalworking skill entry still validates', (() => {
  const old = sampleSave();
  delete old.run.skills.metalworking;
  return validateSave(old) !== null;
})(), '');
check('an old save whose barricades have NO metal fields still validates', (() => {
  const old = sampleSave();
  old.run.barricades = [['3', { planks: 1, plankHp: 30, doorHp: 100 }]];
  return validateSave(old) !== null;
})(), '');
check('write -> read round-trips the metalworking level + steel plates + kit items', (() => {
  writeSave(sampleSave());
  const back = readSave();
  if (back === null) return false;
  const b = back.run.barricades[0][1];
  return (
    back.run.skills.metalworking.level === 4 &&
    back.run.skills.metalworking.xp === 30 &&
    b.metal === 2 &&
    b.metalHp === 84 &&
    b.planks === 1 &&
    ['metal_sheet', 'gas_canister', 'welding_torch', 'pipe'].every((id) =>
      back.run.inventory.items.some((it) => it.defId === id),
    )
  );
})(), '');
check('save.ts: barricades are plain [key, state] pairs (no new field needed — metal rides in BarricadeState)', /barricades: \[string, BarricadeState\]\[\];/.test(readFileSync('src/save.ts', 'utf8')), '');

// --- scene wiring (source checks) -------------------------------------------
check('scene: TimedAction has barricadeMetal / unbarricadeMetal kinds', /kind: .*'barricadeMetal'.*'unbarricadeMetal'/.test(scene), '');
check('scene: TimedAction repairWhat includes weldBody', /repairWhat\?: 'engine' \| 'body' \| 'tire' \| 'weldBody'/.test(scene), '');
check('scene: O starts the metal barricade (keyJustDown O -> tryBarricadeMetal)', scene.includes("keyJustDown('O')") && scene.includes('tryBarricadeMetal()'), '');
check('scene: tryBarricadeMetal gates on level 1 + torch + 2 sheets + 1 gas + max plates', (() => {
  const i = scene.indexOf('private tryBarricadeMetal');
  const body = scene.slice(i, i + 2200);
  return (
    body.includes('canWeldPlate(mw)') &&
    body.includes("hasTool(this.inventory, 'welding_torch')") &&
    body.includes('BARRICADE.metalSheetsPerPlate') &&
    body.includes('METAL.gasPerWeld') &&
    body.includes('BARRICADE.maxMetalPlates') &&
    body.includes("kind: 'barricadeMetal'")
  );
})(), '');
check('scene: N cuts steel first (tryUnbarricade checks metal before planks)', (() => {
  const i = scene.indexOf('private tryUnbarricade');
  // FLOAT PROMPT: cửa sổ slice nới 1400 -> 1800 — tryUnbarricade nhận
  // thêm tham số bIdx (menu chuột phải chọn cửa rõ ràng) nên dòng
  // 's.planks <= 0' bị đẩy ra khỏi cửa sổ cũ (1098 / 1476).
  const body = scene.slice(i, i + 1800);
  const metalAt = body.indexOf('s.metal > 0');
  const plankAt = body.indexOf('s.planks <= 0');
  return metalAt > 0 && plankAt > 0 && metalAt < plankAt && body.includes("kind: 'unbarricadeMetal'");
})(), '');
check('scene: completing a weld consumes 2 sheets + 1 gas and adds a level-scaled plate', (() => {
  const i = scene.indexOf("} else if (a.kind === 'barricadeMetal' && a.bIdx !== undefined)");
  const body = scene.slice(i, i + 2400);
  return (
    body.includes("removeDefs(this.inventory, 'metal_sheet', BARRICADE.metalSheetsPerPlate)") &&
    body.includes("removeDefs(this.inventory, 'gas_canister', METAL.gasPerWeld)") &&
    body.includes('addMetalPlate(s, metalPlateHpForLevel(mw))') &&
    body.includes("gainSkillXp('metalworking', SKILL_XP.metalworkingBarricade)")
  );
})(), '');
check('scene: cutting a plate off returns 1 sheet (the other was consumed by the weld)', (() => {
  const i = scene.indexOf("} else if (a.kind === 'unbarricadeMetal' && a.bIdx !== undefined)");
  const body = scene.slice(i, i + 1800);
  return (
    body.includes('removeMetalPlate(s, metalPlateHpForLevel') &&
    body.includes("makeItem('metal_sheet')") &&
    body.includes("gainSkillXp('metalworking', SKILL_XP.metalworkingUnbarricade)")
  );
})(), '');
check('scene: R near a car offers the weld (L2 + torch + sheet + gas) before the scrap patch', (() => {
  const i = scene.indexOf('private tryRepair');
  const body = scene.slice(i, i + 4200); // GĐ57: battery/brakes branches widened tryRepair
  const weldAt = body.indexOf("repairWhat: 'weldBody'");
  const scrapAt = body.indexOf("repairWhat: 'body'");
  return (
    weldAt > 0 &&
    scrapAt > 0 &&
    weldAt < scrapAt &&
    body.includes('canWeldRepair(mw)') &&
    body.includes('weldBodyRepairAmount(mw)') &&
    body.includes("label: `Đang hàn thân xe")
  );
})(), '');
check('scene: completing a weld consumes sheet + gas, restores the weld amount, teaches Metalworking', (() => {
  const i = scene.indexOf("a.repairWhat === 'weldBody'");
  const body = scene.slice(i, i + 2400); // GĐ83: the rust-clear lines pushed the XP call past 1800
  return (
    body.includes("removeDefs(this.inventory, 'metal_sheet', METAL.sheetsPerWeldRepair)") &&
    body.includes("removeDefs(this.inventory, 'gas_canister', METAL.gasPerWeld)") &&
    body.includes('weldBodyRepairAmount(mw)') &&
    body.includes("gainSkillXp('metalworking', SKILL_XP.metalworkingWeldRepair)")
  );
})(), '');
check('scene: forging a metal weapon teaches Metalworking (not Carpentry)', (() => {
  const i = scene.indexOf("if ((a.kind === 'craft' || a.kind === 'cook') && (a.recipeId || a.cookId))");
  const body = scene.slice(i, i + 4800); // GĐ71: the magazine-recipe XP branches pushed the metalwork branch past 3200
  return body.includes('r.metalwork') && body.includes("gainSkillXp('metalworking', SKILL_XP.metalworkingCraft)");
})(), '');
check('scene: welding work runs faster with Metalworking (startTimed)', (() => {
  const i = scene.indexOf('private startTimed');
  const body = scene.slice(i, i + 1600);
  return (
    body.includes("a.kind === 'barricadeMetal'") &&
    body.includes("a.kind === 'unbarricadeMetal'") &&
    body.includes('metalworkingTimeMult(skillLevel(this.character.skills, ') &&
    body.includes("recipeById(a.recipeId)?.metalwork")
  );
})(), '');
check('scene: a steel-plated door cannot be opened (toggleDoor checks metal first)', (() => {
  const i = scene.indexOf('private toggleDoor');
  const body = scene.slice(i, i + 800);
  const metalAt = body.indexOf('this.doorMetal(bIdx) > 0');
  const plankAt = body.indexOf('this.doorPlanks(bIdx) > 0');
  return metalAt > 0 && plankAt > 0 && metalAt < plankAt;
})(), '');
check('scene: zombie door attacks pass the level-scaled plate HP and report broken plates', (() => {
  const i = scene.indexOf('private attackDoor');
  const body = scene.slice(i, i + 1600);
  return (
    body.includes('metalPlateHpForLevel(skillLevel(this.character.skills, ') &&
    body.includes('r.metalBroken') &&
    body.includes('phá vỡ một tấm thép')
  );
})(), '');
check('scene: barricadeOf normalizes old saves (missing metal fields default to 0 / full HP)', (() => {
  const i = scene.indexOf('private barricadeOf');
  const body = scene.slice(i, i + 900);
  return body.includes('s.metal === undefined') && body.includes('s.metalHp === undefined');
})(), '');
check('scene: lootFor rolls WORKSHOP_LOOT for shelf/desk/counter in workshop buildings', (() => {
  const i = scene.indexOf('private lootFor');
  const body = scene.slice(i, i + 1600);
  return body.includes('isWorkshopBuilding(') && body.includes('WORKSHOP_LOOT');
})(), '');
check('scene: the 7-day refill uses the same table as the first roll (workshop included)', (() => {
  const i = scene.indexOf('private refillContainer');
  const body = scene.slice(i, i + 2500);
  return body.includes('WORKSHOP_LOOT') && body.includes('SCHOOL_LOOT') && body.includes('rollLoot(type, rng, this.clockMin, override)');
})(), '');
check('scene: skills panel lists Metalworking (15 rows) with the plate-HP effect line', (() => {
  const i = scene.indexOf('const skillIds: SkillId[]');
  const body = scene.slice(i, i + 420);
  const eff = scene.indexOf('metalworking: (lv) =>');
  return body.includes("'metalworking'") && eff > 0 && scene.slice(eff, eff + 200).includes('metalPlateHpForLevel(lv)');
})(), '');
check('scene: touch context carries doorMetal for the weld pills', scene.includes('doorMetal: this.nearestBarricade ? this.nearestBarricade.metal : null'), '');
// uiux-hud: the barricade prompts moved to barricadeLine() in
// src/uilayout.ts (the scene passes planks/metal counts).
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8');
check('scene: hint bar shows the O weld hint when no barricade is on the door', uiLayoutSrc.includes('O: Hàn cửa thép'), '');
check('touch: barricadeMetal is O / Hàn cửa, unbarricadeMetal is N / Gỡ thép', (() => {
  return (
    TOUCH_ACTION_KEY.barricadeMetal === 'O' &&
    TOUCH_ACTION_KEY.unbarricadeMetal === 'N' &&
    TOUCH_ACTION_LABEL.barricadeMetal === 'Hàn cửa' &&
    TOUCH_ACTION_LABEL.unbarricadeMetal === 'Gỡ thép'
  );
})(), '');
check('touch: contextButtons shows Hàn cửa below the plate cap and Gỡ thép when steel is on', (() => {
  const base = { driving: false, paused: false, gameOver: false, sleeping: false, panelOpen: false, placing: false, sneaking: false, interactKind: null, interactLabel: null, doorPlanks: 0, doorMetal: 0, canDigPlot: false, canDigWorms: false, canDismantle: false, nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false, portrait: false };
  const noSteel = contextButtons({ ...base, doorPlanks: 0, doorMetal: 0 });
  const oneSteel = contextButtons({ ...base, doorPlanks: 0, doorMetal: 1 });
  const fullSteel = contextButtons({ ...base, doorPlanks: 0, doorMetal: 2 });
  return (
    noSteel.includes('barricadeMetal') &&
    !noSteel.includes('unbarricadeMetal') &&
    oneSteel.includes('barricadeMetal') &&
    oneSteel.includes('unbarricadeMetal') &&
    !fullSteel.includes('barricadeMetal') &&
    fullSteel.includes('unbarricadeMetal')
  );
})(), '');
check('touch: Gỡ ván pill hides while steel is on the door (N cuts steel first)', (() => {
  const base = { driving: false, paused: false, gameOver: false, sleeping: false, panelOpen: false, placing: false, sneaking: false, interactKind: null, interactLabel: null, doorPlanks: 2, doorMetal: 1, canDigPlot: false, canDigWorms: false, canDismantle: false, nearCar: false, nearCarLockedNoKey: false, canReload: false, gunJammed: false, portrait: false };
  const btns = contextButtons(base);
  return btns.includes('unbarricadeMetal') && !btns.includes('unbarricade');
})(), '');
check('touch: MAX_METAL_PLATES_PER_DOOR is 2 (matches BARRICADE.maxMetalPlates)', MAX_METAL_PLATES_PER_DOOR === 2 && MAX_METAL_PLATES_PER_DOOR === BARRICADE.maxMetalPlates, '');
check('crafting.ts: the four metalwork recipes are flagged metalwork (pipe + metal spear + 2 GĐ71 forged blades)', (() => {
  return craftingSrc.includes("metalwork: true") && (craftingSrc.match(/metalwork: true/g) || []).length === 4;
})(), '');

console.log(`\n${fail === 0 ? 'ALL METALWORKING CHECKS PASSED' : `${fail} METALWORKING CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
