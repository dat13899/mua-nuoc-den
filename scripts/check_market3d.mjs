// check_market3d.mjs — Chợ phiên cuối tuần ở Hồ Gươm
// (src/renderer3d/market3d.ts: thứ Bảy + Chủ nhật 07:00–17:00 ở
// Chợ Đêm Hàng Đào – Đồng Xuân (Phố Cổ), bán đồ nấu sẵn chỉ chợ
// mới có + sách kỹ năng + nguyên liệu món Hà Nội + đồ hiếm, giá
// mua rẻ hơn thương nhân 10% (phía trả đủ giá), nhiệm vụ chợ 1
// lần/tuần đổi đồ cho Bà Hai, bản tin dự báo nhắc chợ, lưu field
// save `market` riêng qua save registry S8, [E] priority 1).
// Runtime test qua esbuild bundle (pattern của
// check_survivorradio3d.mjs) + static wiring asserts trên main3d /
// autotest3d / index.html / 3d.html / các module host.
// Số liệu đối chiếu game hiện có: ngày 1 = thứ Năm 1/1/2026
// (day%7==3 thứ Bảy, ==4 Chủ nhật), thang traderValue (bread 8,
// noodles 8, canned_food 15, antibiotic 45, ammo9 30, shells 45,
// coffee 10, rice 10, scrap 12, cigarettes 12, beer 10, battery
// 15), dung sai đổi ngang giá ±20% (isFairTrade), nhiệm vụ radio
// tối đa 1/ngày + danh tiếng +5/nhiệm vụ (REP3D.questGain).
// Fail-on-old: FAILS on master 113dd81 (không có chợ phiên).
// Run: node scripts/check_market3d.mjs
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

const out = join(tmpdir(), 'check-market3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-market3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.isMarketDay !== 'function' || typeof m.rollMarketStock !== 'function' || !m.MARKET3D) {
  console.log('FAIL: isMarketDay/rollMarketStock/MARKET3D missing from src/renderer3d/market3d.ts (market not implemented)');
  process.exit(1);
}
const {
  MARKET3D, MARKET_SPOT, MARKET_STOCK_RULES, MARKET_QUEST_PAIRS,
  checkMarketQuest, checkMarketTrade, deserializeMarket,
  ensureMarketForWeek, freshMarket3d, isMarketDay, isMarketOpen,
  marketForecastLine, marketQuestValue, marketValue, marketWeekdayName,
  registerMarketHourly, registerMarketInteracts, registerMarketSave,
  resolveMarketAnchor, rollMarketQuest, rollMarketStock, serializeMarket,
  tryMarketInteract3D, weekKeyForDay,
  onHour, runHourlyCallbacks,
  TRADER_SPOTS, checkTrade, traderValue,
  buildBroadcastText, buildForecast, freshRadio3d,
} = m;

// --- 1) lịch cuối tuần ------------------------------------------------------
// Ngày 1 = thứ Năm 1/1/2026: thứ Bảy là day%7==3, Chủ nhật là 4.
assert(!isMarketDay(1) && !isMarketDay(2), 'day 1 (Thu) + day 2 (Fri) must NOT be market days');
assert(isMarketDay(3) && isMarketDay(4), 'day 3 (Sat) + day 4 (Sun) must be market days');
assert(!isMarketDay(5) && !isMarketDay(9), 'day 5 (Mon) + day 9 (Fri) must NOT be market days');
assert(isMarketDay(10) && isMarketDay(11), 'day 10 (Sat) + day 11 (Sun) must be market days');
assert(isMarketDay(3 + 7 * 10) && isMarketDay(4 + 7 * 10), 'market days must repeat every week');
assert(marketWeekdayName(3) === 'Thứ Bảy' && marketWeekdayName(4) === 'Chủ nhật', 'weekday names must be Thứ Bảy / Chủ nhật');
assert(marketWeekdayName(1) === null && marketWeekdayName(2) === null, 'weekday name must be null off-weekend');
assert(weekKeyForDay(3) === 0 && weekKeyForDay(4) === 0, 'Sat + Sun of week 0 must share weekKey 0');
assert(weekKeyForDay(10) === 1 && weekKeyForDay(11) === 1, 'Sat + Sun of week 1 must share weekKey 1');
assert(weekKeyForDay(17) === 2, 'day 17 (Sat week 2) must have weekKey 2');
assert(MARKET3D.openHour === 7 && MARKET3D.closeHour === 17, 'market must open 07:00 and close 17:00');
assert(!isMarketOpen(3, 6) && isMarketOpen(3, 7) && isMarketOpen(3, 16) && !isMarketOpen(3, 17),
  'Sat 06:00 closed / 07:00 open / 16:00 open / 17:00 closed');
