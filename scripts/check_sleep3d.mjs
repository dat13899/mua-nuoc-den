// Ngủ sâu 3D (loop7-sleep) — giường vs sàn vs ghế xe, giấc ngắn,
// ngủ sâu khi mệt cao, rượu làm giấc kém, ác mộng, bị đánh thức bởi
// tiếng đập cửa, ngủ trong xe, đồng hồ báo thức loot được, save/load.
// Pure-logic self-check (node, no browser): bundles the pure logic
// in src/renderer3d/sleep3d.ts with esbuild (+ loot3d.ts for the
// alarm-clock loot rate) and asserts scene wiring in main3d.ts.
// Run: node scripts/check_sleep3d.mjs
// Fail-on-old: FAILS on master 2fedc46 (no sleep3d.ts, trySleep is
// a flat +4h / -75 fatigue / +25 HP with no spot, nightmare, woken,
// vehicle or alarm logic at all).
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { buildSyncCached } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'sleep3d-bundle.mjs');
buildSync({
  entryPoints: ['src/renderer3d/sleep3d.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);
const lootOut = __checkJoin(__checkTmpdir(), 'sleep3d-loot-bundle.mjs');
buildSyncCached({
  entryPoints: ['src/renderer3d/loot3d.ts'],
  bundle: true,
  format: 'esm',
  outfile: lootOut,
  logLevel: 'silent',
});
const L = await import(__checkFileURL(lootOut).href);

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
  SLEEP_SPOT3D,
  SLEEP_HOURS_3D,
  NIGHTMARE3D,
  nightmareChance3D,
  sleepRestoreFor3D,
  rollWokenHour3D,
  resolveSleep3D,
  freshSleepSave3D,
  sleepSaveFromSave,
} = M;
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const sleepSrc = readFileSync('src/renderer3d/sleep3d.ts', 'utf8'); // S8: sleep save fragment lives here
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const keybindSrc = readFileSync('src/renderer3d/keybind3d.ts', 'utf8'); // UI đợt 7: phím Ngủ qua keymap (mặc định KeyZ)
const checkAllSrc = readFileSync('scripts/check_all.mjs', 'utf8');
const indexSrc = readFileSync('index.html', 'utf8');

// Deterministic rand (LCG) for distribution checks.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const baseCtx = (over = {}) => ({
  spot: 'bed', plannedHours: 8, startAbsMin: 1380, // 23:00 ngày 0
  fatigue: 50, drunk: false, knox: false, bleeding: false,
  infectedWound: false, heardBangRecently: false, zombiesNear: 0,
  alarmHour: null, roughNights: 0, ...over,
});
// rng luôn > mọi tỉ lệ ác mộng/bị đánh thức/đau cổ (giấc trọn).
const calm = () => 0.99;
// rng luôn < mọi tỉ lệ (ác mộng/bị đánh thức/đau cổ đều trúng).
const doomed = () => 0.01;

// --- 1. Spot table: giường vs sàn vs ghế xe (đêm đủ 8h) -------------------
check('bed 8h restores 100 fatigue', SLEEP_SPOT3D.bed.fatigue8h === 100, SLEEP_SPOT3D.bed.fatigue8h);
check('bed 8h restores 35 HP', SLEEP_SPOT3D.bed.hp8h === 35, SLEEP_SPOT3D.bed.hp8h);
check('floor 8h restores only 60 fatigue (worse than bed)', SLEEP_SPOT3D.floor.fatigue8h === 60, SLEEP_SPOT3D.floor.fatigue8h);
check('floor 8h restores only 15 HP', SLEEP_SPOT3D.floor.hp8h === 15, SLEEP_SPOT3D.floor.hp8h);
check('vehicle 8h restores 70% of bed (70 fatigue)', SLEEP_SPOT3D.vehicle.fatigue8h === 70, SLEEP_SPOT3D.vehicle.fatigue8h);
check('vehicle 8h restores less HP than floor (25)', SLEEP_SPOT3D.vehicle.hp8h === 25, SLEEP_SPOT3D.vehicle.hp8h);
check('goodBed (hotel) 8h restores 100 fatigue / 40 HP', SLEEP_SPOT3D.goodBed.fatigue8h === 100 && SLEEP_SPOT3D.goodBed.hp8h === 40, `${SLEEP_SPOT3D.goodBed.fatigue8h}/${SLEEP_SPOT3D.goodBed.hp8h}`);
check('floor sore chance 25%, bed 0%', SLEEP_SPOT3D.floor.soreChance === 0.25 && SLEEP_SPOT3D.bed.soreChance === 0, `${SLEEP_SPOT3D.floor.soreChance}/${SLEEP_SPOT3D.bed.soreChance}`);
check('sleep hours offered are 4/6/8', JSON.stringify(SLEEP_HOURS_3D) === JSON.stringify([4, 6, 8]), JSON.stringify(SLEEP_HOURS_3D));

