// check_blackmarket3d.mjs — Chợ đen ban đêm ở Ga Hà Nội
// (src/renderer3d/blackmarket3d.ts: mọi đêm 22:00–04:00 ở bãi xe
// sau Ga Hà Nội, bán đồ hiếm/cấm giá đắt gấp rưỡi thương nhân
// thường, có hàng độc quyền (súng lục/súng shotgun nguyên khẩu),
// ~40% đêm có kẻ chặn đường đòi đồ (dùng hệ danh tiếng), mỗi giờ
// chợ mở phát nhịp ồn kéo zombie tới, lưu field save
// `blackmarket` riêng qua save registry S8, [E] priority 2).
// Runtime test qua esbuild bundle (pattern của
// check_market3d.mjs) + static wiring asserts trên main3d /
// autotest3d / index.html / 3d.html / các module host.
// Số liệu đối chiếu game hiện có: thang traderValue (ammo9 30,
// shells 45, antibiotic 45, canned_food 15, cigarettes 12),
// dung sai đổi ngang giá ±20% (isFairTrade), danh tiếng +5/−5
// (REP3D.questGain/questLoss), điểm thương nhân Ga Hà Nội thật
// (-496.9, -312.2) cách bãi xe sau ga ~40 m.
// Fail-on-old: FAILS on master 898a475 (không có chợ đen).
// Run: node scripts/check_blackmarket3d.mjs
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

const out = join(tmpdir(), 'check-blackmarket3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-blackmarket3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.isBlackMarketOpen !== 'function' || typeof m.rollBlackMarketStock !== 'function' || !m.BLACKMARKET3D) {
  console.log('FAIL: isBlackMarketOpen/rollBlackMarketStock/BLACKMARKET3D missing from src/renderer3d/blackmarket3d.ts (black market not implemented)');
  process.exit(1);
}
const {
  BLACKMARKET3D, BLACKMARKET_SPOT, BLACKMARKET_STOCK_RULES, BLACKMARKET_VALUE,
  ambushNight, blackMarketValue, checkBlackMarketTrade, deserializeBlackMarket,
  ensureBlackMarketForNight, freshBlackMarket3d, isBlackMarketNight,
  isBlackMarketOpen, nightKeyForHour, registerBlackMarketHourly,
  registerBlackMarketInteracts, registerBlackMarketSave,
  resolveBlackMarketAnchor, rollBlackMarketStock, serializeBlackMarket,
  shakedownDemand, tryBlackMarketInteract3D,
  onHour, runHourlyCallbacks,
  checkTrade, traderValue,
} = m;

// --- 1) giờ mở / đêm chợ -----------------------------------------------------
assert(BLACKMARKET3D.openHour === 22 && BLACKMARKET3D.closeHour === 4, 'black market must open 22:00 and close 04:00');
assert(isBlackMarketNight(22) && isBlackMarketNight(23) && isBlackMarketNight(0) && isBlackMarketNight(3),
  '22:00 / 23:00 / 00:00 / 03:00 must be black market nights');
assert(!isBlackMarketNight(4) && !isBlackMarketNight(12) && !isBlackMarketNight(21),
  '04:00 / 12:00 / 21:00 must NOT be black market nights');
assert(isBlackMarketOpen(1, 23) && isBlackMarketOpen(2, 1) && !isBlackMarketOpen(1, 8),
  'day 1 23:00 + day 2 01:00 open / day 1 08:00 closed');
assert(nightKeyForHour(5, 22) === 5 && nightKeyForHour(5, 23) === 5, '22:00/23:00 day 5 must belong to night 5');
assert(nightKeyForHour(6, 0) === 5 && nightKeyForHour(6, 3) === 5, '00:00/03:00 day 6 must belong to night 5 (previous day)');
assert(nightKeyForHour(6, 4) === 5, '04:00 day 6 must still belong to night 5 (closing hour)');
assert(nightKeyForHour(6, 5) === 5, '05:00 day 6 must map to night 5 (daytime, unused key)');

