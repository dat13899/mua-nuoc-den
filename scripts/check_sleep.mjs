// GĐ58 sleep-quality self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the sleep-spot table (B42 numbers),
// the spot classification, the sore-neck roll + rough-night counter,
// the medical soreness hook, the fatigue/heal math, the scene wiring
// (trySleep / wakeUp / tickStats / tickMedical / sleep pill / save)
// and the save round-trip.
// Run: node scripts/check_sleep.mjs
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

const out = join(tmpdir(), 'sleep-bundle.mjs');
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
  SLEEP_SPOTS,
  classifySleepSpot,
  soreChanceFor,
  rollWakeSore,
  roughNightsAfterWake,
  sleepFromSave,
  SLEEP,
  freshMedical,
  addSoreness,
  recomputePain,
  statusLines,
  makeItem,
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- spot table (B42 numbers) -------------------------------------------------
check(
  'table: restore order goodBed (1.2) > bed (1) > floor = ground (0.7, B42 ×0.7)',
  approx(SLEEP_SPOTS.goodBed.restoreMult, 1.2) &&
    approx(SLEEP_SPOTS.bed.restoreMult, 1) &&
    approx(SLEEP_SPOTS.floor.restoreMult, 0.7) &&
    approx(SLEEP_SPOTS.ground.restoreMult, 0.7),
  JSON.stringify(SLEEP_SPOTS),
);
check(
  'table: heal order goodBed (1.2) > bed (1) > floor (0.7) > ground (0.6, outdoors is worse)',
  approx(SLEEP_SPOTS.goodBed.healMult, 1.2) &&
    approx(SLEEP_SPOTS.bed.healMult, 1) &&
    approx(SLEEP_SPOTS.floor.healMult, 0.7) &&
    approx(SLEEP_SPOTS.ground.healMult, 0.6),
  JSON.stringify(SLEEP_SPOTS),
);
check(
  'table: sore chance 0 on beds, 25% floor, 35% ground; sore pain 15 for 6 game-hours',
  SLEEP_SPOTS.goodBed.soreChance === 0 &&
    SLEEP_SPOTS.bed.soreChance === 0 &&
    approx(SLEEP_SPOTS.floor.soreChance, 0.25) &&
    approx(SLEEP_SPOTS.ground.soreChance, 0.35) &&
    SLEEP_SPOTS.floor.sorePain === 15 &&
    SLEEP_SPOTS.ground.sorePain === 15 &&
    SLEEP_SPOTS.floor.soreHours === 6 &&
    SLEEP_SPOTS.ground.soreHours === 6,
  JSON.stringify(SLEEP_SPOTS),
);
check(
  'table: labels are Vietnamese and distinct',
  new Set(Object.values(SLEEP_SPOTS).map((s) => s.label)).size === 4 &&
    SLEEP_SPOTS.goodBed.label === 'Giường khách sạn' &&
    SLEEP_SPOTS.bed.label === 'Giường' &&
    SLEEP_SPOTS.floor.label === 'Sàn nhà' &&
    SLEEP_SPOTS.ground.label === 'Ngoài trời',
  JSON.stringify(Object.values(SLEEP_SPOTS).map((s) => s.label)),
);

// --- classification -----------------------------------------------------------
check(
  'classify: bed in a hotel = goodBed, any other bed = bed (Average)',
  classifySleepSpot({ nearBed: true, insideBuilding: true, hotelBed: true }) === 'goodBed' &&
    classifySleepSpot({ nearBed: true, insideBuilding: true, hotelBed: false }) === 'bed',
  '',
);
check(
  'classify: no bed indoors = floor, no bed outdoors = ground',
  classifySleepSpot({ nearBed: false, insideBuilding: true, hotelBed: false }) === 'floor' &&
    classifySleepSpot({ nearBed: false, insideBuilding: false, hotelBed: false }) === 'ground',
  '',
);
check(
  'classify: hotel flag alone (no bed) does not make a good bed',
  classifySleepSpot({ nearBed: false, insideBuilding: true, hotelBed: true }) === 'floor',
  '',
);

