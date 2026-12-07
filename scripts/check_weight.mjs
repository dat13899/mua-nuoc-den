import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ51 weight self-check (node, no browser): bundles src/weight.ts,
// src/skills.ts and src/save.ts with esbuild and asserts the Zomboid
// weight rules — 80 kg start, 35–140 clamp, calories in/out move it
// slowly (1 kg ≈ 7.700 kcal, 2.200 kcal/day need), the under/normal/
// over bands and their penalties (effective Strength/Fitness, speed,
// fatigue, healing), the once-per-day settle, and save/load — plus
// the scene wiring (source checks).
// Run: node scripts/check_weight.mjs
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

const out = __checkJoin(__checkTmpdir(), 'weight-bundle.mjs');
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
  // weight.ts
  WEIGHT,
  weightBand,
  WEIGHT_BAND_NAME,
  weightSkillPenalty,
  effectiveLevelWithWeight,
  weightSpeedMult,
  weightFatigueDrainMult,
  weightHealMult,
  weightLine,
  freshWeightState,
  addKcal,
  tickDay,
  weightFromSave,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
  // items.ts (for the save fixture)
  makeItem,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- the model: start, clamp, calorie scale ----------------------------------
// Zomboid: a survivor starts at 80 kg, weight clamps to 35–140 kg.
check('fresh state starts at 80 kg, day 1, empty calorie tally', (() => {
  const w = freshWeightState();
  return w.kg === 80 && w.kcalToday === 0 && w.lastDay === 1;
})(), JSON.stringify(freshWeightState()));
check('start weight is the Zomboid default (80)', WEIGHT.startKg === 80, WEIGHT.startKg);
check('weight clamps to 35–140 kg (Zomboid)', WEIGHT.minKg === 35 && WEIGHT.maxKg === 140, `${WEIGHT.minKg}–${WEIGHT.maxKg}`);
// The hunger economy lines up with the daily need: staying fed costs
// ~143 hunger/day (100 points per 14 game-hours) = ~2.150 kcal at
// 15 kcal/hunger, against the 2.200 kcal need — eating to stay fed is
// (almost) weight maintenance, as in Zomboid.
check('1 hunger point = 15 kcal', WEIGHT.kcalPerHunger === 15, WEIGHT.kcalPerHunger);
check('staying fed is ~maintenance (143 hunger/day ≈ 2.150 kcal vs 2.200 need)', (() => {
  const fedKcal = 143 * WEIGHT.kcalPerHunger;
  return Math.abs((fedKcal - WEIGHT.dailyKcal) / WEIGHT.kcalPerKg) < 0.01;
})(), `${143 * WEIGHT.kcalPerHunger} vs ${WEIGHT.dailyKcal}`);
check('daily need is 2.200 kcal; 1 kg = 7.700 kcal', WEIGHT.dailyKcal === 2200 && WEIGHT.kcalPerKg === 7700, `${WEIGHT.dailyKcal}/${WEIGHT.kcalPerKg}`);