// --- 2) kho hàng theo đêm ----------------------------------------------------
// Roll xác định, đủ mặt hàng, đúng min/max/bước, không có huyết thanh.
{
  const n2a = rollBlackMarketStock(2);
  const n2b = rollBlackMarketStock(2);
  assert(JSON.stringify(n2a) === JSON.stringify(n2b), 'same nightKey must roll the same stock (deterministic)');
  const ruleIds = Object.keys(BLACKMARKET_STOCK_RULES);
  assert(n2a.length === ruleIds.length && ruleIds.every((id) => n2a.some((s) => s.id === id)),
    `night 2 stock must list every rule id (${ruleIds.length} items)`);
  for (const s of n2a) {
    const r = BLACKMARKET_STOCK_RULES[s.id];
    assert(s.qty >= r.min && s.qty <= r.max && (s.qty - r.min) % r.step === 0,
      `stock ${s.id} qty ${s.qty} must be in [${r.min}, ${r.max}] step ${r.step}`);
  }
  assert(!n2a.some((s) => s.id === 'knox_serum'), 'black market stock must NEVER contain knox_serum (trader exclusive)');
  assert(n2a.some((s) => s.id === 'pistol') && n2a.some((s) => s.id === 'shotgun'),
    'black-market-only goods (pistol, shotgun) must be in the stock rules');
  const n3 = rollBlackMarketStock(3);
  assert(JSON.stringify(n3) !== JSON.stringify(n2a), 'night 3 stock must differ from night 2 (restock)');
  const n52 = rollBlackMarketStock(52);
  assert(n52.length === ruleIds.length, 'night 52 (far future) must still roll a full stock');
  // Súng nguyên khẩu hiếm: min 0 — có đêm không có súng.
  let pistolNights = 0, shotgunNights = 0;
  for (let n = 0; n < 20; n++) {
    const st = rollBlackMarketStock(n);
    if (st.find((s) => s.id === 'pistol').qty > 0) pistolNights++;
    if (st.find((s) => s.id === 'shotgun').qty > 0) shotgunNights++;
  }
  assert(pistolNights > 0 && pistolNights < 20, `pistol must appear on some nights only (got ${pistolNights}/20)`);
  assert(shotgunNights > 0 && shotgunNights < 20, `shotgun must appear on some nights only (got ${shotgunNights}/20)`);
}

// --- 3) giá chợ đen đắt gấp rưỡi ----------------------------------------------
// blackMarketValue = bảng giá chợ riêng; món lạ thì ceil(traderValue × 1,5).
for (const id of Object.keys(BLACKMARKET_STOCK_RULES)) {
  assert(blackMarketValue(id) === BLACKMARKET_VALUE[id],
    `blackMarketValue(${id}) must be the black market table value ${BLACKMARKET_VALUE[id]} (got ${blackMarketValue(id)})`);
  assert(blackMarketValue(id) > traderValue(id), `blackMarketValue(${id}) must be pricier than traderValue`);
}
assert(blackMarketValue('ammo9') === 45 && traderValue('ammo9') === 30, 'ammo9 must be 45 at the black market vs 30 at the trader');
assert(blackMarketValue('shells') === 68 && traderValue('shells') === 45, 'shells must be 68 at the black market vs 45 at the trader');
assert(blackMarketValue('antibiotic') === 68 && traderValue('antibiotic') === 45, 'antibiotic must be 68 at the black market vs 45 at the trader');
assert(blackMarketValue('coffee') === 15 && traderValue('coffee') === 10, 'unlisted coffee must fall back to ceil(traderValue × 1.5) = 15');
assert(blackMarketValue('battery') === 23 && traderValue('battery') === 15, 'unlisted battery must fall back to ceil(traderValue × 1.5) = 23');

