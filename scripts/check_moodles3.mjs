import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ55 Stress & Discomfort self-check (node, no browser): bundles
// src/moodles.ts + src/firearms.ts + src/save.ts with esbuild and
// asserts the Zomboid B42 mental-moodle rules — stress thresholds
// 25/50/75/90 (melee damage −10% per level from Agitated, worse gun
// accuracy −5% per level from Agitated, feeds unhappiness from
// level 2), discomfort thresholds 20/40/60/80 (no direct penalty,
// feeds stress + unhappiness from level 2), the drift (chase /
// Knox / infected or bleeding wounds build stress; wet / cold-hot /
// overload build discomfort; both decay when the cause is gone),
// the reliefs (entertainment calms stress; exercise/work do not),
// the HUD badges, and save/load — plus the scene wiring
// (source checks).
// Run: node scripts/check_moodles3.mjs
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

const out = __checkJoin(__checkTmpdir(), 'moodles3-bundle.mjs');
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
const approx = (a, b) => Math.abs(a - b) < 1e-9;

const {
  // moodles.ts
  MOOD,
  stressLevel,
  discomfortLevel,
  stressMeleeMult,
  stressGunPenalty,
  freshMoodState,
  tickMood,
  noteStimulus,
  moodFromSave,
  computeMoodles,
  // firearms.ts
  hitChance,
  pelletHitChance,
  // save.ts
  SAVE_VERSION,
  validateSave,
  // items.ts (for the save fixture)
  makeItem,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const moodlesSrc = readFileSync('src/moodles.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- audit: the B42 mental set is now complete -------------------------
// GĐ26 shipped 10 moodles; GĐ54 added Bored + Unhappy; this phase adds
// Stressed + Uncomfortable — the audit comment must say the mental
// set is complete (no B42 mental moodle still missing).
check('audit comment says the B42 mental set is COMPLETE (Stressed + Uncomfortable added)', moodlesSrc.includes('COMPLETE') && moodlesSrc.includes('Stressed') && moodlesSrc.includes('Uncomfortable'), '');
check('MoodleId includes stressed + uncomfortable', moodlesSrc.includes("'stressed'") && moodlesSrc.includes("'uncomfortable'"), '');
check('audit: computeMoodles with no mood fields shows no stress/discomfort badge', (() => {
  const base = { hunger: 100, thirst: 100, fatigue: 100, panic: 0, pain: 0, bleeding: false, wetness: 0, bodyTemp: 37, loadRatio: 0 };
  return computeMoodles(base).length === 0;
})(), '');

// --- levels (B42 thresholds) ----------------------------------------------
check('stressLevel: 0/24/25/49/50/74/75/89/90/100 -> 0/0/1/1/2/2/3/3/4/4', stressLevel(0) === 0 && stressLevel(24) === 0 && stressLevel(25) === 1 && stressLevel(49) === 1 && stressLevel(50) === 2 && stressLevel(74) === 2 && stressLevel(75) === 3 && stressLevel(89) === 3 && stressLevel(90) === 4 && stressLevel(100) === 4, '');
check('discomfortLevel: 0/19/20/39/40/59/60/79/80/100 -> 0/0/1/1/2/2/3/3/4/4', discomfortLevel(0) === 0 && discomfortLevel(19) === 0 && discomfortLevel(20) === 1 && discomfortLevel(39) === 1 && discomfortLevel(40) === 2 && discomfortLevel(59) === 2 && discomfortLevel(60) === 3 && discomfortLevel(79) === 3 && discomfortLevel(80) === 4 && discomfortLevel(100) === 4, '');
check('stressMeleeMult: 0/1 -> 1 (free), 2 -> 0.9, 3 -> 0.8, 4 -> 0.7 (B42 ~10%/level from Agitated)', stressMeleeMult(0) === 1 && stressMeleeMult(1) === 1 && approx(stressMeleeMult(2), 0.9) && approx(stressMeleeMult(3), 0.8) && approx(stressMeleeMult(4), 0.7), '');
check('stressMeleeMult clamps out-of-range levels (5 -> 0.7, -1 -> 1)', approx(stressMeleeMult(5), 0.7) && stressMeleeMult(-1) === 1, '');
check('stressGunPenalty: 0/1 -> 0, 2 -> 0.05, 3 -> 0.1, 4 -> 0.15', stressGunPenalty(0) === 0 && stressGunPenalty(1) === 0 && approx(stressGunPenalty(2), 0.05) && approx(stressGunPenalty(3), 0.1) && approx(stressGunPenalty(4), 0.15), '');

// --- fresh state ------------------------------------------------------------
check('fresh mood starts at 0/0/0/0', (() => {
  const s = freshMoodState();
  return s.boredom === 0 && s.unhappiness === 0 && s.stress === 0 && s.discomfort === 0;
})(), JSON.stringify(freshMoodState()));

// --- tick: stress drift -------------------------------------------------------
const safe = { moving: true, indoors: false, radioOn: false, pain: 0 };
check('a chase builds stress (0 -> 80 over 100 game-min at 0.8/min)', approx(tickMood(freshMoodState(), { ...safe, nearChase: true }, 100).stress, 80), '');
check('Knox infection builds stress steadily (0 -> 30 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, knox: true }, 100).stress, 30), '');
check('an infected wound builds stress (0 -> 20 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, woundInfected: true }, 100).stress, 20), '');
check('a bleeding wound builds stress (0 -> 20 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, bleeding: true }, 100).stress, 20), '');
check('drivers stack (chase + knox + bleeding -> 100, clamped)', tickMood(freshMoodState(), { ...safe, nearChase: true, knox: true, bleeding: true }, 100).stress === 100, '');
check('stress fades when safe (50 -> 20 over 100 min at 0.3/min)', approx(tickMood({ boredom: 0, unhappiness: 0, stress: 50, discomfort: 0 }, safe, 100).stress, 20), '');
check('tick with 0 game-minutes changes nothing (stress + discomfort)', (() => {
  const s = tickMood({ boredom: 0, unhappiness: 0, stress: 40, discomfort: 30 }, safe, 0);
  return s.stress === 40 && s.discomfort === 30;
})(), '');

// --- tick: discomfort drift ---------------------------------------------------
check('soaked clothes build discomfort (0 -> 50 over 100 min at 0.5/min)', approx(tickMood(freshMoodState(), { ...safe, wetness: 80 }, 100).discomfort, 50), '');
check('damp clothes build slower (0 -> 25 over 100 min at 0.25/min)', approx(tickMood(freshMoodState(), { ...safe, wetness: 50 }, 100).discomfort, 25), '');
check('cold body builds discomfort (36.0C -> 30 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, bodyTemp: 36.0 }, 100).discomfort, 30), '');
check('severe heat builds discomfort faster (39.0C -> 50 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, bodyTemp: 39.0 }, 100).discomfort, 50), '');
check('overload builds discomfort (loadRatio 1.0 -> 30 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, loadRatio: 1.0 }, 100).discomfort, 30), '');
check('heavy load builds slower (loadRatio 0.85 -> 15 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, loadRatio: 0.85 }, 100).discomfort, 15), '');
check('drivers stack (soaked + cold -> 80 over 100 min)', approx(tickMood(freshMoodState(), { ...safe, wetness: 80, bodyTemp: 36.0 }, 100).discomfort, 80), '');
check('discomfort clears fast once the cause is gone (50 -> 0 over 100 min at 0.5/min)', tickMood({ boredom: 0, unhappiness: 0, stress: 0, discomfort: 50 }, safe, 100).discomfort === 0, '');
check('discomfort clamps at 100 (soaked + severe cold + overload)', tickMood(freshMoodState(), { ...safe, wetness: 90, bodyTemp: 35.0, loadRatio: 1.0 }, 100).discomfort === 100, '');

// --- tick: feeds into unhappiness + stress ------------------------------------
check('stress level 2+ feeds unhappiness (60 stress + chase 100 min -> unhappiness 34, stress 100)', (() => {
  const s = tickMood({ boredom: 0, unhappiness: 10, stress: 60, discomfort: 0 }, { ...safe, nearChase: true }, 100);
  return approx(s.unhappiness, 34) && s.stress === 100;
})(), '');
check('discomfort level 2+ feeds unhappiness AND stress (50 discomfort + damp 100 min -> unhappy 26, stress 20)', (() => {
  const s = tickMood({ boredom: 0, unhappiness: 10, stress: 0, discomfort: 50 }, { ...safe, wetness: 50 }, 100);
  return approx(s.unhappiness, 26) && approx(s.stress, 20);
})(), '');
check('stress level 1 does NOT feed unhappiness (30 stress decaying, pain 30 blocks recovery -> unhappy stays 10)', (() => {
  const s = tickMood({ boredom: 0, unhappiness: 10, stress: 30, discomfort: 0 }, { ...safe, pain: 30 }, 100);
  return s.unhappiness === 10;
})(), '');
check('unhappiness does NOT recover while stress is still high (90 stress, no drivers -> unhappy 28, no decay)', (() => {
  const s = tickMood({ boredom: 0, unhappiness: 20, stress: 90, discomfort: 0 }, safe, 100);
  return approx(s.unhappiness, 28);
})(), '');
check('GĐ54-era tick input (no new fields) still works unchanged', (() => {
  const s = tickMood({ boredom: 80, unhappiness: 10 }, { moving: false, indoors: false, radioOn: false, pain: 0 }, 100);
  return approx(s.unhappiness, 26) && s.stress === 0 && s.discomfort === 0;
})(), '');

// --- stimulus: entertainment calms stress, exercise/work do not ---------------
check('reading calms stress too (50/50/50 -> 25/35/40)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50, stress: 50, discomfort: 0 }, 'read');
  return s.boredom === 25 && s.unhappiness === 35 && s.stress === 40;
})(), '');
check('watching TV calms stress like reading (50/50/50 -> 25/35/40)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50, stress: 50, discomfort: 0 }, 'watch');
  return s.boredom === 25 && s.unhappiness === 35 && s.stress === 40;
})(), '');
check('exercise does NOT calm stress (50/50/50 -> 35/45/50)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50, stress: 50, discomfort: 0 }, 'exercise');
  return s.boredom === 35 && s.unhappiness === 45 && s.stress === 50;
})(), '');
check('plain work does NOT calm stress (50/50/50 -> 45/50/50)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50, stress: 50, discomfort: 0 }, 'work');
  return s.boredom === 45 && s.unhappiness === 50 && s.stress === 50;
})(), '');
check('stimulus keeps discomfort untouched + works on GĐ54-era 2-field state', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50, stress: 20, discomfort: 30 }, 'read');
  return s.discomfort === 30 && s.stress === 10;
})(), '');

