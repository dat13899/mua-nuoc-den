import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ54 Boredom & Unhappiness self-check (node, no browser): bundles
// src/moodles.ts and src/save.ts with esbuild and asserts the Zomboid
// B42 mental-moodle rules — boredom thresholds 25/50/75 (no direct
// penalty, it feeds unhappiness from level 2), unhappiness thresholds
// 20/45/60/80 with the timed-action slowdown 1.25x/1.5x/1.75x/2x,
// the drift (idle indoors fastest, moving outdoors relieves, radio
// halves the rise, severe pain feeds unhappiness), the reliefs
// (books/TV/VHS, exercise, varied work, cooked food) and the bad-food
// penalty (rotten food), the HUD badges, and save/load — plus the
// scene wiring (source checks).
// Run: node scripts/check_moodles2.mjs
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

const out = __checkJoin(__checkTmpdir(), 'moodles2-bundle.mjs');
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
  boredomLevel,
  unhappinessLevel,
  unhappyTimedMult,
  freshMoodState,
  tickMood,
  stimulusForTimedKind,
  noteStimulus,
  noteEaten,
  moodFromSave,
  computeMoodles,
  // save.ts
  SAVE_VERSION,
  validateSave,
  // items.ts (for the save fixture)
  makeItem,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const moodlesSrc = readFileSync('src/moodles.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- audit: what GĐ26 had, what B42 still misses -------------------------
// GĐ26 shipped 10 moodles (hungry, thirsty, tired, panic, pain,
// bleeding, wet, cold, hot, heavy); B42's mental set also has Bored,
// Unhappy, Stressed, Uncomfortable. This phase adds the first two;
// the audit comment in moodles.ts must name the two still missing.
check('audit comment names the still-missing B42 moodles (Stressed, Uncomfortable)', moodlesSrc.includes('Stressed') && moodlesSrc.includes('Uncomfortable'), '');
check('audit: computeMoodles with no mood fields shows no bored/unhappy badge', (() => {
  const base = { hunger: 100, thirst: 100, fatigue: 100, panic: 0, pain: 0, bleeding: false, wetness: 0, bodyTemp: 37, loadRatio: 0 };
  return computeMoodles(base).length === 0;
})(), '');

// --- levels (B42 thresholds) ----------------------------------------------
check('boredomLevel: 0/24/25/49/50/74/75/100 -> 0/0/1/1/2/2/3/3', boredomLevel(0) === 0 && boredomLevel(24) === 0 && boredomLevel(25) === 1 && boredomLevel(49) === 1 && boredomLevel(50) === 2 && boredomLevel(74) === 2 && boredomLevel(75) === 3 && boredomLevel(100) === 3, '');
check('unhappinessLevel: 0/19/20/44/45/59/60/79/80/100 -> 0/0/1/1/2/2/3/3/4/4', unhappinessLevel(0) === 0 && unhappinessLevel(19) === 0 && unhappinessLevel(20) === 1 && unhappinessLevel(44) === 1 && unhappinessLevel(45) === 2 && unhappinessLevel(59) === 2 && unhappinessLevel(60) === 3 && unhappinessLevel(79) === 3 && unhappinessLevel(80) === 4 && unhappinessLevel(100) === 4, '');
check('unhappyTimedMult: 0/1/2/3/4 -> 1/1.25/1.5/1.75/2 (B42: 1 + level/4)', unhappyTimedMult(0) === 1 && unhappyTimedMult(1) === 1.25 && unhappyTimedMult(2) === 1.5 && unhappyTimedMult(3) === 1.75 && unhappyTimedMult(4) === 2, '');
check('unhappyTimedMult clamps out-of-range levels (5 -> 2, -1 -> 1)', unhappyTimedMult(5) === 2 && unhappyTimedMult(-1) === 1, '');

// --- tick: boredom drift ----------------------------------------------------
const idle = { moving: false, indoors: true, radioOn: false, pain: 0 };
check('fresh mood starts at 0/0', (() => {
  const s = freshMoodState();
  return s.boredom === 0 && s.unhappiness === 0;
})(), JSON.stringify(freshMoodState()));
check('idle indoors 100 game-min: boredom 0 -> 30 (0.3/min)', approx(tickMood(freshMoodState(), idle, 100).boredom, 30), '');
check('idle outdoors 100 game-min: boredom 0 -> 15 (0.15/min)', approx(tickMood(freshMoodState(), { ...idle, indoors: false }, 100).boredom, 15), '');
check('radio on halves the idle-indoors rise (100 min -> 15)', approx(tickMood(freshMoodState(), { ...idle, radioOn: true }, 100).boredom, 15), '');
check('moving outdoors relieves boredom (20 -> 15 over 100 min)', approx(tickMood({ boredom: 20, unhappiness: 0 }, { moving: true, indoors: false, radioOn: false, pain: 0 }, 100).boredom, 15), '');
check('boredom clamps at 0 while moving (0 stays 0)', tickMood(freshMoodState(), { moving: true, indoors: false, radioOn: false, pain: 0 }, 100).boredom === 0, '');
check('tick with 0 game-minutes changes nothing', (() => {
  const s = tickMood({ boredom: 40, unhappiness: 20 }, idle, 0);
  return s.boredom === 40 && s.unhappiness === 20;
})(), '');

// --- tick: boredom feeds unhappiness (B42: faster from level 2) -------------
check('boredom level 3 feeds unhappiness (80 bored, 100 min idle outdoors -> +16)', approx(tickMood({ boredom: 80, unhappiness: 10 }, { moving: false, indoors: false, radioOn: false, pain: 0 }, 100).unhappiness, 26), '');
check('boredom level 2 feeds slower (60 bored, moving 100 min -> stays level 2, +8)', approx(tickMood({ boredom: 60, unhappiness: 10 }, { moving: true, indoors: false, radioOn: false, pain: 0 }, 100).unhappiness, 18), '');
check('boredom level 1 does NOT feed unhappiness (30 bored, 100 min -> stays 10)', approx(tickMood({ boredom: 30, unhappiness: 10 }, { moving: false, indoors: false, radioOn: false, pain: 0 }, 100).unhappiness, 10), '');
check('severe pain (>= 60) feeds unhappiness (+5 over 100 min)', approx(tickMood({ boredom: 0, unhappiness: 0 }, { moving: false, indoors: false, radioOn: false, pain: 70 }, 100).unhappiness, 5), '');
check('unhappiness slowly recovers when boredom is gone and pain is low (20 -> 15)', approx(tickMood({ boredom: 0, unhappiness: 20 }, { moving: true, indoors: false, radioOn: false, pain: 0 }, 100).unhappiness, 15), '');
check('unhappiness does NOT recover while in pain (20 stays 20 at pain 30: no feed, no decay)', approx(tickMood({ boredom: 0, unhappiness: 20 }, { moving: true, indoors: false, radioOn: false, pain: 30 }, 100).unhappiness, 20), '');
check('both meters clamp at 100', (() => {
  const s = tickMood({ boredom: 99, unhappiness: 99 }, idle, 100);
  return s.boredom === 100 && s.unhappiness === 100;
})(), '');

// --- stimulus: finishing timed actions --------------------------------------
check('reading relieves both meters the most (50/50 -> 25/35)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50 }, 'read');
  return s.boredom === 25 && s.unhappiness === 35;
})(), '');
check('watching TV relieves like reading (50/50 -> 25/35)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50 }, 'watch');
  return s.boredom === 25 && s.unhappiness === 35;
})(), '');
check('watching a VHS tape relieves like reading (50/50 -> 25/35)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50 }, 'watchVhs');
  return s.boredom === 25 && s.unhappiness === 35;
})(), '');
check('finishing an exercise set relieves less (50/50 -> 35/45)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50 }, 'exercise');
  return s.boredom === 35 && s.unhappiness === 45;
})(), '');
check('plain work relieves boredom a little, not unhappiness (50/50 -> 45/50)', (() => {
  const s = noteStimulus({ boredom: 50, unhappiness: 50 }, 'work');
  return s.boredom === 45 && s.unhappiness === 50;
})(), '');
check('stimulus clamps at 0 (3/2 + read -> 0/0)', (() => {
  const s = noteStimulus({ boredom: 3, unhappiness: 2 }, 'read');
  return s.boredom === 0 && s.unhappiness === 0;
})(), '');
check('stimulusForTimedKind maps read/watch/watchVhs/exercise, rest is work', stimulusForTimedKind('read') === 'read' && stimulusForTimedKind('watch') === 'watch' && stimulusForTimedKind('watchVhs') === 'watchVhs' && stimulusForTimedKind('exercise') === 'exercise' && stimulusForTimedKind('craft') === 'work' && stimulusForTimedKind('reload') === 'work' && stimulusForTimedKind('nope') === 'work', '');

