// check_survivorradio3d.mjs — Đài phát thanh người sống sót "Nhóm Cầu Giấy"
// (src/renderer3d/survivor3d.ts: phát sóng 09:00/15:00/21:00, sóng theo
// ngày 60% rõ / 25% yếu / 15% mất sóng, chỉnh 1 nấc theo khoảng cách
// tới điểm hẹn (<400m rõ hơn, >1200m yếu hơn), rao đổi đồ + điểm hẹn
// trong ngày ở 45% số ngày sóng rõ, nghe lần đầu/ngày +5 XP Sinh tồn,
// đổi đồ xong danh tiếng NPC +5 qua noteQuestCompleted, lưu field
// save `survivor` riêng, bản tin ghi vào radio.log kind 'survivor').
// Runtime test qua esbuild bundle (pattern của check_radioforecast3d.mjs) +
// static wiring asserts trên main3d.ts / autotest3d.ts / index.html / 3d.html.
// Số liệu đối chiếu game hiện có: 4 điểm TRADER_SPOTS (tránh điểm
// thương nhân + điểm nhiệm vụ radio hôm đó), thang traderValue
// (canned_food 15, ammo9 30, shells 45, antibiotic 45, battery 15,
// lighter 15, coffee 10, bread 8, rice 10, cigarettes 12, scrap 12,
// noodles 8, beer 10, bandage ~10 qua fallback), nhiệm vụ radio tối
// đa 1/ngày, danh tiếng +5/nhiệm vụ (REP3D.questGain).
// Fail-on-old: FAILS on master 13ecfb8 (không có đài người sống sót).
// Run: node scripts/check_survivorradio3d.mjs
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

const out = join(tmpdir(), 'check-survivorradio3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-survivorradio3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.survivorSignal !== 'function' || typeof m.rollSurvivorMeetup !== 'function' || !m.SURVIVOR3D) {
  console.log('FAIL: survivorSignal/rollSurvivorMeetup/SURVIVOR3D missing from src/renderer3d/survivor3d.ts (survivor radio not implemented)');
  process.exit(1);
}
const {
  SURVIVOR3D, SURVIVOR_GROUP, SURVIVOR_CONTACTS, SURVIVOR_STORIES,
  SURVIVOR_TRADE_PAIRS, buildSurvivorText, checkSurvivorTrade,
  deserializeSurvivor, freshRadio3d, freshSurvivor3d, isSurvivorHour,
  minutesToNextSurvivorSlot, onHour, questIssuesOnDay, questSpotLabel,
  RADIO3D, registerSurvivorHourly, registerSurvivorInteracts,
  registerSurvivorSave, resolveSurvivorAnchor, rollQuestSpec,
  rollSurvivorMeetup, runHourlyCallbacks, serializeSurvivor,
  survivorContactName, survivorMeetupAnnouncesToday, survivorMeetupToday,
  survivorSignal, survivorSlotIndex, survivorStoryForDay,
  survivorTradeValue, TRADER_SPOTS, traderSpotIndexForDay, traderValue,
  trySurvivorInteract3D,
} = m;

// --- helpers ---------------------------------------------------------------
const baseTextCtx = (over = {}) => ({
  day: 3, hour: 9, signal: 'clear', herd: null, zombiesNear100: 3,
  rainTomorrow: false, stormTomorrow: false, siegeTonight: false,
  meetup: null,
  ...over,
});
// Tìm 1 ngày thỏa điều kiện trong 3..120 (hash ổn định, không random).
const findDay = (pred) => {
  for (let d = 3; d <= 120; d++) if (pred(d)) return d;
  return -1;
};

// --- 1) khung phát sóng -----------------------------------------------------
assert(SURVIVOR_GROUP === 'Nhóm Cầu Giấy', `survivor group must be 'Nhóm Cầu Giấy' (got '${SURVIVOR_GROUP}')`);
assert(SURVIVOR3D.hours.length === 3 && SURVIVOR3D.hours[0] === 9 && SURVIVOR3D.hours[1] === 15 && SURVIVOR3D.hours[2] === 21,
  'survivor must air at 09:00 / 15:00 / 21:00');
assert(isSurvivorHour(9) && isSurvivorHour(15) && isSurvivorHour(21), '09/15/21 must be survivor hours');
assert(!isSurvivorHour(6) && !isSurvivorHour(12) && !isSurvivorHour(18) && !isSurvivorHour(0),
  '06/12/18/00 must NOT be survivor hours (no clash with Knox forecast slots 06/18)');
assert(survivorSlotIndex(9) === 0 && survivorSlotIndex(15) === 1 && survivorSlotIndex(21) === 2,
  'survivor slot indices must be 0/1/2 for 09/15/21');
assert(survivorSlotIndex(12) === -1, 'non-survivor hour must have slot index -1');
assert(minutesToNextSurvivorSlot(0) === 540, 'from 00:00 next survivor slot is 09:00 (540 min)');
assert(minutesToNextSurvivorSlot(540) === 360, 'exactly on 09:00 the next slot is 15:00 (360 min)');
assert(minutesToNextSurvivorSlot(1260) === 720, 'exactly on 21:00 the next slot is 09:00 next day (720 min)');
assert(minutesToNextSurvivorSlot(1439) === 541, 'from 23:59 next survivor slot is 09:00 next day (541 min)');
assert(SURVIVOR3D.xp === 5, 'first listen of the day must grant +5 Survival XP');
assert(SURVIVOR3D.reach === 4.5, 'survivor meetup interact reach must be 4.5m (same as trader/quest)');
assert(SURVIVOR3D.nearDistM === 400 && SURVIVOR3D.farDistM === 1200,
  'signal distance thresholds must be 400m (near) / 1200m (far)');
