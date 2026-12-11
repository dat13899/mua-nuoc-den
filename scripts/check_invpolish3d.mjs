// Inventory polish kiểu Zomboid (UI đợt 5): sort 2 pane [I], lấy/cất
// theo số lượng qua menu chuột phải, favorite (star) chặn Vứt + "Lấy
// tất cả" bỏ qua, modal loot [E] thống nhất với pane [I] (tìm kiếm +
// tab lọc + cân từng món). Không đổi logic loot/chế tạo, không đổi
// hành vi mặc định của nút Lấy/Cất + double-click.
// Fail-on-old: FAILS on master ded2534 (no invpolish3d.ts).
// Run: node scripts/check_invpolish3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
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

const out = join(tmpdir(), 'check-invpolish3d-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-invpolish3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const polishSrc = readFileSync('src/renderer3d/invpolish3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('invpolish3d: no three import', !/from\s+['"]three['"]/.test(polishSrc), 'imports three');
check('invpolish3d: no document usage', !/\bdocument\./.test(polishSrc), 'touches document');
check('invpolish3d: no window usage', !/\bwindow\./.test(polishSrc), 'touches window');
check('invpolish3d: exports sort + splitQty + favorites + save',
  typeof m.sortInvStacks === 'function' && typeof m.compareInvStacks === 'function'
  && typeof m.splitQty === 'function' && typeof m.sanitizeFavorites === 'function'
  && typeof m.toggleFavoriteIn === 'function' && typeof m.isFavoriteIn === 'function'
  && Array.isArray(m.INV_SORTS) && typeof m.registerInvpolishSave === 'function', '');
check('INV_SORTS: 4 lựa chọn (Thứ tự nhặt mặc định đầu tiên)',
  m.INV_SORTS.map((s) => s.id).join(',') === 'added,name,weight,kind', JSON.stringify(m.INV_SORTS));

// --- 1. Sort ---------------------------------------------------------------
const defs = {
  katana: { name: 'Katana', weight: 1.4, kind: 'weapon' },
  canned_food: { name: 'Đồ hộp', weight: 0.6, kind: 'food' },
  bandage: { name: 'Băng gạc', weight: 0.15, kind: 'med' },
  ammo9: { name: 'Đạn 9mm', weight: 0.03, kind: 'ammo' },
  plank: { name: 'Ván gỗ', weight: 1.0, kind: 'mat' },
};
const stacks = [
  { id: 'katana', qty: 1 }, { id: 'ammo9', qty: 10 }, { id: 'bandage', qty: 3 },
  { id: 'plank', qty: 2 }, { id: 'canned_food', qty: 5 },
];
check('sort added: giữ nguyên thứ tự mảng (không sort)',
  m.sortInvStacks(stacks, 'added', defs).map((s) => s.id).join(',') === 'katana,ammo9,bandage,plank,canned_food', '');
check('sort name: Tên A–Z theo tên tiếng Việt (Băng < Đạn < Đồ < Katana < Ván)',
  m.sortInvStacks(stacks, 'name', defs).map((s) => s.id).join(',') === 'bandage,ammo9,canned_food,katana,plank',
  m.sortInvStacks(stacks, 'name', defs).map((s) => s.id).join(','));
check('sort weight: tổng cân giảm dần (đồ hộp 3,0 -> ván 2,0 -> katana 1,4 -> băng 0,45 -> đạn 0,3)',
  m.sortInvStacks(stacks, 'weight', defs).map((s) => s.id).join(',') === 'canned_food,plank,katana,bandage,ammo9',
  m.sortInvStacks(stacks, 'weight', defs).map((s) => s.id).join(','));
check('sort kind: theo thứ tự loại (vũ khí -> ăn -> thuốc -> đạn -> vật liệu)',
  m.sortInvStacks(stacks, 'kind', defs).map((s) => s.id).join(',') === 'katana,canned_food,bandage,ammo9,plank',
  m.sortInvStacks(stacks, 'kind', defs).map((s) => s.id).join(','));
check('sort: không đổi mảng gốc',
  stacks.map((s) => s.id).join(',') === 'katana,ammo9,bandage,plank,canned_food', '');
check('sort: món lạ (không có def) không throw, xếp theo tên rỗng',
  m.sortInvStacks([{ id: 'la', qty: 1 }, { id: 'katana', qty: 1 }], 'name', defs).map((s) => s.id).join(',') === 'la,katana', '');
check('compareInvStacks: dùng chung cho sort wrapper { st, idx } ở pane loot',
  m.compareInvStacks({ id: 'plank', qty: 2 }, { id: 'canned_food', qty: 5 }, 'weight', defs) > 0
  && m.compareInvStacks({ id: 'katana', qty: 1 }, { id: 'plank', qty: 2 }, 'kind', defs) < 0, '');

// --- 2. Lấy/cất theo số lượng ---------------------------------------------
check("splitQty: one -> 1, half làm tròn lên, all -> hết",
  m.splitQty(5, 'one') === 1 && m.splitQty(5, 'half') === 3 && m.splitQty(5, 'all') === 5
  && m.splitQty(4, 'half') === 2 && m.splitQty(1, 'half') === 1 && m.splitQty(1, 'one') === 1, '');
check('splitQty: qty <= 0 -> 0, không âm',
  m.splitQty(0, 'all') === 0 && m.splitQty(-2, 'half') === 0, '');

// --- 3. Favorite ------------------------------------------------------------
check('sanitizeFavorites: chỉ mảng + chuỗi + id đã biết, bỏ trùng',
  JSON.stringify(m.sanitizeFavorites(['katana', 'la', 'katana', 7, null, 'ammo9'], (id) => id in defs)) === '["katana","ammo9"]',
  JSON.stringify(m.sanitizeFavorites(['katana', 'la', 'katana', 7, null, 'ammo9'], (id) => id in defs)));
check('sanitizeFavorites: không phải mảng -> rỗng, không throw',
  JSON.stringify(m.sanitizeFavorites('katana', () => true)) === '[]'
  && JSON.stringify(m.sanitizeFavorites(undefined, () => true)) === '[]', '');
check('toggleFavoriteIn: thêm khi chưa có, bỏ khi đã có, không đổi mảng gốc',
  JSON.stringify(m.toggleFavoriteIn([], 'katana')) === '["katana"]'
  && JSON.stringify(m.toggleFavoriteIn(['katana'], 'katana')) === '[]'
  && JSON.stringify(m.toggleFavoriteIn(['katana'], 'ammo9')) === '["katana","ammo9"]', '');
check('isFavoriteIn: đúng id mới true',
  m.isFavoriteIn(['katana'], 'katana') && !m.isFavoriteIn(['katana'], 'ammo9'), '');

// --- 4. Save fragment -------------------------------------------------------
check('save3d: SaveCtx có host invpolish',
  save3d.includes('invpolish?: InvpolishSaveHost'), '');
check('invpolish3d: fragment id invpolish + key favorites + phase main',
  polishSrc.includes("id: 'invpolish'") && polishSrc.includes("keys: ['favorites']") && polishSrc.includes("phase: 'main'"), '');
check('main3d: đăng ký registerInvpolishSave sau registerTraps2Save',
  main3d.includes('registerInvpolishSave()')
  && main3d.indexOf('registerInvpolishSave()') > main3d.indexOf('registerTraps2Save()'), '');
check('main3d: buildSaveCtx có invpolish host',
  main3d.includes('invpolish: invpolishSaveHost'), '');
check('check_save3d: EXPECTED_IDS/KEYS có invpolish/favorites cuối danh sách',
  checkSave.includes("'traps2', 'invpolish'") || checkSave.includes("'traps2','invpolish'")
  || (checkSave.includes("'invpolish'") && checkSave.includes("'favorites'")), '');

// --- 5. Wiring main3d: sort -------------------------------------------------
check('main3d: import invpolish3d (sort + splitQty + favorite + save)',
  main3d.includes("from './invpolish3d'") && main3d.includes('sortInvStacks')
  && main3d.includes('splitQty') && main3d.includes('toggleFavoriteIn'), '');
check('main3d: state invSort mặc định Thứ tự nhặt cả 2 pane',
  main3d.includes("invSort: { player: InvSortId; loot: InvSortId } = { player: 'added', loot: 'added' }"), '');
check('main3d: renderInventoryModal sort pane trái sau lọc',
  main3d.includes('renderInv2Sort(') && main3d.includes('sortInvStacks(inv.stacks.filter'), '');
check('main3d: renderInv2LootPane sort wrapper giữ idx gốc (compareInvStacks)',
  main3d.includes('compareInvStacks(a.st, b.st, invSort.loot, ITEMS)'), '');

// --- 6. Wiring main3d: favorite --------------------------------------------
check('main3d: hàng túi có nút data-fav + class inv2-fav + ★',
  main3d.includes('data-fav=') && main3d.includes('inv2-fav') && main3d.includes('Đánh dấu yêu thích'), '');
check('main3d: Vứt món star bị chặn + báo yêu thích',
  main3d.includes("favoriteIds.has(did)") && main3d.includes('bỏ star trước khi vứt'), '');
check('main3d: takeAllLootFrom bỏ qua món star (favoriteIds.has)',
  main3d.includes('takeAllLootFrom') && main3d.includes('if (favoriteIds.has(items[i].id)) continue;'), '');

// --- 7. Wiring main3d: lấy/cất theo số lượng -------------------------------
check('main3d: takeLootItemQtyFrom (lấy N cái, đủ stack thì gọi takeLootItemFrom)',
  main3d.includes('function takeLootItemQtyFrom') && main3d.includes('if (qty >= it.qty) return takeLootItemFrom(target, idx);'), '');
check('main3d: storeItemIntoContainer nhận qty (mặc định 1 như cũ)',
  main3d.includes('function storeItemIntoContainer(id: string, qty = 1)'), '');
check('main3d: menu chuột phải có take1/takehalf/storehalf/storeall',
  main3d.includes("id: 'take1'") && main3d.includes("id: 'takehalf'")
  && main3d.includes("id: 'storehalf'") && main3d.includes("id: 'storeall'"), '');
check('main3d: nút star không vào menu chuột phải (skip data-fav)',
  main3d.includes("if (b.hasAttribute('data-fav')) return;"), '');

// --- 8. Wiring main3d: modal loot thống nhất --------------------------------
check('main3d: lootFilter + renderLootTabs + listener #loot-search',
  main3d.includes('lootFilter: Inv2Filter') && main3d.includes('function renderLootTabs')
  && main3d.includes("getElementById('loot-search')"), '');
check('main3d: renderLootModal lọc qua inv2Match + hiện cân từng món + báo rỗng khi lọc',
  main3d.includes('inv2Match(st.id, lootFilter)') && main3d.includes('Không món nào khớp bộ lọc.')
  && main3d.includes('data-row-idx="${idx}"'), '');

// --- 9. HTML: sort select + loot search/tab + CSS + byte-identical ----------
check('index.html: 2 dropdown Sắp xếp #inv2-sort-player/#inv2-sort-loot',
  indexHtml.includes('id="inv2-sort-player"') && indexHtml.includes('id="inv2-sort-loot"'), '');
check('index.html: modal loot có #loot-search + #loot-tabs',
  indexHtml.includes('id="loot-search"') && indexHtml.includes('id="loot-tabs"'), '');
check('index.html: CSS block marker UI đợt 5 + .inv2-sort + .inv2-fav',
  indexHtml.includes('/* UI đợt 5 — inventory polish') && indexHtml.includes('.inv2-sort') && indexHtml.includes('.inv2-fav'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 10. Autotest invpolish (thứ 51) ----------------------------------------
check('autotest: có test invpolish (NAMES + dispatch + method)',
  autoSrc.includes("'invpolish'") && autoSrc.includes('invpolish: () => this.autotestInvpolish()')
  && autoSrc.includes('async autotestInvpolish()'), '');
check('wiring: check_autotest3d liệt kê invpolish (invpolish là test thứ 51)',
  checkAutotest.includes("'invpolish'"), '');
check('autotest invpolish: làm cứng flake Lấy tất cả cuối (đợt 31) — tính needKg/freeKg, vứt đồ hộp rồi băng dọn chỗ, giữ ván, trước lần bấm inv2-loot-all thứ 2',
  autoSrc.includes("const needKg = cacheQty(key, 'ammo9') * 0.03")
  && autoSrc.includes('freeKg < needKg + 0.5')
  && autoSrc.includes("dropOne('canned_food')") && autoSrc.includes("dropOne('bandage')")
  && autoSrc.indexOf('needKg') < autoSrc.lastIndexOf("getElementById('inv2-loot-all')"), '');

// --- 11. Đăng ký check_all --------------------------------------------------
check('check_all: đăng ký check_invpolish3d sau check_craftsearch3d',
  checkAll.includes('check_invpolish3d.mjs')
  && checkAll.indexOf('check_invpolish3d.mjs') > checkAll.indexOf('check_craftsearch3d.mjs'), '');

console.log(`\ninvpolish3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