assert(!isMarketOpen(2, 8) && !isMarketOpen(5, 8), 'Fri + Mon 08:00 must be closed (not a market day)');
assert(isMarketOpen(4, 12), 'Sun noon must be open');

// --- 2) kho hàng theo tuần --------------------------------------------------
// Roll xác định, đủ mặt hàng, đúng min/max/bước, không có huyết thanh.
{
  const w0a = rollMarketStock(0);
  const w0b = rollMarketStock(0);
  assert(JSON.stringify(w0a) === JSON.stringify(w0b), 'same weekKey must roll the same stock (deterministic)');
  const ruleIds = Object.keys(MARKET_STOCK_RULES);
  assert(w0a.length === ruleIds.length && ruleIds.every((id) => w0a.some((s) => s.id === id)),
    `week 0 stock must list every rule id (${ruleIds.length} items)`);
  for (const s of w0a) {
    const r = MARKET_STOCK_RULES[s.id];
    assert(s.qty >= r.min && s.qty <= r.max && (s.qty - r.min) % r.step === 0,
      `stock ${s.id} qty ${s.qty} must be in [${r.min}, ${r.max}] step ${r.step}`);
  }
  assert(!w0a.some((s) => s.id === 'knox_serum'), 'market stock must NEVER contain knox_serum (trader exclusive)');
  assert(w0a.some((s) => s.id === 'pho_ga') && w0a.some((s) => s.id === 'skill_book'),
    'market-only goods (pho_ga, skill_book) must be in stock');
  const w1 = rollMarketStock(1);
  assert(JSON.stringify(w1) !== JSON.stringify(w0a), 'week 1 stock must differ from week 0 (restock)');
  assert(w1.every((s) => { const r = MARKET_STOCK_RULES[s.id]; return s.qty >= r.min && s.qty <= r.max; }),
    'week 1 stock must also respect min/max');
  const w52 = rollMarketStock(52);
  assert(w52.length === ruleIds.length, 'week 52 (a year in) must still roll a full stock');
}

// --- 3) giá chợ −10% ---------------------------------------------------------
// marketValue = max(1, floor(traderValue × 0,9)) cho mọi món trong kho;
// chiết khấu là thật vì phía trả vẫn đủ giá (mục 4).
for (const id of Object.keys(MARKET_STOCK_RULES)) {
  const want = Math.max(1, Math.floor(traderValue(id) * MARKET3D.discount));
  assert(marketValue(id) === want, `marketValue(${id}) must be floor(traderValue × 0.9) = ${want} (got ${marketValue(id)})`);
  assert(marketValue(id) < traderValue(id), `marketValue(${id}) must be cheaper than traderValue`);
}
assert(marketValue('bread') === 7 && traderValue('bread') === 8, 'bread must be 7 at the market vs 8 at the trader');
assert(marketValue('noodles') === 7 && traderValue('noodles') === 8, 'noodles must be 7 at the market vs 8 at the trader');
assert(marketValue('antibiotic') === 40 && traderValue('antibiotic') === 45, 'antibiotic must be 40 at the market vs 45 at the trader');

