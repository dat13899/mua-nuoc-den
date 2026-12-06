import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ14 — Electrical skill self-check (node, no browser): bundles the
// pure modules with esbuild and asserts the 15th skill (registration,
// XP curve, panel), the two hotwire paths (GĐ9 Mechanics kept +
// Electrical 1), the three electrical recipes (skill gates), the
// flashlight (brighter than a torch, same 6-hour charge), the
// handheld-radio craft (same `radio` item), generator wear + repair,
// the motion sensor (10m, 5-minute cooldown), the new loot (wire /
// bulb / radio parts in house + trunk tables), save round-trip +
// old-save compatibility, and the scene wiring. Run:
// node scripts/check_electrical.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts uses it at call time)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const out = __checkJoin(__checkTmpdir(), 'electrical-bundle.mjs');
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
  ELECTRICAL,
  canHotwire, hotwireChance,
  canHotwireEither, hotwireEffectiveLevel,
  electricalTimeMult, genRepairAmount, genCondition, genWearAfter,
  nearestDist, scanMotionSensors,
  SKILL_IDS, SKILL_NAME, SKILL_EFFECT, SKILL_XP,
  MAX_SKILL_LEVEL, freshSkills, gainXp, xpForNext,
  ITEM_DEFS, LOOT_TABLES, rollLoot,
  RECIPES, recipeById, canCraft, Inventory, makeItem, countOfDef,
  SAVE_VERSION, validateSave, readSave, writeSave,
  mulberry32,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const audioSrc = readFileSync('src/audio.ts', 'utf8');
const count = (src, sub) => src.split(sub).length - 1;
const approx = (a, b) => Math.abs(a - b) < 1e-9;

// --- constants -------------------------------------------------------------
check('ELECTRICAL.hotwireMinMechanics = 1 (GĐ9 gate kept)', ELECTRICAL.hotwireMinMechanics === 1, String(ELECTRICAL.hotwireMinMechanics));
check('ELECTRICAL.hotwireMinElectrical = 1 (Zomboid Electrical path)', ELECTRICAL.hotwireMinElectrical === 1, String(ELECTRICAL.hotwireMinElectrical));
check('ELECTRICAL.flashlightLight = 0.4 (brighter than torch 0.25)', ELECTRICAL.flashlightLight === 0.4, String(ELECTRICAL.flashlightLight));
check('ELECTRICAL.flashlightBurnMin = 360 (one charge = 6 game-hours)', ELECTRICAL.flashlightBurnMin === 360, String(ELECTRICAL.flashlightBurnMin));
check('ELECTRICAL.sensorRange = 10m', ELECTRICAL.sensorRange === 10, String(ELECTRICAL.sensorRange));
check('ELECTRICAL.sensorCooldownMin = 5 game-minutes', ELECTRICAL.sensorCooldownMin === 5, String(ELECTRICAL.sensorCooldownMin));
check('ELECTRICAL.sensorScanSec = 1s', ELECTRICAL.sensorScanSec === 1, String(ELECTRICAL.sensorScanSec));
check('ELECTRICAL.sensorMax = 10 placed sensors', ELECTRICAL.sensorMax === 10, String(ELECTRICAL.sensorMax));
check('ELECTRICAL.sensorPlaceReach = 2m from the door opening', ELECTRICAL.sensorPlaceReach === 2, String(ELECTRICAL.sensorPlaceReach));
check('ELECTRICAL.genWearPerHour = 1 condition/hour while running', ELECTRICAL.genWearPerHour === 1, String(ELECTRICAL.genWearPerHour));
check('ELECTRICAL.genRepairMinLevel = 3', ELECTRICAL.genRepairMinLevel === 3, String(ELECTRICAL.genRepairMinLevel));
check('ELECTRICAL.genRepairBase = 30 (+5/level)', ELECTRICAL.genRepairBase === 30 && ELECTRICAL.genRepairPerLevel === 5, `${ELECTRICAL.genRepairBase}+${ELECTRICAL.genRepairPerLevel}`);
check('ELECTRICAL.genRepairTimeSec = 30s base', ELECTRICAL.genRepairTimeSec === 30, String(ELECTRICAL.genRepairTimeSec));

