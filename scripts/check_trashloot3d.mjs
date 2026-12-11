// Thùng rác đường phố loot được (đợt 25 trashloot, modal TB-1):
// vị trí thùng đã có sẵn từ đợt 21 shopsigns (planShopFrontProps:
// bins, cap 60/quận) nhưng thùng vẫn chỉ trang trí (grep 'trash'
// trong loot3d / interact3d = 0). Việc này nối thùng rác vào luật
// loot chung: key container theo thùng (`zone:trash:<index>`) +
// entry [E] mới (priority 72, sau cốp 71) + tái dùng
// openContainerLoot với lootKind 'trash' (refill 7 ngày như tủ/cốp,
// cùng sổ save 'loot'). Bảng rác kiểu Zomboid — đồ bỏ đi, KHÔNG
// súng/katana/phụ tùng xe, KHÔNG đồ Tết; cap riêng 10kg (chỉ chặn
// CẤT thêm). Thùng nằm trong batched mesh b2-streetprops nên entry
// tìm thùng gần nhất theo plan quận (cityResult.shopFrontProps),
// không thêm mesh (+0 draw call).
// Fail-on-old: FAILS on master 99adb202 (no trashloot3d.ts).
// Run: node scripts/check_trashloot3d.mjs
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

const out = join(tmpdir(), 'check-trashloot3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-trashloot3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const trashSrc = readFileSync('src/renderer3d/trashloot3d.ts', 'utf8');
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
// (thùng rác: r = 0.999 -> nhánh else -> canned_food).
const rnd999 = () => 0.999;

// --- 0. Tĩnh: module thuần, không mesh mới -------------------------------
check('trashloot3d: no three import', !/from\s+['"]three['"]/.test(trashSrc), 'imports three');
check('trashloot3d: no document usage', !/\bdocument\./.test(trashSrc), 'touches document');
check('trashloot3d: no window usage', !/\bwindow\./.test(trashSrc), 'touches window');
check('trashloot3d: no mesh creation (no THREE. / scene.add — +0 draw call)',
  !/THREE\./.test(trashSrc) && !/scene\.add/.test(trashSrc), '');
check('trashloot3d: entry KHÔNG vào band container/door (no tieBreak: property)',
  !/tieBreak\s*:/.test(trashSrc), 'has tieBreak property');
const findFn = sliceBetween(main3d, 'function findNearestTrashBin', '\n}\n');
check('main3d findNearestTrashBin: đọc thùng từ cityResult.shopFrontProps.bins, không tạo mesh',
  findFn.includes('cityResult?.shopFrontProps.bins') && !/THREE\./.test(findFn), '');
check('cityMesh: City3DBuildResult expose shopFrontProps (plan đầy đủ, không chỉ đếm)',
  cityMeshSrc.includes('shopFrontProps: ShopFrontProps;') && cityMeshSrc.includes('shopFrontProps: shopFront,'), '');
check('cityMesh: shopFrontProps KHÔNG đổi shopFront counts (tầng 2 cache so JSON counts)',
  cityMeshSrc.includes('bins: shopFront.bins.length,'), '');

// --- 1. Key + RNG gieo theo thùng ----------------------------------------
check("trashKeyForBin('hoang-cau', 3) = 'hoang-cau:trash:3'",
  m.trashKeyForBin('hoang-cau', 3) === 'hoang-cau:trash:3', m.trashKeyForBin('hoang-cau', 3));
check('key 2 quận không đụng nhau',
  m.trashKeyForBin('hoang-cau', 3) !== m.trashKeyForBin('pho-co', 3), '');
check('TRASHLOOT_PRIORITY = 72 (sau cốp 71, trước trap 80)', m.TRASHLOOT_PRIORITY === 72, String(m.TRASHLOOT_PRIORITY));
check('TRASHLOOT_REACH_M = 2.5', m.TRASHLOOT_REACH_M === 2.5, String(m.TRASHLOOT_REACH_M));
const draws = (key, day, n) => {
  const r = m.trashRngForKey(key, day);
  const out = [];
  for (let i = 0; i < n; i++) out.push(r());
  return out;
};
const dA = draws('hoang-cau:trash:0', 1, 10);
const dB = draws('hoang-cau:trash:0', 1, 10);
const dC = draws('hoang-cau:trash:1', 1, 10);
const dD = draws('hoang-cau:trash:0', 8, 10);
check('rng: cùng thùng + cùng ngày -> cùng dãy', JSON.stringify(dA) === JSON.stringify(dB), '');
check('rng: thùng khác -> dãy khác (mỗi thùng roll riêng)', JSON.stringify(dA) !== JSON.stringify(dC), '');
check('rng: cùng thùng khác ngày -> dãy khác (refill roll khác lần đầu)', JSON.stringify(dA) !== JSON.stringify(dD), '');
check('rng: giá trị trong [0, 1)', dA.every((v) => v >= 0 && v < 1), '');

// --- 2. Bảng loot rác (Monte Carlo, 2000 lần) ----------------------------
// Tối thiểu: vải vụn 40% / báo 30% / đồ hộp 30%; roll thêm: vải 40%,
// báo 28%, đồ hộp 25% -> vải ~64%, báo ~50%, đồ hộp ~47,5% lý thuyết.
const rate = (kind, id, n = 2000) => {
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (m.rollContainerLoot(kind, false, seededRnd(1000 + i), 1, 1, true, '', '').some((s) => s.id === id)) c++;
  }
  return c / n;
};
const inBand = (r, lo, hi) => r >= lo && r <= hi;
const rCloth = rate('trash', 'cloth');
const rNews = rate('trash', 'newspaper');
const rCan = rate('trash', 'canned_food');
check(`trash: vải vụn ~64% (got ${(rCloth * 100).toFixed(1)}%)`, inBand(rCloth, 0.57, 0.71), String(rCloth));
check(`trash: báo ~50% (got ${(rNews * 100).toFixed(1)}%)`, inBand(rNews, 0.43, 0.57), String(rNews));
check(`trash: đồ hộp ~47,5% (got ${(rCan * 100).toFixed(1)}%)`, inBand(rCan, 0.41, 0.54), String(rCan));
const rPistol = rate('trash', 'pistol');
const rShotgun = rate('trash', 'shotgun');
const rKatana = rate('trash', 'katana');
const rTire = rate('trash', 'car_tire');
const rPlug = rate('trash', 'spark_plug');
check('trash: KHÔNG bao giờ roll súng lục / shotgun / katana / lốp / bugi',
  rPistol === 0 && rShotgun === 0 && rKatana === 0 && rTire === 0 && rPlug === 0,
  `${rPistol}/${rShotgun}/${rKatana}/${rTire}/${rPlug}`);
// Roll với rnd 0.999: mọi hit() trượt — chỉ còn tối thiểu (canned_food).
const emptyRoll = m.rollContainerLoot('trash', false, rnd999, 1, 1, true, '', '');
check('trash roll rnd 0.999: tối thiểu 1 đồ hộp (không bao giờ trống)',
  emptyRoll.length === 1 && emptyRoll[0].id === 'canned_food', JSON.stringify(emptyRoll));
// Tết: thùng rác không phải tủ nhà dân nên không có bánh chưng.
const tetRoll = m.rollContainerLoot('trash', false, seededRnd(7), 1, 50, true, '', '');
check('trash ngày Tết (ngày 50): KHÔNG roll bánh chưng/mứt/lì xì',
  !tetRoll.some((s) => ['banh_chung', 'mut_tet', 'li_xi'].includes(s.id)), JSON.stringify(tetRoll));
// Cap riêng: thùng nhỏ 10kg (chỉ chặn CẤT thêm, loot roll ra vẫn đọc được).
check("cap thùng rác = 10kg (CONTAINER_CAPACITY_KG['trash'])",
  m.CONTAINER_CAPACITY_KG.trash === 10 && m.containerCapacityKg('trash') === 10,
  String(m.CONTAINER_CAPACITY_KG.trash));

// --- 3. Chu trình refill 7 ngày với key thùng ----------------------------
{
  const contents = new Map();
  const days = new Map();
  const key = 'hoang-cau:trash:7';
  const fresh = m.openContainerLoot(contents, days, key, 'trash', false, 1, m.trashRngForKey(key, 1), true, '', '');
  check("mở mới thùng: outcome 'fresh' + có đồ", fresh.outcome === 'fresh' && fresh.items.length >= 1, `${fresh.outcome} ${fresh.items.length}`);
  m.stampContainerLooted(days, key, 1);
  contents.set(key, []);
  const waiting = m.openContainerLoot(contents, days, key, 'trash', false, 3, m.trashRngForKey(key, 3), true, '', '');
  check('ngày 3: waiting, trống, không roll lại', waiting.outcome === 'waiting' && waiting.items.length === 0 && waiting.daysLeft === 5, `${waiting.outcome} ${waiting.daysLeft}`);
  const refill = m.openContainerLoot(contents, days, key, 'trash', false, 8, m.trashRngForKey(key, 8), true, '', '');
  check("ngày 8 (đủ 7 ngày): refill + có đồ", refill.outcome === 'refill' && refill.items.length >= 1, `${refill.outcome} ${refill.items.length}`);
}

// --- 4. Registry [E]: priority 72 trống, wiring ---------------------------
const allSrc = readdirSync('src/renderer3d').filter((f) => f.endsWith('.ts'))
  .map((f) => readFileSync(`src/renderer3d/${f}`, 'utf8')).join('\n');
const priLiterals = [...allSrc.matchAll(/priority:\s*(\d+)/g)].map((x) => Number(x[1]));
const pri72literal = priLiterals.filter((p) => p === 72).length;
check('priority 72 không bị entry nào khác dùng literal (chỉ trashloot qua const TRASHLOOT_PRIORITY = 72)',
  pri72literal === 0 && /export const TRASHLOOT_PRIORITY = 72/.test(trashSrc) && trashSrc.includes('priority: TRASHLOOT_PRIORITY'), String(pri72literal));
check("entry 'trashloot': id + group 'placed' + radius 2.5",
  trashSrc.includes("id: 'trashloot'") && trashSrc.includes("group: 'placed'") && trashSrc.includes('radius: TRASHLOOT_REACH_M'), '');
check('interact3d: InteractCtx có host trash', interactSrc.includes('trash?: TrashInteractHost'), '');
check('main3d: registerTrashInteracts() ngay sau registerTrunkInteracts()',
  main3d.indexOf('registerTrashInteracts();') > main3d.indexOf('registerTrunkInteracts();') &&
  main3d.indexOf('registerTrashInteracts();') < main3d.indexOf('registerTrapInteracts();'), '');
check('main3d: buildInteractCtx gắn trash host', main3d.includes('trash: trashHost,'), '');
check('main3d: trashHost mở modal lootKind trash + rng gieo theo thùng',
  main3d.includes("openLootModal(key, label, 'trash', undefined, undefined, undefined, trashRngForKey(key, state.day))"), '');
check('main3d: trashHost key theo zone + index thùng',
  main3d.includes('trashKey: (index) => trashKeyForBin(state.zoneSlug, index)'), '');

// --- 5. Wiring: check + autotest + README ----------------------------------
check('check_all đăng ký check_trashloot3d.mjs', checkAll.includes('check_trashloot3d.mjs'), 'not registered');
check('check_autotest3d liệt kê trashloot (test 130)', checkAutotest.includes("'trashloot'"), '');
check('autotest trashloot: AUTOTEST_NAMES có trashloot (membership, không pin thứ tự đuôi)', autoSrc.includes("  'trashloot',"), '');
check('autotest trashloot: dispatch có trashloot', autoSrc.includes('trashloot: () => this.autotestTrashloot()'), '');
check('autotest trashloot: assert modal loot thùng + lấy 1 món + đánh dấu đã lục',
  autoSrc.includes('async autotestTrashloot') && autoSrc.includes("lootKind !== 'trash'") && autoSrc.includes('lootedContainers.get(target.key)'), '');
{
  // Đợt 28 — nút Lấy của stack >= 2 mở popup chọn số lượng (dragqty)
  // thay vì lấy luôn: test phải bấm "Tất cả" trong popup thì stack
  // mới biến khỏi cache (flake ~30%/lượt: stack đầu lên ×2 do push
  // gộp trùng id — đúng lỗi stallloot gặp lần đầu ở đợt 27).
  const trashBody = sliceBetween(autoSrc, 'async autotestTrashloot', 'async autotestStallloot');
  check('autotest trashloot: stack >= 2 thì bấm "Tất cả" trong popup #drag-qty (không thì cache không vơi)',
    trashBody.includes("document.getElementById('drag-qty')") && trashBody.includes("startsWith('Tất cả')"), '');
}
check('autotest trashloot: dùng bins từ cityResult.shopFrontProps (không tính lại plan)',
  autoSrc.includes('h.cityResult.shopFrontProps.bins'), '');
check('check_interact3d cập nhật danh sách register (có registerTrashInteracts)',
  checkInteract.includes('registerTrashInteracts();'), 'not updated');
check('README: có mục thùng rác đường phố loot được', readme.includes('trashloot') && readme.includes('check_trashloot3d.mjs'), 'README not updated');

console.log(`\ntrashloot3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
