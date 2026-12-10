// Tìm kiếm + sắp xếp modal chó kiểu Project Zomboid (UI đợt 14):
// mỗi phía (túi của bạn / túi chó) có ô tìm kiếm + dropdown Sắp xếp
// riêng, tái dùng INV_SORTS + comparator của loot đợt 10 và inv2Match
// (tìm theo tên/id, không phân biệt hoa thường) — cùng mẫu barter
// đợt 13; túi chó thường ngắn nhưng làm cả 2 cho nhất quán; sort
// chỉ đổi cách hiển thị, inv.stacks / d.bag gốc không đổi; tìm kiếm
// + sort nhớ theo phiên, không lưu save, không bump v5. Không đổi
// logic túi chó (cap 4 kg, "Gửi" 1 cái mỗi lần), không đổi kho chó.
// Fail-on-old: FAILS on master 75f444a (no #dog-search-player).
// Run: node scripts/check_dogsearch3d.mjs
import { buildSync } from 'esbuild';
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

const out = join(tmpdir(), 'check-dogsearch3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-invpolish3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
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
const dogModal = section(main3d, 'const dogSort', 'modalDog.addEventListener');
const dogSortFn = section(main3d, 'function renderDogSort', 'function renderDogModal');

// --- 0. Tĩnh: dùng chung INV_SORTS + inv2Match + compareInvStacks -------
check('INV_SORTS: 4 lựa chọn dùng chung (Thứ tự nhặt đầu tiên)',
  m.INV_SORTS.map((s) => s.id).join(',') === 'added,name,weight,kind', JSON.stringify(m.INV_SORTS));
check('renderDogSort: nạp option từ INV_SORTS (không hard-code list riêng)',
  dogSortFn.includes('INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`)'), '');
check('renderDogSort: 2 phía riêng (player/bag), không dùng chung 1 select',
  dogSortFn.includes("side === 'player' ? 'dog-sort-player' : 'dog-sort-bag'"), '');

// --- 1. HTML: ô tìm kiếm + dropdown sort 2 phía trong modal chó ---------
for (const [side, qId, sId] of [['player', 'dog-search-player', 'dog-sort-player'], ['bag', 'dog-search-bag', 'dog-sort-bag']]) {
  check(`HTML: modal chó có input #${qId}`,
    indexHtml.includes(`id="${qId}"`), '');
  check(`HTML: #${qId} nằm trong #modal-dog, trước list phía ${side}`,
    indexHtml.indexOf(`id="${qId}"`) > indexHtml.indexOf('id="modal-dog"')
    && indexHtml.indexOf(`id="${qId}"`) < indexHtml.indexOf(side === 'player' ? 'id="dog-player-list"' : 'id="dog-bag-list"'), '');
  check(`HTML: #${qId} dùng class .inv2-search như barter đợt 13`,
    indexHtml.includes(`class="inv2-search" id="${qId}"`), '');
  check(`HTML: modal chó có select #${sId}`,
    indexHtml.includes(`id="${sId}"`), '');
  check(`HTML: #${sId} nằm trong #modal-dog, trước list phía ${side}`,
    indexHtml.indexOf(`id="${sId}"`) > indexHtml.indexOf('id="modal-dog"')
    && indexHtml.indexOf(`id="${sId}"`) < indexHtml.indexOf(side === 'player' ? 'id="dog-player-list"' : 'id="dog-bag-list"'), '');
  check(`HTML: #${sId} dùng class .inv2-sort như 2 pane [I]`,
    indexHtml.includes(`class="inv2-sort" id="${sId}"`), '');
}
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');

// --- 2. Wiring: renderDogSort + lọc/sort danh sách hiển thị --------------
check('wiring: renderDogModal gọi renderDogSort cả 2 phía',
  dogModal.includes("renderDogSort('player');") && dogModal.includes("renderDogSort('bag');"), '');
check('wiring: đổi sort 1 phía gán dogSort[side] rồi render lại modal',
  dogSortFn.includes('dogSort[side] = sel.value as InvSortId') && dogSortFn.includes('renderDogModal();'), '');
check('wiring: renderDogSort đồng bộ value theo dogSort[side] (nhớ theo phiên)',
  dogSortFn.includes('sel.value = dogSort[side];'), '');
check('wiring: túi lọc bằng inv2Match với dogFilter.player',
  dogModal.includes('inv2Match(st.id, dogFilter.player)'), '');
check('wiring: túi chó lọc bằng inv2Match với dogFilter.bag',
  dogModal.includes('inv2Match(st.id, dogFilter.bag)'), '');
check('wiring: túi sort bằng compareInvStacks + dogSort.player',
  dogModal.includes('compareInvStacks(a, b, dogSort.player, ITEMS)'), '');
check('wiring: túi chó sort bằng compareInvStacks + dogSort.bag',
  dogModal.includes('compareInvStacks(a, b, dogSort.bag, ITEMS)'), '');
check('wiring: Thứ tự nhặt giữ nguyên thứ tự túi / thứ tự gửi vào túi chó (chỉ sort khi khác added)',
  dogModal.includes("if (dogSort.player !== 'added')") && dogModal.includes("if (dogSort.bag !== 'added')"), '');
check('wiring: sort KHÔNG đổi inv.stacks / d.bag gốc (không sort trực tiếp)',
  !dogModal.includes('inv.stacks.sort(') && !dogModal.includes('d.bag.sort('), '');
check('wiring: tìm không khớp túi có dòng báo rõ',
  dogModal.includes('Không món nào khớp'), '');
check('wiring: túi trống (không tìm) vẫn báo đúng câu cũ',
  dogModal.includes('Túi bạn đang trống.'), '');
check('wiring: túi chó trống (không tìm) vẫn báo đúng câu cũ',
  dogModal.includes('Túi chó đang trống.'), '');
check('wiring: gõ tìm kiếm túi gán dogFilter.player.q rồi render lại',
  main3d.includes('dogFilter.player.q = dogSearchPlayer.value') && main3d.includes('renderDogModal();'), '');
check('wiring: gõ tìm kiếm túi chó gán dogFilter.bag.q rồi render lại',
  main3d.includes('dogFilter.bag.q = dogSearchBag.value'), '');
check('wiring: hàng 2 phía có data-dog-id để autotest đọc (không dùng data-itemtip, tránh tooltip)',
  dogModal.includes('data-dog-id="${st.id}"'), '');
check('wiring: nút Gửi vẫn dùng đúng data-dog-give (id món, không idx) sau lọc/sort',
  dogModal.includes('data-dog-give="${st.id}"') && dogModal.includes('data-dog-take="${st.id}"'), '');

// --- 3. Autotest dogsearch (thứ 86) ---------------------------------------
check('autotest: có test dogsearch (NAMES + dispatch + method)',
  autoSrc.includes("'dogsearch'") && autoSrc.includes('dogsearch: () => this.autotestDogsearch()')
  && autoSrc.includes('async autotestDogsearch()'), '');
check('autotest: test thuần chó hoang bằng E thật rồi mở modal chó',
  autoSrc.includes('while (!d.tamed && feeds < 12)') && autoSrc.includes("h.modalDog.style.display !== 'flex'"), '');
check('autotest: test kiểm đủ 4 lựa chọn sort cả 2 phía + mặc định Thứ tự nhặt',
  autoSrc.includes("'dog-sort-player'") && autoSrc.includes("'dog-sort-bag'")
  && autoSrc.includes("opts !== 'added,name,weight,kind'"), '');
check('autotest: test kiểm tìm túi "bia" chỉ còn bia, phía túi chó không đổi',
  autoSrc.includes("setSearch('dog-search-player', 'bia')") && autoSrc.includes('tìm túi mà phía túi chó cũng đổi'), '');
check('autotest: test kiểm sort túi Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'beer,scrap,noodles,canned_food,rice,cigarettes'"), '');
check('autotest: test kiểm sort túi Tên đúng thứ tự',
  autoSrc.includes("'rice,noodles,beer,scrap,canned_food,cigarettes'"), '');
check('autotest: test kiểm sort túi chó Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'canned_food,scrap,beer'"), '');
check('autotest: test kiểm sort túi chó Tên đúng thứ tự',
  autoSrc.includes("'beer,scrap,canned_food'"), '');
check('autotest: test kiểm sort chỉ đổi hiển thị, inv.stacks gốc giữ nguyên',
  autoSrc.includes('sort làm đổi cả inv.stacks gốc'), '');
check('autotest: test kiểm nút Gửi vẫn chạy sau khi lọc/sort',
  autoSrc.includes('data-dog-give="beer"') && autoSrc.includes('bấm Gửi mà túi chó không nhận thêm Bia'), '');
check('autotest: test kiểm đóng/mở lại vẫn giữ tìm kiếm + sort (nhớ theo phiên)',
  autoSrc.includes('đóng/mở lại mà mất từ tìm túi') && autoSrc.includes('đóng/mở lại mà mất sort túi Nặng nhất'), '');

// --- 4. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_dogsearch3d sau check_bartersearch3d',
  checkAll.includes('check_dogsearch3d.mjs')
  && checkAll.indexOf('check_dogsearch3d.mjs') > checkAll.indexOf('check_bartersearch3d.mjs'), '');
check('wiring: check_autotest3d pin 102 test (dogsearch là test thứ 86)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'dogsearch'"), '');

console.log(`\ndogsearch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
