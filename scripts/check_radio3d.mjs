// check_radio3d.mjs — Radio cầm tay + phát sóng Knox + trực thăng sâu
// (src/renderer3d/radio3d.ts, pure logic). Runtime test qua esbuild
// bundle (pattern của check_zombie_ai3d.mjs) + static wiring asserts
// trên main3d.ts / world3d.ts / index.html / save.
// Số liệu đối chiếu game hiện có: trực thăng ngày >= 2, 14:00,
// 35%/ngày, cũ bay 16s ồn 95m -> sâu 30s ồn 130m; mưa 25%/ngày lúc
// 06:00; cắt điện/nước ngày 14; pin 1 viên / 12 giờ nghe; tin mỗi
// 6 giờ game; bầy di cư 0.5 m/s, 6 bầy.
// Fail-on-old: FAILS on master e111c0e (không có radio3d.ts).
// Run: node scripts/check_radio3d.mjs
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

const out = join(tmpdir(), 'check-radio3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-radio3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.tickRadio !== 'function' || !m.RADIO3D || !m.RADIO_ITEMS) {
  console.log('FAIL: tickRadio/RADIO3D/RADIO_ITEMS missing from src/renderer3d/radio3d.ts (radio 3D not implemented)');
  process.exit(1);
}
const {
  RADIO3D, RADIO_ITEMS, buildBroadcastText, deserializeRadio, directionName,
  freshRadio3d, hashDay, heliWillFly, nearestHerd, pickBroadcastKind,
  rainWillFall, serializeRadio, tickRadio,
} = m;

// --- helpers ---------------------------------------------------------------
const baseCtx = (over = {}) => ({
  hasRadio: true, batteryCount: 5, day: 3, hour: 6, raining: false,
  rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 2,
  ...over,
});
// 1 slot = 360 phút game; tickRadio chỉ phát khi qua slot mới.
const mkListening = (slotAbsMin = 0) => {
  const s = freshRadio3d();
  s.listening = true;
  s.lastSlot = Math.floor(slotAbsMin / RADIO3D.broadcastEveryMin);
  return s;
};

// --- 1) items --------------------------------------------------------------
assert(RADIO_ITEMS.radio && RADIO_ITEMS.battery, 'RADIO_ITEMS must define radio + battery');
assert(RADIO_ITEMS.radio.kind === 'mat' && RADIO_ITEMS.battery.kind === 'mat', 'radio/battery kind must be mat (no ITEMS literal edit)');
assert(RADIO_ITEMS.radio.weight > 0 && RADIO_ITEMS.battery.weight > 0, 'radio/battery need positive weight');
assert(RADIO_ITEMS.radio.id === 'radio' && RADIO_ITEMS.battery.id === 'battery', 'radio/battery ids must be radio/battery');

// --- 2) lịch xác định theo ngày -------------------------------------------
assert(hashDay(5, 7) === hashDay(5, 7), 'hashDay must be deterministic per (day, salt)');
assert(hashDay(5, 7) >= 0 && hashDay(5, 7) < 1, 'hashDay must be in [0,1)');
assert(hashDay(5, 7) !== hashDay(6, 7), 'hashDay must differ across days');
assert(!heliWillFly(1), 'heli must never fly on day 1');
const heliDays = Array.from({ length: 29 }, (_, i) => heliWillFly(i + 2));
const heliCount = heliDays.filter(Boolean).length;
assert(heliCount >= 5 && heliCount <= 16, `heli rate over days 2-30 should be ~35% (got ${heliCount}/29)`);
const rainDays = Array.from({ length: 29 }, (_, i) => rainWillFall(i + 2));
const rainCount = rainDays.filter(Boolean).length;
assert(rainCount >= 3 && rainCount <= 12, `rain rate over days 2-30 should be ~25% (got ${rainCount}/29)`);
assert(RADIO3D.heliDurationSec === 30 && RADIO3D.heliNoiseRadius === 130, 'deep heli must last 30s with 130m noise (was 16s/95m)');
assert(RADIO3D.broadcastEveryMin === 360 && RADIO3D.batteryMinutes === 720, 'broadcast every 6h, 1 battery per 12h listening');

