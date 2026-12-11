// Đợt 7 loop7-siege — Đêm công thành + Siêu bão Bắc Bộ (3D).
// Lịch hash theo ngày (siege ~1 đêm/10 ngày từ ngày 3, không trùng
// đêm trực thăng thả hàng; bão 8%/ngày trong mùa ngày 30–120),
// bầy công thành spawn ngoài trời vòng 60–110m, tan sau 05:00,
// bão: mưa cả ngày + zombie nghe giảm một nửa + sét làm zombie
// hoảng loạn + thùng mưa hứng gấp đôi, đài cảnh báo trước 1 ngày
// (ưu tiên: thả hàng > trực thăng > công thành > bão > cắt điện >
// nhiệm vụ > xoay thường), save/load giữa sự kiện.
// Runtime test qua esbuild bundle (pattern check_radio3d.mjs) +
// static wiring asserts trên main3d.ts / radio3d.ts / weather3d.ts
// / zombieAi3d.ts / rainbarrel3d.ts.
// Số liệu đối chiếu: công thành 15 + 2×stage xói mòn (trần 40),
// 22:00–05:00, cách nhau tối thiểu 5 ngày; bão ngày 30–120,
// sét 35%/giờ, điểm sét cách người chơi 40–90m, zombie trong 25m
// quanh điểm sét bỏ chạy 60m; nghe giảm một nửa; thùng +8/giờ.
// Fail-on-old: FAILS on master 2fedc46 (no siege3d.ts).
// Run: node scripts/check_siege3d.mjs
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

const out = join(tmpdir(), 'check-siege3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-siege3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.siegeWillHappen !== 'function' || !m.SIEGE3D || !m.STORM3D) {
  console.log('FAIL: siegeWillHappen/SIEGE3D/STORM3D missing from src/renderer3d/siege3d.ts (siege not implemented)');
  process.exit(1);
}
const {
  SIEGE3D, STORM3D, deserializeSiege, freshSiege3d,
  lightningFleeTarget, lightningStrikesThisHour, pickSiegeSpot,
  pickSiegeSpots, serializeSiege, siegeNightOngoing,
  siegeShouldDisperse, siegeSize, siegeWillHappen,
  stormBarrelFillMult, stormHearingRadius, stormRainsAllDay,
  stormWillHappen,
  RADIO3D, buildBroadcastText, freshRadio3d, heliWillFly,
  pickBroadcastKind, supplyDropWillHappen, tickRadio,
  RAINBARREL3D, newRainBarrel3D, tickRainBarrels,
  ZombieAi3D,
} = m;

// --- helpers ---------------------------------------------------------------
const mulberry = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const radio3d = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
const weather3d = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const zombieAi = readFileSync('src/renderer3d/zombieAi3d.ts', 'utf8');
const rainbarrel = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- 1. Lịch công thành: ổn định, từ ngày 3, ~1/10 ngày, cách nhau >= 5 ngày
assert(!siegeWillHappen(1) && !siegeWillHappen(2), 'siege: no siege before day 3');
assert(siegeWillHappen(4) === siegeWillHappen(4), 'siege: hash stable on re-call');
const sieges = [];
for (let d = 3; d <= 365; d++) if (siegeWillHappen(d)) sieges.push(d);
assert(sieges.length >= 25 && sieges.length <= 45, `siege: ${sieges.length} siege nights in days 3..365 (want 25..45, ~1/10 days)`);
let minGap = Infinity;
for (let i = 1; i < sieges.length; i++) minGap = Math.min(minGap, sieges[i] - sieges[i - 1]);
assert(minGap > SIEGE3D.minGapDays, `siege: min gap ${minGap} days (want > ${SIEGE3D.minGapDays})`);
assert(sieges.every((d) => !supplyDropWillHappen(d)), 'siege: no siege night coincides with a supply-drop day');
assert(SIEGE3D.startHour === 22 && SIEGE3D.endHour === 5, 'siege: 22:00–05:00 window');

