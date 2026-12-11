// check_pillar2_3d.mjs — Trụ cột 2 đợt 12: loot xác zombie + báo động
// nhà + leo cửa sổ / mảnh kính vỡ 3D.
// Runtime test qua esbuild bundle (pattern của check_autotest3d.mjs)
// cho phần thuần (src/renderer3d/pillar2_3d.ts) + static wiring
// asserts trên main3d.ts / build3d.ts / check_all.mjs.
// Fail-on-old: FAILS on master 5990a20 (không có pillar2_3d.ts,
// không có xác/báo động/leo cửa sổ trong main3d.ts).
// Run: node scripts/check_pillar2_3d.mjs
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

const out = join(tmpdir(), 'check-pillar2-3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-pillar2-3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
for (const fn of ['rollZombieRole', 'rollCorpseLoot', 'corpseLootForAge', 'isCorpseExpired', 'nearestCorpse', 'houseHasAlarm', 'houseAlarmChance', 'closestBoundaryPoint', 'windowClimbCut', 'mergeCorpseSave', 'mergeAlarmSave']) {
  assert(typeof m[fn] === 'function', `${fn} missing from pillar2_3d.ts`);
}
if (failures > 0) { // --- S6c2: tryCorpseInteract3D + trySilenceAlarm3D with mock hosts ----------
// The moved [E] actions run in node against fake worlds: corpse/alarm
// lists, toast sink. No browser, no main3d.
{
  const mkCtx = (host, over = {}) => ({
    px: 0, pz: 0, floor: 0, day: over.day ?? 1, gameMinutes: 600, nowMs: 0,
    fishing: null, shiftHeld: false, countItem: () => 0, ...host,
  });
  // Corpse: opens the loot modal for the nearest corpse in reach.
  const corpses = [{ id: 7, x: 1, z: 0, role: 'police', dayDied: 1, loot: null }];
  const opened = [];
  const ctx1 = mkCtx({ corpse: {
    corpses: () => corpses,
    zoneSlug: () => 'pho-co',
    openCorpse: (c) => { opened.push(c.id); },
    blocked: () => false,
  } });
  assert(tryCorpseInteract3D(ctx1) === true && opened.join() === '7',
    'S6c2: tryCorpseInteract3D mở modal xác gần nhất');
  assert(corpses[0].loot !== null, 'S6c2: loot xác được roll theo tuổi xác trước khi mở modal');
  // No corpse in reach: false.
  const ctx2 = mkCtx({ corpse: {
    corpses: () => [],
    zoneSlug: () => 'pho-co',
    openCorpse: (c) => { opened.push(c.id); },
    blocked: () => false,
  } });
  assert(tryCorpseInteract3D(ctx2) === false && opened.length === 1,
    'S6c2: không có xác trong tầm -> false');
  // Blocked (no map): false.
  const ctx3 = mkCtx({ corpse: {
    corpses: () => corpses,
    zoneSlug: () => 'pho-co',
    openCorpse: (c) => { opened.push(c.id); },
    blocked: () => true,
  } });
  assert(tryCorpseInteract3D(ctx3) === false, 'S6c2: chưa có map -> false');
  // Alarm: silences the ringing alarm, toast + chime.
  const alarm = { silenced: false, ringingUntilAbsMin: 6000 };
  const toasts = [];
  const ctx4 = mkCtx({ alarm: {
    ringingAlarm: () => alarm,
    buildingName: () => 'Nhà 12 Hoàng Cầu',
    chime: () => {},
    toast: (m) => { toasts.push(m); },
    persist: () => {},
  } });
  assert(trySilenceAlarm3D(ctx4) === true && alarm.silenced === true && alarm.ringingUntilAbsMin === null,
    'S6c2: trySilenceAlarm3D tắt báo động đang hú');
  assert(toasts.some((m) => m.includes('Đã tắt báo động')), 'S6c2: toast đã tắt báo động');
  // No alarm ringing: false.
  const ctx5 = mkCtx({ alarm: {
    ringingAlarm: () => null,
    buildingName: () => '',
    chime: () => {},
    toast: (m) => { toasts.push(m); },
    persist: () => {},
  } });
  assert(trySilenceAlarm3D(ctx5) === false, 'S6c2: không có báo động đang hú -> false');
}

console.log(`pillar2_3d: ${checks} checks, ${failures} failures`); process.exit(1); }
const {
  ALARM3D, CORPSE3D, WINDOWCLIMB3D,
  advanceGameClock, alarmIsRinging, alarmShouldReEmit,
  closestBoundaryPoint, corpseAgeDays, corpseLootForAge, corpsesForZone,
  hash01, houseAlarmChance, houseHasAlarm, isCorpseExpired,
  mergeAlarmSave, mergeCorpseSave, nearestCorpse, purgeExpiredCorpses,
  ringingAlarmForHouse, rollCorpseLoot, rollZombieRole, windowClimbCut,
  tryCorpseInteract3D, trySilenceAlarm3D,
} = m;

// LCG xác định để test tỉ lệ (không dùng Math.random trong check).
const lcg = (seed) => {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
};

// --- 1) hằng số (số liệu ghi rõ trong task: tỉ lệ, bán kính, thời gian) ---
assert(CORPSE3D.reach === 2.2, `CORPSE3D.reach phải là 2.2 (được ${CORPSE3D.reach})`);
assert(CORPSE3D.expireDays === 3, `xác hết hạn sau 3 ngày (được ${CORPSE3D.expireDays})`);
assert(CORPSE3D.smellRadius === 25, `mùi xác kéo zombie 25m (được ${CORPSE3D.smellRadius})`);
assert(ALARM3D.ringMinutes === 90, `còi hú 90 phút game (được ${ALARM3D.ringMinutes})`);
assert(ALARM3D.pullRadius === 60, `còi kéo zombie 60m (được ${ALARM3D.pullRadius})`);
assert(ALARM3D.reEmitMinutes === 10, `còi hú lại mỗi 10 phút game (được ${ALARM3D.reEmitMinutes})`);
assert(WINDOWCLIMB3D.cutChance === 0.35, `leo kính vỡ cứa tay 35% (được ${WINDOWCLIMB3D.cutChance})`);
assert(WINDOWCLIMB3D.clearMinutes === 5, `dọn mảnh kính 5 phút game (được ${WINDOWCLIMB3D.clearMinutes})`);
assert(WINDOWCLIMB3D.smashNoise === 28, `đập kính ồn 28m = ZAI.windowSmashNoise (được ${WINDOWCLIMB3D.smashNoise})`);
assert(WINDOWCLIMB3D.glovesId === 'gloves', `găng tay check theo id 'gloves' của A3 (được ${WINDOWCLIMB3D.glovesId})`);

// --- 2) hash01 xác định trong [0,1) ---
assert(hash01('pho-co:12') === hash01('pho-co:12'), 'hash01 phải xác định (cùng input -> cùng output)');
assert(hash01('pho-co:12') !== hash01('pho-co:13'), 'hash01 phải khác nhau giữa các nhà');
assert(hash01('a') >= 0 && hash01('a') < 1, 'hash01 phải trong [0,1)');

// --- 3) roll nghề zombie: dân thường nhiều nhất, công an 15%, y tế 10% ---
{
  const rnd = lcg(42);
  const roles = {};
  for (let i = 0; i < 2000; i++) { const r = rollZombieRole(rnd); roles[r] = (roles[r] ?? 0) + 1; }
  assert(roles.police >= 240 && roles.police <= 360, `công an ~15% (được ${roles.police}/2000)`);
  assert(roles.medic >= 140 && roles.medic <= 260, `y tế ~10% (được ${roles.medic}/2000)`);
  assert(roles.worker >= 340 && roles.worker <= 460, `công nhân ~20% (được ${roles.worker}/2000)`);
  assert(roles.civilian >= 1020 && roles.civilian <= 1180, `dân thường ~55% (được ${roles.civilian}/2000)`);
}

// --- 4) roll loot xác: luôn >= 1 stack, id phải có trong catalog, đúng nghề ---
const KNOWN_IDS = new Set(['ammo9', 'shells', 'bandage', 'pistol', 'cloth', 'scrap', 'antibiotic', 'painkillers', 'water_bottle', 'nails', 'plank', 'tape', 'canned_food', 'rice', 'noodles']);
{
  for (const role of ['police', 'medic', 'civilian', 'worker']) {
    const rnd = lcg(7);
    for (let i = 0; i < 200; i++) {
      const loot = rollCorpseLoot(role, rnd);
      assert(loot.length >= 1, `xác ${role} roll ra 0 món (phải luôn >= 1 stack)`);
      for (const s of loot) {
        assert(KNOWN_IDS.has(s.id), `loot xác ${role} có id lạ '${s.id}' (không có trong catalog main3d ITEMS)`);
        assert(Number.isInteger(s.qty) && s.qty >= 1, `loot xác ${role}: qty ${s.qty} của ${s.id} phải là số nguyên >= 1`);
      }
    }
  }
  // Xác cảnh sát: đạn 9mm thường gặp (> 60%), súng lục hiếm (< 20%).
  const rnd = lcg(99);
  let ammo = 0, gun = 0;
  for (let i = 0; i < 500; i++) {
    const loot = rollCorpseLoot('police', rnd);
    if (loot.some((s) => s.id === 'ammo9')) ammo++;
    if (loot.some((s) => s.id === 'pistol')) gun++;
  }
  assert(ammo > 300, `xác công an phải hay có đạn 9mm (>60%, được ${ammo}/500)`);
  assert(gun < 100, `xác công an có súng lục phải hiếm (<20%, được ${gun}/500)`);
  // Xác y tế: băng gạc thường gặp (> 60%).
  const rnd2 = lcg(5);
  let band = 0;
  for (let i = 0; i < 500; i++) if (rollCorpseLoot('medic', rnd2).some((s) => s.id === 'bandage')) band++;
  assert(band > 300, `xác y tế phải hay có băng gạc (>60%, được ${band}/500)`);
}

// --- 5) thối xác theo ngày: ngày 2+ mất đồ ăn, ngày 3+ còn một nửa, không bao giờ trống ---
{
  const fresh = [{ id: 'canned_food', qty: 2 }, { id: 'cloth', qty: 3 }, { id: 'ammo9', qty: 8 }];
  assert(JSON.stringify(corpseLootForAge(fresh, 0)) === JSON.stringify(fresh), 'xác ngày 0: loot nguyên');
  const aged1 = corpseLootForAge(fresh, 1);
  assert(!aged1.some((s) => s.id === 'canned_food'), 'xác ngày 2 (age 1): đồ ăn đã ôi, phải bỏ');
  assert(aged1.some((s) => s.id === 'cloth' && s.qty === 3), 'xác ngày 2: vải chưa giảm');
  const aged2 = corpseLootForAge(fresh, 2);
  assert(aged2.find((s) => s.id === 'cloth').qty === 2, 'xác ngày 3 (age 2): vải 3 -> 2 (một nửa, làm tròn lên)');
  assert(aged2.find((s) => s.id === 'ammo9').qty === 4, 'xác ngày 3: đạn 8 -> 4');
  const onlyFood = corpseLootForAge([{ id: 'canned_food', qty: 1 }], 2);
  assert(onlyFood.length === 1 && onlyFood[0].id === 'cloth', 'xác chỉ còn đồ ăn thì thối xong vẫn còn 1 Vải (không bao giờ trống)');
}
assert(corpseAgeDays(1, 1) === 0, 'xác chết hôm nay thì age 0');
assert(corpseAgeDays(1, 3) === 2, 'xác chết ngày 1, hôm nay ngày 3 thì age 2');
assert(corpseAgeDays(5, 3) === 0, 'lùi ngày (debug) thì age kẹp 0, không âm');
assert(!isCorpseExpired(1, 3), 'xác ngày 1 chưa hết hạn ở ngày 3 (3 ngày: 1->4)');
assert(isCorpseExpired(1, 4), 'xác ngày 1 hết hạn ở ngày 4');

// --- 6) nearestCorpse / corpsesForZone / purge: đúng quận, chưa hết hạn, còn đồ, trong tầm ---
{
  const list = [
    { id: 1, zone: 'hoang-cau', x: 2, z: 0, dayDied: 3, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] },
    { id: 2, zone: 'pho-co', x: 0, z: 0, dayDied: 3, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] },
    { id: 3, zone: 'hoang-cau', x: 1, z: 0, dayDied: 3, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] },
    { id: 4, zone: 'hoang-cau', x: 0.5, z: 0, dayDied: 3, role: 'civilian', loot: [] },
    { id: 5, zone: 'hoang-cau', x: 0.2, z: 0, dayDied: 1, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] },
  ];
  assert(nearestCorpse(list, 'hoang-cau', 0, 0, 1)?.id === 5, 'ngày 1: xác gần nhất là id 5 (0,2m), xác hết đồ id 4 bị bỏ qua');
  assert(nearestCorpse(list, 'hoang-cau', 0, 0, 4)?.id === 3, 'ngày 4: id 5 hết hạn (chết ngày 1), gần nhất còn đồ là id 3 (1m)');
  assert(nearestCorpse(list, 'pho-co', 0, 0, 1)?.id === 2, 'xác theo quận, không theo người chơi qua cổng');
  assert(nearestCorpse(list, 'hoang-cau', 100, 100, 1) === null, 'xa hơn tầm lục 2,2m thì không có xác gần');
  assert(corpsesForZone(list, 'hoang-cau', 4).length === 3, 'corpsesForZone ngày 4: id 1 + id 3 + id 4 (id 5 hết hạn)');
  assert(purgeExpiredCorpses(list, 4).length === 4, 'purge ngày 4: chỉ dọn id 5 hết hạn');
  assert(purgeExpiredCorpses(list, 1).length === 5, 'purge ngày 1: chưa xác nào hết hạn');
}

