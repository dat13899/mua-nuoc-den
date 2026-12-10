// Đổi phím tắt kiểu Project Zomboid (UI đợt 7): 28 hành động gán
// được trong Cài đặt, mặc định = phím cũ; trùng phím thì hoán đổi;
// Esc/Enter/Tab cố định, không gán được; keymap lưu cùng cài đặt
// (localStorage), không động save game, không bump v5.
// Fail-on-old: FAILS on master 08632ac (no keybind3d.ts).
// Run: node scripts/check_keybind3d.mjs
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

const out = join(tmpdir(), 'check-keybind3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-keybind3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const kbSrc = readFileSync('src/renderer3d/keybind3d.ts', 'utf8');
const setSrc = readFileSync('src/renderer3d/settings3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('keybind3d: no three import', !/from\s+['"]three['"]/.test(kbSrc), 'imports three');
check('keybind3d: no document usage', !/\bdocument\./.test(kbSrc), 'touches document');
check('keybind3d: no window usage', !/\bwindow\./.test(kbSrc), 'touches window');
check('keybind3d: exports keymap + helpers',
  Array.isArray(m.KEY_ACTION_IDS) && typeof m.DEFAULT_KEYMAP === 'object'
  && Array.isArray(m.KEY_ACTIONS) && Array.isArray(m.RESERVED_CODES)
  && typeof m.bindKey === 'function' && typeof m.hotbarSlotForCode === 'function'
  && typeof m.isBindableCode === 'function' && typeof m.keyLabel === 'function'
  && typeof m.sanitizeKeymap === 'function', '');

// --- 1. Logic thuần: 28 hành động, mặc định = phím cũ --------------------
check('actions: đúng 28 hành động',
  m.KEY_ACTION_IDS.length === 28 && m.KEY_ACTIONS.length === 28
  && new Set(m.KEY_ACTION_IDS).size === 28, `got ${m.KEY_ACTION_IDS.length}`);
check('defaults: phím cũ giữ nguyên (WASD/I/H/K/C/J/T/E/B/Z/V/R/F/M/Q/Ctrl/Space/Shift/PgUp/PgDn/1-5)',
  m.DEFAULT_KEYMAP.moveUp === 'KeyW' && m.DEFAULT_KEYMAP.moveDown === 'KeyS'
  && m.DEFAULT_KEYMAP.moveLeft === 'KeyA' && m.DEFAULT_KEYMAP.moveRight === 'KeyD'
  && m.DEFAULT_KEYMAP.sprint === 'ShiftLeft' && m.DEFAULT_KEYMAP.sneak === 'ControlLeft'
  && m.DEFAULT_KEYMAP.attack === 'Space' && m.DEFAULT_KEYMAP.interact === 'KeyE'
  && m.DEFAULT_KEYMAP.inventory === 'KeyI' && m.DEFAULT_KEYMAP.health === 'KeyH'
  && m.DEFAULT_KEYMAP.skills === 'KeyK' && m.DEFAULT_KEYMAP.craft === 'KeyC'
  && m.DEFAULT_KEYMAP.quest === 'KeyJ' && m.DEFAULT_KEYMAP.timespeed === 'KeyT'
  && m.DEFAULT_KEYMAP.hotbar1 === 'Digit1' && m.DEFAULT_KEYMAP.hotbar5 === 'Digit5'
  && m.DEFAULT_KEYMAP.floorUp === 'PageUp' && m.DEFAULT_KEYMAP.floorDown === 'PageDown'
  && m.DEFAULT_KEYMAP.barricade === 'KeyB' && m.DEFAULT_KEYMAP.sleep === 'KeyZ'
  && m.DEFAULT_KEYMAP.vehicle === 'KeyV' && m.DEFAULT_KEYMAP.fuel === 'KeyR'
  && m.DEFAULT_KEYMAP.flashlight === 'KeyF' && m.DEFAULT_KEYMAP.map === 'KeyM'
  && m.DEFAULT_KEYMAP.cameraRotate === 'KeyQ', JSON.stringify(m.DEFAULT_KEYMAP));
check('defaults: không trùng phím',
  new Set(Object.values(m.DEFAULT_KEYMAP)).size === 28, '');