// --- 2. Quân số bầy: 15 + 2×stage xói mòn, trần 40 -------------------------
assert(siegeSize(1) === 15, `siegeSize day 1 = ${siegeSize(1)} (want 15)`);
assert(siegeSize(31) === 17, `siegeSize day 31 = ${siegeSize(31)} (want 17, stage 1)`);
assert(siegeSize(61) === 19, `siegeSize day 61 = ${siegeSize(61)} (want 19, stage 2)`);
assert(siegeSize(121) === 21, `siegeSize day 121 = ${siegeSize(121)} (want 21, stage 3)`);
assert(siegeSize(241) === 23, `siegeSize day 241 = ${siegeSize(241)} (want 23, stage 4)`);
assert(Array.from({ length: 365 }, (_, i) => siegeSize(i + 1)).every((n) => n <= SIEGE3D.maxSize), 'siegeSize: never above cap 40');

// --- 3. Điểm spawn: ngoài trời, vòng 60–110m quanh người chơi ------------
{
  const rng = mulberry(7);
  const inB = (x, z) => Math.hypot(x - 70, z) < 15; // 1 nhà giả ở (70,0)
  const inW = (x, z) => Math.hypot(x + 70, z) < 15; // 1 hồ giả ở (-70,0)
  const spots = pickSiegeSpots(15, rng, 0, 0, inB, inW);
  assert(spots.length === 15, `siege spots: got ${spots.length}/15 outdoor spots`);
  assert(spots.every((s) => {
    const d = Math.hypot(s.x, s.z);
    return d >= SIEGE3D.spawnRingMin - 0.01 && d <= SIEGE3D.spawnRingMax + 0.01;
  }), 'siege spots: all in ring 60–110m around player');
  assert(spots.every((s) => !inB(s.x, s.z) && !inW(s.x, s.z)), 'siege spots: none inside building/water');
  const spot = pickSiegeSpot(mulberry(1), 0, 0, () => true, () => false);
  assert(spot === null, 'siege spot: null when no outdoor spot exists (all building)');
}

// --- 4. Đêm công thành: đang diễn ra / tan sau 05:00 ----------------------
assert(siegeNightOngoing(10, 10, 22) && siegeNightOngoing(10, 11, 4), 'siegeNightOngoing: 22:00 day 10 + 04:00 day 11');
assert(!siegeNightOngoing(10, 10, 21) && !siegeNightOngoing(10, 11, 5) && !siegeNightOngoing(10, 12, 0), 'siegeNightOngoing: false before 22:00 / after 05:00');
assert(!siegeNightOngoing(-1, 10, 23), 'siegeNightOngoing: no siege day = false');
assert(siegeShouldDisperse(10, 11, 5) && siegeShouldDisperse(10, 12, 0), 'siegeShouldDisperse: after 05:00 next day');
assert(!siegeShouldDisperse(10, 11, 4) && !siegeShouldDisperse(10, 10, 23), 'siegeShouldDisperse: not before 05:00');

// --- 5. Bão: đúng mùa 30–120, 8%/ngày, mưa cả ngày ------------------------
assert(Array.from({ length: 29 }, (_, i) => i + 1).every((d) => !stormWillHappen(d)), 'storm: none before day 30');
assert(Array.from({ length: 245 }, (_, i) => i + 121).every((d) => !stormWillHappen(d)), 'storm: none after day 120');
const storms = [];
for (let d = 30; d <= 120; d++) if (stormWillHappen(d)) storms.push(d);
assert(storms.length >= 3 && storms.length <= 12, `storm: ${storms.length} storm days in season 30..120 (want 3..12 at 8%)`);
assert(storms.every((d) => stormRainsAllDay(d)), 'storm: storm day rains all day');
assert(STORM3D.seasonStartDay === 30 && STORM3D.seasonEndDay === 120, 'storm: season 30–120 in code');
assert(STORM3D.hearingMult === 0.5, 'storm: hearing halved (0.5)');
assert(STORM3D.barrelFillMult === 2, 'storm: barrel fill doubled (x2)');

