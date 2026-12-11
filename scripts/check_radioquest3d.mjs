// check_radioquest3d.mjs — Nhiệm vụ cứu trợ qua đài phát sóng 3D
// (src/renderer3d/radioquest3d.ts + móc 'quest' trong radio3d.ts,
// pure logic). Runtime test qua esbuild bundle (pattern của
// check_trader3d.mjs) + static wiring asserts trên main3d.ts /
// radio3d.ts / README.md.
// Số liệu đối chiếu đề bài + game hiện có: lịch hash theo ngày
// (hashDay, salt 41, ~50% số ngày có nhiệm vụ), tối đa 1 nhiệm vụ mở,
// món + số lượng + 1 trong 4 điểm hẹn của thương nhân + hạn 2–3 ngày;
// giao đủ thì trừ đúng số + thưởng đúng bậc, giao thiếu bị từ chối,
// quá hạn thì hết (đài báo "đã quá hạn"); thưởng KHÔNG có huyết thanh;
// hoàn thành 3 nhiệm vụ thì nhiệm vụ sau thưởng +1 bậc; save/load
// giữ nhiệm vụ + số lần hoàn thành, save cũ -> không nhiệm vụ mở.
// Fail-on-old: FAILS on master fc7100f (no radioquest3d.ts).
// Run: node scripts/check_radioquest3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

if (!existsSync('src/renderer3d/radioquest3d.ts')) {
  console.log('FAIL: src/renderer3d/radioquest3d.ts missing (radio quests not implemented)');
  process.exit(1);
}
const out = join(tmpdir(), 'check-radioquest3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-radioquest3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.rollQuestSpec !== 'function' || !m.QUEST3D || !m.QUEST_REQUESTS) {
  console.log('FAIL: rollQuestSpec/QUEST3D/QUEST_REQUESTS missing from src/renderer3d/radioquest3d.ts');
  process.exit(1);
}
const {
  QUEST3D, QUEST_GIVERS, QUEST_REQUESTS, QUEST_REWARDS, TRADER_SPOTS,
  buildQuestAnnounceText, buildQuestExpiredText, buildBroadcastText,
  checkQuestDelivery, completeQuest, deserializeQuest, ensureQuestForDay,
  freshRadio3d, freshRadioQuest3d, heliWillFly, markQuestBroadcast,
  pendingQuestBroadcast, pickBroadcastKind, questBaseTier, questGiverName,
  questIssuesOnDay, questRequestValue, questSpotLabel, resolveQuestAnchor,
  rollQuestSpec, serializeQuest, supplyDropWillHappen, tickRadio,
  traderSpotIndexForDay, RADIO3D,
} = m;

// --- helpers ---------------------------------------------------------------
const fakeMap = {
  pois: [
    { kind: 'marketplace', name: 'Chợ Thái Hà', x: 443.4, y: 274.5 },
    { kind: 'marketplace', name: 'Chợ Đồng Xuân', x: -233.5, y: -750.2 },
    { kind: 'fuel', name: 'Trạm xăng dầu số 1', x: -17.9, y: 578.4 },
    { kind: 'police', name: 'Công an phường Láng', x: -614.6, y: 437.4 },
  ],
  buildings: [{ name: 'Ga Hà Nội', poly: [[-522.6, -449.1], [-496.9, -449.1], [-496.9, -173.8], [-522.6, -173.8]] }],
  roads: [{ pts: [[-540, -310], [-480, -310]] }],
};
/** Nhiệm vụ mở mẫu (roll thật 1 ngày có nhiệm vụ) để test giao/thưởng. */
function openQuestOnDay(day) {
  let s = freshRadioQuest3d();
  for (let d = 1; d <= day; d++) s = ensureQuestForDay(s, d).state;
  return s;
}
const baseCtx = (over = {}) => ({
  hasRadio: true, batteryCount: 5, day: 3, hour: 6, raining: false,
  rainToday: false, rainTomorrow: false, herd: null, zombiesNear100: 2,
  ...over,
});
const mkListening = (slotAbsMin = 0) => {
  const s = freshRadio3d();
  s.listening = true;
  s.lastSlot = Math.floor(slotAbsMin / RADIO3D.broadcastEveryMin);
  return s;
};

