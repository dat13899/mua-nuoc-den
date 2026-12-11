// check_escape3d.mjs — Chiến dịch thoát khỏi Hà Nội 3D
// (src/renderer3d/escape3d.ts + móc 'escape' trong radio3d.ts,
// win modal + [E] điểm hẹn + panel HUD trong main3d.ts / index.html,
// pure logic). Runtime test qua esbuild bundle (pattern của
// check_radioquest3d.mjs) + static wiring asserts trên main3d.ts /
// radio3d.ts / index.html / README.md.
// Số liệu đối chiếu đề bài + game hiện có: kích hoạt ngày 5 (đài
// báo); liên lạc = nghe radio qua 1 slot phát sóng; hành trang 4
// Can xăng + 6 Đồ hộp + 3 Băng gạc + 2 Kháng sinh (toàn đồ loot
// được); chuyến bay ngày 8 rồi cứ 3 ngày (8, 11, 14...), 14:00,
// khung lên máy bay tới 15:00; lỡ chuyến thì chờ chuyến sau, đồ bàn
// giao không gom lại; bầy cuối 10 + 2×stage xói mòn, trần 30;
// thắng = màn hình chiến thắng + thống kê (không phải toast); chết
// = thua như thường; tiến độ lưu save field `escape`, chơi mới reset.
// Fail-on-old: FAILS on master a945238 (no escape3d.ts).
// Run: node scripts/check_escape3d.mjs
import { transformSync } from 'esbuild';
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

if (!existsSync('src/renderer3d/escape3d.ts')) {
  console.log('FAIL: src/renderer3d/escape3d.ts missing (escape campaign not implemented)');
  process.exit(1);
}
const out = join(tmpdir(), 'check-escape3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-escape3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.isFlightDay !== 'function' || !m.ESCAPE3D || !m.ESCAPE_CHECKLIST) {
  console.log('FAIL: isFlightDay/ESCAPE3D/ESCAPE_CHECKLIST missing from src/renderer3d/escape3d.ts');
  process.exit(1);
}
const {
  ESCAPE3D, ESCAPE_CHECKLIST, ESCAPE_SPOT_LABEL,
  advanceContact, buildEscapeAnnounceText, buildEscapeFlightReminderText,
  buildBroadcastText, checkBoarding, checkHandIn, checkPrep,
  checklistComplete, checklistStatus, completeBoarding, completeHandIn,
  deserializeEscape, ensureEscapeForDay, escapeHordeSize, escapeHudLines,
  escapeSpotLabel, freshEscape3d, freshRadio3d, isFlightDay,
  markEscapeBroadcast, markMissed, nextFlightDay,
  pendingEscapeBroadcast, pickBroadcastKind, resolveEscapeAnchor,
  resolveTraderAnchor, serializeEscape, tickRadio, TRADER_SPOTS,
} = m;

