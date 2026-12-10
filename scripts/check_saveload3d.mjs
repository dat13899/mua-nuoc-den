// Nhiều ô save + màn Load kiểu Project Zomboid (UI đợt 6): 3 slot
// save (ô 1 dùng đúng key save cũ nên save hiện tại không mất),
// menu chính thêm màn Load liệt kê tên nhân vật + ngày sống +
// ngày/giờ trong game + độ khó + giờ lưu thật, nút Tiếp tục hiện
// ô chơi gần nhất, xóa ô + chơi mới ghi đè ô 1 đều hỏi xác nhận
// bằng modal theo theme game (không window.confirm/prompt native).
// Chết/thắng vẫn xóa đúng ô đang chơi (permadeath); format save v5
// + save registry dùng chung, không bump version.
// Fail-on-old: FAILS on master f22c521 (no saveload3d.ts).
// Run: node scripts/check_saveload3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-saveload3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-saveload3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const slSrc = readFileSync('src/renderer3d/saveload3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('saveload3d: no three import', !/from\s+['"]three['"]/.test(slSrc), 'imports three');
check('saveload3d: no document usage', !/\bdocument\./.test(slSrc), 'touches document');
check('saveload3d: no window usage', !/\bwindow\./.test(slSrc), 'touches window');
check('saveload3d: no localStorage usage (storage do main3d giữ)', !/\blocalStorage\b/.test(slSrc), 'touches localStorage');
check('saveload3d: exports slot consts + fns',
  m.SAVE_SLOT_COUNT === 3 && m.SAVE_KEY_BASE === 'hanoi_2026_3d_zomboid_v1'
  && typeof m.saveKeyForSlot === 'function' && typeof m.isSaveSlot === 'function'
  && typeof m.clampSaveSlot === 'function' && typeof m.saveSlotMeta === 'function'
  && typeof m.mostRecentSlot === 'function', '');

// --- 1. Logic thuần: key theo ô + meta + ô gần nhất ----------------------
check('key: ô 1 = key cũ (migration), ô 2/3 = key cũ + hậu tố',
  m.saveKeyForSlot(1) === 'hanoi_2026_3d_zomboid_v1'
  && m.saveKeyForSlot(2) === 'hanoi_2026_3d_zomboid_v1_slot2'
  && m.saveKeyForSlot(3) === 'hanoi_2026_3d_zomboid_v1_slot3', '');
check('isSaveSlot: chỉ 1..3',
  m.isSaveSlot(1) && m.isSaveSlot(3) && !m.isSaveSlot(0) && !m.isSaveSlot(4) && !m.isSaveSlot(1.5), '');
check('clamp: lạ → 1, quá → 3, hợp lệ giữ nguyên',
  m.clampSaveSlot(9) === 3 && m.clampSaveSlot(0) === 1 && m.clampSaveSlot(NaN) === 1 && m.clampSaveSlot(2) === 2, '');
check('nhãn độ khó: Sinh tồn / Khó / Ác mộng',
  m.SAVE_DIFF_LABEL.normal === 'Sinh tồn' && m.SAVE_DIFF_LABEL.hard === 'Khó'
  && m.SAVE_DIFF_LABEL.apocalypse === 'Ác mộng', JSON.stringify(m.SAVE_DIFF_LABEL));
const payload = { v: 5, state: { charName: 'An', day: 7, gameMinutes: 630, difficulty: 'hard', zoneSlug: 'hoang-cau' }, savedAt: 1700000000000, mapFp: 'x' };
const meta = m.saveSlotMeta(2, payload);
check('meta: rút đúng tên/ngày/phút/độ khó/giờ lưu từ payload v5',
  !!meta && meta.slot === 2 && meta.charName === 'An' && meta.day === 7
  && meta.gameMinutes === 630 && meta.difficulty === 'hard' && meta.savedAt === 1700000000000,
  JSON.stringify(meta));
check('meta: payload hỏng / thiếu state → null',
  m.saveSlotMeta(1, null) === null && m.saveSlotMeta(1, {}) === null
  && m.saveSlotMeta(1, { state: null }) === null, '');