assert(SURVIVOR_CONTACTS.length === TRADER_SPOTS.length,
  'one survivor contact per trader spot (contact name follows spotIdx)');

// --- 2) sóng theo ngày: phân bố + xác định + chỉnh theo khoảng cách ---------
{
  let clear = 0, weak = 0, dead = 0;
  for (let d = 1; d <= 120; d++) {
    const s = survivorSignal(d);
    if (s === 'clear') clear++;
    else if (s === 'weak') weak++;
    else dead++;
    // Xác định: cùng ngày roll lại vẫn cùng sóng.
    assert(survivorSignal(d) === s, `survivorSignal(${d}) must be deterministic`);
  }
  // Kỳ vọng 120 ngày: ~72 rõ / ~30 yếu / ~18 mất sóng (60/25/15).
  // Dải rộng để hash không bị pin giòn, nhưng đủ chặt để bắt lỗi
  // muối/ngưỡng (vd clearBelow nhầm thành 0.9 sẽ ra ~108 clear).
  assert(clear >= 58 && clear <= 86, `120 days: clear must be ~60% (got ${clear})`);
  assert(weak >= 18 && weak <= 42, `120 days: weak must be ~25% (got ${weak})`);
  assert(dead >= 8 && dead <= 28, `120 days: dead must be ~15% (got ${dead})`);
  assert(clear + weak + dead === 120, 'signal counts must sum to 120 days');
  // Chỉnh 1 nấc theo khoảng cách: tìm 1 ngày mỗi loại sóng gốc rồi
  // kiểm tra nâng/hạ đúng 1 nấc, không nhảy 2 nấc.
  const clearDay = findDay((d) => survivorSignal(d) === 'clear');
  const weakDay = findDay((d) => survivorSignal(d) === 'weak');
  const deadDay = findDay((d) => survivorSignal(d) === 'dead');
  assert(clearDay > 0 && weakDay > 0 && deadDay > 0, 'need one clear, one weak and one dead day in 3..120');
  if (clearDay > 0) {
    assert(survivorSignal(clearDay, 100) === 'clear', 'clear day stays clear when near (<400m)');
    assert(survivorSignal(clearDay, 2000) === 'weak', 'clear day drops one step to weak when far (>1200m)');
    assert(survivorSignal(clearDay, 400) === 'clear', 'exactly 400m is NOT near (strict <)');
    assert(survivorSignal(clearDay, 1200) === 'clear', 'exactly 1200m is NOT far (strict >)');
  }
  if (weakDay > 0) {
    assert(survivorSignal(weakDay, 100) === 'clear', 'weak day rises one step to clear when near (<400m)');
    assert(survivorSignal(weakDay, 2000) === 'dead', 'weak day drops one step to dead when far (>1200m)');
  }
  if (deadDay > 0) {
    assert(survivorSignal(deadDay, 100) === 'weak', 'dead day rises one step to weak when near (<400m)');
    assert(survivorSignal(deadDay, 2000) === 'dead', 'dead day stays dead when far (>1200m)');
    assert(survivorSignal(deadDay, null) === 'dead', 'null distance must fall back to the day-only roll');
    assert(survivorSignal(deadDay, undefined) === 'dead', 'undefined distance must fall back to the day-only roll');
  }
}

// --- 3) điểm hẹn: xác định + tránh trader/quest + tỉ lệ rao -----------------
{
  // Xác định: cùng ngày roll lại vẫn cùng điểm/món.
  for (let d = 3; d <= 20; d++) {
    const a = rollSurvivorMeetup(d);
    const b = rollSurvivorMeetup(d);
    assert(JSON.stringify(a) === JSON.stringify(b), `rollSurvivorMeetup(${d}) must be deterministic`);
    assert(a.spotIdx >= 0 && a.spotIdx < TRADER_SPOTS.length, `meetup spotIdx must be a valid trader spot (got ${a.spotIdx})`);
    assert(a.wantId && a.wantQty > 0 && a.offer.length > 0, `meetup day ${d} must have a want and an offer`);
    assert(!a.offer.some((o) => o.id === 'knox_serum'), `meetup offer must never include knox_serum (day ${d})`);
  }
  // Tránh điểm thương nhân + điểm nhiệm vụ radio hôm đó (không thì
  // [E] ở cùng chỗ bị cướp — cùng luật radioquest).
  for (let d = 3; d <= 120; d++) {
    const a = rollSurvivorMeetup(d);
    assert(a.spotIdx !== traderSpotIndexForDay(d),
      `meetup day ${d} must avoid the trader spot (${a.spotIdx})`);
    if (questIssuesOnDay(d)) {
      assert(a.spotIdx !== rollQuestSpec(d, 0).spotIdx,
        `meetup day ${d} must avoid the radio-quest spot (${a.spotIdx})`);
    }
  }
  // Tỉ lệ rao: 45% số ngày sóng rõ có điểm hẹn (hash muối riêng).
  let clearDays = 0, announced = 0;
  for (let d = 1; d <= 120; d++) {
    if (survivorSignal(d) !== 'clear') continue;
    clearDays++;
    if (survivorMeetupAnnouncesToday(d)) announced++;
    assert(survivorMeetupAnnouncesToday(d) === survivorMeetupAnnouncesToday(d),
      `survivorMeetupAnnouncesToday(${d}) must be deterministic`);
  }
  assert(clearDays > 50, `need enough clear days to measure the meetup rate (got ${clearDays})`);
  const rate = clearDays > 0 ? announced / clearDays : 0;
  assert(rate >= 0.30 && rate <= 0.60,
    `meetup announce rate on clear days must be ~45% (got ${announced}/${clearDays} = ${rate.toFixed(2)})`);
}