// --- 4) mua bán qua đúng checkTrade của trader ------------------------------
{
  const stock = rollMarketStock(0);
  const inv = (id) => (id === 'noodles' ? 5 : id === 'canned_food' ? 5 : id === 'rice' ? 5 : 0);
  // 1 bánh mì giá chợ 7 điểm đổi 1 mì 8 điểm: chênh 12,5% trong ±20%.
  const fair = checkMarketTrade([{ id: 'bread', qty: 1 }], [{ id: 'noodles', qty: 1 }], stock, inv);
  assert(fair.ok && fair.wantValue === 7 && fair.giveValue === 8,
    `1 bread for 1 noodles must be fair (want 7, give 8): got ${JSON.stringify(fair)}`);
  // Cùng combo qua checkTrade gốc (giá trader 8 vs 8) cũng ok — hệ
  // giá là một, chỉ giá mua chợ rẻ hơn.
  const fairTrader = checkTrade([{ id: 'bread', qty: 1 }], [{ id: 'noodles', qty: 1 }], stock, inv);
  assert(fairTrader.ok && fairTrader.wantValue === 8, 'same combo at trader prices must be 8 vs 8');
  // 1 kháng sinh giá chợ 40 đổi 3 đồ hộp 45: chênh 11% → ok.
  const ab = checkMarketTrade([{ id: 'antibiotic', qty: 1 }], [{ id: 'canned_food', qty: 3 }], stock, inv);
  assert(ab.ok && ab.wantValue === 40 && ab.giveValue === 45, `1 antibiotic for 3 canned_food must be fair (40 vs 45): got ${JSON.stringify(ab)}`);
  // 1 kháng sinh đổi 2 đồ hộp 30: chênh 25% → từ chối (thiếu).
  const low = checkMarketTrade([{ id: 'antibiotic', qty: 1 }], [{ id: 'canned_food', qty: 2 }], stock, inv);
  assert(!low.ok && /Thiếu/.test(low.reason), `underpay must be refused as Thiếu: got '${low.reason}'`);
  // 1 bánh mì đổi 1 gạo 10: chênh 30% → từ chối (thừa).
  const high = checkMarketTrade([{ id: 'bread', qty: 1 }], [{ id: 'rice', qty: 1 }], stock, inv);
  assert(!high.ok && /Thừa/.test(high.reason), `overpay must be refused as Thừa: got '${high.reason}'`);
  // Trả bằng đồ chợ không nhận (băng gạc) → từ chối.
  const badPay = checkMarketTrade([{ id: 'bread', qty: 1 }], [{ id: 'bandage', qty: 1 }], stock, (id) => (id === 'bandage' ? 3 : 0));
  assert(!badPay.ok && /chỉ nhận/.test(badPay.reason), `unaccepted payment must be refused: got '${badPay.reason}'`);
  // Hết hàng tuần này → thông báo riêng của chợ (không phải "hôm nay").
  const emptyStock = stock.map((s) => (s.id === 'bread' ? { id: 'bread', qty: 0 } : s));
  const soldOut = checkMarketTrade([{ id: 'bread', qty: 1 }], [{ id: 'noodles', qty: 1 }], emptyStock, inv);
  assert(!soldOut.ok && /hết hàng tuần này/.test(soldOut.reason), `sold-out must say hết hàng tuần này: got '${soldOut.reason}'`);
  // Không chọn đồ trả / không chọn món mua → từ chối.
  assert(!checkMarketTrade([{ id: 'bread', qty: 1 }], [], stock, inv).ok, 'empty payment must be refused');
  assert(!checkMarketTrade([], [{ id: 'noodles', qty: 1 }], stock, inv).ok, 'empty purchase must be refused');
}

