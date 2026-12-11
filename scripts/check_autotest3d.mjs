// check_autotest3d.mjs — Bộ tự kiểm trong game (?debug=1&autotest=<tên|all>)
// + tua nhanh debug (1x/10x/60x, tới mốc phát sóng, đốt hết lửa, qua 1 ngày).
// Runtime test qua esbuild bundle (pattern của check_radio3d.mjs) cho phần
// thuần (src/renderer3d/autotest3d.ts) + static wiring asserts trên
// main3d.ts / index.html / check_all.mjs.
// Fail-on-old: FAILS on master fc7100f (không có autotest3d.ts, không có
// harness trong main3d.ts, không có nút tua nhanh trong panel debug).
// Run: node scripts/check_autotest3d.mjs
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

const out = join(tmpdir(), 'check-autotest3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-autotest3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.minutesToNextBroadcastSlot !== 'function' || typeof m.parseAutotestParam !== 'function' || typeof m.formatAutotestLine !== 'function' || !m.AUTOTEST_NAMES || !m.BROADCAST_SLOTS) {
  console.log('FAIL: minutesToNextBroadcastSlot/parseAutotestParam/formatAutotestLine/AUTOTEST_NAMES/BROADCAST_SLOTS missing from src/renderer3d/autotest3d.ts (autotest not implemented)');
  process.exit(1);
}
const { AUTOTEST_NAMES, BROADCAST_SLOTS, formatAutotestLine, minutesToNextBroadcastSlot, parseAutotestParam } = m;