// --- skill registration ------------------------------------------------------
check('17 skills: Electrical added (SKILL_IDS, SKILL_NAME, SKILL_EFFECT) — Metalworking is the 15th, Tailoring the 16th, Trapping the 17th',
  SKILL_IDS.length === 17 && SKILL_IDS.includes('electrical') && SKILL_IDS.includes('metalworking') && SKILL_IDS.includes('tailoring') && SKILL_IDS.includes('trapping') &&
  SKILL_NAME.electrical === 'Điện' && typeof SKILL_EFFECT.electrical === 'string' && SKILL_EFFECT.electrical.length > 0,
  JSON.stringify(SKILL_IDS));
check('freshSkills() starts Electrical at 0/0', (() => {
  const s = freshSkills();
  return s.electrical.level === 0 && s.electrical.xp === 0;
})(), '');
check('Electrical follows the same XP curve (100 to level 1, cap 10)', (() => {
  const s = freshSkills();
  if (xpForNext(0) !== 100 || xpForNext(9) !== 1000) return false;
  if (gainXp(s, 'electrical', 100) !== 1 || s.electrical.level !== 1) return false;
  if (gainXp(s, 'electrical', 100000) !== 9 || s.electrical.level !== MAX_SKILL_LEVEL) return false;
  if (gainXp(s, 'electrical', 1000) !== 0 || s.electrical.xp !== 0) return false;
  return true;
})(), '');
check('SKILL_XP electrical values all positive',
  SKILL_XP.electricalCraft > 0 && SKILL_XP.electricalHotwire > 0 &&
  SKILL_XP.electricalRepair > 0 && SKILL_XP.electricalSensor > 0,
  JSON.stringify({ c: SKILL_XP.electricalCraft, h: SKILL_XP.electricalHotwire, r: SKILL_XP.electricalRepair, s: SKILL_XP.electricalSensor }));

// --- hotwire: GĐ9 gate untouched + Electrical path ---------------------------
check('canHotwire unchanged: Mechanics 0 cannot, 1 can (GĐ9 pin)',
  !canHotwire(0) && canHotwire(1) && canHotwire(10), '');
check('canHotwireEither: neither skill -> no; either one alone -> yes',
  !canHotwireEither(0, 0) && canHotwireEither(1, 0) && canHotwireEither(0, 1) &&
  canHotwireEither(0, 10) && canHotwireEither(10, 0) && canHotwireEither(3, 5), '');
check('hotwireEffectiveLevel is the higher skill',
  hotwireEffectiveLevel(1, 5) === 5 && hotwireEffectiveLevel(5, 1) === 5 &&
  hotwireEffectiveLevel(0, 0) === 0 && hotwireEffectiveLevel(10, 10) === 10, '');
check('hotwireChance unchanged: 32% at 1, 60% at 5, 95% at 10 (cap)',
  approx(hotwireChance(1), 0.32) && approx(hotwireChance(5), 0.6) &&
  approx(hotwireChance(10), 0.95) && approx(hotwireChance(0), 0.25), '');

// --- generator repair math ----------------------------------------------------
check('electricalTimeMult: 1.0 at 0, 0.95 at 1, 0.75 at 5, 0.5 at 10 (floor)',
  approx(electricalTimeMult(0), 1) && approx(electricalTimeMult(1), 0.95) &&
  approx(electricalTimeMult(5), 0.75) && approx(electricalTimeMult(10), 0.5), '');
check('genRepairAmount: 30 at 0, 45 at 3, 80 at 10',
  genRepairAmount(0) === 30 && genRepairAmount(3) === 45 && genRepairAmount(10) === 80, '');