// --- 4) mua bán qua đúng checkTrade của trader ------------------------------
{
  const stock = rollBlackMarketStock(2);
  const inv = (id) => (id === 'canned_food' ? 5 : id === 'cigarettes' ? 5 : 0);
  // 1 đạn 9mm giá chợ đen 45 đổi 3 đồ hộp 45: ngang giá → ok.
  const fair = checkBlackMarketTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 3 }], stock, inv);
  assert(fair.ok && fair.wantValue === 45 && fair.giveValue === 45,
    `1 ammo9 for 3 canned_food must be fair (45 vs 45): got ${JSON.stringify(fair)}`);
  // Cùng combo qua checkTrade gốc (giá trader 30 vs 45) thì thừa
  // 33% → từ chối: đắt là thật, không phải đổi nhãn giá.
  const fairTrader = checkTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 3 }], stock, inv);
  assert(!fairTrader.ok && /Thừa/.test(fairTrader.reason), 'same combo at trader prices must be refused as overpay (30 vs 45)');
  // 1 kháng sinh giá chợ đen 68 đổi 4 đồ hộp 60: chênh 11,8% → ok.
  const ab = checkBlackMarketTrade([{ id: 'antibiotic', qty: 1 }], [{ id: 'canned_food', qty: 4 }], stock, inv);
  assert(ab.ok && ab.wantValue === 68 && ab.giveValue === 60, `1 antibiotic for 4 canned_food must be fair (68 vs 60): got ${JSON.stringify(ab)}`);
  // 1 kháng sinh đổi 3 đồ hộp 45: chênh 33,8% → từ chối (thiếu).
  const low = checkBlackMarketTrade([{ id: 'antibiotic', qty: 1 }], [{ id: 'canned_food', qty: 3 }], stock, inv);
  assert(!low.ok && /Thiếu/.test(low.reason), `underpay must be refused as Thiếu: got '${low.reason}'`);
  // 1 đạn 9mm đổi 4 đồ hộp 60: chênh 33% → từ chối (thừa).
  const high = checkBlackMarketTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 4 }], stock, inv);
  assert(!high.ok && /Thừa/.test(high.reason), `overpay must be refused as Thừa: got '${high.reason}'`);
  // Trả bằng đồ chợ đen không nhận (băng gạc) → từ chối.
  const badPay = checkBlackMarketTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'bandage', qty: 1 }], stock, (id) => (id === 'bandage' ? 3 : 0));
  assert(!badPay.ok && /chỉ nhận/.test(badPay.reason), `unaccepted payment must be refused: got '${badPay.reason}'`);
  // Hết hàng đêm nay → thông báo riêng của chợ đen.
  const emptyStock = stock.map((s) => (s.id === 'ammo9' ? { id: 'ammo9', qty: 0 } : s));
  const soldOut = checkBlackMarketTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 3 }], emptyStock, inv);
  assert(!soldOut.ok && /hết hàng đêm nay/.test(soldOut.reason), `sold-out must say hết hàng đêm nay: got '${soldOut.reason}'`);
  // Không chọn đồ trả / không chọn món mua → từ chối.
  assert(!checkBlackMarketTrade([{ id: 'ammo9', qty: 1 }], [], stock, inv).ok, 'empty payment must be refused');
  assert(!checkBlackMarketTrade([], [{ id: 'canned_food', qty: 1 }], stock, inv).ok, 'empty purchase must be refused');
}

// --- 5) chặn đường đòi đồ -----------------------------------------------------
// ~40% đêm có chặn (hash theo đêm); đòi 2 thuốc lá → 1 đồ hộp → tay không.
{
  let ambushCount = 0;
  for (let n = 0; n < 100; n++) if (ambushNight(n)) ambushCount++;
  assert(ambushCount >= 25 && ambushCount <= 55,
    `ambush rate over 100 nights must be ~40% (got ${ambushCount}/100)`);
  assert(ambushNight(2) === true, 'night 2 must be an ambush night (autotest night)');
  assert(ambushNight(1) === false, 'night 1 must NOT be an ambush night');
  assert(ambushNight(2) === ambushNight(2), 'same night must always give the same ambush answer');
  assert(JSON.stringify(shakedownDemand((id) => (id === 'cigarettes' ? 2 : 0))) === JSON.stringify({ id: 'cigarettes', qty: 2 }),
    '2 cigarettes on hand must be demanded');
  assert(JSON.stringify(shakedownDemand((id) => (id === 'cigarettes' ? 5 : 0))) === JSON.stringify({ id: 'cigarettes', qty: 2 }),
    '5 cigarettes on hand must still demand exactly 2');
  assert(JSON.stringify(shakedownDemand((id) => (id === 'cigarettes' ? 1 : id === 'canned_food' ? 1 : 0))) === JSON.stringify({ id: 'canned_food', qty: 1 }),
    '1 cigarette + 1 canned_food must fall back to demanding the canned food');
  assert(shakedownDemand(() => 0) === null, 'empty pockets must demand nothing (refuse path)');
}

