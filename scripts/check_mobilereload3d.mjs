// Nạp đạn / gỡ kẹt súng trên mobile (UI đợt 18): trước đây
// tryReloadOrUnjam() chỉ gọi được từ phím [R] trên PC — trên cảm ứng
// súng kẹt là kẹt vĩnh viễn (trạng thái kẹt lưu trong save gunMags),
// súng hết đạn cũng không nạp được. Nay menu chuột phải trên hàng súng
// đang cầm trong túi [I] (mở được bằng chạm giữ 500ms — long-press
// đã nối sẵn vào openRowCtxMenuAt, không viết menu mới) có mục
// "🔧 Gỡ kẹt" khi súng đang kẹt / "🔄 Nạp đạn" khi băng chưa đầy; menu
// world (chuột phải trên canvas) cũng có mục này khi đang cầm súng.
// Mục gọi đúng tryReloadOrUnjam() nên tái dùng toàn bộ luật nạp/gỡ
// kẹt (tiến độ, toast hủy nạp, XP Nạp đạn...). Không đổi sát thương /
// XP / tỉ lệ kẹt / thời gian nạp. Tooltip súng + hint súng lần đầu
// đổi text theo thiết bị: PC giữ "bấm [R]", cảm ứng hướng dẫn chạm
// giữ hàng súng mở menu.
// Fail-on-old: FAILS on master c83a364e (no gunReloadCtxItem).
// Run: node scripts/check_mobilereload3d.mjs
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

