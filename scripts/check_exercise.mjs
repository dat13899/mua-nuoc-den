import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ47 exercise self-check (node, no browser): bundles src/exercise.ts,
// src/skills.ts and src/save.ts with esbuild and asserts the Zomboid
// exercise rules — 4 exercises with the right skill per exercise, XP
// per set on this game's curve, fatigue cost, muscle strain + soreness
// (penalties, decay, blocks), start conditions, interrupted-set
// progress, and save/load of the strain + progress — plus the scene
// wiring (source checks).
// Run: node scripts/check_exercise.mjs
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

const out = __checkJoin(__checkTmpdir(), 'exercise-bundle.mjs');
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
  // exercise.ts
  EXERCISE,
  EXERCISES,
  EXERCISE_IDS,
  MUSCLE_NAME,
  freshExerciseState,
  strainAt,
  isSore,
  addSetStrain,
  exerciseXpFor,
  canStartSet,
  soreSkillPenalty,
  effectiveSkillLevel,
  soreSpeedMult,
  setSeconds,
  canExercise,
  exerciseFromSave,
  // skills.ts
  gainXp,
  freshSkills,
  // items.ts (for the save fixture)
  makeItem,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- the model: 4 exercises, right skill per exercise ----------------------
// Zomboid's exercise menu: push-ups + squats train Strength, sit-ups +
// burpees train Fitness (no equipment, no books/tapes for these skills).
check('exactly 4 exercises: pushups / squats / situps / burpees', JSON.stringify(EXERCISE_IDS) === JSON.stringify(['pushups', 'squats', 'situps', 'burpees']), EXERCISE_IDS.join(','));
check('push-ups + squats train Strength (Zomboid)', EXERCISES.pushups.skill === 'strength' && EXERCISES.squats.skill === 'strength', `${EXERCISES.pushups.skill}/${EXERCISES.squats.skill}`);
check('sit-ups + burpees train Fitness (Zomboid)', EXERCISES.situps.skill === 'fitness' && EXERCISES.burpees.skill === 'fitness', `${EXERCISES.situps.skill}/${EXERCISES.burpees.skill}`);
check('muscle groups are arms / legs / core / full (one per exercise)', EXERCISES.pushups.muscle === 'arms' && EXERCISES.squats.muscle === 'legs' && EXERCISES.situps.muscle === 'core' && EXERCISES.burpees.muscle === 'full', `${EXERCISES.pushups.muscle}/${EXERCISES.squats.muscle}/${EXERCISES.situps.muscle}/${EXERCISES.burpees.muscle}`);
check('muscle names are Vietnamese (cơ tay / cơ chân / cơ bụng / toàn thân)', MUSCLE_NAME.arms === 'cơ tay' && MUSCLE_NAME.legs === 'cơ chân' && MUSCLE_NAME.core === 'cơ bụng' && MUSCLE_NAME.full === 'toàn thân', JSON.stringify(MUSCLE_NAME));

// --- XP pacing on this game's curve ----------------------------------------
// Curve: xpForNext(level) = 100*(level+1), so 10 XP/set means 10 rested
// sets for Strength 0→1 and 20 for 1→2 ("about 10–20 sets per level at
// low levels", as briefed).
check('a set is 10 reps x 1 XP = 10 XP', EXERCISE.repsPerSet === 10 && EXERCISE.xpPerRep === 1 && exerciseXpFor('pushups', freshExerciseState(), 0) === 10, `${EXERCISE.repsPerSet}x${EXERCISE.xpPerRep} = ${exerciseXpFor('pushups', freshExerciseState(), 0)}`);
check('10 rested sets take Strength 0→1 (100 XP)', (() => {
  const s = freshSkills();
  for (let i = 0; i < 10; i++) gainXp(s, 'strength', exerciseXpFor('pushups', freshExerciseState(), 0));
  return s.strength.level === 1;
})(), '');
check('20 more rested sets take Strength 1→2 (200 XP)', (() => {
  const s = freshSkills();
  s.strength.level = 1;
  for (let i = 0; i < 20; i++) gainXp(s, 'strength', exerciseXpFor('pushups', freshExerciseState(), 0));
  return s.strength.level === 2;
})(), '');
check('a set takes 25 real seconds (10 reps x 2.5s = 10 game-minutes)', (() => {
  const t = setSeconds(0);
  return t.total === 25 && t.left === 25;
})(), JSON.stringify(setSeconds(0)));
check('resuming a half-finished set takes half the time (12.5s left)', (() => {
  const t = setSeconds(0.5);
  return t.total === 25 && t.left === 12.5;
})(), JSON.stringify(setSeconds(0.5)));

