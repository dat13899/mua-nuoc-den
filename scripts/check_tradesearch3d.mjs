// Tìm kiếm + sắp xếp modal trader/chợ/chợ đen kiểu Project Zomboid
// (UI đợt 12): mỗi phía (kho hàng / đồ bạn trả) có ô tìm kiếm +
// dropdown Sắp xếp riêng, tái dùng INV_SORTS + comparator của loot
// đợt 10 và inv2Match (tìm theo tên/id, không phân biệt hoa thường);
// cùng modal cho cả 3 mode nên làm 1 lần được cả 3; sort chỉ đổi
// cách hiển thị, mảng stock gốc không đổi; tìm kiếm + sort nhớ theo
// phiên, không lưu save, không bump v5. Không đổi logic giá/barter,
// không đổi kho hàng.
// Fail-on-old: FAILS on master 870c62d (no #trader-search-stock).
// Run: node scripts/check_tradesearch3d.mjs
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

const out = join(tmpdir(), 'check-tradesearch3d-bundle.mjs');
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
const traderModal = section(main3d, 'function renderTraderModal', '/** Chốt giao dịch');
const traderSortFn = section(main3d, 'function renderTraderSort', '/** Tab lọc nhóm');

// --- 0. Tĩnh: dùng chung INV_SORTS + inv2Match + compareInvStacks -------
check('INV_SORTS: 4 lựa chọn dùng chung (Thứ tự nhặt đầu tiên)',
  m.INV_SORTS.map((s) => s.id).join(',') === 'added,name,weight,kind', JSON.stringify(m.INV_SORTS));
check('renderTraderSort: nạp option từ INV_SORTS (không hard-code list riêng)',
  traderSortFn.includes('INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`)'), '');
check('renderTraderSort: 2 phía riêng (stock/pay), không dùng chung 1 select',
  traderSortFn.includes("side === 'stock' ? 'trader-sort-stock' : 'trader-sort-pay'"), '');

// --- 1. HTML: ô tìm kiếm + dropdown sort 2 phía trong modal trader ------
for (const [side, qId, sId] of [['stock', 'trader-search-stock', 'trader-sort-stock'], ['pay', 'trader-search-pay', 'trader-sort-pay']]) {
  check(`HTML: modal trader có input #${qId}`,
    indexHtml.includes(`id="${qId}"`), '');
  check(`HTML: #${qId} nằm trong #modal-trader, trước list phía ${side}`,
    indexHtml.indexOf(`id="${qId}"`) > indexHtml.indexOf('id="modal-trader"')
    && indexHtml.indexOf(`id="${qId}"`) < indexHtml.indexOf(side === 'stock' ? 'id="trader-stock"' : 'id="trader-pay"'), '');
  check(`HTML: #${qId} dùng class .inv2-search như loot [E]`,
    indexHtml.includes(`class="inv2-search" id="${qId}"`), '');
  check(`HTML: modal trader có select #${sId}`,
    indexHtml.includes(`id="${sId}"`), '');
  check(`HTML: #${sId} nằm trong #modal-trader, trước list phía ${side}`,
    indexHtml.indexOf(`id="${sId}"`) > indexHtml.indexOf('id="modal-trader"')
    && indexHtml.indexOf(`id="${sId}"`) < indexHtml.indexOf(side === 'stock' ? 'id="trader-stock"' : 'id="trader-pay"'), '');
  check(`HTML: #${sId} dùng class .inv2-sort như 2 pane [I]`,
    indexHtml.includes(`class="inv2-sort" id="${sId}"`), '');
}
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');

// --- 2. Wiring: renderTraderSort + lọc/sort danh sách hiển thị -----------
check('wiring: renderTraderModal gọi renderTraderSort cả 2 phía',
  traderModal.includes("renderTraderSort('stock');") && traderModal.includes("renderTraderSort('pay');"), '');
check('wiring: đổi sort 1 phía gán tradeSort[side] rồi render lại modal',
  traderSortFn.includes('tradeSort[side] = sel.value as InvSortId') && traderSortFn.includes('renderTraderModal();'), '');
check('wiring: renderTraderSort đồng bộ value theo tradeSort[side] (nhớ theo phiên)',
  traderSortFn.includes('sel.value = tradeSort[side];'), '');
check('wiring: kho lọc bằng inv2Match với tradeFilter.stock',
  traderModal.includes('inv2Match(s.id, tradeFilter.stock)'), '');
