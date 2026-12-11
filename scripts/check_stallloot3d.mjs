// Sạp hàng rong loot được (đợt 27 stallloot, modal TB-1):
// vị trí sạp đã có sẵn từ đợt 21 shopsigns (planShopFrontProps:
// stalls, cap 120/quận — chỉ trước quán ăn/tạp hóa) nhưng sạp vẫn
// chỉ trang trí (grep 'stall' trong loot3d / interact3d = 0). Việc
// này nối sạp vào luật loot chung: key container theo sạp
// (`zone:stall:<index>`) + entry [E] mới (priority 73, sau thùng
// rác 72) + tái dùng openContainerLoot với lootKind 'stall' (refill
// 7 ngày như tủ/cốp/thùng, cùng sổ save 'loot'). Bảng sạp kiểu
// Zomboid — đồ ăn thừa toàn item có sẵn, KHÔNG súng/katana/phụ tùng
// xe, KHÔNG hạt giống/giun, KHÔNG đồ Tết; cap riêng 15kg (chỉ chặn
// CẤT thêm). Sạp nằm trong batched mesh b2-streetprops nên entry
// tìm sạp gần nhất theo plan quận (cityResult.shopFrontProps),
// không thêm mesh (+0 draw call).
// Fail-on-old: FAILS on master 0d728abf (no stallloot3d.ts).
// Run: node scripts/check_stallloot3d.mjs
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