// --- 3) lịch phát sóng ------------------------------------------------------
{
  const s = mkListening(0);
  const r = tickRadio(s, 360, 60, baseCtx());
  assert(r.broadcasts.length === 1, 'listening radio must broadcast once per 6h slot');
  assert(s.log.length === 1 && s.log[0].day === 3, 'broadcast must be logged with day/hour');
  const r2 = tickRadio(s, 420, 60, baseCtx());
  assert(r2.broadcasts.length === 0, 'no second broadcast inside the same slot');
  const r3 = tickRadio(s, 720, 60, baseCtx());
  assert(r3.broadcasts.length === 1, 'next 6h slot must broadcast again');
}
{
  const s = freshRadio3d(); // không bật -> không phát
  const r = tickRadio(s, 360, 60, baseCtx());
  assert(r.broadcasts.length === 0, 'radio off must not broadcast');
  const s2 = mkListening(0);
  const r4 = tickRadio(s2, 360, 60, baseCtx({ hasRadio: false }));
  assert(r4.broadcasts.length === 0, 'no radio in inventory must not broadcast');
}

// --- 4) hao pin -------------------------------------------------------------
{
  const s = mkListening(0);
  const r = tickRadio(s, 60, 720, baseCtx({ batteryCount: 3 }));
  assert(r.batteriesUsed === 1, '12h listening must use exactly 1 battery');
  assert(s.listening, 'radio must stay on while batteries remain');
  const r2 = tickRadio(s, 120, 720, baseCtx({ batteryCount: 2 }));
  assert(r2.batteriesUsed === 1 && s.listening, 'second 12h must use the 2nd battery');
  const r3 = tickRadio(s, 180, 720, baseCtx({ batteryCount: 1 }));
  assert(r3.batteriesUsed === 1 && r3.wentSilent && !s.listening, 'last battery spent -> radio goes silent + off');
  assert(s.listenedMin === 0, 'silent radio must reset listened minutes (no debt on fresh battery)');
}
{
  const s = mkListening(0);
  const r = tickRadio(s, 60, 60, baseCtx({ batteryCount: 0 }));
  assert(r.wentSilent && !s.listening && r.broadcasts.length === 0, '0 batteries -> radio silent immediately, no broadcast');
}

// --- 5) cảnh báo trực thăng 1 ngày trước ------------------------------------
{
  // Tìm 1 ngày mà ngày mai có trực thăng (lịch hash cho biết trước).
  let warnDay = -1;
  for (let d = 2; d < 40; d++) if (heliWillFly(d + 1)) { warnDay = d; break; }
  assert(warnDay > 0, 'there must be a day whose tomorrow has a helicopter');
  const s = mkListening(0);
  // loop5-supplydrop: tin 'supplydrop' là 1 dạng cảnh báo trực thăng
  // (bao gồm cả cảnh báo heli + tin thả hàng) nên cũng tính là
  // thắng ưu tiên khi ngày mai có trực thăng.
  assert(['heli', 'supplydrop'].includes(pickBroadcastKind(s, warnDay, 1)), 'heli warning must win priority when heli flies tomorrow');
  const r = tickRadio(s, 360, 60, baseCtx({ day: warnDay }));
  assert(r.broadcasts.length === 1 && ['heli', 'supplydrop'].includes(r.broadcasts[0].kind), 'broadcast must be the heli warning');
  assert(r.broadcasts[0].text.includes('NGÀY MAI') && r.broadcasts[0].text.includes('14:00'), 'heli warning must say tomorrow 14:00');
  assert(s.heliWarnedDay === warnDay, 'heli warning must be marked once per day');
  assert(pickBroadcastKind(s, warnDay, 2) !== 'heli', 'heli warning must not repeat the same day');
  const s2 = mkListening(0);
  assert(pickBroadcastKind(s2, warnDay + 1, 1) !== 'heli' || !heliWillFly(warnDay + 2), 'no warning when tomorrow has no heli');
}