// --- 4) cân bằng đổi đồ: offer luôn có giá trị cao hơn want -----------------
{
  assert(SURVIVOR_TRADE_PAIRS.length === 10, `must have exactly 10 trade pairs (got ${SURVIVOR_TRADE_PAIRS.length})`);
  for (const p of SURVIVOR_TRADE_PAIRS) {
    const wantV = survivorTradeValue(p.want.id, p.want.qty);
    const offerV = p.offer.reduce((s, o) => s + survivorTradeValue(o.id, o.qty), 0);
    assert(wantV > 0, `trade pair want ${p.want.id} must have a known traderValue`);
    assert(offerV > 0, `trade pair offer ${p.offer.map((o) => o.id).join('+')} must have known traderValues`);
    const ratio = offerV / wantV;
    // Hào phóng như thưởng nhiệm vụ radio (~1.5–3×; cặp cà phê là
    // 3.5× vì bandage qua fallback — dải cho phép tới 4×).
    assert(ratio >= 1.2 && ratio <= 4.0,
      `trade pair ${p.want.qty}×${p.want.id} (${wantV}) -> ${p.offer.map((o) => `${o.qty}×${o.id}`).join('+')} (${offerV}) must be generous, ratio ${ratio.toFixed(2)} outside [1.2, 4.0]`);
    assert(!p.offer.some((o) => o.id === 'knox_serum'), 'trade pair offer must never include knox_serum');
    assert(p.want.id !== 'knox_serum', 'trade pair want must never be knox_serum');
  }
  // survivorTradeValue dùng đúng thang traderValue.
  assert(survivorTradeValue('antibiotic', 1) === traderValue('antibiotic'),
    'survivorTradeValue must use the traderValue scale');
  assert(survivorTradeValue('canned_food', 2) === 2 * traderValue('canned_food'),
    'survivorTradeValue must scale with quantity');
  assert(survivorTradeValue('canned_food', 0) === 0, 'zero quantity must be worth zero');
}

// --- 5) chuyện kể + tên liên lạc ---------------------------------------------
{
  assert(SURVIVOR_STORIES.length === 6, `must have exactly 6 survivor stories (got ${SURVIVOR_STORIES.length})`);
  for (let d = 1; d <= 30; d++) {
    const st = survivorStoryForDay(d);
    assert(SURVIVOR_STORIES.includes(st), `survivorStoryForDay(${d}) must be one of the 6 stories`);
    assert(survivorStoryForDay(d) === st, `survivorStoryForDay(${d}) must be deterministic`);
    assert(st.length > 20, 'each story must be a real sentence, not a stub');
  }
  assert(survivorContactName(0) === 'Anh Dũng' && survivorContactName(1) === 'Chị Lan'
    && survivorContactName(2) === 'Bác Vinh' && survivorContactName(3) === 'Cô Hạnh',
    'contact names must follow spotIdx (Anh Dũng / Chị Lan / Bác Vinh / Cô Hạnh)');
  assert(survivorContactName(4) === 'Anh Dũng', 'contact name must wrap around spotIdx');
  assert(survivorContactName(-1) === 'Cô Hạnh', 'negative spotIdx must wrap to the last contact');
}