// --- 2. Short sleep scales with hours ---------------------------------------
{
  // fatigue 50/79: dưới ngưỡng ngủ sâu (80) nên không nhân 1.15.
  const r4 = sleepRestoreFor3D('bed', 4, 50, false);
  check('bed 4h restores half the 8h fatigue (50)', r4.fatigueRestore === 50, r4.fatigueRestore);
  check('bed 4h restores half the 8h HP (17.5)', r4.hpRestore === 17.5, r4.hpRestore);
  const r6 = sleepRestoreFor3D('bed', 6, 79, false);
  check('bed 6h restores 75 fatigue', r6.fatigueRestore === 75, r6.fatigueRestore);
  const rFloor = sleepRestoreFor3D('floor', 8, 79, false);
  check('floor 8h never restores more fatigue than the player has', sleepRestoreFor3D('floor', 8, 30, false).fatigueRestore === 30, 'not capped');
  check('restore never exceeds current fatigue', rFloor.fatigueRestore === 60, rFloor.fatigueRestore);
}

// --- 3. Deep sleep (fatigue >= 80) + drunk -----------------------------------
{
  const deep = sleepRestoreFor3D('bed', 8, 90, false);
  check('fatigue >= 80 sleeps deep (x1.15 restore)', deep.deepSleep && Math.abs(deep.qualityMult - 1.15) < 1e-9, `${deep.deepSleep}/${deep.qualityMult}`);
  const rested = sleepRestoreFor3D('bed', 8, 50, false);
  check('fatigue 50 is not deep sleep (x1.0)', !rested.deepSleep && rested.qualityMult === 1, `${rested.deepSleep}/${rested.qualityMult}`);
  const drunk = sleepRestoreFor3D('bed', 8, 79, true);
  check('drunk sleep restores x0.75', Math.abs(drunk.qualityMult - 0.75) < 1e-9 && drunk.fatigueRestore === 75, `${drunk.qualityMult}/${drunk.fatigueRestore}`);
  const deepDrunk = sleepRestoreFor3D('bed', 8, 90, true);
  check('deep + drunk combine (1.15 x 0.75)', Math.abs(deepDrunk.qualityMult - 1.15 * 0.75) < 1e-9, deepDrunk.qualityMult);
}

// --- 4. Nightmare chance (panic thật đợt 15 + các proxy cũ) ------------
check('no risk factors -> 0 nightmare chance', nightmareChance3D({ knox: false, bleeding: false, infectedWound: false, fatigue: 10, heardBangRecently: false }) === 0, 'nonzero');
check('knox alone -> 25% nightmare', nightmareChance3D({ knox: true, bleeding: false, infectedWound: false, fatigue: 10, heardBangRecently: false }) === NIGHTMARE3D.knox, 'not 0.25');
check('bleeding wound -> +15%', nightmareChance3D({ knox: false, bleeding: true, infectedWound: false, fatigue: 10, heardBangRecently: false }) === 0.15, 'not 0.15');
check('fatigue >= 90 -> +10%', nightmareChance3D({ knox: false, bleeding: false, infectedWound: false, fatigue: 95, heardBangRecently: false }) === 0.1, 'not 0.1');
check('heard bang recently -> +15%', nightmareChance3D({ knox: false, bleeding: false, infectedWound: false, fatigue: 10, heardBangRecently: true }) === 0.15, 'not 0.15');
// Đợt 15 — panic thật: panic 100 một mình +30%, panic 50 +15%;
// trần nâng 40% -> 50% để panic còn thấy được khi proxy đã đầy.
check('panic 100 alone -> +30% nightmare', nightmareChance3D({ knox: false, bleeding: false, infectedWound: false, fatigue: 10, heardBangRecently: false, panic: 100 }) === 0.3, 'not 0.3');
check('panic 50 -> +15% nightmare', nightmareChance3D({ knox: false, bleeding: false, infectedWound: false, fatigue: 10, heardBangRecently: false, panic: 50 }) === 0.15, 'not 0.15');
check('nightmare chance caps at 50%', nightmareChance3D({ knox: true, bleeding: true, infectedWound: true, fatigue: 99, heardBangRecently: true, panic: 100 }) === NIGHTMARE3D.cap && NIGHTMARE3D.cap === 0.5, 'not capped');

