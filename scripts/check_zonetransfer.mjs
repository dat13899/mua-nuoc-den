// GĐ64 zone-transfer self-check (node, no browser): bundles the pure
// modules with esbuild and asserts that a district hop carries the
// whole character — mood, smoking withdrawal, blood, weight, meds,
// muscle strain, rough nights, press, interrupted-read progress,
// panic, body temp, wetness, radio, helicopter schedule + flight —
// instead of silently resetting them to fresh (the pre-GĐ64 bug:
// travelToZone only carried runSeed/clock/vitals/medical/skills/
// inventory/kills/booksRead/vhsWatched/milestones/extraction/
// challengeMode, and create() resets everything else on
// scene.restart()). Also asserts the per-district world state is
// still NOT carried (zones reset on visit by design) and that the
// erosion stage survives via the carried clock.
// Run: node scripts/check_zonetransfer.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'zonetransfer-bundle.mjs');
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
  collectTransferCharacter, restoreTransferCharacter, freshTransferCharacter,
  withdrawalStressPerMin, strainAt, isBetaActive, isSleepPillActive, isAntidepActive,
  createFlight, updateFlight, erosionStage, clockParts,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const ztSrc = readFileSync('src/zonetransfer.ts', 'utf8');

// --- the brief's scenario: a full character, mid-run -------------------------
// Clock 5000 game-min (day 4, ~11:20). Smoker 5h smoke-free (past the
// 2h withdrawal delay), blood 65%, 110 kg, beta-blocker + sleeping
// pill + antidepressant all active, arms strained 70, 3 rough nights,
// newspaper + 1 magazine read, reads half-finished, panic 40,
// body temp 36.5, wet 60%, radio on 25 min into its battery, heli
// event 2 scheduled with a flight already circling the player.
const NOW = 5000;
const flight = createFlight(
  { x: -500, y: -500 },
  { x: 100, y: 100 },
  { minX: -1000, minY: -1000, maxX: 1000, maxY: 1000 },
  60,
  1,
);
// Fly it into the circle phase so the round-trip covers a mid-flight state.
for (let i = 0; i < 200 && flight.phase !== 'circle'; i++) updateFlight(flight, 5, 100, 100);

const full = {
  mood: { boredom: 50, unhappiness: 60, stress: 70, discomfort: 80 },
  smoking: { lastSmokeMin: NOW - 300, smoked: 12 },
  blood: { level: 65 },
  weight: { kg: 110, kcalToday: 1800, lastDay: 5 },
  meds: {
    betaUntilMin: NOW + 30,
    betaDoses: 2,
    sleepPillUntilMin: NOW + 120,
    antidepActiveFromMin: NOW - 60,
    antidepUntilMin: NOW + 600,
  },
  exercise: { strain: { arms: { value: 70, atMin: NOW - 120 } }, progress: { pushups: 0.5 } },
  roughNights: 3,
  press: {
    newspaperRead: true,
    magazinesRead: { cooking: true },
    progress: { newspaper: 0.5 },
    alarmHour: 6,
  },
  readProgress: { cooking_vol1: 0.5 },
  vhsProgress: { cooking: 0.5 },
  panic: 40,
  bodyTemp: 36.5,
  wetness: 0.6,
  radioOn: true,
  radioMin: 25,
  heliNextMin: NOW + 5000,
  heliNextIndex: 2,
  heliWarned: true,
  heliFlight: flight,
};