// --- 1) hằng số + bảng yêu cầu / thưởng ------------------------------------
assert(QUEST3D.reach === 4.5, 'quest reach must be 4.5m like trader/NPC');
assert(QUEST3D.issueChance === 0.5, 'quest issue chance must be ~50% of days');
assert(QUEST3D.veteranAfter === 3, 'veteran bonus must unlock after 3 completed quests');
assert(QUEST3D.deadlineMinDays === 2 && QUEST3D.deadlineMaxDays === 3, 'quest deadline must be 2-3 days');
assert(QUEST_GIVERS.length === 4 && new Set(QUEST_GIVERS).size === 4, 'one distinct giver per spot');
assert(QUEST_REQUESTS.length >= 8, 'request pool must have >= 8 entries');
assert(QUEST_REQUESTS.every((r) => r.qty > 0), 'every request needs a positive qty');
assert(!QUEST_REQUESTS.some((r) => r.id === 'knox_serum'), 'quests must never ask for serum');
for (const tier of [1, 2, 3]) {
  assert(Array.isArray(QUEST_REWARDS[tier]) && QUEST_REWARDS[tier].length >= 2, `tier ${tier} must have >= 2 reward sets`);
  for (const set of QUEST_REWARDS[tier]) {
    assert(set.length > 0 && set.every((r) => r.qty > 0), `tier ${tier} reward sets must be non-empty with positive qty`);
    assert(!set.some((r) => r.id === 'knox_serum'), `tier ${tier} rewards must NEVER include knox_serum`);
  }
}
// Bậc thưởng theo giá trị yêu cầu (cùng thang traderValue).
assert(questRequestValue('canned_food', 3) === 45, 'canned_food x3 must be worth 45 pts');
assert(questRequestValue('ammo9', 5) === 150, 'ammo9 x5 must be worth 150 pts');
assert(questBaseTier(20) === 1 && questBaseTier(45) === 2 && questBaseTier(150) === 3, 'base tier must be 1 (<30) / 2 (<60) / 3 (else)');
assert(questGiverName(0) === 'Bác Hòa' && questGiverName(1) === 'Cô Mai', 'giver names must match spots');
assert(questSpotLabel(1) === 'Chợ Đồng Xuân, Phố Cổ', 'spot label must be "label, zone name"');
assert(questSpotLabel(99) === 'điểm hẹn', 'bad spotIdx must fall back to a generic label');

// --- 2) lịch hash ổn định cùng ngày, ~50% số ngày có nhiệm vụ ----------
const issueDays = Array.from({ length: 60 }, (_, i) => i + 1).filter((d) => questIssuesOnDay(d));
assert(issueDays.length >= 18 && issueDays.length <= 42, `~50% of 60 days should issue a quest (got ${issueDays.length}/60)`);
for (let d = 1; d <= 60; d++) {
  assert(questIssuesOnDay(d) === questIssuesOnDay(d), `issue flag must be stable within day ${d}`);
}

// --- 3) roll nhiệm vụ xác định, tránh điểm thương nhân, hạn 2–3 ngày ----
for (const d of issueDays.slice(0, 10)) {
  const a = rollQuestSpec(d, 0);
  const b = rollQuestSpec(d, 0);
  assert(JSON.stringify(a) === JSON.stringify(b), `quest spec day ${d} must be deterministic`);
  assert(QUEST_REQUESTS.some((r) => r.id === a.itemId && r.qty === a.qty), `quest day ${d} request must come from the pool`);
  assert(a.spotIdx >= 0 && a.spotIdx < TRADER_SPOTS.length, `quest day ${d} spotIdx must be 0..3`);
  assert(a.spotIdx !== traderSpotIndexForDay(d), `quest day ${d} spot must differ from the trader spot that day ([E] must not be stolen)`);
  assert(a.deadlineDay === d + 2 || a.deadlineDay === d + 3, `quest day ${d} deadline must be day+2 or day+3 (got ${a.deadlineDay})`);
  assert(a.rewardTier >= 1 && a.rewardTier <= 3, `quest day ${d} reward tier must be 1..3`);
  assert(a.reward.length > 0 && !a.reward.some((r) => r.id === 'knox_serum'), `quest day ${d} reward must be non-empty and serum-free`);
  assert(a.rewardTier === questBaseTier(questRequestValue(a.itemId, a.qty)),
    `quest day ${d} tier must match its request value (no veteran bonus at 0 completions)`);
}