check('labels: KeyW→W, Digit1→1, Shift→Shift, Ctrl→Ctrl, PgUp→PgUp, ↑ cho mũi tên',
  m.keyLabel('KeyW') === 'W' && m.keyLabel('Digit1') === '1' && m.keyLabel('KeyQ') === 'Q'
  && m.keyLabel('ShiftLeft') === 'Shift' && m.keyLabel('ShiftRight') === 'Shift'
  && m.keyLabel('ControlLeft') === 'Ctrl' && m.keyLabel('Space') === 'Space'
  && m.keyLabel('PageUp') === 'PgUp' && m.keyLabel('PageDown') === 'PgDn'
  && m.keyLabel('ArrowUp') === '↑' && m.keyLabel('ArrowLeft') === '←', '');
check('bindable: Esc/Enter/Tab/Meta không gán được, phím thường gán được',
  !m.isBindableCode('Escape') && !m.isBindableCode('Enter') && !m.isBindableCode('Tab')
  && !m.isBindableCode('MetaLeft') && !m.isBindableCode('') && !m.isBindableCode('xxx')
  && m.isBindableCode('KeyU') && m.isBindableCode('F1') && m.isBindableCode('Numpad1')
  && m.isBindableCode('ShiftLeft') && m.isBindableCode('ArrowUp'), '');
check('bindKey: gán phím trống thì đổi, gán đúng phím cũ thì giữ nguyên map',
  m.bindKey(m.DEFAULT_KEYMAP, 'inventory', 'KeyU').map.inventory === 'KeyU'
  && m.bindKey(m.DEFAULT_KEYMAP, 'inventory', 'KeyU').swappedWith === null
  && m.bindKey(m.DEFAULT_KEYMAP, 'inventory', 'KeyI').map === m.DEFAULT_KEYMAP
  && m.bindKey(m.DEFAULT_KEYMAP, 'inventory', 'Escape').map === m.DEFAULT_KEYMAP, '');
check('bindKey: trùng phím thì hoán đổi 2 hành động (không mất phím)',
  (() => {
    const r = m.bindKey(m.DEFAULT_KEYMAP, 'health', 'KeyI');
    return r.map.health === 'KeyI' && r.map.inventory === 'KeyH' && r.swappedWith === 'inventory'
      && new Set(Object.values(r.map)).size === 28;
  })(), '');
check('bindKey: không sửa map cũ (trả map mới)',
  (() => {
    const before = JSON.stringify(m.DEFAULT_KEYMAP);
    m.bindKey(m.DEFAULT_KEYMAP, 'health', 'KeyI');
    return JSON.stringify(m.DEFAULT_KEYMAP) === before;
  })(), '');
check('sanitize: null/lạ → mặc định; mã lạ → mặc định của hành động đó',
  JSON.stringify(m.sanitizeKeymap(null)) === JSON.stringify(m.DEFAULT_KEYMAP)
  && JSON.stringify(m.sanitizeKeymap('x')) === JSON.stringify(m.DEFAULT_KEYMAP)
  && m.sanitizeKeymap({ inventory: 'Escape' }).inventory === 'KeyI'
  && m.sanitizeKeymap({ inventory: 'xxx' }).inventory === 'KeyI', '');
check('sanitize: hoán đổi hợp lệ giữ nguyên (Túi=H, Sức khỏe=I)',
  (() => {
    const s = m.sanitizeKeymap({ inventory: 'KeyH', health: 'KeyI' });
    return s.inventory === 'KeyH' && s.health === 'KeyI' && new Set(Object.values(s)).size === 28;
  })(), '');
check('sanitize: trùng phím trong dữ liệu → không trùng ở kết quả, hành động trước thắng',
  (() => {
    const s = m.sanitizeKeymap({ inventory: 'KeyU', health: 'KeyU' });
    return s.inventory === 'KeyU' && s.health === 'KeyH' && new Set(Object.values(s)).size === 28;
  })(), '');