// --- eating ------------------------------------------------------------------
check('rotten food raises unhappiness by 15 (50 -> 65)', noteEaten({ boredom: 0, unhappiness: 50 }, { rotten: true, poisoned: true, cooked: false }).unhappiness === 65, '');
check('poisonous mushroom raises it a little (50 -> 55)', noteEaten({ boredom: 0, unhappiness: 50 }, { rotten: false, poisoned: true, cooked: false }).unhappiness === 55, '');
check('a cooked meal cheers you up (50 -> 40)', noteEaten({ boredom: 0, unhappiness: 50 }, { rotten: false, poisoned: false, cooked: true }).unhappiness === 40, '');
check('plain fresh food is neutral (50 stays 50)', noteEaten({ boredom: 0, unhappiness: 50 }, { rotten: false, poisoned: false, cooked: false }).unhappiness === 50, '');
check('eating does not touch boredom', noteEaten({ boredom: 30, unhappiness: 50 }, { rotten: true, poisoned: true, cooked: false }).boredom === 30, '');
check('unhappiness clamps at 100 when eating rotten food at 95', noteEaten({ boredom: 0, unhappiness: 95 }, { rotten: true, poisoned: true, cooked: false }).unhappiness === 100, '');

// --- HUD badges ---------------------------------------------------------------
const baseInput = { hunger: 100, thirst: 100, fatigue: 100, panic: 0, pain: 0, bleeding: false, wetness: 0, bodyTemp: 37, loadRatio: 0 };
check('boredom 30 shows Hơi chán (severity 1)', (() => {
  const b = computeMoodles({ ...baseInput, boredom: 30 }).find((m) => m.id === 'bored');
  return !!b && b.severity === 1 && b.label === 'Hơi chán';
})(), '');
check('boredom 80 shows Chán ngán (severity 3)', (() => {
  const b = computeMoodles({ ...baseInput, boredom: 80 }).find((m) => m.id === 'bored');
  return !!b && b.severity === 3 && b.label === 'Chán ngán';
})(), '');
check('unhappiness 50 shows Buồn bã (severity 2)', (() => {
  const b = computeMoodles({ ...baseInput, unhappiness: 50 }).find((m) => m.id === 'unhappy');
  return !!b && b.severity === 2 && b.label === 'Buồn bã';
})(), '');
check('unhappiness 85 shows Tuyệt vọng (severity 3)', (() => {
  const b = computeMoodles({ ...baseInput, unhappiness: 85 }).find((m) => m.id === 'unhappy');
  return !!b && b.severity === 3 && b.label === 'Tuyệt vọng';
})(), '');
check('boredom 0 / unhappiness 0 show no badge', computeMoodles({ ...baseInput, boredom: 0, unhappiness: 0 }).length === 0, '');
check('both new badges can show together', (() => {
  const ids = computeMoodles({ ...baseInput, boredom: 60, unhappiness: 70 }).map((m) => m.id);
  return ids.includes('bored') && ids.includes('unhappy');
})(), '');
check('MOODLE_MAX_SHOWN still caps at 6 with everything bad', computeMoodles({ hunger: 5, thirst: 5, fatigue: 5, panic: 90, pain: 90, bleeding: true, wetness: 90, bodyTemp: 35, loadRatio: 1, boredom: 90, unhappiness: 90 }).length <= 6, '');