// --- 1) danh sách test ------------------------------------------------------
// Danh sách chuẩn: nguồn DUY NHẤT pin tổng số test. Thêm test mới thì
// thêm tên vào đây (1 chỗ) — các check khác không pin tổng nữa, chỉ soi
// tên test của mình trong file này. Tổng suy ra từ độ dài list, không
// còn số hardcode: AUTOTEST_NAMES thiếu/thừa tên nào là fail ở đây.
const EXPECTED_AUTOTESTS = [
  'radio', 'e-priority', 'forage', 'bicycle', 'barter', 'lootrespawn', 'trader', 'supplydrop',
  'newgame', 'door', 'dog', 'cat', 'autosave', 'city', 'streets', 'lights', 'stealth',
  'multifloor', 'clothing', 'pillar2', 'power', 'zombiepop', 'sheetrope', 'fuel', 'fire',
  'skillbooks', 'market', 'boilwater', 'blackmarket', 'preserve', 'carparts', 'chicken',
  'herbal', 'mapmark', 'carsleep', 'traps2', 'healthpanel', 'healthinteract', 'inventory2pane',
  'moodles', 'mapcenter', 'hudclock', 'inv2cleanup', 'maplegend', 'ctxmenu', 'itemtip',
  'questlog', 'settings', 'craftsearch', 'panels', 'hotbar', 'invpolish', 'timespeed',
  'saveload', 'mobilerun', 'cardash', 'itemcompare', 'containercap', 'keybind', 'hudlayout2',
  'lowhp', 'craftfilter', 'replay', 'toastlog', 'charlook', 'petchips', 'overload', 'ambience',
  'dragdrop', 'lootsort', 'xpfb', 'onboard', 'saveio', 'barcolors', 'graphics', 'wornpanel',
  'dragqty', 'pausesave', 'mixer', 'stambar', 'tradesearch', 'coopmodal', 'questfilter',
  'hudenv', 'bartersearch', 'dogsearch', 'trmeta', 'keybindsearch', 'trunksearch', 'panic',
  'reload', 'nightwindows', 'streetprops', 'moodstats', 'skillsplit', 'interior', 'streetlife',
  'calories', 'jamsignal', 'moodleplus', 'playerrig', 'lootqty', 'deadcode', 'hudoverlap',
  'modalfilter', 'mobilereload', 'modalgrid', 'poimap', 'radioquest', 'moodlefix', 'poiloot',
  'charpanel', 'safezone', 'toastfix', 'warmhanoi', 'shopsigns', 'herostand', 'nightrain',
  'tutcombat', 'trunkloot', 'wildcull', 'lampcone', 'farmyield', 'interiorloot', 'hudbotfix',
  'botbtns', 'propband', 'smallfixes', 'streetpolish', 'trashloot', 'signtypes', 'narrowhud',
  'nightzombie', 'playernight', 'bandall', 'promptbag', 'dishloot',
];
assert(AUTOTEST_NAMES.length === EXPECTED_AUTOTESTS.length, `AUTOTEST_NAMES must list ${EXPECTED_AUTOTESTS.length} tests (got ${AUTOTEST_NAMES.length})`);
for (const n of EXPECTED_AUTOTESTS) {
  assert(AUTOTEST_NAMES.includes(n), `AUTOTEST_NAMES must include '${n}'`);
}
assert(new Set(AUTOTEST_NAMES).size === AUTOTEST_NAMES.length, 'AUTOTEST_NAMES must not contain duplicates');
assert(JSON.stringify([...BROADCAST_SLOTS]) === JSON.stringify([0, 6, 12, 18]), 'BROADCAST_SLOTS must be [0, 6, 12, 18] (khớp RADIO3D)');
// --- 2) minutesToNextBroadcastSlot ------------------------------------------
assert(minutesToNextBroadcastSlot(9 * 60) === 180, '09:00 -> next slot 12:00 is 180 min');
assert(minutesToNextBroadcastSlot(0) === 360, '00:00 on the slot -> next slot 06:00 is 360 min (not 0)');
assert(minutesToNextBroadcastSlot(6 * 60) === 360, '06:00 on the slot -> next slot 12:00 is 360 min');
assert(minutesToNextBroadcastSlot(12 * 60) === 360, '12:00 on the slot -> next slot 18:00 is 360 min');
assert(minutesToNextBroadcastSlot(18 * 60) === 360, '18:00 on the slot -> next slot 00:00 tomorrow is 360 min');
assert(minutesToNextBroadcastSlot(19 * 60) === 300, '19:00 -> next slot 00:00 tomorrow is 300 min');
assert(minutesToNextBroadcastSlot(23 * 60 + 59) === 1, '23:59 -> next slot 00:00 is 1 min');
assert(minutesToNextBroadcastSlot(5 * 60 + 30) === 30, '05:30 -> next slot 06:00 is 30 min');
assert(minutesToNextBroadcastSlot(11 * 60 + 59) === 1, '11:59 -> next slot 12:00 is 1 min');
assert(minutesToNextBroadcastSlot(24 * 60 + 9 * 60) === 180, 'minutes past midnight must wrap (day 2 09:00 -> 180 min)');
assert(minutesToNextBroadcastSlot(8 * 60 + 30.7) === 210, 'fractional minutes must floor to the hour grid (08:30 -> 210 min to 12:00)');

// --- 3) parseAutotestParam ---------------------------------------------------
assert(parseAutotestParam('?debug=1') === null, 'no autotest param -> null (do not run)');
assert(parseAutotestParam('?debug=1&autotest=all') !== null && parseAutotestParam('?debug=1&autotest=all').length === AUTOTEST_NAMES.length, "'all' -> all tests");assert(JSON.stringify(parseAutotestParam('?debug=1&autotest=all')) === JSON.stringify([...AUTOTEST_NAMES]), "'all' must return AUTOTEST_NAMES in order");assert(JSON.stringify(parseAutotestParam('?autotest=radio')) === JSON.stringify(['radio']), 'single name -> [name]');
assert(JSON.stringify(parseAutotestParam('?autotest=radio,door')) === JSON.stringify(['radio', 'door']), 'comma list -> names in order');
assert(JSON.stringify(parseAutotestParam('?autotest= radio , door ')) === JSON.stringify(['radio', 'door']), 'names must be trimmed');
assert(JSON.stringify(parseAutotestParam('?autotest=nope')) === JSON.stringify(['nope']), 'unknown name must be kept (harness reports FAIL for it)');
assert(parseAutotestParam('?autotest=') !== null && parseAutotestParam('?autotest=').length === AUTOTEST_NAMES.length, 'empty autotest value -> all tests');// --- 4) formatAutotestLine ---------------------------------------------------assert(formatAutotestLine('radio', true) === 'AUTOTEST radio: PASS', 'PASS line must be exactly "AUTOTEST <name>: PASS"');assert(formatAutotestLine('door', false, 'máu 100 → 90') === 'AUTOTEST door: FAIL — máu 100 → 90', 'FAIL line must carry the reason after an em dash');assert(formatAutotestLine('door', false) === 'AUTOTEST door: FAIL — không rõ lý do', 'FAIL without a reason must say so instead of an empty line');

