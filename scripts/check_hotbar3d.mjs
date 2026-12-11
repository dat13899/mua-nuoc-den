// Hotbar vũ khí/vật phẩm [1–5] kiểu Zomboid (UI đợt 5): 5 ô nhanh,
// mỗi ô giữ 1 item id; gán qua menu chuột phải trong túi [I], phím
// 1–5 / bấm ô dùng ngay (vũ khí cầm/cất, đồ ăn/nước/thuốc/ném dùng
// ngay); món hết thì ô tự trống; slot lưu save qua fragment 'hotbar'
// (field optional `hotbar`, không bump v5 — save cũ thì 5 ô trống).
// Fail-on-old: FAILS on master ded2534 (no hotbar3d.ts).
// Run: node scripts/check_hotbar3d.mjs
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
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-hotbar3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-hotbar3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const hotbarSrc = readFileSync('src/renderer3d/hotbar3d.ts', 'utf8');
const kbSrc = readFileSync('src/renderer3d/keybind3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('hotbar3d: no three import', !/from\s+['"]three['"]/.test(hotbarSrc), 'imports three');
check('hotbar3d: no document usage', !/\bdocument\./.test(hotbarSrc), 'touches document');
check('hotbar3d: no window usage', !/\bwindow\./.test(hotbarSrc), 'touches window');
check('hotbar3d: exports HOTBAR_SIZE + pure fns + registerHotbarSave',
  m.HOTBAR_SIZE === 5 && typeof m.assignHotbarSlot === 'function' && typeof m.clearHotbarSlot === 'function'
  && typeof m.emptyHotbar === 'function' && typeof m.hotbarSlotOf === 'function'
  && typeof m.isHotbarAssignableKind === 'function' && typeof m.pruneHotbar === 'function'
  && typeof m.sanitizeHotbarSave === 'function' && typeof m.unassignHotbarItem === 'function'
  && typeof m.registerHotbarSave === 'function', '');

// --- 1. Kind gán được ------------------------------------------------------
check('assignable: vũ khí/đồ ăn/nước/thuốc/ném gán được',
  ['weapon', 'food', 'water', 'med', 'throwable'].every((k) => m.isHotbarAssignableKind(k)), '');
check('assignable: sách/quần áo/radio/nguyên liệu/đạn không gán được',
  ['book', 'clothing', 'mat', 'ammo'].every((k) => !m.isHotbarAssignableKind(k))
  && !m.isHotbarAssignableKind(undefined), '');

// --- 2. Gán / dời / gỡ (pure, trả mảng mới) ---------------------------------
{
  const empty = m.emptyHotbar();
  check('emptyHotbar: 5 ô trống', JSON.stringify(empty) === JSON.stringify([null, null, null, null, null]), JSON.stringify(empty));
  const a = m.assignHotbarSlot(empty, 0, 'katana');
  check('assign: gán katana vào ô 1, mảng cũ không đổi',
    JSON.stringify(a) === JSON.stringify(['katana', null, null, null, null]) && empty[0] === null, JSON.stringify(a));
  const b = m.assignHotbarSlot(a, 1, 'canned_food');
  check('assign: gán Đồ hộp vào ô 2',
    JSON.stringify(b) === JSON.stringify(['katana', 'canned_food', null, null, null]), JSON.stringify(b));
  const c = m.assignHotbarSlot(b, 1, 'katana');
  check('assign: dời katana sang ô 2 thì ô 1 trống + Đồ hộp rời',
    JSON.stringify(c) === JSON.stringify([null, 'katana', null, null, null]), JSON.stringify(c));
  check('assign: ô ngoài 0–4 thì trả nguyên mảng',
    m.assignHotbarSlot(c, 5, 'katana') === c && m.assignHotbarSlot(c, -1, 'katana') === c, '');
  check('assign: id rỗng thì trả nguyên mảng', m.assignHotbarSlot(c, 0, '') === c, '');
  check('hotbarSlotOf: tìm đúng ô của món', m.hotbarSlotOf(c, 'katana') === 1 && m.hotbarSlotOf(c, 'plank') === -1, '');
  const d = m.clearHotbarSlot(c, 1);
  check('clear: xóa ô 2', JSON.stringify(d) === JSON.stringify([null, null, null, null, null]), JSON.stringify(d));
  check('clear: ô ngoài 0–4 thì trả nguyên mảng', m.clearHotbarSlot(c, 9) === c, '');
  const e = m.assignHotbarSlot(m.assignHotbarSlot(empty, 2, 'bandage'), 4, 'bandage');
  check('assign: gán 1 món vào 2 ô thì chỉ giữ ô sau (dời)',
    JSON.stringify(e) === JSON.stringify([null, null, null, null, 'bandage']), JSON.stringify(e));
  check('unassign: gỡ món khỏi mọi ô',
    JSON.stringify(m.unassignHotbarItem(e, 'bandage')) === JSON.stringify([null, null, null, null, null]), '');
  check('unassign: món không có thì trả nguyên mảng',
    m.unassignHotbarItem(e, 'plank') === e, '');
}