check('hotbarSlotForCode: Digit1-5 → 0-4, phím khác → -1',
  m.hotbarSlotForCode(m.DEFAULT_KEYMAP, 'Digit1') === 0
  && m.hotbarSlotForCode(m.DEFAULT_KEYMAP, 'Digit5') === 4
  && m.hotbarSlotForCode(m.DEFAULT_KEYMAP, 'KeyE') === -1
  && m.hotbarSlotForCode({ ...m.DEFAULT_KEYMAP, hotbar2: 'KeyU' }, 'KeyU') === 1, '');

// --- 2. settings3d: keymap trong GameSettings -----------------------------
check('settings3d: GameSettings có keymap + DEFAULT_SETTINGS có keymap mặc định',
  setSrc.includes('keymap: Keymap') && setSrc.includes("keymap: { ...DEFAULT_KEYMAP }")
  && setSrc.includes("import { DEFAULT_KEYMAP, sanitizeKeymap, type Keymap } from './keybind3d';"), '');
check('settings3d: sanitizeSettings dùng sanitizeKeymap',
  setSrc.includes('keymap: sanitizeKeymap(o.keymap)'), '');
check('settings3d: keymap KHÔNG động tới save game',
  !saveSrc.includes('keymap') && !saveSrc.includes('Keymap'), 'keymap in save3d');

// --- 3. Wiring main3d: handler đọc qua keymap ------------------------------
check('main3d: import keybind3d (bindKey/hotbarSlotForCode/isBindableCode/keyLabel/KEY_ACTIONS)',
  main3d.includes("from './keybind3d'") && main3d.includes('bindKey')
  && main3d.includes('hotbarSlotForCode') && main3d.includes('isBindableCode')
  && main3d.includes('keyLabel') && main3d.includes('KEY_ACTIONS'), '');
check('main3d: helper kb()/kbDown()/held*/sprintHeld()/isSneakKey()',
  main3d.includes('const kb = (): Keymap => settings.keymap')
  && main3d.includes('const kbDown = (a: KeyAction): boolean => keys.has(kb()[a])')
  && main3d.includes("const sprintHeld = (): boolean => kbDown('sprint')")
  && main3d.includes('const isSneakKey = (e: KeyboardEvent): boolean'), '');
check('main3d: Esc/Enter cố định, không qua keymap',
  main3d.includes("if (e.code === 'Escape' && modalSettings.style.display === 'flex') { closeSettingsBack(); return; }")
  && main3d.includes("if (gamePhase === 'menu' && e.code === 'Enter'"), '');
check('main3d: modal phím đọc qua kb() (I/H/K/C/J/T/E)',
  main3d.includes("e.code === kb().inventory") && main3d.includes("e.code === kb().health")
  && main3d.includes("e.code === kb().skills") && main3d.includes("e.code === kb().craft")
  && main3d.includes("e.code === kb().quest") && main3d.includes("e.code === kb().timespeed")
  && main3d.includes("e.code === kb().interact"), '');
check('main3d: hotbar qua hotbarSlotForCode, không còn kiểm khoảng Digit1-5',
  main3d.includes('hotbarSlotForCode(kb(), e.code)')
  && !main3d.includes("e.code >= 'Digit1' && e.code <= 'Digit5'"), '');
check('main3d: hành động đọc qua kb() (tầng/chắn/ngủ/xe/xăng/đèn/bản đồ/tấn công)',
  main3d.includes("e.code === kb().floorUp") && main3d.includes("e.code === kb().floorDown")
  && main3d.includes("e.code === kb().barricade") && main3d.includes("e.code === kb().sleep")
  && main3d.includes("e.code === kb().vehicle") && main3d.includes("e.code === kb().fuel")
  && main3d.includes("e.code === kb().flashlight") && main3d.includes("e.code === kb().map")
  && main3d.includes("e.code === kb().attack") && main3d.includes('isSneakKey(e)'), '');
check('main3d: phím giữ đọc qua helper (di chuyển/chạy/xoay camera)',
  main3d.includes('heldUp()') && main3d.includes('heldDown()')
  && main3d.includes('heldLeft()') && main3d.includes('heldRight()')
  && main3d.includes('sprintHeld()') && main3d.includes("kbDown('cameraRotate')")
  && !main3d.includes("keys.has('KeyW')") && !main3d.includes("keys.has('KeyQ')")
  && !main3d.includes("keys.has('ShiftLeft')"), '');