// --- 5) wiring tĩnh trên main3d.ts ------------------------------------------
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const at = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: driver test sống ở đây (class Autotest3D)
const dbg = readFileSync('src/renderer3d/debug3d.ts', 'utf8'); // S11: debug helpers (advanceClockNatural, tua nhanh) sống ở đây

// sliceBetween: cắt từ marker bắt đầu tới marker kết thúc (hàm kế tiếp)
// — phủ đúng thân hàm dù hàm có phình thêm, không sợ cửa sổ cố định
// hết hạn như slice(idx, idx + N). (Mẫu check_autosave3d.mjs, O3.)
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
assert(main.includes("from './autotest3d'"), 'main3d must import autotest3d');
assert(main.includes('minutesToNextBroadcastSlot') && at.includes('export function parseAutotestParam') && at.includes('export function formatAutotestLine'), 'main3d must use minutesToNextBroadcastSlot; pure helpers live in autotest3d.ts (S11)');
assert(at.includes('async runAutotest('), 'autotest3d.ts must define runAutotest (S11: method của Autotest3D)');
assert(at.includes('async runAutotest('), 'runAutotest must be async (fresh start + tests are async)');
assert(main.includes("get('autotest')"), 'boot must read the autotest URL param');
assert(at.includes('autotest-result'), 'autotest3d.ts must create the #autotest-result div (S11)');
assert(at.includes("el.id = 'autotest-result'"), 'result div must carry id autotest-result');
for (const n of AUTOTEST_NAMES) {
  assert(at.includes(`${n}: () => this.autotest`) || at.includes(`'${n}': () => this.autotest`), `tests record must register '${n}' (S11: tests map trong Autotest3D)`);
}
assert(count(at, 'async autotest') >= 12, 'all 12 autotest methods must exist in autotest3d.ts (S11)');
assert(at.includes('autotestFreshStart('), 'each test must start from a fresh save (autotestFreshStart)');
assert(at.includes('autotestCleanup('), 'each test must clean up after itself (autotestCleanup)');
assert(at.includes('this.h.startNewCharacterRun()'), 'fresh start must use the real new-character reset');
assert(at.includes('debugFlags.god = true') && at.includes('debugFlags.freezeZombies = true'), 'fresh start must enable god mode + freeze zombies (S11: debugFlags)');

// --- 5b) B2 streets autotest: dùng đúng plan + mesh thật ---
assert(at.includes('planStreetDetails'), 'streets test must use the real planStreetDetails');
assert(at.includes('planCityDetails'), 'streets test must use the real planCityDetails (lakeside trees)');
assert(at.includes('async autotestStreets('), 'autotest3d.ts must define autotestStreets (S11)');
{
  // M7: cửa sổ cố định +6000 đã lấp 69% (`drawCallsEst` ở +4126) —
  // cắt tới test kế tiếp (autotestLights) để test có phình cũng không đỏ.
  const stBody = sliceBetween(at, 'async autotestStreets', 'async autotestLights');
  assert(stBody.includes("mesh.name === 'b2-road'"), 'streets test must read the depressed road surface from the scene mesh (b2-road)');
  assert(stBody.includes("mesh.name === 'b2-curb'"), 'streets test must read the 17cm curb from the scene mesh (b2-curb)');
  assert(stBody.includes('PHOENIX_RED'), 'streets test must assert phoenix-red lakeside trees');
  assert(stBody.includes('drawCallsEst'), 'streets test must assert the draw-call budget');
}