// --- 4) thưởng +1 bậc sau 3 lần hoàn thành --------------------------------
{
  // Tìm 1 ngày có nhiệm vụ bậc 1 (để thấy +1 lên bậc 2) và 1 ngày bậc 2.
  const d1 = issueDays.find((d) => questBaseTier(questRequestValue(rollQuestSpec(d, 0).itemId, rollQuestSpec(d, 0).qty)) === 1);
  const d2 = issueDays.find((d) => questBaseTier(questRequestValue(rollQuestSpec(d, 0).itemId, rollQuestSpec(d, 0).qty)) === 2);
  assert(d1 !== undefined, 'there must be a tier-1 quest day in 60 days');
  assert(d2 !== undefined, 'there must be a tier-2 quest day in 60 days');
  if (d1 !== undefined) {
    assert(rollQuestSpec(d1, 3).rewardTier === 2, `veteran (3 done) must raise tier 1 -> 2 on day ${d1}`);
    assert(rollQuestSpec(d1, 2).rewardTier === 1, '2 completions must not raise the tier yet');
  }
  if (d2 !== undefined) {
    assert(rollQuestSpec(d2, 3).rewardTier === 3, `veteran must raise tier 2 -> 3 on day ${d2}`);
  }
  const d3 = issueDays.find((d) => questBaseTier(questRequestValue(rollQuestSpec(d, 0).itemId, rollQuestSpec(d, 0).qty)) === 3);
  if (d3 !== undefined) assert(rollQuestSpec(d3, 3).rewardTier === 3, 'veteran bonus must cap at tier 3');
}

// --- 5) ensureQuestForDay: phát / giữ / quá hạn ---------------------------
{
  const d = issueDays[0];
  let s = freshRadioQuest3d();
  for (let day = 1; day < d; day++) {
    const r = ensureQuestForDay(s, day);
    s = r.state;
    assert(!r.justExpired, `no quest can expire before the first issue day (${day})`);
  }
  const before = s;
  const issued = ensureQuestForDay(s, d);
  assert(issued.state.status === 'open' && issued.state.dayIssued === d, `day ${d} must issue an open quest`);
  assert(issued.state !== before, 'issuing must return a new state object');
  const same = ensureQuestForDay(issued.state, d);
  assert(same.state === issued.state, 'same day must keep the same quest state (no re-roll)');
  // Vẫn mở tới đúng ngày hạn, hết ngay ngày sau hạn.
  const dl = issued.state.deadlineDay;
  const atDeadline = ensureQuestForDay(issued.state, dl);
  assert(atDeadline.state.status === 'open' && !atDeadline.justExpired, 'quest must stay open through its deadline day');
  const over = ensureQuestForDay(issued.state, dl + 1);
  assert(over.state.status === 'expired' && over.justExpired, 'quest must expire the day after its deadline');
  const overAgain = ensureQuestForDay(over.state, dl + 1);
  assert(overAgain.state === over.state && !overAgain.justExpired, 'expiry must fire exactly once');
  // Ngày không phát nhiệm vụ thì không có gì mở.
  const noDay = Array.from({ length: 60 }, (_, i) => i + 1).find((x) => !questIssuesOnDay(x));
  assert(noDay !== undefined, 'there must be a non-issue day in 60 days');
  const none = ensureQuestForDay(freshRadioQuest3d(), noDay);
  assert(none.state.status === 'none', `day ${noDay} must not issue a quest`);
}