// --- 6) save round-trip -------------------------------------------------------
{
  const s0 = freshBlackMarket3d();
  assert(s0.nightKey === -1 && s0.stock.length === 0 && s0.shakedownNight === -1, 'fresh black market must be nightKey -1, empty stock, shakedownNight -1');
  const s1 = ensureBlackMarketForNight(s0, 2);
  assert(s1.nightKey === 2 && s1.stock.length === Object.keys(BLACKMARKET_STOCK_RULES).length,
    'ensureBlackMarketForNight(night 2) must roll night 2 stock');
  assert(ensureBlackMarketForNight(s1, 2) === s1, 'same night must return the SAME object (no re-roll)');
  const s2 = ensureBlackMarketForNight({ ...s1, shakedownNight: 2 }, 3);
  assert(s2.nightKey === 3 && s2 !== s1 && s2.shakedownNight === 2,
    'next night must re-roll a new object and keep shakedownNight');
  const ser = serializeBlackMarket({ nightKey: 2, stock: [{ id: 'ammo9', qty: 10 }, { id: 'fuel', qty: 1 }], shakedownNight: 2 });
  assert(JSON.stringify(deserializeBlackMarket(ser)) === JSON.stringify({ nightKey: 2, stock: [{ id: 'ammo9', qty: 10 }, { id: 'fuel', qty: 1 }], shakedownNight: 2 }),
    'serialize/deserialize must round-trip exactly');
  assert(JSON.stringify(deserializeBlackMarket(undefined)) === JSON.stringify(freshBlackMarket3d()), 'old save (no blackmarket field) must deserialize to fresh');
  assert(JSON.stringify(deserializeBlackMarket(null)) === JSON.stringify(freshBlackMarket3d()), 'null blackmarket field must deserialize to fresh');
  assert(JSON.stringify(deserializeBlackMarket({ nightKey: 'x', stock: 'nope' })) === JSON.stringify(freshBlackMarket3d()),
    'corrupt blackmarket field must deserialize to fresh, not throw');
  const filtered = deserializeBlackMarket({ nightKey: 2, stock: [{ id: 'ammo9', qty: 10 }, { id: 'knox_serum', qty: 1 }, { id: 'fuel', qty: 99 }, { id: 'shells', qty: -1 }, { id: 'antibiotic', qty: 1 }], shakedownNight: 2 });
  assert(JSON.stringify(filtered.stock) === JSON.stringify([{ id: 'ammo9', qty: 10 }, { id: 'antibiotic', qty: 1 }]),
    `deserialize must drop unknown/over-max/negative stock entries: got ${JSON.stringify(filtered.stock)}`);
}

// --- 7) vị trí chợ ------------------------------------------------------------
{
  // Map giả theo map thật ga-hanoi.json: tâm nhà 'Ga Hà Nội'
  // (-506, -310.5); bãi xe sau ga (-488, -350.9) cách tâm 44 m.
  const realMap = {
    buildings: [{ name: 'Ga Hà Nội', poly: [[-520, -300], [-492, -300], [-492, -321], [-520, -321]] }],
    roads: [{ pts: [[-552, -356], [-540, -340]] }],
    pois: [
      { kind: 'ticket', name: '', x: -511.7, y: -292.4 },
      { kind: 'parking', name: '', x: -488, y: -350.9 },
      { kind: 'parking', name: '', x: -486.2, y: -257.2 },
    ],
  };
  const a = resolveBlackMarketAnchor(realMap);
  assert(a !== null && a.x === -488 && a.z === -350.9, `anchor must be the nearest parking POI (-488, -350.9): got ${JSON.stringify(a)}`);
  assert(a !== null && a.label === BLACKMARKET_SPOT.label && a.vendorName === BLACKMARKET_SPOT.vendorName
    && a.zoneSlug === 'ga-hanoi' && a.zone === 'ga_hanoi', 'anchor must carry the black market label/vendor/zone');
  // Điểm chợ đen cách điểm thương nhân Ga Hà Nội thật (-496.9,
  // -312.2) ~40 m — đủ xa để không tranh prompt [E] (tầm 4,5 m).
  assert(a !== null && Math.hypot(a.x - (-496.9), a.z - (-312.2)) >= 30,
    `black market anchor must be >= 30 m from the real trader anchor: got ${a ? Math.hypot(a.x + 496.9, a.z + 312.2).toFixed(1) : 'null'} m`);
  const fb = resolveBlackMarketAnchor({
    buildings: [{ name: 'Ga Hà Nội', poly: [[-520, -300], [-492, -300], [-492, -321], [-520, -321]] }],
    roads: [{ pts: [[-552, -356], [-540, -340]] }],
    pois: [{ kind: 'ticket', name: '', x: -511.7, y: -292.4 }],
  });
  assert(fb !== null && fb.x === -552 && fb.z === -356, `fallback must be the nearest road point to the station offset (-551, -355.5): got ${JSON.stringify(fb)}`);
  assert(resolveBlackMarketAnchor({ buildings: [], roads: [], pois: [] }) === null, 'no station building must resolve to null');
  assert(resolveBlackMarketAnchor({ buildings: [{ name: 'Ga Hà Nội', poly: [] }], roads: [], pois: [] }) === null, 'empty station poly must resolve to null');
  assert(resolveBlackMarketAnchor({
    buildings: [{ name: 'Ga Hà Nội', poly: [[-520, -300], [-492, -300], [-492, -321], [-520, -321]] }],
    roads: [], pois: [],
  }) === null, 'no parking POI and no roads must resolve to null');
}