// --- 6) tua nhanh debug ------------------------------------------------------
assert(dbg.includes('clockSpeed: 1'), 'debug clock speed must start at 1x (S11: debugFlags.clockSpeed)');
// UI đợt 5 — tốc độ thời gian: đồng hồ chạy qua clockDt (debug clockSpeed
// × tốc độ người chơi), vẫn chỉ nhân dòng đồng hồ + vũng nước (2 hệ chạy
// theo phút game), không nhân dt render/zombie/vật lý.
assert(main.includes('const clockDt = dt * 4.0 * debugFlags.clockSpeed * timeSpeed'), 'clock speed must multiply only the clock line in animate(), not dt/render/zombie');
assert(main.includes('state.gameMinutes += clockDt'), 'clock line must advance by clockDt (clockSpeed x timeSpeed)');
assert(dbg.includes('advanceClockNatural(minutes: number)'), 'debug3d.ts must define advanceClockNatural (S11)');
{
  const start = dbg.indexOf('advanceClockNatural(minutes: number)');
  const body = start > 0 ? dbg.slice(start, start + 2000) : '';
  assert(body.includes('runHourlyTick'), 'advanceClockNatural must step through runHourlyTick per hour (natural broadcast logic)');
  assert(body.includes('advanceMedical'), 'advanceClockNatural must tick medical for the advanced minutes');
  assert(body.includes('state.day++'), 'advanceClockNatural must roll the day over at midnight');
}
assert(dbg.includes('debugBurnOutCampfires(): void'), 'debug3d.ts must define debugBurnOutCampfires (S11)');
assert(dbg.includes('debugNextDay(): void'), 'debug3d.ts must define debugNextDay (S11)');
assert(dbg.includes('debug-next-broadcast') && dbg.includes('debug-burn-fires') && dbg.includes('debug-next-day'), 'debug panel must have next-broadcast / burn-fires / next-day buttons');
assert(dbg.includes('debug-speed-1') && dbg.includes('debug-speed-10') && dbg.includes('debug-speed-60'), 'debug panel must have 1x/10x/60x clock speed buttons');
assert(dbg.includes('minutesToNextBroadcastSlot(this.h.state.gameMinutes)'), 'next-broadcast button must jump to the next slot via the pure helper');

// --- 7) bug tốc độ xe đạp: đọc tốc độ tức thời -> đo quãng đường/thời gian (đợt 6) ---
// Bug kiểm mắt đợt 4: badge luôn hiện "0 km/h" khi xe lăn vì đồng hồ đọc
// tốc độ tức thời, về 0 ngay khi nhả W (input tap của browser luôn đọc
// 0). Fix đợt 6 đo quãng đường thực / thời gian thực (bicycleDisplayKmh
// + bicycleMeasuredKmh); bản sửa toFixed(1) của nhánh autotest đã bị
// loại khi rebase vì nó không sửa được gốc rễ (tốc độ tức thời vẫn về
// 0 khi nhả W).
{
  // UI đợt 7: moodle xe đã bỏ hẳn (trùng car-dash) — tốc độ xe đạp giờ
  // hiện ở #car-dash-kmh qua renderCarDash, vẫn dùng tốc độ đo
  // (bicycleDisplayKmh theo thời gian SIM), không phải tốc độ tức thời.
  const dashIdx = main.indexOf('function renderCarDash(');
  assert(dashIdx > 0, 'car-dash renderer must exist in main3d.ts');
  const dashSlice = main.slice(dashIdx, dashIdx + 1200);
  assert(dashSlice.includes('bicycleDisplayKmh(dtSim)'), 'car-dash must use the measured speed (bicycleDisplayKmh), not instantaneous speed');
  assert(dashSlice.includes('carDashKmhEl.textContent'), 'car-dash must write the measured speed into #car-dash-kmh');
}
assert(at.includes('bicycleMeasuredKmh(1, 1)'), 'bicycle autotest must prove a 1 m/s roll over 1s measures non-zero (1 x 1.2 = 1.2 -> 1 km/h)');
// loop8-autotestfix: đồng hồ làm tròn số nguyên km/h theo thiết kế nên
// 0,3 m/s (= 0,36 km/h) về 0 là ĐÚNG — test cũ assert (0.3, 1) > 0 nên
// fail oan. Test mới pin cả 2 phía: 1 m/s đo được > 0, 0,3 m/s về 0.
assert(at.includes('bicycleMeasuredKmh(0.3, 1) !== 0'), 'bicycle autotest must pin the by-design rounding: 0.3 m/s (0.36 km/h) rounds to 0');