// --- 5) nhiệm vụ chợ ---------------------------------------------------------
// 8 cặp, offer luôn đắt hơn want ~1.5–2.3×; roll theo tuần xác định.
assert(MARKET_QUEST_PAIRS.length === 8, `market must have 8 quest pairs (got ${MARKET_QUEST_PAIRS.length})`);
for (const p of MARKET_QUEST_PAIRS) {
  const wantV = marketQuestValue(p.want.id, p.want.qty);
  const offerV = p.offer.reduce((s, o) => s + marketQuestValue(o.id, o.qty), 0);
  const ratio = offerV / wantV;
  assert(offerV > wantV && ratio >= 1.4 && ratio <= 2.5,
    `quest ${p.want.qty}× ${p.want.id} (${wantV}) -> offer ${offerV} must be 1.4–2.5× (got ${ratio.toFixed(2)}×)`);
  assert(!p.offer.some((o) => o.id === 'knox_serum'), 'quest offer must never include knox_serum');
}
{
  const q0a = rollMarketQuest(0);
  const q0b = rollMarketQuest(0);
  assert(JSON.stringify(q0a) === JSON.stringify(q0b), 'same weekKey must roll the same quest (deterministic)');
  assert(MARKET_QUEST_PAIRS.some((p) => p.want.id === q0a.want.id && p.want.qty === q0a.want.qty),
    'rolled quest must be one of the 8 pairs');
}
// checkMarketQuest: các cửa từ chối + đường pass.
{
  const q = rollMarketQuest(0);
  const st = { weekKey: 0, stock: rollMarketStock(0), questDoneWeek: -1 };
  assert(!checkMarketQuest(st, 2, () => 99).ok, 'quest must be refused off-weekend (day 2)');
  assert(!checkMarketQuest({ weekKey: -1, stock: [], questDoneWeek: -1 }, 3, () => 99).ok,
    'quest must be refused when the week stock is not open yet');
  assert(!checkMarketQuest({ weekKey: 0, stock: [], questDoneWeek: 0 }, 3, () => 99).ok
    && /đã giao/.test(checkMarketQuest({ weekKey: 0, stock: [], questDoneWeek: 0 }, 3, () => 99).reason),
    'quest must be refused once already delivered this week');
  const short = checkMarketQuest(st, 3, (id) => (id === q.want.id ? q.want.qty - 1 : 0));
  assert(!short.ok && /Thiếu đồ/.test(short.reason), `short on want items must be refused: got '${short.reason}'`);
  assert(checkMarketQuest(st, 3, (id) => (id === q.want.id ? q.want.qty : 0)).ok,
    'quest must pass with exactly the wanted items');
  assert(checkMarketQuest(st, 4, (id) => (id === q.want.id ? q.want.qty : 0)).ok,
    'quest must also pass on Sunday of the same week');
}

// --- 6) bản tin radio nhắc chợ -----------------------------------------------
{
  const name = (id) => ({ canned_food: 'Đồ hộp', coffee: 'Cà-phê', rice: 'Gạo', scrap: 'Phế liệu', herbs: 'Thảo mộc', noodles: 'Mì gói', cigarettes: 'Thuốc lá', beer: 'Bia' }[id] ?? id);
  // Tối thứ Sáu 18:00: báo ngày mai có chợ + nhiệm vụ Bà Hai.
  const fri18 = marketForecastLine(2, 18, -1, name);
  assert(fri18 !== null && /Ngày mai/.test(fri18) && /CHỢ PHIÊN/.test(fri18) && /Bà Hai/.test(fri18),
    `Fri 18:00 must announce tomorrow's market + quest: got '${fri18}'`);
  // Giao nhiệm vụ tuần 0 rồi thì tối thứ Sáu không nhắc nhiệm vụ nữa.
  const fri18done = marketForecastLine(2, 18, 0, name);
  assert(fri18done !== null && /Ngày mai/.test(fri18done) && !/Bà Hai/.test(fri18done),
    'Fri 18:00 must not mention the quest once delivered this week');
  // Sáng thứ Bảy 06:00: báo hôm nay có chợ.
  const sat6 = marketForecastLine(3, 6, -1, name);
  assert(sat6 !== null && /Hôm nay/.test(sat6) && /CHỢ PHIÊN/.test(sat6), `Sat 06:00 must announce today's market: got '${sat6}'`);
  // Chiều thứ Bảy 18:00: báo ngày mai (Chủ nhật) vẫn có chợ.
  const sat18 = marketForecastLine(3, 18, -1, name);
  assert(sat18 !== null && /Ngày mai/.test(sat18) && /CHỢ PHIÊN/.test(sat18), `Sat 18:00 must announce Sunday's market: got '${sat18}'`);
  // Sáng Chủ nhật 06:00: báo hôm nay; chiều Chủ nhật 18:00: hết (thứ Hai).
  assert(marketForecastLine(4, 6, -1, name) !== null && /Hôm nay/.test(marketForecastLine(4, 6, -1, name) ?? ''),
    'Sun 06:00 must announce today\'s market');
  assert(marketForecastLine(4, 18, -1, name) === null, 'Sun 18:00 must NOT announce (tomorrow is Monday)');
  assert(marketForecastLine(5, 6, -1, name) === null, 'Mon 06:00 must NOT announce a market');
  assert(marketForecastLine(3, 12, -1, name) === null, 'noon (not a forecast slot) must NOT announce a market');
  // Nối vào bản tin 'forecast' thật của radio3d.
  const line = marketForecastLine(2, 18, -1, name) ?? '';
  const text = buildBroadcastText('forecast', {
    hasRadio: true, batteryCount: 1, day: 2, hour: 18, raining: false,
    rainToday: false, rainTomorrow: false, forecast: buildForecast(2, false, false, false),
    marketLine: line,
  }, 2, 18);
  assert(text.includes('CHỢ PHIÊN') && text.includes('Bà Hai'),
    'forecast broadcast must carry the market line + quest when marketLine is set');
  const textNoLine = buildBroadcastText('forecast', {
    hasRadio: true, batteryCount: 1, day: 5, hour: 18, raining: false,
    rainToday: false, rainTomorrow: false, forecast: buildForecast(5, false, false, false),
    marketLine: null,
  }, 5, 18);
  assert(!textNoLine.includes('CHỢ PHIÊN'), 'forecast broadcast must NOT mention the market when marketLine is null');
}

