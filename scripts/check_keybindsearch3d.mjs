// Tìm kiếm trong bảng đổi phím (Cài đặt) kiểu Project Zomboid
// (UI đợt 14): ô tìm kiếm trên bảng 28 hành động, lọc theo tên
// hành động + tên nhóm + id, không phân biệt hoa thường / có dấu
// hay không (tái dùng normSearchVi của craftsearch đợt 4 — inv2Match
// chỉ thường hoá, không bỏ dấu); nhóm nào không còn hành động khớp
// thì ẩn cả nhóm; không khớp gì thì báo trống; gõ rỗng hiện lại đủ
// 28; tìm kiếm nhớ theo phiên, không lưu save, không bump v5. Không
// đổi logic đổi phím (bindKey, hoán đổi khi trùng), không đổi keymap.
// Kèm guard bắt buộc: đang gõ trong ô nhập thì phím chữ không mở
// modal / không "Lấy tất cả" ('c' trong "chạy" từng mở modal chế
// tạo, 'i' trong "túi đồ" từng mở túi, 'e' trong ô tìm tủ từng
// "Lấy tất cả") — cùng lý do với guard [T] đã có từ đợt 5.
// Fail-on-old: FAILS on master 75f444a (no #set-keybind-search).
// Run: node scripts/check_keybindsearch3d.mjs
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