// --- 6) tin đài: phát nhiệm vụ / quá hạn, đánh dấu 1 lần ------------------
{
  const d = issueDays[0];
  const s = openQuestOnDay(d);
  assert(s.status === 'open', 'setup: quest must be open');
  const bc = pendingQuestBroadcast(s, 'Đồ hộp');
  assert(bc && bc.mode === 'announce', 'fresh open quest must have an announce broadcast pending');
  assert(bc.text.includes('NHIỆM VỤ CỨU TRỢ') && bc.text.includes('Đồ hộp'),
    'announce text must name the mission + the item');
  // Đợt 19: hạn là CUỐI ngày deadlineDay (giao được cả trong ngày
  // hạn — checkQuestDelivery pass đúng ngày hạn, nhật ký [J] ghi
  // "Hạn ngày D" + "Hết hạn hôm nay") nên tin đài không được nói
  // "TRƯỚC NGÀY D" (nghe như phải giao trước khi ngày D bắt đầu).
  assert(!bc.text.includes('TRƯỚC NGÀY'), 'announce text must NOT say "TRƯỚC NGÀY" (ambiguous deadline)');
  assert(bc.text.includes(`HẠN CUỐI NGÀY ${s.deadlineDay} (giao trước khi hết ngày ${s.deadlineDay})`),
    'announce text must name the deadline as end of day, matching the [J] log');
  assert(bc.text.includes(`hết ngày ${s.deadlineDay} mà chưa giao thì không còn nhận nữa`),
    'announce reminder must say the quest stops at end of the deadline day');
  assert(bc.text.includes(questSpotLabel(s.spotIdx)), 'announce text must name the meetup spot');
  const marked = markQuestBroadcast(s, 'announce');
  assert(marked.announcedDay === s.dayIssued && pendingQuestBroadcast(marked) === null,
    'announce must be marked once and never repeat');
  // Quá hạn: tin "đã quá hạn", cũng chỉ 1 lần.
  const exp = ensureQuestForDay(marked, s.deadlineDay + 1).state;
  const bc2 = pendingQuestBroadcast(exp, 'Đồ hộp');
  assert(bc2 && bc2.mode === 'expired' && bc2.text.includes('QUÁ HẠN') && bc2.text.includes(`ngày ${s.deadlineDay}`),
    'expired quest must broadcast a "quá hạn" notice with the deadline');
  assert(pendingQuestBroadcast(markQuestBroadcast(exp, 'expired')) === null, 'expiry notice must be marked once');
  assert(buildQuestAnnounceText(s, 'Đồ hộp').includes(`${s.qty}× Đồ hộp`),
    'announce builder must show qty + item name');
  assert(buildQuestExpiredText(s, 'Đồ hộp').includes('QUÁ HẠN'), 'expiry builder must say QUÁ HẠN');
}

// --- 7) giao đồ: đủ thì ok, thiếu / hết hạn / không mở thì từ chối ------
{
  const d = issueDays[0];
  const s = openQuestOnDay(d);
  const have = (id) => (id === s.itemId ? s.qty : 0);
  const short = (id) => (id === s.itemId ? s.qty - 1 : 0);
  assert(checkQuestDelivery(s, d, have).ok, 'exact requested qty must pass delivery');
  assert(checkQuestDelivery(s, d, (id) => (id === s.itemId ? s.qty + 5 : 0)).ok, 'more than requested must also pass (only the requested qty is taken)');
  const rShort = checkQuestDelivery(s, d, short);
  assert(!rShort.ok && rShort.reason.includes(`${s.qty - 1}`), `short delivery must be refused and show have/qty (got: ${rShort.reason})`);
  const rNone = checkQuestDelivery(s, d, () => 0);
  assert(!rNone.ok, 'empty inventory must be refused');
  const rLate = checkQuestDelivery(s, s.deadlineDay + 1, have);
  assert(!rLate.ok && rLate.reason.includes('quá hạn'), 'delivery after the deadline must be refused as expired');
  assert(checkQuestDelivery(s, s.deadlineDay, have).ok, 'delivery ON the deadline day must still pass');
  const rClosed = checkQuestDelivery(freshRadioQuest3d(), d, have);
  assert(!rClosed.ok, 'delivery with no open quest must be refused');
  // Hoàn thành: trạng thái done + đếm +1, không phát lại cùng ngày.
  const done = completeQuest(s, d);
  assert(done.status === 'done' && done.completedCount === s.completedCount + 1, 'completeQuest must mark done and count +1');
  assert(done.lastIssueDay === d, 'completeQuest must stamp the completion day into lastIssueDay (blocks same-day re-issue)');
  const afterDone = ensureQuestForDay(done, d);
  assert(afterDone.state.status === 'done', 'no new quest may issue on the same day one was completed');
  // Đợt 19 (hồi quy): giao MUỘN — nhiệm vụ phát ngày 1, giao ngày
  // 3 (hạn ngày 4) — xong ngày 3 thì KHÔNG được phát ngay nhiệm vụ
  // ngày 3 (trước đây lastIssueDay vẫn là 1 nên frame sau phát
  // ngay, status lật lại 'open'); ngày 4 mới được phát nhiệm vụ mới.
  {
    const s1 = openQuestOnDay(1);
    assert(s1.status === 'open' && s1.dayIssued === 1, 'setup: day-1 quest must be open');
    const doneLate = completeQuest(s1, 3);
    assert(doneLate.status === 'done' && doneLate.lastIssueDay === 3, 'late completion must stamp day 3');
    assert(ensureQuestForDay(doneLate, 3).state.status === 'done',
      'no new quest may issue on day 3 after a late delivery on day 3');
    const nextDay = ensureQuestForDay(doneLate, 4);
    assert(questIssuesOnDay(4) && nextDay.state.status === 'open' && nextDay.state.dayIssued === 4,
      'a new quest may issue the NEXT day (day 4) after a late delivery');
  }
}