// --- 6) buildSurvivorText: dữ liệu thật, không bịa ---------------------------
{
  // Sóng rõ + có điểm hẹn: header + chuyện + tin an toàn + rao đổi đồ.
  const meetupCtx = baseTextCtx({
    meetup: { spotLabel: 'Chợ Thái Hà', contactName: 'Anh Dũng', wantText: '2× Đồ hộp', offerText: '1× Thuốc kháng sinh' },
  });
  const t1 = buildSurvivorText(meetupCtx);
  assert(t1.includes('ĐÀI NGƯỜI SỐNG SÓT — Nhóm Cầu Giấy'), 'survivor text must carry the station header');
  assert(t1.includes('(ngày 3 9h)'), 'survivor text must carry the real day/hour');
  assert(t1.includes(survivorStoryForDay(3)), 'survivor text must include the story for that day');
  assert(t1.includes('Chợ Thái Hà') && t1.includes('Anh Dũng') && t1.includes('2× Đồ hộp') && t1.includes('1× Thuốc kháng sinh'),
    'clear-signal text must announce the meetup (spot, contact, want, offer)');
  assert(t1.includes('TRONG NGÀY HÔM NAY') && t1.includes('Hết ngày là nhóm dời trại'),
    'meetup text must state the same-day expiry');
  // Bầy gần nhất: hướng + khoảng cách thật từ ctx.
  const tHerd = buildSurvivorText(baseTextCtx({ herd: { dir: 'đông bắc', dist: 120 } }));
  assert(tHerd.includes('đông bắc') && tHerd.includes('120m'), 'herd warning must use the real herd direction/distance');
  assert(!tHerd.includes('NHÓM CẦN ĐỒ'), 'text without a meetup must not announce a trade');
  // Mật độ cao / trung bình / vắng (theo zombiesNear100 thật).
  assert(buildSurvivorText(baseTextCtx({ zombiesNear100: 20 })).includes('RẤT CAO (20 con trong 100m)'),
    'high density must be reported with the real count');
  assert(buildSurvivorText(baseTextCtx({ zombiesNear100: 8 })).includes('8 zombie trong 100m'),
    'medium density must be reported with the real count');
  assert(buildSurvivorText(baseTextCtx({ zombiesNear100: 0 })).includes('khá vắng zombie'),
    'empty area must be reported as quiet');
  // Thời tiết ngày mai + công thành đêm nay (lịch thật của game).
  const tStorm = buildSurvivorText(baseTextCtx({ stormTomorrow: true, siegeTonight: true }));
  assert(tStorm.includes('SIÊU BÃO BẮC BỘ'), 'storm tomorrow must be warned');
  assert(tStorm.includes('CÔNG THÀNH'), 'siege tonight must be warned');
  const tRain = buildSurvivorText(baseTextCtx({ rainTomorrow: true }));
  assert(tRain.includes('Ngày mai có mưa'), 'rain tomorrow must be warned');
  assert(!buildSurvivorText(baseTextCtx({})).includes('SIÊU BÃO') && !buildSurvivorText(baseTextCtx({})).includes('CÔNG THÀNH'),
    'clear weather must not warn of storm/siege');
  // Sóng yếu: chỉ chuyện + tin an toàn, KHÔNG rao đổi đồ.
  const tWeak = buildSurvivorText(baseTextCtx({
    signal: 'weak',
    meetup: { spotLabel: 'Chợ Thái Hà', contactName: 'Anh Dũng', wantText: '2× Đồ hộp', offerText: '1× Thuốc kháng sinh' },
  }));
  assert(tWeak.includes('Sóng yếu, nghe câu được câu mất'), 'weak-signal text must say the signal is weak');
  assert(!tWeak.includes('NHÓM CẦN ĐỒ') && !tWeak.includes('Chợ Thái Hà'),
    'weak-signal text must NOT announce the meetup/trade');
  assert(tWeak.includes('sóng yếu quá, nhóm không rao đổi đồ được'), 'weak-signal text must explain why no trade is announced');
  // Sóng rõ nhưng không có hẹn: không rao, cũng không nói sóng yếu.
  const tNoMeet = buildSurvivorText(baseTextCtx({ signal: 'clear', meetup: null }));
  assert(!tNoMeet.includes('NHÓM CẦN ĐỒ') && !tNoMeet.includes('Sóng yếu'),
    'clear signal without a meetup must announce nothing and not claim weak signal');
}

// --- 7) checkSurvivorTrade + survivorMeetupToday -----------------------------
{
  const mkMeetupState = (day) => {
    const s = freshSurvivor3d();
    const spec = rollSurvivorMeetup(day);
    s.meetupDay = day;
    s.meetupSpotIdx = spec.spotIdx;
    s.wantId = spec.wantId;
    s.wantQty = spec.wantQty;
    s.offer = spec.offer.map((o) => ({ ...o }));
    s.meetupAnnounced = true;
    return s;
  };
  // Chưa rao / hết ngày: không có điểm hẹn.
  const fresh = freshSurvivor3d();
  assert(survivorMeetupToday(fresh, 5) === null, 'fresh state must have no meetup today');
  assert(checkSurvivorTrade(fresh, 5, () => 99).ok === false, 'no meetup must fail the trade check');
  const s = mkMeetupState(5);
  const m = survivorMeetupToday(s, 5);
  assert(m !== null && m.spotIdx === s.meetupSpotIdx && m.wantId === s.wantId,
    'announced meetup must be returned for the same day');
  assert(survivorMeetupToday(s, 6) === null, 'meetup must expire the next day');
  assert(survivorMeetupToday(s, 4) === null, 'meetup must not exist before its day');
  assert(checkSurvivorTrade(s, 6, () => 99).ok === false, 'expired meetup must fail the trade check');
  // Đủ đồ -> ok; thiếu đồ -> từ chối, nêu rõ số lượng.
  const chkOk = checkSurvivorTrade(s, 5, (id) => (id === s.wantId ? s.wantQty : 0));
  assert(chkOk.ok === true, 'enough items must pass the trade check');
  const chkShort = checkSurvivorTrade(s, 5, (id) => (id === s.wantId ? s.wantQty - 1 : 0));
  assert(chkShort.ok === false && chkShort.reason.includes('Thiếu đồ') && chkShort.reason.includes(String(s.wantQty)),
    `short on items must refuse with the required quantity (got '${chkShort.reason}')`);
  // Đã đổi hôm nay -> từ chối dù đủ đồ (1 lần/ngày).
  s.tradedDay = 5;
  assert(checkSurvivorTrade(s, 5, () => 99).ok === false, 'already traded today must fail the trade check');
  assert(survivorMeetupToday(s, 5) !== null, 'meetup stays open after trading (visual hides it, state keeps the record)');
  // Điểm hẹn mở mà thiếu món (save hỏng) -> coi như chưa rao.
  const broken = freshSurvivor3d();
  broken.meetupDay = 5; broken.meetupAnnounced = true; broken.wantId = ''; broken.wantQty = 0;
  assert(survivorMeetupToday(broken, 5) === null, 'meetup without a want item must be treated as unannounced');
}