// --- save/load -----------------------------------------------------------------
check('moodFromSave(undefined) = fresh 0/0', (() => {
  const s = moodFromSave(undefined);
  return s.boredom === 0 && s.unhappiness === 0;
})(), '');
check('moodFromSave keeps a valid state', (() => {
  const s = moodFromSave({ boredom: 42, unhappiness: 7 });
  return s.boredom === 42 && s.unhappiness === 7;
})(), '');
check('moodFromSave clamps out-of-range values (150/-5 -> 100/0)', (() => {
  const s = moodFromSave({ boredom: 150, unhappiness: -5 });
  return s.boredom === 100 && s.unhappiness === 0;
})(), '');
check('moodFromSave(garbage) = fresh 0/0', moodFromSave('nonsense').boredom === 0 && moodFromSave(null).unhappiness === 0, '');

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
      mood: { boredom: 12, unhappiness: 8 },
    },
  };
}
check('a save WITH mood validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT mood still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.mood;
  return validateSave(old) !== null;
})(), '');
check('a save with boredom 150 is rejected', (() => {
  const bad = sampleSave();
  bad.run.mood.boredom = 150;
  return validateSave(bad) === null;
})(), '');
check('a save with unhappiness -5 is rejected', (() => {
  const bad = sampleSave();
  bad.run.mood.unhappiness = -5;
  return validateSave(bad) === null;
})(), '');
check('a save with a non-numeric mood is rejected', (() => {
  const bad = sampleSave();
  bad.run.mood = 'meh';
  return validateSave(bad) === null;
})(), '');

