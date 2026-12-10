// UI đợt 8 — modal Chế tạo [C]: XP preview đúng kỹ năng từng công thức
// + toggle "chỉ hiện chế được" + favorite (☆/★) công thức lên đầu,
// kiểu Project Zomboid. Logic thuần trong craftfilter3d.ts, main3d chỉ
// nối dây; không đổi số XP, không đổi công thức/nguyên liệu, không đổi
// logic chế tạo. Favorite lưu save fragment `craftfilter` (key
// `favRecipes`, optional, không bump v5).
// Fail-on-old: FAILS on master 2a38dba (no craftfilter3d.ts).
// Run: node scripts/check_craftfilter3d.mjs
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

const out = join(tmpdir(), 'check-craftfilter3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-craftfilter3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const filterSrc = readFileSync('src/renderer3d/craftfilter3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const save3d = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const herbalSrc = readFileSync('src/renderer3d/herbal3d.ts', 'utf8');
const hideSrc = readFileSync('src/renderer3d/hidecraft3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần -----------------------------------------------
check('craftfilter3d: no three import', !/from\s+['"]three['"]/.test(filterSrc), 'imports three');
check('craftfilter3d: no document usage', !/\bdocument\./.test(filterSrc), 'touches document');
check('craftfilter3d: no window usage', !/\bwindow\./.test(filterSrc), 'touches window');
check('craftfilter3d: exports label + filter/sort/fav/save fns',
  typeof m.craftXpLabel === 'function' && typeof m.filterCraftRecipes === 'function'
  && typeof m.sortCraftRecipesFavFirst === 'function' && typeof m.sanitizeRecipeFavorites === 'function'
  && typeof m.toggleRecipeFavorite === 'function' && typeof m.registerCraftfilterSave === 'function'
  && Array.isArray(m.CRAFT_RECIPE_IDS) && m.CRAFT_RECIPE_IDS.length === 38, '');

// --- 1. Nhãn XP theo kỹ năng (không mặc định "Chế tạo") -------------------
check('xpLabel: crafting -> "+30 XP Chế tạo"',
  m.craftXpLabel(30, 'crafting') === '+30 XP Chế tạo', m.craftXpLabel(30, 'crafting'));
check('xpLabel: medical -> "+25 XP Y tế"',
  m.craftXpLabel(25, 'medical') === '+25 XP Y tế', m.craftXpLabel(25, 'medical'));
check('xpLabel: survival -> "+15 XP Sinh tồn"',
  m.craftXpLabel(15, 'survival') === '+15 XP Sinh tồn', m.craftXpLabel(15, 'survival'));
check('xpLabel: carpentry -> "+35 XP Mộc"',
  m.craftXpLabel(35, 'carpentry') === '+35 XP Mộc', m.craftXpLabel(35, 'carpentry'));
check('xpLabel: cooking -> "+15 XP Nấu ăn"',
  m.craftXpLabel(15, 'cooking') === '+15 XP Nấu ăn', m.craftXpLabel(15, 'cooking'));
check('xpLabel: firstAid -> "+25 XP Sơ cứu"',
  m.craftXpLabel(25, 'firstAid') === '+25 XP Sơ cứu', m.craftXpLabel(25, 'firstAid'));
check('xpLabel: đủ 6 nhãn kỹ năng, không nhãn nào trùng nhau',
  new Set(Object.values(m.CRAFT_XP_SKILL_LABEL)).size === 6
  && m.CRAFT_XP_SKILL_LABEL.crafting === 'Chế tạo' && m.CRAFT_XP_SKILL_LABEL.medical === 'Y tế'
  && m.CRAFT_XP_SKILL_LABEL.survival === 'Sinh tồn' && m.CRAFT_XP_SKILL_LABEL.carpentry === 'Mộc'
  && m.CRAFT_XP_SKILL_LABEL.cooking === 'Nấu ăn' && m.CRAFT_XP_SKILL_LABEL.firstAid === 'Sơ cứu', JSON.stringify(m.CRAFT_XP_SKILL_LABEL));

// --- 2. Bảng XP 38 công thức — soi ĐÚNG số trong handler/data ----------
// Số XP lấy từ handler click trong main3d (craftXp/addXp) và data
// HERBAL_RECIPES / HIDE_CRAFT_RECIPES; check này pin lại để ai đổi
// số XP trong handler mà quên preview (hoặc ngược lại) thì rớt.
const XP_EXPECT = {
  // inline (main3d handler): id -> [xp, skill]
  bandage: [25, 'firstAid'], molotov: [30, 'crafting'], wall: [35, 'carpentry'],
  generator: [50, 'crafting'], campfire: [35, 'crafting'], upgrade: [40, 'crafting'],
  spear: [40, 'crafting'], torch: [30, 'crafting'], hammer: [25, 'crafting'],
  crowbar: [30, 'crafting'], screwdriver: [25, 'crafting'], saw: [30, 'crafting'],
  wrench: [30, 'crafting'], nailboard: [35, 'carpentry'], tape_bandage: [20, 'firstAid'],
  thread_bandage: [25, 'firstAid'], trap_snare: [15, 'survival'], trap_bird: [15, 'survival'],
  rain_barrel: [50, 'carpentry'], drying_rack: [25, 'carpentry'], salted_meat: [15, 'cooking'],
  salted_fish: [15, 'cooking'], chicken_coop: [40, 'carpentry'], spike_pit: [25, 'carpentry'],
  electric_fence: [40, 'carpentry'],
  // herbal (Y tế, data herbal3d.ts): painkiller/bandage 20, trà 25, độc 10.
  herbal_painkiller: [20, 'medical'], herbal_bandage: [20, 'medical'],
  fever_tea: [25, 'medical'], herbal_poison: [10, 'medical'],
  // hidecraft (Chế tạo, data hidecraft3d.ts).
  bowstring: [15, 'crafting'], bow: [40, 'crafting'], arrow: [15, 'crafting'],
  bone_glue: [15, 'crafting'], bone_knife: [20, 'crafting'], leather_pouch: [30, 'crafting'],
  leather_vest: [50, 'crafting'], hide_armor: [50, 'crafting'], sheet_rope: [15, 'crafting'],
};
// Dòng literal của 1 công thức inline trong renderCraftModal.
const inlineLine = (id) => main3d.split('\n').find((ln) => ln.includes(`id: '${id}'`) && ln.includes('blocker:')) ?? '';
// 13 công thức không inline: 4 herbal + 9 hidecraft (map spread từ data).
const NON_INLINE = new Set(['herbal_painkiller', 'herbal_bandage', 'fever_tea', 'herbal_poison',
  'bowstring', 'bow', 'arrow', 'bone_glue', 'bone_knife', 'leather_pouch', 'leather_vest', 'hide_armor', 'sheet_rope']);
const inlineBad = Object.entries(XP_EXPECT).filter(([id, [xp, skill]]) => {
  if (NON_INLINE.has(id)) return false;
  const ln = inlineLine(id);
  return !(ln.includes(`xp: ${xp}`) && ln.includes(`xpSkill: '${skill}'`));
}).map(([id]) => id);
check('xp preview: 25 công thức inline có đúng xp + xpSkill trong recipes',
  inlineBad.length === 0, inlineBad.join(','));
check('xp preview: map herbal spread xp từ data + xpSkill medical',
  main3d.includes("xp: r.xp, xpSkill: 'medical'") && main3d.includes('HERBAL_RECIPES.map'), '');
check('xp preview: map hidecraft spread xp từ data + xpSkill crafting',
  main3d.includes("xp: r.xp, xpSkill: 'crafting'") && main3d.includes('HIDE_CRAFT_RECIPES.map'), '');
// Data gốc vẫn giữ số đó (không ai đổi số trong data mà quên preview).
const dataBad = Object.entries(XP_EXPECT).filter(([id, [xp]]) => {
  if (id.startsWith('herbal_')) {
    const seg = herbalSrc.slice(herbalSrc.indexOf(`id: '${id}'`), herbalSrc.indexOf(`id: '${id}'`) + 400);
    return !seg.includes(`xp: ${xp === 20 ? 'HERBAL3D.craftXp' : xp === 25 ? 'HERBAL3D.teaCraftXp' : 'HERBAL3D.poisonCraftXp'}`);
  }
  if (['bowstring', 'bow', 'arrow', 'bone_glue', 'bone_knife', 'leather_pouch', 'leather_vest', 'hide_armor', 'sheet_rope'].includes(id)) {
    const seg = hideSrc.slice(hideSrc.indexOf(`id: '${id}'`), hideSrc.indexOf(`id: '${id}'`) + 400);
    return !seg.includes(`xp: ${xp}`);
  }
  return false;
}).map(([id]) => id);
check('xp data: herbal/hide giữ đúng số XP trong data gốc',
  dataBad.length === 0, dataBad.join(','));
check('allowlist: CRAFT_RECIPE_IDS = đúng 38 id trong bảng XP',
  Object.keys(XP_EXPECT).length === 38
  && Object.keys(XP_EXPECT).every((id) => m.KNOWN_CRAFT_RECIPE_IDS.has(id))
  && m.CRAFT_RECIPE_IDS.length === 38, '');

// --- 3. Lọc "chỉ hiện chế được" + favorite lên đầu ------------------------
const rows = [
  { id: 'bandage', name: 'Băng gạc', req: '1 Vải', ok: true, blocker: null, xp: 25, xpSkill: 'medical' },
  { id: 'molotov', name: 'Molotov', req: '1 Xăng', ok: false, blocker: 'Thiếu 1 Can xăng', xp: 30, xpSkill: 'crafting' },
  { id: 'wall', name: 'Tường gỗ', req: '2 Ván', ok: true, blocker: null, xp: 35, xpSkill: 'crafting' },
];
check('filter: onlyOk=false giữ đủ 3 hàng',
  m.filterCraftRecipes(rows, '', 'all', false).length === 3, '');
check('filter: onlyOk=true chỉ giữ hàng ok (bandage, wall)',
  m.filterCraftRecipes(rows, '', 'all', true).map((r) => r.id).join(',') === 'bandage,wall',
  m.filterCraftRecipes(rows, '', 'all', true).map((r) => r.id).join(','));
check('filter: onlyOk + tìm kiếm kết hợp (chỉ "tường" trong số chế được)',
  m.filterCraftRecipes(rows, 'tường', 'all', true).map((r) => r.id).join(',') === 'wall', '');
check('filter: onlyOk + tab nhóm kết hợp (Y tế + chế được = bandage)',
  m.filterCraftRecipes(rows, '', 'med', true).map((r) => r.id).join(',') === 'bandage', '');
check('filter: không đổi mảng gốc',
  rows.length === 3 && m.filterCraftRecipes(rows, '', 'all', true).length === 2, '');
check('sortFav: favorite lên đầu, giữ thứ tự gốc trong từng nhóm',
  m.sortCraftRecipesFavFirst(rows, ['wall']).map((r) => r.id).join(',') === 'wall,bandage,molotov'
  && m.sortCraftRecipesFavFirst(rows, ['molotov', 'bandage']).map((r) => r.id).join(',') === 'bandage,molotov,wall', '');
check('sortFav: không favorite thì giữ nguyên thứ tự',
  m.sortCraftRecipesFavFirst(rows, []).map((r) => r.id).join(',') === 'bandage,molotov,wall', '');
check('sortFav: id lạ trong fav không làm rớt hàng',
  m.sortCraftRecipesFavFirst(rows, ['khong_co']).length === 3, '');
check('toggleFav: bật/tắt trả mảng mới, không đổi mảng gốc',
  (() => {
    const a = ['molotov'];
    const b = m.toggleRecipeFavorite(a, 'bandage');
    const c = m.toggleRecipeFavorite(b, 'molotov');
    return a.join(',') === 'molotov' && b.join(',') === 'molotov,bandage' && c.join(',') === 'bandage';
  })(), '');
check('sanitizeFav: chỉ chuỗi + id đã biết, bỏ trùng, sai kiểu -> rỗng',
  m.sanitizeRecipeFavorites(['molotov', 'molotov', 7, 'khong_co', null], (id) => id === 'molotov').join(',') === 'molotov'
  && m.sanitizeRecipeFavorites('molotov', () => true).length === 0
  && m.sanitizeRecipeFavorites(undefined, () => true).length === 0, '');

// --- 4. Wiring trong main3d ----------------------------------------------
check('main3d: import craftfilter3d (filter/sort/fav/label/save)',
  main3d.includes("from './craftfilter3d'")
  && main3d.includes('filterCraftRecipes') && main3d.includes('sortCraftRecipesFavFirst')
  && main3d.includes('craftXpLabel') && main3d.includes('registerCraftfilterSave'), '');
check('main3d: craftFilter có onlyOk (mặc định false)',
  main3d.includes('onlyOk: boolean') && main3d.includes("onlyOk: false"), '');
check('main3d: renderCraftModal lọc qua filterCraftRecipes + sort favorite lên đầu',
  main3d.includes('filterCraftRecipes(recipes, craftFilter.q, craftFilter.cat, craftFilter.onlyOk)')
  && main3d.includes('sortCraftRecipesFavFirst('), '');
check('main3d: hàng công thức hiện XP preview + nút ☆/★ data-fav',
  main3d.includes('craftXpLabel(r.xp, r.xpSkill)') && main3d.includes('data-fav="${r.id}"')
  && main3d.includes("class=\"sm-btn craft-fav"), '');
check('main3d: bấm ☆/★ đổi favorite + lưu save + render lại',
  main3d.includes('toggleRecipeFavorite(favRecipeIds, id)')
  && main3d.includes('saveGame(true)') && main3d.includes('renderCraftModal()'), '');
check('main3d: checkbox #craft-only-ok gắn listener change',
  main3d.includes("getElementById('craft-only-ok')") && main3d.includes("addEventListener('change'"), '');
check('main3d: host + đăng ký fragment craftfilter sau invpolish',
  main3d.includes('craftfilterSaveHost') && main3d.includes('registerCraftfilterSave()')
  && main3d.indexOf('registerCraftfilterSave()') > main3d.indexOf('registerInvpolishSave()'), '');
check('save3d: SaveCtx có host craftfilter',
  save3d.includes('craftfilter?: CraftfilterSaveHost'), '');

// --- 5. HTML + CSS + byte-identical ---------------------------------------
check('index.html: modal-craft có checkbox #craft-only-ok',
  indexHtml.includes('id="craft-only-ok"') && indexHtml.includes('Chỉ hiện công thức chế được'), '');
check('index.html: CSS block marker UI đợt 8 + .craft-fav',
  indexHtml.includes('/* UI đợt 8: craftfilter */') && indexHtml.includes('.craft-fav'), '');
check('3d.html byte-identical với index.html', indexHtml === html3d, 'khác nhau');

// --- 6. Autotest craftfilter (thứ 62) --------------------------------------
check('autotest: có test craftfilter (NAMES + dispatch + method)',
  autoSrc.includes("'craftfilter'") && autoSrc.includes('craftfilter: () => this.autotestCraftfilter()')
  && autoSrc.includes('async autotestCraftfilter()'), '');
check('wiring: check_autotest3d pin 100 test (craftfilter là test thứ 62)',
  checkAutotest.includes('length === 100') && autoSrc.includes("'craftfilter'"), '');

// --- 7. Đăng ký check_all + pin save ---------------------------------------
check('check_all: đăng ký check_craftfilter3d sau check_craftsearch3d',
  checkAll.includes('check_craftfilter3d.mjs')
  && checkAll.indexOf('check_craftfilter3d.mjs') > checkAll.indexOf('check_craftsearch3d.mjs'), '');
check('check_save3d: pin fragment craftfilter + key favRecipes',
  checkSave.includes("'craftfilter'") && checkSave.includes("'favRecipes'"), '');

console.log(`\ncraftfilter3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
