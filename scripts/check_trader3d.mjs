// check_trader3d.mjs — Thương nhân lang thang 3D
// (src/renderer3d/trader3d.ts, pure logic). Runtime test qua esbuild
// bundle (pattern của check_radio3d.mjs) + static wiring asserts
// trên main3d.ts / index.html / loot3d.ts / save.
// Số liệu đối chiếu đề bài + game hiện có: 4 điểm (mỗi quận 1,
// landmark thật: Chợ Thái Hà / Chợ Đồng Xuân / Ga Hà Nội / Trạm xăng
// dầu số 1); hash theo ngày như lịch trực thăng/mưa (hashDay);
// huyết thanh 150 điểm = 10 đồ hộp, đắt nhất, tối đa 1 liều/ngày,
// chỉ ~2/3 ngày có hàng; đạn 9mm 30 điểm/viên = 2 đồ hộp/viên;
// stock giới hạn mỗi ngày, hôm sau restock + đổi chỗ; đổi ngang giá
// ±20%, chênh hơn bị chặn; save/load giữ stock + vị trí.
// Fail-on-old: FAILS on master b9c6aed (không có trader3d.ts).
// Run: node scripts/check_trader3d.mjs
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

if (!existsSync('src/renderer3d/trader3d.ts')) {
  console.log('FAIL: src/renderer3d/trader3d.ts missing (wandering trader not implemented)');
  process.exit(1);
}
const out = join(tmpdir(), 'check-trader3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-trader3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.traderSpotIndexForDay !== 'function' || !m.TRADER3D || !m.TRADER_SPOTS) {
  console.log('FAIL: traderSpotIndexForDay/TRADER3D/TRADER_SPOTS missing from src/renderer3d/trader3d.ts');
  process.exit(1);
}
const {
  TRADER3D, TRADER_ACCEPTED_PAYMENT, TRADER_ITEMS, TRADER_SPOTS,
  TRADER_STOCK_RULES, TRADER_VALUE, applyTradeToStock, checkTrade,
  deserializeTrader, ensureTraderForDay, freshTrader3d,
  isFairTrade, resolveTraderAnchor, rollTraderStock,
  serializeTrader, traderSpotIndexForDay, traderValue,
} = m;

// --- 1) 4 điểm, mỗi quận 1 cái, landmark thật ------------------------------
assert(TRADER_SPOTS.length === 4, 'must have exactly 4 trader spots (one per zone)');
assert(new Set(TRADER_SPOTS.map((s) => s.zone)).size === 4, 'each spot must be in a different zone');
assert(TRADER_SPOTS.every((s) => s.label && s.traderName && s.zoneSlug), 'every spot needs label + traderName + zoneSlug');
assert(TRADER_SPOTS[0].poiName === 'Chợ Thái Hà', 'hoang_cau spot must be Chợ Thái Hà');
assert(TRADER_SPOTS[1].poiName === 'Chợ Đồng Xuân', 'pho_co spot must be Chợ Đồng Xuân');
assert(TRADER_SPOTS[2].buildingName === 'Ga Hà Nội', 'ga_hanoi spot must be Ga Hà Nội');
assert(TRADER_SPOTS[3].poiName === 'Trạm xăng dầu số 1', 'bach_mai spot must be Trạm xăng dầu số 1');
assert(TRADER3D.reach === 4.5, 'trader reach must be 4.5m like recruitable NPCs');
assert(TRADER3D.fairTolerance === 0.2, 'fair tolerance must be ±20%');

// --- 2) vị trí đổi theo ngày, hash ổn định cùng ngày -----------------------
for (let d = 1; d <= 30; d++) {
  assert(traderSpotIndexForDay(d) === traderSpotIndexForDay(d), `spot must be stable within day ${d}`);
  assert(traderSpotIndexForDay(d) >= 0 && traderSpotIndexForDay(d) < 4, `spot index day ${d} must be 0..3`);
}
const seen30 = new Set(Array.from({ length: 30 }, (_, i) => traderSpotIndexForDay(i + 1)));
assert(seen30.size >= 3, `30 days must visit >= 3 of 4 spots (saw ${seen30.size})`);
assert(traderSpotIndexForDay(1) !== traderSpotIndexForDay(2) || traderSpotIndexForDay(2) !== traderSpotIndexForDay(3),
  'spot must change between at least some consecutive days');