// --- 6) cảnh báo cắt điện/nước ngày 12-13 ----------------------------------
{
  // Ngày 13: ngày mai (14) không có trực thăng nên cảnh báo cắt điện
  // được ưu tiên; ngày 12 thì cảnh báo trực thăng (ngày 13 có trực
  // thăng) thắng — đúng thứ tự ưu tiên heli > power. (loop5: ngày 13
  // còn có thả hàng nên tin có thể là 'supplydrop', vẫn là cảnh báo
  // trực thăng.)
  assert(['heli', 'supplydrop'].includes(pickBroadcastKind(mkListening(0), 12, 1)), 'day 12 defers to the heli warning (heli flies day 13)');
  const s = mkListening(0);
  assert(pickBroadcastKind(s, 13, 1) === 'power', 'day 13 must warn about power/water cut');
  const r = tickRadio(s, 360, 60, baseCtx({ day: 13 }));
  assert(r.broadcasts[0].kind === 'power' && r.broadcasts[0].text.includes('ngày 14'), 'power warning must name cut day 14');
  assert(s.powerWarned, 'power warning must be marked once');
  assert(pickBroadcastKind(s, 13, 2) !== 'power', 'power warning must not repeat on day 13');
  assert(pickBroadcastKind(freshRadio3d(), 11, 1) !== 'power', 'no power warning before day 12');
}

// --- 7) nội dung bản tin ----------------------------------------------------
{
  const wRain = buildBroadcastText('weather', baseCtx({ raining: true, rainTomorrow: true }), 3, 12);
  assert(wRain.includes('đang mưa') && wRain.includes('Ngày mai'), 'weather broadcast must report current rain + tomorrow');
  const wDry = buildBroadcastText('weather', baseCtx({ raining: false, rainTomorrow: true }), 3, 12);
  assert(wDry.includes('NGÀY MAI sẽ có mưa'), 'weather broadcast must forecast rain tomorrow');
  const wClear = buildBroadcastText('weather', baseCtx({}), 3, 12);
  assert(wClear.includes('không mưa trong 12 giờ tới'), 'weather broadcast must cover the clear case');
  const h = buildBroadcastText('herd', baseCtx({ herd: { dir: 'Đông-Nam', dist: 180 } }), 3, 12);
  assert(h.includes('Đông-Nam') && h.includes('180m'), 'herd broadcast must name direction + distance');
  const hDense = buildBroadcastText('herd', baseCtx({ herd: null, zombiesNear100: 22 }), 3, 12);
  assert(hDense.includes('RẤT CAO') && hDense.includes('22'), 'herd broadcast must fall back to local density');
  const rumor = buildBroadcastText('rumor', baseCtx({}), 3, 12);
  assert(rumor.includes('CHƯA XÁC THỰC'), 'safe-zone rumor must say it is unverified (no gameplay promise)');
}
assert(directionName(1, 0) === 'Đông' && directionName(0, 1) === 'Nam' && directionName(-1, 0) === 'Tây' && directionName(0, -1) === 'Bắc', '8-way direction names must map +x=East +z=South');
{
  const near = nearestHerd(0, 0, [null, { x: 100, z: 0 }, { x: 0, z: 300 }]);
  assert(near && near.dir === 'Đông' && near.dist === 100, 'nearestHerd must pick the closest seeded herd');
  assert(nearestHerd(0, 0, [null, null]) === null, 'nearestHerd must be null with no seeded herds');
}

// --- 8) save/load -----------------------------------------------------------
{
  const s = mkListening(0);
  s.policeTaken = true; s.bunkerTaken = false; s.heliLingerUntilAbsMin = 5000;
  for (let i = 0; i < 35; i++) s.log.push({ day: 3, hour: 6, kind: 'weather', text: `tin ${i}` });
  const back = deserializeRadio(serializeRadio(s));
  assert(back.policeTaken && !back.bunkerTaken && back.heliLingerUntilAbsMin === 5000, 'radio save must round-trip flags + linger');
  assert(back.log.length === 30 && back.log[0].text === 'tin 5', 'radio log must cap at 30 newest entries');
  const empty = deserializeRadio(undefined);
  assert(!empty.listening && empty.log.length === 0 && empty.heliWarnedDay === -1, 'old save without radio field must load safe defaults');
  const bad = deserializeRadio({ listening: 'yes', log: [{ text: 1 }] });
  assert(!bad.listening && bad.log.length === 0, 'corrupt radio save must not crash');
}