// --- 7) save round-trip -------------------------------------------------------
{
  const s0 = freshMarket3d();
  assert(s0.weekKey === -1 && s0.stock.length === 0 && s0.questDoneWeek === -1, 'fresh market must be weekKey -1, empty stock, questDoneWeek -1');
  const s1 = ensureMarketForWeek(s0, 3);
  assert(s1.weekKey === 0 && s1.stock.length === Object.keys(MARKET_STOCK_RULES).length,
    'ensureMarketForWeek(day 3) must roll week 0 stock');
  assert(ensureMarketForWeek(s1, 4) === s1, 'same week (Sun) must return the SAME object (no re-roll)');
  const s2 = ensureMarketForWeek(s1, 10);
  assert(s2.weekKey === 1 && s2 !== s1 && s2.questDoneWeek === s1.questDoneWeek,
    'next week must re-roll a new object and keep questDoneWeek');
  const ser = serializeMarket({ weekKey: 0, stock: [{ id: 'bread', qty: 2 }, { id: 'coffee', qty: 3 }], questDoneWeek: 0 });
  assert(JSON.stringify(deserializeMarket(ser)) === JSON.stringify({ weekKey: 0, stock: [{ id: 'bread', qty: 2 }, { id: 'coffee', qty: 3 }], questDoneWeek: 0 }),
    'serialize/deserialize must round-trip exactly');
  assert(JSON.stringify(deserializeMarket(undefined)) === JSON.stringify(freshMarket3d()), 'old save (no market field) must deserialize to fresh');
  assert(JSON.stringify(deserializeMarket(null)) === JSON.stringify(freshMarket3d()), 'null market field must deserialize to fresh');
  assert(JSON.stringify(deserializeMarket({ weekKey: 'x', stock: 'nope' })) === JSON.stringify(freshMarket3d()),
    'corrupt market field must deserialize to fresh, not throw');
  const filtered = deserializeMarket({ weekKey: 1, stock: [{ id: 'bread', qty: 2 }, { id: 'knox_serum', qty: 1 }, { id: 'coffee', qty: 99 }, { id: 'noodles', qty: -1 }, { id: 'antibiotic', qty: 1 }], questDoneWeek: 1 });
  assert(JSON.stringify(filtered.stock) === JSON.stringify([{ id: 'bread', qty: 2 }, { id: 'antibiotic', qty: 1 }]),
    `deserialize must drop unknown/over-max/negative stock entries: got ${JSON.stringify(filtered.stock)}`);
}

