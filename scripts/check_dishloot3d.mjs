// check_dishloot3d.mjs — đợt 26 việc 4/4: bát đĩa + đèn bàn loot được
// (hoàn thiện 5/5 loại đồ nhỏ trong nhà).
// - Trước: dishes + lamp CHỈ trang trí — catalog 3D không có bát/đĩa/
//   bóng đèn gia dụng, `propItemId`/`propPromptLabel` trả null cho
//   cả 2 loại, `INTERIOR_PROP_DECOR_ONLY_KINDS = ['dishes', 'lamp']`
//   (đợt 23). 40% roll loại đồ nhỏ (dishes 20% + lamp 20%) không lấy
//   được.
// - Sau: port `bulb` 1 dòng từ catalog 2D cũ (items.ts:346, GĐ14
//   electrical — Bóng đèn, 0,1kg; kind 'misc' của 2D không có trong
//   ItemDef 3D nên dùng 'mat') + thêm mới `bowl`/`plate` (Bát/Đĩa,
//   0,2kg, 'mat'). Bảng kind→item: dishes roll 50/50 bowl/plate,
//   lamp -> 'bulb'; prompt '🍽️ [E] Lấy bát đĩa' / '💡 [E] Lấy bóng
//   đèn'; 5/5 loại loot được qua entry `interiorprop` sẵn có
//   (priority 47, band "gần nhất thắng" — không tạo entry mới, không
//   đổi priority, không đổi reach). Catalog 204 -> 205 món (README +
//   pin đếm cập nhật theo).
// - Fail-on-old (node tĩnh, không Playwright — feature mới): check này
//   đỏ trên master e5dd1a34 (không có bulb/bowl/plate trong catalog,
//   propItemId dishes/lamp trả null).
// Test 137 (dự kiến — merge agent xếp sau promptbag).
// Run: node scripts/check_dishloot3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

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

const out = join(tmpdir(), 'check-dishloot3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-interiorloot3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/interiorloot3d.ts', 'utf8');
const checkInteriorloot = readFileSync('scripts/check_interiorloot3d.mjs', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');

// --- 1. Catalog: 3 item mới tồn tại (chỉ pin sự tồn tại của mình) -------
check("catalog có 'bulb' (Bóng đèn, 0,1kg, port từ items.ts:346)",
  main3d.includes("bulb: { id: 'bulb', name: '💡 Bóng đèn', weight: 0.1, kind: 'mat'"), '');
check("catalog có 'bowl' (Bát, 0,2kg)",
  main3d.includes("bowl: { id: 'bowl', name: '🥣 Bát', weight: 0.2, kind: 'mat'"), '');
check("catalog có 'plate' (Đĩa, 0,2kg)",
  main3d.includes("plate: { id: 'plate', name: '🍽️ Đĩa', weight: 0.2, kind: 'mat'"), '');

// --- 2. Bảng kind→item: dishes/lamp giờ loot được -------------------------
check("dishes rnd 0.2 -> 'bowl'",
  m.propItemId('dishes', () => 0.2) === 'bowl', String(m.propItemId('dishes', () => 0.2)));
check("dishes rnd 0.8 -> 'plate'",
  m.propItemId('dishes', () => 0.8) === 'plate', String(m.propItemId('dishes', () => 0.8)));
check("lamp -> 'bulb'",
  m.propItemId('lamp', () => 0.5) === 'bulb', String(m.propItemId('lamp', () => 0.5)));
check("prompt dishes: '🍽️ [E] Lấy bát đĩa'",
  m.propPromptLabel('dishes') === '🍽️ [E] Lấy bát đĩa', String(m.propPromptLabel('dishes')));
check("prompt lamp: '💡 [E] Lấy bóng đèn'",
  m.propPromptLabel('lamp') === '💡 [E] Lấy bóng đèn', String(m.propPromptLabel('lamp')));
check('isLootablePropKind: 5/5 loại loot được',
  m.isLootablePropKind('books') && m.isLootablePropKind('plant') && m.isLootablePropKind('mug')
  && m.isLootablePropKind('dishes') && m.isLootablePropKind('lamp'), '');
check('DECOR_ONLY rỗng (không còn loại nào chỉ trang trí)',
  m.INTERIOR_PROP_DECOR_ONLY_KINDS.length === 0, String(m.INTERIOR_PROP_DECOR_ONLY_KINDS));
check('LOOTABLE gồm đủ 5 loại',
  ['books', 'plant', 'mug', 'dishes', 'lamp'].every((k) => m.INTERIOR_PROP_LOOTABLE_KINDS.includes(k)), String(m.INTERIOR_PROP_LOOTABLE_KINDS));
// Monte Carlo: dishes ~50/50 bát/đĩa.
{
  let bowl = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) {
    if (m.propItemId('dishes', m.propRngForKey(`mc:dishes:${i}`)) === 'bowl') bowl++;
  }
  const r = bowl / N;
  check(`dishes: ~50% bát (got ${(r * 100).toFixed(1)}%)`, r >= 0.45 && r <= 0.55, String(r));
}

// --- 3. Pin cũ đã lật theo thiết kế mới ------------------------------------
check('pin cũ đã lật: check_interiorloot3d không còn pin dishes/lamp -> null',
  !checkInteriorloot.includes("propItemId('dishes', () => 0.5) === null")
  && !checkInteriorloot.includes("propItemId('lamp', () => 0.5) === null"), '');
check('header interiorloot3d ghi 5/5 loại loot được',
  lootSrc.includes('5/5 loại loot được'), '');

// --- 4. Wiring autotest (chỉ pin sự tồn tại của mình) -----------------------
check("EXPECTED_AUTOTESTS có 'dishloot'",
  checkAutotest.includes("'dishloot'"), '');
check("AUTOTEST_NAMES có 'dishloot'",
  autoSrc.includes("'dishloot'"), '');
check("dispatch có dishloot -> autotestDishloot",
  autoSrc.includes('dishloot: () => this.autotestDishloot()'), '');

// --- 5. Đăng ký check_all (header tự nhất quán, không pin số cứng) --------
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checkCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
const headerMatch = checkAll.match(/— (\d+) script,/);
check('check_all: đăng ký check_dishloot3d.mjs sau check_nightzombie3d.mjs',
  checkAll.includes('check_dishloot3d.mjs')
  && checkAll.indexOf('check_dishloot3d.mjs') > checkAll.indexOf('check_nightzombie3d.mjs'), '');
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerMatch !== null && Number(headerMatch[1]) === checkCount, `header ${headerMatch?.[1]} vs CHECKS ${checkCount}`);

console.log(`\ndishloot3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