// --- 8) block giờ mở/đóng chợ + nhịp ồn ---------------------------------------
{
  registerBlackMarketHourly();
  const mkCtx = (day, hour, bmHost) => ({
    day, hour, prevAbsMin: (day - 1) * 1440 + (hour - 1) * 60, nowAbsMin: (day - 1) * 1440 + hour * 60,
    zoneSlug: 'ga-hanoi', px: 0, pz: 0, countItem: () => 0, removeItem: () => {}, itemName: (id) => id,
    toast: (msg) => toasts.push(msg), save: () => {}, blackmarket: bmHost,
  });
  let toasts = [];
  let refreshes = 0;
  let noises = 0;
  const host = { refresh: () => { refreshes++; }, crowdNoise: () => { noises++; } };
  runHourlyCallbacks(mkCtx(1, 22, host));
  assert(toasts.some((t) => /MỞ/.test(t)) && refreshes === 1 && noises === 1,
    `22:00 must toast open + refresh once + 1 crowd noise: toasts=${JSON.stringify(toasts)} refreshes=${refreshes} noises=${noises}`);
  toasts = []; refreshes = 0; noises = 0;
  runHourlyCallbacks(mkCtx(2, 0, host));
  assert(toasts.length === 0 && refreshes === 0 && noises === 1,
    '00:00 must only pulse crowd noise (no toast, no refresh)');
  toasts = []; refreshes = 0; noises = 0;
  runHourlyCallbacks(mkCtx(2, 4, host));
  assert(toasts.some((t) => /đóng cửa/.test(t)) && refreshes === 1 && noises === 0,
    `04:00 must toast close + refresh once, no noise: toasts=${JSON.stringify(toasts)} refreshes=${refreshes} noises=${noises}`);
  toasts = []; refreshes = 0; noises = 0;
  runHourlyCallbacks(mkCtx(1, 12, host));
  assert(toasts.length === 0 && refreshes === 0 && noises === 0, 'noon must do nothing (no toast, no refresh, no noise)');
  toasts = []; refreshes = 0; noises = 0;
  runHourlyCallbacks(mkCtx(1, 21, host));
  assert(toasts.length === 0 && refreshes === 0 && noises === 0, '21:00 (before open) must do nothing');
  // Không có host thì block bỏ qua, không throw.
  runHourlyCallbacks(mkCtx(1, 22, undefined));
  assert(true, 'missing blackmarket host must not throw');
}

