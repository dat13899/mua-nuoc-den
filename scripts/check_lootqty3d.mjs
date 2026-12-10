// Chọn số lượng cho nút Lấy modal loot [E] + nút Gửi/Lấy modal chó
// kiểu Project Zomboid (UI đợt 17): stack >= 2 thì popup 1 / Một nửa
// / Tất cả (tái dùng đúng div #drag-qty + CSS .dq-* của dragqty đợt
// 11), stack 1 cái thì chuyển luôn như cũ, không hỏi. Gửi cho chó
// kẹp theo chỗ trống túi 4 kg (thiếu chỗ thì chỉ gửi vừa, toast báo
// rõ số gửi được); Lấy từ túi chó kẹp theo chỗ trống túi bạn (đầy thì
// trả lại vào túi chó). Hủy (nút ✕ Hủy / Esc / bấm ngoài / đóng
// modal) thì không chuyển đồ. Nút Lấy modal loot vốn đã lấy CẢ stack
// (takeLootItemFrom → addItem cả stack) chứ không phải 1 cái như
// audit đợt 16 ghi nhầm — popup thêm đường lấy 1/một nửa trên màn
// hình (trước đây chỉ có trong menu chuột phải, desktop-only).
// Kèm sửa 1 dòng TV: chương trình "Dạy nấu ăn Hà Nội" cho XP Nấu ăn
// (cooking) thay vì Chế tạo (crafting) như cũ — công thức nấu/ướp
// muối cho XP cooking.
// Fail-on-old: FAILS on master ace0f303 (no lootQtyPending).
// Run: node scripts/check_lootqty3d.mjs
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