// --- badges ---------------------------------------------------------------------
const baseInput = { hunger: 100, thirst: 100, fatigue: 100, panic: 0, pain: 0, bleeding: false, wetness: 0, bodyTemp: 37, loadRatio: 0 };
check('stress 30 shows Hơi căng thẳng (severity 1)', (() => {
  const b = computeMoodles({ ...baseInput, stress: 30 });
  return b.length === 1 && b[0].id === 'stressed' && b[0].label === 'Hơi căng thẳng' && b[0].severity === 1;
})(), '');
check('stress 95 shows Sắp sụp đổ (severity 3)', (() => {
  const b = computeMoodles({ ...baseInput, stress: 95 });
  return b.length === 1 && b[0].id === 'stressed' && b[0].label === 'Sắp sụp đổ' && b[0].severity === 3;
})(), '');
check('discomfort 30 shows Hơi khó chịu (severity 1)', (() => {
  const b = computeMoodles({ ...baseInput, discomfort: 30 });
  return b.length === 1 && b[0].id === 'uncomfortable' && b[0].label === 'Hơi khó chịu' && b[0].severity === 1;
})(), '');
check('discomfort 85 shows Cực kỳ khó chịu (severity 3)', (() => {
  const b = computeMoodles({ ...baseInput, discomfort: 85 });
  return b.length === 1 && b[0].id === 'uncomfortable' && b[0].label === 'Cực kỳ khó chịu' && b[0].severity === 3;
})(), '');
check('stress 0 / discomfort 0 show no badge', computeMoodles({ ...baseInput, stress: 0, discomfort: 0 }).length === 0, '');
check('both new badges can show together', (() => {
  const b = computeMoodles({ ...baseInput, stress: 60, discomfort: 50 });
  return b.some((m) => m.id === 'stressed') && b.some((m) => m.id === 'uncomfortable');
})(), '');
check('MOODLE_MAX_SHOWN still caps at 6 with everything bad', computeMoodles({ hunger: 5, thirst: 5, fatigue: 5, panic: 90, pain: 90, bleeding: true, wetness: 90, bodyTemp: 35, loadRatio: 1, boredom: 90, unhappiness: 90, stress: 90, discomfort: 90 }).length <= 6, '');

