// S7 hourly registry (refactor): runHourlyTick -> dispatcher.
// 8 block cũ + Power (lưới điện theo quận) + Cold (cảm lạnh vì
// ướt/lạnh) thành hàm đăng ký trong module của nó, giữ đúng thứ
// tự: sky -> lightning -> siege -> helicopter -> escape -> dog ->
// cat -> radio -> power -> cold -> zombiepop.
// Registry là LIST có thứ tự (array), không phải Map.
// Runtime test qua esbuild bundle (pattern check_siege3d.mjs) +
// static wiring asserts trên main3d.ts (thứ tự đăng ký boot +
// runHourlyTick chỉ còn dispatcher).
// Fail-on-old: FAILS on master d547236 (no clock3d.ts).
// Run: node scripts/check_clock3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-clock3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-clock3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.onHour !== 'function' || typeof m.runHourlyCallbacks !== 'function') {
  console.log('FAIL: onHour/runHourlyCallbacks missing from src/renderer3d/clock3d.ts (hourly registry not implemented)');
  process.exit(1);
}
const {
  dailyEntryIds, hourlyEntryIds, onDay, onHour, runHourlyCallbacks,
  registerSkyHourly, registerLightningHourly, registerSiegeHourly,
  registerHelicopterHourly, registerEscapeHourly, registerDogHourly,
  registerCatHourly, registerChickenHourly,
  registerRadioHourly, registerSurvivorHourly, registerPowerHourly, registerColdHourly, registerFireHourly, registerTreeFireHourly, registerMarketHourly, registerBlackMarketHourly, registerPreserveHourly, registerZombiePopHourly, registerCarPartsHourly,
  buildForecast, freshSiege3d, freshEscape3d, freshRadio3d, newDog3D, initZombiePop,
  siegeWillHappen, stormWillHappen, lightningStrikesThisHour,
  heliWillFly, isFlightDay,
} = m;

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const dbg3d = readFileSync('src/renderer3d/debug3d.ts', 'utf8'); // S11: advanceClockNatural sống ở đây
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1) registration order = the old runHourlyTick block order --------
// Power (lưới điện theo quận) đăng ký sau Radio, trước Cold;
// Cold (cảm lạnh) sau Power, trước ZombiePop (carparts đứng cuối cùng).
registerSkyHourly();
registerLightningHourly();
registerSiegeHourly();
registerHelicopterHourly();
registerEscapeHourly();
registerDogHourly();
registerCatHourly();
registerChickenHourly();
registerRadioHourly();
registerSurvivorHourly();
registerPowerHourly();
registerColdHourly();
registerFireHourly();
registerTreeFireHourly();
registerMarketHourly();
registerBlackMarketHourly();
registerPreserveHourly();
registerZombiePopHourly();
registerCarPartsHourly();
assert(JSON.stringify(hourlyEntryIds()) === JSON.stringify(
  ['sky', 'lightning', 'siege', 'helicopter', 'escape', 'dog', 'cat', 'chicken', 'radio', 'survivor', 'power', 'cold', 'fire', 'treefire', 'market', 'blackmarket', 'preserve', 'zombiepop', 'carparts']),
  `hourly order wrong: got ${JSON.stringify(hourlyEntryIds())}`);
// --- 2) main3d boot wires the same order + dispatcher -----------------
{
  const regStart = main3d.indexOf('function registerHourlyCallbacks(): void {');
  const regEnd = main3d.indexOf('registerHourlyCallbacks();', regStart);
  const regBlock = regStart >= 0 && regEnd > regStart ? main3d.slice(regStart, regEnd) : '';
  const calls = [...regBlock.matchAll(/register(\w+)Hourly\(\);/g)].map((x) => x[1]);
  assert(JSON.stringify(calls) === JSON.stringify(
    ['Sky', 'Lightning', 'Siege', 'Helicopter', 'Escape', 'Dog', 'Cat', 'Chicken', 'Radio', 'Survivor', 'Power', 'Cold', 'Fire', 'TreeFire', 'Market', 'BlackMarket', 'Preserve', 'ZombiePop', 'CarParts']),
    `main3d registerHourlyCallbacks order wrong: got ${JSON.stringify(calls)}`);
  const tickStart = main3d.indexOf('function runHourlyTick(prevAbsMin: number, curHr: number): void {');
  const tickBody = tickStart >= 0 ? main3d.slice(tickStart, main3d.indexOf('function animate(): void {', tickStart)) : '';
  assert(tickBody.includes('runHourlyCallbacks(buildHourlyCtx(prevAbsMin, curHr))')
    && !tickBody.includes('siegeWillHappen') && !tickBody.includes('tickRadio'),
    'runHourlyTick must be only a dispatcher (no block logic left)');
  assert(count(main3d, 'runHourlyTick(prevAbsMin, curHr)') >= 1
    && count(dbg3d, 'runHourlyTick(prevAbs, curHr)') >= 1,
    'the 2 runHourlyTick call sites (animate + advanceClockNatural in debug3d) must stay');
  assert(checkAll.includes('check_clock3d.mjs'), 'check_all.mjs must register check_clock3d.mjs');
}