// --- 8) save: round-trip + save cũ + save hỏng --------------------------------
{
  const s = freshSurvivor3d();
  assert(s.lastSlotKey === -1 && s.heardDay === -1 && s.staticWarnedDay === -1
    && s.meetupDay === 0 && s.tradedDay === 0 && s.meetupAnnounced === false,
    'fresh survivor state must be all-empty');
  s.lastSlotKey = 51; s.heardDay = 5; s.staticWarnedDay = 4;
  s.meetupDay = 5; s.meetupSpotIdx = 2; s.wantId = 'battery'; s.wantQty = 2;
  s.offer = [{ id: 'shells', qty: 2 }]; s.meetupAnnounced = true; s.tradedDay = 0;
  const raw = serializeSurvivor(s);
  assert(raw.heardDay === 5 && raw.meetupDay === 5 && raw.wantId === 'battery' && raw.wantQty === 2,
    'serializeSurvivor must save heardDay/meetupDay/want');
  const s2 = deserializeSurvivor(raw);
  assert(JSON.stringify(serializeSurvivor(s2)) === JSON.stringify(raw), 'save round-trip must preserve the survivor state');
  // Save cũ không có field `survivor` -> fresh (chưa nghe đài nào).
  const sOld = deserializeSurvivor(undefined);
  assert(sOld.heardDay === -1 && sOld.meetupDay === 0 && sOld.meetupAnnounced === false,
    'old save without survivor must default to fresh');
  const sOld2 = deserializeSurvivor({ listening: true });
  assert(sOld2.heardDay === -1, 'save with unrelated fields must default to fresh');
  // Save hỏng: offer chứa knox_serum bị lọc bỏ; spotIdx ngoài khoảng bị kẹp về fresh.
  const sBad = deserializeSurvivor({
    lastSlotKey: 51, heardDay: 5, meetupDay: 5, meetupSpotIdx: 99,
    wantId: 'battery', wantQty: 2,
    offer: [{ id: 'knox_serum', qty: 1 }, { id: 'shells', qty: 2 }],
    meetupAnnounced: true,
  });
  assert(!sBad.offer.some((o) => o.id === 'knox_serum') && sBad.offer.length === 1,
    'corrupted save must filter knox_serum out of the offer');
  assert(sBad.meetupSpotIdx === 0, 'out-of-range meetupSpotIdx must fall back to 0');
  const sBad2 = deserializeSurvivor('not-an-object');
  assert(sBad2.heardDay === -1, 'non-object save must default to fresh');
  // Điểm hẹn mở mà thiếu món trong save hỏng -> coi như chưa rao.
  const sBad3 = deserializeSurvivor({ meetupDay: 5, meetupAnnounced: true, wantId: '', wantQty: 0 });
  assert(sBad3.meetupAnnounced === false && sBad3.meetupDay === 0,
    'corrupted save with an announced-but-empty meetup must reset to fresh');
}