// --- 8) móc tin 'quest' vào radio3d: ưu tiên + phát sóng ------------------
{
  // Tìm 1 ngày yên tĩnh: ngày mai không trực thăng/thả hàng, không
  // phải ngày cảnh báo cắt điện.
  let quiet = -1;
  for (let d = 3; d < 40; d++) {
    if (!heliWillFly(d + 1) && !supplyDropWillHappen(d + 1) && d !== 12 && d !== 13) { quiet = d; break; }
  }
  assert(quiet > 0, 'there must be a quiet day (no heli/drop/power warning tomorrow)');
  const s = mkListening(0);
  assert(pickBroadcastKind(s, quiet, 1, true) === 'quest', 'quest pending must win the rotation slot on a quiet day');
  assert(pickBroadcastKind(s, quiet, 1, false) !== 'quest', 'no quest broadcast without a pending quest');
  // Tin nhiệm vụ KHÔNG được chen lên trên cảnh báo trực thăng/thả
  // hàng/cắt điện (giữ nguyên thứ tự ưu tiên của check_radio3d).
  let warnDay = -1;
  for (let d = 2; d < 40; d++) if (heliWillFly(d + 1)) { warnDay = d; break; }
  assert(warnDay > 0, 'there must be a heli-warning day');
  assert(['heli', 'supplydrop'].includes(pickBroadcastKind(mkListening(0), warnDay, 1, true)),
    'heli warning must still outrank a pending quest');
  assert(pickBroadcastKind(mkListening(0), 13, 1, true) === 'power', 'power warning must still outrank a pending quest');
  // tickRadio phát đúng 1 tin quest (không trùng 2 slot bù).
  const questText = '📻 NHIỆM VỤ CỨU TRỢ: test';
  const r = tickRadio(mkListening(0), 360, 60, baseCtx({ day: quiet, questPending: true, questText }));
  assert(r.broadcasts.length === 1 && r.broadcasts[0].kind === 'quest' && r.broadcasts[0].text === questText,
    'tickRadio must broadcast the pending quest text once');
  const r2 = tickRadio(mkListening(0), 720, 60, baseCtx({ day: quiet, questPending: true, questText }));
  assert(r2.broadcasts.filter((b) => b.kind === 'quest').length <= 1, 'one tick must never broadcast the quest twice');
  assert(buildBroadcastText('quest', baseCtx({ questText }), 3, 6) === questText, 'quest broadcast text must come from ctx.questText');
}

// --- 9) save/load -----------------------------------------------------------
{
  const d = issueDays[0];
  const s = openQuestOnDay(d);
  const done = { ...s, completedCount: 2 };
  const back = deserializeQuest(serializeQuest(done));
  assert(back.status === 'open' && back.dayIssued === d && back.itemId === s.itemId && back.qty === s.qty,
    'save/load must keep the open quest (item + qty + day)');
  assert(back.spotIdx === s.spotIdx && back.deadlineDay === s.deadlineDay && back.rewardTier === s.rewardTier,
    'save/load must keep spot + deadline + tier');
  assert(JSON.stringify(back.reward) === JSON.stringify(s.reward), 'save/load must keep the exact reward');
  assert(back.completedCount === 2, 'save/load must keep completedCount');
  assert(JSON.stringify(serializeQuest(back)) === JSON.stringify(serializeQuest(done)), 'serialize must round-trip');
  assert(deserializeQuest(null).status === 'none' && deserializeQuest(undefined).completedCount === 0,
    'missing radioQuest save must default to fresh (no open quest)');
  assert(deserializeQuest({ status: 'open' }).status === 'none', 'corrupt open quest (no item/deadline) must reset to fresh');
  const badTier = deserializeQuest({ status: 'none', rewardTier: 9, completedCount: 1 });
  assert(badTier.rewardTier === 3, 'reward tier must clamp to 1..3 on load');
  const serumReward = deserializeQuest({ status: 'none', reward: [{ id: 'knox_serum', qty: 1 }, { id: 'ammo9', qty: 2 }] });
  assert(serumReward.reward.length === 1 && serumReward.reward[0].id === 'ammo9',
    'a smuggled serum reward must be dropped on load');
}