// --- 1. collect -> restore round-trips the whole slice identically ----------
const payload = collectTransferCharacter(full);
const restored = restoreTransferCharacter(payload);
check('mood survives (50/60/70/80)', eq(restored.mood, full.mood), JSON.stringify(restored.mood));
check('smoking survives (5h smoke-free, 12 smoked)', eq(restored.smoking, full.smoking), JSON.stringify(restored.smoking));
check('blood survives (65%)', eq(restored.blood, full.blood), JSON.stringify(restored.blood));
check('weight survives (110 kg, 1800 kcal, day 5)', eq(restored.weight, full.weight), JSON.stringify(restored.weight));
check('meds survive (beta 2 doses + sleep pill + antidep)', eq(restored.meds, full.meds), JSON.stringify(restored.meds));
check('exercise survives (arms strain 70 + pushups 50%)', eq(restored.exercise, full.exercise), JSON.stringify(restored.exercise));
check('rough nights survive (3)', restored.roughNights === 3, restored.roughNights);
check('press survives (paper + magazine + alarm 06:00)', eq(restored.press, full.press), JSON.stringify(restored.press));
check('book read progress survives (50%)', eq(restored.readProgress, full.readProgress), JSON.stringify(restored.readProgress));
check('VHS watch progress survives (50%)', eq(restored.vhsProgress, full.vhsProgress), JSON.stringify(restored.vhsProgress));
check('panic survives (40)', restored.panic === 40, restored.panic);
check('body temp survives (36.5)', restored.bodyTemp === 36.5, restored.bodyTemp);
check('wetness survives (0.6)', restored.wetness === 0.6, restored.wetness);
check('radio survives (on, 25 min into battery)', restored.radioOn === true && restored.radioMin === 25, `${restored.radioOn}/${restored.radioMin}`);
check('heli schedule survives (event 2, warned)', restored.heliNextMin === NOW + 5000 && restored.heliNextIndex === 2 && restored.heliWarned === true, `${restored.heliNextMin}/${restored.heliNextIndex}/${restored.heliWarned}`);
check('heli flight survives mid-circle', eq(restored.heliFlight, flight), JSON.stringify(restored.heliFlight));
check('no flight stays null', restoreTransferCharacter({ ...payload, heliFlight: null }).heliFlight === null);

// --- 2. the carried state still WORKS after the hop (+15 min travel) ---------
const ARRIVAL = NOW + 15;
check('withdrawal keeps ticking after the hop (5h15m smoke-free)', withdrawalStressPerMin(restored.smoking.lastSmokeMin, ARRIVAL) > 0, withdrawalStressPerMin(restored.smoking.lastSmokeMin, ARRIVAL));
check('muscle strain keeps decaying from the same clock', approx(strainAt(restored.exercise, 'arms', ARRIVAL), strainAt(full.exercise, 'arms', ARRIVAL)), strainAt(restored.exercise, 'arms', ARRIVAL));
check('beta-blocker still active on arrival', isBetaActive(restored.meds, ARRIVAL) === true);
check('sleeping pill still active on arrival', isSleepPillActive(restored.meds, ARRIVAL) === true);
check('antidepressant still active on arrival', isAntidepActive(restored.meds, ARRIVAL) === true);

// --- 3. collect deep-copies (mutating the live state after collect must not leak into the payload)
const snap = JSON.stringify(payload);
full.mood.boredom = 0;
full.exercise.strain.arms.value = 0;
full.press.magazinesRead.cooking = false;
full.weight.kg = 80;
check('payload is a deep copy (live mutation does not leak)', JSON.stringify(payload) === snap);