// --- daily settle: tickDay ----------------------------------------------------
// One day with no food: −2.200/7.700 ≈ −0,286 kg. One day eating
// exactly the need: no change. Twice the need: +0,286 kg.
check('a day with no food loses ~0,286 kg', (() => {
  const w = tickDay({ kg: 80, kcalToday: 0, lastDay: 1 }, 2);
  return Math.abs(w.kg - (80 - 2200 / 7700)) < 1e-9 && w.kcalToday === 0 && w.lastDay === 2;
})(), JSON.stringify(tickDay({ kg: 80, kcalToday: 0, lastDay: 1 }, 2)));
check('a day eating exactly the need holds weight', (() => {
  const w = tickDay({ kg: 80, kcalToday: 2200, lastDay: 1 }, 2);
  return w.kg === 80;
})(), JSON.stringify(tickDay({ kg: 80, kcalToday: 2200, lastDay: 1 }, 2)));
check('a day eating twice the need gains ~0,286 kg', (() => {
  const w = tickDay({ kg: 80, kcalToday: 4400, lastDay: 1 }, 2);
  return Math.abs(w.kg - (80 + 2200 / 7700)) < 1e-9;
})(), JSON.stringify(tickDay({ kg: 80, kcalToday: 4400, lastDay: 1 }, 2)));
check('no day crossed = no change (same state)', (() => {
  const w = tickDay({ kg: 80, kcalToday: 500, lastDay: 3 }, 3);
  return w.kg === 80 && w.kcalToday === 500 && w.lastDay === 3;
})(), '');
check('a day crossed backwards = no change', (() => {
  const w = tickDay({ kg: 80, kcalToday: 500, lastDay: 5 }, 3);
  return w.kg === 80 && w.lastDay === 5;
})(), '');
// Sleeping through days: the first crossed day uses the calories
// actually eaten, later crossed days count as 0 kcal (a deficit each).
// Day 1 → 4 crosses days 2, 3, 4: +0,286 (4.400 kcal) then −0,286
// twice = net −0,286 kg.
check('3 crossed days, 4.400 kcal on the tally: +1 surplus day, −2 deficit days', (() => {
  const w = tickDay({ kg: 80, kcalToday: 4400, lastDay: 1 }, 4);
  return Math.abs(w.kg - (80 - 2200 / 7700)) < 1e-9 && w.lastDay === 4 && w.kcalToday === 0;
})(), JSON.stringify(tickDay({ kg: 80, kcalToday: 4400, lastDay: 1 }, 4)));
check('3 crossed days, nothing eaten: −3 × 0,286 kg', (() => {
  const w = tickDay({ kg: 80, kcalToday: 0, lastDay: 1 }, 4);
  return Math.abs(w.kg - (80 - (3 * 2200) / 7700)) < 1e-9;
})(), JSON.stringify(tickDay({ kg: 80, kcalToday: 0, lastDay: 1 }, 4)));
check('one day cannot move weight more than 1 kg (safety cap)', (() => {
  const w = tickDay({ kg: 80, kcalToday: 2200 + 5 * 7700, lastDay: 1 }, 2);
  return w.kg === 81;
})(), JSON.stringify(tickDay({ kg: 80, kcalToday: 2200 + 5 * 7700, lastDay: 1 }, 2)));
check('weight never drops below 35 kg', (() => {
  const w = tickDay({ kg: 35.1, kcalToday: 0, lastDay: 1 }, 2);
  return w.kg === 35;
})(), JSON.stringify(tickDay({ kg: 35.1, kcalToday: 0, lastDay: 1 }, 2)));
check('weight never rises above 140 kg', (() => {
  const w = tickDay({ kg: 139.9, kcalToday: 2200 + 7700, lastDay: 1 }, 2);
  return w.kg === 140;
})(), JSON.stringify(tickDay({ kg: 139.9, kcalToday: 2200 + 7700, lastDay: 1 }, 2)));

// --- addKcal ------------------------------------------------------------------
check('addKcal accumulates today’s calories', (() => {
  let w = freshWeightState();
  w = addKcal(w, 525);
  w = addKcal(w, 350);
  return w.kcalToday === 875 && w.kg === 80;
})(), '');
check('addKcal ignores zero / negative / NaN (no negative eating)', (() => {
  let w = freshWeightState();
  w = addKcal(w, 0);
  w = addKcal(w, -100);
  w = addKcal(w, Number.NaN);
  return w.kcalToday === 0;
})(), '');

// --- bands --------------------------------------------------------------------
check('band: 59,9 kg is underweight, 60 is normal', weightBand(59.9) === 'under' && weightBand(60) === 'normal', `${weightBand(59.9)}/${weightBand(60)}`);
check('band: 100 is normal, 100,1 is overweight', weightBand(100) === 'normal' && weightBand(100.1) === 'over', `${weightBand(100)}/${weightBand(100.1)}`);
check('band names are Vietnamese', WEIGHT_BAND_NAME.under === 'Thiếu cân' && WEIGHT_BAND_NAME.normal === 'Bình thường' && WEIGHT_BAND_NAME.over === 'Thừa cân', JSON.stringify(WEIGHT_BAND_NAME));