// --- sore chance + rough nights ------------------------------------------------
check(
  'sore chance: floor 25% fresh, +5% per rough night, capped at +15% (40% max)',
  approx(soreChanceFor('floor', 0), 0.25) &&
    approx(soreChanceFor('floor', 1), 0.3) &&
    approx(soreChanceFor('floor', 2), 0.35) &&
    approx(soreChanceFor('floor', 3), 0.4) &&
    approx(soreChanceFor('floor', 4), 0.4) &&
    approx(soreChanceFor('floor', 10), 0.4),
  `${soreChanceFor('floor', 0)} / ${soreChanceFor('floor', 3)} / ${soreChanceFor('floor', 10)}`,
);
check(
  'sore chance: ground 35% fresh, capped at 50%; beds stay 0 even after 10 rough nights',
  approx(soreChanceFor('ground', 0), 0.35) &&
    approx(soreChanceFor('ground', 10), 0.5) &&
    soreChanceFor('bed', 10) === 0 &&
    soreChanceFor('goodBed', 10) === 0,
  `${soreChanceFor('ground', 10)} / ${soreChanceFor('bed', 10)}`,
);
check(
  'sore chance: negative rough nights count as 0',
  approx(soreChanceFor('floor', -3), 0.25),
  soreChanceFor('floor', -3),
);
check(
  'roll: deterministic with a seeded rng (floor 25%: 0.24 sore, 0.26 not; bed never)',
  rollWakeSore('floor', 0, () => 0.24) === true &&
    rollWakeSore('floor', 0, () => 0.26) === false &&
    rollWakeSore('bed', 0, () => 0) === false &&
    rollWakeSore('ground', 0, () => 0.34) === true &&
    rollWakeSore('ground', 0, () => 0.36) === false,
  '',
);
check(
  'rough nights: floor/ground +1, a bed resets to 0',
  roughNightsAfterWake('floor', 0) === 1 &&
    roughNightsAfterWake('ground', 2) === 3 &&
    roughNightsAfterWake('bed', 3) === 0 &&
    roughNightsAfterWake('goodBed', 5) === 0,
  '',
);

// --- medical soreness -----------------------------------------------------------
check(
  'medical: fresh state has no soreness',
  (() => {
    const s = freshMedical();
    return s.sorePain === 0 && s.soreUntilMin === 0;
  })(),
  '',
);
check(
  'medical: addSoreness sets pain 15 for 6 game-hours; recomputePain adds it (no wounds)',
  (() => {
    const s = freshMedical();
    addSoreness(s, 1000, 15, 6);
    if (s.sorePain !== 15 || s.soreUntilMin !== 1360) return false;
    recomputePain(s, 1000);
    return s.pain === 15;
  })(),
  '',
);
check(
  'medical: soreness expires after its hours (pain back to 0, no wounds)',
  (() => {
    const s = freshMedical();
    addSoreness(s, 1000, 15, 6);
    recomputePain(s, 1360);
    return s.pain === 0;
  })(),
  '',
);
check(
  'medical: painkillers suppress soreness like any other pain',
  (() => {
    const s = freshMedical();
    addSoreness(s, 1000, 15, 6);
    s.painkillerUntilMin = 2000;
    recomputePain(s, 1100);
    return s.pain === 0;
  })(),
  '',
);
check(
  'medical: soreness stacks with wound pain, capped at 100',
  (() => {
    const s = freshMedical();
    s.wounds = [
      { id: 1, type: 'bite', part: 'torso', bandaged: true, stitched: false, disinfected: false, splinted: false, dirt: 0, infection: 0, heal: 0 },
    ];
    addSoreness(s, 1000, 15, 6);
    recomputePain(s, 1000);
    return s.pain === 50; // bite 35 + sore 15
  })(),
  '',
);
check(
  'medical: statusLines names the sore neck while it lasts (and not after)',
  (() => {
    const s = freshMedical();
    addSoreness(s, 1000, 15, 6);
    recomputePain(s, 1000);
    const lines = statusLines(s, 1000);
    const has = lines.some((l) => l.includes('Đau cổ'));
    const gone = statusLines(s, 2000).some((l) => l.includes('Đau cổ'));
    return has && !gone;
  })(),
  '',
);