check('meta: tên trống → "Nhân vật", độ khó lạ → normal, phút kẹp 0..1439',
  m.saveSlotMeta(1, { state: { charName: '  ', day: 0, gameMinutes: 9999, difficulty: 'x' }, savedAt: 5 })?.charName === 'Nhân vật'
  && m.saveSlotMeta(1, { state: { charName: 'A', day: 0, gameMinutes: 9999, difficulty: 'x' }, savedAt: 5 })?.difficulty === 'normal'
  && m.saveSlotMeta(1, { state: { charName: 'A', day: 0, gameMinutes: 9999, difficulty: 'x' }, savedAt: 5 })?.gameMinutes === 1439
  && m.saveSlotMeta(1, { state: { charName: 'A', day: 0, gameMinutes: 9999, difficulty: 'x' }, savedAt: 5 })?.day === 1, '');
check('mostRecentSlot: ô có savedAt lớn nhất, hết trống → null',
  m.mostRecentSlot([null, { slot: 2, savedAt: 100 }, { slot: 3, savedAt: 50 }]) === 2
  && m.mostRecentSlot([null, null, null]) === null
  && m.mostRecentSlot([{ slot: 1, savedAt: 9 }, null, null]) === 1, '');

// --- 2. Wiring main3d: ô đang chơi + đọc/ghi/xóa theo ô ------------------
check('main3d: import saveload3d (key/meta/mostRecent/clamp)',
  main3d.includes("from './saveload3d'") && main3d.includes('saveKeyForSlot')
  && main3d.includes('saveSlotMeta') && main3d.includes('mostRecentSlot')
  && main3d.includes('clampSaveSlot'), '');
check('main3d: currentSaveSlot mặc định 1',
  main3d.includes('let currentSaveSlot = 1;'), '');
check('main3d: saveGame ghi vào key của ô đang chơi (không còn setItem SAVE_KEY)',
  main3d.includes('localStorage.setItem(saveKeyForSlot(currentSaveSlot), payload)')
  && !main3d.includes('localStorage.setItem(SAVE_KEY, payload)'), '');
check('main3d: readSaveSlot theo ô + readSave = ô 1',
  main3d.includes('function readSaveSlot(slot: number)') && main3d.includes('localStorage.getItem(saveKeyForSlot(slot))')
  && main3d.includes('function readSave(): Record<string, unknown> | null {\n  return readSaveSlot(1);'), '');
check('main3d: discardBadSaveSlot + boot dọn cả ô 2/3',
  main3d.includes('function discardBadSaveSlot(slot: number)')
  && main3d.includes('discardBadSaveSlot(2)') && main3d.includes('discardBadSaveSlot(3)'), '');
check('main3d: chết/thắng giữ removeItem(SAVE_KEY) + xóa thêm ô đang chơi',
  count(main3d, 'localStorage.removeItem(SAVE_KEY)') >= 3
  && count(main3d, 'localStorage.removeItem(saveKeyForSlot(currentSaveSlot))') === 2, '');
check('main3d: chơi mới về ô 1 + requestStartNewCharacter hỏi ghi đè',
  main3d.includes('currentSaveSlot = 1;') && main3d.includes('function requestStartNewCharacter()')
  && main3d.includes("document.getElementById('create-start')!.addEventListener('click', () => requestStartNewCharacter());"), '');
check('main3d: nút Tiếp tục theo ô gần nhất + refreshMenuContinue',
  main3d.includes('function refreshMenuContinue()') && main3d.includes('mostRecentSaveSlot()')
  && main3d.includes('await continueFromSlot(slot);'), '');
check('main3d: màn Load (open/close/render + nút Tải/Xóa theo data-*)',
  main3d.includes('function openLoadScreen()') && main3d.includes('function closeLoadScreen()')
  && main3d.includes('function renderLoadScreen()') && main3d.includes('data-load')
  && main3d.includes('data-del') && main3d.includes("document.getElementById('menu-load')!.addEventListener('click', () => openLoadScreen());"), '');
const loadRender = main3d.slice(main3d.indexOf('function renderLoadScreen()'), main3d.indexOf('function openLoadScreen()'));
check('main3d: màn Load dựng bằng textContent (tên do người chơi gõ, không innerHTML)',
  loadRender.includes('textContent') && !loadRender.includes('innerHTML'), '');
check('main3d: modal xác nhận theme game (showConfirm/cancelConfirm + OK/Hủy + Esc hủy)',
  main3d.includes('function showConfirm(') && main3d.includes('function cancelConfirm()')
  && main3d.includes("document.getElementById('confirm-ok')!.addEventListener('click'")
  && main3d.includes("document.getElementById('confirm-cancel')!.addEventListener('click', () => cancelConfirm());")
  && main3d.includes("modalConfirm.style.display === 'flex') { cancelConfirm(); return; }"), '');
