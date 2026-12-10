// Tìm kiếm + lọc trong modal Chế tạo [C] / Nấu ăn [K], kiểu Zomboid
// (UI đợt 4): ô tìm kiếm lọc theo tên công thức/món + nguyên liệu +
// món thành phẩm (không phân biệt hoa thường / có dấu hay không),
// tab nhóm lọc theo loại, không có kết quả thì hiện dòng báo.
// Túi đồ [I] đã có mẫu này từ UI đợt 1 — [C]/[K] dùng lại class
// .inv2-search/.inv2-tabs và logic thuần trong craftsearch3d.ts.
// Không đổi logic chế tạo/nấu, không đổi danh sách công thức.
// Fail-on-old: FAILS on master c2ca3b0 (no craftsearch3d.ts).
// Run: node scripts/check_craftsearch3d.mjs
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

const out = join(tmpdir(), 'check-craftsearch3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-craftsearch3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const searchSrc = readFileSync('src/renderer3d/craftsearch3d.ts', 'utf8');
const filterSrc = readFileSync('src/renderer3d/craftfilter3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('craftsearch3d: no three import', !/from\s+['"]three['"]/.test(searchSrc), 'imports three');
check('craftsearch3d: no document usage', !/\bdocument\./.test(searchSrc), 'touches document');
check('craftsearch3d: no window usage', !/\bwindow\./.test(searchSrc), 'touches window');
check('craftsearch3d: exports normSearchVi + cats + match fns',
  typeof m.normSearchVi === 'function' && typeof m.craftRecipeMatch === 'function'
  && typeof m.cookRecipeMatch === 'function' && Array.isArray(m.CRAFT_CATS) && Array.isArray(m.COOK_CATS), '');

// --- 1. Chuẩn hoá tiếng Việt ---------------------------------------------
check('norm: bỏ dấu + thường hoá (Dây Thừng -> day thung)',
  m.normSearchVi('Dây Thừng') === 'day thung', m.normSearchVi('Dây Thừng'));
check('norm: đ/Đ -> d (Đun Sôi -> dun soi)',
  m.normSearchVi('Đun Sôi') === 'dun soi', m.normSearchVi('Đun Sôi'));
check('norm: Phở Gà -> pho ga', m.normSearchVi('Phở Gà') === 'pho ga', m.normSearchVi('Phở Gà'));
check('norm: chuỗi rỗng giữ rỗng', m.normSearchVi('  ') === '  ', JSON.stringify(m.normSearchVi('  ')));

// --- 2. Phân nhóm 38 công thức [C] -----------------------------------------
check('CRAFT_CATS: 6 tab (Tất cả/Vũ khí/Xây dựng/Y tế/Dụng cụ/Khác)',
  m.CRAFT_CATS.map((c) => c.id).join(',') === 'all,weapon,build,med,tool,other', JSON.stringify(m.CRAFT_CATS));
const craftExpect = {
  molotov: 'weapon', spear: 'weapon', upgrade: 'weapon', bow: 'weapon', arrow: 'weapon',
  bowstring: 'weapon', bone_knife: 'weapon',
  wall: 'build', generator: 'build', campfire: 'build', rain_barrel: 'build',
  drying_rack: 'build', chicken_coop: 'build', spike_pit: 'build', electric_fence: 'build', nailboard: 'build',
  bandage: 'med', tape_bandage: 'med', thread_bandage: 'med',
  herbal_painkiller: 'med', herbal_bandage: 'med', fever_tea: 'med', herbal_poison: 'med',
  hammer: 'tool', crowbar: 'tool', screwdriver: 'tool', saw: 'tool', wrench: 'tool', torch: 'tool',
  trap_snare: 'other', trap_bird: 'other', salted_meat: 'other', salted_fish: 'other',
  bone_glue: 'other', leather_pouch: 'other', leather_vest: 'other', hide_armor: 'other', sheet_rope: 'other',
};
check('craftCatOf: đủ 38 công thức đúng nhóm',
  Object.keys(craftExpect).length === 38
  && Object.entries(craftExpect).every(([id, cat]) => m.craftCatOf(id) === cat),
  Object.entries(craftExpect).filter(([id, cat]) => m.craftCatOf(id) !== cat).map(([id]) => id).join(','));