// --- 7) báo động: tỉ lệ theo quận + nhà giàu, hash xác định ---
{
  const poor = { h: 3, cat: 'house' };
  const rich = { h: 12, cat: 'commercial' };
  assert(houseAlarmChance('pho-co', poor) === 0.35, `phố cổ 35% (được ${houseAlarmChance('pho-co', poor)})`);
  assert(houseAlarmChance('hoang-cau', poor) === 0.2, `hoàng cầu 20% (được ${houseAlarmChance('hoang-cau', poor)})`);
  assert(houseAlarmChance('ga-hanoi', poor) === 0.25, `ga hà nội 25% (được ${houseAlarmChance('ga-hanoi', poor)})`);
  assert(houseAlarmChance('bach-mai', poor) === 0.22, `bạch mai 22% (được ${houseAlarmChance('bach-mai', poor)})`);
  assert(houseAlarmChance('pho-co', rich) === 0.5, `phố cổ nhà giàu chạm trần 50% (được ${houseAlarmChance('pho-co', rich)})`);
  assert(houseAlarmChance('hoang-cau', { h: 12, cat: 'house' }) === 0.35, 'nhà cao >= 9m +15pp');
  assert(houseHasAlarm('pho-co', 7, poor) === houseHasAlarm('pho-co', 7, poor), 'nhà có báo động phải ổn định giữa các lần vào quận');
  // Thống kê: phố cổ phải có báo động nhiều hơn hoàng cầu (hash FNV đều).
  let pc = 0, hc = 0;
  for (let i = 0; i < 2000; i++) {
    if (houseHasAlarm('pho-co', i, poor)) pc++;
    if (houseHasAlarm('hoang-cau', i, poor)) hc++;
  }
  assert(pc >= 560 && pc <= 840, `phố cổ ~35% (được ${pc}/2000)`);
  assert(hc >= 280 && hc <= 520, `hoàng cầu ~20% (được ${hc}/2000)`);
  assert(pc > hc, `phố cổ (${pc}) phải có báo động nhiều hơn hoàng cầu (${hc})`);
}
{
  const a = { zone: 'hoang-cau', bIdx: 3, ringingUntilAbsMin: 1000, silenced: false, lastPullAbsMin: 900 };
  assert(alarmIsRinging(a, 999), 'còi còn hú trước mốc tắt');
  assert(!alarmIsRinging(a, 1000), 'còi tắt đúng mốc');
  assert(!alarmIsRinging({ ...a, silenced: true }, 999), 'đã tắt tay thì không hú nữa');
  assert(!alarmShouldReEmit(a, 905), 'chưa tới 10 phút thì không hú lại');
  assert(alarmShouldReEmit(a, 910), 'đủ 10 phút thì hú lại');
  assert(ringingAlarmForHouse([a], 'hoang-cau', 3, 999) === a, 'tìm được còi đang hú của nhà');
  assert(ringingAlarmForHouse([a], 'pho-co', 3, 999) === null, 'còi theo quận');
  assert(ringingAlarmForHouse([a], 'hoang-cau', 3, 1000) === null, 'còi hết giờ thì không tìm thấy');
}