// Stock roll cũng xác định theo ngày.
assert(JSON.stringify(rollTraderStock(5, 1)) === JSON.stringify(rollTraderStock(5, 1)), 'stock roll must be deterministic for same day+spot');

// --- 3) stock giới hạn + restock hôm sau -----------------------------------
// Đợt 4 — sách kỹ năng: stock có thêm 1–2 quyển/ngày, roll riêng
// qua rollTraderBooks (KHÔNG vào TRADER_STOCK_RULES — 40 id sẽ
// phình stock mỗi ngày), mỗi quyển qty 1. Check dưới nới cho
// id book_*: có rule HOẶC là sách kỹ năng qty 1.
for (let d = 1; d <= 30; d++) {
  for (let s = 0; s < 4; s++) {
    const stock = rollTraderStock(d, s);
    for (const e of stock) {
      const rule = TRADER_STOCK_RULES[e.id];
      if (e.id.startsWith('book_')) {
        assert(rule === undefined && e.qty === 1, `skill book ${e.id} must come from rollTraderBooks (qty 1, no stock rule), got qty ${e.qty}`);
        continue;
      }
      assert(rule !== undefined, `stock id ${e.id} must have a rule`);
      assert(e.qty >= rule.min && e.qty <= rule.max, `stock ${e.id} day ${d} qty ${e.qty} must be within ${rule.min}..${rule.max}`);
      assert((e.qty - rule.min) % rule.step === 0, `stock ${e.id} qty must follow step ${rule.step}`);
    }
    const books = stock.filter((e) => e.id.startsWith('book_'));
    assert(books.length >= 1 && books.length <= 2, `trader must sell 1-2 skill books per day (day ${d} spot ${s}: ${books.length})`);
    const serum = stock.find((e) => e.id === 'knox_serum');
    assert(!serum || serum.qty <= TRADER3D.serumMaxPerDay, 'serum at most 1 dose per day');
  }
}
const serumDays = Array.from({ length: 30 }, (_, i) => i + 1).filter((d) => rollTraderStock(d, 0).some((e) => e.id === 'knox_serum'));
assert(serumDays.length >= 10 && serumDays.length <= 28, `serum should appear on ~2/3 of days (saw ${serumDays.length}/30)`);
let st = freshTrader3d();
st = ensureTraderForDay(st, 5);
const stockDay5 = JSON.stringify(st.stock);
st = ensureTraderForDay(st, 5);
assert(JSON.stringify(st.stock) === stockDay5, 'same day must keep the same stock (no re-roll)');
st = ensureTraderForDay(st, 6);
assert(st.day === 6 && st.spotIdx === traderSpotIndexForDay(6), 'next day must restock + move to the new day spot');
assert(JSON.stringify(st.stock) !== stockDay5 || st.spotIdx !== traderSpotIndexForDay(5), 'next day stock/spot must change');

// --- 4) giá: huyết thanh đắt nhất, đạn = 2 đồ hộp/viên --------------------
assert(traderValue('knox_serum') === 150, 'serum must cost 150 points (= 10 canned_food)');
assert(traderValue('knox_serum') > traderValue('antibiotic') && traderValue('knox_serum') > traderValue('ammo9'),
  'serum must be the most expensive trader item');
assert(traderValue('ammo9') === 30 && traderValue('canned_food') === 15,
  'ammo9 30 pts = 2 canned_food per bullet');
assert(traderValue('canned_food') === 15, 'canned_food must be 15 like npcs.barterValue (shared scale)');
assert(traderValue('gasoline') === 30, 'unknown-to-trader ids must fall back to npcs.barterValue (gasoline 30)');
// feat-hanoifood: hàng chợ — bánh mì + bánh phở có giá theo thang
// đồ khô (mì 8, gạo 10), stock 1-2/ngày trong 30 ngày.
assert(traderValue('bread') === 8 && traderValue('rice_noodles') === 8,
  'bread + rice_noodles must cost 8 points (dry-goods scale)');