// --- 8) vị trí chợ ------------------------------------------------------------
{
  const realMap = { pois: [
    { kind: 'marketplace', name: '', x: -420.1, y: 716.8 },
    { kind: 'marketplace', name: 'Chợ Đêm Hàng Đào – Đồng Xuân', x: -108.4, y: -221.9 },
    { kind: 'marketplace', name: 'Chợ Đêm', x: 39.1, y: -190.0 },
  ] };
  const a = resolveMarketAnchor(realMap);
  assert(a !== null && a.x === -108.4 && a.z === -221.9, `anchor must be the real Hàng Đào POI (-108.4, -221.9): got ${JSON.stringify(a)}`);
  assert(a !== null && a.label === MARKET_SPOT.label && a.vendorName === MARKET_SPOT.vendorName
    && a.zoneSlug === 'pho-co' && a.zone === 'pho_co', 'anchor must carry the market label/vendor/zone');
  const fb = resolveMarketAnchor({ pois: [{ kind: 'marketplace', name: '', x: 5, y: 6 }] });
  assert(fb !== null && fb.x === 5 && fb.z === 6, 'fallback must be the first marketplace POI');
  assert(resolveMarketAnchor({ pois: [{ kind: 'fuel', x: 1, y: 2 }] }) === null, 'no marketplace POI must resolve to null');
  assert(resolveMarketAnchor({ pois: [] }) === null, 'empty POI list must resolve to null');
  // Điểm chợ khác điểm thương nhân Đồng Xuân (POI 'Chợ Đồng Xuân',
  // không phải 'Chợ Đêm Hàng Đào – Đồng Xuân').
  assert(!TRADER_SPOTS.some((sp) => sp.poiName === MARKET_SPOT.poiName),
    'no trader spot may share the market POI name');
}

// --- 9) block giờ mở/đóng chợ -------------------------------------------------
{
  registerMarketHourly();
  const mkCtx = (day, hour, marketHost) => ({
    day, hour, prevAbsMin: (day - 1) * 1440 + (hour - 1) * 60, nowAbsMin: (day - 1) * 1440 + hour * 60,
    zoneSlug: 'pho-co', px: 0, pz: 0, countItem: () => 0, removeItem: () => {}, itemName: (id) => id,
    toast: (msg) => toasts.push(msg), save: () => {}, market: marketHost,
  });
  let toasts = [];
  let refreshes = 0;
  const host = { refresh: () => { refreshes++; } };
  runHourlyCallbacks(mkCtx(3, 7, host));
  assert(toasts.some((t) => /MỞ CỬA/.test(t)) && refreshes === 1,
    `Sat 07:00 must toast open + refresh once: toasts=${JSON.stringify(toasts)} refreshes=${refreshes}`);
  toasts = []; refreshes = 0;
  runHourlyCallbacks(mkCtx(3, 17, host));
  assert(toasts.some((t) => /đóng cửa/.test(t)) && refreshes === 1,
    `Sat 17:00 must toast close + refresh once: toasts=${JSON.stringify(toasts)} refreshes=${refreshes}`);
  toasts = []; refreshes = 0;
  runHourlyCallbacks(mkCtx(3, 12, host));
  assert(toasts.length === 0 && refreshes === 0, 'Sat noon must do nothing (no toast, no refresh)');
  toasts = []; refreshes = 0;
  runHourlyCallbacks(mkCtx(2, 7, host));
  assert(toasts.length === 0 && refreshes === 0, 'Fri 07:00 must do nothing (not a market day)');
  toasts = []; refreshes = 0;
  runHourlyCallbacks(mkCtx(4, 7, host));
  assert(toasts.some((t) => /MỞ CỬA/.test(t)) && refreshes === 1, 'Sun 07:00 must also open the market');
  // Không có host thì block bỏ qua, không throw.
  runHourlyCallbacks(mkCtx(3, 7, undefined));
  assert(true, 'missing market host must not throw');
}

