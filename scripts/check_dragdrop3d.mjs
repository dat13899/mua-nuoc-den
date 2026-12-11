// Kéo-thả đồ giữa 2 pane inventory [I] kiểu Project Zomboid (UI đợt 9):
// bấm-giữ 1 hàng rồi kéo sang pane kia, thả để chuyển cả stack; kéo
// trong cùng pane / thả ngoài 2 pane thì hủy; lúc kéo hiện ghost theo
// chuột + highlight pane đích; thả gọi đúng storeItemIntoContainer /
// takeLootItemFrom nên giới hạn cân tủ + trần túi + toast chặn y như
// nút Cất/Lấy. Cảm ứng: kéo ngang bằng pointer events (kéo dọc thì
// danh sách cuộn như cũ), fallback "cầm trên tay" qua menu chuột phải
// (✋ Cầm lên) rồi chạm pane đích để thả.
// Fail-on-old: FAILS on master 0db536d (no dragdrop3d.ts).
// Run: node scripts/check_dragdrop3d.mjs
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

const out = join(tmpdir(), 'check-dragdrop3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dragdrop3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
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
// Lấy/Cất của dragdrop. Check "không đổi logic" dưới đây loại khối
// này ra; đường chuyển của lootqty do check_lootqty3d pin riêng
// (cùng cách sửa check_dragqty3d đợt 17).
const lootqtyBlock = section(main3d, '/** UI đợt 17 — popup chọn số lượng cho nút Lấy modal loot [E]', 'function endDragVisual');
const dragNoLootqty = drag.replace(lootqtyBlock, '');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('dragdrop3d: no three import', !/from\s+['"]three['"]/.test(ddSrc), 'imports three');
check('dragdrop3d: no document usage', !/\bdocument\./.test(ddSrc), 'touches document');
check('dragdrop3d: no window usage', !/\bwindow\./.test(ddSrc), 'touches window');
check('dragdrop3d: exports threshold + ghost + source + resolve',
  typeof m.DRAG_START_DIST_PX === 'number'
  && typeof m.dragGhostText === 'function' && typeof m.dragSourceFromPlayerRow === 'function'
  && typeof m.dragSourceFromLootRow === 'function' && typeof m.resolveDragDrop === 'function', '');

// --- 1. Luật thuần --------------------------------------------------------
check('threshold: kéo phải vượt 8px mới thành kéo (dưới ngưỡng vẫn là click)',
  m.DRAG_START_DIST_PX === 8, String(m.DRAG_START_DIST_PX));
check('resolve: túi → tủ = store, tủ → túi = take',
  m.resolveDragDrop('player', 'loot') === 'store' && m.resolveDragDrop('loot', 'player') === 'take', '');
check('resolve: cùng pane / ngoài 2 pane = none',
  m.resolveDragDrop('player', 'player') === 'none' && m.resolveDragDrop('loot', 'loot') === 'none'
  && m.resolveDragDrop('player', null) === 'none' && m.resolveDragDrop('loot', null) === 'none', '');
check('ghost: tên ×số lượng · tổng cân kg',
  m.dragGhostText('Ván gỗ', 3, 3) === 'Ván gỗ ×3 · 3.0 kg'
  && m.dragGhostText('Băng gạc', 1, 0.1) === 'Băng gạc ×1 · 0.1 kg', '');
check('source player: đủ id + qty thì có nguồn, hết thì null',
  JSON.stringify(m.dragSourceFromPlayerRow('plank', 3, 'Ván gỗ', 1))
  === JSON.stringify({ pane: 'player', id: 'plank', idx: -1, name: 'Ván gỗ', qty: 3, weightKg: 3 })
  && m.dragSourceFromPlayerRow('plank', 0, 'Ván gỗ', 1) === null
  && m.dragSourceFromPlayerRow('', 3, 'Ván gỗ', 1) === null, '');
check('source loot: idx + stack thì có nguồn (idx gốc trong cache), idx âm / stack rỗng thì null',
  JSON.stringify(m.dragSourceFromLootRow(2, { id: 'plank', qty: 5 }, { name: 'Ván gỗ', weight: 1 }))
  === JSON.stringify({ pane: 'loot', id: 'plank', idx: 2, name: 'Ván gỗ', qty: 5, weightKg: 5 })
  && m.dragSourceFromLootRow(-1, { id: 'plank', qty: 5 }, { name: 'Ván gỗ', weight: 1 }) === null
  && m.dragSourceFromLootRow(0, null, null) === null
  && m.dragSourceFromLootRow(0, { id: 'plank', qty: 0 }, { name: 'Ván gỗ', weight: 1 }) === null, '');

// --- 2. Wiring main3d ------------------------------------------------------
check('main3d: import dragdrop3d (threshold + ghost + source + resolve + qty)',
  main3d.includes("import {\n  DRAG_START_DIST_PX, dragGhostText, dragNeedsQtyChoice, dragQtyOptions, dragSourceFromLootRow,\n  dragSourceFromPlayerRow, resolveDragDrop,\n  type DragDropAction, type DragPane, type DragSource,\n} from './dragdrop3d';"), '');
check('drag: pointerdown trên 2 list (không phải nút, chuột phải không kéo, đang cầm thì không kéo mới)',
  drag.includes("for (const listId of ['inv-list', 'inv2-loot-list'])")
  && drag.includes("list.addEventListener('pointerdown'")
  && drag.includes("if (invCarry) return;")
  && drag.includes("if (e.pointerType === 'mouse' && e.button !== 0) return;")
  && drag.includes("if (!row || (e.target as HTMLElement).closest('button')) return;"), '');
check('drag: pointermove vượt ngưỡng mới thành kéo (ghost + highlight + ẩn tip + hủy long-press)',
  drag.includes("document.addEventListener('pointermove'")
  && drag.includes('DRAG_START_DIST_PX')
  && drag.includes('startInvDrag(invDragPending, e.clientX, e.clientY)')
  && drag.includes('clearTimeout(ctxLongPressTimer)')
  && drag.includes('hideItemTip()')
  && drag.includes('showDragGhost(pending.src, x, y)')
  && drag.includes('markDragTarget(pending.src.pane)'), '');
check('drag: pointerup thả theo đích (elementFromPoint) + pointercancel hủy kéo',
  drag.includes("document.addEventListener('pointerup'")
  && drag.includes("resolveDragDrop(pending.src.pane, dragPaneAtPoint(e.clientX, e.clientY))")
  && drag.includes("document.addEventListener('pointercancel'")
  && drag.includes('cancelInvDrag()'), '');
check('drag: thả gọi đúng hàm cũ (store/take theo số lượng, mặc định cả stack) rồi render lại',
  drag.includes('if (action === \'store\') ok = storeItemIntoContainer(src.id, qty);')
  && drag.includes("else if (action === 'take' && invLootTarget) ok = takeLootItemQtyFrom(invLootTarget, src.idx, qty);")
  && drag.includes('if (ok) { renderInventoryModal(); syncHud(); }'), '');
check('drag: click lạc sau thả bị chặn 500ms ở capture (không ăn mất click hợp lệ sau đó)',
  drag.includes('invDragSuppressClickUntil = Date.now() + 500')
  && drag.includes('if (Date.now() > invDragSuppressClickUntil) return;')
  && drag.includes('e.stopPropagation();'), '');
check('drag: ghost có pointer-events none (không che elementFromPoint) + theo chuột',
  drag.includes('moveDragGhost(e.clientX, e.clientY)')
  && indexHtml.includes('#inv-drag-ghost') && indexHtml.includes('pointer-events: none'), '');
check('carry: menu chuột phải có mục Cầm lên (chỉ 2 pane [I], hàng túi cần tủ đang mở)',
  main3d.includes("id: 'carry', label: `Cầm lên (${carrySrc.qty})`, icon: '✋'")
  && main3d.includes("if (list?.id === 'inv-list' || list?.id === 'inv2-loot-list')")
  && main3d.includes("if (carrySrc && (list.id === 'inv2-loot-list' || invLootTarget))"), '');
check('carry: chạm pane đích thì thả, chạm chỗ khác thì hủy, Esc hủy, đóng modal hủy',
  drag.includes("document.addEventListener('pointerdown', (e) => {")
  && drag.includes('if (!invCarry) return;')
  && drag.includes("if (invCarry && e.code === 'Escape') endCarry();")
  && main3d.includes('endCarry();') && drag.includes('function endCarry()'), '');
check('carry: không đổi logic Lấy/Cất cũ (không store/take trực tiếp ngoài performDragDrop; khối lootqty đợt 17 loại ra — nó chuyển qua performLootQty riêng, check_lootqty3d pin)',
  !dragNoLootqty.includes('removeItem(') && !dragNoLootqty.includes('addItem(')
  && !dragNoLootqty.includes('containerLootCache.set'), '');

// --- 3. HTML/CSS -------------------------------------------------------------
check('index.html: ghost div #inv-drag-ghost là con trực tiếp của body; 3d.html byte-identical',
  indexHtml.includes('<div id="inv-drag-ghost"></div>') && indexHtml === html3d, '');
check('index.html: CSS drag (hàng nguồn mờ, pane đích viền vàng, pane dưới chuột tô nền, tooltip ẩn lúc kéo)',
  indexHtml.includes('.inv-row.drag-src { opacity: .45; }')
  && indexHtml.includes('.inv2-pane.drag-target { border-color: rgba(247,211,122,.7); }')
  && indexHtml.includes('.inv2-pane.drag-over { background: rgba(247,211,122,.10); border-color: #f7d37a; }')
  && indexHtml.includes('body.inv-dragging #item-tip { display: none !important; }')
  && indexHtml.includes('.inv-row { touch-action: pan-y; }'), '');

// --- 4. Autotest dragdrop (thứ 69) ------------------------------------------
check('autotest: có test dragdrop (NAMES + dispatch + method)',
  autoSrc.includes("'dragdrop'") && autoSrc.includes('dragdrop: () => this.autotestDragdrop()')
  && autoSrc.includes('async autotestDragdrop()'), '');
check('autotest: test kiểm kéo 2 chiều + cùng pane không làm gì + tủ đầy chặn + Cầm lên chạm thả',
  autoSrc.includes('kéo túi → tủ mà túi còn')
  && autoSrc.includes('kéo tủ → túi mà túi có')
  && autoSrc.includes('kéo cùng pane mà đồ đổi chỗ')
  && autoSrc.includes('kéo vào tủ đầy mà không báo toast đầy')
  && autoSrc.includes("thiếu mục Cầm lên")
  && autoSrc.includes('Cầm lên rồi chạm pane tủ mà túi còn'), '');
check('autotest: thả stack >= 2 thì chọn "Tất cả" ở popup số lượng rồi mới kiểm chuyển đồ (đợt 30 lootsort: popup dragqty đợt 11, test đợt 9 chưa bấm nên đồ không chuyển)',
  autoSrc.includes('chooseAll(movedPlanks)') && autoSrc.includes('chooseAll(3)')
  && autoSrc.includes("popupBtn(`Tất cả (${qty})`)"), '');
check('wiring: check_autotest3d liệt kê dragdrop (dragdrop là test thứ 69)',
  checkAutotest.includes("'dragdrop'"), '');

// --- 5. Đăng ký check_all + pin cũ -------------------------------------------
check('check_all: đăng ký check_dragdrop3d sau check_ctxmenu3d',
  checkAll.includes('check_dragdrop3d.mjs')
  && checkAll.indexOf('check_dragdrop3d.mjs') > checkAll.indexOf('check_ctxmenu3d.mjs'), '');
check('scope: kéo-thả chỉ 2 pane [I] — modal loot [E] không đăng ký pointerdown',
  drag.includes("for (const listId of ['inv-list', 'inv2-loot-list'])") && !drag.includes("'loot-list'"), '');

console.log(`\ndragdrop3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