const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const radio = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
const escapeSrc = readFileSync('src/renderer3d/escape3d.ts', 'utf8');
const world = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const html = readFileSync('index.html', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- helpers ---------------------------------------------------------------
const fullBag = (id) => ({ fuel: 4, canned_food: 6, bandage: 3, antibiotic: 2 }[id] ?? 0);
const emptyBag = () => 0;
const fakeMap = {
  pois: [
    { kind: 'marketplace', name: 'Chợ Thái Hà', x: 443.4, y: 274.5 },
    { kind: 'fuel', name: 'Trạm xăng dầu số 1', x: -17.9, y: 578.4 },
  ],
  buildings: [{ name: 'Ga Hà Nội', poly: [[-522.6, -449.1], [-496.9, -449.1], [-496.9, -173.8], [-522.6, -173.8]] }],
  roads: [{ pts: [[-540, -310], [-480, -310]] }],
};
const noStationMap = {
  pois: [],
  buildings: [{ name: 'Nhà khác', poly: [[0, 0], [10, 0], [10, 10], [0, 10]] }],
  roads: [{ pts: [[0, 0], [10, 10]] }],
};
function reachWait() {
  let s = freshEscape3d();
  s = ensureEscapeForDay(s, 5).state;
  s = advanceContact(s, true);
  s = checkPrep(s, fullBag).state;
  s = completeHandIn(s, 6);
  return s;
}

// --- 1) lịch bay xác định: ngày 8 rồi cứ 3 ngày ---------------------------
assert(isFlightDay(8) && isFlightDay(11) && isFlightDay(14) && isFlightDay(17) && isFlightDay(20), 'flight days must be 8, 11, 14, 17, 20...');
assert(!isFlightDay(4) && !isFlightDay(5) && !isFlightDay(7) && !isFlightDay(9) && !isFlightDay(10) && !isFlightDay(12), 'days 4/5/7/9/10/12 must not be flight days');
assert(nextFlightDay(5, 10) === 8, 'next flight from day 5 must be day 8');
assert(nextFlightDay(8, 10) === 8, 'next flight on flight day before 14:00 must be today');
assert(nextFlightDay(8, 15) === 11, 'next flight on flight day after 15:00 must be day 11');
assert(nextFlightDay(9, 10) === 11, 'next flight from day 9 must be day 11');
assert(nextFlightDay(11, 14) === 11, 'next flight on flight day at 14:00 must be today');

// --- 2) kích hoạt: chưa tới ngày 5 thì idle -------------------------------
{
  const s4 = ensureEscapeForDay(freshEscape3d(), 4);
  assert(s4.state.status === 'idle' && !s4.justActivated, 'campaign must stay idle before day 5');
  const s5 = ensureEscapeForDay(freshEscape3d(), 5);
  assert(s5.state.status === 'contact' && s5.justActivated && s5.state.activatedDay === 5, 'campaign must activate (contact) on day 5');
  const s6 = ensureEscapeForDay(s5.state, 6);
  assert(s6.state.status === 'contact' && !s6.justActivated, 'activation must fire only once');
  const won = { ...freshEscape3d(), status: 'won', wonDay: 8 };
  assert(ensureEscapeForDay(won, 9).state.status === 'won', 'won campaign must never re-activate');
}

// --- 3) liên lạc: phải nghe được bản tin trên đài -------------------------
{
  let s = ensureEscapeForDay(freshEscape3d(), 5).state;
  assert(advanceContact(s, false) === s, 'no broadcast heard -> contact must not advance');
  s = advanceContact(s, true);
  assert(s.status === 'prep', 'hearing a broadcast while in contact must move to prep');
  assert(advanceContact(s, true) === s, 'advanceContact must be a no-op outside contact');
}

// --- 4) chuẩn bị: checklist đủ mới ready, thiếu 1 món cũng không ---------
{
  const lines = checklistStatus(fullBag);
  assert(lines.length === 4 && lines.every((l) => l.ok), 'full bag must satisfy all 4 checklist lines');
  assert(checklistStatus(emptyBag).every((l) => !l.ok), 'empty bag must satisfy no checklist line');
  assert(!checklistComplete((id) => (id === 'fuel' ? 3 : fullBag(id))), '3/4 fuel must not complete the checklist');
  assert(!checklistComplete((id) => (id === 'antibiotic' ? 1 : fullBag(id))), '1/2 antibiotic must not complete the checklist');
  assert(checklistComplete(fullBag), 'full bag must complete the checklist');
  let s = advanceContact(ensureEscapeForDay(freshEscape3d(), 5).state, true);
  const notYet = checkPrep(s, emptyBag);
  assert(notYet.state.status === 'prep' && !notYet.justReady, 'prep with empty bag must stay prep');
  const ready = checkPrep(s, fullBag);
  assert(ready.state.status === 'ready' && ready.justReady, 'prep with full bag must move to ready');
  assert(checkPrep(ready.state, fullBag).justReady === false, 'justReady must fire only once');
}

// --- 5) bàn giao: đúng trạng thái + đủ đồ mới được, thiếu thì từ chối -----
{
  const prep = advanceContact(ensureEscapeForDay(freshEscape3d(), 5).state, true);
  assert(!checkHandIn(prep, fullBag).ok, 'hand-in must fail while still in prep');
  const ready = checkPrep(prep, fullBag).state;
  const short = checkHandIn(ready, (id) => (id === 'canned_food' ? 5 : fullBag(id)));
  assert(!short.ok && short.reason.includes('Đồ hộp'), 'hand-in missing 1 canned_food must fail and name it');
  assert(checkHandIn(ready, fullBag).ok, 'hand-in with full bag must succeed');
  const wait = completeHandIn(ready, 6);
  assert(wait.status === 'wait' && wait.handedDay === 6, 'completeHandIn must move to wait with handedDay');
  assert(completeHandIn(prep, 6) === prep, 'completeHandIn must be a no-op outside ready');
}

// --- 6) lên máy bay: đúng ngày + đúng giờ + đúng chỗ mới thắng -----------
{
  const w = reachWait();
  assert(!checkBoarding(w, 9, 14, 3).ok, 'boarding on a non-flight day must fail');
  assert(!checkBoarding(w, 8, 13, 3).ok, 'boarding before 14:00 on flight day must fail');
  assert(!checkBoarding(w, 8, 15, 3).ok, 'boarding at/after 15:00 on flight day must fail');
  assert(!checkBoarding(w, 8, 14, 10).ok, 'boarding 10m from the spot must fail');
  assert(checkBoarding(w, 8, 14, 3).ok, 'boarding at 14:30, 3m from the spot on flight day must succeed');
  assert(checkBoarding(w, 11, 14, 0).ok, 'boarding on the next flight day (11) must also succeed');
  assert(!checkBoarding(freshEscape3d(), 8, 14, 3).ok, 'boarding while idle must fail');
  const won = completeBoarding(w, 8);
  assert(won.status === 'won' && won.wonDay === 8, 'completeBoarding must move to won with wonDay');
  assert(completeBoarding(freshEscape3d(), 8).status === 'idle', 'completeBoarding must be a no-op outside wait');
}

// --- 7) lỡ chuyến: đếm 1 lần/ngày, giữ trạng thái chờ ----------------------
{
  const w = reachWait();
  const m1 = markMissed(w, 8);
  assert(m1.status === 'wait' && m1.missedCount === 1 && m1.lastMissedDay === 8, 'missing a flight must count 1 and stay in wait');
  assert(markMissed(m1, 8).missedCount === 1, 'markMissed must not double-count the same day');
  const m2 = markMissed(m1, 11);
  assert(m2.missedCount === 2, 'missing a second flight day must count again');
  assert(markMissed(freshEscape3d(), 8).missedCount === 0, 'markMissed must be a no-op outside wait');
}

// --- 8) bầy cuối: tăng theo stage xói mòn, trần 30 -------------------------
assert(escapeHordeSize(8) === 10, 'escape horde on day 8 (stage 0) must be 10');
assert(escapeHordeSize(31) === 12, 'escape horde on day 31 (stage 1) must be 12');
assert(escapeHordeSize(61) === 14, 'escape horde on day 61 (stage 2) must be 14');
assert(escapeHordeSize(241) === 18, 'escape horde on day 241 (stage 4) must be 18');
assert(escapeHordeSize(9999) <= ESCAPE3D.hordeMax, 'escape horde must never exceed the cap');

// --- 9) điểm hẹn: Ga Hà Nội thật trong map, null khi thiếu ------------------
{
  const a = resolveEscapeAnchor(fakeMap);
  assert(a !== null && a.zoneSlug === 'ga-hanoi' && a.x === -480 && a.z === -310,
    'escape anchor must resolve to the road point nearest Ga Ha Noi');
  assert(resolveEscapeAnchor(noStationMap) === null, 'escape anchor must be null when the map has no Ga Ha Noi');
  assert(typeof resolveTraderAnchor === 'function' && TRADER_SPOTS[2].label === 'Ga Hà Nội',
    'rendezvous must reuse TRADER_SPOTS[2] (Ga Ha Noi)');
  assert(escapeSpotLabel().includes('Ga Hà Nội'), 'escape spot label must name Ga Ha Noi');
  assert(ESCAPE_SPOT_LABEL.includes('Sân ga Hà Nội'), 'escape spot display label must be San ga Ha Noi');
}

// --- 10) tin đài: kích hoạt + nhắc chuyến bay ngày mai ----------------------
{
  let s = ensureEscapeForDay(freshEscape3d(), 5).state;
  const bc = pendingEscapeBroadcast(s, 5);
  assert(bc !== null && bc.mode === 'announce', 'contact must have a pending announce broadcast');
  assert(bc.text.includes('Sân ga Hà Nội') && bc.text.includes('14:00') && bc.text.includes('4 Can xăng'),
    'announce text must name the spot, 14:00 and the fuel requirement');
  s = markEscapeBroadcast(s, 'announce', 5);
  assert(pendingEscapeBroadcast(s, 5) === null, 'announce must not repeat after being marked');
  const w = reachWait();
  assert(pendingEscapeBroadcast(w, 7) !== null && pendingEscapeBroadcast(w, 7).mode === 'reminder',
    'wait on day 7 (flight day 8 tomorrow) must have a reminder broadcast');
  assert(pendingEscapeBroadcast(w, 8) === null, 'no reminder on the flight day itself (it is today, not tomorrow)');
  assert(pendingEscapeBroadcast(w, 9) === null, 'no reminder when tomorrow (day 10) has no flight');
  const w2 = markEscapeBroadcast(w, 'reminder', 7);
  assert(pendingEscapeBroadcast(w2, 7) === null, 'reminder must not repeat the same day');
  assert(buildEscapeAnnounceText(s).includes('NGÀY 8'), 'announce text must name the first flight day 8');
  assert(buildEscapeFlightReminderText(w, 8).includes('ngày 8'), 'reminder text must name the flight day');
}

// --- 11) radio: tin 'escape' phát sau quest, trước tin xoay -----------------
{
  const s = freshRadio3d();
  s.listening = true;
  s.lastSlot = 0;
  const ctx = {
    hasRadio: true, batteryCount: 5, day: 5, hour: 6, raining: false,
    rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 0,
    questPending: false, escapePending: true, escapeText: '🚁 TEST ESCAPE',
  };
  assert(pickBroadcastKind(s, 5, 1, false, { escapePending: true }) === 'escape',
    'escapePending must pick the escape broadcast kind');
  assert(pickBroadcastKind(s, 5, 1, true, { escapePending: true }) === 'quest',
    'quest must still win priority over escape');
  const r = tickRadio(s, 360, 60, ctx);
  assert(r.broadcasts.length === 1 && r.broadcasts[0].kind === 'escape' && r.broadcasts[0].text === '🚁 TEST ESCAPE',
    'tickRadio must emit the escape broadcast with the escape3d text');
  assert(buildBroadcastText('escape', ctx, 5, 6) === '🚁 TEST ESCAPE',
    'buildBroadcastText escape must use ctx.escapeText');
  const s2 = freshRadio3d();
  s2.listening = true;
  s2.lastSlot = 0;
  const r2 = tickRadio(s2, 360, 60, { ...ctx, escapePending: false });
  assert(r2.broadcasts.length === 1 && r2.broadcasts[0].kind !== 'escape',
    'no escape broadcast when escapePending is false');
  // Nhảy giờ qua 2 slot: tin escape chỉ phát 1 lần, không trùng.
  const s3 = freshRadio3d();
  s3.listening = true;
  s3.lastSlot = 0;
  const r3 = tickRadio(s3, 720, 120, ctx);
  assert(r3.broadcasts.filter((b) => b.kind === 'escape').length === 1,
    'escape broadcast must fire at most once even when 2 slots are missed');
}

// --- 12) HUD: dòng trạng thái từng bước --------------------------------------
{
  const idle = escapeHudLines(freshEscape3d(), 1, 9, emptyBag, true);
  assert(idle.join(' ').includes('ngày 5'), 'idle HUD must say the radio will report on day 5');
  const prep = advanceContact(ensureEscapeForDay(freshEscape3d(), 5).state, true);
  const prepLines = escapeHudLines(prep, 6, 9, (id) => (id === 'fuel' ? 2 : 0), true);
  assert(prepLines.some((l) => l.includes('Can xăng: 2/4')), 'prep HUD must show fuel progress 2/4');
  const w = reachWait();
  const waitLines = escapeHudLines(w, 7, 9, emptyBag, true);
  assert(waitLines.some((l) => l.includes('ngày 8') && l.includes('14:00')), 'wait HUD must name the next flight day 8 at 14:00');
  assert(escapeHudLines({ ...w, missedCount: 1 }, 9, 9, emptyBag, true).some((l) => l.includes('lỡ 1 chuyến')),
    'wait HUD must report missed flights');
  assert(escapeHudLines({ ...w, status: 'won', wonDay: 8 }, 8, 14, emptyBag, true).some((l) => l.includes('ĐÃ THOÁT')),
    'won HUD must show the win line');
  assert(escapeHudLines({ ...w, status: 'ready' }, 6, 9, fullBag, false).some((l) => l.includes('chưa xác định')),
    'ready HUD with a missing anchor must warn the spot is unknown');
}

// --- 13) save/load: roundtrip giữ tiến độ, save cũ -> idle -------------------
{
  const w = reachWait();
  const w2 = deserializeEscape(serializeEscape(w));
  assert(w2.status === 'wait' && w2.handedDay === 6 && w2.activatedDay === 5, 'save/load roundtrip must keep wait state');
  const won = completeBoarding(w, 8);
  const won2 = deserializeEscape(serializeEscape(won));
  assert(won2.status === 'won' && won2.wonDay === 8, 'save/load roundtrip must keep the win');
  assert(deserializeEscape(undefined).status === 'idle', 'old save without escape must load as idle');
  assert(deserializeEscape({ status: 'ready' }).status === 'idle', 'corrupt save (ready without activatedDay) must fall back to idle');
  assert(deserializeEscape({ status: 'bogus', activatedDay: 5 }).status === 'idle', 'unknown status must fall back to idle');
  assert(deserializeEscape(null).status === 'idle', 'null save must load as idle');
}

// --- 14) wiring tĩnh: main3d.ts ----------------------------------------------
assert(escapeSrc.includes('escape: serializeEscape(ctx.escape!.state())') && escapeSrc.includes('deserializeEscape(data.escape)'),
  'save/load must carry the escape field');
assert(main.includes('escape = freshEscape3d();'), 'new game must reset the escape campaign');
assert(main.includes('function triggerWin()'), 'main3d must have triggerWin (real win screen, not a toast)');
assert(main.includes("document.getElementById('win-summary')") && main.includes("document.getElementById('win-stats')"),
  'triggerWin must fill the win summary + stats');
assert(main.includes('modalWin') && main.includes('modalGameOver, modalWin'),
  'ALL_MODALS must include modalWin so the win screen pauses the game like game over');
assert(main.includes('gameWon') && main.includes('state.dead || gameWon'),
  'saveGame must be blocked after winning (like after death)');
assert(main.includes('ensureEscapeForDay(escape, state.day)'), 'hourly tick must ensure the escape campaign for the day');
assert(main.includes('spawnEscapeHorde()') && escapeSrc.includes('hordeSpawnedDay') && escapeSrc.includes('spawnHorde()'),
  'hourly tick must spawn the final horde once on flight day 14:00');
// S7: the 15:00 miss, broadcast ask/mark and contact advance live
// in their modules now — markMissed + checkPrep in escape3d.ts
// (registerEscapeHourly), the broadcast fields in radio3d.ts
// (registerRadioHourly); main3d only feeds the hosts.
assert(escapeSrc.includes('markMissed(h.escape(), day)'), 'hourly tick must mark a missed flight at 15:00');
assert(radio.includes('pendingEscapeBroadcast(h.escape(), day)'), 'hourly tick must ask for the pending escape broadcast');
assert(radio.includes('escapePending:') && radio.includes('escapeText:'), 'tickRadio ctx must carry escapePending + escapeText');
assert(radio.includes('markEscapeBroadcast(h.escape(),'), 'broadcast escape must be marked announced after tickRadio');
assert(radio.includes('advanceContact(h.escape(), true)'), 'hearing a broadcast in contact must advance the campaign');
assert(escapeSrc.includes('checkPrep(h.escape(),'), 'hourly tick must check the prep checklist');
assert(main.includes('handInEscapeAtSpot') && main.includes('boardEscapeHelicopter'),
  'main3d must have hand-in + boarding handlers');
assert(main.includes('escapeGroup') && main.includes('refreshEscapeVisual'),
  'main3d must have the rendezvous marker (escapeGroup) + refreshEscapeVisual');
assert(main.includes("document.getElementById('escape-panel')"), 'syncHud must update the escape panel');
assert(escapeSrc.includes('triggerHeli(ctx.px, ctx.pz, RADIO3D.heliDurationSec'),
  'extraction must reuse the helicopter visual (no separate heli system)');
// [E] bước 0c: escape phải đứng NGAY SAU nhiệm vụ radio (0b), TRƯỚC NPC (1).
// S4: order lives in the registry priorities — prompt and handler
// read the same table, so they cannot diverge.
// S6b: the npc entry lives in barter3d.ts — merge both tables.
// S6c1: the escape + radioquest entries live in their modules — merge them too.
const barter = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const radioquestSrc = readFileSync('src/renderer3d/radioquest3d.ts', 'utf8');
const regPairs = [
  ...main.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...escapeSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...radioquestSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
assert(pri('radioquest') === 5 && pri('escape') === 6 && pri('npc') === 10,
  '[E] registry must order radio quest (5) -> escape (6) -> recruit NPC (10)');
// S6c1: escape prompt lives in the escape3d.ts entry now, not in main3d.
assert(escapeSrc.includes('[E] LÊN TRỰC THĂNG') && escapeSrc.includes('[E] Bàn giao hành trang'),
  'escape prompt must show [E] board + [E] hand-in');
assert(escapeSrc.includes('export function registerEscapeInteracts()') &&
  escapeSrc.includes("id: 'escape', priority: 6") && main.includes('registerEscapeInteracts();'),
  'S6c1: escape entry must live in escape3d.ts (registerEscapeInteracts), called at boot in main3d.ts');
// --- S6c1: tryEscapeInteract3D with a mock host ---------------------------
// Same pattern as S6b's mock-host tests in check_vehicles3d.mjs: a fake
// EscapeInteractHost records board/handIn calls, so the moved [E]
// logic runs without a browser.
{
  const anchor = { x: 10, z: 10, label: 'Ga Hà Nội', traderName: 'Ga Hà Nội', zone: 'ga_hanoi', zoneSlug: 'ga-hanoi', spotLabel: 'Sân ga Hà Nội — điểm hẹn trực thăng' };
  const mkCtx = (host) => ({ px: 10, pz: 11, floor: 0, day: 8, gameMinutes: 14 * 60, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 9, escape: host });
  const state = { boarded: 0, handedIn: 0 };
  const mkHost = (status) => ({
    anchor: () => anchor, escape: () => ({ status }),
    board: () => { state.boarded++; }, handIn: () => { state.handedIn++; },
  });
  assert(m.tryEscapeInteract3D(mkCtx(mkHost('ready'))) === true && state.handedIn === 1 && state.boarded === 0,
    'S6c1 tryEscapeInteract3D: ready -> hands in the checklist');
  assert(m.tryEscapeInteract3D(mkCtx(mkHost('wait'))) === true && state.boarded === 1,
    'S6c1 tryEscapeInteract3D: wait -> boards the helicopter');
  assert(m.tryEscapeInteract3D(mkCtx(mkHost('prep'))) === false && state.boarded === 1 && state.handedIn === 1,
    'S6c1 tryEscapeInteract3D: prep (not ready/wait) -> false, nothing happens');
  const far = { ...mkHost('ready'), anchor: () => ({ ...anchor, x: 100, z: 100 }) };
  assert(m.tryEscapeInteract3D(mkCtx(far)) === false && state.handedIn === 1,
    'S6c1 tryEscapeInteract3D: anchor out of reach -> false, no hand-in');
  assert(m.tryEscapeInteract3D(mkCtx(undefined)) === false,
    'S6c1 tryEscapeInteract3D: no host -> false');
}
// Trực thăng thả hàng + nhiệm vụ radio không được đụng: lịch cũ còn nguyên.
// S7: the drop lives in world3d.ts (registerHelicopterHourly).
assert(world.includes('supplyDropWillHappen(day)') && world.includes('dropSupplyCrate()'),
  'supply drop must still fire from the regular helicopter block only');
assert(main.includes('deliverQuestAtSpot'), 'radio quest delivery must still exist untouched');

// --- 15) wiring tĩnh: radio3d.ts / index.html / README / check_all ----------
assert(radio.includes("'escape'") && radio.includes('escapePending'),
  'radio3d must have the escape broadcast kind + escapePending ctx');
assert(html.includes('id="modal-win"') && html.includes('id="btn-win-menu"')
  && html.includes('id="win-summary"') && html.includes('id="win-stats"'),
  'index.html must have the win modal + menu button + summary + stats');
assert(html.includes('id="escape-panel"'), 'index.html must have the escape HUD panel');
assert(readme.includes('Chiến dịch thoát') || readme.includes('CHUYẾN BAY CUỐI CÙNG'),
  'README must document the escape campaign');
assert(checkAll.includes('check_escape3d.mjs'), 'check_all.mjs must register check_escape3d.mjs');

// --- loop9-trader-step2: refreshEscapeVisual KHÔNG được cache kết quả null
// Cùng mẫu key-guard lỗi như refreshTraderVisual (key ghi trước khi
// resolve): loadZone gán zoneSlug trước await fetch, currentMap sau;
// animate() mỗi frame gọi refresh trong cửa sổ fetch -> resolveEscapeAnchor
// (qua resolveTraderAnchor, spotIdx 2 Ga Hà Nội) trên map cũ -> null + key
// đã ghi -> vòng điểm hẹn biến mất vĩnh viễn tới khi đổi ngày/bước. Chạy
// đúng hàm thật trích từ main3d.ts: lần 1 map sai quận (null là đúng),
// lần 2 map đúng quận cùng key (anchor PHẢI hồi lại).
// Fail-on-old: FAIL trên code cũ.
{
  const fnStart = main.indexOf('function refreshEscapeVisual()');
  const fnEnd = main.indexOf('\n}\n', fnStart);
  assert(fnStart >= 0 && fnEnd > fnStart, 'refreshEscapeVisual must exist in main3d.ts');
  const fnJs = transformSync(main.slice(fnStart, fnEnd + 3), { loader: 'ts' }).code;
  assert(main.indexOf('escapeVisualKey = key', fnStart) > main.indexOf('resolveEscapeAnchor(currentMap', fnStart),
    'escapeVisualKey must only be stamped AFTER a successful resolveEscapeAnchor (never cache a null anchor)');
  const wrongMap = { pois: [], buildings: [{ name: 'Chợ Thái Hà', poly: [[0, 0], [1, 0], [1, 1]] }], roads: [{ pts: [[0, 0]] }] };
  const rightMap = { pois: [], buildings: [{ name: 'Ga Hà Nội', poly: [[0, 0], [10, 0], [10, 10], [0, 10]] }], roads: [{ pts: [[5, 20]] }] };
  const S = {
    escape: { status: 'ready', handedDay: 0, wonDay: 0 }, escapeVisualKey: '', escapeAnchor: null,
    escapeAnchorMissing: false, state: { day: 1, zoneSlug: 'ga-hanoi' }, currentMap: wrongMap,
    escapeGroup: { visible: false, position: { set() {} } },
  };
  const runRefresh = new Function('S', 'ensureEscapeForDay', 'resolveEscapeAnchor', `
    let escape = S.escape, escapeVisualKey = S.escapeVisualKey, escapeAnchor = S.escapeAnchor;
    let escapeAnchorMissing = S.escapeAnchorMissing;
    const state = S.state; let currentMap = S.currentMap; const escapeGroup = S.escapeGroup;
    ${fnJs}
    return () => {
      currentMap = S.currentMap;
      refreshEscapeVisual();
      S.escape = escape; S.escapeVisualKey = escapeVisualKey; S.escapeAnchor = escapeAnchor;
      S.escapeAnchorMissing = escapeAnchorMissing;
    };
  `)(S, ensureEscapeForDay, resolveEscapeAnchor);
  runRefresh();
  assert(S.escapeAnchor === null, 'escape refresh with wrong-zone map must leave anchor null');
  assert(S.escapeAnchorMissing === true, 'escape refresh must flag the rendezvous as undetermined while anchor is null');
  S.currentMap = rightMap;
  runRefresh();
  assert(S.escapeAnchor !== null && S.escapeAnchor.x === 5 && S.escapeAnchor.z === 20,
    'escape refresh must recover the anchor once the right map arrives (same zone/day/spot — must NOT cache the null)');
  assert(S.escapeAnchorMissing === false, 'escape rendezvous must stop being flagged missing once the anchor recovers');
  assert(S.escapeGroup.visible === true, 'escape rendezvous ring must become visible once the anchor recovers');
}

console.log(`check_escape3d.mjs: ${checks} checks passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