// --- 10) [E] ở chợ (mock host) -----------------------------------------------
{
  const anchor = { x: 0, z: 0, label: 'Chợ phiên Hồ Gươm', vendorName: 'Bà Hai Hàng Đào', zone: 'pho_co', zoneSlug: 'pho-co' };
  const mkHost = (over = {}) => {
    const calls = [];
    return {
      host: {
        anchor: () => anchor,
        market: () => ({ weekKey: 0, stock: [], questDoneWeek: -1 }),
        questDeliverable: () => false,
        deliverQuest: () => { calls.push('deliver'); },
        openMarket: () => { calls.push('open'); },
        itemName: (id) => id,
        ...over,
      },
      calls,
    };
  };
  const mkCtx = (day, hour, px, pz, marketHost) => ({
    day, gameMinutes: hour * 60, px, pz, market: marketHost,
  });
  // Chợ đóng (thứ Sáu) → false, không gọi gì.
  {
    const { host, calls } = mkHost();
    assert(tryMarketInteract3D(mkCtx(2, 8, 0, 0, host)) === false && calls.length === 0, 'closed market (Fri) must decline [E]');
  }
  // Chợ mở nhưng không có anchor → false.
  {
    const { host, calls } = mkHost({ anchor: () => null });
    assert(tryMarketInteract3D(mkCtx(3, 8, 0, 0, host)) === false && calls.length === 0, 'open market without anchor must decline [E]');
  }
  // Đứng xa quá tầm → false.
  {
    const { host, calls } = mkHost();
    assert(tryMarketInteract3D(mkCtx(3, 8, 10, 0, host)) === false && calls.length === 0, 'player beyond reach must decline [E]');
  }
  // Đứng cạnh, nhiệm vụ chưa giao được → mở modal chợ.
  {
    const { host, calls } = mkHost();
    assert(tryMarketInteract3D(mkCtx(3, 8, 1, 0, host)) === true && calls.join() === 'open',
      'near market without deliverable quest must open the market modal');
  }
  // Đứng cạnh, nhiệm vụ giao được → giao nhiệm vụ (không mở modal).
  {
    const { host, calls } = mkHost({ questDeliverable: () => true });
    assert(tryMarketInteract3D(mkCtx(3, 8, 1, 0, host)) === true && calls.join() === 'deliver',
      'near market with a deliverable quest must deliver the quest first');
  }
  // Ngoài giờ mở (18:00 thứ Bảy) → false.
  {
    const { host, calls } = mkHost();
    assert(tryMarketInteract3D(mkCtx(3, 18, 1, 0, host)) === false && calls.length === 0, 'after close (Sat 18:00) must decline [E]');
  }
  // Không có host → false.
  assert(tryMarketInteract3D(mkCtx(3, 8, 1, 0, undefined)) === false, 'missing market host must decline [E]');
}