check('genCondition: missing field = 100 (old save), explicit 0 stays 0',
  genCondition({}) === 100 && genCondition({ condition: 37 }) === 37 && genCondition({ condition: 0 }) === 0, '');
check('genWearAfter: 1/hour, floors at 0, fractional hours wear fractionally',
  genWearAfter(100, 1) === 99 && genWearAfter(100, 100) === 0 &&
  genWearAfter(0, 5) === 0 && approx(genWearAfter(50, 0.5), 49.5), '');

// --- motion sensor scan ---------------------------------------------------------
const doorPos = (b) => ({ x: b * 100, y: 0 }); // door 0 at (0,0), door 1 at (100,0)
check('nearestDist: empty list is Infinity, nearest wins',
  nearestDist(0, 0, []) === Infinity && nearestDist(0, 0, [{ x: 30, y: 40 }, { x: 3, y: 4 }]) === 5, '');
check('scanMotionSensors: zombie at 10m fires (boundary), at 10.01m does not', (() => {
  const s = [{ bIdx: 0, lastAlertMin: 0 }];
  const at10 = scanMotionSensors(s, [{ x: 10, y: 0 }], doorPos, 100);
  const past10 = scanMotionSensors(s, [{ x: 10.01, y: 0 }], doorPos, 100);
  return at10.length === 1 && at10[0] === 0 && past10.length === 0;
})(), '');
check('scanMotionSensors: cooldown — 4 min after alert is silent, 5 min fires', (() => {
  const s = [{ bIdx: 0, lastAlertMin: 100 }];
  const early = scanMotionSensors(s, [{ x: 5, y: 0 }], doorPos, 104);
  const ready = scanMotionSensors(s, [{ x: 5, y: 0 }], doorPos, 105);
  return early.length === 0 && ready.length === 1;
})(), '');
check('scanMotionSensors: no zombie in range -> none; two doors, only the near one fires', (() => {
  const s = [
    { bIdx: 0, lastAlertMin: 0 },
    { bIdx: 1, lastAlertMin: 0 },
  ];
  const none = scanMotionSensors(s, [{ x: 50, y: 0 }], doorPos, 100);
  const one = scanMotionSensors(s, [{ x: 5, y: 0 }], doorPos, 100);
  return none.length === 0 && one.length === 1 && one[0] === 0;
})(), '');
check('scanMotionSensors: a horde loitering does not re-fire inside the cooldown', (() => {
  const s = [{ bIdx: 0, lastAlertMin: 100 }];
  const zombies = [{ x: 2, y: 0 }, { x: 4, y: 0 }, { x: 6, y: 0 }];
  // first alert at 105 spends the cooldown; the same zombies at 106 stay silent
  const first = scanMotionSensors(s, zombies, doorPos, 105);
  s[0].lastAlertMin = 105;
  const second = scanMotionSensors(s, zombies, doorPos, 106);
  return first.length === 1 && second.length === 0;
})(), '');

// --- items -----------------------------------------------------------------------
check('new defs exist with weight > 0 and Vietnamese names',
  ITEM_DEFS.wire?.name === 'Dây điện' && ITEM_DEFS.wire?.weight === 0.2 &&
  ITEM_DEFS.bulb?.name === 'Bóng đèn' && ITEM_DEFS.bulb?.weight === 0.1 &&
  ITEM_DEFS.radio_parts?.name === 'Linh kiện radio' && ITEM_DEFS.radio_parts?.weight === 0.3 &&
  ITEM_DEFS.motion_sensor?.name === 'Cảm biến chuyển động' && ITEM_DEFS.motion_sensor?.weight === 0.5, '');
check('flashlight: weapon, light 0.4 > torch 0.25, 6-hour charge, durability 100',
  ITEM_DEFS.flashlight?.kind === 'weapon' && ITEM_DEFS.flashlight?.light === 0.4 &&
  ITEM_DEFS.flashlight?.light > (ITEM_DEFS.torch?.light ?? 0) &&
  ITEM_DEFS.flashlight?.burnPerMin === 100 / 360 && ITEM_DEFS.flashlight?.durability === 100, '');