check('main3d: không còn e.code cứng cho hành động (chỉ Esc/Enter + alias Shift/Ctrl phải)',
  !/e\.code === 'Key[IHKCJTEBZVRFM]'/.test(main3d)
  && !main3d.includes("e.code === 'Space'") && !main3d.includes("e.code === 'PageUp'")
  && !main3d.includes("e.code === 'PageDown'"), '');
check('main3d: capture listener gán phím (Esc hủy, trùng thì hoán đổi, lưu + refresh hint)',
  main3d.includes('let keybindListening: KeyAction | null = null')
  && main3d.includes("}, true);") && main3d.includes('bindKey(settings.keymap, action, e.code)')
  && main3d.includes('settings.keymap = r.map') && main3d.includes('refreshHintLine()'), '');
check('main3d: renderKeybindRows vẽ 28 dòng + dòng Shift+E theo phím hiện tại',
  main3d.includes('function renderKeybindRows(): void')
  && main3d.includes('KEY_ACTIONS.filter((a) => keybindSearchMatch(a, keybindSearchQ))')
  && main3d.includes('for (const a of shown)')
  && main3d.includes('keyLabel(settings.keymap.sprint)} + ${keyLabel(settings.keymap.interact)}'), '');
check('main3d: refreshHintLine đồng bộ hint-line theo keymap (gọi trong applySettings)',
  main3d.includes('function refreshHintLine(): void')
  && main3d.includes("document.querySelectorAll('.hint-line kbd[data-kb]')")
  && main3d.includes('refreshHintLine();'), '');
check('main3d: settings-reset vẫn 1 dòng (keymap về mặc định cùng cài đặt)',
  main3d.includes('Object.assign(settings, DEFAULT_SETTINGS); applySettings(); saveSettingsNow(); renderSettingsModal();'), '');

// --- 4. HTML: bảng phím động + hint-line động + byte-identical ------------
check('index.html: #set-keys rỗng (vẽ bằng JS), không còn bảng phím tĩnh',
  indexHtml.includes('<div class="set-keys" id="set-keys"></div>')
  && !indexHtml.includes('<kbd>W A S D</kbd>'), '');
check('index.html: hint-line có data-kb + đủ T (tốc độ) và I (túi)',
  indexHtml.includes('data-kb="move"') && indexHtml.includes('data-kb="inventory"')
  && indexHtml.includes('data-kb="timespeed"') && indexHtml.includes('data-kb="sprint"')
  && indexHtml.includes('data-kb="attack"') && indexHtml.includes('data-kb="interact"')
  && indexHtml.includes('data-kb="sneak"') && indexHtml.includes('data-kb="quest"'), '');
check('index.html: CSS block marker UI đợt 7 + .kb-btn/.kb-btn.listening',
  indexHtml.includes('/* UI đợt 7 — đổi phím tắt kiểu Zomboid') && indexHtml.includes('.kb-btn {')
  && indexHtml.includes('.kb-btn.listening'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 5. Autotest keybind (thứ 59) ------------------------------------------
check('autotest: có test keybind (NAMES + dispatch + method)',
  autoSrc.includes("'keybind',") && autoSrc.includes('keybind: () => this.autotestKeybind()')
  && autoSrc.includes('async autotestKeybind()'), '');
check('autotest: keybind kiểm gán U + phím cũ hết tác dụng + hoán đổi + Esc hủy + reset + đọc lại localStorage',
  autoSrc.includes('gán U cho Túi') && autoSrc.includes('hoán đổi sai')
  && autoSrc.includes('Esc hủy gán') && autoSrc.includes('khôi phục mặc định mà keymap lệch')
  && autoSrc.includes('đọc lại localStorage'), '');
check('wiring: check_autotest3d pin 102 test (keybind là test thứ 59)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'keybind'"), '');

// --- 6. Đăng ký check_all ---------------------------------------------------
check('check_all: đăng ký check_keybind3d sau check_cardash3d',
  checkAll.includes('check_keybind3d.mjs')
  && checkAll.indexOf('check_keybind3d.mjs') > checkAll.indexOf('check_cardash3d.mjs'), '');

console.log(`\nkeybind3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