// --- 9) [E] ở chợ đen (mock host) ---------------------------------------------
{
  const anchor = { x: 0, z: 0, label: 'Chợ đen Ga Hà Nội', vendorName: 'Lão Mười Ga Hà Nội', zone: 'ga_hanoi', zoneSlug: 'ga-hanoi' };
  const mkHost = (over = {}) => {
    const calls = [];
    return {
      host: {
        anchor: () => anchor,
        blackmarket: () => ({ nightKey: 2, stock: [], shakedownNight: -1 }),
        shakedownDue: () => false,
        demand: () => null,
        payDemand: () => { calls.push('pay'); },
        refuseShakedown: () => { calls.push('refuse'); },
        openBlackMarket: () => { calls.push('open'); },
        itemName: (id) => id,
        ...over,
      },
      calls,
    };
  };
  const mkCtx = (day, hour, px, pz, bmHost) => ({
    day, gameMinutes: hour * 60, px, pz, blackmarket: bmHost,
  });
  // Chợ đóng (ban ngày) → false, không gọi gì.
  {
    const { host, calls } = mkHost();
    assert(tryBlackMarketInteract3D(mkCtx(1, 12, 0, 0, host)) === false && calls.length === 0, 'closed market (noon) must decline [E]');
  }
  // Chợ mở nhưng không có anchor → false.
  {
    const { host, calls } = mkHost({ anchor: () => null });
    assert(tryBlackMarketInteract3D(mkCtx(1, 23, 0, 0, host)) === false && calls.length === 0, 'open market without anchor must decline [E]');
  }
  // Đứng xa quá tầm → false.
  {
    const { host, calls } = mkHost();
    assert(tryBlackMarketInteract3D(mkCtx(1, 23, 10, 0, host)) === false && calls.length === 0, 'player beyond reach must decline [E]');
  }
  // Đứng cạnh, không có chặn → mở modal chợ đen.
  {
    const { host, calls } = mkHost();
    assert(tryBlackMarketInteract3D(mkCtx(1, 23, 1, 0, host)) === true && calls.join() === 'open',
      'near market without shakedown must open the black market modal');
  }
  // Đứng cạnh, có chặn + đủ thuốc lá → trả đồ rồi mở modal.
  {
    const { host, calls } = mkHost({ shakedownDue: () => true, demand: () => ({ id: 'cigarettes', qty: 2 }) });
    assert(tryBlackMarketInteract3D(mkCtx(2, 23, 1, 0, host)) === true && calls.join() === 'pay,open',
      'near market with shakedown + cigarettes must pay then open the modal');
  }
  // Đứng cạnh, có chặn + tay không → từ chối, KHÔNG mở modal.
  {
    const { host, calls } = mkHost({ shakedownDue: () => true, demand: () => null });
    assert(tryBlackMarketInteract3D(mkCtx(2, 23, 1, 0, host)) === true && calls.join() === 'refuse',
      'near market with shakedown + empty pockets must refuse and NOT open the modal');
  }
  // Sau 04:00 (đêm đã đóng) → false.
  {
    const { host, calls } = mkHost();
    assert(tryBlackMarketInteract3D(mkCtx(2, 5, 1, 0, host)) === false && calls.length === 0, 'after close (05:00) must decline [E]');
  }
  // Không có host → false.
  assert(tryBlackMarketInteract3D(mkCtx(1, 23, 1, 0, undefined)) === false, 'missing blackmarket host must decline [E]');
}