check('flashlight burns out like a torch (same burnPerMin)',
  ITEM_DEFS.flashlight?.burnPerMin === ITEM_DEFS.torch?.burnPerMin, '');

// --- loot --------------------------------------------------------------------------
check('loot tables list the new parts (shelf / counter / desk / trunk)',
  LOOT_TABLES.shelf.entries.some((e) => e.id === 'wire') &&
  LOOT_TABLES.shelf.entries.some((e) => e.id === 'bulb') &&
  LOOT_TABLES.shelf.entries.some((e) => e.id === 'radio_parts') &&
  LOOT_TABLES.counter.entries.some((e) => e.id === 'wire') &&
  LOOT_TABLES.desk.entries.some((e) => e.id === 'radio_parts') &&
  LOOT_TABLES.trunk.entries.some((e) => e.id === 'wire') &&
  LOOT_TABLES.trunk.entries.some((e) => e.id === 'bulb'), '');
check('loot: wire/bulb/radio_parts actually roll on shelves (2000 rolls)', (() => {
  const rng = mulberry32(4242);
  let wire = 0;
  let bulb = 0;
  let parts = 0;
  for (let i = 0; i < 2000; i++) {
    for (const it of rollLoot('shelf', rng, undefined)) {
      if (it.defId === 'wire') wire++;
      if (it.defId === 'bulb') bulb++;
      if (it.defId === 'radio_parts') parts++;
    }
  }
  return wire > 20 && bulb > 20 && parts > 10;
})(), '');
check('loot: wire rolls in car trunks too (garage spares, 2000 rolls)', (() => {
  const rng = mulberry32(777);
  let wire = 0;
  for (let i = 0; i < 2000; i++) {
    if (rollLoot('trunk', rng, 0).some((it) => it.defId === 'wire')) wire++;
  }
  return wire > 20;
})(), '');
check('loot: flashlight + motion sensor are craft-only (never in loot)', (() => {
  const rng = mulberry32(99);
  for (const table of ['shelf', 'counter', 'desk', 'trunk', 'wardrobe']) {
    for (let i = 0; i < 500; i++) {
      if (
        rollLoot(table, rng, 0).some((it) => it.defId === 'flashlight' || it.defId === 'motion_sensor')
      ) {
        return false;
      }
    }
  }
  return true;
})(), '');

// --- recipes -----------------------------------------------------------------------
const invWith = (...defIds) => {
  const inv = new Inventory();
  for (const id of defIds) inv.add(makeItem(id));
  return inv;
};
const skillsAt = (electrical) => {
  const s = freshSkills();
  s.electrical.level = electrical;
  return s;
};
check('recipes exist: flashlight (L1), hand_radio (L2), motion_sensor (L5)',
  recipeById('flashlight')?.skillReq?.level === 1 &&
  recipeById('hand_radio')?.skillReq?.level === 2 &&
  recipeById('motion_sensor')?.skillReq?.level === 5 &&
  recipeById('flashlight')?.skillReq?.skill === 'electrical' &&
  recipeById('hand_radio')?.skillReq?.skill === 'electrical' &&
  recipeById('motion_sensor')?.skillReq?.skill === 'electrical', '');
check('flashlight recipe: 1 battery + 1 bulb -> 1 flashlight',
  (() => {
    const r = recipeById('flashlight');
    return r.result?.id === 'flashlight' && r.result?.count === 1 &&
      r.ingredients.some((i) => i.id === 'battery' && i.count === 1 && i.consumed) &&
      r.ingredients.some((i) => i.id === 'bulb' && i.count === 1 && i.consumed) &&
      r.ingredients.length === 2;
  })(), '');
