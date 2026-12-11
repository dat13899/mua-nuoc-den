// Sort trong modal loot [E] kiểu Project Zomboid (UI đợt 10): dropdown
// Sắp xếp cùng 4 lựa chọn như 2 pane [I] (Thứ tự nhặt / Tên A–Z /
// Nặng nhất / Loại), dùng chung lựa chọn sort của pane loot
// (`invSort.loot`) nên đổi ở [E] thì [I] cũng đổi theo; sort chỉ đổi
// cách hiển thị, idx gốc giữ nguyên để Lấy đúng món, thứ tự cache tủ
// không đổi; đổi tab lọc vẫn giữ sort. Không đổi tìm kiếm/tab lọc/
// tổng cân, không bump save v5.
// Fail-on-old: FAILS on master 767fb47 (no #loot-sort).
// Run: node scripts/check_lootsort3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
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

const out = join(tmpdir(), 'check-lootsort3d-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-invpolish3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const lootModal = section(main3d, 'function renderLootModal', '// --- NPC Barter');
const lootSortFn = section(main3d, 'function renderLootSort', '/** Tab lọc nhóm');
const lootTabsFn = section(main3d, 'function renderLootTabs', '/** Tab lọc theo loại');

// --- 0. Tĩnh: dùng chung INV_SORTS, không bịa danh sách sort mới --------
check('INV_SORTS: 4 lựa chọn dùng chung (Thứ tự nhặt đầu tiên)',
  m.INV_SORTS.map((s) => s.id).join(',') === 'added,name,weight,kind', JSON.stringify(m.INV_SORTS));
check('renderLootSort: nạp option từ INV_SORTS (không hard-code list riêng)',
  lootSortFn.includes('INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`)'), '');

// --- 1. HTML: dropdown sort trong modal loot ----------------------------
check('HTML: modal loot có select #loot-sort',
  indexHtml.includes('id="loot-sort"'), '');
check('HTML: #loot-sort nằm trong #modal-loot (sau tab, trước list)',
  indexHtml.indexOf('id="loot-sort"') > indexHtml.indexOf('id="modal-loot"')
  && indexHtml.indexOf('id="loot-sort"') > indexHtml.indexOf('id="loot-tabs"')
  && indexHtml.indexOf('id="loot-sort"') < indexHtml.indexOf('id="loot-list"'), '');
check('HTML: #loot-sort dùng class .inv2-sort như 2 pane [I]',
  indexHtml.includes('class="inv2-sort" id="loot-sort"'), '');
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');

// --- 2. Wiring: renderLootSort + sort danh sách hiển thị -----------------
check('wiring: renderLootModal gọi renderLootSort()',
  lootModal.includes('renderLootSort();'), '');
check('wiring: đổi sort ở modal loot gán invSort.loot rồi render lại',
  lootSortFn.includes('invSort.loot = sel.value as InvSortId') && lootSortFn.includes('renderLootModal();'), '');
check('wiring: renderLootSort đồng bộ value theo invSort.loot (nhớ theo phiên)',
  lootSortFn.includes('sel.value = invSort.loot;'), '');
check('wiring: sort danh sách hiển thị bằng compareInvStacks + invSort.loot',
  lootModal.includes('compareInvStacks(a.st, b.st, invSort.loot, ITEMS)'), '');
check('wiring: Thứ tự nhặt giữ nguyên idx gốc (a.idx - b.idx)',
  lootModal.includes("invSort.loot === 'added' ? a.idx - b.idx"), '');
check('wiring: sort KHÔNG đổi mảng cache tủ (không items.sort)',
  !lootModal.includes('items.sort('), '');
check('wiring: đổi tab lọc không reset sort (renderLootTabs không chạm invSort)',
  !lootTabsFn.includes('invSort'), '');
check('wiring: tổng cân loot-sub vẫn hiện (không bị sort làm mất)',
  lootModal.includes("document.getElementById('loot-sub')!"), '');

// --- 3. Autotest lootsort (thứ 70) ---------------------------------------
check('autotest: có test lootsort (NAMES + dispatch + method)',
  autoSrc.includes("'lootsort'") && autoSrc.includes('lootsort: () => this.autotestLootsort()')
  && autoSrc.includes('async autotestLootsort()'), '');
check('autotest: test mở modal loot bằng E thật + preset đồ xác định',
  autoSrc.includes('tryInteractE()') && autoSrc.includes('openLootModal(key, c.label, c.lootKind, c.bIdx, c.fIdx, preset)'), '');
check('autotest: autotestGoContainer chỉ nhận điểm đứng mà prompt [E] đúng là tủ (đợt 30 lootsort: tủ gần nhất chưa đủ, đồ nhỏ/cửa gần hơn cướp [E])',
  autoSrc.includes("autotestPrompt().startsWith('📦')"), '');
check('autotest: test kiểm đủ 4 lựa chọn sort + mặc định Thứ tự nhặt',
  autoSrc.includes("opts !== 'added,name,weight,kind'") && autoSrc.includes("sel.value !== 'added'"), '');
check('autotest: test kiểm sort Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'canned_food,plank,katana,bandage,ammo9'"), '');
check('autotest: test kiểm sort Tên A–Z đúng thứ tự localeCompare (tên có emoji đầu)',
  autoSrc.includes("'ammo9,katana,canned_food,bandage,plank'"), '');
check('autotest: test kiểm sort Loại đúng thứ tự loại',
  autoSrc.includes("'katana,canned_food,bandage,ammo9,plank'"), '');
check('autotest: test kiểm sort chỉ đổi hiển thị, cache tủ giữ nguyên',
  autoSrc.includes('sort làm đổi cả thứ tự cache tủ'), '');
check('autotest: test kiểm đổi tab lọc vẫn giữ sort',
  autoSrc.includes('data-loot-cat="food"') && autoSrc.includes('về tab Tất cả mà mất sort Nặng nhất'), '');
check('autotest: test kiểm dùng chung sort với pane phải [I]',
  autoSrc.includes("invSortLoot.value !== 'weight'") && autoSrc.includes("pane phải [I] sai thứ tự Nặng nhất"), '');

// --- 4. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_lootsort3d sau check_dragdrop3d',
  checkAll.includes('check_lootsort3d.mjs')
  && checkAll.indexOf('check_lootsort3d.mjs') > checkAll.indexOf('check_dragdrop3d.mjs'), '');
check('wiring: check_autotest3d liệt kê lootsort (lootsort là test thứ 70)',
  checkAutotest.includes("'lootsort'"), '');

console.log(`\nlootsort3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