// --- penalties ------------------------------------------------------------------
check('underweight: −1 Strength and −1 Fitness', (() => {
  const p = weightSkillPenalty(55);
  return p.strength === 1 && p.fitness === 1;
})(), JSON.stringify(weightSkillPenalty(55)));
check('overweight: no Strength penalty, −1 Fitness', (() => {
  const p = weightSkillPenalty(105);
  return p.strength === 0 && p.fitness === 1;
})(), JSON.stringify(weightSkillPenalty(105)));
check('normal band: no penalty', (() => {
  const p = weightSkillPenalty(80);
  return p.strength === 0 && p.fitness === 0;
})(), JSON.stringify(weightSkillPenalty(80)));
check('effective level floors at 0 (level 0 underweight stays 0)', effectiveLevelWithWeight(0, 'strength', 55) === 0, effectiveLevelWithWeight(0, 'strength', 55));
check('effective level: Strength 3 underweight → 2', effectiveLevelWithWeight(3, 'strength', 55) === 2, effectiveLevelWithWeight(3, 'strength', 55));
check('effective level: Fitness 3 overweight → 2, Strength untouched', effectiveLevelWithWeight(3, 'fitness', 105) === 2 && effectiveLevelWithWeight(3, 'strength', 105) === 3, '');
check('effective level: normal band leaves the level alone', effectiveLevelWithWeight(4, 'fitness', 80) === 4, effectiveLevelWithWeight(4, 'fitness', 80));
check('overweight: speed ×0,9; normal/underweight: ×1', weightSpeedMult(105) === 0.9 && weightSpeedMult(80) === 1 && weightSpeedMult(55) === 1, `${weightSpeedMult(105)}/${weightSpeedMult(80)}/${weightSpeedMult(55)}`);
check('overweight: running fatigue ×1,25; otherwise ×1', weightFatigueDrainMult(105) === 1.25 && weightFatigueDrainMult(80) === 1 && weightFatigueDrainMult(55) === 1, `${weightFatigueDrainMult(105)}/${weightFatigueDrainMult(80)}`);
check('underweight: healing ×0,75; otherwise ×1', weightHealMult(55) === 0.75 && weightHealMult(80) === 1 && weightHealMult(105) === 1, `${weightHealMult(55)}/${weightHealMult(80)}/${weightHealMult(105)}`);

// --- Health-panel line ----------------------------------------------------------
check('weight line at 80 kg: "Cân nặng: 80,0 kg — Bình thường"', weightLine(80) === 'Cân nặng: 80,0 kg — Bình thường', weightLine(80));
check('weight line underweight names the penalties', weightLine(57.2).includes('Thiếu cân') && weightLine(57.2).includes('Sức mạnh −1') && weightLine(57.2).includes('hồi máu chậm'), weightLine(57.2));
check('weight line overweight names the penalties', weightLine(104.8).includes('Thừa cân') && weightLine(104.8).includes('Thể lực −1') && weightLine(104.8).includes('mệt nhanh'), weightLine(104.8));
check('weight line uses the Vietnamese decimal comma (57,2 not 57.2)', weightLine(57.2).includes('57,2 kg'), weightLine(57.2));

// --- weightFromSave (old saves) -------------------------------------------------
check('weightFromSave(undefined) = fresh 80 kg', (() => {
  const w = weightFromSave(undefined);
  return w.kg === 80 && w.kcalToday === 0 && w.lastDay === 1;
})(), JSON.stringify(weightFromSave(undefined)));
check('weightFromSave keeps a valid stored state', (() => {
  const w = weightFromSave({ kg: 57.2, kcalToday: 900, lastDay: 5 });
  return w.kg === 57.2 && w.kcalToday === 900 && w.lastDay === 5;
})(), JSON.stringify(weightFromSave({ kg: 57.2, kcalToday: 900, lastDay: 5 })));
check('weightFromSave clamps kg 200 → 140 and 10 → 35', weightFromSave({ kg: 200 }).kg === 140 && weightFromSave({ kg: 10 }).kg === 35, '');
check('weightFromSave drops a negative calorie tally', weightFromSave({ kg: 80, kcalToday: -50 }).kcalToday === 0, '');
check('weightFromSave drops lastDay 0 (→ day 1)', weightFromSave({ kg: 80, lastDay: 0 }).lastDay === 1, '');
check('weightFromSave(garbage) = fresh 80 kg', weightFromSave('nonsense').kg === 80 && weightFromSave(null).kg === 80, '');

// --- save/load: weight round-trip (validateSave) --------------------------------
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
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: {
        items: [makeItem('katana')],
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
      barricades: [],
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
      books: { read: { carpentry: 1 }, progress: {} },
      vhs: { watched: {}, progress: {} },
      exercise: {
        strain: { arms: { value: 68, atMin: 600 } },
        progress: { pushups: 0.5 },
      },
      weight: { kg: 57.2, kcalToday: 900, lastDay: 3 },
    },
  };
}
check('a save WITH weight validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT weight still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.weight;
  return validateSave(old) !== null;
})(), '');
check('a save with kg 200 is rejected', (() => {
  const bad = sampleSave();
  bad.run.weight.kg = 200;
  return validateSave(bad) === null;
})(), '');
check('a save with kg 10 is rejected', (() => {
  const bad = sampleSave();
  bad.run.weight.kg = 10;
  return validateSave(bad) === null;
})(), '');
check('a save with a negative calorie tally is rejected', (() => {
  const bad = sampleSave();
  bad.run.weight.kcalToday = -5;
  return validateSave(bad) === null;
})(), '');
check('a save with lastDay 0 is rejected', (() => {
  const bad = sampleSave();
  bad.run.weight.lastDay = 0;
  return validateSave(bad) === null;
})(), '');
check('a save with a fractional lastDay is rejected', (() => {
  const bad = sampleSave();
  bad.run.weight.lastDay = 2.5;
  return validateSave(bad) === null;
})(), '');
check('writeSave/readSave round-trips the weight field', (() => {
  const s = sampleSave();
  writeSave(s);
  const back = readSave();
  return (
    back !== null &&
    back.run.weight?.kg === 57.2 &&
    back.run.weight?.kcalToday === 900 &&
    back.run.weight?.lastDay === 3
  );
})(), '');
check('save.ts validates the weight field (isWeight wired into validateSave)', saveSrc.includes('if (!isWeight(r.weight)) return null;'), '');

