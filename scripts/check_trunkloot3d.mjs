// Loot cốp xe đỗ (đợt 22 trunkloot, TB-1): xe đỗ đã có bảng loot cốp
// (loot3d 'trunk': lốp 15%, ắc-quy 10%, bugi 12%, má phanh 8%, bóng
// đèn 10%; cap 30kg) + modal loot — nhưng xe đỗ chỉ trang trí
// (streetprops3d.ts:100-102). Việc này nối xe đỗ vào luật loot
// chung: key container theo xe (`zone:trunk:<index>`) + entry [E]
// mới (priority 71, sau vehicle 70) + tái dùng openContainerLoot
// với lootKind 'trunk' (refill 7 ngày như tủ, cùng sổ save 'loot').
// Xe đỗ nằm trong batched mesh b2-streetprops nên entry tìm xe gần
// nhất theo khoảng cách, không thêm mesh (+0 draw call); chỉ loot,
// không lái.
// Fail-on-old: FAILS on master 67d4a6cf (no trunkloot3d.ts).
// Run: node scripts/check_trunkloot3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync, readdirSync } from 'node:fs';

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

const out = join(tmpdir(), 'check-trunkloot3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-trunkloot3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const trunkSrc = readFileSync('src/renderer3d/trunkloot3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkInteract = readFileSync('scripts/check_interact3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};
// Mulberry32 có seed — dùng cho Monte Carlo (LCG 1103515245 với seed
// liên tiếp bị tương quan, làm bugi lệch 21% thay vì ~15,5% lý thuyết).
const seededRnd = (seed) => {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
// Rnd luôn ~1: mọi hit() đều trượt — chỉ còn safety net (cloth).
const rnd999 = () => 0.999;

// --- 0. Tĩnh: module thuần, không mesh mới -------------------------------
check('trunkloot3d: no three import', !/from\s+['"]three['"]/.test(trunkSrc), 'imports three');
check('trunkloot3d: no document usage', !/\bdocument\./.test(trunkSrc), 'touches document');
check('trunkloot3d: no window usage', !/\bwindow\./.test(trunkSrc), 'touches window');
check('trunkloot3d: no mesh creation (no THREE. / scene.add — +0 draw call)',
  !/THREE\./.test(trunkSrc) && !/scene\.add/.test(trunkSrc), '');
check('trunkloot3d: entry KHÔNG vào band container/door (no tieBreak: property)',
  !/tieBreak\s*:/.test(trunkSrc), 'has tieBreak property');
const findFn = sliceBetween(main3d, 'function findNearestParkedCar', '\n}\n');
check('main3d findNearestParkedCar: đọc xe từ cityResult.street.parkedCars, không tạo mesh',
  findFn.includes('cityResult?.street.parkedCars') && !/THREE\./.test(findFn), '');

// --- 1. Key + RNG gieo theo xe -------------------------------------------
check("trunkKeyForCar('hoang-cau', 3) = 'hoang-cau:trunk:3'",
  m.trunkKeyForCar('hoang-cau', 3) === 'hoang-cau:trunk:3', m.trunkKeyForCar('hoang-cau', 3));
check("key 2 quận không đụng nhau",
  m.trunkKeyForCar('hoang-cau', 3) !== m.trunkKeyForCar('pho-co', 3), '');
check('TRUNKLOOT_PRIORITY = 71 (sau vehicle 70, trước trap 80)', m.TRUNKLOOT_PRIORITY === 71, String(m.TRUNKLOOT_PRIORITY));
check('TRUNKLOOT_REACH_M = 3.0', m.TRUNKLOOT_REACH_M === 3.0, String(m.TRUNKLOOT_REACH_M));
const draws = (key, day, n) => {
  const r = m.trunkRngForKey(key, day);
  const out = [];
  for (let i = 0; i < n; i++) out.push(r());
  return out;
};
const dA = draws('hoang-cau:trunk:0', 1, 10);
const dB = draws('hoang-cau:trunk:0', 1, 10);
const dC = draws('hoang-cau:trunk:1', 1, 10);
const dD = draws('hoang-cau:trunk:0', 8, 10);
check('rng: cùng xe + cùng ngày -> cùng dãy', JSON.stringify(dA) === JSON.stringify(dB), '');
check('rng: xe khác -> dãy khác (mỗi xe roll riêng)', JSON.stringify(dA) !== JSON.stringify(dC), '');
check('rng: cùng xe khác ngày -> dãy khác (refill roll khác lần đầu)', JSON.stringify(dA) !== JSON.stringify(dD), '');
check('rng: giá trị trong [0, 1)', dA.every((v) => v >= 0 && v < 1), '');

// --- 2. Bảng loot cốp (Monte Carlo, 2000 lần) ----------------------------
const TRUNK_IDS = ['car_tire', 'car_battery', 'spark_plug', 'brake_pads', 'headlight_bulb'];
const rate = (kind, id, n = 2000) => {
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (m.rollContainerLoot(kind, false, seededRnd(1000 + i), 1, 1, true, '', '').some((s) => s.id === id)) c++;
  }
  return c / n;
};
const inBand = (r, lo, hi) => r >= lo && r <= hi;
const rTire = rate('trunk', 'car_tire');
const rBatt = rate('trunk', 'car_battery');
const rPlug = rate('trunk', 'spark_plug');
const rPads = rate('trunk', 'brake_pads');
const rBulb = rate('trunk', 'headlight_bulb');
check(`trunk: lốp dự phòng ~15% (got ${(rTire * 100).toFixed(1)}%)`, inBand(rTire, 0.11, 0.19), String(rTire));
check(`trunk: ắc-quy ~10% (got ${(rBatt * 100).toFixed(1)}%)`, inBand(rBatt, 0.07, 0.13), String(rBatt));
// Bugi 12% nhánh cốp + 4% bảng chung -> ~15,5% lý thuyết.
check(`trunk: bugi ~15,5% (got ${(rPlug * 100).toFixed(1)}%)`, inBand(rPlug, 0.12, 0.19), String(rPlug));
check(`trunk: má phanh ~8% (got ${(rPads * 100).toFixed(1)}%)`, inBand(rPads, 0.05, 0.11), String(rPads));
// Bóng đèn 10% nhánh cốp + 3% bảng chung -> ~12,7% lý thuyết.
check(`trunk: bóng đèn ~12,7% (got ${(rBulb * 100).toFixed(1)}%)`, inBand(rBulb, 0.09, 0.16), String(rBulb));
const rShelfTire = rate('shelf', 'car_tire');
const rShelfBatt = rate('shelf', 'car_battery');
const rShelfPads = rate('shelf', 'brake_pads');
check('shelf: KHÔNG roll lốp/ắc-quy/má phanh (chỉ cốp mới có)',
  rShelfTire === 0 && rShelfBatt === 0 && rShelfPads === 0, `${rShelfTire}/${rShelfBatt}/${rShelfPads}`);
const rShelfPlug = rate('shelf', 'spark_plug');
const rShelfBulb = rate('shelf', 'headlight_bulb');
check(`shelf: bugi vẫn roll qua bảng chung ~4% (got ${(rShelfPlug * 100).toFixed(1)}%)`, inBand(rShelfPlug, 0.02, 0.06), String(rShelfPlug));
check(`shelf: bóng đèn vẫn roll qua bảng chung ~3% (got ${(rShelfBulb * 100).toFixed(1)}%)`, inBand(rShelfBulb, 0.01, 0.05), String(rShelfBulb));
// Roll với rnd 0.999: mọi hit() trượt — chỉ còn safety net (cloth).
const emptyRoll = m.rollContainerLoot('trunk', false, rnd999, 1, 1, true, '', '');
check('trunk roll rnd 0.999: safety net cloth (không bao giờ trống)',
  emptyRoll.length === 1 && emptyRoll[0].id === 'cloth', JSON.stringify(emptyRoll));

// --- 3. Chu trình refill 7 ngày với key cốp ------------------------------
{
  const contents = new Map();
  const days = new Map();
  const key = 'hoang-cau:trunk:7';
  const fresh = m.openContainerLoot(contents, days, key, 'trunk', false, 1, m.trunkRngForKey(key, 1), true, '', '');
  check("mở mới cốp: outcome 'fresh' + có đồ", fresh.outcome === 'fresh' && fresh.items.length >= 1, `${fresh.outcome} ${fresh.items.length}`);
  m.stampContainerLooted(days, key, 1);
  contents.set(key, []);
  const waiting = m.openContainerLoot(contents, days, key, 'trunk', false, 3, m.trunkRngForKey(key, 3), true, '', '');
  check('ngày 3: waiting, trống, không roll lại', waiting.outcome === 'waiting' && waiting.items.length === 0 && waiting.daysLeft === 5, `${waiting.outcome} ${waiting.daysLeft}`);
  const refill = m.openContainerLoot(contents, days, key, 'trunk', false, 8, m.trunkRngForKey(key, 8), true, '', '');
  check("ngày 8 (đủ 7 ngày): refill + có đồ", refill.outcome === 'refill' && refill.items.length >= 1, `${refill.outcome} ${refill.items.length}`);
}

// --- 4. Registry [E]: priority 71 trống, wiring ---------------------------
const allSrc = readdirSync('src/renderer3d').filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(`src/renderer3d/${f}`, 'utf8')).join('\n');
const priLiterals = [...allSrc.matchAll(/priority:\s*(\d+)/g)].map((x) => Number(x[1]));
const pri71literal = priLiterals.filter((p) => p === 71).length;
check('priority 71 không bị entry nào khác dùng literal (chỉ trunkloot qua const TRUNKLOOT_PRIORITY = 71)',
  pri71literal === 0 && /export const TRUNKLOOT_PRIORITY = 71/.test(trunkSrc) && trunkSrc.includes('priority: TRUNKLOOT_PRIORITY'), String(pri71literal));
check("entry 'trunkloot': id + group 'placed' + radius 3.0",
  trunkSrc.includes("id: 'trunkloot'") && trunkSrc.includes("group: 'placed'") && trunkSrc.includes('radius: TRUNKLOOT_REACH_M'), '');
check('interact3d: InteractCtx có host trunk', interactSrc.includes('trunk?: TrunkInteractHost'), '');
check('main3d: registerTrunkInteracts() ngay sau registerVehicleInteracts()',
  main3d.indexOf('registerTrunkInteracts();') > main3d.indexOf('registerVehicleInteracts();') &&
  main3d.indexOf('registerTrunkInteracts();') < main3d.indexOf('registerTrapInteracts();'), '');
check('main3d: buildInteractCtx gắn trunk host', main3d.includes('trunk: trunkHost,'), '');
check('main3d: trunkHost mở modal lootKind trunk + rng gieo theo xe',
  main3d.includes("openLootModal(key, label, 'trunk', undefined, undefined, undefined, trunkRngForKey(key, state.day))"), '');
check('main3d: openLootModal nhận tham số rnd (mặc định Math.random)',
  main3d.includes('presetLoot?: InvStack[], rnd: () => number = Math.random'), '');
check('main3d: openLootModal truyền rnd vào openContainerLoot',
  main3d.includes('state.day, rnd, gridOn(powerGrid'), '');

// --- 5. Wiring: check + autotest + README ----------------------------------
check('check_all đăng ký check_trunkloot3d.mjs', checkAll.includes('check_trunkloot3d.mjs'), 'not registered');
check('check_autotest3d liệt kê trunkloot (test 120)', checkAutotest.includes("'trunkloot'"), '');
check('autotest trunkloot: AUTOTEST_NAMES có trunkloot (membership, không pin thứ tự đuôi)', autoSrc.includes("  'trunkloot',"), '');
check('autotest trunkloot: dispatch có trunkloot', autoSrc.includes('trunkloot: () => this.autotestTrunkloot()'), '');
check('autotest trunkloot: assert modal loot cốp + lấy 1 món + đánh dấu đã lục',
  autoSrc.includes('async autotestTrunkloot') && autoSrc.includes("lootKind !== 'trunk'") && autoSrc.includes('lootedContainers.get(target.key)'), '');
{
  // Đợt 28 — nút Lấy của stack >= 2 mở popup chọn số lượng (dragqty)
  // thay vì lấy luôn: test phải bấm "Tất cả" trong popup thì stack
  // mới biến khỏi cache (cùng họ với thùng rác, tỉ lệ thấp ~3%/lượt
  // nhưng cùng pattern — đúng lỗi stallloot gặp lần đầu ở đợt 27).
  const trunkBody = sliceBetween(autoSrc, 'async autotestTrunkloot', 'async autotestTrashloot');
  check('autotest trunkloot: stack >= 2 thì bấm "Tất cả" trong popup #drag-qty (không thì cache không vơi)',
    trunkBody.includes("document.getElementById('drag-qty')") && trunkBody.includes("startsWith('Tất cả')"), '');
}
check('check_interact3d cập nhật danh sách register (có registerTrunkInteracts)',
  checkInteract.includes('registerTrunkInteracts();'), 'not updated');
check('README: có mục loot cốp xe đỗ', readme.includes('trunkloot') && readme.includes('check_trunkloot3d.mjs'), 'README not updated');

console.log(`\ntrunkloot3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