// --- fatigue cost + start conditions ---------------------------------------
// Zomboid: exercise drains endurance; you cannot start exhausted, badly
// hurt, in danger, in water, or while driving.
check('one set costs 6 fatigue (Mệt)', EXERCISE.fatiguePerSet === 6, EXERCISE.fatiguePerSet);
const clearCtx = { fatigue: 100, driving: false, inWater: false, severelyWounded: false, chased: false };
check('all-clear context can exercise', canExercise(clearCtx).ok === true, '');
check('driving blocks exercise', canExercise({ ...clearCtx, driving: true }).ok === false, '');
check('standing in water blocks exercise', canExercise({ ...clearCtx, inWater: true }).ok === false, '');
check('a chasing zombie blocks exercise', canExercise({ ...clearCtx, chased: true }).ok === false, '');
check('a severe wound blocks exercise', canExercise({ ...clearCtx, severelyWounded: true }).ok === false, '');
check('exhaustion blocks exercise (fatigue 10 < 20 to start)', canExercise({ ...clearCtx, fatigue: 10 }).ok === false, '');
check('fatigue exactly at the threshold (20) can start', canExercise({ ...clearCtx, fatigue: 20 }).ok === true, '');
check('block reasons are Vietnamese notices, not codes', (() => {
  const r = canExercise({ ...clearCtx, chased: true });
  return typeof r.reason === 'string' && r.reason.includes('Zombie');
})(), '');

// --- muscle strain + soreness ----------------------------------------------
// Strain +34/set, sore at 60, blocked at 85, decays 12/hour. So 1 set
// is free, 2 in a row on the same muscle leave it sore, and a 3rd
// while sore trains at half XP; ~40 game-minutes of rest clears the
// sore line, ~5.7 game-hours clears it fully.
check('fresh state has no strain and is not sore', (() => {
  const st = freshExerciseState();
  return strainAt(st, 'arms', 0) === 0 && !isSore(st, 'arms', 0);
})(), '');
check('1 set = 34 strain, not sore', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  return strainAt(st, 'arms', 0) === 34 && !isSore(st, 'arms', 0);
})(), '');
check('2 sets in a row = 68 strain, sore (sore line is 60)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return strainAt(st, 'arms', 0) === 68 && isSore(st, 'arms', 0);
})(), '');
check('a set while sore gives half XP (5, not 10)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return exerciseXpFor('pushups', st, 0) === 5;
})(), '');
check('a set on a fresh muscle still gives full XP (10)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return exerciseXpFor('squats', st, 0) === 10;
})(), '');
check('addSetStrain reports the set that makes the muscle sore', (() => {
  const st = freshExerciseState();
  const first = addSetStrain(st, 'arms', 0);
  const second = addSetStrain(st, 'arms', 0);
  return first.becameSore === false && second.becameSore === true;
})(), '');
check('3 sets in a row = 100 strain (capped), new set blocked (block line 85)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return strainAt(st, 'arms', 0) === 100 && canStartSet(st, 'pushups', 0).ok === false;
})(), '');
check('2 sets do NOT block a new set (68 < 85)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return canStartSet(st, 'pushups', 0).ok === true;
})(), '');
check('a blocked set explains why in Vietnamese (cơ tay quá căng)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  const r = canStartSet(st, 'pushups', 0);
  return r.ok === false && (r.reason ?? '').includes('cơ tay');
})(), '');
check('strain decays 12/hour: 68 → 56 after 1 game-hour (sore line cleared)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return strainAt(st, 'arms', 60) === 56 && !isSore(st, 'arms', 60);
})(), `at 60min: ${(() => { const st = freshExerciseState(); addSetStrain(st, 'arms', 0); addSetStrain(st, 'arms', 0); return strainAt(st, 'arms', 60); })()}`);
check('strain fully clears after ~6 game-hours (68 → 0)', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return strainAt(st, 'arms', 360) === 0;
})(), '');
check('strain never goes negative when queried far in the future', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  return strainAt(st, 'arms', 100000) === 0;
})(), '');

