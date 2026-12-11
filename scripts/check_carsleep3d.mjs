// Đợt 6 — carsleep check (node, no browser): ngủ trong xe theo chuẩn
// Project Zomboid B42 — ghế xe hồi ~70% giường (mệt −70 / +25 Máu
// sau 8h), lạnh hơn trong nhà (trừ khi có chăn = 1 Vải trong túi),
// zombie sát xe (8m) đập cửa tỉnh giấc (25%/giờ/con, thân < 30%
// thì nhân đôi), gate: chỉ ô tô (xe máy/xe đạp không ngủ được),
// xe đỗ hẳn + có chìa/kích điện, không đói/khát nặng (≤ 10),
// mưa to + thân < 30% thì xe dột. Nút "Ngủ trong xe" trong menu xe
// (modal-vehicle, chỉ ô tô). Save: số đêm ngủ xe `carNights` trong
// field `sleep` có sẵn (không bump v5, không thêm fragment).
// Runtime test of the pure module src/renderer3d/carsleep3d.ts
// (bundled with esbuild, same pattern as check_chicken3d.mjs) +
// resolveSleep3D car-bang integration (sleep3d.ts) + static wiring
// asserts on src/renderer3d/main3d.ts / autotest3d.ts (main3d
// touches document/THREE/WebGL at top level, so the DOM wiring
// itself is asserted statically; the in-game autotest `carsleep`
// covers the real behaviour).
// Fail-on-old: FAILS on master f91fbed (no carsleep3d.ts at all).
// Run: node scripts/check_carsleep3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// --- bundle the pure modules (fail-on-old: missing on master f91fbed) ---
const out = join(tmpdir(), 'check-carsleep3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-carsleep3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: carsleep3d module missing/unbundlable (old code has no car sleep): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.carSleepBlocker !== 'function' || typeof M.rollCarBangHour3D !== 'function' || typeof M.resolveSleep3D !== 'function') {
  console.log('FAIL: carsleep3d/sleep3d exports missing (carSleepBlocker / rollCarBangHour3D / resolveSleep3D)');
  process.exit(1);
}
const {
  CARSLEEP3D,
  carBangChancePerHour, carSleepBlocker, hasCarBlanket3D, isCarSleepDead,
  rollCarBangHour3D,
  SLEEP_SPOT3D,
  freshSleepSave3D, resolveSleep3D, sleepRestoreFor3D, sleepSaveFromSave,
} = M;