// --- 5. Nightmare outcome: wake at half, fatigue restore halved ------------
{
  const r = resolveSleep3D(baseCtx({ knox: true }), doomed);
  check('nightmare wakes at half the planned hours (8h -> 4h)', r.nightmare && r.sleptHours === 4, `${r.nightmare}/${r.sleptHours}`);
  check('nightmare halves fatigue restore (50 -> 25 for 4h)', r.fatigueRestore === 25, r.fatigueRestore);
  check('nightmare keeps proportional HP restore (17.5 for 4h)', r.hpRestore === 17.5, r.hpRestore);
  const r6 = resolveSleep3D(baseCtx({ plannedHours: 6, knox: true }), doomed);
  check('nightmare on a 6h sleep wakes at 3h', r6.nightmare && r6.sleptHours === 3, `${r6.nightmare}/${r6.sleptHours}`);
  const ok = resolveSleep3D(baseCtx(), calm);
  check('calm night sleeps the full 8h, no nightmare', !ok.nightmare && ok.sleptHours === 8 && ok.sleptMinutes === 480, `${ok.nightmare}/${ok.sleptHours}`);
}

// --- 6. Woken by banging: no zombies -> never; more zombies -> sooner -------
check('no zombies nearby -> never woken', rollWokenHour3D(8, 0, doomed) === null, 'woken with 0 zombies');
{
  const rand = lcg(1234);
  let woke = 0;
  for (let i = 0; i < 1000; i++) if (rollWokenHour3D(8, 5, rand) !== null) woke++;
  check('5 zombies nearby wake you most 8h nights (>70%)', woke / 1000 > 0.7, woke / 1000);
}
{
  const rand = lcg(99);
  let woke = 0;
  for (let i = 0; i < 1000; i++) if (rollWokenHour3D(8, 1, rand) !== null) woke++;
  check('1 zombie nearby wakes you sometimes (30-80% over 8h)', woke / 1000 > 0.3 && woke / 1000 < 0.8, woke / 1000);
}
{
  const r = resolveSleep3D(baseCtx({ zombiesNear: 3 }), () => 0.05);
  check('woken night sleeps fewer hours than planned', r.woken && r.sleptHours < 8 && r.wokenHour === r.sleptHours, `${r.woken}/${r.sleptHours}`);
  const r2 = resolveSleep3D(baseCtx({ zombiesNear: 3 }), calm);
  check('calm rng with zombies nearby still sleeps full night', !r2.woken && r2.sleptHours === 8, `${r2.woken}/${r2.sleptHours}`);
}
{
  // Bang at hour 2 beats a nightmare at hour 4 (external event wins).
  let calls = 0;
  const seq = () => [0.01, 0.99, 0.01][calls++ % 3]; // nightmare hits, woken hour 1 misses, hour 2 hits
  const r = resolveSleep3D(baseCtx({ knox: true, zombiesNear: 1 }), seq);
  check('bang in hour 2 beats nightmare at hour 4', r.woken && !r.nightmare && r.sleptHours === 2, `${r.woken}/${r.nightmare}/${r.sleptHours}`);
}

