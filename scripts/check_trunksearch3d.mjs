// Tìm kiếm + sort + chọn số lượng modal cốp xe kiểu Project Zomboid
// (UI đợt 14): mỗi phía (trong cốp / túi của bạn) có ô tìm kiếm +
// dropdown Sắp xếp riêng, tái dùng INV_SORTS + comparator của loot
// đợt 10 và inv2Match — cùng mẫu trader đợt 12 / barter đợt 13;
// Cất/Lấy stack >= 2 thì hỏi 1 / một nửa / tất cả qua popup dragqty
// (tái dùng div #drag-qty + CSS .dq-*), stack 1 cái thì chuyển luôn
// như cũ. Sort chỉ đổi cách hiển thị, v.trunk / inv.stacks gốc không
// đổi; tìm kiếm + sort nhớ theo phiên, không lưu save, không bump v5.
// Không đổi logic cân cốp/trần túi, không đổi kho cốp.
// Fail-on-old: FAILS on master 75f444a (no #trunk-search-player).
// Run: node scripts/check_trunksearch3d.mjs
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

const out = join(tmpdir(), 'check-trunksearch3d-bundle.mjs');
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
const checkDragqty = readFileSync('scripts/check_dragqty3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const vehicleModal = section(main3d, 'function renderVehicleModal', 'function toggleVehicle');
const trunkSortFn = section(main3d, 'function renderTrunkSort', 'function performTrunkTransfer');
const trunkQty = section(main3d, 'function openTrunkQtyPopup', 'function endDragVisual');
const closeAll = section(main3d, 'function closeAllModals(): void {', 'function hideInteractPrompt');

// --- 0. Tĩnh: dùng chung INV_SORTS + inv2Match + compareInvStacks -------
check('INV_SORTS: 4 lựa chọn dùng chung (Thứ tự nhặt đầu tiên)',
  m.INV_SORTS.map((s) => s.id).join(',') === 'added,name,weight,kind', JSON.stringify(m.INV_SORTS));
check('renderTrunkSort: nạp option từ INV_SORTS (không hard-code list riêng)',
  trunkSortFn.includes('INV_SORTS.map((s) => `<option value="${s.id}">${s.label}</option>`)'), '');
check('renderTrunkSort: 2 phía riêng (trunk/player), không dùng chung 1 select',
  trunkSortFn.includes("side === 'trunk' ? 'trunk-sort-trunk' : 'trunk-sort-player'"), '');

// --- 1. HTML: ô tìm kiếm + dropdown sort 2 phía trong modal cốp ---------
for (const [side, qId, sId, listId] of [['trunk', 'trunk-search-trunk', 'trunk-sort-trunk', 'vehicle-trunk-list'], ['player', 'trunk-search-player', 'trunk-sort-player', 'vehicle-inv-list']]) {
  check(`HTML: modal cốp có input #${qId}`,
    indexHtml.includes(`id="${qId}"`), '');
  check(`HTML: #${qId} nằm trong #modal-vehicle, trước list phía ${side}`,
    indexHtml.indexOf(`id="${qId}"`) > indexHtml.indexOf('id="modal-vehicle"')
    && indexHtml.indexOf(`id="${qId}"`) < indexHtml.indexOf(`id="${listId}"`), '');
  check(`HTML: #${qId} dùng class .inv2-search như trader/barter`,
    indexHtml.includes(`class="inv2-search" id="${qId}"`), '');
  check(`HTML: modal cốp có select #${sId}`,
    indexHtml.includes(`id="${sId}"`), '');
  check(`HTML: #${sId} nằm trong #modal-vehicle, trước list phía ${side}`,
    indexHtml.indexOf(`id="${sId}"`) > indexHtml.indexOf('id="modal-vehicle"')
    && indexHtml.indexOf(`id="${sId}"`) < indexHtml.indexOf(`id="${listId}"`), '');
  check(`HTML: #${sId} dùng class .inv2-sort như 2 pane [I]`,
    indexHtml.includes(`class="inv2-sort" id="${sId}"`), '');
}
check('HTML: khối cốp tĩnh #vehicle-trunk-wrap nằm trong #modal-vehicle, mặc định ẩn',
  indexHtml.includes('id="vehicle-trunk-wrap"') && indexHtml.includes('id="vehicle-trunk-wrap" style="display:none;"'), '');
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');
check('CSS: modal cốp nới max-height 88vh (nút Quay lại hiện trọn khi túi đầy)',
  indexHtml.includes('#modal-vehicle .modal-card { max-height: 88vh; }'), '');

// --- 2. Wiring: renderTrunkSort + lọc/sort danh sách hiển thị ------------
check('wiring: renderVehicleModal gọi renderTrunkSort cả 2 phía',
  vehicleModal.includes("renderTrunkSort('trunk');") && vehicleModal.includes("renderTrunkSort('player');"), '');
check('wiring: đổi sort 1 phía gán trunkSort[side] rồi render lại modal',
  trunkSortFn.includes('trunkSort[side] = sel.value as InvSortId') && trunkSortFn.includes('renderVehicleModal();'), '');
check('wiring: renderTrunkSort đồng bộ value theo trunkSort[side] (nhớ theo phiên)',
  trunkSortFn.includes('sel.value = trunkSort[side];'), '');
check('wiring: cốp lọc bằng inv2Match với trunkFilter.trunk',
  vehicleModal.includes('inv2Match(st.id, trunkFilter.trunk)'), '');
check('wiring: túi lọc bằng inv2Match với trunkFilter.player',
  vehicleModal.includes('inv2Match(st.id, trunkFilter.player)'), '');
check('wiring: cốp sort bằng compareInvStacks + trunkSort.trunk',
  vehicleModal.includes('compareInvStacks(a, b, trunkSort.trunk, ITEMS)'), '');
check('wiring: túi sort bằng compareInvStacks + trunkSort.player',
  vehicleModal.includes('compareInvStacks(a, b, trunkSort.player, ITEMS)'), '');
check('wiring: Thứ tự nhặt giữ nguyên thứ tự cốp / túi (chỉ sort khi khác added)',
  vehicleModal.includes("if (trunkSort.trunk !== 'added')") && vehicleModal.includes("if (trunkSort.player !== 'added')"), '');
check('wiring: sort KHÔNG đổi v.trunk / inv.stacks gốc (không sort trực tiếp)',
  !vehicleModal.includes('v.trunk.sort(') && !vehicleModal.includes('inv.stacks.sort('), '');
check('wiring: tìm không khớp cốp có dòng báo rõ',
  vehicleModal.includes('Không món nào khớp'), '');
check('wiring: cốp trống (không tìm) vẫn báo đúng câu cũ',
  vehicleModal.includes('đang trống.</div>'), '');
check('wiring: túi trống (không tìm) vẫn báo đúng câu cũ',
  vehicleModal.includes('Túi đang trống.</div>'), '');
check('wiring: gõ tìm kiếm cốp gán trunkFilter.trunk.q rồi render lại',
  main3d.includes('trunkFilter.trunk.q = trunkSearchTrunk.value') && main3d.includes('renderVehicleModal();'), '');
check('wiring: gõ tìm kiếm túi gán trunkFilter.player.q rồi render lại',
  main3d.includes('trunkFilter.player.q = trunkSearchPlayer.value'), '');
check('wiring: nút Cất/Lấy vẫn dùng đúng data-trunk-store/take sau lọc/sort (id món, không idx)',
  vehicleModal.includes('data-trunk-take="${st.id}"') && vehicleModal.includes('data-trunk-store="${st.id}"'), '');
check('wiring: chế độ cốp dùng khối tĩnh #vehicle-trunk-wrap, chế độ chính dùng #vehicle-body',
  vehicleModal.includes("trunkWrap.style.display = 'block'") && vehicleModal.includes("trunkWrap.style.display = 'none'")
  && vehicleModal.includes("body.style.display = 'none'") && vehicleModal.includes("body.style.display = '';"), '');
check('wiring: nút Quay lại menu xe là nút tĩnh, wire 1 lần ở boot (không cộng dồn listener)',
  main3d.includes("document.getElementById('vehicle-back-btn')?.addEventListener('click'"), '');

// --- 3. Chọn số lượng Cất/Lấy cốp xe (tái dùng popup dragqty) -------------
check('qty: Cất/Lấy stack >= 2 thì hỏi (dragNeedsQtyChoice), stack 1 thì chuyển luôn',
  vehicleModal.includes('if (dragNeedsQtyChoice(st.qty)) openTrunkQtyPopup(')
  && vehicleModal.includes("else performTrunkTransfer(v, id, 'take', st.qty);")
  && vehicleModal.includes("else performTrunkTransfer(v, id, 'store', st.qty);"), '');
check('qty: openTrunkQtyPopup có tiêu đề chiều chuyển + tên × số lượng, 3 nút theo dragQtyOptions + nút Hủy',
  trunkQty.includes("function openTrunkQtyPopup(id: string, name: string, qty: number, dir: 'store' | 'take', x: number, y: number): void")
  && trunkQty.includes('for (const opt of dragQtyOptions(qty))')
  && trunkQty.includes("b.setAttribute('data-qty-mode', opt.mode)")
  && trunkQty.includes("cancel.textContent = '✕ Hủy'")
  && trunkQty.includes('if (pending && activeVehicle) performTrunkTransfer(activeVehicle, pending.id, pending.dir, opt.qty);'), '');
check('qty: popup cốp dùng đúng div #drag-qty + CSS .dq-* của dragqty',
  trunkQty.includes("dragQtyEl.innerHTML = ''") && trunkQty.includes("title.className = 'dq-title'")
  && trunkQty.includes("btns.className = 'dq-btns'") && trunkQty.includes("cancel.className = 'dq-btn dq-cancel'"), '');
check('qty: performTrunkTransfer kẹp theo chỗ trống cốp / trần túi (chọn vượt chỗ thì chỉ chuyển số vừa)',
  main3d.includes("const fit = Math.min(qty, st.qty, Math.floor((state.maxWeight - totalWeight() + 0.01) / w));")
  && main3d.includes("const fit = Math.min(qty, st.qty, Math.floor((cap - used + 0.01) / w));"), '');
check('qty: performTrunkTransfer giữ đúng luật cũ (trunkRemove/trunkAdd, phụ tùng 75%, toast, render + save)',
  main3d.includes('function performTrunkTransfer(v: Vehicle3D, id: string, dir: ')
  && main3d.includes('trunkRemove(v.trunk, id, fit) && addItem(id, fit)')
  && main3d.includes('trunkAdd(v.trunk, v.kind, id, fit,')
  && main3d.includes('ledgerPush(carPartConds, id, CARPARTS3D.lootInstallCond)'), '');
check('qty: Hủy / Esc / bấm ngoài / đóng modal đều hủy popup cốp, không chuyển đồ',
  trunkQty.includes('function cancelTrunkQty(): void')
  && trunkQty.includes('trunkQtyPending = null;')
  && main3d.includes("if (trunkQtyPending && e.code === 'Escape') { cancelTrunkQty(); e.stopPropagation(); }")
  && main3d.includes("if (!trunkQtyPending) return;")
  && closeAll.includes('cancelTrunkQty();'), '');
check('qty: popup cốp có pending riêng (không dùng chung dragQtyPending, không chạm guard dragqty)',
  main3d.includes('let trunkQtyPending: { id: string; name: string; qty: number; dir: ')
  && main3d.includes('if (!dragQtyPending) return;')
  && checkDragqty.includes("drag.indexOf('if (!dragQtyPending) return;')"), '');

// --- 4. Autotest trunksearch (thứ 89) --------------------------------------
check('autotest: có test trunksearch (NAMES + dispatch + method)',
  autoSrc.includes("'trunksearch'") && autoSrc.includes('trunksearch: () => this.autotestTrunksearch()')
  && autoSrc.includes('async autotestTrunksearch()'), '');
check('autotest: test mở cốp bằng E thật cạnh xe không cần chìa + nút Mở cốp',
  autoSrc.includes("!needsHotwire(vv)") && autoSrc.includes('[data-open-trunk]'), '');
check('autotest: test kiểm đủ 4 lựa chọn sort cả 2 phía + mặc định Thứ tự nhặt',
  autoSrc.includes("'trunk-sort-trunk'") && autoSrc.includes("'trunk-sort-player'")
  && autoSrc.includes("opts !== 'added,name,weight,kind'"), '');
check('autotest: test kiểm tìm túi "đạn" chỉ còn đạn, phía cốp không đổi',
  autoSrc.includes("setSearch('trunk-search-player', 'đạn')") && autoSrc.includes("tìm túi mà phía cốp cũng đổi"), '');
check('autotest: test kiểm sort túi Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'beer,scrap,noodles,canned_food,rice,ammo9,cigarettes'"), '');
check('autotest: test kiểm sort túi Tên đúng thứ tự',
  autoSrc.includes("'rice,noodles,beer,scrap,ammo9,canned_food,cigarettes'"), '');
check('autotest: test kiểm sort cốp Nặng nhất đúng thứ tự cân giảm dần',
  autoSrc.includes("'canned_food,plank,katana,bandage,ammo9'"), '');
check('autotest: test kiểm sort chỉ đổi hiển thị, inv.stacks gốc giữ nguyên',
  autoSrc.includes('sort làm đổi cả inv.stacks gốc'), '');
check('autotest: test kiểm cất đạn chọn Một nửa (5) thì đúng 5 vào cốp + 5 ở lại',
  autoSrc.includes("button[data-qty-mode=\"half\"]") && autoSrc.includes("Một nửa (5)"), '');
check('autotest: test kiểm lấy đạn chọn 1 thì đúng 1 ra túi, Hủy không chuyển, stack 1 chuyển luôn',
  autoSrc.includes("button[data-qty-mode=\"one\"]") && autoSrc.includes("hủy cất bia mà túi còn")
  && autoSrc.includes("cất đồ hộp ×1 mà popup lại mở"), '');
check('autotest: test kiểm đóng/mở lại vẫn giữ tìm kiếm + sort (nhớ theo phiên)',
  autoSrc.includes("đóng/mở lại mà mất từ tìm túi") && autoSrc.includes("đóng/mở lại mà mất sort túi Nặng nhất"), '');

// --- 5. Đăng ký check_all + pin cũ -----------------------------------------
check('check_all: đăng ký check_trunksearch3d sau check_bartersearch3d',
  checkAll.includes('check_trunksearch3d.mjs')
  && checkAll.indexOf('check_trunksearch3d.mjs') > checkAll.indexOf('check_bartersearch3d.mjs'), '');
check('wiring: check_autotest3d pin 102 test (trunksearch là test thứ 89)',
  checkAutotest.includes('length === 102') && autoSrc.includes("'trunksearch',"), '');

console.log(`\ntrunksearch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