// --- 8) leo cửa sổ: điểm biên + pháp tuyến ra ngoài ---
{
  const poly = [[0, 0], [10, 0], [10, 8], [0, 8]];
  const p1 = closestBoundaryPoint(poly, 9.2, 4);
  assert(Math.abs(p1.x - 10) < 0.01 && Math.abs(p1.z - 4) < 0.01, `điểm biên gần nhất phải là (10,4) (được ${p1.x},${p1.z})`);
  assert(p1.nx === 1 && p1.nz === 0, `pháp tuyến tường phải hướng ra ngoài +x (được ${p1.nx},${p1.nz})`);
  assert(Math.abs(p1.dist - 0.8) < 0.01, `khoảng cách tới tường phải là 0,8m (được ${p1.dist})`);
  const p2 = closestBoundaryPoint(poly, -1, 4);
  assert(p2.nx === -1, `đứng ngoài tường trái thì pháp tuyến -x (được ${p2.nx})`);
  const p3 = closestBoundaryPoint(poly, 5, 0.5);
  assert(Math.abs(p3.z) < 0.01 && p3.nz === -1, `tường dưới thì pháp tuyến -z (được ${p3.nz})`);
}
assert(windowClimbCut(() => 0.1, false) === true, 'leo kính vỡ chưa dọn, roll 0,1 < 35% thì cứa tay');
assert(windowClimbCut(() => 0.9, false) === false, 'roll 0,9 > 35% thì không cứa');
assert(windowClimbCut(() => 0.01, true) === false, 'có găng tay thì không cứa tay dù roll thấp');