// --- 7. Alarm clock: caps the night, rings only on a full sleep -------------
{
  const r = resolveSleep3D(baseCtx({ startAbsMin: 1380, alarmHour: 4 }), calm); // 23:00 -> 04:00 = 5h
  check('alarm 04:00 from 23:00 caps sleep at 5h', r.sleptHours === 5 && r.alarmRang, `${r.sleptHours}/${r.alarmRang}`);
  const r2 = resolveSleep3D(baseCtx({ startAbsMin: 1380, alarmHour: 7 }), calm); // 23:00 -> 07:00 = 8h = planned
  check('alarm 07:00 from 23:00 rings after the full 8h', r2.sleptHours === 8 && r2.alarmRang, `${r2.sleptHours}/${r2.alarmRang}`);
  const r3 = resolveSleep3D(baseCtx({ startAbsMin: 1380, alarmHour: 7, plannedHours: 4 }), calm);
  check('alarm after the planned wake does not ring (4h sleep, alarm 07:00)', r3.sleptHours === 4 && !r3.alarmRang, `${r3.sleptHours}/${r3.alarmRang}`);
  const r4 = resolveSleep3D(baseCtx({ startAbsMin: 1380, alarmHour: 7, knox: true }), doomed);
  check('nightmare before the alarm means the alarm never rings', r4.nightmare && !r4.alarmRang, `${r4.nightmare}/${r4.alarmRang}`);
  const r5 = resolveSleep3D(baseCtx({ startAbsMin: 60, alarmHour: 4 }), calm); // 01:00 -> 04:00 = 3h (min sleep)
  check('alarm exactly 3h away still rings after 3h (min sleep)', r5.sleptHours === 3 && r5.alarmRang, `${r5.sleptHours}/${r5.alarmRang}`);
}

// --- 8. Sore neck + rough nights (GĐ58 numbers, floor/vehicle are rough) -----
{
  const rand = lcg(7);
  let sore = 0;
  for (let i = 0; i < 1000; i++) {
    const r = resolveSleep3D(baseCtx({ spot: 'floor' }), rand);
    if (r.sore) sore++;
  }
  check('floor sleep is sore ~25% of nights', sore / 1000 > 0.15 && sore / 1000 < 0.35, sore / 1000);
  const bed = resolveSleep3D(baseCtx({ spot: 'bed' }), doomed);
  check('bed sleep is never sore', !bed.sore, 'sore on a bed');
  const rough = resolveSleep3D(baseCtx({ spot: 'floor', roughNights: 2 }), calm);
  check('floor night adds a rough night (2 -> 3)', rough.roughNightsAfter === 3, rough.roughNightsAfter);
  const good = resolveSleep3D(baseCtx({ spot: 'bed', roughNights: 2 }), calm);
  check('bed night resets rough nights (2 -> 0)', good.roughNightsAfter === 0, good.roughNightsAfter);
  const veh = resolveSleep3D(baseCtx({ spot: 'vehicle', roughNights: 1 }), calm);
  check('vehicle night counts as rough (1 -> 2)', veh.roughNightsAfter === 2, veh.roughNightsAfter);
}

// --- 9. Save round-trip (old saves have no `sleep` field) --------------------
check('fresh sleep save is all-default', JSON.stringify(freshSleepSave3D()) === JSON.stringify({ roughNights: 0, drunkAtAbsMin: null, alarmHour: null, carNights: 0 }), JSON.stringify(freshSleepSave3D()));
check('missing save field loads fresh', sleepSaveFromSave(undefined).roughNights === 0 && sleepSaveFromSave(undefined).alarmHour === null, 'not fresh');
{
  const s = sleepSaveFromSave({ roughNights: 3, drunkAtAbsMin: 12345, alarmHour: 7 });
  check('valid save survives sanitize', s.roughNights === 3 && s.drunkAtAbsMin === 12345 && s.alarmHour === 7, JSON.stringify(s));
  const bad = sleepSaveFromSave({ roughNights: -2, drunkAtAbsMin: 'no', alarmHour: 23 });
  check('junk save sanitizes to fresh (negative nights, bad drunk mark, alarm 23:00)', bad.roughNights === 0 && bad.drunkAtAbsMin === null && bad.alarmHour === null, JSON.stringify(bad));
  const bad2 = sleepSaveFromSave({ roughNights: 1.9, drunkAtAbsMin: 100, alarmHour: 3 });
  check('alarm 03:00 is out of range (04-10 only) -> null', bad2.alarmHour === null && bad2.roughNights === 1, JSON.stringify(bad2));
}