// --- 4. restore sanitizes garbage (same validators as the save loader) ------
const dirty = restoreTransferCharacter({
  mood: { boredom: 999, unhappiness: -5, stress: 'high', discomfort: NaN },
  smoking: { lastSmokeMin: -10, smoked: -3 },
  blood: { level: 150 },
  weight: { kg: 999, kcalToday: -50, lastDay: 0 },
  meds: { betaUntilMin: -5, betaDoses: 99, sleepPillUntilMin: 'x', antidepActiveFromMin: null, antidepUntilMin: undefined },
  exercise: { strain: { arms: { value: 500, atMin: -1 }, bogus: { value: 10, atMin: 1 } }, progress: { pushups: 2, squats: 0 } },
  roughNights: -2,
  press: { newspaperRead: 'yes', magazinesRead: { cooking: 'yes' }, progress: { newspaper: 2 }, alarmHour: 99 },
  readProgress: { cooking_vol1: 2 },
  vhsProgress: { cooking: -1 },
  panic: 'high',
  bodyTemp: NaN,
  wetness: 5,
  radioOn: 'yes',
  radioMin: -1,
  heliNextMin: -100,
  heliNextIndex: -2,
  heliWarned: 'yes',
  heliFlight: { phase: 'bogus' },
});
check('mood clamps (999/-5/non-number -> 100/0/0/0)', eq(dirty.mood, { boredom: 100, unhappiness: 0, stress: 0, discomfort: 0 }), JSON.stringify(dirty.mood));
check('smoking clamps (negative last smoke/smoked -> 0)', eq(dirty.smoking, { lastSmokeMin: 0, smoked: 0 }), JSON.stringify(dirty.smoking));
check('blood clamps (150 -> 100)', dirty.blood.level === 100, dirty.blood.level);
check('weight clamps (999 kg -> 140, bad kcal/day dropped)', eq(dirty.weight, { kg: 140, kcalToday: 0, lastDay: 1 }), JSON.stringify(dirty.weight));
check('meds sanitize (beta 99 doses -> 4, bad fields -> 0)', eq(dirty.meds, { betaUntilMin: 0, betaDoses: 4, sleepPillUntilMin: 0, antidepActiveFromMin: 0, antidepUntilMin: 0 }), JSON.stringify(dirty.meds));
check('exercise sanitize (strain clamps, bogus group + bad progress dropped)', eq(dirty.exercise, { strain: { arms: { value: 100, atMin: 0 } }, progress: {} }), JSON.stringify(dirty.exercise));
check('rough nights sanitize (-2 -> 0)', dirty.roughNights === 0, dirty.roughNights);
check('press sanitize (bad flags/progress/alarm dropped)', eq(dirty.press, { newspaperRead: false, magazinesRead: {}, progress: { newspaper: 1 }, alarmHour: null }), JSON.stringify(dirty.press));
check('read progress clamps (2 -> 1)', dirty.readProgress.cooking_vol1 === 1, dirty.readProgress.cooking_vol1);
check('VHS progress clamps (-1 -> 0)', dirty.vhsProgress.cooking === 0, dirty.vhsProgress.cooking);
check('panic/wetness/radio sanitize', dirty.panic === 0 && dirty.bodyTemp === 37 && dirty.wetness === 1 && dirty.radioOn === false && dirty.radioMin === 0, `${dirty.panic}/${dirty.bodyTemp}/${dirty.wetness}/${dirty.radioOn}/${dirty.radioMin}`);
check('heli sanitize (bad schedule/flight -> due now, index 0, no flight)', dirty.heliNextMin === 0 && dirty.heliNextIndex === 0 && dirty.heliWarned === false && dirty.heliFlight === null, `${dirty.heliNextMin}/${dirty.heliNextIndex}/${dirty.heliFlight}`);
check('non-object payload restores fresh', eq(restoreTransferCharacter(null), freshTransferCharacter()) && eq(restoreTransferCharacter('nope'), freshTransferCharacter()));