// --- 10) wiring tĩnh ----------------------------------------------------------
{
  const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const bmSrc = readFileSync('src/renderer3d/blackmarket3d.ts', 'utf8');
  const clockSrc = readFileSync('src/renderer3d/clock3d.ts', 'utf8');
  const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
  const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
  const indexHtml = readFileSync('index.html', 'utf8');
  const html3d = readFileSync('3d.html', 'utf8');
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(main3d.includes('registerBlackMarketInteracts();'), 'main3d must register the black market [E] entry');
  assert(main3d.includes('registerBlackMarketHourly();'), 'main3d must register the black market hourly block');
  assert(main3d.includes('registerBlackMarketSave();'), 'main3d must register the black market save fragment');
  assert(main3d.includes('blackmarket: blackMarketInteractHost,'), 'main3d buildInteractCtx must bind blackMarketInteractHost');
  assert(main3d.includes('blackmarket: blackMarketHourlyHost,'), 'main3d buildHourlyCtx must bind blackMarketHourlyHost');
  assert(main3d.includes('blackmarket: blackMarketSaveHost,'), 'main3d buildSaveCtx must bind blackMarketSaveHost');
  assert(main3d.includes('blackMarketInteractHost: BlackMarketInteractHost'), 'main3d must define blackMarketInteractHost');
  assert(main3d.includes('blackMarketHourlyHost: BlackMarketHourlyHost'), 'main3d must define blackMarketHourlyHost');
  assert(main3d.includes('blackMarketSaveHost: BlackMarketSaveHost'), 'main3d must define blackMarketSaveHost');
  assert(main3d.includes('let blackMarketAnchor: BlackMarketAnchor | null = null;'), 'main3d must keep a blackMarketAnchor');
  assert(main3d.includes('let blackmarket: BlackMarketState3D = freshBlackMarket3d();'), 'main3d must keep blackmarket state');
  assert(main3d.includes('function refreshBlackMarketVisual()'), 'main3d must define refreshBlackMarketVisual');
  assert(main3d.includes('function openBlackMarketModal()'), 'main3d must define openBlackMarketModal');
  assert(main3d.includes('checkBlackMarketTrade(buy, pay, st.stock, countItem)'), 'executeTraderTrade must check the black market trade via checkBlackMarketTrade');
  assert(main3d.includes("blackMarketMode = true;"), 'openBlackMarketModal must set blackMarketMode');
  assert(main3d.includes("blackMarketMode = false;"), 'openTraderModal/openMarketModal must clear blackMarketMode');
  assert(main3d.includes('const blackMarketGroup = new THREE.Group();'), 'main3d must build the black market stall mesh');
  assert(main3d.includes("blackMarketDotsEl = document.getElementById('blackmarket-dots')"), 'main3d must create the black market map dots');
  assert(main3d.includes('MAX_BLACKMARKET_DOTS = 1'), 'black market map dots must be capped at 1');
  assert(main3d.includes('combat.alert(blackMarketAnchor.x, blackMarketAnchor.z, BLACKMARKET3D.crowdNoiseRadius)'), 'crowdNoise must alert zombies at the market anchor');
  assert(main3d.includes('combat.alert(blackMarketAnchor.x, blackMarketAnchor.z, BLACKMARKET3D.shoutRadius)'), 'refusing the shakedown must shout and alert zombies');
  assert(main3d.includes('blackmarket.shakedownNight = nightKeyForHour(state.day, hour);'), 'pay/refuse must mark shakedownNight');
  assert(clockSrc.includes('blackmarket?: BlackMarketHourlyHost'), 'clock3d HourlyCtx must carry the blackmarket host');
  assert(interactSrc.includes('blackmarket?: BlackMarketInteractHost'), 'interact3d InteractCtx must carry the blackmarket host');
  assert(saveSrc.includes('blackmarket?: BlackMarketSaveHost'), 'save3d SaveCtx must carry the blackmarket host');
  // Module không chạm DOM/THREE (thuần như trader/market).
  const bmCode = bmSrc.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert(!bmCode.includes('document.') && !bmCode.includes('THREE.'), 'blackmarket3d.ts must stay pure (no DOM/THREE)');
  assert(bmSrc.includes("id: 'blackmarket', priority: 2"), 'black market [E] entry must be priority 2 (after market 1, before radioquest 5)');
  assert(!bmCode.includes('knox_serum'), 'blackmarket3d.ts must never mention knox_serum (trader exclusive)');
  // Autotest `blackmarket` kiểm end-to-end (đêm ngày 2 + chặn đường + modal + đổi đồ).
  assert(autoSrc.includes("  'blackmarket',"), 'AUTOTEST_NAMES must include blackmarket');
  assert(autoSrc.includes('async autotestBlackmarket()'), 'autotest3d must define autotestBlackmarket');
  assert(autoSrc.includes('this.h.debug.debugSetDay(2)'), 'autotest blackmarket must jump to day 2 (ambush night)');
  assert(autoSrc.includes('this.h.debug.debugSetTime(23)'), 'autotest blackmarket must jump to 23:00');
  assert(autoSrc.includes("this.h.blackmarket.shakedownNight !== nk"), 'autotest blackmarket must assert shakedownNight');
  assert(autoSrc.includes("this.h.tradeBuy['ammo9'] = 1"), 'autotest blackmarket must trade for ammo9');
  // HTML: dấu chợ đen trên map [M].
  for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
    assert(html.includes('<div id="blackmarket-dots"></div>'), `${label} must have the blackmarket-dots container`);
    assert(html.includes('.blackmarket-dot'), `${label} must style .blackmarket-dot`);
  }
  assert(indexHtml === html3d, 'index.html and 3d.html must stay byte-identical');
  // Đăng ký vào check_all.
  assert(checkAll.includes('check_blackmarket3d.mjs'), 'check_all.mjs must register check_blackmarket3d.mjs');
}

console.log(`\nblackmarket3d: ${checks - failures}/${checks} checks passed, ${failures} failed`);
if (failures > 0) process.exit(1);