// --- 3. Prune khi món hết ----------------------------------------------------
{
  const slots = ['katana', 'canned_food', null, 'painkillers', 'bandage'];
  check('prune: món còn trong túi thì giữ nguyên mảng',
    m.pruneHotbar(slots, new Set(['katana', 'canned_food', 'painkillers', 'bandage'])) === slots, '');
  check('prune: món hết thì ô trống',
    JSON.stringify(m.pruneHotbar(slots, new Set(['katana']))) === JSON.stringify(['katana', null, null, null, null]), '');
}

// --- 4. Sanitize save ---------------------------------------------------------
{
  const known = (id) => ['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage'].includes(id);
  check('sanitize: save đúng thì giữ nguyên',
    JSON.stringify(m.sanitizeHotbarSave(['katana', 'canned_food', null, null, 'bandage'], known))
    === JSON.stringify(['katana', 'canned_food', null, null, 'bandage']), '');
  check('sanitize: save cũ (không có hotbar) thì 5 ô trống',
    JSON.stringify(m.sanitizeHotbarSave(undefined, known)) === JSON.stringify([null, null, null, null, null]), '');
  check('sanitize: id lạ/không gán được thì thành null',
    JSON.stringify(m.sanitizeHotbarSave(['katana', 'plank', 'book_x', null, null], known))
    === JSON.stringify(['katana', null, null, null, null]), '');
  check('sanitize: trùng id thì giữ lần đầu, lần sau null',
    JSON.stringify(m.sanitizeHotbarSave(['katana', 'katana', null, null, null], known))
    === JSON.stringify(['katana', null, null, null, null]), '');
  check('sanitize: mảng dài hơn 5 thì chỉ lấy 5 ô đầu',
    JSON.stringify(m.sanitizeHotbarSave(['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage', 'katana'], known))
    === JSON.stringify(['katana', 'canned_food', 'water_bottle', 'painkillers', 'bandage']), '');
  check('sanitize: mảng không phải array thì 5 ô trống',
    JSON.stringify(m.sanitizeHotbarSave('katana', known)) === JSON.stringify([null, null, null, null, null]), '');
}

// --- 5. Wiring main3d -----------------------------------------------------------
check('wiring: main3d import hotbar3d (pure fns + register + host type)',
  main3d.includes("from './hotbar3d'") && main3d.includes('registerHotbarSave') && main3d.includes('HotbarSaveHost'), '');
check('wiring: state hotbar 5 ô trống + save host + đăng ký fragment sau traps2',
  main3d.includes('let hotbar: HotbarSlots = emptyHotbar();') && main3d.includes('const hotbarSaveHost: HotbarSaveHost')
  && main3d.includes('registerTraps2Save();\n  registerHotbarSave();'), '');
check('wiring: buildSaveCtx có hotbar host',
  main3d.includes('hotbar: hotbarSaveHost,'), '');
check('wiring: phím 1–5 gọi useHotbarSlot (sau gate anyModalOpen)',
  main3d.includes('hotbarSlotForCode(kb(), e.code)'), '');
check('wiring: useHotbarSlot gọi đúng useInventoryItem + prune qua renderHotbar',
  main3d.includes('function useHotbarSlot(slot: number): void') && main3d.includes('useInventoryItem(id);')
  && main3d.includes('pruneHotbar(hotbar, owned)'), '');
check('wiring: renderHotbar chỉ đụng DOM khi chữ ký đổi (sig cache)',
  main3d.includes('let lastHotbarSig') && main3d.includes('if (sig === lastHotbarSig) return;'), '');
check('wiring: syncHud gọi renderHotbar',
  main3d.includes('renderHotbar();\n}') && count(main3d, 'renderHotbar();') >= 4, `renderHotbar calls: ${count(main3d, 'renderHotbar();')}`);
check('wiring: bấm ô hotbar = dùng, chuột phải ô đã gán = menu gỡ',
  main3d.includes("closest?.('.hotbar-slot')") && main3d.includes("data-hotbar-slot") && main3d.includes('hotbar-clear'), '');