// --- 5. MapScene wiring: travelToZone carries it, applyZoneTransfer restores it
const travelStart = scene.indexOf("this.registry.set('zoneTransfer'");
const travelEnd = scene.indexOf("this.registry.set('zoneMapOverride'", travelStart);
const travel = scene.slice(travelStart, travelEnd);
check('travelToZone builds the character slice', travel.includes('character: collectTransferCharacter({'), travel.slice(0, 200));
for (const field of ['mood: this.mood', 'smoking: this.smoking', 'blood: this.blood', 'weight: this.weight', 'meds: this.meds', 'alcohol: this.alcohol', 'exercise: this.exercise', 'roughNights: this.roughNights', 'newspaperRead: this.newspaperRead', 'magazinesRead:', 'readProgress: { ...this.readProgress }', 'vhsProgress: { ...this.vhsProgress }', 'panic: this.panic', 'bodyTemp: this.bodyTemp', 'wetness: this.wetness', 'radioOn: this.radioOn', 'radioMin: this.radioMin', 'heliNextMin: this.heliNextMin', 'heliNextIndex: this.heliNextIndex', 'heliWarned: this.heliWarned', 'heliFlight: this.heliFlight']) {
  check(`travelToZone carries ${field.split(':')[0]}`, travel.includes(field), field);
}
for (const field of ['medical:', 'skills:', 'inv:', 'booksRead:', 'vhsWatched:', 'kills: this.kills', 'milestones:', 'extraction:', 'challengeMode: this.challengeMode']) {
  check(`travelToZone still carries ${field.split(':')[0]} (pre-GĐ64)`, travel.includes(field), field);
}
// Per-district world state must NOT ride along (zones reset on visit).
for (const key of ['zombies:', 'hordes:', 'cars:', 'containerLoot', 'barricades', 'colony', 'npcs', 'generators', 'corpses:', 'traps:', 'campfires:']) {
  check(`transfer payload has no ${key} (world state stays in its district)`, !travel.includes(key), key);
}

const applyStart = scene.indexOf('private applyZoneTransfer()');
const applyEnd = scene.indexOf('// --- GĐ37', applyStart);
const apply = scene.slice(applyStart, applyEnd);
check('applyZoneTransfer restores via the sanitizer', apply.includes('restoreTransferCharacter(tr.character)'));
for (const line of ['this.mood = ch.mood', 'this.smoking = ch.smoking', 'this.blood = ch.blood', 'this.weight = ch.weight', 'this.meds = ch.meds', 'this.alcohol = ch.alcohol', 'this.exercise = ch.exercise', 'this.roughNights = ch.roughNights', 'this.newspaperRead = ch.press.newspaperRead', 'this.magazinesRead = { ...ch.press.magazinesRead }', 'this.pressProgress = { ...ch.press.progress }', 'this.alarmHour = ch.press.alarmHour', 'this.readProgress = { ...ch.readProgress }', 'this.vhsProgress = { ...ch.vhsProgress }', 'this.panic = ch.panic', 'this.bodyTemp = ch.bodyTemp', 'this.wetness = ch.wetness', 'this.radioOn = ch.radioOn', 'this.radioMin = ch.radioMin', 'this.heliNextMin = ch.heliNextMin', 'this.heliNextIndex = ch.heliNextIndex', 'this.heliWarned = ch.heliWarned', 'this.heliFlight = ch.heliFlight']) {
  check(`applyZoneTransfer restores ${line.split(' = ')[0]}`, apply.includes(line), line);
}
check('flight bounds re-anchored to the new district', apply.includes('bounds: { ...this.mapBBox }'));
check('carry capacity recomputed from the restored weight', apply.includes('effectiveLevelWithWeight(skillLevel(this.character.skills, \'strength\'), \'strength\', this.weight.kg)'));

// --- 6. erosion survives via the carried clock (pure function of the day) ---
check('erosion stage derives from the carried clock day', scene.includes('erosionStage(clockParts(this.clockMin).day)'));
check('erosion stage is unchanged by a +15 min hop inside the same day', erosionStage(clockParts(NOW).day) === erosionStage(clockParts(NOW + 15).day) && erosionStage(clockParts(NOW).day) === erosionStage(4), `${erosionStage(clockParts(NOW).day)} vs ${erosionStage(clockParts(NOW + 15).day)}`);
check('audit documents the not-carried world state', ztSrc.includes('NOT CARRIED, BY DESIGN') && ztSrc.includes('colony') && ztSrc.includes('NPCs'));

console.log(`\n${total - fail}/${total} zonetransfer asserts passed`);
if (fail > 0) {
  console.log('ZONE TRANSFER CHECKS FAILED');
  process.exit(1);
}
console.log('ALL ZONETRANSFER CHECKS PASSED');
try { unlinkSync(out); } catch { /* ignore */ }
