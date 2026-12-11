// Loot theo mùa + Tết Hà Nội 3D (loop7-seasonal): lịch game thật
// (ngày 1 = 1/1/2026, Tết Mùng 1 = 17/2 = ngày 48), trọng số loot
// đổi theo mùa Hà Nội, loot Tết chỉ trong tuần Tết (ngày 45–55),
// 4 món mới có hiệu ứng thật, loot hồi 7 ngày roll theo mùa HIỆN
// TẠI (không phải mùa lúc lục lần đầu), radio nhắc mùa/Tết.
// Fail-on-old: FAILS on master 2fedc46 (no seasonal3d.ts, no Tet
// loot, no seasonal weights, no new items).
// Run: node scripts/check_seasonal3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// mulberry32 — deterministic, so the rate pins below are stable.
const rng32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

function bundle(entry, outName) {
  const out = join(tmpdir(), outName);
  buildSync({ entryPoints: [entry], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  return import(pathToFileURL(out).href + `?v=${Date.now()}`);
}

let S, L, V, R, C, B;
try {
  [S, L, V, R, C, B] = await Promise.all([
    bundle('src/renderer3d/seasonal3d.ts', 'seasonal3d-bundle.mjs'),
    bundle('src/renderer3d/loot3d.ts', 'loot3d-seasonal-bundle.mjs'),
    bundle('src/renderer3d/survival3d.ts', 'survival3d-seasonal-bundle.mjs'),
    bundle('src/renderer3d/radio3d.ts', 'radio3d-seasonal-bundle.mjs'),
    bundle('src/renderer3d/cooking3d.ts', 'cooking3d-seasonal-bundle.mjs'),
    bundle('src/renderer3d/barter3d.ts', 'barter3d-seasonal-bundle.mjs'),
  ]);
} catch (e) {
  console.log(`FAIL  seasonal3d: bundle failed (old code has no seasonal3d.ts): ${e.message}`);
  process.exit(1);
}
for (const [name, fn] of [
  ['gameDateForDay', S.gameDateForDay], ['seasonKeyForDay', S.seasonKeyForDay],
  ['isHumidSeasonDay', S.isHumidSeasonDay], ['isTetDay', S.isTetDay],
  ['seasonLabelForDay', S.seasonLabelForDay], ['ambientCForMonth', S.ambientCForMonth],
  ['rollContainerLoot', L.rollContainerLoot], ['rollContainerLootRefill', L.rollContainerLootRefill],
  ['openContainerLoot', L.openContainerLoot], ['stampContainerLooted', L.stampContainerLooted],
  ['seasonForDay', V.seasonForDay], ['tickDeepSurvival', V.tickDeepSurvival],
  ['createDeepSurvival', V.createDeepSurvival],
  ['seasonalWeatherSuffix', R.seasonalWeatherSuffix], ['buildBroadcastText', R.buildBroadcastText],
  ['barterUnitValue', B.barterUnitValue],
]) {
  if (typeof fn !== 'function') {
    console.log(`FAIL  seasonal3d: ${name} is not exported`);
    process.exit(1);
  }
}
const { gameDateForDay, seasonKeyForDay, isHumidSeasonDay, isTetDay, seasonLabelForDay } = S;
const { rollContainerLoot, rollContainerLootRefill, openContainerLoot, stampContainerLooted } = L;

// --- 1. Lịch dương thật từ mốc 1/1/2026 ------------------------------------
const d1 = gameDateForDay(1);
check('day 1 = 1/1/2026', d1.year === 2026 && d1.month === 1 && d1.dayOfMonth === 1, JSON.stringify(d1));
const d48 = gameDateForDay(48);
check('day 48 = 17/2/2026 (Mùng 1 Tết Bính Ngọ)', d48.year === 2026 && d48.month === 2 && d48.dayOfMonth === 17, JSON.stringify(d48));
const d45 = gameDateForDay(45);
check('day 45 = 14/2/2026 (đầu tuần Tết)', d45.month === 2 && d45.dayOfMonth === 14, JSON.stringify(d45));
const d55 = gameDateForDay(55);
check('day 55 = 24/2/2026 (cuối tuần Tết)', d55.month === 2 && d55.dayOfMonth === 24, JSON.stringify(d55));
check('day 32 = 1/2/2026 (tháng 1 có 31 ngày)', gameDateForDay(32).month === 2 && gameDateForDay(32).dayOfMonth === 1, JSON.stringify(gameDateForDay(32)));
check('day 60 = 1/3/2026 (tháng 2/2026 có 28 ngày)', gameDateForDay(60).month === 3 && gameDateForDay(60).dayOfMonth === 1, JSON.stringify(gameDateForDay(60)));
check('day 150 = 30/5/2026 (mùa mưa)', gameDateForDay(150).month === 5 && gameDateForDay(150).dayOfMonth === 30, JSON.stringify(gameDateForDay(150)));
check('day 365 = 31/12/2026', gameDateForDay(365).month === 12 && gameDateForDay(365).dayOfMonth === 31, JSON.stringify(gameDateForDay(365)));
check('day 366 = 1/1/2027 (sang năm mới)', gameDateForDay(366).year === 2027 && gameDateForDay(366).month === 1 && gameDateForDay(366).dayOfMonth === 1, JSON.stringify(gameDateForDay(366)));

// --- 2. Mùa Hà Nội theo tháng ----------------------------------------------
check('mùa mưa = tháng 5–10 (day 150, 200)', seasonKeyForDay(150) === 'rainy' && seasonKeyForDay(200) === 'rainy', `${seasonKeyForDay(150)}/${seasonKeyForDay(200)}`);
check('mùa lạnh = tháng 11–4 (day 10, 330)', seasonKeyForDay(10) === 'cold' && seasonKeyForDay(330) === 'cold', `${seasonKeyForDay(10)}/${seasonKeyForDay(330)}`);
check('nồm ẩm = tháng 2–4 (day 48, 60, 100)', isHumidSeasonDay(48) && isHumidSeasonDay(60) && isHumidSeasonDay(100), `${isHumidSeasonDay(48)}/${isHumidSeasonDay(60)}/${isHumidSeasonDay(100)}`);
check('không nồm ngoài tháng 2–4 (day 10, 150, 200)', !isHumidSeasonDay(10) && !isHumidSeasonDay(150) && !isHumidSeasonDay(200), '');
check('Tết = ngày 45–55 (44 không, 56 không)', !isTetDay(44) && isTetDay(45) && isTetDay(48) && isTetDay(55) && !isTetDay(56), '');
check('nhãn HUD: Tết ngày 48, Nồm ngày 60, Mưa ngày 150, Lạnh ngày 10',
  seasonLabelForDay(48) === '🧧 Tết' && seasonLabelForDay(60) === 'Mùa Nồm'
  && seasonLabelForDay(150) === 'Mùa Mưa' && seasonLabelForDay(10) === 'Mùa Lạnh',
  `${seasonLabelForDay(48)} / ${seasonLabelForDay(60)} / ${seasonLabelForDay(150)} / ${seasonLabelForDay(10)}`);

// --- 3. seasonForDay theo lịch thật (thay chu kỳ 28 ngày giả) --------------
{
  const jan = V.seasonForDay(10), mar = V.seasonForDay(60), jun = V.seasonForDay(150), jul = V.seasonForDay(200);
  check('seasonForDay: tháng 1 lạnh 17°C', jan.name === 'Lạnh' && jan.ambientC === 17, `${jan.name} ${jan.ambientC}`);
  check('seasonForDay: tháng 3 nồm 22°C', mar.name === 'Nồm' && mar.ambientC === 22, `${mar.name} ${mar.ambientC}`);
  check('seasonForDay: tháng 5 mưa 28°C', jun.name === 'Mưa' && jun.ambientC === 28, `${jun.name} ${jun.ambientC}`);
  check('seasonForDay: tháng 7 mưa 30°C (nóng nhất)', jul.name === 'Mưa' && jul.ambientC === 30, `${jul.name} ${jul.ambientC}`);
}

// --- 4. Áo mưa chặn ướt thật (tickDeepSurvival) ----------------------------
{
  const dry = V.createDeepSurvival();
  const wet = V.createDeepSurvival();
  V.tickDeepSurvival(dry, 10, 150, true, false, false, false, 0);
  V.tickDeepSurvival(wet, 10, 150, true, false, false, false, 0.7);
  check('áo mưa: ướt sau 10s mưa có áo mưa = 30% khi không có (65 -> 19.5)',
    Math.abs(dry.wetness - 65) < 0.01 && Math.abs(wet.wetness - 19.5) < 0.01,
    `${dry.wetness} / ${wet.wetness}`);
}

// --- 5. Trọng số loot đổi theo mùa (Monte Carlo, N=20000) ------------------
const KINDS = ['fridge', 'cupboard', 'wardrobe', 'shelf', 'desk', 'counter', 'trunk'];
function lootRates(day, n = 20000, seed = 20260217) {
  const rng = rng32(seed);
  const counts = {};
  let pistol = 0, shotgun = 0;
  for (let i = 0; i < n; i++) {
    const loot = rollContainerLoot(KINDS[i % KINDS.length], false, rng, 1, day);
    for (const st of loot) counts[st.id] = (counts[st.id] ?? 0) + 1;
    if (loot.some((s) => s.id === 'pistol')) pistol++;
    if (loot.some((s) => s.id === 'shotgun')) shotgun++;
  }
  const rate = (id) => (counts[id] ?? 0) / n;
  return { rate, pistol: pistol / n, shotgun: shotgun / n };
}
{
  const cold = lootRates(10);    // tháng 1: lạnh, không nồm
  const humid = lootRates(60);   // tháng 3: lạnh + nồm
  const rainy = lootRates(150);  // tháng 5: mưa
  check('mưa: áo mưa nhiều hơn lạnh >2x (0.04 -> ~0.12)',
    rainy.rate('raincoat') > cold.rate('raincoat') * 2 && rainy.rate('raincoat') >= 0.08,
    `${rainy.rate('raincoat').toFixed(3)} vs ${cold.rate('raincoat').toFixed(3)}`);
  check('lạnh: cà-phê nhiều hơn mưa >1.5x (đồ uống nóng)',
    cold.rate('coffee') > rainy.rate('coffee') * 1.5,
    `${cold.rate('coffee').toFixed(3)} vs ${rainy.rate('coffee').toFixed(3)}`);
  check('lạnh: vải (chăn/áo ấm) nhiều hơn mưa',
    cold.rate('cloth') > rainy.rate('cloth') + 0.03,
    `${cold.rate('cloth').toFixed(3)} vs ${rainy.rate('cloth').toFixed(3)}`);
  check('nồm: thuốc giảm đau nhiều hơn lạnh khô >1.2x',
    humid.rate('painkillers') > cold.rate('painkillers') * 1.2,
    `${humid.rate('painkillers').toFixed(3)} vs ${cold.rate('painkillers').toFixed(3)}`);
  check('nồm: vitamin nhiều hơn lạnh khô >1.2x',
    humid.rate('vitamins') > cold.rate('vitamins') * 1.2,
    `${humid.rate('vitamins').toFixed(3)} vs ${cold.rate('vitamins').toFixed(3)}`);
  check('nồm: gạo khô nhiều hơn mùa mưa >1.2x',
    humid.rate('rice') > rainy.rate('rice') * 1.2,
    `${humid.rate('rice').toFixed(3)} vs ${rainy.rate('rice').toFixed(3)}`);
  check('mưa: đèn pin ít hơn lạnh (đồ điện ít hơn một chút)',
    rainy.rate('flashlight') < cold.rate('flashlight'),
    `${rainy.rate('flashlight').toFixed(3)} vs ${cold.rate('flashlight').toFixed(3)}`);
  // Súng KHÔNG đổi theo mùa (đã cân bằng ở các đợt trước).
  for (const [label, r] of [['lạnh', cold], ['nồm', humid], ['mưa', rainy]]) {
    check(`súng không đổi theo mùa (${label}): lục ~10%`, r.pistol >= 0.08 && r.pistol <= 0.12, r.pistol.toFixed(3));
    check(`súng không đổi theo mùa (${label}): shotgun ~5%`, r.shotgun >= 0.03 && r.shotgun <= 0.07, r.shotgun.toFixed(3));
  }
}

// --- 6. Loot Tết chỉ trong tuần Tết -----------------------------------------
{
  const tet = lootRates(50); // 19/2, trong tuần Tết
  check('Tết: bánh chưng ~40% tủ nhà (≥25%)', tet.rate('banh_chung') >= 0.25, tet.rate('banh_chung').toFixed(3));
  check('Tết: mứt Tết ~35% tủ nhà (≥20%)', tet.rate('mut_tet') >= 0.2, tet.rate('mut_tet').toFixed(3));
  check('Tết: bao lì xì ~25% tủ nhà (≥12%)', tet.rate('li_xi') >= 0.12, tet.rate('li_xi').toFixed(3));
  for (const day of [10, 200]) {
    const r = lootRates(day);
    check(`ngoài Tết (ngày ${day}): KHÔNG có bánh chưng/mứt/lì xì`,
      r.rate('banh_chung') === 0 && r.rate('mut_tet') === 0 && r.rate('li_xi') === 0,
      `${r.rate('banh_chung')}/${r.rate('mut_tet')}/${r.rate('li_xi')}`);
  }
  // Cốp xe không phải tủ nhà dân — Tết cũng không có đồ Tết.
  const rng = rng32(99);
  let tetInTrunk = 0;
  for (let i = 0; i < 5000; i++) {
    const loot = rollContainerLoot('trunk', false, rng, 1, 50);
    if (loot.some((s) => s.id === 'banh_chung' || s.id === 'mut_tet' || s.id === 'li_xi')) tetInTrunk++;
  }
  check('Tết: cốp xe (trunk) KHÔNG có đồ Tết', tetInTrunk === 0, String(tetInTrunk));
}

// --- 7. Loot hồi 7 ngày roll theo mùa HIỆN TẠI ------------------------------
{
  const rng = rng32(4242);
  const n = 20000;
  let rainCold = 0, rainRainy = 0;
  for (let i = 0; i < n; i++) {
    if (rollContainerLootRefill(KINDS[i % KINDS.length], false, rng, 10).some((s) => s.id === 'raincoat')) rainCold++;
    if (rollContainerLootRefill(KINDS[i % KINDS.length], false, rng, 150).some((s) => s.id === 'raincoat')) rainRainy++;
  }
  check('refill: áo mưa mùa mưa nhiều hơn refill mùa lạnh >1.8x',
    rainRainy / n > (rainCold / n) * 1.8, `${(rainRainy / n).toFixed(3)} vs ${(rainCold / n).toFixed(3)}`);
  // Tích hợp: lục tủ ngày 10 (lạnh) -> +7 ngày sang mùa mưa (ngày
  // 157 = 6/6) thì refill, không phải chờ thêm.
  const contents = new Map(), days = new Map();
  const rng2 = rng32(7);
  const fresh = openContainerLoot(contents, days, 'k:1:1', 'fridge', false, 10, rng2);
  check('tích hợp: mở tủ ngày 10 -> fresh', fresh.outcome === 'fresh', fresh.outcome);
  stampContainerLooted(days, 'k:1:1', 10);
  contents.set('k:1:1', []); // mô phỏng "lấy hết đồ" (như lootrespawn check)
  const waiting = openContainerLoot(contents, days, 'k:1:1', 'fridge', false, 16, rng2);
  check('tích hợp: mở lại ngày 16 (<7 ngày) -> waiting', waiting.outcome === 'waiting', waiting.outcome);
  const refill = openContainerLoot(contents, days, 'k:1:1', 'fridge', false, 157, rng2);
  check('tích hợp: mở lại ngày 157 (mùa mưa, đủ 7 ngày) -> refill', refill.outcome === 'refill', refill.outcome);
}

// --- 8. Món mới: hiệu ứng thật + hạn hỏng + giá barter ----------------------
check('bánh chưng hỏng sau 4 ngày (SPOIL_DAYS_3D)', C.SPOIL_DAYS_3D.banh_chung === 4, String(C.SPOIL_DAYS_3D.banh_chung));
check('mứt Tết là đồ khô, không hỏng (không có trong SPOIL_DAYS_3D)', !('mut_tet' in C.SPOIL_DAYS_3D), '');
check('main3d: ăn bánh chưng +40 Đói (tươi)', main3d.includes("id === 'banh_chung'") && main3d.includes('? 40 : r.food'), '');
check('main3d: ăn mứt Tết +15 Đói', main3d.includes("id === 'mut_tet'") && main3d.includes('state.food + 15'), '');
check('main3d: áo mưa chặn ướt qua tickDeepSurvival (raincoatWetBlock)',
  main3d.includes("countItem('raincoat') > 0 ? SEASONAL3D.raincoatWetBlock : 0"), '');
check('main3d: mở lì xì ra 1–2 món nhỏ (pool + 30% ra 2)',
  main3d.includes("id === 'li_xi'") && main3d.includes('Math.random() < 0.3 ? 2 : 1'), '');
check('barter: bánh chưng/mứt/lì xì/áo mưa đều có giá đổi',
  B.barterUnitValue('banh_chung', 'food', 0.8) > 0 && B.barterUnitValue('mut_tet', 'food', 0.2) > 0
  && B.barterUnitValue('li_xi', 'mat', 0.05) > 0 && B.barterUnitValue('raincoat', 'mat', 0.6) > 0,
  `${B.barterUnitValue('banh_chung', 'food', 0.8)}/${B.barterUnitValue('mut_tet', 'food', 0.2)}/${B.barterUnitValue('li_xi', 'mat', 0.05)}/${B.barterUnitValue('raincoat', 'mat', 0.6)}`);

// --- 9. HUD + toast Tết + đèn lồng + nồm ôi sớm (static wiring) ------------
// UI đợt 2 — đồng hồ HUD: thứ + ngày/tháng + Ngày N (không còn
// "Tháng M" riêng — tháng đã nằm trong "d/m"), Tết vẫn qua
// seasonLabelForDay.
check('HUD: đồng hồ hiện thứ + ngày/tháng + Ngày N (Thứ Năm, 1/1 · Ngày N · 🧧 Tết)',
  main3d.includes('gameDateForDay(state.day)') && main3d.includes('seasonLabelForDay(state.day)')
  && main3d.includes('weekdayVi(state.day)') && main3d.includes('gd.dayOfMonth}/${gd.month}'), '');
check('toast Tết: sang ngày 45 đúng câu "🧧 Tết đến — nhà nhà có bánh chưng, mứt Tết trong tủ"',
  main3d.includes("🧧 Tết đến — nhà nhà có bánh chưng, mứt Tết trong tủ"), '');
check('toast Mùng 1: ngày 48 (Mùng 1 Tết Bính Ngọ 2026)',
  main3d.includes('Mùng 1 Tết Bính Ngọ 2026'), '');
check('đèn lồng đỏ tuần Tết: refreshTetLanterns theo ngày/quận',
  main3d.includes('refreshTetLanterns') && main3d.includes('isTetDay(state.day)')
  && main3d.includes('0xe03131'), '');
check('mùa nồm: đồ ăn lục được ôi sớm 1 ngày (noteAcquired lùi ngày)',
  main3d.includes('isHumidSeasonDay(state.day)') && main3d.includes('state.day - 1'), '');
check('radio: tin thời tiết nhắc Tết/mùa (seasonalWeatherSuffix)',
  R.seasonalWeatherSuffix(50).includes('Tết') && R.seasonalWeatherSuffix(150).includes('mùa mưa')
  && R.seasonalWeatherSuffix(60).includes('nồm') && R.seasonalWeatherSuffix(10).includes('mùa lạnh'),
  `${R.seasonalWeatherSuffix(50)} / ${R.seasonalWeatherSuffix(150)}`);
{
  const ctx = { hasRadio: true, batteryCount: 1, day: 50, hour: 12, raining: false, rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 0 };
  check('radio: bản tin thời tiết ngày Tết có câu nhắc Tết',
    R.buildBroadcastText('weather', ctx, 50, 12).includes('Tết'), '');
}

// --- 10. README ghi đúng lịch/mùa/Tết + tổng catalog mới -------------------
check('README: 207 món / 38 công thức', readme.includes('207 món') && readme.includes('38 công thức'), '');
check('README: lịch ngày 1 = 1/1/2026 + Tết 17/2 (ngày 48)',
  readme.includes('1/1/2026') && readme.includes('17/2'), '');
check('README: bảng mùa (mưa tháng 5–10, lạnh tháng 11–4, nồm tháng 2–4)',
  readme.includes('tháng 5–10') && readme.includes('tháng 11–4') && readme.includes('tháng 2–4'), '');
check('README: tuần Tết ngày 45–55 + bánh chưng 40% / mứt 35% / lì xì 25%',
  readme.includes('45–55') && readme.includes('40%') && readme.includes('35%') && readme.includes('25%'), '');
check('README: loot hồi roll theo mùa hiện tại (không phải mùa lúc lục)',
  readme.includes('mùa hiện tại'), '');

console.log(fail === 0 ? `\ncheck_seasonal3d: ALL OK (${total} checks)` : `\ncheck_seasonal3d: ${fail} FAILURES / ${total} checks`);
process.exit(fail === 0 ? 0 : 1);
