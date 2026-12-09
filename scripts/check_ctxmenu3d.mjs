// Menu chuột phải kiểu Project Zomboid (UI đợt 3): 1 div #ctx-menu
// chung cho world + hàng túi/loot; mục chính world = hành động [E]
// của target thắng resolve (đúng label từ prompt), thêm mục "Nhìn";
// menu hàng đồ = đúng nút của hàng đó (click giả nút cũ); mở tại vị
// trí chuột, kẹp trong viewport, đóng khi bấm ra ngoài / Esc.
// CHỈ đổi cách mở hành động — mọi handler hành động giữ nguyên.
// Run: node scripts/check_ctxmenu3d.mjs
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

const out = join(tmpdir(), 'check-ctxmenu3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-ctxmenu3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const ctxSrc = readFileSync('src/renderer3d/ctxmenu3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('ctxmenu3d: no three import', !/from\s+['"]three['"]/.test(ctxSrc), 'imports three');
check('ctxmenu3d: no document usage', !/\bdocument\./.test(ctxSrc), 'touches document');
check('ctxmenu3d: no window usage', !/\bwindow\./.test(ctxSrc), 'touches window');

// --- 1. clampCtxMenu: kẹp trong viewport ----------------------------------
check('clamp: góc trên-trái giữ nguyên lề 8px',
  JSON.stringify(m.clampCtxMenu(0, 0, 190, 100, 960, 600)) === JSON.stringify({ left: 8, top: 8 }), '');
check('clamp: trong màn hình thì giữ nguyên vị trí',
  JSON.stringify(m.clampCtxMenu(400, 300, 190, 100, 960, 600)) === JSON.stringify({ left: 400, top: 300 }), '');
check('clamp: sát mép phải/dưới thì kéo vào trong',
  JSON.stringify(m.clampCtxMenu(956, 596, 190, 100, 960, 600)) === JSON.stringify({ left: 762, top: 492 }), '');
check('clamp: menu to hơn viewport thì vẫn neo lề 8px',
  JSON.stringify(m.clampCtxMenu(500, 500, 2000, 1000, 960, 600)) === JSON.stringify({ left: 8, top: 8 }), '');
check('clamp: CTX_MENU_MARGIN = 8', m.CTX_MENU_MARGIN === 8, String(m.CTX_MENU_MARGIN));

// --- 2. stripCtxPrefix ------------------------------------------------------
check("strip: '[E] Lục tủ lạnh' -> 'Lục tủ lạnh'",
  m.stripCtxPrefix('[E] Lục tủ lạnh') === 'Lục tủ lạnh', '');
check("strip: '📦 [E] Lục tủ lạnh' -> '📦 Lục tủ lạnh' ([E] nằm sau emoji, không phải đầu chuỗi)",
  m.stripCtxPrefix('📦 [E] Lục tủ lạnh') === '📦 Lục tủ lạnh', '');
check("strip: prompt không có [E] thì giữ nguyên",
  m.stripCtxPrefix('Mở cửa') === 'Mở cửa', '');
check("strip: '[E]' trơ trọi -> ''",
  m.stripCtxPrefix('[E]') === '', '');

// --- 3. ctxMenuItemHtml: escape + disabled ----------------------------------
const itemHtml = m.ctxMenuItemHtml({ id: 'act', label: 'Lục tủ lạnh', icon: '▶' });
check('item html: class ctx-item + data-ctx + icon + label',
  itemHtml.includes('class="ctx-item"') && itemHtml.includes('data-ctx="act"')
  && itemHtml.includes('▶') && itemHtml.includes('Lục tủ lạnh'), itemHtml);
const escHtml = m.ctxMenuItemHtml({ id: 'x', label: 'A "b" <c> & d' });
check('item html: escape " < > & trong label',
  escHtml.includes('A &quot;b&quot; &lt;c&gt; &amp; d'), escHtml);
const disHtml = m.ctxMenuItemHtml({ id: 'd', label: 'Mờ', disabled: true });
check('item html: disabled -> attribute disabled',
  disHtml.includes(' disabled'), disHtml);
check('menu html: nối các mục, không thêm wrapper',
  m.ctxMenuHtml([{ id: 'a', label: 'Một' }, { id: 'b', label: 'Hai' }])
  === '<button class="ctx-item" data-ctx="a">Một</button><button class="ctx-item" data-ctx="b">Hai</button>', '');

// --- 4. buildWorldCtxItems: [E] + Nhìn --------------------------------------
const worldItems = m.buildWorldCtxItems('[E] Lục tủ lạnh');
check('world items: đúng 2 mục (act + inspect)',
  worldItems.length === 2 && worldItems[0].id === 'act' && worldItems[1].id === 'inspect', JSON.stringify(worldItems));
check('world items: mục act strip "[E] " khỏi prompt',
  worldItems[0].label === 'Lục tủ lạnh', worldItems[0].label);
check('world items: mục inspect là Nhìn + icon 🔍',
  worldItems[1].label === 'Nhìn' && worldItems[1].icon === '🔍', JSON.stringify(worldItems[1]));

// --- 5. inspect text ---------------------------------------------------------
check('inspect world: có label target thì dùng label đó',
  m.inspectWorldText('container', 'Tủ lạnh', '[E] Lục tủ lạnh') === '🔍 Tủ lạnh — Tủ/thùng chứa đồ — lục để lấy vật dụng.', '');
check('inspect world: không label thì lấy từ prompt đã strip',
  m.inspectWorldText('container', undefined, '[E] Lục tủ lạnh').startsWith('🔍 Lục tủ lạnh — '), '');
check('inspect world: entry lạ thì mô tả chung, không throw',
  m.inspectWorldText('entry-khong-co', undefined, '[E] Làm gì đó').endsWith('Không có thêm thông tin.'), '');
check('inspect world: CTX_INSPECT_DESC phủ đủ entry [E] chính',
  ['trader', 'npc', 'dog', 'cat', 'chicken', 'vehicle', 'container', 'door', 'corpse', 'farm', 'generator', 'stairs', 'forage', 'campfire', 'market', 'blackmarket', 'bunker', 'escape', 'survivor', 'fuel-pump', 'trap', 'butcher', 'alarm', 'fishing-cast', 'fishing-reel', 'sheet-rope', 'window-unboard', 'supply-crate', 'radioquest', 'police-radio', 'portal', 'dog-fetch', 'chicken-coop', 'spike-pit', 'electric-fence', 'drying-rack', 'fire-douse', 'barrel-fill', 'rain-barrel', 'scoop-water']
    .every((id) => typeof m.CTX_INSPECT_DESC[id] === 'string' && m.CTX_INSPECT_DESC[id].length > 0), '');
check('inspect item: tên × số lượng + mô tả',
  m.inspectItemText('Băng gạc', 2, 'Cầm máu & hồi Máu') === '🔍 Băng gạc ×2 — Cầm máu & hồi Máu', '');

// --- 6. rowButtonToCtxItem: map nút hàng -> mục menu -------------------------
check('row map: use -> [data-use], repair -> [data-repair], take -> cả 2 data-take',
  m.rowButtonToCtxItem('use', 'Dùng')?.btnSel === '[data-use]'
  && m.rowButtonToCtxItem('repair', 'Vá (+35)')?.btnSel === '[data-repair]'
  && m.rowButtonToCtxItem('take', 'Lấy')?.btnSel === '[data-take], [data-take2]', '');
check('row map: store -> [data-store], drop -> [data-drop]',
  m.rowButtonToCtxItem('store', '◀ Cất')?.btnSel === '[data-store]'
  && m.rowButtonToCtxItem('drop', 'Vứt')?.btnSel === '[data-drop]', '');
check('row map: id mục = key hành động, label giữ nguyên nút',
  m.rowButtonToCtxItem('use', 'Ăn')?.id === 'use' && m.rowButtonToCtxItem('use', 'Ăn')?.label === 'Ăn', '');

// --- 7. Wiring trong main3d ---------------------------------------------------
check('wiring: import ctxmenu3d (buildWorldCtxItems + clamp + inspect)',
  main3d.includes("from './ctxmenu3d'") && main3d.includes('buildWorldCtxItems') && main3d.includes('inspectWorldText'), '');
check('wiring: canvas contextmenu resolve đúng target của prompt [E] (không còn preventDefault trơ)',
  main3d.includes("renderer.domElement.addEventListener('contextmenu'") && main3d.includes('resolveInteract(ctx)')
  && main3d.includes('openCtxMenu(e.clientX, e.clientY'), '');
check('wiring: kéo chuột phải (xoay camera) không mở menu (ngưỡng 6px)',
  main3d.includes('ctxRightDownX') && main3d.includes('> 6) return;'), '');
check('wiring: không target trong tầm thì không mở menu',
  main3d.includes('if (!r) return;'), '');
check('wiring: mục [E] trong menu chạy đúng act của entry thắng',
  main3d.includes('r.entry.act(r.target, ctx)'), '');
check('wiring: Esc đóng menu chuột phải trước modal/pause',
  main3d.includes("if (isCtxMenuOpen()) { closeCtxMenu(); return; }"), '');
check('wiring: closeAllModals đóng luôn menu chuột phải',
  main3d.includes('function closeAllModals()') && main3d.slice(main3d.indexOf('function closeAllModals()'), main3d.indexOf('function closeAllModals()') + 600).includes('closeCtxMenu();'), '');
check('wiring: bấm ra ngoài (pointerdown) đóng menu, bấm trong menu thì không',
  main3d.includes("document.addEventListener('pointerdown'") && main3d.includes('if (ctxMenuEl.contains(e.target as Node)) return;'), '');
check('wiring: menu trên hàng túi/loot qua delegation trên cả 3 list',
  main3d.includes("for (const listId of ['inv-list', 'inv2-loot-list', 'loot-list'])")
  && main3d.includes("list.addEventListener('contextmenu'"), '');
check('wiring: mục menu hàng đồ click giả đúng nút trong hàng',
  main3d.includes('rowButtonToCtxItem(key, label)') && main3d.includes('.click()'), '');
check('wiring: mục Nhìn trên hàng đồ đọc tên + mô tả từ ITEMS',
  main3d.includes('rowCtxInspect(row') && main3d.includes('inspectItemText(d.name'), '');
check('wiring: long-press mobile 500ms trên hàng đồ + hủy khi kéo > 10px',
  main3d.includes('setTimeout(() => {') && main3d.includes('}, 500);') && main3d.includes('<= 10) return;'), '');
check('wiring: chặn click lạc sau long-press (400ms, capture)',
  main3d.includes('ctxLongPressAt') && main3d.includes('< 400'), '');
check('wiring: pinch-zoom không đổi (pinchPointers guard trong contextmenu)',
  main3d.includes('if (pinchPointers.size >= 2) return;'), '');

// --- 8. HTML: div + CSS + byte-identical --------------------------------------
for (const [label, html] of [['index.html', indexHtml], ['3d.html', html3d]]) {
  check(`${label}: có div #ctx-menu`,
    html.includes('<div id="ctx-menu" role="menu"></div>'), 'no ctx-menu div');
  check(`${label}: CSS block riêng có marker UI đợt 3`,
    html.includes('/* UI đợt 3 — context menu kiểu Zomboid'), 'no marker');
  check(`${label}: #ctx-menu fixed + z-index 70 (trên modal 45)`,
    html.includes('#ctx-menu { position: fixed; z-index: 70;'), '');
  check(`${label}: .ctx-item full-width + hover accent vàng`,
    html.includes('.ctx-item { display: block; width: 100%;') && html.includes('.ctx-item:hover'), '');
  check(`${label}: #ctx-menu là con trực tiếp của body (sau #moodle-tip)`,
    html.indexOf('id="ctx-menu"') > html.indexOf('id="moodle-tip"'), 'ctx-menu before moodle-tip');
}
check('index.html và 3d.html vẫn giống hệt nhau', indexHtml === html3d, 'diverged');

// --- 9. Autotest + wiring ------------------------------------------------------
check('autotest: có test ctxmenu (NAMES + dispatch + method)',
  autoSrc.includes("'ctxmenu'") && autoSrc.includes('ctxmenu: () => this.autotestCtxmenu()')
  && autoSrc.includes('async autotestCtxmenu()'), '');
check('autotest: ctxmenu kiểm menu world + hàng túi + Esc + kẹp viewport',
  autoSrc.includes("itemById('inspect')") && autoSrc.includes("itemById('act')") && autoSrc.includes("itemById('drop')")
  && autoSrc.includes("code: 'Escape'") && autoSrc.includes('menu tràn viewport'), '');
check('wiring: check_all đăng ký check_ctxmenu3d.mjs', checkAll.includes('check_ctxmenu3d.mjs'), 'not registered');
check('wiring: check_autotest3d pin 53 test (ctxmenu là test thứ 44)',
  checkAutotest.includes('length === 53') && checkAutotest.includes("'ctxmenu'"), '');
check('README: có mục menu chuột phải kiểu Zomboid',
  readme.includes('Menu chuột phải kiểu Zomboid') && readme.includes('check_ctxmenu3d.mjs'), 'README not updated');

console.log(`\nctxmenu3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
