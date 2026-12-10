// Kéo-thả chọn số lượng kiểu Project Zomboid (UI đợt 11): thả kéo
// stack >= 2 thì popup 1 / Một nửa / Tất cả tại điểm thả rồi mới
// chuyển đúng số đó; stack 1 cái thì chuyển luôn như cũ, không hỏi.
// Cả 2 đường thả đều hỏi: kéo chuột/cảm ứng (pointerup) và fallback
// "cầm trên tay" qua menu chuột phải (✋ Cầm lên) rồi chạm pane đích.
// Hủy (nút ✕ Hủy / Esc / bấm ngoài / đóng modal) thì không chuyển
// đồ. Chuyển đúng hàm cũ nên giới hạn cân tủ + trần túi + toast chặn
// y như nút Cất/Lấy. Click lên nút popup không bị chặn click lạc
// 500ms sau thả nuốt mất.
// Fail-on-old: FAILS on master 2132f23 (no dragQtyOptions).
// Run: node scripts/check_dragqty3d.mjs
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

const out = join(tmpdir(), 'check-dragqty3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dragqty3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const ddSrc = readFileSync('src/renderer3d/dragdrop3d.ts', 'utf8');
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
const drag = section(main3d, 'const dragGhostEl', '// UI đợt 3 — tooltip món đồ khi hover');
// Đợt 17 — khối popup lootqty nằm trong cùng vùng drag (ngay sau
// cancelTrunkQty, cùng mẫu popup dragqty/trunk) nhưng chuyển đồ qua
// performLootQty riêng: Gửi cho chó dùng removeItem, Lấy từ túi chó
// dùng addItem (có hoàn trả khi túi đầy) — hợp lệ, không phải logic
// Lấy/Cất của dragqty. Check "không đổi logic" dưới đây loại khối
// này ra; đường chuyển của lootqty do check_lootqty3d pin riêng.
const lootqtyBlock = section(main3d, '/** UI đợt 17 — popup chọn số lượng cho nút Lấy modal loot [E]', 'function endDragVisual');
const dragNoLootqty = drag.replace(lootqtyBlock, '');
const closeAll = section(main3d, 'function closeAllModals(): void {', 'function hideInteractPrompt');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('dragqty: exports lựa chọn số lượng + cần hỏi không',
  typeof m.dragQtyOptions === 'function' && typeof m.dragNeedsQtyChoice === 'function', '');
check('dragqty: dragdrop3d vẫn pure (no three/document/window)',
  !/from\s+['"]three['"]/.test(ddSrc) && !/\bdocument\./.test(ddSrc) && !/\bwindow\./.test(ddSrc), '');

// --- 1. Luật thuần --------------------------------------------------------
check('qty: stack >= 2 mới hỏi, stack 1 cái thì không',
  m.dragNeedsQtyChoice(1) === false && m.dragNeedsQtyChoice(2) === true
  && m.dragNeedsQtyChoice(10) === true && m.dragNeedsQtyChoice(0) === false, '');
check('qty: 10 đạn → 1 / Một nửa (5) / Tất cả (10)',
  JSON.stringify(m.dragQtyOptions(10)) === JSON.stringify([
    { mode: 'one', label: '1', qty: 1 },
    { mode: 'half', label: 'Một nửa (5)', qty: 5 },
    { mode: 'all', label: 'Tất cả (10)', qty: 10 },
  ]), JSON.stringify(m.dragQtyOptions(10)));
check('qty: một nửa làm tròn lên (2→1, 3→2, 5→3, 7→4)',
  m.dragQtyOptions(2)[1].qty === 1 && m.dragQtyOptions(3)[1].qty === 2
  && m.dragQtyOptions(5)[1].qty === 3 && m.dragQtyOptions(7)[1].qty === 4, '');
check('qty: một nửa khớp splitQty(qty, half) của menu chuột phải',
  [2, 3, 4, 5, 7, 10, 11].every((n) => m.dragQtyOptions(n)[1].qty === m.splitQty(n, 'half')), '');

// --- 2. Wiring main3d ------------------------------------------------------
check('main3d: import dragQtyOptions + dragNeedsQtyChoice từ dragdrop3d',
  main3d.includes('dragNeedsQtyChoice, dragQtyOptions'), '');
check('drag: performDragDrop nhận qty (cất/take theo số đã chọn, mặc định cả stack)',
  drag.includes('function performDragDrop(src: DragSource, action: DragDropAction, qty: number = src.qty): void')
  && drag.includes('if (action === \'store\') ok = storeItemIntoContainer(src.id, qty);')
  && drag.includes('else if (action === \'take\' && invLootTarget) ok = takeLootItemQtyFrom(invLootTarget, src.idx, qty);'), '');
check('drag: thả kéo (pointerup) stack >= 2 thì hỏi, stack 1 thì chuyển luôn',
  drag.includes('if (action !== \'none\') dropDragWithQty(pending.src, action, e.clientX, e.clientY);')
  && drag.includes('function dropDragWithQty(src: DragSource, action: DragDropAction, x: number, y: number): void')
  && drag.includes('if (dragNeedsQtyChoice(src.qty)) openDragQtyPopup(src, action, x, y);')
  && drag.includes('else performDragDrop(src, action);'), '');
check('drag: thả "cầm trên tay" cũng hỏi số lượng như kéo chuột',
  drag.includes('if (action !== \'none\') dropDragWithQty(src, action, e.clientX, e.clientY);'), '');
check('drag: popup có tiêu đề chiều chuyển + tên × số lượng, 3 nút theo dragQtyOptions + nút Hủy',
  drag.includes('function openDragQtyPopup(src: DragSource, action: DragDropAction, x: number, y: number): void')
  && drag.includes('for (const opt of dragQtyOptions(src.qty))')
  && drag.includes("b.setAttribute('data-qty-mode', opt.mode)")
  && drag.includes("cancel.textContent = '✕ Hủy'")
  && drag.includes('if (pending) performDragDrop(pending.src, pending.action, opt.qty);'), '');
check('drag: Hủy / Esc / bấm ngoài / đóng modal đều hủy popup, không chuyển đồ',
  drag.includes('function cancelDragQty(): void')
  && drag.includes('dragQtyPending = null;')
  && drag.includes("if (dragQtyPending && e.code === 'Escape') { cancelDragQty(); e.stopPropagation(); }")
  && drag.includes("if ((e.target as HTMLElement).closest?.('#drag-qty')) return;")
  && closeAll.includes('cancelDragQty();'), '');
check('drag: handler hủy popup khi bấm ngoài đăng ký TRƯỚC handler thả cầm-lên (không hủy oan popup vừa mở trong cùng event)',
  drag.indexOf('if (!dragQtyPending) return;') !== -1
  && drag.indexOf('if (!dragQtyPending) return;') < drag.indexOf('dropDragWithQty(src, action, e.clientX, e.clientY);'), '');
check('drag: click lên nút popup không bị chặn click lạc 500ms sau thả',
  drag.includes("if ((e.target as HTMLElement).closest?.('#drag-qty')) return;")
  && drag.includes('invDragSuppressClickUntil = Date.now() + 500'), '');
check('drag: không đổi logic Lấy/Cất cũ (không store/take trực tiếp ngoài performDragDrop; khối lootqty đợt 17 loại ra — nó chuyển qua performLootQty riêng, check_lootqty3d pin)',
  !dragNoLootqty.includes('removeItem(') && !dragNoLootqty.includes('addItem(')
  && !dragNoLootqty.includes('containerLootCache.set'), '');

// --- 3. HTML/CSS -------------------------------------------------------------
check('index.html: div #drag-qty là con trực tiếp của body; 3d.html byte-identical',
  indexHtml.includes('<div id="drag-qty" role="dialog" aria-label="Chọn số lượng"></div>') && indexHtml === html3d, '');
check('index.html: CSS popup (fixed, viền vàng, nút xanh + nút Hủy xám)',
  indexHtml.includes('#drag-qty { position: fixed; z-index: 10000; display: none;')
  && indexHtml.includes('#drag-qty .dq-title')
  && indexHtml.includes('#drag-qty .dq-btn { background: #2f68a8;')
  && indexHtml.includes('#drag-qty .dq-btn.dq-cancel { background: #3a3f4a;'), '');

// --- 4. Autotest dragqty (thứ 77) -------------------------------------------
check('autotest: có test dragqty (NAMES + dispatch + method)',
  autoSrc.includes("'dragqty'") && autoSrc.includes('dragqty: () => this.autotestDragqty()')
  && autoSrc.includes('async autotestDragqty()'), '');
check('autotest: test kiểm Một nửa chuyển đúng 5 + chọn 1 chuyển đúng 1 + Hủy không chuyển + stack 1 không hỏi + Cầm lên cũng hỏi',
  autoSrc.includes('chọn Một nửa mà túi còn')
  && autoSrc.includes('chọn 1 mà túi còn')
  && autoSrc.includes('bấm Hủy mà đồ vẫn chuyển')
  && autoSrc.includes('kéo stack 1 cái mà popup vẫn hiện')
  && autoSrc.includes('Cầm lên rồi chạm pane tủ mà popup số lượng không hiện')
  && autoSrc.includes('cầm-lên chọn Tất cả mà túi còn'), '');
check('wiring: check_autotest3d pin 102 test (dragqty là test thứ 77)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'dragqty'"), '');

// --- 5. Đăng ký check_all -----------------------------------------------------
check('check_all: đăng ký check_dragqty3d sau check_dragdrop3d',
  checkAll.includes('check_dragqty3d.mjs')
  && checkAll.indexOf('check_dragqty3d.mjs') > checkAll.indexOf('check_dragdrop3d.mjs'), '');

console.log(`\ndragqty3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