// --- scene wiring (source checks) ------------------------------------------------
check('scene: imports the weight module', scene.includes("from '../weight'") && scene.includes('weightFromSave'), '');
check('scene: weight field starts fresh at 80 kg', scene.includes('private weight: WeightState = freshWeightState();'), '');
check('scene: create() resets weight for a fresh run', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.weight = freshWeightState();');
})(), '');
check('scene: eating records calories (item eaten, not hunger restored)', scene.includes('this.weight = addKcal(this.weight, ev.hunger * WEIGHT.kcalPerHunger);'), '');
check('scene: tickClock settles weight once per game-day', (() => {
  const i = scene.indexOf('private tickClock');
  const body = scene.slice(i, i + 2000);
  return body.includes('this.weight = tickDay(this.weight, day);') && body.includes('weightBand(this.weight.kg)');
})(), '');
check('scene: carry capacity follows effective Strength on a day change', (() => {
  const i = scene.indexOf('private tickClock');
  const body = scene.slice(i, i + 2000);
  return body.includes("effectiveLevelWithWeight(skillLevel(this.character.skills, 'strength'), 'strength', this.weight.kg)");
})(), '');
check('scene: overweight slows movement (weightSpeedMult in the speed chain)', scene.includes('speed *= weightSpeedMult(this.weight.kg);'), '');
check('scene: overweight tires faster while running', (() => {
  const i = scene.indexOf('private tickStats');
  const body = scene.slice(i, i + 4000);
  return body.includes('weightFatigueDrainMult(this.weight.kg)');
})(), '');
check('scene: underweight heals slower (wound healing + HP regen)', (() => {
  const hits = scene.match(/weightHealMult\(this\.weight\.kg\)/g) || [];
  return hits.length >= 2;
})(), '');
check('scene: underweight lowers effective Strength in weaponStats', (() => {
  const i = scene.indexOf('private weaponStats');
  const body = scene.slice(i, i + 800);
  return body.includes("effectiveLevelWithWeight(") && body.includes("'strength'");
})(), '');
check('scene: weight lowers effective Fitness in run drain + idle regen', (() => {
  const i = scene.indexOf('private tickStats');
  const body = scene.slice(i, i + 4000);
  return (
    body.includes("effectiveLevelWithWeight(") &&
    body.includes('fitnessFatigueMult(') &&
    body.includes('fitnessRegenMult(')
  );
})(), '');
check('scene: Health panel shows the weight line (layout counts its row)', (() => {
  const i = scene.indexOf('private buildHealthPanel');
  // window 4000 -> 4600 (GĐ63): the med-lines block in the status area
  // pushed the weight-line draw to offset 4093; the game code is
  // unchanged (the line is still drawn right after the statuses).
  // window 4600 -> 4800 (fix-tutorial-rebind): the layout-driven row
  // steps (L.statusRowH / L.statusStartY) added lines above the
  // weight-line draw; behaviour unchanged.
  const body = scene.slice(i, i + 4800);
  return body.includes('weightLine(this.weight.kg)') && body.includes('Math.max(1, statuses.length) + 1');
})(), '');
check('scene: collectSaveData persists weight (kg + kcalToday + lastDay)', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 7000);
  return body.includes('kg: this.weight.kg') && body.includes('kcalToday: this.weight.kcalToday') && body.includes('lastDay: this.weight.lastDay');
})(), '');
check('scene: applySaveData restores weight via weightFromSave', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.weight = weightFromSave(r.weight);');
})(), '');

console.log(`\n${fail === 0 ? 'ALL WEIGHT CHECKS PASSED' : `${fail} WEIGHT CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