check('hand_radio recipe: radio_parts + wire + battery -> the existing `radio` item',
  (() => {
    const r = recipeById('hand_radio');
    return r.result?.id === 'radio' && ITEM_DEFS.radio?.name === 'Radio' &&
      r.ingredients.some((i) => i.id === 'radio_parts' && i.count === 1) &&
      r.ingredients.some((i) => i.id === 'wire' && i.count === 1) &&
      r.ingredients.some((i) => i.id === 'battery' && i.count === 1);
  })(), '');
check('motion_sensor recipe: radio_parts + 2 wire + battery -> 1 sensor',
  (() => {
    const r = recipeById('motion_sensor');
    return r.result?.id === 'motion_sensor' &&
      r.ingredients.some((i) => i.id === 'radio_parts' && i.count === 1) &&
      r.ingredients.some((i) => i.id === 'wire' && i.count === 2) &&
      r.ingredients.some((i) => i.id === 'battery' && i.count === 1);
  })(), '');
check('canCraft: skill gate blocks below the level, names the skill ("Điện cấp 0/1")', (() => {
  const inv = invWith('battery', 'bulb');
  const chk = canCraft(recipeById('flashlight'), inv, skillsAt(0));
  return !chk.ok && chk.missing.some((m) => m.includes('Điện cấp 0/1'));
})(), JSON.stringify(canCraft(recipeById('flashlight'), invWith('battery', 'bulb'), skillsAt(0)).missing));
check('canCraft: at the level the gate opens (flashlight L1, radio L2, sensor L5)', (() => {
  const f = canCraft(recipeById('flashlight'), invWith('battery', 'bulb'), skillsAt(1));
  const r = canCraft(recipeById('hand_radio'), invWith('radio_parts', 'wire', 'battery'), skillsAt(2));
  const s = canCraft(recipeById('motion_sensor'), invWith('radio_parts', 'wire', 'wire', 'battery'), skillsAt(5));
  return f.ok && r.ok && s.ok;
})(), '');
check('canCraft: Electrical 4 cannot build the L5 sensor, but can build the radio', (() => {
  const s = canCraft(recipeById('motion_sensor'), invWith('radio_parts', 'wire', 'wire', 'battery'), skillsAt(4));
  const r = canCraft(recipeById('hand_radio'), invWith('radio_parts', 'wire', 'battery'), skillsAt(4));
  return !s.ok && r.ok;
})(), '');
check('canCraft: no skills arg -> skill-gated recipe reports the requirement (safe default)',
  !canCraft(recipeById('flashlight'), invWith('battery', 'bulb')).ok, '');
check('canCraft: old recipes unaffected by the gate (torch with 2 args still works)',
  canCraft(recipeById('torch'), invWith('stick', 'cloth', 'lighter')).ok, '');
check('recipe ids are unique', new Set(RECIPES.map((r) => r.id)).size === RECIPES.length, '');