check('craftCatOf: id lạ -> other (không rớt khỏi tab Tất cả)',
  m.craftCatOf('cong_thuc_tuong_lai') === 'other', m.craftCatOf('cong_thuc_tuong_lai'));

// --- 3. Khớp tìm kiếm [C] ---------------------------------------------------
const spear = { id: 'spear', name: '🔱 Giáo tự chế', req: '1 Ván gỗ + 1 Phế liệu + 1 Dây thừng' };
const bandage = { id: 'bandage', name: '🩹 Băng gạc sạch (×2)', req: '1 Vải + 1 Nước suối' };
check("match [C]: 'dây' khớp giáo qua nguyên liệu Dây thừng",
  m.craftRecipeMatch(spear, 'dây', 'all'), '');
check("match [C]: 'dây' khớp cả cung gỗ qua nguyên liệu Dây cung",
  m.craftRecipeMatch({ id: 'bow', name: '🏹 Cung gỗ', req: '1 Ván gỗ + 1 Dây cung · Cần Chế tạo 2' }, 'dây', 'all'), '');
check("match [C]: 'dây' KHÔNG khớp băng gạc",
  !m.craftRecipeMatch(bandage, 'dây', 'all'), '');
check("match [C]: 'day' không dấu trùng tập 'dây'",
  m.craftRecipeMatch(spear, 'day', 'all') && !m.craftRecipeMatch(bandage, 'day', 'all'), '');
check("match [C]: 'DÂY' hoa thường không phân biệt",
  m.craftRecipeMatch(spear, 'DÂY', 'all'), '');
check("match [C]: tìm theo tên món ('giáo' khớp tên Giáo tự chế)",
  m.craftRecipeMatch(spear, 'giáo', 'all'), '');
check('match [C]: ô trống khớp mọi công thức',
  m.craftRecipeMatch(spear, '', 'all') && m.craftRecipeMatch(bandage, '  ', 'all'), '');
check('match [C]: tab Vũ khí giữ giáo, loại băng gạc',
  m.craftRecipeMatch(spear, '', 'weapon') && !m.craftRecipeMatch(bandage, '', 'weapon'), '');
check('match [C]: tab + tìm kiếm kết hợp (Vũ khí + dây = giáo, không băng)',
  m.craftRecipeMatch(spear, 'dây', 'weapon') && !m.craftRecipeMatch(bandage, 'dây', 'weapon'), '');
check("match [C]: 'zzzz' không khớp công thức nào",
  !m.craftRecipeMatch(spear, 'zzzz', 'all') && !m.craftRecipeMatch(bandage, 'zzzz', 'all'), '');

// --- 4. Phân nhóm + khớp tìm kiếm [K] ---------------------------------------
check('COOK_CATS: 4 tab (Tất cả/Món chính/Đồ uống/Khác)',
  m.COOK_CATS.map((c) => c.id).join(',') === 'all,main,drink,other', JSON.stringify(m.COOK_CATS));
check('cookCatOf: 8 món chính + đun sôi nước là Đồ uống, còn lại Khác',
  m.cookCatOf('pho_ga') === 'main' && m.cookCatOf('grilled_meat') === 'main'
  && m.cookCatOf('boil_water') === 'drink' && m.cookCatOf('soup') === 'other'
  && m.cookCatOf('boiled_egg') === 'other' && m.cookCatOf('grilled_mushroom') === 'other',
  [m.cookCatOf('pho_ga'), m.cookCatOf('boil_water'), m.cookCatOf('soup')].join(','));
const pho = { id: 'pho_ga', name: '🍜 Phở gà', needsText: '1 Thịt tươi + 1 Bánh phở + 1 Thảo mộc + 1 Nước suối', makesName: 'Phở gà' };
const boil = { id: 'boil_water', name: '💧 Đun sôi nước', needsText: '1 Nước bẩn', makesName: 'Nước suối' };
check("match [K]: 'phở' khớp phở gà, không khớp đun sôi nước",
  m.cookRecipeMatch(pho, 'phở', 'all') && !m.cookRecipeMatch(boil, 'phở', 'all'), '');
check("match [K]: 'pho' không dấu khớp phở gà",
  m.cookRecipeMatch(pho, 'pho', 'all'), '');