// --- 9) đồng hồ game: cộng phút tràn ngày ---
{
  const c = advanceGameClock(1, 23 * 60, 120);
  assert(c.day === 2 && c.gameMinutes === 60, `23:00 + 120 phút phải sang ngày 2 01:00 (được ngày ${c.day} ${c.gameMinutes})`);
  const c2 = advanceGameClock(1, 100, 5);
  assert(c2.day === 1 && c2.gameMinutes === 105, 'cộng trong ngày thì không sang ngày');
}

// --- 10) merge save: bỏ entry xấu / trùng / hết hạn / đã tắt ---
{
  const today = 5;
  const merged = mergeCorpseSave([], [
    { id: 1, zone: 'hoang-cau', x: 1, z: 2, dayDied: 5, role: 'police', loot: [{ id: 'ammo9', qty: 3 }] },
    { id: 1, zone: 'hoang-cau', x: 1, z: 2, dayDied: 5, role: 'police', loot: [{ id: 'ammo9', qty: 3 }] },
    { id: 2, zone: 'hoang-cau', x: 1, z: 2, dayDied: 1, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] },
    { id: 3, zone: 'hoang-cau', x: 1, z: 2, dayDied: 5, role: 'civilian', loot: [] },
    { id: 'x', zone: 'hoang-cau', x: 1, z: 2, dayDied: 5, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] },
    { id: 4, x: 1, z: 2, dayDied: 5, role: 'worker', loot: [{ id: 'scrap', qty: 1 }] },
  ], 'pho-co', today);
  assert(merged.length === 2, `merge xác: chỉ giữ id 1 + id 4 (fallback zone) (được ${merged.length})`);
  assert(merged.find((c) => c.id === 4)?.zone === 'pho-co', 'xác thiếu zone thì lấy fallbackZone');
  assert(mergeCorpseSave([{ id: 9, zone: 'hoang-cau', x: 0, z: 0, dayDied: 5, role: 'civilian', loot: [{ id: 'cloth', qty: 1 }] }], null, 'pho-co', today).length === 1, 'save cũ thiếu field corpses thì giữ store');
  const alarms = mergeAlarmSave([], [
    { zone: 'hoang-cau', bIdx: 1, ringingUntilAbsMin: 5000, silenced: false, lastPullAbsMin: 1000 },
    { zone: 'hoang-cau', bIdx: 2, ringingUntilAbsMin: 5000, silenced: true, lastPullAbsMin: 1000 },
    { zone: 'hoang-cau', bIdx: 3, ringingUntilAbsMin: 500, silenced: false, lastPullAbsMin: 100 },
    { zone: 'hoang-cau', bIdx: 1, ringingUntilAbsMin: 5000, silenced: false, lastPullAbsMin: 1000 },
  ], 'pho-co', 1000);
  assert(alarms.length === 1 && alarms[0].bIdx === 1, `merge còi: chỉ giữ nhà đang hú, chưa tắt, không trùng (được ${alarms.length})`);
}

