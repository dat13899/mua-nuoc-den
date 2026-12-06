// GĐ61 food-poisoning self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the B42 Sick-ladder meter (stages,
// source points, stacking, decay, Fever-only HP drain, vomiting,
// lemongrass cure + cooldown), the rotten-food confirm panel, the
// non-smoker cigarette sickness, and the save round-trip + legacy
// migration. Run: node scripts/check_foodpoison.mjs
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

const out = join(tmpdir(), 'foodpoison-bundle.mjs');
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

const {
  FP, sicknessStage, SICKNESS_STAGE_NAME, sicknessLabel, addSickness,
  decaySickness, vomitChance, foodSicknessFromLegacy,
  freshMedical, addFoodPoisoning, addFoodSickness, isFoodPoisoned,
  foodPoisonStage, takeLemongrass, sanitizeMedical, tickMedical, statusLines,
  eatValues, forageRoll, ITEM_DEFS, makeItem, mulberry32,
  SAVE_VERSION, validateSave, writeSave, readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const foodSrc = readFileSync('src/food.ts', 'utf8');

// --- Sick ladder (B42 thresholds: Queasy > 25, Nauseous > 50, Sick > 75, Fever > 90) ---
check('stages: 0/25/26/50/51/75/76/90/91/100 map to 0/0/1/1/2/2/3/3/4/4',
  sicknessStage(0) === 0 && sicknessStage(25) === 0 && sicknessStage(26) === 1 &&
  sicknessStage(50) === 1 && sicknessStage(51) === 2 && sicknessStage(75) === 2 &&
  sicknessStage(76) === 3 && sicknessStage(90) === 3 && sicknessStage(91) === 4 &&
  sicknessStage(100) === 4, '');
check('stage names are Vietnamese, in B42 order',
  SICKNESS_STAGE_NAME[1] === 'Buồn nôn' && SICKNESS_STAGE_NAME[2] === 'Buồn nôn nặng' &&
  SICKNESS_STAGE_NAME[3] === 'Ốm nặng' && SICKNESS_STAGE_NAME[4] === 'Sốt cao', '');
check('label: stage 0 is empty, stage 2 shows the % and the word Ngộ độc',
  sicknessLabel(0) === '' && sicknessLabel(62).includes('Ngộ độc') &&
  sicknessLabel(62).includes('Buồn nôn nặng') && sicknessLabel(62).includes('62%'), '');

// --- source points + stacking ---------------------------------------------------
check('sources: rotten +35, mushroom +25, raw meat +35, rainwater +20, cigarette +14',
  FP.points.rotten === 35 && FP.points.mushroom === 25 && FP.points.rawMeat === 35 &&
  FP.points.rainwater === 20 && FP.points.cigarette === 14, '');
check('addFoodPoisoning: rotten lands at 35 (Nauseous), mushroom at 25 (Queasy)',
  (() => {
    const a = freshMedical(); addFoodPoisoning(a, 'rotten');
    const b = freshMedical(); addFoodPoisoning(b, 'mushroom');
    return a.foodSickness === 35 && foodPoisonStage(a) === 1 &&
      b.foodSickness === 25 && foodPoisonStage(b) === 0;
  })(), '');
check('stacking: 3 rotten meals clamp at 100 (Fever) — repeated poisoning can kill',
  (() => {
    const s = freshMedical();
    addFoodPoisoning(s, 'rotten'); addFoodPoisoning(s, 'rotten'); addFoodPoisoning(s, 'rotten');
    return s.foodSickness === 100 && foodPoisonStage(s) === 4;
  })(), '');
check('addFoodSickness: a non-smoker cigarette adds +14 (B42)',
  (() => {
    const s = freshMedical(); addFoodSickness(s, FP.points.cigarette);
    return s.foodSickness === 14 && foodPoisonStage(s) === 0;
  })(), '');
check('isFoodPoisoned: true above 0, false at 0',
  (() => {
    const s = freshMedical();
    return isFoodPoisoned(s) === false && (addFoodPoisoning(s, 'mushroom'), isFoodPoisoned(s) === true);
  })(), '');

// --- decay (rest + Well Fed) ------------------------------------------------------
check('decay: 4/hour base — a 35-point rotten meal lasts ~9h awake and hungry',
  approx(decaySickness(35, 1, false), 31) && approx(decaySickness(35, 9, false), 0), '');
check('decay: Well Fed (hunger >= 75) doubles recovery to 8/hour',
  approx(decaySickness(35, 1, true), 27) && approx(decaySickness(100, 6, true), 52), '');
check('decay: never goes below 0',
  decaySickness(2, 10, true) === 0, '');

// --- Fever-only HP drain + vomiting -------------------------------------------------
check('tick: Nauseous (35) drains 0 HP in 1 game-hour (B42: only Fever drains)',
  (() => {
    const s = freshMedical(); addFoodPoisoning(s, 'rotten');
    return approx(tickMedical(s, 60, 1060, 0, 1, () => 0.99).hpDelta, 0, 0.01);
  })(), '');
check('tick: Fever (100) drains 1 HP per game-hour',
  (() => {
    const s = freshMedical();
    addFoodPoisoning(s, 'rotten'); addFoodPoisoning(s, 'rotten'); addFoodPoisoning(s, 'rotten');
    return approx(tickMedical(s, 60, 1060, 0, 1, () => 0.99).hpDelta, -1, 0.01);
  })(), '');
check('vomit chance: 0 below Sick, 25%/h at Sick, 40%/h at Fever',
  approx(vomitChance(1, 2), 0) && approx(vomitChance(1, 3), 0.25) &&
  approx(vomitChance(1, 4), 0.4) && approx(vomitChance(2, 3), 1 - 0.75 * 0.75), '');
check('tick: Sick stage vomits on a low roll (rng 0.0) and not on a high one (rng 0.9)',
  (() => {
    const a = freshMedical();
    addFoodPoisoning(a, 'rotten'); addFoodPoisoning(a, 'rotten'); addFoodPoisoning(a, 'mushroom'); // 95 = Sick
    const vom = tickMedical(a, 60, 1060, 0, 1, () => 0.0).vomited;
    const b = freshMedical();
    addFoodPoisoning(b, 'rotten'); addFoodPoisoning(b, 'rotten'); addFoodPoisoning(b, 'mushroom');
    const noVom = tickMedical(b, 60, 1060, 0, 1, () => 0.9).vomited;
    return vom === true && noVom === false;
  })(), '');
check('tick: no vomiting below Sick even on rng 0.0',
  (() => {
    const s = freshMedical(); addFoodPoisoning(s, 'rotten'); // 35 = Nauseous
    return tickMedical(s, 60, 1060, 0, 1, () => 0.0).vomited === false;
  })(), '');

// --- lemongrass cure ------------------------------------------------------------------
check('lemongrass: -12 sickness per use (B42)',
  (() => {
    const s = freshMedical(); addFoodPoisoning(s, 'rotten'); // 35
    const r = takeLemongrass(s, 1000);
    return r.ok === true && s.foodSickness === 23;
  })(), '');
check('lemongrass: 6-game-hour cooldown blocks a second use, works again after',
  (() => {
    const s = freshMedical(); addFoodPoisoning(s, 'rotten'); addFoodPoisoning(s, 'rotten'); // 70
    takeLemongrass(s, 1000); // -> 58, cooldown until 1360
    const blocked = takeLemongrass(s, 1100);
    const mid = s.foodSickness; // still 58 — the blocked use changes nothing
    const after = takeLemongrass(s, 1400);
    return blocked.ok === false && blocked.reason === 'cooldown' && mid === 58 &&
      after.ok === true && s.foodSickness === 46;
  })(), '');
check('lemongrass: does nothing when not sick',
  (() => {
    const s = freshMedical();
    const r = takeLemongrass(s, 1000);
    return r.ok === false && r.reason === 'not-sick' && s.foodSickness === 0;
  })(), '');
check('lemongrass item exists: Sả chanh, food, found by foraging',
  ITEM_DEFS.lemongrass?.id === 'lemongrass' && ITEM_DEFS.lemongrass.kind === 'food' &&
  ITEM_DEFS.lemongrass.name === 'Sả chanh', '');
check('foraging: lemongrass shows up (~5% of rolls) inside the old herbs band',
  (() => {
    const rng = mulberry32(21);
    let n = 0;
    for (let i = 0; i < 3000; i++) { const r = forageRoll(rng); if (r && r.id === 'lemongrass') n++; }
    return n / 3000 > 0.02 && n / 3000 < 0.08;
  })(), '');

// --- eating: no instant HP hit anymore -------------------------------------------------
check('eatValues: rotten food gives 0 hunger + poisoned flag, hpDelta 0 (GĐ61)',
  (() => {
    const apple = ITEM_DEFS.apple;
    const e = eatValues(apple, makeItem('apple', 0), 3000, () => 0.9);
    return e.hunger === 0 && e.poisoned === true && e.hpDelta === 0;
  })(), '');
check('eatValues: poisonous mushroom flags poisoned with hpDelta 0',
  (() => {
    const e = eatValues(ITEM_DEFS.mushroom, makeItem('mushroom', 0), 10, () => 0.1);
    return e.poisoned === true && e.hpDelta === 0;
  })(), '');

// --- scene wiring -----------------------------------------------------------------------
check('scene: eating rotten food opens a confirm panel (freshness 0 + openRottenConfirm)',
  scene.includes('openRottenConfirm(inst)') &&
  scene.includes('freshnessOf(def, inst.bornMin, this.clockMin, inst.fridgeMin) <= 0'), '');
check('scene: confirm panel has "Ăn thật" + "Thôi [Esc]" and re-checks the item is still in the bag',
  scene.includes("'Ăn thật'") && scene.includes("'Thôi [Esc]'") &&
  scene.includes('this.inventory.items.includes(target)') &&
  scene.includes('this.useItem(target, { confirmedRotten: true })'), '');
check('scene: Esc closes the confirm panel; closeAllOverlays closes it too',
  scene.includes('if (esc && this.rottenConfirmOpen) this.closeRottenConfirm();') &&
  scene.includes('this.closeRottenConfirm();'), '');
check('scene: confirm panel children carry their own setScrollFactor(0) (GĐ53 lesson)',
  (() => {
    const start = scene.indexOf('private openRottenConfirm');
    const end = scene.indexOf('private closeRottenConfirm', start);
    const body = scene.slice(start, end);
    return (body.match(/setScrollFactor\(0\)/g) || []).length >= 2;
  })(), '');
check('scene: lemongrass eating calls takeLemongrass and reports the -12 relief',
  scene.includes("inst.defId === 'lemongrass'") && scene.includes('takeLemongrass(this.medical, this.clockMin)') &&
  scene.includes('ngộ độc thực phẩm −${FP.lemongrassRelief}'), '');
check('scene: non-smoker finishing a cigarette adds +14 sickness (GĐ56 deferred item)',
  scene.includes('addFoodSickness(this.medical, FP.points.cigarette)') &&
  scene.includes('lại còn buồn nôn'), '');
check('scene: vomiting costs thirst/hunger and shows a notice',
  scene.includes('if (res.vomited)') && scene.includes('this.thirst - FP.vomitThirst') &&
  scene.includes('Nôn mửa vì ngộ độc!'), '');
check('scene: Well Fed (hunger >= FP.wellFedAt) doubles sickness recovery in the medical tick',
  scene.includes('this.hunger >= FP.wellFedAt'), '');
check('scene: rainwater uses the rainwater source (+20), not the old rotten kind',
  scene.includes("addFoodPoisoning(this.medical, 'rainwater')"), '');
check('scene: health panel shows the sickness stage label',
  scene.includes("isFoodPoisoned(this.medical)") && scene.includes("'Ngộ độc thực phẩm'"), '');

// --- save: round-trip + legacy migration + sanitize ---------------------------------------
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
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodSickness: 0, lemongrassUntilMin: 0 },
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
check('save: a save WITH foodSickness 62 validates and round-trips through write/read',
  (() => {
    const s = sampleSave();
    s.run.medical.foodSickness = 62;
    s.run.medical.lemongrassUntilMin = 1500;
    if (validateSave(s) === null) return false;
    writeSave(s);
    const back = readSave();
    return back !== null && back.run.medical.foodSickness === 62 &&
      back.run.medical.lemongrassUntilMin === 1500;
  })(), '');
