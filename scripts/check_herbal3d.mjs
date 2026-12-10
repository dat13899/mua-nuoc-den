// Thuốc thảo dược 3D check: 4 công thức [C] từ cây hái (thuốc giảm
// đau/băng thảo dược Y tế 1, trà hạ sốt Y tế 2, thuốc độc Y tế 1),
// hiệu ứng bằng một nửa thuốc tây, trà chữa khỏi cảm lạnh (không
// chữa viêm phổi), thuốc độc uống vào +40 ngộ độc, loot tủ thuốc +
// thương nhân bán ít, save `remediesCrafted` qua registry S8 (save
// cũ thiếu field -> bắt đầu từ 0), autotest `herbal` chạy end-to-end
// trong browser. Runtime test qua esbuild bundle (pattern
// check_preserve3d.mjs) + static wiring asserts trên main3d.ts /
// loot3d / trader3d / save3d / README.
// Fail-on-old: FAILS on master f91fbed (no herbal3d.ts).
// Run: node scripts/check_herbal3d.mjs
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

const out = join(tmpdir(), 'check-herbal3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-herbal3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const hbSrc = readFileSync('src/renderer3d/herbal3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkContent = readFileSync('scripts/check_content3d.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần + lệch vanilla ghi rõ ---------------------------
check('herbal3d: no three import', !/from\s+['"]three['"]/.test(hbSrc), 'imports three');
check('herbal3d: no document usage', !/\bdocument\./.test(hbSrc), 'touches document');
check('herbal3d: no window usage', !/\bwindow\./.test(hbSrc), 'touches window');
check('herbal3d: no main3d import', !hbSrc.includes("from './main3d'"), 'imports main3d');
check('herbal3d: exports consts + recipes + canCraft + blocker + save',
  hbSrc.includes('export const HERBAL3D') && hbSrc.includes('export const HERBAL_RECIPES')
  && hbSrc.includes('export function herbalRecipeById') && hbSrc.includes('export function canCraftHerbalRecipe')
  && hbSrc.includes('export function herbalCraftBlocker') && hbSrc.includes('export function registerHerbalSave')
  && hbSrc.includes('export function getHerbalRemediesCrafted') && hbSrc.includes('export function bumpHerbalRemediesCrafted'), 'missing export');
check('herbal3d: header ghi rõ yếu hơn thuốc tây một nửa + sả chữa ngộ độc B42',
  hbSrc.includes('YẾU HƠN') && hbSrc.includes('một nửa') && hbSrc.includes('Herbalist')
  && hbSrc.includes('lemongrass'), '');

// --- 1. Hằng số cân bằng -----------------------------------------------------
check('consts: gate Y tế 1 (giảm đau/băng/độc), Y tế 2 (trà), XP chế 20/25/10',
  m.HERBAL3D.painkillerLevel === 1 && m.HERBAL3D.teaLevel === 2
  && m.HERBAL3D.craftXp === 20 && m.HERBAL3D.teaCraftXp === 25 && m.HERBAL3D.poisonCraftXp === 10, JSON.stringify(m.HERBAL3D));
check('consts: giảm đau thảo dược +10 Máu/+5 Thể lực, nén ho 120 phút (một nửa thuốc tây +20/+10, 4 giờ)',
  m.HERBAL3D.painkillerHp === 10 && m.HERBAL3D.painkillerStamina === 5
  && m.HERBAL3D.painkillerSuppressMin === 120 && m.HERBAL3D.painkillerUseXp === 15, '');
check('consts: băng thảo dược hồi một nửa (divisor 2), trà nén ho 120 phút, độc +40',
  m.HERBAL3D.bandageHealDivisor === 2 && m.HERBAL3D.bandageUseXp === 25
  && m.HERBAL3D.teaSuppressMin === 120 && m.HERBAL3D.teaUseXp === 25 && m.HERBAL3D.poisonAmount === 40, '');

// --- 2. Bảng công thức --------------------------------------------------------
check('recipes: đúng 4 công thức, đúng thứ tự giảm đau -> băng -> trà -> độc',
  m.HERBAL_RECIPES.length === 4
  && m.HERBAL_RECIPES[0].id === 'herbal_painkiller' && m.HERBAL_RECIPES[1].id === 'herbal_bandage'
  && m.HERBAL_RECIPES[2].id === 'fever_tea' && m.HERBAL_RECIPES[3].id === 'herbal_poison',
  JSON.stringify(m.HERBAL_RECIPES.map((r) => r.id)));
check('recipes: giảm đau 2 thảo mộc + 1 sả, băng 1 vải + 2 thảo mộc, trà 2 sả + 1 nước, độc 2 nấm độc',
  JSON.stringify(m.HERBAL_RECIPES[0].ingredients) === JSON.stringify([['herbs', 2], ['lemongrass', 1]])
  && JSON.stringify(m.HERBAL_RECIPES[1].ingredients) === JSON.stringify([['cloth', 1], ['herbs', 2]])
  && JSON.stringify(m.HERBAL_RECIPES[2].ingredients) === JSON.stringify([['lemongrass', 2], ['water_bottle', 1]])
  && JSON.stringify(m.HERBAL_RECIPES[3].ingredients) === JSON.stringify([['mushroom_toxic', 2]]), '');
check('recipes: chỉ thuốc độc không tính vào số đã chế',
  m.HERBAL_RECIPES[0].countsAsRemedy && m.HERBAL_RECIPES[1].countsAsRemedy
  && m.HERBAL_RECIPES[2].countsAsRemedy && !m.HERBAL_RECIPES[3].countsAsRemedy, '');
check('recipes: herbalRecipeById tìm đúng + trả undefined khi lạ',
  m.herbalRecipeById('fever_tea')?.level === 2 && m.herbalRecipeById('nope') === undefined, '');

// --- 3. canCraft + blocker (logic thuần, không cần browser) ------------------
{
  const count = (bag) => (id) => bag[id] ?? 0;
  const full = count({ herbs: 2, lemongrass: 2, cloth: 1, water_bottle: 1, mushroom_toxic: 2 });
  const rPain = m.herbalRecipeById('herbal_painkiller');
  const rTea = m.herbalRecipeById('fever_tea');
  check('canCraft: đủ đồ + đủ cấp thì ok',
    m.canCraftHerbalRecipe(rPain, full, 1).ok && m.canCraftHerbalRecipe(rTea, full, 2).ok, '');
  check('canCraft: thiếu cấp Y tế thì kẹt ở cấp (levelShort)',
    !m.canCraftHerbalRecipe(rTea, full, 1).ok && m.canCraftHerbalRecipe(rTea, full, 1).levelShort
    && !m.canCraftHerbalRecipe(rPain, full, 0).ok && m.canCraftHerbalRecipe(rPain, full, 0).levelShort, '');
  check('canCraft: thiếu nguyên liệu thì liệt kê đúng số còn thiếu',
    !m.canCraftHerbalRecipe(rPain, count({ herbs: 1 }), 1).ok
    && JSON.stringify(m.canCraftHerbalRecipe(rPain, count({ herbs: 1 }), 1).missing) === JSON.stringify([['herbs', 1], ['lemongrass', 1]]), '');
  const itemName = (id) => ({ herbs: 'Thảo mộc', lemongrass: 'Sả chanh', cloth: 'Vải', water_bottle: 'Nước suối', mushroom_toxic: 'Nấm độc' }[id] ?? id);
  check('blocker: báo cấp trước khi báo đồ thiếu',
    m.herbalCraftBlocker(rTea, full, 1, itemName) === 'Cần Y tế 2 (đang 1)', '');
  check('blocker: đủ cấp thiếu đồ thì báo đúng món thiếu',
    m.herbalCraftBlocker(rPain, count({ herbs: 1 }), 1, itemName) === 'Thiếu 1 Thảo mộc, 1 Sả chanh', '');
  check('blocker: đủ hết thì chuỗi rỗng',
    m.herbalCraftBlocker(rPain, full, 1, itemName) === '', '');
}

// --- 4. Save: remediesCrafted qua registry S8 -------------------------------
{
  m.setHerbalRemediesCrafted(0);
  check('save: counter bắt đầu 0, bump +1 mỗi lần, set/clamp không âm',
    m.getHerbalRemediesCrafted() === 0
    && (m.bumpHerbalRemediesCrafted(), m.getHerbalRemediesCrafted() === 1)
    && (m.bumpHerbalRemediesCrafted(), m.getHerbalRemediesCrafted() === 2)
    && (m.setHerbalRemediesCrafted(-5), m.getHerbalRemediesCrafted() === 0), '');
  const calls = [];
  const ctx = {
    herbal: {
      remediesCrafted: () => 7,
      setRemediesCrafted: (n) => { calls.push(n); },
    },
  };
  m.registerHerbalSave();
  const payload = m.assembleSave(ctx);
  check('save: fragment id herbal, key remediesCrafted, serialize đúng số',
    payload.remediesCrafted === 7, JSON.stringify(payload));
  m.restoreSave(payload, ctx, 'main');
  check('save: restore ghi lại đúng số đã lưu (kể cả thiếu field -> 0)',
    calls.includes(7), JSON.stringify(calls));
  const calls2 = [];
  const ctx2 = { herbal: { remediesCrafted: () => 0, setRemediesCrafted: (n) => { calls2.push(n); } } };
  m.restoreSave({}, ctx2, 'main');
  check('save: save cũ thiếu field -> bắt đầu từ 0 (không crash)',
    calls2.includes(0), JSON.stringify(calls2));
  check('save: saveFragmentIds/Keys có herbal/remediesCrafted cuối',
    m.saveFragmentIds().at(-1) === 'herbal' && m.saveFragmentKeys().at(-1) === 'remediesCrafted', '');
  m.setHerbalRemediesCrafted(0);
}

// --- 5. Wiring main3d: catalog + [C] + dùng thuốc ----------------------------
check('wiring: main3d import herbal3d (HERBAL3D + recipes + save + counter)',
  main3d.includes("from './herbal3d'") && main3d.includes('HERBAL3D') && main3d.includes('HERBAL_RECIPES')
  && main3d.includes('registerHerbalSave') && main3d.includes('bumpHerbalRemediesCrafted'), '');
check('wiring: ITEMS có 4 món thảo dược đúng kind med + mô tả cảnh báo độc',
  main3d.includes("herbal_painkiller: { id: 'herbal_painkiller'") && main3d.includes("kind: 'med'")
  && main3d.includes("herbal_bandage: { id: 'herbal_bandage'") && main3d.includes("fever_tea: { id: 'fever_tea'")
  && main3d.includes("herbal_poison: { id: 'herbal_poison'") && main3d.includes('ĐỪNG UỐNG'), '');
check('wiring: [C] map HERBAL_RECIPES (không hardcode từng công thức)',
  main3d.includes('...HERBAL_RECIPES.map((r) => ({') && main3d.includes('canCraftHerbalRecipe(r, (x) => countItem(x), deep.skills.medical.level)'), '');
check('wiring: handler chế dùng herbalRecipeById + XP Y tế + bump counter',
  main3d.includes('herbalRecipeById(id) && canCraftHerbalRecipe(herbalRecipeById(id)!')
  && main3d.includes("addXp('medical', recipe.xp)") && main3d.includes('if (recipe.countsAsRemedy) bumpHerbalRemediesCrafted();'), '');
check('wiring: dùng giảm đau thảo dược +10/+5, nén ho 2 giờ khi đang ốm',
  main3d.includes("id === 'herbal_painkiller'") && main3d.includes('HERBAL3D.painkillerHp')
  && main3d.includes('HERBAL3D.painkillerStamina') && main3d.includes('HERBAL3D.painkillerSuppressMin'), '');
check('wiring: băng thảo dược hồi một nửa theo nghề (thường 40/2)',
  main3d.includes("id === 'herbal_bandage'") && main3d.includes('bandageWorstBleedingWound(med3d)')
  && main3d.includes('HERBAL3D.bandageHealDivisor'), '');
check('wiring: trà hạ sốt chữa khỏi cảm lạnh, viêm phổi chỉ nén ho, đang khỏe không uống',
  main3d.includes("id === 'fever_tea'") && main3d.includes("coldState.stage = 'none'")
  && main3d.includes("coldState.stage === 'cold'") && main3d.includes('HERBAL3D.teaSuppressMin')
  && main3d.includes('giữ trà hạ sốt lại'), '');
check('wiring: thuốc độc uống vào +40 ngộ độc',
  main3d.includes("id === 'herbal_poison'") && main3d.includes('HERBAL3D.poisonAmount')
  && main3d.includes('deep.poison = Math.min(100, deep.poison + HERBAL3D.poisonAmount)'), '');
check('wiring: modal [C] có dòng nhắc thuốc thảo dược + số đã chế',
  main3d.includes('herbalLineHtml') && main3d.includes('getHerbalRemediesCrafted()'), '');
check('wiring: save host + buildSaveCtx + register cuối (sau carParts)',
  main3d.includes('const herbalSaveHost: HerbalSaveHost') && main3d.includes('herbal: herbalSaveHost')
  && main3d.includes('registerCarPartsSave();\n  registerHerbalSave();'), '');
check('wiring: autotestHost lộ cold() để test trà hạ sốt',
  main3d.includes('cold: () => coldState,') && autotestSrc.includes('cold: () => Cold3DState;'), '');

// --- 6. Loot + thương nhân -----------------------------------------------------
check('loot: tủ thuốc nhà dân roll thuốc giảm đau/băng thảo dược 6% × mMeds',
  lootSrc.includes("if (hit(0.06 * mMeds)) push('herbal_painkiller', 1);")
  && lootSrc.includes("if (hit(0.06 * mMeds)) push('herbal_bandage', 1);"), '');
check('trader: bán 0–2 thuốc giảm đau/băng thảo dược mỗi ngày, trà + độc không bán',
  traderSrc.includes('herbal_painkiller: { min: 0, max: 2, step: 1 }')
  && traderSrc.includes('herbal_bandage: { min: 0, max: 2, step: 1 }')
  && !traderSrc.includes('fever_tea: { min:') && !traderSrc.includes('herbal_poison: { min:'), '');
check('trader: giá rẻ hơn thuốc tây một nửa (giảm đau 10, băng 8, trà 8, độc 3)',
  traderSrc.includes('herbal_painkiller: 10') && traderSrc.includes('herbal_bandage: 8')
  && traderSrc.includes('fever_tea: 8') && traderSrc.includes('herbal_poison: 3'), '');

// --- 7. Save registry + autotest + README --------------------------------------
check('wiring: save3d SaveCtx có herbal host',
  saveSrc.includes('herbal?: HerbalSaveHost;') && saveSrc.includes("import type { HerbalSaveHost } from './herbal3d';"), '');
check('wiring: check_save3d EXPECTED_IDS/KEYS có herbal/remediesCrafted đúng vị trí (sau carParts, trước hotbar)',
  checkSave.includes("'preserve', 'carParts', 'herbal', 'mapmarks', 'traps2', 'hotbar', 'invpolish', 'craftfilter', 'playtime', 'appearance', 'onboard', 'panic', 'reload', 'moodstats', 'calories']") && checkSave.includes("'dryingRacks', 'carPartConds', 'remediesCrafted', 'mapMarks', 'spikePits', 'electricFences', 'nextTrap2Id', 'hotbar', 'favorites', 'favRecipes', 'playtimeSec', 'appearance', 'hintsShown', 'panic', 'gunMags', 'moodstats', 'calories']"), '');
check('wiring: check_all đăng ký check_herbal3d',
  checkAll.includes('check_herbal3d.mjs'), '');
check('wiring: autotest có test herbal (tên + dispatch + method)',
  autotestSrc.includes("  'herbal',") && autotestSrc.includes('herbal: () => this.autotestHerbal(),')
  && autotestSrc.includes('async autotestHerbal()'), '');
check('wiring: check_content3d pin 204 món / 38 công thức',
  checkContent.includes('204') && checkContent.includes('38'), '');
check('wiring: check_autotest3d pin 100 test',
  checkAutotest.includes('length === 100'), '');check('wiring: README 204 món + 38 công thức + mục thuốc thảo dược',
  readme.includes('204 món') && readme.includes('38 công thức') && readme.includes('### Thuốc thảo dược 3D'), '');console.log(`\nherbal3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