check('main3d: modalConfirm trong ALL_MODALS + Enter bị chặn khi confirm mở',
  main3d.includes('modalWin, modalConfirm];') && main3d.includes("modalConfirm.style.display !== 'flex'"), '');
check('main3d: KHÔNG dùng window.confirm; window.prompt chỉ còn đúng 1 chỗ co-op cũ (không thêm hộp thoại native mới)',
  !main3d.includes('window.confirm') && count(main3d, 'window.prompt') === 1, `prompt count=${count(main3d, 'window.prompt')}`);
check('main3d: enterPlayingPhase ẩn cả màn Load',
  main3d.includes("screenLoad.style.display = 'none';"), '');
check('save3d: slot chỉ là key khác nhau — không fragment mới, không bump version',
  !save3d.includes('saveSlot') && !save3d.includes('slot2') && !save3d.includes('currentSaveSlot'), '');

// --- 3. HTML: nút Tải + màn Load + modal xác nhận + CSS -------------------
check('index.html: nút Tải lượt chơi ở menu chính',
  indexHtml.includes('id="menu-load"') && indexHtml.includes('Tải lượt chơi đã lưu'), '');
check('index.html: màn Load #screen-load + #load-list + #load-back',
  indexHtml.includes('id="screen-load"') && indexHtml.includes('id="load-list"')
  && indexHtml.includes('id="load-back"'), '');
check('index.html: modal xác nhận #modal-confirm + tiêu đề/nội dung/OK/Hủy',
  indexHtml.includes('id="modal-confirm"') && indexHtml.includes('id="confirm-title"')
  && indexHtml.includes('id="confirm-text"') && indexHtml.includes('id="confirm-ok"')
  && indexHtml.includes('id="confirm-cancel"'), '');
check('index.html: CSS block marker UI đợt 6 + .load-slot',
  indexHtml.includes('/* UI đợt 6 — nhiều ô save + màn Load kiểu Zomboid') && indexHtml.includes('.load-slot'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 4. Autotest saveload (thứ 54) ----------------------------------------
check('autotest: có test saveload (NAMES + dispatch + method)',
  autoSrc.includes("'saveload'") && autoSrc.includes('saveload: () => this.autotestSaveload()')
  && autoSrc.includes('async autotestSaveload()'), '');
check('autotest: host lộ hook ô save + màn Load + modal xác nhận',
  autoSrc.includes('currentSaveSlot: number;') && autoSrc.includes('saveKeyForSlot(slot: number): string;')
  && autoSrc.includes('readSaveSlot(slot: number)') && autoSrc.includes('listSaveSlotMetas()')
  && autoSrc.includes('continueFromSlot(slot: number)') && autoSrc.includes('openLoadScreen()')
  && autoSrc.includes('renderLoadScreen()') && autoSrc.includes('modalConfirm: HTMLElement;')
  && autoSrc.includes('screenLoad: HTMLElement;') && autoSrc.includes('menuContinueBtn: HTMLElement;')
  && main3d.includes('get currentSaveSlot() { return currentSaveSlot; }'), '');
check('autotest: test lưu 2 ô + tải đúng ô + xóa Hủy/OK + chơi mới hỏi ghi đè',
  autoSrc.includes('Người Chơi Ô Hai') && autoSrc.includes('data-load="2"')
  && autoSrc.includes('data-del="2"') && autoSrc.includes("getElementById('confirm-cancel')")
  && autoSrc.includes("getElementById('confirm-ok')") && autoSrc.includes('bấm Hủy mà ô 2 vẫn bị xóa')
  && autoSrc.includes('bấm OK xóa mà ô 2 vẫn còn') && autoSrc.includes('không hỏi xác nhận ghi đè'), '');
check('autotest: test dọn sạch cả 3 ô ở đầu + cuối (không nhiễm test sau)',
  autoSrc.includes('for (let s = 1; s <= 3; s++) h.deleteSaveSlot(s);'), '');
check('wiring: check_autotest3d pin 100 test (saveload là test thứ 54)',
  checkAutotest.includes('length === 100') && checkAutotest.includes("'saveload'"), '');
// --- 5. Đăng ký check_all --------------------------------------------------
check('check_all: đăng ký check_saveload3d sau check_timespeed3d',
  checkAll.includes('check_saveload3d.mjs')
  && checkAll.indexOf('check_saveload3d.mjs') > checkAll.indexOf('check_timespeed3d.mjs'), '');

console.log(`\nsaveload3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