// --- 10. Alarm clock loot: shelf/desk/counter (bedside tables) ---------------
{
  const rand = lcg(2026);
  let found = 0;
  const N = 4000;
  for (let i = 0; i < N; i++) {
    const loot = L.rollContainerLoot('shelf', false, rand);
    if (loot.some((s) => s.id === 'alarm_clock')) found++;
  }
  check('alarm clock turns up on shelves/desks (~8% of containers)', found / N > 0.03 && found / N < 0.2, found / N);
  const rand2 = lcg(555);
  let foundFridge = 0;
  for (let i = 0; i < 2000; i++) {
    const loot = L.rollContainerLoot('fridge', false, rand2);
    if (loot.some((s) => s.id === 'alarm_clock')) foundFridge++;
  }
  check('alarm clock is NOT fridge loot (bedside tables only)', foundFridge === 0, foundFridge);
}
check('loot3d rolls alarm_clock on shelf/desk/counter', /alarm_clock/.test(lootSrc), 'no alarm_clock in loot3d');

// --- 11. Scene wiring (source greps) ------------------------------------------
check('main3d imports sleep3d', /from '\.\/sleep3d'/.test(mainSrc), 'no sleep3d import');
check('main3d has a sleep modal opener (no direct trySleep on [Z])', /openSleepModal\(\)/.test(mainSrc) && /kb\(\)\.sleep.*openSleepModal|openSleepModal.*kb\(\)\.sleep/.test(mainSrc) && /sleep: 'KeyZ'/.test(keybindSrc), 'no openSleepModal via kb().sleep (default KeyZ)');
check('main3d sleep modal offers 4/6/8 hours', /SLEEP_HOURS_3D/.test(mainSrc), 'no SLEEP_HOURS_3D use');
check('main3d resolves sleep through resolveSleep3D', /resolveSleep3D\(/.test(mainSrc), 'no resolveSleep3D call');
check('main3d detects a nearby bed (furniture kind bed)', /f\.kind !== 'bed'/.test(mainSrc), 'no bed detection');
check('main3d detects a hotel bed (goodBed)', /goodBed/.test(mainSrc), 'no goodBed');
check('main3d detects a nearby parked vehicle for sleep', /nearestSleepVehicle|sleepVehicle/.test(mainSrc), 'no vehicle sleep detection');
check('main3d keeps the 12m indoor zombie gate', /SLEEP_HOUSE_GATE_M/.test(mainSrc), 'no 12m gate const');
check('main3d uses the 8m vehicle zombie gate', /SLEEP_VEHICLE_GATE_M/.test(mainSrc), 'no 8m gate const');
check('main3d old flat sleep is gone (no trySleep, no fixed +240 min)', !/\bfunction trySleep\b/.test(mainSrc) && !/gameMinutes \+= 240/.test(mainSrc), 'old trySleep still there');
check('main3d alarm ring is a 15m noise event (zombies hear it)', /emitNoise\(player\.x, player\.z, 15/.test(mainSrc), 'no 15m alarm noise');
check('main3d moves the banging zombie outside the door on wake', /placeWokenZombieAtDoor\(/.test(mainSrc) && /lastDoorBangAtMs = Date\.now\(\)/.test(mainSrc), 'no placeWokenZombieAtDoor');
check('main3d beer marks the drunk timestamp for sleep', /drunkAtAbsMin = nowAbsMin\(\)/.test(mainSrc), 'beer does not mark drunk time');
check('main3d saves the sleep field (no version bump)', /sleep: sleepSave/.test(mainSrc), 'no sleep save field');
check('sleep3d: load restores the sleep field through the sanitizer (S8)', /sleepSaveFromSave\(data\.sleep/.test(sleepSrc) && mainSrc.includes('registerSleepSave();'), 'no sleepSaveFromSave');
check('main3d resets sleep state on a fresh character', /sleepSave = freshSleepSave3D\(\)/.test(mainSrc), 'no fresh sleep reset');
check('main3d ITEMS has the alarm clock (1.0kg, vanilla weight)', /alarm_clock: \{ id: 'alarm_clock'/.test(mainSrc) && /weight: 1\.0/.test(mainSrc), 'no alarm_clock item');
check('index.html has the sleep modal', /id="modal-sleep"/.test(indexSrc), 'no modal-sleep');
check('sleep modal is in ALL_MODALS (closes with the rest)', /modalSleep/.test(mainSrc), 'modalSleep not wired');
check('check_all registers check_sleep3d', /check_sleep3d\.mjs/.test(checkAllSrc), 'check not registered in check_all');

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