// --- 8) các test dùng đúng hàm thật ------------------------------------------
assert(at.includes("useInventoryItem('radio')"), 'radio test must toggle via the real inventory use function');
assert(at.includes('advanceClockNatural(minutesToNextBroadcastSlot(this.h.state.gameMinutes))'), 'radio test must advance the clock through the natural tick');
assert(at.includes("placeCampfire("), 'e-priority test must place a real campfire');
assert(at.includes('tryInteractE()'), 'tests must drive the game through the real [E] handler');
assert(at.includes('tryForageInteract3D(this.h.buildInteractCtx())') && at.includes('tryTrapInteract3D('), 'forage test must use the real forage/trap interact functions');
assert(at.includes('toggleVehicle()'), 'bicycle test must mount via the real toggleVehicle');
assert(at.includes('doBarterTrade()'), 'barter test must execute through the real doBarterTrade');
assert(at.includes('executeTraderTrade()'), 'trader test must execute through the real executeTraderTrade');
// loop8-autotestfix: debugSetDay không chạy loadZone/tick giờ nên anchor
// thương nhân kẹt ở ngày cũ khi điểm mới cùng quận — autotestGoTrader
// phải refresh anchor sau ensureTraderForDay (xem main3d.ts).
{
  // M7: cửa sổ cố định +1400 đã lấp 63% (`refreshTraderVisual()` ở
  // +886) — cắt tới test kế tiếp (autotestRadio).
  const goTraderBody = sliceBetween(at, 'async autotestGoTrader', 'async autotestRadio');
  assert(goTraderBody.includes('refreshTraderVisual()'), 'autotestGoTrader must refresh the trader anchor after ensureTraderForDay (debugSetDay does not trigger loadZone/hourly tick)');
  assert(goTraderBody.indexOf('refreshTraderVisual()') > goTraderBody.indexOf('ensureTraderForDay(this.h.trader, this.h.state.day)'), 'refreshTraderVisual must run after ensureTraderForDay in autotestGoTrader');
}
assert(at.includes('dropSupplyCrate()'), 'supplydrop test must drop a crate via the real dropSupplyCrate');
assert(at.includes("addWound3d(this.h.med3d, 'bite'"), 'newgame test must infect via the real addWound3d bite path');
assert(at.includes('async autotestDoor('), 'door test must exist in autotest3d.ts');
{
  // S11: door test không gọi tên segmentCrossesBlocked — nó kiểm hành vi
  // thật: zombie AI tự đi tới cửa đóng, tới tầm cắn mà máu không giảm.
  // segmentCrossesBlocked vẫn là hàm chặn cắn trong main3d (cổng cắn).
  const doorBody = sliceBetween(at, 'async autotestDoor', 'async autotestPillar2');
  assert(doorBody.includes('cắn xuyên cửa đóng'), 'door test must assert the bite is blocked by the closed door (real bite path)');
  assert(doorBody.includes('minDist') && doorBody.includes('1.2'), 'door test must prove the zombie actually reached bite range');
}
assert(main.includes('segmentCrossesBlocked'), 'bite block must still use the real segmentCrossesBlocked in main3d.ts');
assert(at.includes('async autotestCity('), 'city test must exist in autotest3d.ts (B1 Hanoi architecture)');
assert(at.includes('async autotestLights('), 'lights test must exist in autotest3d.ts (loop12-lights)');
assert(at.includes('lights: () => this.autotestLights()'), 'lights test must be registered in the tests map');
{
  // M7: cửa sổ cố định +6000 đã lấp 74% (`drawCallsEst` ở +4468) —
  // cắt tới test kế tiếp (autotestMultifloor).
  const liBody = sliceBetween(at, 'async autotestLights', 'async autotestMultifloor');
  assert(liBody.includes('planPuddles'), 'lights test must use the real planPuddles');
  assert(liBody.includes('setPuddleWetness'), 'lights test must drive puddles through the real setPuddleWetness');
  assert(liBody.includes('advanceClockNatural(90)'), 'lights test must fill puddles through the real clock advance (90 rain-min)');
  assert(liBody.includes('fxMgr.setRaining(true)'), 'lights test must rain through the real fxMgr.setRaining');
  assert(liBody.includes("applySkyLighting('night')"), 'lights test must check the lamps at night');
  assert(liBody.includes('lights-puddlewater'), 'lights test must find the puddle mesh by name');
  assert(liBody.includes('drawCallsEst'), 'lights test must assert the draw-call budget');
}
assert(at.includes('city: () => this.autotestCity()'), 'city test must be registered in the tests map');
assert(at.includes('planCityDetails(this.sim.currentMap)'), 'city test must read the real planCityDetails of the loaded zone');
assert(at.includes('ACESFilmicToneMapping'), 'city test must assert the renderer runs ACES tone mapping');
assert(at.includes('debugSetDay(day0 + 6)') && at.includes('debugSetDay(day0 + 7)'), 'lootrespawn test must check +6d empty and +7d refilled');
// loop12-A3: clothing autotest — mặc thật 4 slot, cắn thật bằng
// zombie sống (Math.random stub 0.5), vá thật, save giữ đồ mặc.
assert(at.includes('async autotestClothing('), 'clothing test must exist in autotest3d.ts (A3 clothing + bite block)');
assert(at.includes('clothing: () => this.autotestClothing()'), 'clothing test must be registered in the tests map');
{
  const clIdx = at.indexOf('async autotestClothing');
  const clBody = clIdx > 0 ? at.slice(clIdx, clIdx + 8000) : '';
  assert(clBody.includes("toggleClothing('moto_helmet')"), 'clothing test must wear via the real toggleClothing');
  assert(clBody.includes("toggleClothing('hide_armor')"), 'clothing test must wear the hide_armor torso item');
  assert(clBody.includes('clothingWarmBonusC(this.h.clothingWorn)'), 'clothing test must assert the warm bonus of worn items');
  assert(clBody.includes("resolveClothingBlock(this.h.clothingWorn, 'torso', 'bite'"), 'clothing test must pin the pure torso block roll');
  assert(clBody.includes("Math.random = () => 0.5"), 'clothing test must stub Math.random to a fixed 0.5 for the live bite');
  assert(clBody.includes("repairClothing('torso')"), 'clothing test must repair via the real repairClothing');
  assert(clBody.includes('sv.clothing'), 'clothing test must assert the save keeps the worn clothing');
  assert(clBody.includes('med3d.knox'), 'clothing test must assert a blocked bite leaves no Knox infection');
}
assert(checkAll.includes('check_autotest3d.mjs'), 'check_all.mjs must register check_autotest3d.mjs');

console.log(`\nautotest3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