// --- 3) dispatcher semantics (mock callbacks) -------------------------
{
  const seen = [];
  onHour(() => seen.push('any'), { id: 'mock-any' });
  onHour(() => seen.push('at6'), { id: 'mock-at6', at: 6 });
  onDay(() => seen.push('day'), { id: 'mock-day' });
  const base = { day: 10, hour: 7, prevAbsMin: 10 * 1440 + 6 * 60, nowAbsMin: 10 * 1440 + 7 * 60, zoneSlug: 'hoang-cau', px: 0, pz: 0 };
  runHourlyCallbacks(base);
  assert(seen.includes('any') && !seen.includes('at6') && !seen.includes('day'),
    `at-filter/day must not fire at hour 7 same day: got ${JSON.stringify(seen)}`);
  seen.length = 0;
  runHourlyCallbacks({ ...base, hour: 6, prevAbsMin: 10 * 1440 + 5 * 60, nowAbsMin: 10 * 1440 + 6 * 60 });
  assert(seen.includes('any') && seen.includes('at6') && !seen.includes('day'),
    `at:6 must fire at hour 6: got ${JSON.stringify(seen)}`);
  seen.length = 0;
  runHourlyCallbacks({ ...base, hour: 0, prevAbsMin: 10 * 1440 + 23 * 60, nowAbsMin: 11 * 1440 });
  assert(seen.includes('day'), `onDay must fire on midnight crossing: got ${JSON.stringify(seen)}`);
  let threw = false;
  try { onHour(() => {}, { id: 'sky' }); } catch { threw = true; }
  assert(threw, 'duplicate hourly id must throw');
  assert(JSON.stringify(hourlyEntryIds().slice(0, 19)) === JSON.stringify(
    ['sky', 'lightning', 'siege', 'helicopter', 'escape', 'dog', 'cat', 'chicken', 'radio', 'survivor', 'power', 'cold', 'fire', 'treefire', 'market', 'blackmarket', 'preserve', 'zombiepop', 'carparts']),
    'mock registrations must not disturb the real order');
}

// --- helpers: mock ctx + hosts ------------------------------------------
const toasts = [];
const mkCtx = (over) => ({
  day: 10, hour: 12, prevAbsMin: 10 * 1440 + 11 * 60, nowAbsMin: 10 * 1440 + 12 * 60,
  zoneSlug: 'hoang-cau', px: 100, pz: 100,
  countItem: (id) => (id === 'radio' ? 1 : id === 'battery' ? 2 : 0),
  removeItem: () => {}, itemName: (id) => id,
  toast: (t) => toasts.push(t), save: () => {},
  ...over,
});
const resetToasts = () => { toasts.length = 0; };

// --- 4) sky: 17:00 sunset, 06:00 day + storm toast --------------------
{
  const calls = [];
  const sky = {
    setSky: (mode) => calls.push(['sky', mode]),
    flashLightning: () => calls.push(['flash']),
    zombies: () => [], redirectZombie: () => {},
  };
  runHourlyCallbacks(mkCtx({ hour: 17, prevAbsMin: 10 * 1440 + 16 * 60, nowAbsMin: 10 * 1440 + 17 * 60, sky }));
  assert(calls.some(([k, v]) => k === 'sky' && v === 'sunset'), 'sky: 17:00 must set sunset');
  calls.length = 0;
  // Day 1: no storm (storms start day 30) — 06:00 sets day only.
  runHourlyCallbacks(mkCtx({ day: 1, hour: 6, prevAbsMin: 5 * 60, nowAbsMin: 6 * 60, sky }));
  assert(calls.some(([k, v]) => k === 'sky' && v === 'day'),
    `sky: 06:00 day 1 must set day: got ${JSON.stringify(calls)}`);
  // Storm day: 06:00 also warns with the storm toast.
  let stormDay = -1;
  for (let d = 30; d <= 120 && stormDay < 0; d++) if (stormWillHappen(d)) stormDay = d;
  assert(stormDay > 0, 'test fixture: no storm day found in days 30-120');
  resetToasts();
  runHourlyCallbacks(mkCtx({ day: stormDay, hour: 6, prevAbsMin: (stormDay - 1) * 1440 + 5 * 60, nowAbsMin: (stormDay - 1) * 1440 + 6 * 60, sky }));
  assert(toasts.some((t) => t.includes('SIÊU BÃO')), `sky: 06:00 storm day ${stormDay} must toast storm warning: got ${JSON.stringify(toasts)}`);
}