// --- 6. Sét: chỉ trong ngày bão, xác định theo (ngày, giờ) ----------------
assert(Array.from({ length: 24 }, (_, h) => lightningStrikesThisHour(10, h)).every((v) => !v), 'lightning: no strikes on non-storm day');
const stormDay = storms[0];
const strikeHours = Array.from({ length: 24 }, (_, h) => h).filter((h) => lightningStrikesThisHour(stormDay, h));
assert(strikeHours.length >= 1, `lightning: storm day ${stormDay} has ${strikeHours.length} strike hours (want >= 1)`);
assert(lightningStrikesThisHour(stormDay, strikeHours[0]) === true, 'lightning: deterministic per (day, hour)');
{
  const t = lightningFleeTarget(0, 0, 10, 0); // sét ở (0,0), zombie ở (10,0)
  assert(Math.abs(Math.hypot(t.x - 10, t.z) - STORM3D.lightningFleeDist) < 0.01, 'lightning flee: 60m from zombie');
  assert(Math.hypot(t.x, t.z) > Math.hypot(10, 0), 'lightning flee: away from strike point');
}

// --- 7. Thùng mưa hứng gấp đôi trong bão ----------------------------------
{
  const b1 = newRainBarrel3D(0, 0, 'hoang_cau');
  const got1 = tickRainBarrels([b1], 1, true, 1);
  assert(got1 === RAINBARREL3D.fillPerHour, `barrel normal rain: +${got1}/h (want ${RAINBARREL3D.fillPerHour})`);
  const b2 = newRainBarrel3D(0, 0, 'hoang_cau');
  const got2 = tickRainBarrels([b2], 1, true, stormBarrelFillMult(true));
  assert(got2 === RAINBARREL3D.fillPerHour * 2, `barrel storm rain: +${got2}/h (want ${RAINBARREL3D.fillPerHour * 2})`);
  assert(stormBarrelFillMult(false) === 1, 'barrel: no storm = normal rate');
  assert(count(rainbarrel, 'rateMult') >= 3, 'rainbarrel3d: rateMult param wired');
}

// --- 8. Zombie nghe giảm một nửa trong bão (AI thật) ----------------------
assert(stormHearingRadius(20) === 10 && stormHearingRadius(60) === 30, 'stormHearingRadius: halves radius');
{
  // Zombie slot 0 đối mặt +x; người chơi đứng SAU LƯNG (-15, 0) nên
  // không thấy (nón nhìn 120°) — chỉ còn nghe bước chân chạy (20m).
  const mkWorld = (mult) => ({
    playerX: -15, playerZ: 0, night: false, bleeding: false,
    playerMoving: true, playerRunning: true, playerInVehicle: false,
    hearingMult: mult,
    isBlocked: () => false, doorNear: () => null, doorPlanks: () => 0,
    doorPos: () => null, wallTarget: () => null,
  });
  const mkZombie = () => ({ x: 0, z: 0, vx: 0, vz: 0, speed: 3, kind: 'walker', alive: true });
  const aiClear = new ZombieAi3D();
  const rClear = aiClear.step(0, mkZombie(), 0.1, mkWorld(1), [mkZombie()]);
  assert(rClear.state === 'investigate', `AI clear: zombie at 15m hears running player (state=${rClear.state})`);
  const aiStorm = new ZombieAi3D();
  const rStorm = aiStorm.step(0, mkZombie(), 0.1, mkWorld(STORM3D.hearingMult), [mkZombie()]);
  assert(rStorm.state === 'wander', `AI storm: zombie at 15m does NOT hear (hearing 20m -> 10m, state=${rStorm.state})`);
  const aiRedir = new ZombieAi3D();
  const zb = mkZombie();
  aiRedir.redirectZombie(0, zb, 100, 0);
  assert(aiRedir.aiStateOf(0) === 'investigate', 'AI redirectZombie: slot retargeted to investigate');
}