const out = join(tmpdir(), 'check-keybindsearch3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-keybindsearch3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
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
const kbSrc = readFileSync('src/renderer3d/keybindsearch3d.ts', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const renderKb = section(main3d, 'function renderKeybindRows', 'function refreshHintLine');
const keyHandler = section(main3d, "window.addEventListener('keydown', (e) => {", "if (anyModalOpen()) return;");

// --- 0. Thuần: keybindSearchMatch / filterKeybindActions --------------
check('pure: module không import three/DOM',
  !/from\s+['"]three['"]/.test(kbSrc) && !/\bdocument\./.test(kbSrc) && !/\bwindow\./.test(kbSrc), '');
check('pure: tái dùng normSearchVi của craftsearch (bỏ dấu, thường hoá)',
  kbSrc.includes("import { normSearchVi } from './craftsearch3d';"), '');
check('pure: "ngủ" chỉ khớp Ngủ trên đúng 28 hành động',
  m.filterKeybindActions(m.KEY_ACTIONS, 'ngủ').map((a) => a.id).join(',') === 'sleep',
  m.filterKeybindActions(m.KEY_ACTIONS, 'ngủ').map((a) => a.id).join(','));
check('pure: "ngu" (không dấu) khớp đúng như "ngủ"',
  m.filterKeybindActions(m.KEY_ACTIONS, 'ngu').map((a) => a.id).join(',') === 'sleep', '');
check('pure: "chạy" chỉ khớp Chạy',
  m.filterKeybindActions(m.KEY_ACTIONS, 'chạy').map((a) => a.id).join(',') === 'sprint', '');
check('pure: "di chuyển" (tên nhóm) khớp 4 phím đi + 3 phím chiến đấu',
  m.filterKeybindActions(m.KEY_ACTIONS, 'di chuyển').map((a) => a.id).join(',')
  === 'moveUp,moveDown,moveLeft,moveRight,sprint,sneak,attack',
  m.filterKeybindActions(m.KEY_ACTIONS, 'di chuyển').map((a) => a.id).join(','));
check('pure: "map" (id) khớp Bản đồ',
  m.filterKeybindActions(m.KEY_ACTIONS, 'map').map((a) => a.id).join(',') === 'map', '');
check('pure: "zzzz" không khớp hành động nào',
  m.filterKeybindActions(m.KEY_ACTIONS, 'zzzz').length === 0, '');
check('pure: chuỗi rỗng khớp đủ 28 hành động, giữ nguyên thứ tự',
  m.filterKeybindActions(m.KEY_ACTIONS, '').length === 28
  && m.filterKeybindActions(m.KEY_ACTIONS, '').map((a) => a.id).join(',') === m.KEY_ACTIONS.map((a) => a.id).join(','), '');
check('pure: dòng thông tin "Chó tha đồ / Múc nước" khớp theo tên',
  m.keybindSearchMatch({ label: 'Chó tha đồ / Múc nước', group: '' }, 'múc nước')
  && !m.keybindSearchMatch({ label: 'Chó tha đồ / Múc nước', group: '' }, 'ngủ'), '');

// --- 1. HTML: ô tìm kiếm trong modal Cài đặt ---------------------------
check('HTML: modal Cài đặt có input #set-keybind-search',
  indexHtml.includes('id="set-keybind-search"'), '');
check('HTML: #set-keybind-search dùng class .inv2-search như các ô tìm khác',
  indexHtml.includes('class="inv2-search" id="set-keybind-search"'), '');
check('HTML: #set-keybind-search nằm trong #modal-settings, trước #set-keys',
  indexHtml.indexOf('id="set-keybind-search"') > indexHtml.indexOf('id="modal-settings"')
  && indexHtml.indexOf('id="set-keybind-search"') < indexHtml.indexOf('id="set-keys"'), '');
check('HTML: index.html và 3d.html byte-identical',
  indexHtml === html3d, '');

// --- 2. Wiring: lọc trong renderKeybindRows + input ---------------------
check('wiring: renderKeybindRows lọc KEY_ACTIONS bằng keybindSearchMatch + keybindSearchQ',
  renderKb.includes('KEY_ACTIONS.filter((a) => keybindSearchMatch(a, keybindSearchQ))'), '');
check('wiring: nhóm chỉ vẽ khi còn hành động khớp (lastGroup theo danh sách đã lọc)',
  renderKb.includes('for (const a of shown)') && renderKb.includes("if (a.group !== lastGroup)"), '');
check('wiring: dòng thông tin Shift + E cũng lọc theo tìm kiếm',
  renderKb.includes("keybindSearchMatch({ label: 'Chó tha đồ / Múc nước', group: '' }, keybindSearchQ)"), '');
check('wiring: không khớp gì thì báo trống "Không tìm thấy phím tắt nào."',
  renderKb.includes("empty.textContent = 'Không tìm thấy phím tắt nào.'"), '');
check('wiring: gõ tìm kiếm gán keybindSearchQ rồi render lại bảng',
  main3d.includes('keybindSearchQ = keybindSearchEl.value') && main3d.includes('renderKeybindRows();'), '');
check('wiring: listener tìm kiếm có guard null (HTML cũ thiếu input thì chỉ mất tìm kiếm)',
  main3d.includes("keybindSearchEl?.addEventListener('input'"), '');
check('wiring: keybindSearchQ là state theo phiên, không lưu save (không có trong GameSettings)',
  !readFileSync('src/renderer3d/settings3d.ts', 'utf8').includes('keybindSearch'), '');

// --- 3. Guard: gõ trong ô nhập không mở modal / không "Lấy tất cả" -----
check('guard: handler phím toàn cục định nghĩa typingInField (INPUT/TEXTAREA/SELECT)',
  keyHandler.includes("const typingInField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';"), '');
for (const [name, frag] of [
  ['túi [I]', "if (e.code === kb().inventory && !typingInField)"],
  ['sức khỏe [H]', "if (e.code === kb().health && !typingInField)"],
  ['kỹ năng [K]', "if (e.code === kb().skills && !typingInField)"],
  ['chế tạo [C]', "if (e.code === kb().craft && !typingInField)"],
  ['nhật ký [J]', "if (e.code === kb().quest && !typingInField)"],
]) {
  check(`guard: mở modal ${name} bị chặn khi đang gõ`, keyHandler.includes(frag), '');
}
check('guard: [E] "Lấy tất cả" modal loot bị chặn khi đang gõ',
  keyHandler.includes("if (modalLoot.style.display === 'flex' && e.code === kb().interact && !typingInField)"), '');
check('guard: [E] "Lấy tất cả" modal túi 2-pane bị chặn khi đang gõ',
  keyHandler.includes("if (modalInv.style.display === 'flex' && e.code === kb().interact && !typingInField)"), '');
check('guard: [T] xoay tốc độ dùng chung typingInField (không tính tag riêng nữa)',
  keyHandler.includes('if (!typingInField) setTimeSpeed(nextTimeSpeed(timeSpeed));'), '');

// --- 4. Autotest keybindsearch (thứ 88) ----------------------------------
check('autotest: có test keybindsearch (NAMES + dispatch + method)',
  autoSrc.includes("'keybindsearch'") && autoSrc.includes('keybindsearch: () => this.autotestKeybindsearch()')
  && autoSrc.includes('async autotestKeybindsearch()'), '');
check('autotest: test mở Cài đặt từ pause, bảng đủ 28 dòng, ô tìm rỗng',
  autoSrc.includes("rowIds().length !== 28") && autoSrc.includes("searchEl().value !== ''"), '');
check('autotest: test kiểm "ngủ"/"ngu" chỉ còn Ngủ',
  autoSrc.includes("setSearch('ngủ')") && autoSrc.includes("setSearch('ngu')"), '');
check('autotest: test kiểm gõ C thật trong ô tìm không mở modal chế tạo',
  autoSrc.includes("pressInSearch('KeyC')") && autoSrc.includes("gõ C trong ô tìm mà modal chế tạo mở theo"), '');
check('autotest: test kiểm gõ I thật trong ô tìm không mở túi',
  autoSrc.includes("pressInSearch('KeyI')") && autoSrc.includes("gõ I trong ô tìm mà túi mở theo"), '');
check('autotest: test kiểm "di chuyển" đúng 7 dòng',
  autoSrc.includes("setSearch('di chuyển')") && autoSrc.includes("'moveUp,moveDown,moveLeft,moveRight,sprint,sneak,attack'"), '');
check('autotest: test kiểm "zzzz" báo trống + gõ rỗng lại đủ 28',
  autoSrc.includes("setSearch('zzzz')") && autoSrc.includes("document.querySelector('#set-keys .kb-empty')"), '');
check('autotest: test kiểm đóng/mở lại vẫn giữ từ tìm (nhớ theo phiên)',
  autoSrc.includes("đóng/mở lại mà mất từ tìm"), '');

// --- 5. Đăng ký check_all + pin cũ ---------------------------------------
check('check_all: đăng ký check_keybindsearch3d sau check_bartersearch3d',
  checkAll.includes('check_keybindsearch3d.mjs')
  && checkAll.indexOf('check_keybindsearch3d.mjs') > checkAll.indexOf('check_bartersearch3d.mjs'), '');
check('wiring: check_autotest3d liệt kê keybindsearch (keybindsearch là test thứ 88)',
  checkAutotest.includes("'keybindsearch'"), '');

console.log(`\nkeybindsearch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