check('save: an old save WITHOUT foodSickness (binary foodPoisonUntilMin instead) still validates',
  (() => {
    const s = sampleSave();
    delete s.run.medical.foodSickness;
    s.run.medical.foodPoisonUntilMin = 2000;
    return validateSave(s) !== null;
  })(), '');
check('legacy migration: old save poisoned at save time loads at 40 (Nauseous), expired loads at 0',
  foodSicknessFromLegacy(2000, 1500) === 40 && foodSicknessFromLegacy(1000, 1500) === 0 &&
  foodSicknessFromLegacy(undefined, 1500) === 0, '');
check('sanitize: bad foodSickness values clamp to 0..100, bad cooldown to 0',
  (() => {
    const a = sanitizeMedical({ ...freshMedical(), foodSickness: 250 });
    const b = sanitizeMedical({ ...freshMedical(), foodSickness: 'x' });
    const c = sanitizeMedical({ ...freshMedical(), lemongrassUntilMin: NaN });
    return a.foodSickness === 100 && b.foodSickness === 0 && c.lemongrassUntilMin === 0;
  })(), '');
check('scene: applySaveData sanitizes medical + migrates the legacy field',
  scene.includes('sanitizeMedical(this.medical)') &&
  scene.includes('foodSicknessFromLegacy(') &&
  scene.includes('foodPoisonUntilMin'), '');

// --- status lines -------------------------------------------------------------------------
check('statusLines: sick player shows the stage label with %',
  (() => {
    const s = freshMedical(); addFoodPoisoning(s, 'rotten');
    return statusLines(s, 1100).some((l) => l.includes('Ngộ độc') && l.includes('Buồn nôn') && l.includes('35%'));
  })(), '');
check('statusLines: healthy player shows no poisoning line',
  statusLines(freshMedical(), 1100).every((l) => !l.includes('Ngộ độc')), '');

unlinkSync(out);
console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
console.log('ALL FOODPOISON CHECKS PASSED');