// --- 9) hourly block qua dispatcher thật (mock host) -------------------------
{
  const clearMeetupDay = findDay((d) => survivorSignal(d) === 'clear' && survivorMeetupAnnouncesToday(d));
  const clearNoMeetupDay = findDay((d) => survivorSignal(d) === 'clear' && !survivorMeetupAnnouncesToday(d));
  const deadDay = findDay((d) => survivorSignal(d) === 'dead');
  const weakDay = findDay((d) => survivorSignal(d) === 'weak');
  assert(clearMeetupDay > 0, 'need a clear day with a meetup for the hourly test');
  assert(clearNoMeetupDay > 0, 'need a clear day without a meetup for the hourly test');
  assert(deadDay > 0, 'need a dead day for the hourly test');
  assert(weakDay > 0, 'need a weak day for the hourly test');
  registerSurvivorHourly();
  const mkHost = (state, surv, opts = {}) => {
    const xpCalls = [];
    const toasts = [];
    let saves = 0;
    const host = {
      radio: () => state,
      survivor: () => surv,
      herd: () => null,
      zombiesNear100: () => 3,
      rainTomorrow: () => false,
      stormTomorrow: () => false,
      siegeTonight: () => false,
      meetupDist: () => null,
      addXp: (key, amt) => { xpCalls.push([key, amt]); },
      itemName: (id) => id,
      ...opts,
    };
    return { host, xpCalls, toasts };
  };
  const mkCtx = (day, hour, prevAbs, nowAbs, h, toasts, saveFn) => ({
    day, hour, prevAbsMin: prevAbs, nowAbsMin: nowAbs,
    zoneSlug: 'hoang-cau', px: 0, pz: 0,
    countItem: (id) => (id === 'radio' ? 1 : 5),
    removeItem: () => {},
    itemName: (id) => id,
    toast: (msg) => { toasts.push(msg); },
    save: saveFn,
    survivor: h,
  });
  if (clearMeetupDay > 0) {
    // (a) Sóng rõ + ngày có hẹn: 09:00 rao điểm hẹn, log kind
    // 'survivor', +5 XP lần đầu/ngày, save.
    const state = freshRadio3d(); state.listening = true;
    const surv = freshSurvivor3d();
    const { host, xpCalls, toasts } = mkHost(state, surv);
    let saves = 0;
    const ctx = mkCtx(clearMeetupDay, 9, (clearMeetupDay - 1) * 1440 + 480, (clearMeetupDay - 1) * 1440 + 540, host, toasts, () => { saves++; });
    runHourlyCallbacks(ctx);
    assert(state.log.length === 1 && state.log[0].kind === 'survivor',
      `clear meetup day ${clearMeetupDay} 09:00 must log one survivor broadcast (got ${state.log.length} entries)`);
    assert(state.log[0]?.text.includes('ĐÀI NGƯỜI SỐNG SÓT — Nhóm Cầu Giấy'), 'hourly broadcast must carry the station header');
    assert(state.log[0]?.text.includes('NHÓM CẦN ĐỒ'), 'clear meetup day must announce the trade in the broadcast');
    assert(surv.heardDay === clearMeetupDay, `hourly block must mark survivor heard day ${clearMeetupDay} (got ${surv.heardDay})`);
    assert(xpCalls.length === 1 && xpCalls[0][0] === 'survival' && xpCalls[0][1] === 5,
      `first survivor listen of the day must grant +5 Survival XP once (got ${JSON.stringify(xpCalls)})`);
    assert(surv.meetupDay === clearMeetupDay && surv.meetupAnnounced === true,
      'clear meetup day must roll and announce the meetup at 09:00');
    assert(surv.meetupSpotIdx !== traderSpotIndexForDay(clearMeetupDay),
      'announced meetup must avoid the trader spot');
    assert(saves > 0, 'hourly block must save after the broadcast');
    assert(toasts.some((t) => t.includes('+5 XP Sinh tồn')), 'hourly block must toast the XP grant');
    // (b) 15:00 cùng ngày: nhắc lại điểm hẹn đã rao (KHÔNG roll lại),
    // nghe lại nhưng KHÔNG +XP nữa.
    const specBefore = JSON.stringify({ spot: surv.meetupSpotIdx, want: surv.wantId, qty: surv.wantQty, offer: surv.offer });
    const xpBefore2 = xpCalls.length;
    const logBefore2 = state.log.length;
    runHourlyCallbacks(mkCtx(clearMeetupDay, 15, (clearMeetupDay - 1) * 1440 + 840, (clearMeetupDay - 1) * 1440 + 900, host, toasts, () => { saves++; }));
    assert(state.log.length === logBefore2 + 1 && state.log[state.log.length - 1].kind === 'survivor',
      '15:00 same day must broadcast the survivor station again');
    assert(state.log[state.log.length - 1].text.includes('NHÓM CẦN ĐỒ'),
      '15:00 same day must remind the already-announced meetup');
    assert(JSON.stringify({ spot: surv.meetupSpotIdx, want: surv.wantId, qty: surv.wantQty, offer: surv.offer }) === specBefore,
      '15:00 same day must NOT re-roll the meetup');
    assert(xpCalls.length === xpBefore2, 'second listen same day must NOT grant XP again');
    assert(surv.heardDay === clearMeetupDay, 'heardDay must stay on the same day after the second listen');
    // (c) 21:00 cùng ngày: vẫn phát, vẫn nhắc hẹn, không +XP.
    runHourlyCallbacks(mkCtx(clearMeetupDay, 21, (clearMeetupDay - 1) * 1440 + 1200, (clearMeetupDay - 1) * 1440 + 1260, host, toasts, () => { saves++; }));
    assert(state.log.length === logBefore2 + 2 && state.log[state.log.length - 1].kind === 'survivor',
      '21:00 same day must broadcast the survivor station a third time');
    assert(surv.meetupDay === clearMeetupDay, 'meetup must stay open until the end of its day');
    // (d) Cùng mốc 21:00 chạy lại (lastSlotKey đang giữ đúng mốc
    // đó): không phát nữa. (Chạy lại mốc CŨ sau khi mốc SAU đã chạy
    // thì lastSlotKey không chặn — đúng hành vi vì thời gian game chỉ
    // đi tới, không bao giờ quay lại mốc cũ.)
    const logBefore3 = state.log.length;
    runHourlyCallbacks(mkCtx(clearMeetupDay, 21, (clearMeetupDay - 1) * 1440 + 1200, (clearMeetupDay - 1) * 1440 + 1260, host, toasts, () => { saves++; }));
    assert(state.log.length === logBefore3, 're-running the same slot must not broadcast again (lastSlotKey guard)');
  }
  if (clearNoMeetupDay > 0) {
    // Sóng rõ nhưng ngày không có hẹn: vẫn phát + XP, không rao.
    const state = freshRadio3d(); state.listening = true;
    const surv = freshSurvivor3d();
    const { host, xpCalls, toasts } = mkHost(state, surv);
    runHourlyCallbacks(mkCtx(clearNoMeetupDay, 9, (clearNoMeetupDay - 1) * 1440 + 480, (clearNoMeetupDay - 1) * 1440 + 540, host, toasts, () => {}));
    assert(state.log.length === 1 && state.log[0].kind === 'survivor',
      `clear no-meetup day ${clearNoMeetupDay} must still broadcast`);
    assert(!state.log[0].text.includes('NHÓM CẦN ĐỒ'), 'no-meetup day must not announce a trade');
    assert(surv.meetupAnnounced === false && surv.meetupDay === 0, 'no-meetup day must not roll a meetup');
    assert(xpCalls.length === 1, 'first listen on a no-meetup day must still grant +5 XP');
  }
  if (weakDay > 0) {
    // Sóng yếu: vẫn phát + XP, không rao đổi đồ.
    const state = freshRadio3d(); state.listening = true;
    const surv = freshSurvivor3d();
    const { host, xpCalls, toasts } = mkHost(state, surv);
    runHourlyCallbacks(mkCtx(weakDay, 9, (weakDay - 1) * 1440 + 480, (weakDay - 1) * 1440 + 540, host, toasts, () => {}));
    assert(state.log.length === 1 && state.log[0].kind === 'survivor', `weak day ${weakDay} must still broadcast`);
    assert(state.log[0].text.includes('Sóng yếu'), 'weak-day broadcast must say the signal is weak');
    assert(!state.log[0].text.includes('NHÓM CẦN ĐỒ'), 'weak day must not announce a trade');
    assert(xpCalls.length === 1, 'first listen on a weak day must still grant +5 XP');
  }
  if (deadDay > 0) {
    // Mất sóng: không bản tin, chỉ toast rè 1 lần/ngày.
    const state = freshRadio3d(); state.listening = true;
    const surv = freshSurvivor3d();
    const { host, xpCalls, toasts } = mkHost(state, surv);
    runHourlyCallbacks(mkCtx(deadDay, 9, (deadDay - 1) * 1440 + 480, (deadDay - 1) * 1440 + 540, host, toasts, () => {}));
    assert(state.log.length === 0, `dead day ${deadDay} must log no broadcast`);
    assert(surv.staticWarnedDay === deadDay, 'dead day must mark staticWarnedDay');
    assert(toasts.some((t) => t.includes('tiếng rè')), 'dead day must toast the static warning');
    assert(xpCalls.length === 0, 'dead day must grant no XP');
    assert(surv.heardDay === -1, 'dead day must not mark the station as heard');
    // 15:00 cùng ngày mất sóng: không toast rè lần nữa.
    const toastBefore = toasts.length;
    runHourlyCallbacks(mkCtx(deadDay, 15, (deadDay - 1) * 1440 + 840, (deadDay - 1) * 1440 + 900, host, toasts, () => {}));
    assert(toasts.length === toastBefore, 'second dead slot same day must not toast static again');
    assert(state.log.length === 0, 'second dead slot same day must still log nothing');
  }
  // Radio tắt: mốc phát sóng trôi qua luôn (không log, không XP,
  // không toast), nhưng lastSlotKey đã tiêu — mở lại cũng không
  // nghe bù được mốc đó.
  {
    const day = clearMeetupDay > 0 ? clearMeetupDay : 5;
    const state = freshRadio3d(); state.listening = false;
    const surv = freshSurvivor3d();
    const { host, xpCalls, toasts } = mkHost(state, surv);
    runHourlyCallbacks(mkCtx(day, 9, (day - 1) * 1440 + 480, (day - 1) * 1440 + 540, host, toasts, () => {}));
    assert(state.log.length === 0 && xpCalls.length === 0 && toasts.length === 0,
      'radio off must miss the survivor slot entirely (no log, no XP, no toast)');
    assert(surv.lastSlotKey === day * 10 + 0, 'missed slot must still consume lastSlotKey (no catch-up)');
    assert(surv.heardDay === -1, 'missed slot must not mark the station as heard');
  }
  // Không phải giờ phát sóng (vd 12:00): block không làm gì.
  {
    const state = freshRadio3d(); state.listening = true;
    const surv = freshSurvivor3d();
    const { host, xpCalls, toasts } = mkHost(state, surv);
    runHourlyCallbacks(mkCtx(5, 12, 4 * 1440 + 660, 4 * 1440 + 720, host, toasts, () => {}));
    assert(state.log.length === 0 && xpCalls.length === 0 && surv.lastSlotKey === -1,
      'non-survivor hour must not touch the survivor state');
  }
}

