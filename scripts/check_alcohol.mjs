// GĐ65 alcohol self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the drunk meter per drink,
// mood relief, decay, combat/movement penalties, vomiting +
// pass-out, spirit disinfection, loot, the health-panel line, and
// the save + zone-transfer round-trip.
// Run: node scripts/check_alcohol.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// --- node localStorage polyfill (save.ts uses it at call time;
// same pattern as check_e2e.mjs — needed for the write/read test)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const out = join(tmpdir(), 'alcohol-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);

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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const {
  ALC, ALCOHOL_DRINKS, DRUNK_LEVEL_NAME,
  isAlcoholDrink, isSpirit,
  freshAlcoholState, drunkLevel, drunkLine,
  drinkAlcohol, decayAlcohol,
  drunkSpeedMult, drunkMeleeMult, drunkGunPenalty, drunkFatigueMult,
  alcoholVomitChance, shouldPassOut, applyDrinkRelief, alcoholFromSave,
  freshMedical, addWound, disinfect, disinfectWithAlcohol,
  hitChance, pelletHitChance,
  ITEM_DEFS, LOOT_TABLES, HANOI_MARKET_LOOT,
  freshMoodState,
  makeItem,
  SAVE_VERSION, validateSave, writeSave, readSave,
  freshTransferCharacter, collectTransferCharacter, restoreTransferCharacter,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const transferSrc = readFileSync('src/zonetransfer.ts', 'utf8');
const inTable = (table, id) => table.entries.some((e) => e.id === id);

// --- drunk meter: levels + line ---------------------------------------------
check('fresh alcohol state is sober (0)', freshAlcoholState().level === 0, '');
check('drunk levels follow 25/50/75/90 (same shape as Stress)',
  drunkLevel(0) === 0 && drunkLevel(24) === 0 && drunkLevel(25) === 1 &&
  drunkLevel(49) === 1 && drunkLevel(50) === 2 && drunkLevel(74) === 2 &&
  drunkLevel(75) === 3 && drunkLevel(89) === 3 && drunkLevel(90) === 4 && drunkLevel(100) === 4, '');
check('level names are the 4 fandom Drunk rungs in Vietnamese',
  DRUNK_LEVEL_NAME[1] === 'Hơi say' && DRUNK_LEVEL_NAME[2] === 'Say' &&
  DRUNK_LEVEL_NAME[3] === 'Say nặng' && DRUNK_LEVEL_NAME[4] === 'Say bí tỉ', '');
check('drunkLine is empty when sober, "Say: <level> (X%)" when drunk',
  drunkLine(0) === '' && drunkLine(35) === 'Say: Hơi say (35%)' &&
  drunkLine(60) === 'Say: Say (60%)' && drunkLine(80) === 'Say: Say nặng (80%)' &&
  drunkLine(95) === 'Say: Say bí tỉ (95%)', '');

// --- drinking: points per drink + empty stomach ------------------------------
check('beer +15, spirits +35 (points scale with ABV ~4% vs ~40%)',
  drinkAlcohol(freshAlcoholState(), 'beer', 80).points === 15 &&
  drinkAlcohol(freshAlcoholState(), 'liquor', 80).points === 35 &&
  drinkAlcohol(freshAlcoholState(), 'ruou_thuoc', 80).points === 35, '');
check('drinking on an empty stomach (hunger < 30) is ×1.5 (beer 23, liquor 53)',
  drinkAlcohol(freshAlcoholState(), 'beer', 20).points === 23 &&
  drinkAlcohol(freshAlcoholState(), 'liquor', 20).points === 53 &&
  drinkAlcohol(freshAlcoholState(), 'beer', 20).emptyStomach === true &&
  drinkAlcohol(freshAlcoholState(), 'beer', 80).emptyStomach === false, '');
check('drunk meter clamps at 100 (90 + a spirit stays 100)',
  drinkAlcohol({ level: 90 }, 'liquor', 80).state.level === 100, '');
check('a non-alcohol drink adds nothing (water is not in the table)',
  drinkAlcohol(freshAlcoholState(), 'water', 80).points === 0 &&
  drinkAlcohol(freshAlcoholState(), 'water', 80).state.level === 0, '');
check('isSpirit: liquor + ruou_thuoc yes, beer no (beer cannot disinfect)',
  isSpirit('liquor') === true && isSpirit('ruou_thuoc') === true &&
  isSpirit('beer') === false && isSpirit('water') === false, '');
check('isAlcoholDrink: the 3 drinks yes, water no',
  isAlcoholDrink('beer') && isAlcoholDrink('liquor') && isAlcoholDrink('ruou_thuoc') &&
  !isAlcoholDrink('water'), '');

// --- mood relief (B42: alcohol cuts stress / boredom / unhappiness / panic) --
const mood50 = { ...freshMoodState(), boredom: 50, unhappiness: 50, stress: 50, discomfort: 40 };
check('beer relief: stress −10, unhappy −10, boredom −5, panic −5 (discomfort untouched)',
  (() => {
    const r = applyDrinkRelief(mood50, 30, 'beer');
    return r.mood.stress === 40 && r.mood.unhappiness === 40 && r.mood.boredom === 45 &&
      r.mood.discomfort === 40 && r.panic === 25;
  })(), '');
check('spirits relief: stress −20, unhappy −20 (pzfans −10/−20), boredom −10, panic −10',
  (() => {
    const r = applyDrinkRelief(mood50, 30, 'liquor');
    return r.mood.stress === 30 && r.mood.unhappiness === 30 && r.mood.boredom === 40 && r.panic === 20;
  })(), '');
check('relief clamps at 0 (no negative meters)',
  (() => {
    const low = { ...freshMoodState(), boredom: 5, unhappiness: 5, stress: 5, discomfort: 0 };
    const r = applyDrinkRelief(low, 3, 'liquor');
    return r.mood.stress === 0 && r.mood.unhappiness === 0 && r.mood.boredom === 0 && r.panic === 0;
  })(), '');
check('a non-alcohol drink changes no mood',
  (() => {
    const r = applyDrinkRelief(mood50, 30, 'water');
    return eq(r.mood, mood50) && r.panic === 30;
  })(), '');

// --- decay ------------------------------------------------------------------
check('drunk decays 4/hour (~4h per beer): 50 -> 46 after 1h, 0 after 13h',
  decayAlcohol({ level: 50 }, 1).level === 46 && decayAlcohol({ level: 50 }, 13).level === 0, '');

// --- penalties by level -------------------------------------------------------
check('movement speed: −5%/level (1 / 0.95 / 0.9 / 0.85 / 0.8)',
  approx(drunkSpeedMult(0), 1) && approx(drunkSpeedMult(1), 0.95) &&
  approx(drunkSpeedMult(2), 0.9) && approx(drunkSpeedMult(3), 0.85) &&
  approx(drunkSpeedMult(4), 0.8), '');
check('melee damage: −5%/level (same shape — melee has no miss roll here)',
  approx(drunkMeleeMult(0), 1) && approx(drunkMeleeMult(2), 0.9) &&
  approx(drunkMeleeMult(4), 0.8), '');
check('gun accuracy: −5%/level (same shape as the stress gun penalty)',
  approx(drunkGunPenalty(0), 0) && approx(drunkGunPenalty(2), 0.1) &&
  approx(drunkGunPenalty(4), 0.2), '');
check('fatigue drains faster: +15%/level (1 / 1.3 / 1.6)',
  approx(drunkFatigueMult(0), 1) && approx(drunkFatigueMult(2), 1.3) &&
  approx(drunkFatigueMult(4), 1.6), '');
check('hitChance loses 5%/drunk level (0.5 sober -> 0.4 at level 2 -> 0.3 at level 4)',
  (() => {
    const def = { accuracy: 0.5, optimalRange: 10 };
    return approx(hitChance(def, 5, 0, false, 0, 0, 0), 0.5) &&
      approx(hitChance(def, 5, 0, false, 0, 0, 2), 0.4) &&
      approx(hitChance(def, 5, 0, false, 0, 0, 4), 0.3);
  })(), '');
check('pelletHitChance forwards the drunk level (0.7 sober -> 0.6 at level 2)',
  (() => {
    const def = { accuracy: 0.5, optimalRange: 10 };
    return approx(pelletHitChance(def, 5, 0, false, 0, 0, 0), 0.7) &&
      approx(pelletHitChance(def, 5, 0, false, 0, 0, 2), 0.6);
  })(), '');

// --- vomiting + pass-out --------------------------------------------------------
check('vomit chance: 0 below level 3, 25%/h at level 3, 40%/h at level 4 (FP rates)',
  alcoholVomitChance(1, 2) === 0 && approx(alcoholVomitChance(1, 3), 0.25) &&
  approx(alcoholVomitChance(1, 4), 0.4) && alcoholVomitChance(0, 4) === 0 &&
  approx(alcoholVomitChance(2, 3), 1 - 0.75 * 0.75), '');
check('pass out only on the climb INTO level 4 (3->4 yes, 4->4 no, 0->2 no)',
  shouldPassOut(3, 4) === true && shouldPassOut(4, 4) === false &&
  shouldPassOut(0, 2) === false && shouldPassOut(2, 3) === false, '');

// --- spirit disinfection (B42: spirits sterilize; weaker than a wipe) --------
check('disinfectWithAlcohol: 80% of the infection present is cleared (50 -> 10), wound marked disinfected',
  (() => {
    const s = freshMedical();
    const w = addWound(s, 'laceration', 'torso', 1000, () => 0.99);
    w.infection = 50;
    const ok = disinfectWithAlcohol(s, w.id);
    return ok === true && w.disinfected === true && w.infection === 10;
  })(), '');
check('disinfectWithAlcohol: already disinfected / fracture -> false (no double use)',
  (() => {
    const s = freshMedical();
    const lac = addWound(s, 'laceration', 'torso', 1000, () => 0.99);
    const frac = addWound(s, 'fracture', 'legL', 1000, () => 0.99);
    disinfectWithAlcohol(s, lac.id);
    return disinfectWithAlcohol(s, lac.id) === false && disinfectWithAlcohol(s, frac.id) === false;
  })(), '');
check('medical wipes still clear 100% (50 -> 0) — spirits are the weaker fallback',
  (() => {
    const s = freshMedical();
    const w = addWound(s, 'laceration', 'torso', 1000, () => 0.99);
    w.infection = 50;
    disinfect(s, w.id);
    return w.infection === 0 && w.disinfected === true;
  })(), '');

// --- items + loot ---------------------------------------------------------------
check('liquor is Hà Nội rice wine now (id stays liquor — molotov + check_fire assert on the id)',
  ITEM_DEFS.liquor.name === 'Rượu nếp' && ITEM_DEFS.liquor.kind === 'drink', '');
check('beer + ruou_thuoc are drinks (bia hơi thirst 15, rượu thuốc thirst 10)',
  ITEM_DEFS.beer.kind === 'drink' && ITEM_DEFS.beer.thirst === 15 &&
  ITEM_DEFS.ruou_thuoc.kind === 'drink' && ITEM_DEFS.ruou_thuoc.thirst === 10, '');
check('loot: beer in fridge + counter + market; liquor in fridge/cupboard/shelf/counter/market',
  inTable(LOOT_TABLES.fridge, 'beer') && inTable(LOOT_TABLES.counter, 'beer') &&
  inTable(LOOT_TABLES.fridge, 'liquor') && inTable(LOOT_TABLES.cupboard, 'liquor') &&
  inTable(LOOT_TABLES.shelf, 'liquor') && inTable(LOOT_TABLES.counter, 'liquor') &&
  inTable(HANOI_MARKET_LOOT, 'beer') && inTable(HANOI_MARKET_LOOT, 'liquor'), '');
check('loot: ruou_thuoc in cupboard + shelf + counter + market (rarer than liquor)',
  inTable(LOOT_TABLES.cupboard, 'ruou_thuoc') && inTable(LOOT_TABLES.shelf, 'ruou_thuoc') &&
  inTable(LOOT_TABLES.counter, 'ruou_thuoc') && inTable(HANOI_MARKET_LOOT, 'ruou_thuoc'), '');

// --- MapScene wiring (source) ---------------------------------------------------
check('useItem intercepts alcohol before the generic food/drink branch',
  scene.includes('if (ALCOHOL_DRINKS[inst.defId]) {'), '');
check('drinking applies relief + drunk points and shows the notice',
  scene.includes('applyDrinkRelief(this.mood, this.panic, inst.defId)') &&
  scene.includes('Uống ${def.name} — căng thẳng') &&
  scene.includes('drinkAlcohol(this.alcohol, inst.defId, this.hunger)'), '');
check('pass-out: climbing to level 4 while on foot sleeps on the spot',
  scene.includes('shouldPassOut(prevLevel, lv)') &&
  scene.includes('Say bí tỉ — ngất xỉu, ngủ gục tại chỗ!'), '');
check('movePlayer slows with drunkenness',
  scene.includes('speed *= drunkSpeedMult(drunkLevel(this.alcohol.level));'), '');
check('attack weakens the swing with drunkenness',
  scene.includes('drunkMeleeMult(drunkLevel(this.alcohol.level))'), '');
check('shoot passes the drunk level into hitChance + pelletHitChance',
  scene.includes('stressLevel(this.mood.stress), drunkLevel(this.alcohol.level));'), '');
check('tickStats: drunk decays per game-hour, cools the body, vomits at level 3+ while awake',
  scene.includes('this.alcohol = decayAlcohol(this.alcohol, hours);') &&
  scene.includes('ALC.tempDropPerHourPerLevel * dl * hours') &&
  scene.includes('alcoholVomitChance(hours, dl)') &&
  scene.includes('Nôn mửa vì say rượu!'), '');
check('tickStats: fatigue drains faster while drunk (moving + running)',
  scene.includes('drunkFatigueMult(drunkLevel(this.alcohol.level))'), '');
check('health panel shows the drunk line and counts it in the layout',
  scene.includes('const dLine = drunkLine(this.alcohol.level);') &&
  scene.includes('+ (dLine ? 1 : 0)') &&
  scene.includes('if (dLine) {'), '');
check('health panel offers spirit disinfection when spirits are carried',
  scene.includes("Khử trùng bằng rượu (${spirits})") &&
  scene.includes("this.treatSelected('disinfectAlcohol')"), '');
check('treatSelected handles disinfectAlcohol (spirit first: liquor, then ruou_thuoc)',
  scene.includes("action === 'disinfectAlcohol'") &&
  scene.includes('disinfectWithAlcohol(m, w.id)') &&
  scene.includes("removeDefs(this.inventory, 'ruou_thuoc', 1)"), '');
check('alcohol field declared + reset in create()',
  scene.includes('private alcohol: AlcoholState = freshAlcoholState();') &&
  scene.includes('this.alcohol = freshAlcoholState();'), '');
check('alcohol is saved + restored (old saves load sober)',
  scene.includes('alcohol: { level: this.alcohol.level }') &&
  scene.includes('this.alcohol = alcoholFromSave(r.alcohol);'), '');
check('save.ts declares the optional alcohol field + validates it',
  saveSrc.includes('alcohol?: AlcoholSave;') &&
  saveSrc.includes('if (!isAlcohol(r.alcohol)) return null;'), '');
check('zone transfer carries the drunk meter (a district hop must not sober you up)',
  scene.includes('alcohol: this.alcohol,') &&
  scene.includes('this.alcohol = ch.alcohol;') &&
  transferSrc.includes('alcohol: { ...s.alcohol }') &&
  transferSrc.includes('alcoholFromSave(o.alcohol)'), '');

// --- save round-trip ------------------------------------------------------------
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
      inventory: {
        items: [makeItem('katana'), makeItem('canned_food'), makeItem('water')],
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
      generators: [{ x: 140, y: 230, fuel: 5, on: true }],
      cars: [{ x: 150, y: 240, angle: 0.5, speed: 0, type: 'sedan', engine: 80, body: 90, fuel: 20, locked: false, keyKind: 'ignition', hasKey: true, hotwired: false, started: false, lights: false, flatTires: 0, trunk: [makeItem('gasoline')], lowWarned: false, color: 0x808080 }],
      driving: -1,
      fuelPumps: [{ x: 150, y: 240, poiIdx: 2, supply: 400 }],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
    },
  };
}
check('save: a save WITH an alcohol field validates (round-trip through write/read)',
  (() => {
    const s = sampleSave();
    s.run.alcohol = { level: 65 };
    if (validateSave(s) === null) return false;
    writeSave(s);
    const back = readSave();
    return back !== null && back.run.alcohol?.level === 65;
  })(), '');