// --- fatigue / heal math (a 4h nap = 240 game-min at SLEEP.restorePerMin) --------
check(
  'math: a 4h nap restores 60 fatigue on a bed, 72 on a good bed, 42 on the floor',
  approx(SLEEP.restorePerMin * 1 * 240, 60) &&
    approx(SLEEP.restorePerMin * SLEEP_SPOTS.goodBed.restoreMult * 240, 72) &&
    approx(SLEEP.restorePerMin * SLEEP_SPOTS.floor.restoreMult * 240, 42),
  `${SLEEP.restorePerMin}`,
);
check(
  'math: an 8h night from fatigue 0 reaches 100 on a bed, only 84 on the floor (wakes still tired)',
  approx(Math.min(100, SLEEP.restorePerMin * 1 * 480), 100) &&
    approx(Math.min(100, SLEEP.restorePerMin * 0.7 * 480), 84),
  '',
);

// --- scene wiring (source text) --------------------------------------------------
const trySleepIdx = scene.indexOf('private trySleep()');
check(
  'scene: trySleep classifies the spot (nearBed + hotel) and announces it',
  trySleepIdx >= 0 &&
    scene.slice(trySleepIdx, trySleepIdx + 3200).includes('classifySleepSpot') && // GĐ71: the sleeping-bag lines pushed the announcement past 2500
    scene.slice(trySleepIdx, trySleepIdx + 3200).includes('nearBedFurniture') &&
    scene.slice(trySleepIdx, trySleepIdx + 3200).includes("type === 'hotel'") &&
    scene.slice(trySleepIdx, trySleepIdx + 3200).includes('Ngủ trên'),
  trySleepIdx,
);
check(
  'scene: trySleep helper finds a bed within 2m in the current building',
  scene.includes('private nearBedFurniture()') &&
    scene.includes("f.kind === 'bed'") &&
    scene.includes('this.getInterior(this.currentBuilding)'),
  '',
);
const wakeIdx = scene.indexOf('private wakeUp(');
check(
  'scene: wakeUp rolls the sore neck only on natural wakes (fully rested / timer / alarm)',
  wakeIdx >= 0 &&
    scene.slice(wakeIdx, wakeIdx + 1500).includes('rollWakeSore') &&
    scene.slice(wakeIdx, wakeIdx + 1500).includes('addSoreness') &&
    scene.slice(wakeIdx, wakeIdx + 1500).includes('roughNightsAfterWake') &&
    // GĐ62: the natural-wake test moved from string-matching the reason
    // to an explicit `natural` flag (the alarm wake is natural too, so
    // its reason no longer matches either old string) — the call sites
    // pass true for fully-rested / timer / alarm wakes.
    scene.slice(wakeIdx, wakeIdx + 1500).includes('if (natural)') &&
    scene.includes("this.wakeUp('Đã ngủ đủ giấc', true)") &&
    scene.includes("this.wakeUp('Đã ngủ dậy', true)") &&
    (() => {
      const u = scene.indexOf('private updateSleepWake');
      const body = scene.slice(u, u + 900);
      return body.includes('Báo thức reo') && body.includes(', true);');
    })(),
  wakeIdx,
);
check(
  'scene: tickStats restores fatigue by the spot multiplier while asleep',
  scene.includes('SLEEP_SPOTS[this.sleepSpot].restoreMult') &&
    scene.includes('SLEEP.restorePerMin * restoreMult * gmin'),
  '',
);
check(
  'scene: tickMedical heals by the spot multiplier while asleep (wounds + regen)',
  scene.includes('sleepHealMult') &&
    scene.includes('SLEEP_SPOTS[this.sleepSpot].healMult') &&
    scene.includes('weightHealMult(this.weight.kg) * sleepHealMult'),
  '',
);
check(
  'scene: sleep overlay shows the spot label while asleep',
  scene.includes('Đang ngủ (${SLEEP_SPOTS[this.sleepSpot].label})'),
  '',
);
const sleepPillIdx = scene.indexOf("kind: 'sleepFloor'");
const exercisePillIdx = scene.indexOf("kind: 'exercise'");
check(
  'scene: floor/ground sleep pill exists (dist 998, beats the exercise pill at 999)',
  sleepPillIdx >= 0 &&
    scene.slice(sleepPillIdx, sleepPillIdx + 300).includes('Ngủ (sàn nhà)') &&
    scene.slice(sleepPillIdx, sleepPillIdx + 300).includes('Ngủ (ngoài trời)') &&
    scene.slice(sleepPillIdx, sleepPillIdx + 300).includes('dist: 998'),
  sleepPillIdx,
);
check(
  'scene: sleep pill is considered BEFORE the exercise pill and only when tired (canSleep)',
  sleepPillIdx >= 0 && exercisePillIdx >= 0 && sleepPillIdx < exercisePillIdx,
  `${sleepPillIdx} vs ${exercisePillIdx}`,
);
check(
  'scene: sleep pill is blocked in water / while driving / on a bike, like exercise',
  sleepPillIdx >= 0 &&
    scene.slice(sleepPillIdx - 1200, sleepPillIdx).includes('canSleep(this.fatigue)') &&
    scene.slice(sleepPillIdx - 1200, sleepPillIdx).includes('!this.driving') &&
    scene.slice(sleepPillIdx - 1200, sleepPillIdx).includes('!this.ridingBike') &&
    scene.slice(sleepPillIdx - 1200, sleepPillIdx).includes('pointInPoly(px, py, w.poly)'),
  '',
);
check(
  'scene: InteractKind has sleepFloor and E on it calls trySleep (same as bed)',
  scene.includes("| 'sleepFloor'") &&
    scene.includes("t.kind === 'bed' || t.kind === 'sleepFloor'"),
  '',
);
check(
  'scene: rough nights are saved and restored (old saves load at 0)',
  scene.includes('sleep: { roughNights: this.roughNights }') &&
    scene.includes('sleepFromSave(r.sleep).roughNights'),
  '',
);
check(
  'scene: fresh run resets the sleep spot + rough nights',
  scene.includes("this.sleepSpot = 'bed';") && scene.includes('this.roughNights = 0;'),
  '',
);
check(
  'save: RunSave has the optional sleep field + validator',
  saveSrc.includes('sleep?: SleepSave;') && saveSrc.includes('function isSleep('),
  '',
);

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
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0, sorePain: 0, soreUntilMin: 0 },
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
check(
  'save: a save WITH a sleep field validates (round-trip through write/read)',
  (() => {
    const s = sampleSave();
    s.run.sleep = { roughNights: 2 };
    if (validateSave(s) === null) return false;
    writeSave(s);
    const back = readSave();
    return back !== null && back.run.sleep?.roughNights === 2;
  })(),
  '',
);
check(
  'save: an old save WITHOUT a sleep field still validates (backward compatible)',
  validateSave(sampleSave()) !== null,
  '',
);
check(
  'save: a malformed sleep field is rejected (negative / fractional / wrong type)',
  (() => {
    const bad1 = sampleSave();
    bad1.run.sleep = { roughNights: -1 };
    const bad2 = sampleSave();
    bad2.run.sleep = { roughNights: 1.5 };
    const bad3 = sampleSave();
    bad3.run.sleep = 'nope';
    return validateSave(bad1) === null && validateSave(bad2) === null && validateSave(bad3) === null;
  })(),
  '',
);
check(
  'save: sleepFromSave sanitizes (undefined -> 0, negative -> 0, 2.7 -> 2, 3 -> 3)',
  sleepFromSave(undefined).roughNights === 0 &&
    sleepFromSave({ roughNights: -2 }).roughNights === 0 &&
    sleepFromSave({ roughNights: 2.7 }).roughNights === 2 &&
    sleepFromSave({ roughNights: 3 }).roughNights === 3,
  JSON.stringify(sleepFromSave({ roughNights: 2.7 })),
);

// --- summary ----------------------------------------------------------------------
console.log(`\n${total - fail}/${total} sleep asserts passed`);
if (fail > 0) {
  console.log('SOME SLEEP CHECKS FAILED');
  process.exit(1);
}
console.log('ALL SLEEP CHECKS PASSED');
unlinkSync(out);