// --- 9. Đài: ưu tiên thả hàng > trực thăng > công thành > bão > cắt điện --
{
  const extra = { siegeTomorrow: true, stormTomorrow: true };
  assert(pickBroadcastKind(freshRadio3d(), 3, 0, false, extra) === 'siege', 'radio: siege beats storm (day 3 -> siege day 4, no heli/supplydrop)');
  assert(pickBroadcastKind(freshRadio3d(), 42, 0, false, { siegeTomorrow: false, stormTomorrow: true }) === 'storm', 'radio: storm-only warning (day 42 -> storm day 43)');
  // Ngày 13 có trực thăng + thả hàng nên 2 tin đó thắng storm đúng
  // luật — test storm thắng cắt điện bằng state đã cảnh báo trực
  // thăng trong ngày (heliWarnedDay = 12) để 2 nhánh trên bỏ qua.
  const warned = freshRadio3d();
  warned.heliWarnedDay = 12;
  assert(pickBroadcastKind(warned, 12, 0, false, { siegeTomorrow: false, stormTomorrow: true }) === 'storm', 'radio: storm beats power warning on day 12 (heli already warned)');
  // supplydrop / heli beat siege: tìm ngày mai có thả hàng / trực thăng.
  let sdDay = -1; let heliDay = -1;
  for (let d = 3; d < 200; d++) {
    if (sdDay < 0 && supplyDropWillHappen(d + 1)) sdDay = d;
    if (heliDay < 0 && heliWillFly(d + 1) && !supplyDropWillHappen(d + 1)) heliDay = d;
    if (sdDay >= 0 && heliDay >= 0) break;
  }
  assert(sdDay >= 0 && pickBroadcastKind(freshRadio3d(), sdDay, 0, false, extra) === 'supplydrop', `radio: supplydrop beats siege (day ${sdDay})`);
  assert(heliDay >= 0 && pickBroadcastKind(freshRadio3d(), heliDay, 0, false, extra) === 'heli', `radio: heli beats siege (day ${heliDay})`);
  const siegeText = buildBroadcastText('siege', { hasRadio: true, batteryCount: 1, day: 3, hour: 6, raining: false, rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 0 }, 3, 6);
  const stormText = buildBroadcastText('storm', { hasRadio: true, batteryCount: 1, day: 42, hour: 6, raining: false, rainToday: false, rainTomorrow: true, herd: null, zombiesNear100: 0 }, 42, 6);
  assert(siegeText.includes('CÔNG THÀNH') && siegeText.includes('22:00'), 'radio: siege broadcast text');
  assert(stormText.includes('SIÊU BÃO') && stormText.includes('NGÀY MAI'), 'radio: storm broadcast text');
  // tickRadio: tin công thành phát 1 lần/ngày, ghi log, đánh dấu đã báo.
  const s = freshRadio3d();
  s.listening = true;
  const ctx = { hasRadio: true, batteryCount: 5, day: 3, hour: 6, raining: false, rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 0, siegeTomorrow: true, stormTomorrow: false };
  const first = tickRadio(s, 0, 0, ctx); // chốt slot đầu, không phát bù
  assert(first.broadcasts.length === 0, 'radio tick: first listen sets slot, no catch-up broadcast');
  const second = tickRadio(s, 360, 60, ctx); // slot 6h sau
  assert(second.broadcasts.length === 1 && second.broadcasts[0].kind === 'siege', `radio tick: siege warning broadcast (got ${second.broadcasts.map((b) => b.kind)})`);
  assert(s.log.some((e) => e.kind === 'siege'), 'radio tick: siege warning in log');
  assert(s.siegeWarnedDay === 3, 'radio tick: siegeWarnedDay set');
  const third = tickRadio(s, 720, 60, ctx); // slot tiếp cùng ngày
  assert(!third.broadcasts.some((b) => b.kind === 'siege'), 'radio tick: siege warning not repeated same day');
}