check('save: an old save WITHOUT an alcohol field still validates (backward compatible)',
  validateSave(sampleSave()) !== null, '');
check('save: a malformed alcohol field is rejected (negative / over 100 / wrong type)',
  (() => {
    const bad1 = sampleSave(); bad1.run.alcohol = { level: -5 };
    const bad2 = sampleSave(); bad2.run.alcohol = { level: 101 };
    const bad3 = sampleSave(); bad3.run.alcohol = 'nope';
    return validateSave(bad1) === null && validateSave(bad2) === null && validateSave(bad3) === null;
  })(), '');
check('save: alcoholFromSave sanitizes (old save -> sober, bad values -> clamped)',
  (() => {
    const a = alcoholFromSave(undefined);
    const b = alcoholFromSave({ level: 65 });
    const c = alcoholFromSave({ level: 150 });
    const d = alcoholFromSave('junk');
    return a.level === 0 && b.level === 65 && c.level === 100 && d.level === 0;
  })(), '');

// --- zone transfer round-trip -----------------------------------------------------
check('transfer: a drunk character arrives drunk (65 -> 65, sanitized through the validators)',
  (() => {
    const full = freshTransferCharacter();
    full.alcohol = { level: 65 };
    const restored = restoreTransferCharacter(collectTransferCharacter(full));
    return restored.alcohol.level === 65;
  })(), '');
check('transfer: a dirty alcohol payload is clamped (999 -> 100, junk -> sober)',
  (() => {
    const dirty = restoreTransferCharacter({ alcohol: { level: 999 } });
    const junk = restoreTransferCharacter({ alcohol: 'nope' });
    return dirty.alcohol.level === 100 && junk.alcohol.level === 0;
  })(), '');

unlinkSync(out);
console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