const out = join(tmpdir(), 'check-stallloot3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-stallloot3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const stallSrc = readFileSync('src/renderer3d/stallloot3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const cityMeshSrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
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
// Rnd luôn ~1: mọi hit() đều trượt — chỉ còn tối thiểu theo loại
// (sạp: r = 0.999 -> nhánh else -> rice_noodles).
const rnd999 = () => 0.999;

// --- 0. Tĩnh: module thuần, không mesh mới -------------------------------
check('stallloot3d: no three import', !/from\s+['"]three['"]/.test(stallSrc), 'imports three');
check('stallloot3d: no document usage', !/\bdocument\./.test(stallSrc), 'touches document');
check('stallloot3d: no window usage', !/\bwindow\./.test(stallSrc), 'touches window');
check('stallloot3d: no mesh creation (no THREE. / scene.add — +0 draw call)',
  !/THREE\./.test(stallSrc) && !/scene\.add/.test(stallSrc), '');
check('stallloot3d: entry KHÔNG vào band container/door (no tieBreak: property)',
  !/tieBreak\s*:/.test(stallSrc), 'has tieBreak property');
const findFn = sliceBetween(main3d, 'function findNearestStall', '\n}\n');
check('main3d findNearestStall: đọc sạp từ cityResult.shopFrontProps.stalls, không tạo mesh',
  findFn.includes('cityResult?.shopFrontProps.stalls') && !/THREE\./.test(findFn), '');
check('cityMesh: City3DBuildResult expose shopFrontProps (plan đầy đủ, không chỉ đếm)',
  cityMeshSrc.includes('shopFrontProps: ShopFrontProps;') && cityMeshSrc.includes('shopFrontProps: shopFront,'), '');
check('cityMesh: shopFrontProps KHÔNG đổi shopFront counts (tầng 2 cache so JSON counts)',
  cityMeshSrc.includes('stalls: shopFront.stalls.length,'), '');

// --- 1. Key + RNG gieo theo sạp ------------------------------------------
check("stallKeyForStall('hoang-cau', 3) = 'hoang-cau:stall:3'",
  m.stallKeyForStall('hoang-cau', 3) === 'hoang-cau:stall:3', m.stallKeyForStall('hoang-cau', 3));
check('key 2 quận không đụng nhau',
  m.stallKeyForStall('hoang-cau', 3) !== m.stallKeyForStall('pho-co', 3), '');
check('STALLLOOT_PRIORITY = 73 (sau thùng rác 72, trước trap 80)', m.STALLLOOT_PRIORITY === 73, String(m.STALLLOOT_PRIORITY));
check('STALLLOOT_REACH_M = 2.5', m.STALLLOOT_REACH_M === 2.5, String(m.STALLLOOT_REACH_M));
const draws = (key, day, n) => {
  const r = m.stallRngForKey(key, day);
  const out = [];
  for (let i = 0; i < n; i++) out.push(r());
  return out;
};
const dA = draws('hoang-cau:stall:0', 1, 10);
const dB = draws('hoang-cau:stall:0', 1, 10);
const dC = draws('hoang-cau:stall:1', 1, 10);
const dD = draws('hoang-cau:stall:0', 8, 10);
check('rng: cùng sạp + cùng ngày -> cùng dãy', JSON.stringify(dA) === JSON.stringify(dB), '');
check('rng: sạp khác -> dãy khác (mỗi sạp roll riêng)', JSON.stringify(dA) !== JSON.stringify(dC), '');
check('rng: cùng sạp khác ngày -> dãy khác (refill roll khác lần đầu)', JSON.stringify(dA) !== JSON.stringify(dD), '');
check('rng: giá trị trong [0, 1)', dA.every((v) => v >= 0 && v < 1), '');

// --- 2. Bảng loot sạp (Monte Carlo, 2000 lần) ----------------------------
// Tối thiểu: bánh mì 35% / đồ hộp 30% / phở khô 35%; roll thêm:
// bánh mì 30%, đồ hộp 35%, phở khô 25%, nước 45% -> bánh mì ~54,5%,
// đồ hộp ~54,5%, phở khô ~51%, nước ~45% lý thuyết.
const rate = (kind, id, n = 2000) => {
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (m.rollContainerLoot(kind, false, seededRnd(1000 + i), 1, 1, true, '', '').some((s) => s.id === id)) c++;
  }
  return c / n;
};
const inBand = (r, lo, hi) => r >= lo && r <= hi;
const rBread = rate('stall', 'bread');
const rCan = rate('stall', 'canned_food');
const rNoodles = rate('stall', 'rice_noodles');
const rWater = rate('stall', 'water_bottle');
check(`stall: bánh mì ~54,5% (got ${(rBread * 100).toFixed(1)}%)`, inBand(rBread, 0.47, 0.62), String(rBread));
check(`stall: đồ hộp ~54,5% (got ${(rCan * 100).toFixed(1)}%)`, inBand(rCan, 0.47, 0.62), String(rCan));
check(`stall: phở khô ~51% (got ${(rNoodles * 100).toFixed(1)}%)`, inBand(rNoodles, 0.44, 0.59), String(rNoodles));
check(`stall: nước ~45% (got ${(rWater * 100).toFixed(1)}%)`, inBand(rWater, 0.38, 0.52), String(rWater));
const rPistol = rate('stall', 'pistol');
const rShotgun = rate('stall', 'shotgun');
const rKatana = rate('stall', 'katana');
const rTire = rate('stall', 'car_tire');
const rPlug = rate('stall', 'spark_plug');
const rSeed = rate('stall', 'seed_cabbage');
const rWorm = rate('stall', 'worm');
check('stall: KHÔNG bao giờ roll súng lục / shotgun / katana / lốp / bugi / hạt giống / giun',
  rPistol === 0 && rShotgun === 0 && rKatana === 0 && rTire === 0 && rPlug === 0 && rSeed === 0 && rWorm === 0,
  `${rPistol}/${rShotgun}/${rKatana}/${rTire}/${rPlug}/${rSeed}/${rWorm}`);
// Roll với rnd 0.999: mọi hit() trượt — chỉ còn tối thiểu (rice_noodles).
const emptyRoll = m.rollContainerLoot('stall', false, rnd999, 1, 1, true, '', '');
check('stall roll rnd 0.999: tối thiểu 1 phở khô (không bao giờ trống)',
  emptyRoll.length === 1 && emptyRoll[0].id === 'rice_noodles', JSON.stringify(emptyRoll));
// Tết: sạp không phải tủ nhà dân nên không có bánh chưng.
const tetRoll = m.rollContainerLoot('stall', false, seededRnd(7), 1, 50, true, '', '');
check('stall ngày Tết (ngày 50): KHÔNG roll bánh chưng/mứt/lì xì',
  !tetRoll.some((s) => ['banh_chung', 'mut_tet', 'li_xi'].includes(s.id)), JSON.stringify(tetRoll));
// Cap riêng: sạp 15kg (to hơn thùng rác 10kg, nhỏ hơn cốp 30kg — chỉ
// chặn CẤT thêm, loot roll ra vẫn đọc được).
check("cap sạp = 15kg (CONTAINER_CAPACITY_KG['stall'])",
  m.CONTAINER_CAPACITY_KG.stall === 15 && m.containerCapacityKg('stall') === 15,
  String(m.CONTAINER_CAPACITY_KG.stall));

// --- 3. Chu trình refill 7 ngày với key sạp ------------------------------
{
  const contents = new Map();
  const days = new Map();
  const key = 'hoang-cau:stall:7';
  const fresh = m.openContainerLoot(contents, days, key, 'stall', false, 1, m.stallRngForKey(key, 1), true, '', '');
  check("mở mới sạp: outcome 'fresh' + có đồ", fresh.outcome === 'fresh' && fresh.items.length >= 1, `${fresh.outcome} ${fresh.items.length}`);
  m.stampContainerLooted(days, key, 1);
  contents.set(key, []);
  const waiting = m.openContainerLoot(contents, days, key, 'stall', false, 3, m.stallRngForKey(key, 3), true, '', '');
  check('ngày 3: waiting, trống, không roll lại', waiting.outcome === 'waiting' && waiting.items.length === 0 && waiting.daysLeft === 5, `${waiting.outcome} ${waiting.daysLeft}`);
  const refill = m.openContainerLoot(contents, days, key, 'stall', false, 8, m.stallRngForKey(key, 8), true, '', '');
  check("ngày 8 (đủ 7 ngày): refill + có đồ", refill.outcome === 'refill' && refill.items.length >= 1, `${refill.outcome} ${refill.items.length}`);
}

// --- 4. Registry [E]: priority 73 trống, wiring ---------------------------
const allSrc = readdirSync('src/renderer3d').filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(`src/renderer3d/${f}`, 'utf8')).join('\n');
const priLiterals = [...allSrc.matchAll(/priority:\s*(\d+)/g)].map((x) => Number(x[1]));
const pri73literal = priLiterals.filter((p) => p === 73).length;
check('priority 73 không bị entry nào khác dùng literal (chỉ stallloot qua const STALLLOOT_PRIORITY = 73)',
  pri73literal === 0 && /export const STALLLOOT_PRIORITY = 73/.test(stallSrc) && stallSrc.includes('priority: STALLLOOT_PRIORITY'), String(pri73literal));
check("entry 'stallloot': id + group 'placed' + radius 2.5",
  stallSrc.includes("id: 'stallloot'") && stallSrc.includes("group: 'placed'") && stallSrc.includes('radius: STALLLOOT_REACH_M'), '');
check('interact3d: InteractCtx có host stall', interactSrc.includes('stall?: StallInteractHost'), '');
check('main3d: registerStallInteracts() ngay sau registerTrashInteracts()',
  main3d.indexOf('registerStallInteracts();') > main3d.indexOf('registerTrashInteracts();') &&
  main3d.indexOf('registerStallInteracts();') < main3d.indexOf('registerTrapInteracts();'), '');
check('main3d: buildInteractCtx gắn stall host', main3d.includes('stall: stallHost,'), '');
check('main3d: stallHost mở modal lootKind stall + rng gieo theo sạp',
  main3d.includes("openLootModal(key, label, 'stall', undefined, undefined, undefined, stallRngForKey(key, state.day))"), '');
check('main3d: stallHost key theo zone + index sạp',
  main3d.includes('stallKey: (index) => stallKeyForStall(state.zoneSlug, index)'), '');

// --- 5. Wiring: check + autotest + README ----------------------------------
check('check_all đăng ký check_stallloot3d.mjs', checkAll.includes('check_stallloot3d.mjs'), 'not registered');
check('check_autotest3d liệt kê stallloot (test 138)', checkAutotest.includes("'stallloot'"), '');
check('autotest stallloot: AUTOTEST_NAMES có stallloot (membership, không pin thứ tự đuôi)', autoSrc.includes("  'stallloot',"), '');
check('autotest stallloot: dispatch có stallloot', autoSrc.includes('stallloot: () => this.autotestStallloot()'), '');
check('autotest stallloot: assert modal loot sạp + lấy 1 món + đánh dấu đã lục',
  autoSrc.includes('async autotestStallloot') && autoSrc.includes("lootKind !== 'stall'") && autoSrc.includes('lootedContainers.get(target.key)'), '');
{
  // Đợt 17 — nút Lấy của stack >= 2 mở popup chọn số lượng (dragqty)
  // thay vì lấy luôn: test phải bấm "Tất cả" trong popup thì stack
  // mới biến khỏi cache (lần đầu test này fail 4 -> 4 món vì Bánh mì
  // ×2 mở popup mà không ai bấm).
  const stallBody = sliceBetween(autoSrc, 'async autotestStallloot', 'async autotestInteriorloot');
  check('autotest stallloot: stack >= 2 thì bấm "Tất cả" trong popup #drag-qty (không thì cache không vơi)',
    stallBody.includes("document.getElementById('drag-qty')") && stallBody.includes("startsWith('Tất cả')"), '');
}
check('autotest stallloot: dùng stalls từ cityResult.shopFrontProps (không tính lại plan)',
  autoSrc.includes('h.cityResult.shopFrontProps.stalls'), '');
check('check_interact3d cập nhật danh sách register (có registerStallInteracts)',
  checkInteract.includes('registerStallInteracts();'), 'not updated');
check('README: có mục sạp hàng rong loot được', readme.includes('stallloot') && readme.includes('check_stallloot3d.mjs'), 'README not updated');

console.log(`\nstallloot3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