assert(TRADER_STOCK_RULES.bread.min === 1 && TRADER_STOCK_RULES.bread.max === 2 &&
  TRADER_STOCK_RULES.rice_noodles.min === 1 && TRADER_STOCK_RULES.rice_noodles.max === 2,
  'bread + rice_noodles stock must be 1-2/day');
for (let d = 1; d <= 30; d++) {
  const stock = rollTraderStock(d, 0);
  const b = stock.find((e) => e.id === 'bread');
  const n = stock.find((e) => e.id === 'rice_noodles');
  assert(b && b.qty >= 1 && b.qty <= 2, `bread must be in stock 1-2 on day ${d}`);
  assert(n && n.qty >= 1 && n.qty <= 2, `rice_noodles must be in stock 1-2 on day ${d}`);
}
assert(TRADER_ITEMS.cigarettes && TRADER_ITEMS.cigarettes.id === 'cigarettes', 'TRADER_ITEMS must define cigarettes');
assert(TRADER_ACCEPTED_PAYMENT.includes('canned_food') && TRADER_ACCEPTED_PAYMENT.includes('cigarettes')
  && TRADER_ACCEPTED_PAYMENT.includes('beer') && TRADER_ACCEPTED_PAYMENT.includes('scrap'),
  'payment must accept canned_food, cigarettes, beer, scrap');

// --- 5) đổi ngang giá pass / chênh >20% bị chặn ---------------------------
assert(isFairTrade(150, 150), 'equal values must be fair');
assert(isFairTrade(120, 150), '20% under (120 vs 150) must pass at the boundary');
assert(isFairTrade(180, 150), '20% over (180 vs 150) must pass at the boundary');
assert(!isFairTrade(105, 150), '30% under (105 vs 150) must be rejected');
assert(!isFairTrade(200, 150), '33% over (200 vs 150) must be rejected');
assert(!isFairTrade(0, 150) && !isFairTrade(150, 0), 'zero side must be rejected');
const inv = (id) => ({ canned_food: 20, beer: 5, scrap: 10 }[id] ?? 0);
const stock5 = rollTraderStock(5, traderSpotIndexForDay(5));
const serumInStock = stock5.some((e) => e.id === 'knox_serum' && e.qty >= 1);
// 10 đồ hộp (= 150) đổi 1 serum: đúng giá -> pass (khi serum có hàng).
if (serumInStock) {
  const t = checkTrade([{ id: 'knox_serum', qty: 1 }], [{ id: 'canned_food', qty: 10 }], stock5, inv);
  assert(t.ok && t.giveValue === 150 && t.wantValue === 150, `10 canned_food for 1 serum must pass (got ${t.reason || 'ok'})`);
  const t2 = checkTrade([{ id: 'knox_serum', qty: 1 }], [{ id: 'canned_food', qty: 7 }], stock5, inv);
  assert(!t2.ok, '7 canned_food (105 pts) for serum (150) must be rejected (>20% short)');
  const t3 = checkTrade([{ id: 'knox_serum', qty: 1 }], [{ id: 'canned_food', qty: 20 }], stock5, inv);
  assert(!t3.ok, '20 canned_food (300 pts) for serum must be rejected (overpay >20%)');
} else {
  console.log('(note: day 5 has no serum — serum trade cases covered by synthetic stock below)');
}
const synthStock = [
  { id: 'knox_serum', qty: 1 }, { id: 'ammo9', qty: 10 },
  { id: 'antibiotic', qty: 2 }, { id: 'battery', qty: 3 },
];
assert(checkTrade([{ id: 'knox_serum', qty: 1 }], [{ id: 'canned_food', qty: 10 }], synthStock, inv).ok,
  'synthetic: 10 canned_food for 1 serum must pass');
assert(!checkTrade([{ id: 'knox_serum', qty: 1 }], [{ id: 'canned_food', qty: 7 }], synthStock, inv).ok,
  'synthetic: 7 canned_food for serum must be rejected');
assert(!checkTrade([{ id: 'knox_serum', qty: 2 }], [{ id: 'canned_food', qty: 20 }], synthStock, inv).ok,
  'buying 2 serum when only 1 in stock must be rejected');