// --- 5) lightning: strikes only on a storm hour, scares zombies -------
{
  let stormDay = -1, strikeHour = -1;
  for (let d = 30; d <= 120 && stormDay < 0; d++) {
    if (!stormWillHappen(d)) continue;
    for (let h = 0; h < 24; h++) if (lightningStrikesThisHour(d, h)) { stormDay = d; strikeHour = h; break; }
  }
  assert(stormDay > 0, 'test fixture: no storm+strike hour found in days 30-120');
  if (stormDay > 0) {
    const redirected = [];
    // Strike lands 40-90m from the player at a random angle: seed
    // two rings (r=50/80, every 10 deg) so some zombie is always
    // within the 25m panic radius; index 0 = dead, 1 = far away.
    const ring = [];
    for (const r of [50, 80]) for (let a = 0; a < 36; a++) {
      const t = (a / 36) * Math.PI * 2;
      ring.push({ alive: true, x: 100 + Math.cos(t) * r, z: 100 + Math.sin(t) * r });
    }
    const allZombies = [{ alive: false, x: 100, z: 100 }, { alive: true, x: 500, z: 500 }, ...ring];
    const sky = {
      setSky: () => {}, flashLightning: () => redirected.push('flash'),
      zombies: () => allZombies,
      redirectZombie: (i) => redirected.push(i),
    };
    resetToasts();
    runHourlyCallbacks(mkCtx({ day: stormDay, hour: strikeHour, prevAbsMin: stormDay * 1440 + (strikeHour - 1) * 60, nowAbsMin: stormDay * 1440 + strikeHour * 60, px: 100, pz: 100, sky }));
    const fledIdx = redirected.filter((v) => v !== 'flash');
    assert(redirected.includes('flash') && fledIdx.length >= 1 && !redirected.includes(0) && !redirected.includes(1),
      `lightning: only live zombies near the strike flee: got ${JSON.stringify(redirected)}`);
    assert(toasts.some((t) => t.includes('Sét đánh gần')), 'lightning: must toast when zombies flee');
  }
}

// --- 6) siege: 21:00 warns, 22:00 spawns (mock host) ------------------
{
  let siegeDay = -1;
  for (let d = 3; d <= 365; d++) if (siegeWillHappen(d)) { siegeDay = d; break; }
  assert(siegeDay > 0, 'test fixture: no siege day found');
  if (siegeDay > 0) {
    const st = freshSiege3d();
    const spawned = [];
    const siege = {
      siege: () => st, setSiege: (s) => { st.day = s.day; st.spawned = s.spawned; st.dispersed = s.dispersed; },
      spawnHorde: () => { spawned.push(1); return 12; }, disperseHorde: () => spawned.push('disperse'),
    };
    resetToasts();
    runHourlyCallbacks(mkCtx({ day: siegeDay, hour: 21, prevAbsMin: siegeDay * 1440 + 20 * 60, nowAbsMin: siegeDay * 1440 + 21 * 60, siege }));
    assert(toasts.some((t) => t.includes('ĐÊM NAY CÓ CÔNG THÀNH')), 'siege: 21:00 must warn');
    runHourlyCallbacks(mkCtx({ day: siegeDay, hour: 22, prevAbsMin: siegeDay * 1440 + 21 * 60, nowAbsMin: siegeDay * 1440 + 22 * 60, siege }));
    assert(st.day === siegeDay && st.spawned && spawned.length === 1, 'siege: 22:00 must spawn once');
    assert(toasts.some((t) => t.includes('ĐÊM CÔNG THÀNH!')), 'siege: 22:00 must toast the horde');
  }
}