// --- firearms: stress hurts gun accuracy ------------------------------------------
check('hitChance with no stress is unchanged (pistol 5m, level 0 -> 0.55)', approx(hitChance(M.ITEM_DEFS.pistol_9mm, 5, 0, false, 0), 0.55), String(hitChance(M.ITEM_DEFS.pistol_9mm, 5, 0, false, 0)));
check('hitChance drops 0.05 at stress level 2 (Agitated)', approx(hitChance(M.ITEM_DEFS.pistol_9mm, 5, 0, false, 0, 2), 0.5), '');
check('hitChance drops 0.15 at stress level 4 (At Breaking Point)', approx(hitChance(M.ITEM_DEFS.pistol_9mm, 5, 0, false, 0, 4), 0.4), '');
check('hitChance ignores stress level 1 (Tense is free)', approx(hitChance(M.ITEM_DEFS.pistol_9mm, 5, 0, false, 0, 1), 0.55), '');
check('pelletHitChance forwards the stress penalty (shotgun 3m: 0.9 -> 0.85 at level 2)', approx(pelletHitChance(M.ITEM_DEFS.shotgun_12g, 3, 0, false, 0), 0.9) && approx(pelletHitChance(M.ITEM_DEFS.shotgun_12g, 3, 0, false, 0, 2), 0.85), '');