check("match [K]: 'nước' khớp đun sôi nước qua nguyên liệu/món làm ra",
  m.cookRecipeMatch(boil, 'nước', 'all'), '');
check('match [K]: tab Đồ uống giữ đun sôi nước, loại phở gà',
  m.cookRecipeMatch(boil, '', 'drink') && !m.cookRecipeMatch(pho, '', 'drink'), '');
check("match [K]: 'zzzz' không khớp món nào",
  !m.cookRecipeMatch(pho, 'zzzz', 'all') && !m.cookRecipeMatch(boil, 'zzzz', 'all'), '');

// --- 5. Wiring trong main3d ----------------------------------------------
// UI đợt 8: craftRecipeMatch không còn gọi trực tiếp trong main3d —
// main3d lọc [C] qua filterCraftRecipes (craftfilter3d), và chính
// craftfilter3d dùng lại craftRecipeMatch (đợt 4) bên trong.
check('main3d: import craftsearch3d (cats + cook match) + craftfilter3d dùng lại craftRecipeMatch',
  main3d.includes("from './craftsearch3d'") && main3d.includes('cookRecipeMatch')
  && main3d.includes("from './craftfilter3d'") && filterSrc.includes('craftRecipeMatch'), '');
check('main3d: state craftFilter/cookFilter + renderCraftTabs/renderCookTabs',
  main3d.includes('const craftFilter') && main3d.includes('const cookFilter')
  && main3d.includes('function renderCraftTabs') && main3d.includes('function renderCookTabs'), '');
check('main3d: input #craft-search/#cook-search gắn listener input',
  main3d.includes("getElementById('craft-search')") && main3d.includes("getElementById('cook-search')")
  && count(main3d, "addEventListener('input'") >= 4, '');
check('main3d: renderCraftModal lọc recipes qua filterCraftRecipes (đợt 8) + dòng báo khi rỗng',
  main3d.includes('filterCraftRecipes(recipes, craftFilter.q, craftFilter.cat, craftFilter.onlyOk)')
  && main3d.includes('Không tìm thấy công thức nào'), '');
check('main3d: renderCookModal lọc qua cookRecipeMatch + dòng báo khi rỗng',
  main3d.includes('cookRecipeMatch(') && count(main3d, 'Không tìm thấy công thức nào') === 2, `count=${count(main3d, 'Không tìm thấy công thức nào')}`);
check('main3d: tab dùng class inv2-tab + data-craft-cat/data-cook-cat',
  main3d.includes('data-craft-cat') && main3d.includes('data-cook-cat') && main3d.includes('inv2-tab'), '');

// --- 6. HTML: 2 modal + CSS + byte-identical -------------------------------
check('index.html: modal-craft có #craft-search + #craft-tabs',
  indexHtml.includes('id="craft-search"') && indexHtml.includes('id="craft-tabs"'), '');
check('index.html: modal-cook có #cook-search + #cook-tabs',
  indexHtml.includes('id="cook-search"') && indexHtml.includes('id="cook-tabs"'), '');
check('index.html: CSS block marker UI đợt 4 + .craftsearch-empty',
  indexHtml.includes('/* UI đợt 4 — tìm kiếm chế tạo/nấu ăn') && indexHtml.includes('.craftsearch-empty'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 7. Autotest craftsearch (thứ 48) --------------------------------------
check('autotest: có test craftsearch (NAMES + dispatch + method)',
  autoSrc.includes("'craftsearch'") && autoSrc.includes('craftsearch: () => this.autotestCraftsearch()')
  && autoSrc.includes('async autotestCraftsearch()'), '');
check('wiring: check_autotest3d pin 102 test (craftsearch là test thứ 48)',
  checkAutotest.includes('length === 102') && checkAutotest.includes("'craftsearch'"), '');

// --- 8. Đăng ký check_all ---------------------------------------------------
check('check_all: đăng ký check_craftsearch3d sau check_itemtip3d',
  checkAll.includes('check_craftsearch3d.mjs')
  && checkAll.indexOf('check_craftsearch3d.mjs') > checkAll.indexOf('check_itemtip3d.mjs'), '');

console.log(`\ncraftsearch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