// --- soreness penalties (Zomboid: strained muscles work worse) -------------
check('sore arms cost 1 effective Strength level', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return soreSkillPenalty(st, 0).strength === 1 && soreSkillPenalty(st, 0).fitness === 0;
})(), JSON.stringify(soreSkillPenalty((() => { const st = freshExerciseState(); addSetStrain(st, 'arms', 0); addSetStrain(st, 'arms', 0); return st; })(), 0)));
check('sore legs also cost Strength; sore core + full cost Fitness (cap 2 per skill)', (() => {
  const st = freshExerciseState();
  for (const m of ['arms', 'legs', 'core', 'full']) {
    addSetStrain(st, m, 0);
    addSetStrain(st, m, 0);
  }
  const p = soreSkillPenalty(st, 0);
  return p.strength === 2 && p.fitness === 2;
})(), '');
check('effectiveSkillLevel subtracts the penalty and never goes below 0', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return (
    effectiveSkillLevel(3, 'strength', st, 0) === 2 &&
    effectiveSkillLevel(0, 'strength', st, 0) === 0 &&
    effectiveSkillLevel(3, 'fitness', st, 0) === 3
  );
})(), '');
check('soreness slows movement a little (x0.95) and vanishes when rested', (() => {
  const st = freshExerciseState();
  const fresh = soreSpeedMult(st, 0);
  addSetStrain(st, 'arms', 0);
  addSetStrain(st, 'arms', 0);
  return fresh === 1 && soreSpeedMult(st, 0) === 0.95 && soreSpeedMult(st, 360) === 1;
})(), '');

// --- interrupted-set progress + save round-trip ----------------------------
// Like books/vhs: the fraction of a set done is kept on cancel and
// restored on load; strain is plain { value, atMin } JSON.
check('exerciseFromSave round-trips strain + progress', (() => {
  const st = freshExerciseState();
  addSetStrain(st, 'arms', 100);
  addSetStrain(st, 'arms', 100);
  st.progress.pushups = 0.5;
  const back = exerciseFromSave(JSON.parse(JSON.stringify({ strain: st.strain, progress: st.progress })));
  return strainAt(back, 'arms', 100) === 68 && back.progress.pushups === 0.5;
})(), '');
check('exerciseFromSave clamps out-of-range strain and drops bad progress', (() => {
  const back = exerciseFromSave({
    strain: { arms: { value: 150, atMin: -5 }, legs: { value: -10, atMin: 0 }, core: 'junk' },
    progress: { pushups: 1.5, squats: 0.4, burpees: 'x' },
  });
  return (
    back.strain.arms?.value === 100 &&
    back.strain.arms?.atMin === 0 &&
    back.strain.legs?.value === 0 &&
    back.strain.core === undefined &&
    back.progress.pushups === undefined &&
    back.progress.squats === 0.4 &&
    back.progress.burpees === undefined
  );
})(), '');
check('exerciseFromSave ignores unknown muscle / exercise keys', (() => {
  const back = exerciseFromSave({
    strain: { wings: { value: 50, atMin: 0 } },
    progress: { handstand: 0.5 },
  });
  return Object.keys(back.strain).length === 0 && Object.keys(back.progress).length === 0;
})(), '');
check('exerciseFromSave returns a fresh state for garbage / undefined', (() => {
  const a = exerciseFromSave(undefined);
  const b = exerciseFromSave('nope');
  const c = exerciseFromSave(null);
  return (
    Object.keys(a.strain).length === 0 && Object.keys(a.progress).length === 0 &&
    Object.keys(b.strain).length === 0 && Object.keys(c.strain).length === 0
  );
})(), '');