check('wiring: menu chuột phải hàng túi có 5 mục Ô nhanh + mục gỡ (chỉ hàng túi, chỉ món gán được)',
  main3d.includes("if (list?.id === 'inv-list')") && main3d.includes('`hotbar-${i + 1}`')
  && main3d.includes('isHotbarAssignableKind(rowDef.kind)') && main3d.includes("id: 'hotbar-clear'"), '');
check('wiring: chơi mới reset 5 ô trống',
  main3d.includes('hotbar = emptyHotbar();'), '');
check('wiring: autotest host lộ hotbar/assign/use/openInventoryModal/modalInv/getEquippedId/setEquippedId',
  main3d.includes('hotbar: () => hotbar,') && main3d.includes('assignHotbarSlot,')
  && main3d.includes('useHotbarSlot,') && main3d.includes('openInventoryModal,') && main3d.includes('modalInv,')
  && main3d.includes('getEquippedId: () => state.equippedId,') && main3d.includes('setEquippedId: (id) => { state.equippedId = id; },'), '');

// --- 6. HTML/CSS --------------------------------------------------------------
check('html: #hotbar trong #hud-bot (trên hàng nút)',
  indexHtml.includes('<div id="hotbar" class="panel hotbar-row"></div>') && indexHtml.indexOf('id="hotbar"') < indexHtml.indexOf('class="panel bot-btns"'), '');
check('html: index.html và 3d.html byte-identical', indexHtml === html3d, 'diverge');
check('html: hint-line nhắc phím 1–5', indexHtml.includes('<kbd>1–5</kbd> Ô nhanh'), '');
check('html: bảng phím tắt trong Cài đặt có hàng 1–5 (vẽ động từ KEY_ACTIONS)',
  kbSrc.includes("id: 'hotbar1'") && kbSrc.includes("id: 'hotbar5'")
  && kbSrc.includes("label: 'Ô nhanh 1'") && kbSrc.includes("label: 'Ô nhanh 5'")
  && main3d.includes('KEY_ACTIONS.filter((a) => keybindSearchMatch(a, keybindSearchQ))')
  && main3d.includes('for (const a of shown)'), '');
check('css: block riêng có marker UI đợt 5 + .hotbar-slot/.hb-key/.hb-name',
  indexHtml.includes('/* UI đợt 5 — hotbar [1–5] kiểu Zomboid') && indexHtml.includes('.hotbar-slot {')
  && indexHtml.includes('.hb-key {') && indexHtml.includes('.hb-name {'), '');
check('css: ô giữ vũ khí đang cầm sáng (.active) + ô chạm mobile ≥40px',
  indexHtml.includes('.hotbar-slot.active {') && indexHtml.includes('.hotbar-slot { min-width: 0; flex: 1; min-height: 40px; }'), '');
check('css: vùng cảm ứng mobile nâng đáy 180→226px (thêm hàng hotbar 46px) + inset-bottom đợt 20 safezone',
  indexHtml.includes('#mobile-touch { padding-bottom: calc(226px + env(safe-area-inset-bottom)); }'), '');

// --- 7. Save registry -----------------------------------------------------------
check('save: check_save3d đăng ký fragment hotbar sau traps2',
  checkSave.includes('registerHotbarSave();') && checkSave.includes("'traps2', 'hotbar'"), '');
check('save: check_save3d pin key hotbar cuối danh sách',
  checkSave.includes("'nextTrap2Id', 'hotbar'") || checkSave.includes("'nextTrap2Id',\n  'hotbar'"), '');

// --- 8. Autotest + đăng ký -------------------------------------------------------
check('autotest: có test hotbar (NAMES + dispatch + method)',
  autoSrc.includes("'hotbar',") && autoSrc.includes('hotbar: () => this.autotestHotbar()')
  && autoSrc.includes('async autotestHotbar()'), '');
check('autotest: hotbar kiểm gán qua host + menu chuột phải + phím 1–5 + save + prune',
  autoSrc.includes('assignHotbarSlot(0, \'katana\')') && autoSrc.includes('hotbar-2')
  && autoSrc.includes('pressDigit(1)') && autoSrc.includes('payload.hotbar')
  && autoSrc.includes("dataset.showcase = 'hotbar-row'") && autoSrc.includes("dataset.showcase = 'hud'"), '');
check('wiring: check_autotest3d liệt kê hotbar (hotbar là test thứ 50)',
  checkAutotest.includes("'hotbar'"), '');check('wiring: check_all đăng ký check_hotbar3d sau check_craftsearch3d',  checkAll.includes('check_hotbar3d.mjs') && checkAll.indexOf('check_hotbar3d.mjs') > checkAll.indexOf('check_craftsearch3d.mjs'), '');
console.log(`\nhotbar3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