// --- 7) helicopter: 14:00 on a heli day only ---------------------------
{
  let heliDay = -1, noHeliDay = -1;
  for (let d = 2; d <= 60; d++) {
    if (heliDay < 0 && heliWillFly(d)) heliDay = d;
    if (noHeliDay < 0 && !heliWillFly(d)) noHeliDay = d;
  }
  assert(heliDay > 0 && noHeliDay > 0, 'test fixture: need a heli day and a non-heli day');
  if (heliDay > 0) {
    const flown = [];
    const heli = {
      heliActive: () => false,
      triggerHeli: () => flown.push('heli'),
      dropSupplyCrate: () => flown.push('drop'),
    };
    runHourlyCallbacks(mkCtx({ day: heliDay, hour: 14, prevAbsMin: heliDay * 1440 + 13 * 60, nowAbsMin: heliDay * 1440 + 14 * 60, heli }));
    assert(flown.includes('heli'), 'heli: 14:00 on a heli day must trigger');
    flown.length = 0;
    runHourlyCallbacks(mkCtx({ day: noHeliDay, hour: 14, prevAbsMin: noHeliDay * 1440 + 13 * 60, nowAbsMin: noHeliDay * 1440 + 14 * 60, heli }));
    assert(flown.length === 0, 'heli: 14:00 on a non-heli day must not trigger');
    flown.length = 0;
    runHourlyCallbacks(mkCtx({ day: heliDay, hour: 13, prevAbsMin: heliDay * 1440 + 12 * 60, nowAbsMin: heliDay * 1440 + 13 * 60, heli }));
    assert(flown.length === 0, 'heli: must not trigger at 13:00');
  }
}

// --- 8) escape: activates day 5 ----------------------------------------
{
  const st = freshEscape3d();
  const esc = {
    escape: () => st,
    setEscape: (s) => { Object.assign(st, s); },
    spawnHorde: () => 0,
    triggerHeli: () => {}, heliActive: () => false,
  };
  resetToasts();
  runHourlyCallbacks(mkCtx({ day: 5, hour: 6, prevAbsMin: 5 * 1440 + 5 * 60, nowAbsMin: 5 * 1440 + 6 * 60, escape: esc }));
  assert(st.activatedDay === 5, 'escape: day 5 must activate the campaign');
  assert(toasts.some((t) => t.includes('ĐÀI KNOX')), 'escape: activation must toast the Knox announcement');
  assert(isFlightDay(8), 'escape: day 8 is a flight day (sanity)');
}

// --- 9) dog: tamed dog at hunger 0 walks away --------------------------
{
  const left = [];
  const d = newDog3D(1, 0, 0, 'hoang-cau', () => 0.5);
  d.tamed = true; d.alive = true; d.hunger = 5; d.name = 'Mực';
  const dog = { dogs: () => [d], dogLeft: (dd) => left.push(dd.name) };
  resetToasts();
  runHourlyCallbacks(mkCtx({ hour: 12, dog }));
  assert(left.length === 1 && left[0] === 'Mực', 'dog: hunger 0 must make the tamed dog leave');
  assert(toasts.some((t) => t.includes('bỏ đi vì đói')), 'dog: leaving must toast');
}

// --- 10) radio: broadcasts when listening ------------------------------
{
  const r = freshRadio3d();
  r.listening = true; r.lastSlot = 0;
  const esc = freshEscape3d();
  const radio = {
    radio: () => r,
    escape: () => esc,
    setEscape: (s) => { Object.assign(esc, s); },
    alertZombies: () => {},
    herdTargets: () => [null, null, null, null, null, null],
    zombiesNear100: () => 0,
    zoneName: () => 'Hoàng Cầu',
    siegeTomorrow: () => false,
    stormTomorrow: () => false,
    // Dự báo thời tiết: mock host tính dự báo thật cho ngày 1.
    forecast: () => buildForecast(1, false, false, false),
    addXp: () => {},
    ensureQuest: () => ({ justExpired: false, giverName: '', spotLabel: '' }),
    pendingQuestBroadcast: () => null,
    markQuestBroadcast: () => {},
  };
  resetToasts();
  runHourlyCallbacks(mkCtx({ hour: 6, prevAbsMin: 5 * 60, nowAbsMin: 6 * 60, radio }));
  assert(toasts.length > 0, 'radio: listening at 06:00 must broadcast');
}

// --- 11) zombiepop: drains loud noises, respawns quietly ---------------
{
  const pop = initZombiePop('normal');
  const drained = [];
  const zombiePop = {
    pop: () => pop,
    drainLoudNoises: () => { drained.push(1); return [{ x: 0, z: 0, r: 100 }]; },
  };
  runHourlyCallbacks(mkCtx({ hour: 12, zombiePop }));
  assert(drained.length === 1, 'zombiepop: hourly tick must drain loud noises once');
  const zombiePopNull = { pop: () => null, drainLoudNoises: () => { drained.push(2); return []; } };
  runHourlyCallbacks(mkCtx({ hour: 13, prevAbsMin: 12 * 60, nowAbsMin: 13 * 60, zombiePop: zombiePopNull }));
  assert(drained.length === 1, 'zombiepop: no pop yet must not drain noises');
}

console.log(`\n${checks - failures}/${checks} checks passed`);
if (failures > 0) {
  console.log('CLOCK CHECK FAILED');
  process.exit(1);
}
console.log('CLOCK CHECK PASSED');