// --- scene wiring (source checks) ----------------------------------------------
check('scene: mood field exists (fresh state)', scene.includes('private mood: MoodState = freshMoodState();'), '');
check('scene: fresh run resets the mood', scene.includes('this.mood = freshMoodState();'), '');
check('scene: tickMood exists and skips sleeping (like panic)', (() => {
  const i = scene.indexOf('private tickMood');
  if (i < 0) return false;
  const body = scene.slice(i, i + 400);
  return body.includes('if (this.sleeping || this.gameOver) return;');
})(), '');
check('scene: tickMood is called in the driving + walking branches (not sleeping)', (() => {
  const calls = (scene.match(/this\.tickMood\(dt\);/g) || []).length;
  return calls === 2;
})(), '');
check('scene: tickMood reads indoors via insideBuilding + radio + pain', (() => {
  const i = scene.indexOf('private tickMood');
  // GĐ55: the nearChase loop sits between the method start and the
  // tickMood(...) call, so `pain:` moved to +615 — past the old 600
  // window. Widen to 1400 (the whole method); code is unchanged.
  const body = scene.slice(i, i + 1400);
  return body.includes('insideBuilding(this.player.x, this.player.y) >= 0') && body.includes('radioOn: this.radioOn') && body.includes('pain: this.medical.pain');
})(), '');
check('scene: completing a timed action notes the stimulus', scene.includes('this.mood = noteStimulus(this.mood, stimulusForTimedKind(a.kind));'), '');
check('scene: startTimed slows actions when unhappy (B42 1 + level/4)', (() => {
  const i = scene.indexOf('private startTimed');
  const body = scene.slice(i, i + 2000);
  return body.includes('unhappyTimedMult(unhappinessLevel(this.mood.unhappiness))');
})(), '');
check('scene: eating notes the mood (rotten / cooked)', (() => {
  const i = scene.indexOf('private useItem');
  // GĐ65: the alcohol intercept block at the top of useItem pushed
  // noteEaten past 4500 chars from the method start — widen the
  // window, no game change.
  const body = scene.slice(i, i + 7000);
  return body.includes('noteEaten(this.mood, {') && body.includes('rotten: fresh <= 0');
})(), '');
check('scene: HUD passes boredom + unhappiness to computeMoodles', scene.includes('boredom: this.mood.boredom') && scene.includes('unhappiness: this.mood.unhappiness'), '');
check('scene: collectSaveData persists mood (boredom + unhappiness)', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 8000);
  return body.includes('boredom: this.mood.boredom') && body.includes('unhappiness: this.mood.unhappiness');
})(), '');
check('scene: applySaveData restores mood via moodFromSave', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 10000);
  return body.includes('this.mood = moodFromSave(r.mood);');
})(), '');
check('save.ts: RunSave has the optional mood field + isMood validation', saveSrc.includes('mood?: MoodSave;') && saveSrc.includes('if (!isMood(r.mood)) return null;'), '');

console.log(`\n${fail === 0 ? 'ALL MOODLES2 CHECKS PASSED' : `${fail} MOODLES2 CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