// --- save/load ----------------------------------------------------------------------
check('moodFromSave(undefined) = fresh 0/0/0/0', (() => {
  const s = moodFromSave(undefined);
  return s.boredom === 0 && s.unhappiness === 0 && s.stress === 0 && s.discomfort === 0;
})(), JSON.stringify(moodFromSave(undefined)));
check('moodFromSave keeps a valid 4-field state', (() => {
  const s = moodFromSave({ boredom: 42, unhappiness: 7, stress: 60, discomfort: 25 });
  return s.boredom === 42 && s.unhappiness === 7 && s.stress === 60 && s.discomfort === 25;
})(), '');
check('moodFromSave keeps a GĐ54-era 2-field state (stress/discomfort default 0)', (() => {
  const s = moodFromSave({ boredom: 42, unhappiness: 7 });
  return s.boredom === 42 && s.unhappiness === 7 && s.stress === 0 && s.discomfort === 0;
})(), '');
check('moodFromSave clamps out-of-range values (150/-5 -> 100/0, all four fields)', (() => {
  const s = moodFromSave({ boredom: 150, unhappiness: -5, stress: 200, discomfort: -10 });
  return s.boredom === 100 && s.unhappiness === 0 && s.stress === 100 && s.discomfort === 0;
})(), '');
check('moodFromSave(garbage) = fresh 0/0/0/0', moodFromSave('nonsense').stress === 0 && moodFromSave(null).discomfort === 0, '');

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
      mood: { boredom: 12, unhappiness: 8, stress: 30, discomfort: 15 },
    },
  };
}
check('a save WITH 4-field mood validates', validateSave(sampleSave()) !== null, '');
check('a save WITH GĐ54-era 2-field mood still validates (old save)', (() => {
  const old = sampleSave();
  old.run.mood = { boredom: 12, unhappiness: 8 };
  return validateSave(old) !== null;
})(), '');
check('a save WITHOUT mood still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.mood;
  return validateSave(old) !== null;
})(), '');
check('a save with stress 150 is rejected', (() => {
  const bad = sampleSave();
  bad.run.mood.stress = 150;
  return validateSave(bad) === null;
})(), '');
check('a save with discomfort -1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.mood.discomfort = -1;
  return validateSave(bad) === null;
})(), '');
check('a save with a non-numeric stress is rejected', (() => {
  const bad = sampleSave();
  bad.run.mood.stress = 'high';
  return validateSave(bad) === null;
})(), '');

// --- scene wiring (source checks) ----------------------------------------------
check('scene: tickMood passes the GĐ55 drivers (nearChase/knox/wounds/wetness/temp/load)', (() => {
  const i = scene.indexOf('private tickMood');
  const body = scene.slice(i, i + 1600);
  return body.includes('nearChase') && body.includes('knox: this.medical.knox !== null') && body.includes('woundInfected: this.medical.wounds.some((w) => w.infection >= 50)') && body.includes('bleeding: this.medical.wounds.some((w) => !w.bandaged') && body.includes('wetness: this.wetness') && body.includes('bodyTemp: this.bodyTemp') && body.includes('loadRatio: this.inventory.capacity > 0');
})(), '');
check('scene: melee damage is weakened by stress from Agitated up', scene.includes('stressMeleeMult(stressLevel(this.mood.stress))'), '');
check('scene: gun hit chance takes the stress level', scene.includes('stressLevel(this.mood.stress))') && scene.includes('hitChance(def, tgt.dist, aimingLv, moving, this.panic, stressLevel(this.mood.stress), drunkLevel(this.alcohol.level))'), '');
check('scene: HUD passes stress + discomfort to computeMoodles', scene.includes('stress: this.mood.stress') && scene.includes('discomfort: this.mood.discomfort'), '');
check('scene: collectSaveData persists stress + discomfort', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 8000);
  return body.includes('stress: this.mood.stress') && body.includes('discomfort: this.mood.discomfort');
})(), '');
check('save.ts: isMood accepts the optional stress/discomfort fields', saveSrc.includes('inRange(o.stress)') && saveSrc.includes('inRange(o.discomfort)'), '');

console.log(`\n${fail === 0 ? 'ALL MOODLES3 CHECKS PASSED' : `${fail} MOODLES3 CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