// --- save / load -------------------------------------------------------------------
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
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 }, electrical: { level: 2, xp: 50 } },
      inventory: {
        items: [makeItem('katana'), makeItem('flashlight'), makeItem('wire')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15,
      },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [{ x: 110, y: 210, hp: 50, maxHp: 50, type: 'shambler', walk: 1, chase: 2.2, horde: 0, state: 'wander', targetX: 0, targetY: 0, retarget: 0, attackCd: 0, stuck: 0, stuckX: 0, stuckY: 0, stuckT: 0, phase: 0, shirt: 0, pants: 0, seed: 1, deathT: 0, carHitCd: 0, faceX: 0, faceY: 0, losT: 0, los: false, lastSeenX: 0, lastSeenY: 0, loseT: 0, invX: 0, invY: 0, invT: 0 }],
      hordes: [{ cx: 500, cy: 500, tx: 500, ty: 500, retarget: 0, radius: 10 }],
      pickups: [{ x: 105, y: 205, defId: 'canned_food', taken: false }],
      groundItems: [{ x: 106, y: 206, item: makeItem('water') }],
      containerLoot: [['3:f2', [makeItem('bandage')]]],
      doorOpen: [['3', true]],
      interiors: [],
      barricades: [['3', { planks: 2, plankHp: 30, doorHp: 80 }]],
      built: [{ x: 120, y: 210, kind: 'wall', loot: [] }],
      plots: [['130,220', { x: 130, y: 220, crop: 'cabbage', progress: 0.3, water: 40, dryDays: 0, dead: false }]],
      generators: [{ x: 140, y: 230, fuel: 5, on: true, condition: 62 }],
      sensors: [{ bIdx: 3, lastAlertMin: 500 }],
      cars: [{ x: 150, y: 240, angle: 0.5, speed: 0, type: 'sedan', engine: 80, body: 90, fuel: 20, locked: false, keyKind: 'ignition', hasKey: true, hotwired: false, started: false, lights: false, flatTires: 0, trunk: [makeItem('gasoline')], lowWarned: false, color: 0x808080 }],
      driving: -1,
      fuelPumps: [{ x: 150, y: 240, poiIdx: 2, supply: 400 }],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      alarms: { triggered: [3, 7], active: { bIdx: 7, endMin: 800 } },
    },
  };
}
check('save: a save WITH sensors + generator condition validates', validateSave(sampleSave()) !== null, '');
check('save: an old save WITHOUT sensors still validates (field optional)',
  (() => {
    const old = sampleSave();
    delete old.run.sensors;
    return validateSave(old) !== null;
  })(), '');
check('save: an old generator WITHOUT condition still validates (defaults to 100)',
  (() => {
    const old = sampleSave();
    delete old.run.generators[0].condition;
    return validateSave(old) !== null;
  })(), '');
check('save: an old save WITHOUT the electrical skill still validates (merges over freshSkills)',
  (() => {
    const old = sampleSave();
    delete old.run.skills.electrical;
    return validateSave(old) !== null;
  })(), '');