// --- 9) wiring tĩnh ---------------------------------------------------------
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: heli pull/linger sống ở đây
const world = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const radioSrc = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
const weather = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const index = readFileSync('index.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
assert(main.includes("from './radio3d'"), 'main3d must import radio3d');
assert(main.includes('Object.assign(ITEMS, RADIO_ITEMS)'), 'main3d must merge RADIO_ITEMS into ITEMS in one line');
assert(main.indexOf('Object.assign(ITEMS, RADIO_ITEMS)') > main.indexOf("const TRAITS = ["), 'RADIO_ITEMS merge must sit after the TRAITS literal');
assert(!/^\s*radio:\s*\{/m.test(main) && !main.includes("battery: { id: 'battery'"), 'radio/battery must NOT be added to the ITEMS literal');
assert(radioSrc.includes('radio: serializeRadio(ctx.radio!.state())'), 'save must store radio state in a `radio` field');
assert(radioSrc.includes('deserializeRadio(data.radio)'), 'load must restore radio state');
// S7: hourly blocks moved to their modules — tickRadio lives in
// radio3d.ts (registerRadioHourly), heli in world3d.ts
// (registerHelicopterHourly), 06:00 rain in weather3d.ts
// (registerSkyHourly); main3d only wires them at boot.
assert(radioSrc.includes('tickRadio(h.radio(),'), 'hourly tick must call tickRadio');
assert(world.includes('heliWillFly(day)'), 'heli trigger must use the deterministic heliWillFly schedule');
assert(weather.includes('rainWillFall(day)'), '06:00 rain must use the deterministic rainWillFall schedule');
assert(main.includes('policeRadioSpot') && main.includes("p.kind === 'police'"), 'fixed police radio must come from a police POI');
assert(main.includes('radio.bunkerTaken') && main.includes('radio.policeTaken'), 'both fixed radios must be tracked once-only');
assert(radioSrc.includes('heliLingerUntilAbsMin') && worldSim.includes('this.sim.radio.heliLingerUntilAbsMin = this.nowAbsMin() + RADIO3D.heliLingerMin'), 'heli linger group must be tracked in radio state');
assert(worldSim.includes('RADIO3D.heliPullRadius'), 'heli must pull zombies within 40m toward the player');
assert(count(main, 'modalRadio') >= 3, 'modal-radio must be wired (const + ALL_MODALS + button)');
assert(main.includes("getElementById('btn-radio')"), 'HUD must have a radio button handler');
assert(world.includes('durationSec') && world.includes('heliNoiseRadius'), 'world3d triggerHelicopter must accept deep-heli duration/noise');
assert(index.includes('id="btn-radio"') && index.includes('id="modal-radio"') && index.includes('id="radio-log"'), 'index.html must have radio HUD button + log modal');
assert(checkAll.includes('check_radio3d.mjs'), 'check_all.mjs must register check_radio3d.mjs');

// --- 9b) S6c1: police-radio + bunker entries moved to their modules ------
// Entry 'police-radio' lives in radio3d.ts (registerPoliceRadioInteracts),
// entry 'bunker' lives in world3d.ts (registerBunkerInteracts) — prompt
// + act moved out of main3d.ts, main3d only calls them at boot.
{
  assert(radioSrc.includes('export function registerPoliceRadioInteracts()') &&
    radioSrc.includes("id: 'police-radio', priority: 25") && main.includes('registerPoliceRadioInteracts();'),
    'S6c1: police-radio entry must live in radio3d.ts (registerPoliceRadioInteracts), called at boot in main3d.ts');
  assert(radioSrc.includes('📻 [E] Lấy Radio cầm tay'), 'S6c1: police-radio prompt must live in the radio3d.ts entry');
  assert(world.includes('export function registerBunkerInteracts()') &&
    world.includes("id: 'bunker', priority: 20") && main.includes('registerBunkerInteracts();'),
    'S6c1: bunker entry must live in world3d.ts (registerBunkerInteracts), called at boot in main3d.ts');
  assert(world.includes('[E] Khám phá'), 'S6c1: bunker prompt must live in the world3d.ts entry');
}
// --- S6c1: tryPoliceRadioInteract3D with a mock host -----------------------
// Same pattern as S6b's mock-host tests in check_vehicles3d.mjs: a fake
// PoliceRadioInteractHost records the pickup, so the moved [E] logic
// runs without a browser.
{
  const spot = { x: 10, z: 10, name: 'Đồn Công an Hoàng Cầu' };
  const mkCtx = (host) => ({ px: 10, pz: 11, floor: 0, day: 1, gameMinutes: 480, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 0, policeRadio: host });
  const mkHost = (state) => ({
    spot: () => spot,
    policeTaken: () => state.taken,
    setPoliceTaken: () => { state.taken = true; },
    addItem: (id, qty) => { state.added.push([id, qty]); },
    chime: () => { state.chimed++; },
    toast: (msg) => { state.toasts.push(msg); },
    persist: () => { state.persisted++; },
  });
  const s1 = { taken: false, added: [], chimed: 0, toasts: [], persisted: 0 };
  assert(m.tryPoliceRadioInteract3D(mkCtx(mkHost(s1))) === true && s1.taken && s1.added.length === 2 &&
    s1.added[0][0] === 'radio' && s1.added[1][0] === 'battery' && s1.added[1][1] === 2 && s1.persisted === 1,
    'S6c1 tryPoliceRadioInteract3D: spot near + not taken -> +1 radio +2 battery');
  const s2 = { taken: true, added: [], chimed: 0, toasts: [], persisted: 0 };
  assert(m.tryPoliceRadioInteract3D(mkCtx(mkHost(s2))) === false && s2.added.length === 0,
    'S6c1 tryPoliceRadioInteract3D: already taken -> false, nothing added');
  const noSpot = { ...mkHost({ taken: false, added: [], chimed: 0, toasts: [], persisted: 0 }), spot: () => null };
  assert(m.tryPoliceRadioInteract3D(mkCtx(noSpot)) === false,
    'S6c1 tryPoliceRadioInteract3D: no police spot in this zone -> false');
  const far = { ...mkHost({ taken: false, added: [], chimed: 0, toasts: [], persisted: 0 }), spot: () => ({ ...spot, x: 100, z: 100 }) };
  assert(m.tryPoliceRadioInteract3D(mkCtx(far)) === false,
    'S6c1 tryPoliceRadioInteract3D: spot out of reach -> false');
  assert(m.tryPoliceRadioInteract3D(mkCtx(undefined)) === false,
    'S6c1 tryPoliceRadioInteract3D: no host -> false');
}
// --- S6c1: tryBunkerInteract3D with a mock host ----------------------------
// world3d.ts imports three, so it is bundled separately (like
// check_vehicles3d.mjs bundles vehicles3d.ts) to run the bunker logic.
{
  const outW = join(tmpdir(), 'check-radio3d-world-bundle.mjs');
  try {
    buildSync({ entryPoints: ['src/renderer3d/world3d.ts'], bundle: true, format: 'esm', outfile: outW, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL: esbuild bundle failed (world3d): ${e.message}`);
    process.exit(1);
  }
  const mw = await import(pathToFileURL(outW).href);
  if (typeof mw.tryBunkerInteract3D !== 'function') {
    console.log('FAIL: tryBunkerInteract3D missing from src/renderer3d/world3d.ts');
    process.exit(1);
  }
  const mkBunker = () => ({ name: 'Hầm trú Hoàng Cầu', x: 10, z: 10, looted: false, mesh: null });
  const mkCtx = (host) => ({ px: 10, pz: 11, floor: 0, day: 1, gameMinutes: 480, nowMs: 0, fishing: null, shiftHeld: false, countItem: (id) => (id === 'radio' ? 0 : 0), bunker: host });
  const mkHost = (bk, state) => ({
    nearestBunker: () => bk,
    serum: () => state.serum,
    setSerum: (n) => { state.serum = n; },
    bunkerRadioTaken: () => state.radioTaken,
    setBunkerRadioTaken: () => { state.radioTaken = true; },
    addItem: (id, qty) => { state.added.push([id, qty]); },
    chime: () => { state.chimed++; },
    toast: (msg) => { state.toasts.push(msg); },
    persist: () => { state.persisted++; },
  });
  const bk1 = mkBunker();
  const s1 = { serum: 0, radioTaken: false, added: [], chimed: 0, toasts: [], persisted: 0 };
  assert(mw.tryBunkerInteract3D(mkCtx(mkHost(bk1, s1))) === true && bk1.looted && s1.serum === 1 &&
    s1.added.some(([id, q]) => id === 'ammo9' && q === 15) && s1.added.some(([id]) => id === 'radio') &&
    s1.added.some(([id, q]) => id === 'battery' && q === 2) && s1.persisted === 1,
    'S6c1 tryBunkerInteract3D: unlooted bunker near -> loot + serum + radio (first bunker)');
  const bk2 = mkBunker();
  const s2 = { serum: 2, radioTaken: true, added: [], chimed: 0, toasts: [], persisted: 0 };
  assert(mw.tryBunkerInteract3D(mkCtx(mkHost(bk2, s2))) === true && s2.serum === 3 &&
    s2.toasts.some((t) => t.includes('ĐỦ 3/3')) && !s2.added.some(([id]) => id === 'radio'),
    'S6c1 tryBunkerInteract3D: serum capped at 3, no second radio');
  const s3 = { serum: 0, radioTaken: false, added: [], chimed: 0, toasts: [], persisted: 0 };
  assert(mw.tryBunkerInteract3D(mkCtx(mkHost(null, s3))) === false && s3.added.length === 0,
    'S6c1 tryBunkerInteract3D: no bunker near -> false');
  assert(mw.tryBunkerInteract3D(mkCtx(undefined)) === false,
    'S6c1 tryBunkerInteract3D: no host -> false');
}

// --- 10) loop4-radio-on: nút Bật/Tắt radio trong túi [I] -------------
// Bug kiểm mắt đợt 2: radio kind 'mat' nên chuỗi nhãn theo kind cho
// actLbl '' -> túi chỉ render nút "Vứt", useInventoryItem('radio')
// (đã có logic bật/tắt) không tới được. Các assert này phải FAIL
// trên code gốc d886b9b.
{
  // UI đợt 1: hàng túi render qua playerRowHtml (tách khỏi renderInventoryModal).
  const invStart = main.indexOf('function playerRowHtml');
  const invEnd = main.indexOf('function openLootModal', invStart);
  assert(invStart > 0 && invEnd > invStart, 'renderInventoryModal must exist before openLootModal');
  const invBody = invStart > 0 && invEnd > invStart ? main.slice(invStart, invEnd) : '';
  assert(invBody.includes("st.id === 'radio'"), 'inventory row must special-case the radio id (kind mat gets no label otherwise)');
  assert(invBody.includes("radio.listening ? 'Tắt' : 'Bật'"), "inventory radio button must read 'Bật' when off and 'Tắt' when on");
  const radioIdx = invBody.indexOf("st.id === 'radio'");
  assert(radioIdx > 0 && radioIdx < invBody.indexOf("d.kind === 'weapon'"), 'radio branch must come before the kind chain so mat cannot shadow it');
  assert(invBody.includes('data-use="${st.id}"') && invBody.includes('${actLbl ?'), 'inventory Use button must render from actLbl via data-use');
  assert(invBody.includes('[ĐANG NGHE]'), 'inventory radio row must show a [ĐANG NGHE] badge while listening');
  assert(invBody.includes('Nghe được thêm ~'), 'inventory radio row must show remaining listening hours on the current battery');
  assert(main.includes("if (id === 'radio' && radio.listening)"), 'dropping/storing the last radio must switch listening off');
  const radioStart = main.indexOf('function renderRadioModal');
  const radioEnd = main.indexOf('function renderCraftModal', radioStart);
  const radioBody = radioStart > 0 && radioEnd > radioStart ? main.slice(radioStart, radioEnd) : '';
  assert(radioBody.includes("getElementById('radio-toggle')") && radioBody.includes("useInventoryItem('radio')"), 'radio log modal must also offer a Bật/Tắt button wired to the same toggle');
  // M7: cửa sổ cố định +2500 đã lấp 73% (`radio = freshRadio3d()` ở
  // +1822) — cắt tới hàm kế tiếp (toggleFlashlight) để hàm có phình
  // thêm cũng không đỏ.
  const runStart = main.indexOf('async function startNewCharacterRun');
  const runEnd = main.indexOf('function toggleFlashlight', runStart);
  const runBody = runStart > 0 && runEnd > runStart ? main.slice(runStart, runEnd) : '';
  assert(runBody.includes('radio = freshRadio3d()'), 'new character must reset radio state (no inherited listening/log/taken flags)');
  assert(main.includes("if (id === 'radio')") && main.includes("radio.listening = !radio.listening"), 'useInventoryItem must toggle listening on the radio id');
  assert(main.includes("countItem('battery') <= 0") && main.includes('Radio hết pin'), 'turning the radio on with no battery must refuse with a toast, not go silent');
}

console.log(`\nradio3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