// --- save/load: strain + progress round-trip (validateSave) -----------------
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
    },
  };
}
check('a save WITH exercise validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT exercise still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.exercise;
  return validateSave(old) !== null;
})(), '');
check('a save with strain > 100 is rejected', (() => {
  const bad = sampleSave();
  bad.run.exercise.strain.arms.value = 150;
  return validateSave(bad) === null;
})(), '');
check('a save with progress > 1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.exercise.progress.pushups = 1.5;
  return validateSave(bad) === null;
})(), '');
check('a save with an unknown muscle key is rejected', (() => {
  const bad = sampleSave();
  bad.run.exercise.strain.wings = { value: 50, atMin: 0 };
  return validateSave(bad) === null;
})(), '');
check('writeSave/readSave round-trips the exercise field', (() => {
  const s = sampleSave();
  writeSave(s);
  const back = readSave();
  return (
    back !== null &&
    back.run.exercise?.strain.arms?.value === 68 &&
    back.run.exercise?.strain.arms?.atMin === 600 &&
    back.run.exercise?.progress.pushups === 0.5
  );
})(), '');
check('save.ts validates the exercise field (isExercise wired into validateSave)', saveSrc.includes('if (!isExercise(r.exercise)) return null;'), '');

// --- scene wiring (source checks) ------------------------------------------
check('scene: TimedAction has the exercise kind + exerciseId', scene.includes("'exercise'") && scene.includes('exerciseId?: ExerciseId;'), '');
check('scene: InteractKind has the exercise kind', scene.includes("| 'exercise';"), '');
check('scene: exercise pill is a fallback (dist 999, loses to every real interactable)', scene.includes("kind: 'exercise', label: 'Tập thể dục', dist: 999"), '');
check('scene: exercise pill never appears while driving / riding / in water', (() => {
  const i = scene.indexOf("kind: 'exercise', label: 'Tập thể dục'");
  const body = scene.slice(Math.max(0, i - 600), i);
  return body.includes('!this.driving') && body.includes('!this.ridingBike') && body.includes('pointInPoly(px, py, w.poly)');
})(), '');
check('scene: interact() dispatches the exercise pill to tryExercise()', scene.includes("} else if (t.kind === 'exercise') {"), '');
check('scene: tryExercise blocks on chase / wound / exhaustion via canExercise', (() => {
  // fix-floatprompt2: the gate moved into exerciseGate() (shared with
  // the touch "Tập" pill) — tryExercise calls it; the facts live there.
  const g = scene.indexOf('private exerciseGate()');
  const t = scene.indexOf('private tryExercise');
  if (g === -1 || t === -1 || g > t) return false;
  const body = scene.slice(g, t + 1800);
  return (
    body.includes("z.state !== 'chase'") &&
    body.includes('canExercise({') &&
    body.includes('severelyWounded') &&
    body.includes('isBleeding(this.medical)') &&
    body.includes('this.exerciseGate()')
  );
})(), '');
check('scene: chooser panel lists the 4 exercises and closes on Esc', (() => {
  const i = scene.indexOf('private openExercisePanel');
  const body = scene.slice(i, i + 4500);
  return (
    body.includes("'pushups', 'squats', 'situps', 'burpees'") &&
    body.includes('closeExercisePanel') &&
    scene.includes('if (esc && this.exercisePanelOpen) this.closeExercisePanel();')
  );
})(), '');
check('scene: cancelTimed keeps the reps already done (like books)', (() => {
  const i = scene.indexOf('private cancelTimed');
  const body = scene.slice(i, i + 2600);
  return body.includes("this.timed.kind === 'exercise'") && body.includes('this.exercise.progress[this.timed.exerciseId] = frac');
})(), '');
check('scene: completeTimed grants XP via gainSkillXp, drains fatigue, adds strain', (() => {
  const i = scene.indexOf('private completeTimed');
  // GĐ77: window widened 12000 -> 13000 — the butcher branches grew
  // (sinew + bones) and pushed the exercise branch further down.
  // GĐ78: widened 13000 -> 16000 — the new butcherFawn branch pushed
  // the exercise branch to 13647 chars in, so the window must cover
  // the marker PLUS the 1400-char branch body after it.
  const body = scene.slice(i, i + 16000);
  const j = body.indexOf("a.kind === 'exercise'");
  if (j < 0) return false;
  const b2 = body.slice(j, j + 1400);
  return (
    b2.includes('exerciseXpFor(a.exerciseId, this.exercise, this.clockMin)') &&
    b2.includes('this.gainSkillXp(def.skill, xp)') &&
    b2.includes('this.fatigue = Math.max(0, this.fatigue - EXERCISE.fatiguePerSet)') &&
    b2.includes('addSetStrain(this.exercise, def.muscle, this.clockMin)') &&
    b2.includes('delete this.exercise.progress[a.exerciseId]')
  );
})(), '');
check('scene: create() resets exercise state for a fresh run', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.exercise = freshExerciseState();');
})(), '');
check('scene: collectSaveData persists exercise (strain + progress)', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 6000);
  return body.includes('strain: { ...this.exercise.strain }') && body.includes('progress: { ...this.exercise.progress }');
})(), '');
check('scene: applySaveData restores exercise via exerciseFromSave', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.exercise = exerciseFromSave(r.exercise);');
})(), '');
check('scene: sore arms/legs lower effective Strength in weaponStats', (() => {
  const i = scene.indexOf('private weaponStats');
  const body = scene.slice(i, i + 800);
  return body.includes("effectiveSkillLevel(skillLevel(this.character.skills, 'strength'), 'strength', this.exercise, this.clockMin)");
})(), '');
check('scene: sore core/full lower effective Fitness in run drain + idle regen', (() => {
  const i = scene.indexOf('private tickStats');
  // window 2600 -> 3200 (GĐ58): the sleep-quality restore block in the
  // sleeping branch pushed fitnessRegenMult past the old window; the
  // game code is unchanged (the line is still in tickStats).
  // window 3200 -> 3800 (GĐ63): the antidepressant sleep drain + the
  // sleeping-pill restore in the sleeping branch pushed
  // fitnessRegenMult to offset 3230; the game code is unchanged.
  const body = scene.slice(i, i + 3800);
  return (
    body.includes("effectiveSkillLevel(skillLevel(this.character.skills, 'fitness'), 'fitness', this.exercise, this.clockMin)") &&
    body.includes('fitnessFatigueMult(') &&
    body.includes('fitnessRegenMult(')
  );
})(), '');
check('scene: soreness slows movement (soreSpeedMult in the speed chain)', scene.includes('speed *= soreSpeedMult(this.exercise, this.clockMin);'), '');
check('scene: exercise panel closes with every other overlay + is laid out on zoom change', scene.includes('this.closeExercisePanel();') && scene.includes('if (this.exercisePanel) this.exercisePanel.setPosition(tl.x, tl.y).setScale(inv);'), '');

console.log(`\n${fail === 0 ? 'ALL EXERCISE CHECKS PASSED' : `${fail} EXERCISE CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