// --- 11) wiring tĩnh trên main3d.ts / build3d.ts / check_all.mjs ---
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8'); // S10b: damageZombie sống ở đây, xác tạo qua host onZombieKilled
const pillar2Src = readFileSync('src/renderer3d/pillar2_3d.ts', 'utf8'); // S6c2: corpse/alarm entries + try*3D live here
const build = readFileSync('src/renderer3d/build3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const auto = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
assert(main.includes("from './pillar2_3d'"), 'main3d phải import pillar2_3d');
assert(main.includes('addCorpseForZombie'), 'main3d phải có addCorpseForZombie (zombie chết -> xác)');
assert(combatSrc.includes('onZombieKilled') && main.includes('addCorpseForZombie(zb as Zombie3D)'), 'damageZombie phải tạo xác khi zombie chết');
assert(!main.includes("if (Math.random() < 0.25) {\n      if (addItem('cloth', 1)) showToast('+1 Vải sạch từ xác zombie');"), 'không còn +1 Vải ngẫu nhiên 25% khi giết zombie (đã thay bằng xác lục)');
assert(pillar2Src.includes('export function tryCorpseInteract3D'), 'pillar2_3d phải có tryCorpseInteract3D (slot 11, S6c2 dời từ main3d)');
assert(pillar2Src.includes('export function trySilenceAlarm3D'), 'pillar2_3d phải có trySilenceAlarm3D (slot 12, S6c2 dời từ main3d)');
assert(build.includes('function tryClimbWindow3D'), 'build3d phải có tryClimbWindow3D (leo cửa sổ, S6a dời từ main3d)');
assert(build.includes('if (host.nearestStairwell()) return false;'), 'tryWindowInteract3D phải nhường [E] cho cầu thang khi đứng ở cầu thang (không đập kính/leo thay vì lên tầng)');
assert(main.includes('maybeTriggerHouseAlarm'), 'main3d phải có maybeTriggerHouseAlarm (đột nhập hú còi)');
assert(main.includes("ev.type === 'doorBroken'") && count(main, 'maybeTriggerHouseAlarm(ev.bIdx') >= 2, 'zombie phá cửa + đập vỡ kính đều phải kích báo động');
assert(pillar2Src.includes('corpses: ctx.corpses!.corpses()') && pillar2Src.includes('alarms: ctx.alarms!.alarms().filter((a) => !a.silenced'), 'saveGame phải ghi field corpses + alarms (optional, không bump v5)');
assert(pillar2Src.includes('mergeCorpseSave([], data.corpses') && pillar2Src.includes('mergeAlarmSave([], data.alarms'), 'loadZone phải restore corpses + alarms');
assert(main.includes('refreshCorpseVisuals()'), 'loadZone / newgame phải vẽ lại visual xác');
assert(main.includes('tickPillar2()'), 'animate phải gọi tickPillar2 (dọn xác hết hạn + hú lại)');
assert(main.includes('clearedShardsLive'), 'main3d phải giữ live set mảnh kính đã dọn');
assert(main.includes("openLootModal(`corpse:${c.id}`"), 'lục xác phải mở loot modal bằng presetLoot (như thùng tiếp tế)');
assert(main.includes("const corpseMatch = /^corpse:(\\d+)$/"), 'modal lục hết xác phải dọn xác khỏi store');
assert(auto.includes('pillar2: () => this.autotestPillar2()'), 'tests map phải có test pillar2 (S11)');
assert(auto.includes('async autotestPillar2('), 'autotest3d.ts phải định nghĩa autotestPillar2 (S11)');
assert(auto.includes("'pillar2'"), 'AUTOTEST_NAMES phải có pillar2');
assert(build.includes('shardsCleared'), 'BarricadeSave phải có field shardsCleared (tận dụng store đợt 10, không store mới)');
assert(checkAll.includes('check_pillar2_3d.mjs'), 'check_all.mjs phải đăng ký check_pillar2_3d.mjs');

console.log(`pillar2_3d: ${checks} checks, ${failures} failures`);
if (failures > 0) process.exit(1);
console.log('pillar2_3d: OK');