// --- 10) anchor giải đúng trên map thật ------------------------------------
{
  const a1 = resolveQuestAnchor(fakeMap, 1);
  assert(a1 && a1.x === -233.5 && a1.z === -750.2 && a1.giverName === 'Cô Mai' && a1.label === 'Chợ Đồng Xuân',
    'pho_co quest anchor must be Chợ Đồng Xuân POI with the giver name');
  const a0 = resolveQuestAnchor(fakeMap, 0);
  assert(a0 && a0.x === 443.4 && a0.z === 274.5 && a0.giverName === 'Bác Hòa', 'hoang_cau quest anchor must be Chợ Thái Hà POI');
  assert(resolveQuestAnchor({ pois: [], buildings: [], roads: [] }, 0) === null, 'empty map must resolve to null, not crash');
  assert(resolveQuestAnchor(fakeMap, 99) === null, 'bad spotIdx must resolve to null');
}

// --- 11) wiring tĩnh: main3d + radio3d + README + check_all --------------
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const radio = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const radioquestSrc = readFileSync('src/renderer3d/radioquest3d.ts', 'utf8');
assert(main.includes("from './radioquest3d'"), 'main3d must import radioquest3d');
assert(radioquestSrc.includes('serializeQuest(ctx.quest!.state())') && radioquestSrc.includes('deserializeQuest(data.radioQuest)'),
  'save/load must carry the radioQuest field');