assert(!checkTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 99 }], synthStock, (id) => (id === 'canned_food' ? 5 : 0)).ok,
  'paying more than owned must be rejected');
assert(!checkTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'pistol', qty: 1 }], synthStock, () => 1).ok,
  'paying with a non-barter item (pistol) must be rejected');
assert(!checkTrade([], [{ id: 'canned_food', qty: 1 }], synthStock, inv).ok, 'empty buy must be rejected');
assert(!checkTrade([{ id: 'ammo9', qty: 1 }], [], synthStock, inv).ok, 'empty pay must be rejected');
// Đạn: 1 viên 30 điểm = 2 đồ hộp -> pass; 1 đồ hộp -> chênh 50% -> chặn.
assert(checkTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 2 }], synthStock, inv).ok,
  '1 ammo9 for 2 canned_food must pass');
assert(!checkTrade([{ id: 'ammo9', qty: 1 }], [{ id: 'canned_food', qty: 1 }], synthStock, inv).ok,
  '1 ammo9 for 1 canned_food must be rejected (50% short)');
// applyTrade trừ stock, giữ entry qty 0 (không roll lại trong ngày).
const after = applyTradeToStock(synthStock, [{ id: 'knox_serum', qty: 1 }]);
assert(after.find((e) => e.id === 'knox_serum').qty === 0, 'serum stock must drop to 0 after trade');
assert(after.find((e) => e.id === 'ammo9').qty === 10, 'untouched stock must stay');

// --- 6) save/load giữ stock + vị trí; save cũ -> mặc định ----------------
const saved = serializeTrader({ day: 9, spotIdx: 2, stock: [{ id: 'knox_serum', qty: 1 }, { id: 'ammo9', qty: 10 }] });
const loaded = deserializeTrader(saved);
assert(loaded.day === 9 && loaded.spotIdx === 2, 'save/load must keep day + spot');
assert(loaded.stock.length === 2 && loaded.stock[0].qty === 1 && loaded.stock[1].qty === 10, 'save/load must keep stock');
assert(JSON.stringify(serializeTrader(loaded)) === JSON.stringify(saved), 'serialize must round-trip');
assert(deserializeTrader(null).day === 0 && deserializeTrader(undefined).stock.length === 0, 'missing trader save must default to fresh');
assert(deserializeTrader({ day: 3, spotIdx: 99, stock: [] }).day === 0, 'bad spotIdx must default to fresh');
assert(deserializeTrader({ day: 3, spotIdx: 1, stock: [{ id: 'knox_serum', qty: 5 }] }).stock.length === 0,
  'stock over max (serum 5) must be dropped on load');

// --- 7) anchor giải đúng trên map thật ------------------------------------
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
const a0 = resolveTraderAnchor(fakeMap, 0);
assert(a0 && a0.x === 443.4 && a0.z === 274.5 && a0.label === 'Chợ Thái Hà', 'hoang_cau anchor must be Chợ Thái Hà POI');
const a1 = resolveTraderAnchor(fakeMap, 1);
assert(a1 && a1.x === -233.5 && a1.z === -750.2, 'pho_co anchor must be Chợ Đồng Xuân POI');
const a2 = resolveTraderAnchor(fakeMap, 2);
assert(a2 && (a2.x === -540 || a2.x === -480) && a2.z === -310 && (a2.x < -522.6 || a2.x > -496.9),
  `ga_hanoi anchor must be a road point outside the station bbox (got ${a2?.x},${a2?.z})`);
const a3 = resolveTraderAnchor(fakeMap, 3);
assert(a3 && a3.x === -17.9 && a3.z === 578.4, 'bach_mai anchor must be Trạm xăng dầu số 1 POI');
assert(resolveTraderAnchor({ pois: [], buildings: [], roads: [] }, 0) === null, 'empty map must resolve to null, not crash');
assert(resolveTraderAnchor(fakeMap, 99) === null, 'bad spotIdx must resolve to null');