const out = join(tmpdir(), 'check-lootqty3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-lootqty3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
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
const closeAll = section(main3d, 'function closeAllModals(): void {', 'function hideInteractPrompt');

// --- 0. Tĩnh: hàm popup + TV -------------------------------------------------
check('lootqty: main3d có lootQtyPending + openLootQtyPopup + cancelLootQty + performLootQty',
  main3d.includes('let lootQtyPending: { mode: LootQtyMode; idx: number; id: string; name: string; qty: number; verb: string } | null = null;')
  && main3d.includes('function openLootQtyPopup(mode: LootQtyMode, idx: number, id: string, name: string, qty: number, verb: string, x: number, y: number): void')
  && main3d.includes('function cancelLootQty(): void')
  && main3d.includes('function performLootQty(p: { mode: LootQtyMode; idx: number; id: string; name: string; qty: number; verb: string }, qty: number): void'), '');
check('lootqty: 3 mode loot/dogGive/dogTake, pending riêng (không dùng chung dragQtyPending/trunkQtyPending)',
  main3d.includes("type LootQtyMode = 'loot' | 'dogGive' | 'dogTake';")
  && main3d.includes('`lootQtyPending` riêng (không dùng'), '');

// --- 1. Luật thuần: TV cho XP Nấu ăn ----------------------------------------
check('tv: 14h "Dạy nấu ăn Hà Nội" cho XP cooking (không phải crafting)',
  m.tvShowForHour(14).name === 'Dạy nấu ăn Hà Nội' && m.tvShowForHour(14).skill === 'cooking', '');
check('tv: các chương trình khác không đổi (8h/20h survival, 23h phim khuya không XP)',
  m.tvShowForHour(8).skill === 'survival' && m.tvShowForHour(20).skill === 'survival'
  && m.tvShowForHour(23).skill === null, '');
check('qty: tái dùng dragQtyOptions/dragNeedsQtyChoice (stack >= 2 mới hỏi)',
  typeof m.dragQtyOptions === 'function' && typeof m.dragNeedsQtyChoice === 'function'
  && m.dragNeedsQtyChoice(1) === false && m.dragNeedsQtyChoice(2) === true
  && m.dragQtyOptions(10)[1].label === 'Một nửa (5)', '');

// --- 2. Wiring popup ---------------------------------------------------------
check('popup: tiêu đề ghi rõ chiều chuyển + tên × số lượng, 3 nút theo dragQtyOptions + nút Hủy',
  main3d.includes("title.textContent = `${verb}: ${name} ×${qty} — chọn số lượng`;")
  && main3d.includes('for (const opt of dragQtyOptions(qty))')
  && main3d.includes("cancel.textContent = '✕ Hủy'")
  && main3d.includes('if (pending) performLootQty(pending, opt.qty);'), '');
check('popup: nút bấm thì đóng popup trước rồi mới chuyển (không chuyển 2 lần)',
  main3d.includes('const pending = lootQtyPending;')
  && main3d.includes('cancelLootQty();')
  && main3d.includes('if (pending) performLootQty(pending, opt.qty);'), '');
check('popup: Hủy / Esc / bấm ngoài / đóng modal đều hủy, không chuyển đồ',
  main3d.includes('function cancelLootQty(): void')
  && main3d.includes('lootQtyPending = null;')
  && main3d.includes("if (lootQtyPending && e.code === 'Escape') { cancelLootQty(); e.stopPropagation(); }")
  && main3d.includes('// UI đợt 17 — bấm ngoài popup số lượng loot/chó thì hủy chọn')
  && closeAll.includes('cancelLootQty();'), '');
check('popup: listener bấm ngoài có guard riêng (không chạm chuỗi guard dragqty/trunksearch)',
  main3d.includes('if (!lootQtyPending) return;')
  && main3d.includes("if ((e.target as HTMLElement).closest?.('#drag-qty')) return;"), '');

// --- 3. Wiring áp dụng: loot ---------------------------------------------------
check('loot: nút Lấy modal loot stack >= 2 hỏi số lượng, stack 1 lấy luôn như cũ',
  main3d.includes('if (dragNeedsQtyChoice(st.qty)) {')
  && main3d.includes("openLootQtyPopup('loot', idx, st.id, ITEMS[st.id]?.name ?? st.id, st.qty, '📥 Lấy từ tủ'")
  && main3d.includes('} else if (takeLootItemFrom(activeLootTarget, idx)) {'), '');
check('loot: lấy theo số đã chọn qua takeLootItemQtyFrom (đủ số thì lấy cả stack như cũ)',
  main3d.includes("if (p.mode === 'loot') {")
  && main3d.includes('if (takeLootItemQtyFrom(activeLootTarget, p.idx, qty)) {'), '');

// --- 4. Wiring áp dụng: chó -----------------------------------------------------
check('dog: nút Gửi modal chó stack >= 2 hỏi số lượng, stack 1 gửi luôn như cũ',
  main3d.includes('const giveQty = countItem(give);')
  && main3d.includes('if (dragNeedsQtyChoice(giveQty)) {')
  && main3d.includes("openLootQtyPopup('dogGive', -1, give, ITEMS[give]?.name ?? give, giveQty, `🐕 Gửi cho ${d.name}`"), '');
check('dog: nút Lấy modal chó stack >= 2 hỏi số lượng, stack 1 lấy luôn như cũ',
  main3d.includes('const takeSt = d.bag.find((s) => s.id === take);')
  && main3d.includes('if (dragNeedsQtyChoice(takeSt.qty)) {')
  && main3d.includes("openLootQtyPopup('dogTake', -1, take, ITEMS[take]?.name ?? take, takeSt.qty, `📥 Lấy từ túi ${d.name}`"), '');
check('dog: Gửi kẹp chỗ trống túi chó 4 kg (thiếu chỗ chỉ gửi vừa + toast báo rõ)',
  main3d.includes('const room = DOG3D.bagCapKg - dogBagWeightKg3D(d.bag, weightOf);')
  && main3d.includes('const fit = Math.min(qty, countItem(p.id), Math.floor((room + 1e-9) / weightOf(p.id)));')
  && main3d.includes('if (fit < qty) showToast(`📦 Túi ${d.name} chỉ còn chỗ cho ${fit}/${qty} × ${p.name} — gửi ${fit} cái.`);')
  && main3d.includes('if (dogBagAdd3D(d.bag, p.id, fit, weightOf)) {'), '');
check('dog: Gửi hết chỗ thì toast túi đầy, không gửi gì',
  main3d.includes('if (fit <= 0) {')
  && main3d.includes("showToast(`⚠️ Túi ${d.name} đầy (${DOG3D.bagCapKg} kg) — không gửi thêm được!`);"), '');
check('dog: Lấy kẹp chỗ trống túi bạn (đầy thì toast, không lấy)',
  main3d.includes('const fit = Math.min(qty, st.qty, Math.floor((state.maxWeight - totalWeight() + 0.01) / weightOf(p.id)));')
  && main3d.includes("showToast('⚠️ Túi đã đầy — không lấy thêm được!');")
  && main3d.includes('const n = dogBagRemove3D(d.bag, p.id, fit);'), '');
check('dog: Lấy mà addItem chặn thì trả lại vào túi chó (không mất đồ)',
  main3d.includes('if (!addItem(p.id, n)) {')
  && main3d.includes('dogBagAdd3D(d.bag, p.id, n, weightOf);'), '');

// --- 5. HTML/CSS (tái dùng #drag-qty của dragqty) -------------------------------
check('index.html: tái dùng div #drag-qty có sẵn (không thêm div mới); 3d.html byte-identical',
  indexHtml.includes('<div id="drag-qty" role="dialog" aria-label="Chọn số lượng"></div>') && indexHtml === html3d
  && !indexHtml.includes('id="loot-qty"'), '');

// --- 6. Autotest lootqty (thứ 102) ----------------------------------------------
check('autotest: có test lootqty (NAMES + dispatch + method)',
  autoSrc.includes("'lootqty'") && autoSrc.includes('lootqty: () => this.autotestLootqty()')
  && autoSrc.includes('async autotestLootqty()'), '');
check('autotest: test kiểm Lấy 10 đạn Một nửa đúng 5 + Esc/bấm ngoài hủy không chuyển + stack 1 lấy luôn + Gửi kẹp túi chó + Lấy đồ hộp Tất cả',
  autoSrc.includes('bấm Lấy stack 10 đạn mà popup chọn số lượng không hiện')
  && autoSrc.includes('bấm Esc mà popup vẫn hiện')
  && autoSrc.includes('bấm ngoài popup mà popup vẫn hiện')
  && autoSrc.includes('bấm Lấy stack 1 cái mà popup vẫn hiện')
  && autoSrc.includes('Gửi Tất cả (kẹp túi chó)')
  && autoSrc.includes('Lấy đồ hộp Tất cả (2) đúng'), '');
check('wiring: check_autotest3d pin 102 test (lootqty là test thứ 102)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'lootqty'"), '');

// --- 7. Đăng ký check_all -------------------------------------------------------
check('check_all: đăng ký check_lootqty3d sau check_moodleplus3d (cùng đợt 17)',
  checkAll.includes('check_lootqty3d.mjs')
  && checkAll.indexOf('check_lootqty3d.mjs') > checkAll.indexOf('check_moodleplus3d.mjs'), '');

console.log(`\nlootqty3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