assert(main.includes('ensureQuestForDay(quest, state.day)'), 'tick must call ensureQuestForDay');
assert(main.includes('pendingQuestBroadcast(quest'), 'hourly tick must ask for the pending quest broadcast');
// S7: the tickRadio ctx lives in radio3d.ts now (registerRadioHourly);
// the quest host in main3d only feeds it.
assert(radio.includes('questPending:') && radio.includes('questText:'), 'tickRadio ctx must carry questPending + questText');
assert(main.includes('markQuestBroadcast(quest,'), 'broadcast quest must be marked announced after tickRadio');
assert(main.includes('deliverQuestAtSpot'), 'main3d must have deliverQuestAtSpot');
assert(main.includes('questGroup'), 'main3d must have a quest giver mesh (questGroup)');
assert(main.includes('refreshQuestVisual'), 'main3d must refresh the quest visual per frame / loadZone');
// [E] bước 0b: quest phải đứng NGAY SAU thương nhân, TRƯỚC NPC.
// S4: order lives in the registry priorities — prompt and handler
// read the same table, so they cannot diverge.
// S6b: the npc entry lives in barter3d.ts — merge both tables.
// S6c1: the radioquest entry lives in radioquest3d.ts — merge it too.
const barter = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8'); // S6c1: trader entry lives here too
const regPairs = [
  ...main.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...radioquestSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...traderSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
assert(pri('trader') === 0 && pri('radioquest') === 5 && pri('npc') === 10,
  '[E] registry must order trader (0) -> quest giver (5) -> recruit NPC (10)');
// S6c1: quest prompt lives in the radioquest3d.ts entry now, not in main3d.
assert(radioquestSrc.includes('[E] Giao') && radioquestSrc.includes('hạn ngày'), 'quest prompt must show [E] deliver + deadline day');
assert(radioquestSrc.includes('export function registerQuestInteracts()') &&
  radioquestSrc.includes("id: 'radioquest', priority: 5") && main.includes('registerQuestInteracts();'),
  'S6c1: radioquest entry must live in radioquest3d.ts (registerQuestInteracts), called at boot in main3d.ts');
// --- S6c1: tryQuestInteract3D with a mock host ---------------------------
// Same pattern as S6b's mock-host tests in check_vehicles3d.mjs: a fake
// QuestInteractHost records the deliver call, so the moved [E] logic
// runs without a browser.
{
  const anchor = { x: 10, z: 10, label: 'Chợ Đồng Xuân', traderName: 'Chị Ba', zone: 'pho_co', zoneSlug: 'pho-co', giverName: 'Chị Ba' };
  const openQuest = { status: 'open', spotIdx: 0, itemId: 'canned_food', qty: 2, deadlineDay: 5, reward: [], completedCount: 0 };
  const mkCtx = (host) => ({ px: 10, pz: 11, floor: 0, day: 1, gameMinutes: 480, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 5, quest: host });
  const state = { delivered: 0 };
  const host = { anchor: () => anchor, quest: () => openQuest, deliver: () => { state.delivered++; }, itemName: (id) => id };
  assert(m.tryQuestInteract3D(mkCtx(host)) === true && state.delivered === 1,
    'S6c1 tryQuestInteract3D: open quest in reach -> delivers');
  const closed = { ...host, quest: () => ({ ...openQuest, status: 'done' }) };
  assert(m.tryQuestInteract3D(mkCtx(closed)) === false && state.delivered === 1,
    'S6c1 tryQuestInteract3D: quest not open -> false, no deliver');
  const far = { ...host, anchor: () => ({ ...anchor, x: 100, z: 100 }) };
  assert(m.tryQuestInteract3D(mkCtx(far)) === false && state.delivered === 1,
    'S6c1 tryQuestInteract3D: anchor out of reach -> false, no deliver');
  assert(m.tryQuestInteract3D(mkCtx(undefined)) === false,
    'S6c1 tryQuestInteract3D: no host -> false');
}
assert(radio.includes("'quest'") && radio.includes('questPending'), 'radio3d must have the quest broadcast kind + questPending ctx');
assert(radio.includes('pickBroadcastKind(s, ctx.day, s.lastSlot + 1 + i, questPending,'),
  'tickRadio must thread questPending into pickBroadcastKind (loop7-siege adds a 5th siege/storm extra arg after it)');
assert(readme.includes('Nhiệm vụ qua đài') || readme.includes('nhiệm vụ cứu trợ'),
  'README must document radio quests');
assert(checkAll.includes('check_radioquest3d.mjs'), 'check_all.mjs must register check_radioquest3d.mjs');

// --- loop9-trader-step2: refreshQuestVisual KHÔNG được cache kết quả null
// Cùng mẫu key-guard lỗi như refreshTraderVisual (key ghi trước khi
// resolve): loadZone gán zoneSlug trước await fetch, currentMap sau;
// animate() mỗi frame gọi refresh trong cửa sổ fetch -> resolve trên map
// cũ -> null + key đã ghi -> người nhờ giúp biến mất vĩnh viễn tới khi đổi
// ngày/quận. Chạy đúng hàm thật trích từ main3d.ts: lần 1 map sai quận
// (null là đúng), lần 2 map đúng quận cùng key (anchor PHẢI hồi lại).
// Fail-on-old: FAIL trên code cũ.
{
  const fnStart = main.indexOf('function refreshQuestVisual()');
  const fnEnd = main.indexOf('\n}\n', fnStart);
  assert(fnStart >= 0 && fnEnd > fnStart, 'refreshQuestVisual must exist in main3d.ts');
  const fnJs = transformSync(main.slice(fnStart, fnEnd + 3), { loader: 'ts' }).code;
  assert(main.indexOf('questVisualKey = key', fnStart) > main.indexOf('resolveQuestAnchor(currentMap', fnStart),
    'questVisualKey must only be stamped AFTER a successful resolveQuestAnchor (never cache a null anchor)');
  const wrongMap = { pois: [], buildings: [{ name: 'Chợ Thái Hà', poly: [[0, 0], [1, 0], [1, 1]] }], roads: [{ pts: [[0, 0]] }] };
  const rightMap = { pois: [], buildings: [{ name: 'Ga Hà Nội', poly: [[0, 0], [10, 0], [10, 10], [0, 10]] }], roads: [{ pts: [[5, 20]] }] };
  const S = {
    quest: { status: 'open', dayIssued: 1, spotIdx: 2, deadlineDay: 9 }, questVisualKey: '', questAnchor: null,
    state: { day: 1, zoneSlug: 'ga-hanoi' }, currentMap: wrongMap,
    questGroup: { visible: false, position: { set() {} } },
  };
  const runRefresh = new Function('S', 'ensureQuestForDay', 'resolveQuestAnchor', 'TRADER_SPOTS', `
    let quest = S.quest, questVisualKey = S.questVisualKey, questAnchor = S.questAnchor;
    const state = S.state; let currentMap = S.currentMap; const questGroup = S.questGroup;
    ${fnJs}
    return () => {
      currentMap = S.currentMap;
      refreshQuestVisual();
      S.quest = quest; S.questVisualKey = questVisualKey; S.questAnchor = questAnchor;
    };
  `)(S, ensureQuestForDay, resolveQuestAnchor, TRADER_SPOTS);
  runRefresh();
  assert(S.questAnchor === null, 'quest refresh with wrong-zone map must leave anchor null');
  S.currentMap = rightMap;
  runRefresh();
  assert(S.questAnchor !== null && S.questAnchor.x === 5 && S.questAnchor.z === 20,
    'quest refresh must recover the anchor once the right map arrives (same zone/day/spot — must NOT cache the null)');
  assert(S.questGroup.visible === true, 'quest giver mesh must become visible once the anchor recovers');
}

// --- 12) Đợt 19 — autotest radioquest + đường giao đồ thật ----------
// Autotest 'radioquest' (test 109) chạy toàn bộ luồng trong browser:
// nghe tin qua mốc phát sóng -> tới điểm hẹn -> giao qua [E] thật.
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
assert(autoSrc.includes("'radioquest',"), 'AUTOTEST_NAMES must list radioquest');
assert(autoSrc.includes('radioquest: () => this.autotestRadioquest(),'), 'dispatch must map radioquest to autotestRadioquest');
assert(autoSrc.includes('async autotestRadioquest()'), 'autotestRadioquest must exist');
assert(autoSrc.includes('debugSetDay(3)') && autoSrc.includes('minutesToNextBroadcastSlot'),
  'autotest must reach the day-3 quest via the natural broadcast slots (no hand-set state)');
assert(autoSrc.includes("document.body.dataset.showcase = 'radioquest-prompt'") &&
  autoSrc.includes("document.body.dataset.showcase = 'radioquest-done'"),
  'autotest must hold showcase frames for the eye-check (prompt + done log)');
assert(autoSrc.includes('quest(): RadioQuestState3D;') && main.includes('quest: () => quest,'),
  'AutotestHost must expose a quest() getter (bound in main3d) for reading the live quest state');
assert(autoSrc.includes('refreshQuestVisual(): void;') && main.includes('refreshQuestVisual,'),
  'AutotestHost must expose refreshQuestVisual (bound in main3d) for the anchor refresh after teleport');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
assert(checkAutotest.includes("'radioquest'"), 'check_autotest3d EXPECTED_AUTOTESTS must list radioquest (test 109)');
// Đường giao đồ thật trong main3d (deliverQuestAtSpot) — autotest
// chạy qua [E] registry nên các bước này phải đúng thứ tự: kiểm tra
// đủ đồ -> kiểm cân nặng TRƯỚC khi trừ -> trừ ĐÚNG số lượng -> cộng
// thưởng -> completeQuest -> toast "Đã giúp".
{
  const fnStart = main.indexOf('function deliverQuestAtSpot()');
  const fnEnd = main.indexOf('\n}\n', fnStart);
  assert(fnStart >= 0 && fnEnd > fnStart, 'deliverQuestAtSpot must exist in main3d.ts');
  const fn = main.slice(fnStart, fnEnd);
  assert(fn.includes('checkQuestDelivery(quest, state.day'), 'delivery must re-check the quest (open + in time + enough items)');
  const weightIdx = fn.indexOf('Túi đầy');
  const removeIdx = fn.indexOf('removeItem(quest.itemId, quest.qty)');
  assert(weightIdx > 0 && removeIdx > weightIdx, 'weight refusal must come BEFORE removing the requested items');
  assert(removeIdx > 0, 'delivery must remove exactly the requested qty');
  assert(fn.includes('addItem(r.id, r.qty)') && fn.includes('for (const r of quest.reward)'),
    'delivery must add each reward item');
  assert(fn.includes('quest = completeQuest(quest, state.day)'), 'delivery must mark the quest done via completeQuest on the delivery day');
  assert(fn.includes('Đã giúp'), 'delivery must toast "Đã giúp" with the reward');
}

console.log(`check_radioquest3d.mjs: ${checks} checks passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