// --- 10. Save/load giữa sự kiện + chơi mới -------------------------------
{
  const st = { day: 10, spawned: true, dispersed: false };
  const back = deserializeSiege(serializeSiege(st));
  assert(back.day === 10 && back.spawned === true && back.dispersed === false, 'siege save: round-trip keeps day/spawned/dispersed');
  const fresh = deserializeSiege(undefined);
  assert(fresh.day === -1 && fresh.spawned === false && fresh.dispersed === true, 'siege save: old save without field loads as no siege');
  assert(deserializeSiege({}).day === -1, 'siege save: empty object loads fresh');
}

// --- 11. Static wiring: main3d / radio3d / weather3d / zombieAi3d --------
assert(count(main3d, "from './siege3d'") >= 1, 'wiring: main3d imports siege3d');
// S7: the 21:00 warn + 22:00 spawn live in siege3d.ts
// (registerSiegeHourly); main3d only keeps the radio host check.
const siegeSrc = readFileSync('src/renderer3d/siege3d.ts', 'utf8');
assert(count(main3d, 'siegeWillHappen') >= 2, 'wiring: main3d checks siege schedule (radio host, import)');
assert(count(siegeSrc, 'siegeWillHappen(day)') >= 2, 'wiring: siege3d checks siege schedule (21:00 warn, 22:00 spawn)');
assert(count(main3d, 'stormWillHappen') >= 5, 'wiring: main3d checks storm schedule (06:00 rain, lightning, barrels, hearing, HUD)');
assert(count(main3d, 'spawnSiegeHorde') >= 2, 'wiring: main3d spawns siege horde (22:00 + load mid-siege)');
const simSrc = readFileSync('src/renderer3d/zombieSim3d.ts', 'utf8'); // S10c: horde spawn/disperse live here
assert(simSrc.includes('disperseSiegeHorde(): void'), 'wiring: zombieSim disperses horde after 05:00');
assert(main3d.includes('disperseHorde: () => zombieSim.disperseSiegeHorde()'), 'wiring: main3d wires disperse through zombieSim');
assert(count(siegeSrc, 'siege: serializeSiege(ctx.siege!.state())') >= 1, 'wiring: saveGame writes siege field');
assert(count(siegeSrc, 'deserializeSiege(data.siege)') >= 1, 'wiring: load restores siege field');
assert(count(main3d, 'siege = freshSiege3d()') >= 1, 'wiring: new character resets siege state');
assert(count(main3d, 'hearingMult') >= 1, 'wiring: AI world gets storm hearingMult');
assert(count(main3d, 'flashLightning') >= 1, 'wiring: lightning flash called');
assert(count(main3d, 'setStorm') >= 2, 'wiring: storm visuals set (06:00 + loadZone)');
assert(count(main3d, 'Đêm công thành') >= 2, 'wiring: siege toasts + HUD present');
assert(count(radio3d, "'siege'") >= 1 && count(radio3d, "'storm'") >= 1, 'wiring: radio3d has siege/storm broadcast kinds');
assert(count(radio3d, 'siegeWarnedDay') >= 3 && count(radio3d, 'stormWarnedDay') >= 3, 'wiring: radio tracks siege/storm warnings');
assert(count(weather3d, 'setStorm') >= 1 && count(weather3d, 'flashLightning') >= 1, 'wiring: weather3d has setStorm + flashLightning');
assert(count(zombieAi, 'hearingMult') >= 2, 'wiring: zombieAi3d applies hearingMult in canHear');
assert(count(zombieAi, 'redirectZombie') >= 1, 'wiring: zombieAi3d has redirectZombie (disperse + lightning flee)');
assert(count(checkAll, 'check_siege3d.mjs') >= 1, 'wiring: check_all.mjs registers check_siege3d.mjs');

console.log(`\ncheck_siege3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