// --- 10) [E] entry qua trySurvivorInteract3D (mock host) ---------------------
{
  // Không có điểm hẹn mở -> entry không hiện.
  const s = freshSurvivor3d();
  const noMeetup = trySurvivorInteract3D({
    survivor: { anchor: () => null, survivor: () => s, deliver: () => {}, itemName: (id) => id },
    day: 5, px: 0, pz: 0,
  });
  assert(noMeetup === false, 'no open meetup must not trigger the survivor [E] entry');
}

// --- 11) static wiring ---------------------------------------------------------
{
  const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
  const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
  const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
  const radioSrc = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
  const survSrc = readFileSync('src/renderer3d/survivor3d.ts', 'utf8');
  const indexHtml = readFileSync('index.html', 'utf8');
  const html3d = readFileSync('3d.html', 'utf8');
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  // Đăng ký hourly/save/interact + thứ tự.
  assert(main3d.includes('registerSurvivorHourly();'), 'main3d must register the survivor hourly block');
  assert(main3d.includes('registerSurvivorSave();'), 'main3d must register the survivor save fragment');
  assert(main3d.includes('registerSurvivorInteracts();'), 'main3d must register the survivor [E] entry');
  assert(main3d.indexOf('registerSurvivorHourly();') > main3d.indexOf('registerRadioHourly();'),
    'survivor hourly block must register after the radio block');
  assert(main3d.indexOf('registerSurvivorSave();') > main3d.indexOf('registerFuelSave();'),
    'survivor save fragment must register after the fuel fragment (last)');
  assert(main3d.indexOf('registerSurvivorInteracts();') > main3d.indexOf('registerQuestInteracts();'),
    'survivor [E] entry must register after the radio-quest entry');
  // Host bind đúng nguồn thật.
  assert(main3d.includes('survivor: survivorHourlyHost,'), 'main3d buildHourlyCtx must bind survivorHourlyHost');
  assert(main3d.includes('survivor: survivorInteractHost,'), 'main3d buildInteractCtx must bind survivorInteractHost');
  assert(main3d.includes('survivor: survivorSaveHost,'), 'main3d buildSaveCtx must bind survivorSaveHost');
  assert(main3d.includes('survivorHourlyHost: SurvivorHourlyHost'), 'main3d must define survivorHourlyHost');
  assert(main3d.includes('survivorInteractHost: SurvivorInteractHost'), 'main3d must define survivorInteractHost');
  assert(main3d.includes('survivorSaveHost: SurvivorSaveHost'), 'main3d must define survivorSaveHost');
  // Anchor + visual + đổi đồ + danh tiếng.
  assert(main3d.includes('let survivorAnchor: SurvivorAnchor | null = null;'), 'main3d must keep a survivorAnchor');
  assert(main3d.includes('refreshSurvivorVisual()'), 'main3d must refresh the survivor anchor visual');
  assert(count(main3d, 'refreshSurvivorVisual()') >= 3, 'refreshSurvivorVisual must be defined + called at loadZone and on day change');
  assert(main3d.includes('function deliverSurvivorTrade()'), 'main3d must define deliverSurvivorTrade');
  assert(main3d.includes('noteQuestCompleted(bs)'), 'survivor trade must grant reputation via noteQuestCompleted (same as radio quest)');
  assert(main3d.includes("survivor.tradedDay = state.day;"), 'deliverSurvivorTrade must mark tradedDay');
  assert(main3d.includes('checkSurvivorTrade(survivor, state.day'), 'deliverSurvivorTrade must validate via checkSurvivorTrade');
  // Map dot tím.
  assert(main3d.includes('survivorDotEls'), 'main3d must project survivor dots on the map');
  assert(main3d.includes("document.getElementById('survivor-dots')"), 'main3d must create the survivor-dots layer if missing');
  assert(indexHtml.includes('<div id="survivor-dots"></div>'), 'index.html must contain the survivor-dots layer');
  assert(html3d.includes('<div id="survivor-dots"></div>'), '3d.html must contain the survivor-dots layer');
  assert(indexHtml.includes('.survivor-dot'), 'index.html must style the survivor dot');
  assert(html3d.includes('.survivor-dot'), '3d.html must style the survivor dot');
  // Cross-module types.
  assert(clockSrc.includes('survivor?: SurvivorHourlyHost'), 'clock3d HourlyCtx must carry the survivor host');
  assert(saveSrc.includes('survivor?: SurvivorSaveHost'), 'save3d SaveCtx must carry the survivor host');
  assert(interactSrc.includes('survivor?: SurvivorInteractHost'), 'interact3d InteractCtx must carry the survivor host');
  assert(radioSrc.includes("'survivor'"), "radio3d BroadcastKind must include 'survivor' so the log modal renders it");
  // Module không chạm DOM/THREE (thuần như radioquest) — bỏ comment
  // trước khi check vì comment giải thích có nhắc tên 'DOM/THREE.'.
  const survCode = survSrc.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert(!survCode.includes('document.') && !survCode.includes('THREE.'), 'survivor3d.ts must stay pure (no DOM/THREE)');
  assert(survSrc.includes('knox_serum'), 'survivor3d.ts must explicitly guard against knox_serum in offers/saves');
  // Autotest radio có leg survivor.
  assert(autoSrc.includes("minutesToNextSurvivorSlot(this.h.state.gameMinutes)"), 'autotest radio must advance to the next survivor slot');
  assert(autoSrc.includes("survivorSignal(dayAt)"), 'autotest radio must compute the expected survivor signal');
  assert(autoSrc.includes("this.sim.survivor.heardDay"), 'autotest radio must assert survivor heardDay');
  assert(autoSrc.includes("last.kind !== 'survivor'"), 'autotest radio must assert the newest log entry is a survivor broadcast');
  assert(autoSrc.includes("survXpExpect"), 'autotest radio must assert the +5 Survival XP from the survivor station');
  // Đăng ký vào check_all.
  assert(checkAll.includes('check_survivorradio3d.mjs'), 'check_all.mjs must register check_survivorradio3d.mjs');
}

console.log(`\nsurvivorradio3d: ${checks - failures}/${checks} checks passed, ${failures} failed`);
if (failures > 0) process.exit(1);