// --- 11) wiring tĩnh ----------------------------------------------------------
{
  const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const marketSrc = readFileSync('src/renderer3d/market3d.ts', 'utf8');
  const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
  const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
  const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
  const radioSrc = readFileSync('src/renderer3d/radio3d.ts', 'utf8');
  const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
  const indexHtml = readFileSync('index.html', 'utf8');
  const html3d = readFileSync('3d.html', 'utf8');
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(main3d.includes('registerMarketInteracts();'), 'main3d must register the market [E] entry');
  assert(main3d.includes('registerMarketHourly();'), 'main3d must register the market hourly block');
  assert(main3d.includes('registerMarketSave();'), 'main3d must register the market save fragment');
  assert(main3d.includes('market: marketInteractHost,'), 'main3d buildInteractCtx must bind marketInteractHost');
  assert(main3d.includes('market: marketHourlyHost,'), 'main3d buildHourlyCtx must bind marketHourlyHost');
  assert(main3d.includes('market: marketSaveHost,'), 'main3d buildSaveCtx must bind marketSaveHost');
  assert(main3d.includes('marketInteractHost: MarketInteractHost'), 'main3d must define marketInteractHost');
  assert(main3d.includes('marketHourlyHost: MarketHourlyHost'), 'main3d must define marketHourlyHost');
  assert(main3d.includes('marketSaveHost: MarketSaveHost'), 'main3d must define marketSaveHost');
  assert(main3d.includes('let marketAnchor: MarketAnchor | null = null;'), 'main3d must keep a marketAnchor');
  assert(main3d.includes('let market: MarketState3D = freshMarket3d();'), 'main3d must keep market state');
  assert(main3d.includes('function refreshMarketVisual()'), 'main3d must define refreshMarketVisual');
  assert(main3d.includes('function deliverMarketQuest()'), 'main3d must define deliverMarketQuest');
  assert(main3d.includes('function openMarketModal()'), 'main3d must define openMarketModal');
  assert(main3d.includes('checkMarketTrade(buy, pay, stock, countItem)'), 'renderTraderModal must check the market trade via checkMarketTrade');
  assert(main3d.includes('checkMarketTrade(buy, pay, st.stock, countItem)'), 'executeTraderTrade must check the market trade via checkMarketTrade');
  assert(main3d.includes('market.questDoneWeek = weekKeyForDay(state.day);'), 'deliverMarketQuest must mark questDoneWeek');
  assert(main3d.includes('marketLine: (day, hour) => marketForecastLine(day, hour, market.questDoneWeek'),
    'radioHourlyHost must feed the market forecast line');
  assert(main3d.includes("marketMode = true;"), 'openMarketModal must set marketMode');
  assert(main3d.includes('const marketGroup = new THREE.Group();'), 'main3d must build the market stall mesh');
  assert(main3d.includes("marketDotsEl = document.getElementById('market-dots')"), 'main3d must create the market map dots');
  assert(main3d.includes('MAX_MARKET_DOTS = 1'), 'market map dots must be capped at 1');
  assert(clockSrc.includes('market?: MarketHourlyHost'), 'clock3d HourlyCtx must carry the market host');
  assert(interactSrc.includes('market?: MarketInteractHost'), 'interact3d InteractCtx must carry the market host');
  assert(saveSrc.includes('market?: MarketSaveHost'), 'save3d SaveCtx must carry the market host');
  assert(radioSrc.includes('marketLine?: string | null'), 'radio3d RadioCtx must carry marketLine');
  assert(radioSrc.includes('marketLine?(day: number, hour: number): string | null'), 'radio3d RadioHourlyHost must carry marketLine');
  assert(radioSrc.includes('if (ctx.marketLine) text +='), 'radio3d forecast must append marketLine');
  assert(traderSrc.includes('buyValueOf?: (id: string) => number'), 'trader3d checkTrade must accept a buyValueOf opt (market discount)');
  assert(traderSrc.includes('soldOut?: string'), 'trader3d checkTrade must accept a soldOut message opt');
  // Module không chạm DOM/THREE (thuần như trader/survivor).
  const marketCode = marketSrc.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert(!marketCode.includes('document.') && !marketCode.includes('THREE.'), 'market3d.ts must stay pure (no DOM/THREE)');
  assert(marketSrc.includes("id: 'market', priority: 1"), 'market [E] entry must be priority 1 (after trader 0, before radioquest 5)');
  assert(!marketCode.includes('knox_serum'), 'market3d.ts must never mention knox_serum (trader exclusive)');
  // Autotest `market` kiểm end-to-end (thứ Bảy + nhiệm vụ + modal + đổi đồ).
  assert(autoSrc.includes("  'market',"), 'AUTOTEST_NAMES must include market');
  assert(autoSrc.includes('async autotestMarket()'), 'autotest3d must define autotestMarket');
  assert(autoSrc.includes('this.h.debug.debugSetDay(3)'), 'autotest market must jump to Saturday (day 3)');
  assert(autoSrc.includes("this.h.market.questDoneWeek !== 0"), 'autotest market must assert questDoneWeek');
  assert(autoSrc.includes("this.h.tradeBuy['bread'] = 1"), 'autotest market must trade for bread');
  // HTML: dấu chợ trên map [M].
  for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
    assert(html.includes('<div id="market-dots"></div>'), `${label} must have the market-dots container`);
    assert(html.includes('.market-dot'), `${label} must style .market-dot`);
  }
  assert(indexHtml === html3d, 'index.html and 3d.html must stay byte-identical');
  // Đăng ký vào check_all.
  assert(checkAll.includes('check_market3d.mjs'), 'check_all.mjs must register check_market3d.mjs');
}

console.log(`\nmarket3d: ${checks - failures}/${checks} checks passed, ${failures} failed`);
if (failures > 0) process.exit(1);