// --- 8) wiring tĩnh: main3d + index.html + loot + save --------------------
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
assert(count(main, "from './trader3d'") >= 1, 'main3d must import trader3d');
assert(count(main, 'TRADER_ITEMS') >= 1 && main.includes('Object.assign(ITEMS, TRADER_ITEMS)'),
  'main3d must merge TRADER_ITEMS into ITEMS');
assert(main.includes('modalTrader'), 'main3d must reference modalTrader');
assert(main.includes('openTraderModal'), 'main3d must have openTraderModal');
assert(traderSrc.includes('serializeTrader(ctx.trader!.state())') && traderSrc.includes('deserializeTrader(data.trader)'),
  'save/load must carry the trader field');
assert(main.includes('ensureTraderForDay(trader, state.day)'), 'tick must call ensureTraderForDay');
// S6c1: trader prompt lives in the trader3d.ts entry now, not in main3d.
assert(traderSrc.includes('Giao dịch với'), 'prompt must offer trading with the trader');
// [E] step 0: trader phải đứng TRƯỚC recruit NPC.
// S4: order lives in the registry priorities — prompt and handler
// read the same table, so they cannot diverge.
// S6b: the npc entry lives in barter3d.ts — merge both tables.
// S6c1: the trader entry lives in trader3d.ts — merge it too.
const barter = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const regPairs = [
  ...main.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...traderSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
assert(pri('trader') === 0 && pri('npc') === 10 && pri('trader') < pri('npc'),
  '[E] registry must check the trader (0) BEFORE recruit NPC (10)');
assert(traderSrc.includes('export function registerTraderInteracts()') &&
  traderSrc.includes("id: 'trader', priority: 0") && main.includes('registerTraderInteracts();'),
  'S6c1: trader entry must live in trader3d.ts (registerTraderInteracts), called at boot in main3d.ts');
// --- S6c1: tryTraderInteract3D with a mock host ---------------------------
// Same pattern as S6b's mock-host tests in check_vehicles3d.mjs: a fake
// TraderInteractHost records the openTrader call, so the moved [E]
// logic runs without a browser.
{
  const anchor = { x: 10, z: 10, traderName: 'Chú Tư', label: 'Chợ Đồng Xuân' };
  const mkCtx = (host) => ({ px: 10, pz: 11, floor: 0, day: 1, gameMinutes: 480, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 0, trader: host });
  const state = { opened: 0 };
  const host = { anchor: () => anchor, openTrader: () => { state.opened++; } };
  assert(m.tryTraderInteract3D(mkCtx(host)) === true && state.opened === 1,
    'S6c1 tryTraderInteract3D: anchor in reach -> opens the trader modal');
  const far = { ...host, anchor: () => ({ ...anchor, x: 100, z: 100 }) };
  assert(m.tryTraderInteract3D(mkCtx(far)) === false && state.opened === 1,
    'S6c1 tryTraderInteract3D: anchor out of reach -> false, no modal');
  const noAnchor = { ...host, anchor: () => null };
  assert(m.tryTraderInteract3D(mkCtx(noAnchor)) === false,
    'S6c1 tryTraderInteract3D: no anchor (other zone) -> false');
  assert(m.tryTraderInteract3D(mkCtx(undefined)) === false,
    'S6c1 tryTraderInteract3D: no host -> false');
}
const html = readFileSync('index.html', 'utf8');
assert(html.includes('id="modal-trader"'), 'index.html must have modal-trader');
assert(html.includes('id="trader-sub"') && html.includes('id="trader-stock"') && html.includes('id="trader-pay"') && html.includes('id="trader-do"'),
  'trader modal needs sub + stock + pay + do elements');
const loot = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
assert(loot.includes("'cigarettes'"), 'loot3d must roll cigarettes so the barter good is obtainable');

// --- 9) loop9-trader-step2: refreshTraderVisual KHÔNG được cache kết quả null
// Bug thật live (probe 09:35–09:38, bundle main3d-Co8cd9uX.js): teleport
// Ga Hà Nội ngày 1 xong, traderAnchor vẫn null dù key=ga-hanoi:1:2 đã ghi.
// Cơ chế đã verify bằng code: loadZone gán state.zoneSlug TRƯỚC await
// fetch, currentMap SAU (main3d ~4700); animate() chạy mỗi frame trong cửa
// sổ fetch nên refresh chạy với zoneSlug mới + currentMap CŨ (hoang-cau,
// không có building 'Ga Hà Nội') -> resolveTraderAnchor trả null + key đã
// ghi trước khi resolve -> mọi refresh sau (cuối loadZone, explicit trong
// autotestGoTrader) early-return, anchor null vĩnh viễn tới khi đổi ngày /
// quận. Đây là BUG GAME (người chơi thật qua cổng cũng mất thương nhân
// ngày 1 — khớp kiểm mắt đợt 5), không phải lỗi test. Check này chạy đúng
// hàm thật trích từ main3d.ts qua 2 lần refresh: lần 1 map sai quận (null
// là đúng), lần 2 map đúng quận cùng key (anchor PHẢI hồi lại).
// Fail-on-old: FAIL trên code cũ (key ghi trước khi resolve).
{
  const fnStart = main.indexOf('function refreshTraderVisual()');
  const fnEnd = main.indexOf('\n}\n', fnStart);
  assert(fnStart >= 0 && fnEnd > fnStart, 'refreshTraderVisual must exist in main3d.ts');
  const fnJs = transformSync(main.slice(fnStart, fnEnd + 3), { loader: 'ts' }).code;
  // Key chỉ được ghi SAU khi resolve thành công (pin thứ tự bằng text).
  assert(main.indexOf('traderVisualKey = key', fnStart) > main.indexOf('resolveTraderAnchor(currentMap', fnStart),
    'traderVisualKey must only be stamped AFTER a successful resolveTraderAnchor (never cache a null anchor)');
  // Map sai quận: hoang-cau không có building 'Ga Hà Nội' -> resolve null.
  const wrongMap = { pois: [], buildings: [{ name: 'Chợ Thái Hà', poly: [[0, 0], [1, 0], [1, 1]] }], roads: [{ pts: [[0, 0]] }] };
  // Map đúng quận: Ga Hà Nội, tâm (5,5), đường gần nhất (5,20) -> anchor (5,20).
  const rightMap = { pois: [], buildings: [{ name: 'Ga Hà Nội', poly: [[0, 0], [10, 0], [10, 10], [0, 10]] }], roads: [{ pts: [[5, 20]] }] };
  const S = {
    trader: freshTrader3d(), traderVisualKey: '', traderAnchor: null,
    state: { day: 1, zoneSlug: 'ga-hanoi' }, currentMap: wrongMap,
    traderGroup: { visible: false, position: { set() {} } },
  };
  const runRefresh = new Function('S', 'ensureTraderForDay', 'resolveTraderAnchor', 'TRADER_SPOTS', `
    let trader = S.trader, traderVisualKey = S.traderVisualKey, traderAnchor = S.traderAnchor;
    const state = S.state; let currentMap = S.currentMap; const traderGroup = S.traderGroup;
    ${fnJs}
    return () => {
      currentMap = S.currentMap;
      refreshTraderVisual();
      S.trader = trader; S.traderVisualKey = traderVisualKey; S.traderAnchor = traderAnchor;
    };
  `)(S, ensureTraderForDay, resolveTraderAnchor, TRADER_SPOTS);
  runRefresh();
  assert(S.traderAnchor === null, 'refresh with wrong-zone map must leave anchor null (day-1 spot is ga-hanoi)');
  assert(S.traderGroup.visible === false, 'trader mesh must stay hidden while anchor is null');
  S.currentMap = rightMap;
  runRefresh();
  assert(S.traderAnchor !== null && S.traderAnchor.x === 5 && S.traderAnchor.z === 20,
    'refresh must recover the anchor once the right map arrives (same zone/day/spot — must NOT cache the null)');
  assert(S.traderGroup.visible === true, 'trader mesh must become visible once the anchor recovers');
  const recovered = S.traderAnchor;
  runRefresh();
  assert(S.traderAnchor === recovered, 'key-guard must still skip re-resolve once the anchor is set');
}

console.log(`check_trader3d.mjs: ${checks} checks passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