const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const sleepSrc = readFileSync('src/renderer3d/sleep3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAllSrc = readFileSync('scripts/check_all.mjs', 'utf8');
const checkSleepSrc = readFileSync('scripts/check_sleep3d.mjs', 'utf8');

// Deterministic rand (LCG) for distribution checks.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// --- 1. Constants ------------------------------------------------------------
check('gate zombie is 5m (brief)', CARSLEEP3D.gateZombieM === 5, CARSLEEP3D.gateZombieM);
check('hunger/thirst gate is 10', CARSLEEP3D.hungerGate === 10 && CARSLEEP3D.thirstGate === 10, `${CARSLEEP3D.hungerGate}/${CARSLEEP3D.thirstGate}`);
check('leak body threshold is 30', CARSLEEP3D.leakBodyMax === 30, CARSLEEP3D.leakBodyMax);
check('bang radius is 8m, 25%/zombie/hour, max 3 zombies', CARSLEEP3D.bangRadiusM === 8 && CARSLEEP3D.bangPerZombiePerHour === 0.25 && CARSLEEP3D.bangMaxZombies === 3, `${CARSLEEP3D.bangRadiusM}/${CARSLEEP3D.bangPerZombiePerHour}/${CARSLEEP3D.bangMaxZombies}`);
check('broken body (<30) doubles bang chance, cap 0.9', CARSLEEP3D.bangBrokenBodyMax === 30 && CARSLEEP3D.bangBrokenMult === 2 && CARSLEEP3D.bangCap === 0.9, `${CARSLEEP3D.bangBrokenBodyMax}/${CARSLEEP3D.bangBrokenMult}/${CARSLEEP3D.bangCap}`);
check('blanket is 1 cloth (not consumed)', CARSLEEP3D.blanketItemId === 'cloth', CARSLEEP3D.blanketItemId);
check('vehicle spot restores 70% of bed (70 fatigue / 25 HP)', SLEEP_SPOT3D.vehicle.fatigue8h === 70 && SLEEP_SPOT3D.vehicle.hp8h === 25, `${SLEEP_SPOT3D.vehicle.fatigue8h}/${SLEEP_SPOT3D.vehicle.hp8h}`);
check('vehicle 8h restore is exactly 70 fatigue (fatigue 79, no deep-sleep mult)', sleepRestoreFor3D('vehicle', 8, 79, false).fatigueRestore === 70, sleepRestoreFor3D('vehicle', 8, 79, false).fatigueRestore);

// --- 2. Blocker matrix ---------------------------------------------------------
const car = (over = {}) => ({
  kind: 'car', body: 100, engine: 100, tires: 100, speed: 0, hasKey: true, hotwired: false, ...over,
});
const env = (over = {}) => ({
  driving: false, raining: false, stormToday: false, food: 80, water: 80, zombieNear: false, ...over,
});
check('happy path: parked car with key sleeps fine', carSleepBlocker(car(), env()) === null, carSleepBlocker(car(), env()));
check('hotwired car sleeps fine (no key needed)', carSleepBlocker(car({ hasKey: false, hotwired: true }), env()) === null, 'blocked');
check('motorbike cannot sleep', /xe máy\/xe đạp/.test(carSleepBlocker(car({ kind: 'motorbike' }), env()) ?? ''), carSleepBlocker(car({ kind: 'motorbike' }), env()));
check('bicycle cannot sleep', /xe máy\/xe đạp/.test(carSleepBlocker(car({ kind: 'bicycle' }), env()) ?? ''), carSleepBlocker(car({ kind: 'bicycle' }), env()));
check('driving blocks sleep', /đang lái/.test(carSleepBlocker(car(), env({ driving: true })) ?? ''), carSleepBlocker(car(), env({ driving: true })));
check('dead car (engine 0) blocks sleep', /chết hẳn/.test(carSleepBlocker(car({ engine: 0 }), env()) ?? ''), carSleepBlocker(car({ engine: 0 }), env()));
check('dead car (tires 0) blocks sleep', /chết hẳn/.test(carSleepBlocker(car({ tires: 0 }), env()) ?? ''), carSleepBlocker(car({ tires: 0 }), env()));
check('no key + not hotwired blocks sleep', /chìa/.test(carSleepBlocker(car({ hasKey: false }), env()) ?? ''), carSleepBlocker(car({ hasKey: false }), env()));
check('moving car (speed > 0) blocks sleep', /đang chạy/.test(carSleepBlocker(car({ speed: 5 }), env()) ?? ''), carSleepBlocker(car({ speed: 5 }), env()));
check('zombie near blocks sleep', /zombie/.test(carSleepBlocker(car(), env({ zombieNear: true })) ?? ''), carSleepBlocker(car(), env({ zombieNear: true })));
check('food 10 blocks sleep (severe hunger)', /Đói/.test(carSleepBlocker(car(), env({ food: 10 })) ?? ''), carSleepBlocker(car(), env({ food: 10 })));
check('food 11 sleeps fine (boundary)', carSleepBlocker(car(), env({ food: 11 })) === null, carSleepBlocker(car(), env({ food: 11 })));
check('water 10 blocks sleep (severe thirst)', /Khát/.test(carSleepBlocker(car(), env({ water: 10 })) ?? ''), carSleepBlocker(car(), env({ water: 10 })));
check('water 11 sleeps fine (boundary)', carSleepBlocker(car(), env({ water: 11 })) === null, carSleepBlocker(car(), env({ water: 11 })));
check('heavy rain + body 29 blocks sleep (leaky roof)', /dột/.test(carSleepBlocker(car({ body: 29 }), env({ raining: true, stormToday: true })) ?? ''), carSleepBlocker(car({ body: 29 }), env({ raining: true, stormToday: true })));
check('heavy rain + body 30 sleeps fine (boundary)', carSleepBlocker(car({ body: 30 }), env({ raining: true, stormToday: true })) === null, carSleepBlocker(car({ body: 30 }), env({ raining: true, stormToday: true })));
check('rain without storm + body 29 sleeps fine (not heavy rain)', carSleepBlocker(car({ body: 29 }), env({ raining: true, stormToday: false })) === null, 'blocked');
check('storm without rain + body 29 sleeps fine (not raining)', carSleepBlocker(car({ body: 29 }), env({ raining: false, stormToday: true })) === null, 'blocked');
check('isCarSleepDead matches vehicles3d (any of body/engine/tires 0)', isCarSleepDead({ body: 100, engine: 100, tires: 100 }) === false && isCarSleepDead({ body: 0, engine: 100, tires: 100 }) === true, 'mismatch');

// --- 3. Bang chance + roll -----------------------------------------------------
check('no zombies nearby: 0 bang chance', carBangChancePerHour(0, 100) === 0, carBangChancePerHour(0, 100));
check('1 zombie: 25%/hour', approx(carBangChancePerHour(1, 100), 0.25), carBangChancePerHour(1, 100));
check('3 zombies: 1-(0.75^3) = 57.8%/hour', approx(carBangChancePerHour(3, 100), 1 - Math.pow(0.75, 3)), carBangChancePerHour(3, 100));
check('5 zombies caps at 3 (same as 3)', approx(carBangChancePerHour(5, 100), carBangChancePerHour(3, 100)), `${carBangChancePerHour(5, 100)}/${carBangChancePerHour(3, 100)}`);
check('broken body doubles 1-zombie chance to 50%', approx(carBangChancePerHour(1, 29), 0.5), carBangChancePerHour(1, 29));
check('broken body caps at 0.9 (3 zombies)', carBangChancePerHour(3, 29) === 0.9, carBangChancePerHour(3, 29));
check('roll: calm rng never wakes (8h, 1 zombie)', rollCarBangHour3D(8, 1, 100, () => 0.99) === null, rollCarBangHour3D(8, 1, 100, () => 0.99));
check('roll: low rng wakes in hour 1', rollCarBangHour3D(8, 1, 100, () => 0.1) === 1, rollCarBangHour3D(8, 1, 100, () => 0.1));
{
  let calls = 0;
  const seq = () => [0.99, 0.99, 0.1][calls++ % 3];
  check('roll: misses hours 1-2, wakes in hour 3', rollCarBangHour3D(8, 1, 100, seq) === 3, rollCarBangHour3D(8, 1, 100, seq));
}
check('roll: 0 zombies never wakes', rollCarBangHour3D(8, 0, 100, () => 0.01) === null, 'woke');
check('roll: 0 planned hours never wakes', rollCarBangHour3D(0, 3, 100, () => 0.01) === null, 'woke');
{
  const rand = lcg(1234);
  let woke = 0;
  for (let i = 0; i < 1000; i++) if (rollCarBangHour3D(8, 1, 100, rand) !== null) woke++;
  check('1 zombie within 8m wakes most 8h car nights (>80%)', woke / 1000 > 0.8, woke / 1000);
}
{
  const rand = lcg(99);
  let woke = 0;
  for (let i = 0; i < 1000; i++) if (rollCarBangHour3D(8, 1, 20, rand) !== null) woke++;
  check('broken body (20%) wakes almost every 8h car night (>95%)', woke / 1000 > 0.95, woke / 1000);
}

// --- 4. resolveSleep3D car-bang integration --------------------------------------
const baseCtx = (over = {}) => ({
  spot: 'vehicle', plannedHours: 8, startAbsMin: 1380, // 23:00 ngày 0
  fatigue: 50, drunk: false, knox: false, bleeding: false,
  infectedWound: false, heardBangRecently: false, zombiesNear: 0,
  carBangHour: null, alarmHour: null, roughNights: 0, ...over,
});
const calm = () => 0.99;
{
  // Nightmare rolls first (0.01 < knox 0.25 → nightmare at hour 4),
  // car bang at hour 2 wins.
  let calls = 0;
  const seq = () => [0.01, 0.99][calls++ % 2];
  const r = resolveSleep3D(baseCtx({ knox: true, carBangHour: 2 }), seq);
  check('car bang in hour 2 beats nightmare at hour 4', r.woken && r.wokenBy === 'carBang' && !r.nightmare && r.sleptHours === 2, `${r.woken}/${r.wokenBy}/${r.nightmare}/${r.sleptHours}`);
}
{
  // Door bang hour 1 (0.01 < 0.12) beats car bang hour 2.
  let calls = 0;
  const seq = () => [0.99, 0.01, 0.99][calls++ % 3];
  const r = resolveSleep3D(baseCtx({ zombiesNear: 1, carBangHour: 2 }), seq);
  check('door bang in hour 1 beats car bang in hour 2', r.woken && r.wokenBy === 'door' && r.sleptHours === 1, `${r.woken}/${r.wokenBy}/${r.sleptHours}`);
}
{
  // Tie at hour 2: car bang wins (zombie is already at the car).
  let calls = 0;
  const seq = () => [0.99, 0.99, 0.01][calls++ % 3];
  const r = resolveSleep3D(baseCtx({ zombiesNear: 1, carBangHour: 2 }), seq);
  check('car bang wins a tie with door bang (hour 2)', r.woken && r.wokenBy === 'carBang' && r.sleptHours === 2, `${r.woken}/${r.wokenBy}/${r.sleptHours}`);
}
{
  const r = resolveSleep3D(baseCtx({ spot: 'bed', carBangHour: 2 }), calm);
  check('carBangHour is ignored when sleeping in a bed', !r.woken && r.wokenBy === null && r.sleptHours === 8, `${r.woken}/${r.wokenBy}/${r.sleptHours}`);
}
{
  const r = resolveSleep3D(baseCtx(), calm);
  check('calm car night sleeps full 8h, wokenBy null', !r.woken && r.wokenBy === null && r.sleptHours === 8, `${r.woken}/${r.wokenBy}/${r.sleptHours}`);
}
{
  const r = resolveSleep3D(baseCtx({ carBangHour: 3 }), calm);
  check('car bang cuts the night short (3h slept, partial restore)', r.woken && r.sleptHours === 3 && r.fatigueRestore < 70, `${r.woken}/${r.sleptHours}/${r.fatigueRestore}`);
}

// --- 5. Blanket ------------------------------------------------------------------
check('no cloth = no blanket', hasCarBlanket3D(0) === false, 'true');
check('1 cloth = blanket (warm as indoors)', hasCarBlanket3D(1) === true, 'false');
check('2 cloth = blanket', hasCarBlanket3D(2) === true, 'false');

// --- 6. Save: carNights in the existing `sleep` field -----------------------------
check('fresh sleep save has carNights 0', freshSleepSave3D().carNights === 0, JSON.stringify(freshSleepSave3D()));
{
  const s = sleepSaveFromSave({ roughNights: 1, drunkAtAbsMin: null, alarmHour: null, carNights: 5 });
  check('valid carNights survives sanitize', s.carNights === 5, JSON.stringify(s));
  const bad = sleepSaveFromSave({ roughNights: 0, drunkAtAbsMin: null, alarmHour: null, carNights: -3 });
  check('negative carNights sanitizes to 0', bad.carNights === 0, JSON.stringify(bad));
  const frac = sleepSaveFromSave({ roughNights: 0, drunkAtAbsMin: null, alarmHour: null, carNights: 2.9 });
  check('fractional carNights floors to 2', frac.carNights === 2, JSON.stringify(frac));
  const missing = sleepSaveFromSave({ roughNights: 0, drunkAtAbsMin: null, alarmHour: null });
  check('old save without carNights loads 0', missing.carNights === 0, JSON.stringify(missing));
}

// --- 7. Wiring (static greps — main3d touches DOM/THREE) -------------------------
check('main3d imports carsleep3d', /from '\.\/carsleep3d'/.test(mainSrc), 'no carsleep3d import');
check('nearestSleepVehicle only accepts cars', /nearestSleepVehicle\(\)[\s\S]{0,400}v\.kind !== 'car'/.test(mainSrc), 'no kind === car gate');
check('nearestSleepVehicle rejects a rolling car', /nearestSleepVehicle\(\)[\s\S]{0,400}v\.speed > 0/.test(mainSrc), 'no speed gate');
check('openSleepModal routes car sleep through carSleepBlocker', /openSleepModal\(\)[\s\S]{0,1200}carSleepBlocker\(/.test(mainSrc), 'no blocker in openSleepModal');
check('confirmSleep re-checks the car blocker', /confirmSleep\(\)[\s\S]{0,1500}carSleepBlocker\(/.test(mainSrc), 'no blocker in confirmSleep');
check('confirmSleep rolls the car-bang hour', /rollCarBangHour3D\(/.test(mainSrc), 'no rollCarBangHour3D call');
check('confirmSleep counts car nights in the save', /sleepSave\.carNights\+\+/.test(mainSrc), 'no carNights++');
check('confirmSleep shows the car-night count in the sleep modal', /Đã ngủ trong xe/.test(mainSrc), 'no carNights in modal');
check('confirmSleep warms a blanketed car sleeper (cloth)', /hasCarBlanket3D\(countItem\(/.test(mainSrc), 'no blanket in cold call');
check('confirmSleep toasts a car-bang wake differently', /wokenBy === 'carBang'/.test(mainSrc), 'no carBang toast');
check('vehicle modal has a Sleep-in-car button (car only)', /data-car-sleep/.test(mainSrc), 'no data-car-sleep button');
check('car-sleep button opens the sleep modal', mainSrc.indexOf('data-car-sleep') < mainSrc.indexOf('openSleepModal();', mainSrc.indexOf('data-car-sleep')), 'button does not open sleep modal');
check('sleep3d vehicle spot is 70/25 (not the old 50/12)', /fatigue8h: 70, hp8h: 25/.test(sleepSrc), 'vehicle spot not 70/25');
check('check_sleep3d pins the new 70/25 vehicle numbers', /vehicle 8h restores 70% of bed/.test(checkSleepSrc), 'sleep check still pins 50/12');
check('autotest3d lists carsleep', /'carsleep'/.test(autoSrc), "no 'carsleep' in AUTOTEST_NAMES");
check('autotest3d dispatches carsleep', /carsleep: \(\) => this\.autotestCarsleep\(\)/.test(autoSrc), 'no carsleep dispatch');
check('check_all registers check_carsleep3d', /check_carsleep3d\.mjs/.test(checkAllSrc), 'check not registered in check_all');

console.log(`\ncarsleep3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