check('save: corrupt sensors are rejected (bIdx not a number)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, sensors: [{ bIdx: 'x', lastAlertMin: 1 }] } }) === null, '');
check('save: corrupt sensors are rejected (lastAlertMin missing)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, sensors: [{ bIdx: 3 }] } }) === null, '');
check('save: corrupt sensors are rejected (not an array)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, sensors: 42 } }) === null, '');
check('save: corrupt generator condition is rejected (string)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, generators: [{ x: 1, y: 2, fuel: 5, on: true, condition: 'worn' }] } }) === null, '');
check('save: corrupt generator condition is rejected (out of range 101)',
  validateSave({ ...sampleSave(), run: { ...sampleSave().run, generators: [{ x: 1, y: 2, fuel: 5, on: true, condition: 101 }] } }) === null, '');
check('save: write -> read round-trips sensors + generator condition + electrical level', (() => {
  writeSave(sampleSave());
  const back = readSave();
  return back !== null &&
    back.run.sensors.length === 1 && back.run.sensors[0].bIdx === 3 && back.run.sensors[0].lastAlertMin === 500 &&
    back.run.generators[0].condition === 62 &&
    back.run.skills.electrical.level === 2 && back.run.skills.electrical.xp === 50 &&
    back.run.inventory.items.some((it) => it.defId === 'flashlight');
})(), '');
check('save: save.ts declares the optional sensors field + validator + generator condition',
  saveSrc.includes('sensors?: SensorSave[]') && saveSrc.includes('isSensorArray') &&
  saveSrc.includes('condition?: number'), '');

// --- scene wiring ---------------------------------------------------------------------
check('scene imports the electrical module + the either-gate helpers',
  scene.includes("from '../electrical'") && scene.includes('canHotwireEither') &&
  scene.includes('hotwireEffectiveLevel') && scene.includes('scanMotionSensors') &&
  scene.includes('genCondition') && scene.includes('genRepairAmount'), '');
check('scene: tryHotwire gates on either skill and names both in the notice',
  scene.includes('canHotwireEither(mechLv, elecLv)') && scene.includes('hotwireEffectiveLevel(mechLv, elecLv)') &&
  scene.includes('Cần Cơ khí cấp 1 hoặc Điện cấp 1 mới câu dây được'), '');
check('scene: hotwire completion still rolls hotwireChance(lv) and grants Electrical XP when it opens the car',
  scene.includes('hotwireChance(lv)') && scene.includes("gainSkillXp('electrical', SKILL_XP.electricalHotwire)"), '');
check('scene: electrical crafts grant Electrical XP on completion',
  scene.includes("a.recipeId === 'flashlight'") && scene.includes("a.recipeId === 'hand_radio'") &&
  scene.includes("a.recipeId === 'motion_sensor'") && scene.includes("gainSkillXp('electrical', SKILL_XP.electricalCraft)"), '');
check('scene: craft panel + craft start pass the skills into canCraft (gate is enforced)',
  count(scene, 'canCraft(r, this.inventory, this.character.skills, this.magazinesRead)') >= 3 &&
  count(scene, 'canCraft(sel, this.inventory, this.character.skills, this.magazinesRead)') >= 1, '');
check('scene: skills panel lists Electrical (15 rows) with its effect line',
  scene.includes("'electrical', // GĐ14") && scene.includes('sửa máy phát +${genRepairAmount(lv)}'), '');
check('scene: generator wear ticks in tickWeather (wear 1/hour, breaks at 0)',
  scene.includes('genWearAfter(condBefore, gmin / 60)') && scene.includes('Máy phát điện đã hỏng!'), '');
check('scene: generator repair is a timed action (repairGen + genIdx + scrap + wire + Electrical 3)',
  scene.includes("kind: 'repairGen'") && scene.includes('genIdx: idx') &&
  scene.includes("countOfDef(this.inventory, 'scrap_metal')") &&
  scene.includes("countOfDef(this.inventory, 'wire')") &&
  scene.includes('ELECTRICAL.genRepairMinLevel'), '');
check('scene: motion-sensor placement (useItem branch, nearest door, one per door, max 10)',
  scene.includes("inst.defId === 'motion_sensor'") && scene.includes('nearestDoorIdx') &&
  scene.includes('Cửa này đã có cảm biến rồi') && scene.includes('ELECTRICAL.sensorMax'), '');
check('scene: sensor scan runs in tickWeather (1s throttle, beep + notice on alert)',
  scene.includes('sensorScanT') && scene.includes('scanMotionSensors(') &&
  scene.includes('this.sfx.beep()') && scene.includes('Cảm biến chuyển động: có zombie gần cửa!'), '');
check('scene: generator label shows condition + the broken-repair hint',
  scene.includes('tình trạng ${cond}%') && scene.includes('Máy phát điện: ĐÃ HỎNG'), '');
check('scene: flashlight burnout notice differs from the torch one',
  scene.includes('Đèn pin hết pin') && scene.includes('Đuốc đã tắt'), '');
check('scene: sensors + generator condition round-trip through collect/applySaveData',
  scene.includes('sensors: this.sensors.map((s) => ({ ...s }))') &&
  scene.includes('this.sensors = (r.sensors ?? [])') &&
  scene.includes('this.sensors = [];'), '');
check('scene: old saves merge skills over freshSkills (Electrical starts 0)',
  scene.includes('this.character.skills = { ...freshSkills(), ...r.skills }'), '');
check('audio: SoundFX has a beep() chirp for the sensor',
  audioSrc.includes('beep(): void') && audioSrc.includes('1200'), '');

console.log(fail === 0 ? `\nALL ELECTRICAL CHECKS PASSED (${total} asserts)` : `\n${fail} ELECTRICAL CHECK FAILURES`);
process.exit(fail === 0 ? 0 : 1);