check('wiring: đồ trả lọc bằng inv2Match với tradeFilter.pay',
  traderModal.includes('inv2Match(p.id, tradeFilter.pay)'), '');
check('wiring: kho sort bằng compareInvStacks + tradeSort.stock',
  traderModal.includes('compareInvStacks(a, b, tradeSort.stock, ITEMS)'), '');
check('wiring: đồ trả sort bằng compareInvStacks + tradeSort.pay',
  traderModal.includes('compareInvStacks(a, b, tradeSort.pay, ITEMS)'), '');
check('wiring: Thứ tự nhặt giữ nguyên thứ tự roll kho (chỉ sort khi khác added)',
  traderModal.includes("if (tradeSort.stock !== 'added')") && traderModal.includes("if (tradeSort.pay !== 'added')"), '');
check('wiring: sort KHÔNG đổi mảng stock gốc (không stock.sort)',
  !traderModal.includes('stock.sort('), '');
check('wiring: tìm không khớp kho có dòng báo rõ',
  traderModal.includes('Không món nào khớp'), '');
check('wiring: tìm không khớp phía trả có dòng báo rõ',
  traderModal.includes('Không đồ barter nào khớp'), '');
check('wiring: gõ tìm kiếm kho gán tradeFilter.stock.q rồi render lại',
  main3d.includes('tradeFilter.stock.q = traderSearchStock.value') && main3d.includes('renderTraderModal();'), '');
check('wiring: gõ tìm kiếm trả gán tradeFilter.pay.q rồi render lại',
  main3d.includes('tradeFilter.pay.q = traderSearchPay.value'), '');
check('wiring: cả 3 mode (trader/chợ/chợ đen) render chung qua renderTraderModal',
  main3d.includes('function openTraderModal') && main3d.includes('function openMarketModal')
  && main3d.includes('function openBlackMarketModal')
  && (main3d.match(/renderTraderModal\(\);/g) ?? []).length >= 3, '');

// --- 3. Autotest tradesearch (thứ 81) ------------------------------------
check('autotest: có test tradesearch (NAMES + dispatch + method)',
  autoSrc.includes("'tradesearch'") && autoSrc.includes('tradesearch: () => this.autotestTradesearch()')
  && autoSrc.includes('async autotestTradesearch()'), '');
check('autotest: test mở modal trader bằng E thật + kho preset xác định',
  autoSrc.includes('autotestGoTrader()') && autoSrc.includes('h.trader.stock = preset'), '');
check('autotest: test kiểm đủ 4 lựa chọn sort cả 2 phía + mặc định Thứ tự nhặt',
  autoSrc.includes("'trader-sort-stock'") && autoSrc.includes("'trader-sort-pay'")
  && autoSrc.includes("opts !== 'added,name,weight,kind'"), '');
check('autotest: test kiểm tìm kho "đồ hộp" chỉ còn đồ hộp, phía trả không đổi',
  autoSrc.includes("setSearch('trader-search-stock', 'đồ hộp')") && autoSrc.includes("tìm kho mà phía trả cũng đổi"), '');
check('autotest: test kiểm sort kho Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'canned_food,plank,katana,bandage,ammo9'"), '');
check('autotest: test kiểm sort trả Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'beer,scrap,noodles,canned_food,rice,cigarettes'"), '');
check('autotest: test kiểm sort chỉ đổi hiển thị, stock gốc giữ nguyên',
  autoSrc.includes('sort làm đổi cả mảng stock gốc'), '');
check('autotest: test kiểm nút +/- vẫn chạy sau khi lọc/sort',
  autoSrc.includes('data-trade-buy-inc="katana"') && autoSrc.includes("giỏ mua có"), '');
check('autotest: test kiểm đóng/mở lại vẫn giữ tìm kiếm + sort (nhớ theo phiên)',
  autoSrc.includes("đóng/mở lại mà mất từ tìm kho") && autoSrc.includes("đóng/mở lại mà mất sort kho Nặng nhất"), '');

// --- 4. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_tradesearch3d sau check_wornpanel3d',
  checkAll.includes('check_tradesearch3d.mjs')
  && checkAll.indexOf('check_tradesearch3d.mjs') > checkAll.indexOf('check_wornpanel3d.mjs'), '');
check('wiring: check_autotest3d pin 102 test (tradesearch là test thứ 81)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'tradesearch'"), '');

console.log(`\ntradesearch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