const out = join(tmpdir(), 'check-mobilereload3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-mobilereload3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const itemtip = readFileSync('src/renderer3d/itemtip3d.ts', 'utf8');
const onboard = readFileSync('src/renderer3d/onboard3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const rowMenu = section(main3d, 'function openRowCtxMenuAt(', 'function rowQtyCtxItems(');

// --- 0. Tĩnh: module thuần ---------------------------------------------------
check('itemtip3d: no three import', !/from\s+['"]three['"]/.test(itemtip), 'imports three');
check('itemtip3d: no document usage', !/\bdocument\./.test(itemtip), 'touches document');
check('itemtip3d: no window usage', !/\bwindow\./.test(itemtip), 'touches window');
check('onboard3d: no three import', !/from\s+['"]three['"]/.test(onboard), 'imports three');

// --- 1. Luật thuần: text theo thiết bị ----------------------------------------
check('hint kẹt: PC bấm [R], cảm ứng chạm giữ hàng súng',
  m.gunJamHint(false) === ' — 🔧 Đang kẹt, bấm [R] để gỡ kẹt'
  && m.gunJamHint(true) === ' — 🔧 Đang kẹt, chạm giữ hàng súng để gỡ kẹt', '');
check('hint nạp: PC bấm [R], cảm ứng chạm giữ hàng súng',
  m.gunReloadHint(false) === '🔄 Bấm [R] để nạp đạn'
  && m.gunReloadHint(true) === '🔄 Chạm giữ hàng súng để nạp đạn', '');
check('hint súng lần đầu: PC giữ nguyên, cảm ứng đổi câu (≤110 ký tự, bắt đầu 💡, không nhắc [R])',
  m.onboardHintText('gun', false) === m.ONBOARD_HINTS.gun
  && m.onboardHintText('gun', true).startsWith('💡')
  && m.onboardHintText('gun', true).length <= 110
  && m.onboardHintText('gun', true).includes('chạm giữ hàng súng')
  && !m.onboardHintText('gun', true).includes('[R]')
  && m.onboardHintText('gun', false).includes('bấm [R]'), '');
check('hint khác: onboardHintText giữ nguyên mọi hint không nhắc [R]',
  m.onboardHintText('radio', true) === m.ONBOARD_HINTS.radio
  && m.onboardHintText('radio', false) === m.ONBOARD_HINTS.radio
  && m.onboardHintText('vehicle', true) === m.ONBOARD_HINTS.vehicle, '');

// --- 2. Tooltip runtime --------------------------------------------------------
const pistolBase = { id: 'pistol', name: '🔫 Súng lục 9mm', kind: 'weapon', desc: 'Bắn tầm xa (dùng Đạn 9mm)', weight: 1.2, qty: 1, weapon: { dmg: 44, range: 34, cd: 0.28, melee: false, ammoName: 'Đạn 9mm', pellets: 1, ammoInBag: 30, ammoInMag: 7, magSize: 15 } };
const pistolJammed = m.buildItemTipHtml({ ...pistolBase, weapon: { ...pistolBase.weapon, jammed: true } });
check('tooltip kẹt: mặc định (PC) vẫn ghi "bấm [R] để gỡ kẹt" như cũ',
  pistolJammed.includes('Đạn trong băng: 7/15') && pistolJammed.includes('🔧 Đang kẹt, bấm [R] để gỡ kẹt'), pistolJammed);
const pistolJammedTouch = m.buildItemTipHtml({ ...pistolBase, isTouch: true, weapon: { ...pistolBase.weapon, jammed: true } });
check('tooltip kẹt: cảm ứng ghi "chạm giữ hàng súng để gỡ kẹt", không nhắc [R]',
  pistolJammedTouch.includes('🔧 Đang kẹt, chạm giữ hàng súng để gỡ kẹt') && !pistolJammedTouch.includes('[R]'), pistolJammedTouch);
const pistolHalf = m.buildItemTipHtml({ ...pistolBase, isEquipped: true });
check('tooltip nạp: đang cầm, băng 7/15 thì hiện gợi ý nạp đạn (PC: bấm [R])',
  pistolHalf.includes('🔄 Bấm [R] để nạp đạn'), pistolHalf);
const pistolHalfTouch = m.buildItemTipHtml({ ...pistolBase, isEquipped: true, isTouch: true });
check('tooltip nạp: cảm ứng hiện "chạm giữ hàng súng để nạp đạn", không nhắc [R]',
  pistolHalfTouch.includes('🔄 Chạm giữ hàng súng để nạp đạn') && !pistolHalfTouch.includes('[R]'), pistolHalfTouch);
const pistolNotHeld = m.buildItemTipHtml({ ...pistolBase, isEquipped: false });
check('tooltip nạp: súng trong túi (không cầm) thì KHÔNG hiện gợi ý nạp đạn',
  !pistolNotHeld.includes('Bấm [R] để nạp đạn') && !pistolNotHeld.includes('Chạm giữ hàng súng để nạp đạn'), pistolNotHeld);
const pistolJammedHeld = m.buildItemTipHtml({ ...pistolBase, isEquipped: true, weapon: { ...pistolBase.weapon, jammed: true } });
check('tooltip nạp: đang kẹt thì chỉ hiện gợi ý gỡ kẹt, không hiện gợi ý nạp đạn',
  pistolJammedHeld.includes('Đang kẹt') && !pistolJammedHeld.includes('để nạp đạn'), pistolJammedHeld);
const pistolFull = m.buildItemTipHtml({ ...pistolBase, isEquipped: true, weapon: { ...pistolBase.weapon, ammoInMag: 15 } });
check('tooltip nạp: băng đầy 15/15 thì không hiện gợi ý nạp đạn',
  !pistolFull.includes('để nạp đạn'), pistolFull);

// --- 3. Wiring menu: mục Nạp đạn/Gỡ kẹt ----------------------------------------
check('menu: gunReloadCtxItem có đủ guard (cầm súng / chưa chết / không lái xe / có mag)',
  main3d.includes('function gunReloadCtxItem(): CtxMenuAction | null')
  && main3d.includes('const def = equippedGunDef();')
  && main3d.includes('if (!def || state.dead || !!drivingVehicle) return null;')
  && main3d.includes('const mag = gunMags[def.id];'), '');
check('menu: kẹt thì mục unjam, chưa đầy thì mục reload, đều gọi tryReloadOrUnjam',
  main3d.includes("if (mag.jammed) return { id: 'unjam', label: 'Gỡ kẹt', icon: '🔧', run: () => tryReloadOrUnjam() };")
  && main3d.includes("return { id: 'reload', label: 'Nạp đạn', icon: '🔄', run: () => tryReloadOrUnjam() };")
  && main3d.includes('if (reloadState || mag.ammo >= def.magSize!) return null;'), '');
check('menu hàng: openRowCtxMenuAt thêm mục khi hàng là súng đang cầm trong túi [I]',
  rowMenu.includes('const rowId = row.getAttribute(\'data-row-id\');')
  && rowMenu.includes("if (list?.id === 'inv-list' && rowId === state.equippedId) {")
  && rowMenu.includes('const reloadItem = gunReloadCtxItem();')
  && rowMenu.includes('if (reloadItem) items.push(reloadItem);'), '');
check('menu world: chuột phải trên canvas cũng thêm mục khi đang cầm súng',
  main3d.includes('const reloadItem = gunReloadCtxItem();')
  && main3d.includes('...(reloadItem ? [reloadItem] : []),'), '');
check('phím [R]: handler cũ không đổi (đi bộ cầm súng thì nạp/gỡ, lái xe thì đổ xăng)',
  main3d.includes('if (!drivingVehicle && equippedGunDef()) { tryReloadOrUnjam(); }')
  && main3d.includes("addXp('reloading', UNJAM_XP)")
  && main3d.includes('reloadState = startReload(def.id, def.reloadTime ?? 2.0, deep.skills.reloading.level)'), '');
check('long-press: hàng túi/loot đã nối chạm giữ 500ms vào openRowCtxMenuAt (không viết menu mới)',
  main3d.includes("for (const listId of ['inv-list', 'inv2-loot-list', 'loot-list']) {")
  && main3d.includes('ctxLongPressTimer = window.setTimeout(() => {')
  && main3d.includes('openRowCtxMenuAt(t.clientX, t.clientY, row);'), '');

// --- 4. Wiring onboard + thiết bị ----------------------------------------------
check('thiết bị: isTouchDevice nhận biết cảm ứng (ontouchstart / maxTouchPoints)',
  main3d.includes("const isTouchDevice: boolean = 'ontouchstart' in window || navigator.maxTouchPoints > 0;"), '');
check('onboard: hint súng hiện qua onboardHintText(id, isTouchDevice)',
  main3d.includes('showToast(onboardHintText(id, isTouchDevice), \'hint\');'), '');
check('tooltip wiring: itemTipContext truyền isTouch + isEquipped',
  main3d.includes('isTouch: isTouchDevice, isEquipped: state.equippedId === id'), '');

// --- 5. Autotest mobilereload (thứ 106) ------------------------------------------
check('autotest: có test mobilereload (NAMES + dispatch + method)',
  autoSrc.includes("'mobilereload'") && autoSrc.includes('mobilereload: () => this.autotestMobilereload()')
  && autoSrc.includes('async autotestMobilereload()'), '');
check('autotest: menu Gỡ kẹt hết kẹt + toast, menu Nạp đạn nạp đầy băng, băng đầy/cầm katana không có mục',
  autoSrc.includes('menu hàng súng kẹt mà không có mục Gỡ kẹt')
  && autoSrc.includes('bấm Gỡ kẹt trong menu mà súng vẫn kẹt')
  && autoSrc.includes('băng 5/15 mà menu không có mục Nạp đạn')
  && autoSrc.includes('băng đầy mà menu vẫn hiện mục Nạp đạn/Gỡ kẹt')
  && autoSrc.includes('cầm katana mà menu hàng katana vẫn hiện mục Nạp đạn/Gỡ kẹt'), '');
check('autotest: tooltip PC ghi [R] + hàm thuần cảm ứng ghi chạm giữ',
  autoSrc.includes('tooltip súng kẹt thiếu "bấm [R] để gỡ kẹt"')
  && autoSrc.includes("gunJamHint(true) !== ' — 🔧 Đang kẹt, chạm giữ hàng súng để gỡ kẹt'")
  && autoSrc.includes("gunReloadHint(true) !== '🔄 Chạm giữ hàng súng để nạp đạn'"), '');
check('wiring: check_autotest3d liệt kê mobilereload (mobilereload là test thứ 106)',
  checkAutotest.includes("'mobilereload'"), '');

// --- 6. Đăng ký check_all + README ----------------------------------------------
check('check_all: đăng ký check_mobilereload3d sau check_lootqty3d (đợt 18 sau đợt 17)',
  checkAll.includes('check_mobilereload3d.mjs')
  && checkAll.indexOf('check_mobilereload3d.mjs') > checkAll.indexOf('check_lootqty3d.mjs'), '');
check('README: có mục nạp đạn/gỡ kẹt trên mobile',
  readme.includes('mobilereload') && readme.includes('check_mobilereload3d.mjs'), 'README not updated');

console.log(`\nmobilereload3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
