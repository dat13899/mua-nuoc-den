// Hide/sinew/bone crafting 3D check (loop9-hidecraft): 7 recipes /
// 7 new items using the loop6 butcher yields (deer hide, sinew,
// bone, rabbit pelt). Pure-module tests via esbuild bundle +
// static asserts on main3d.ts / animals3d.ts wiring.
// Fail-on-old: FAILS on master a945238 (no hidecraft3d.ts, no
// bow/arrow/bone_knife/leather_* items, BUTCHER_TOOL_IDS_3D has no
// bone_knife).
// Run: node scripts/check_hidecraft3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const invSrc = readFileSync('src/renderer3d/inventory3d.ts', 'utf8'); // S10a: recalcMaxWeight logic lives here
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8'); // S10b: performAttack + bite roll live here
const animalsSrc = readFileSync('src/renderer3d/animals3d.ts', 'utf8');
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');

let H = null;
try {
  const out = join(tmpdir(), 'hidecraft3d-bundle.mjs');
  buildSyncCached({
    entryPoints: ['src/renderer3d/hidecraft3d.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
  H = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
} catch (e) {
  console.log(`FAIL  hidecraft3d: bundle failed: ${e.message}`);
  process.exit(1);
}
const {
  HIDE_CRAFT_RECIPES, LEATHER_POUCH_BONUS_KG, LEATHER_VEST_BITE_REDUCTION,
  findHideCraftRecipe, canCraftHideRecipe, applyHideCraft,
  effMaxWeightKg, biteDamageWithVest,
} = H;

// --- 1. Recipe table --------------------------------------------------------
check('9 hide recipes (7 loop9 + hide_armor loop12-A3 + sheet_rope)', HIDE_CRAFT_RECIPES.length === 9, String(HIDE_CRAFT_RECIPES.length));
const IDS = ['bowstring', 'bow', 'arrow', 'bone_glue', 'bone_knife', 'leather_pouch', 'leather_vest', 'hide_armor', 'sheet_rope'];
for (const id of IDS) check(`recipe '${id}' exists`, !!findHideCraftRecipe(id));
// Vanilla vs new is recorded per recipe (audit trail, not decoration).
const VANILLA = ['bow', 'arrow', 'sheet_rope'];
for (const id of VANILLA) {
  check(`recipe '${id}' marked VANILLA B42`, (findHideCraftRecipe(id)?.vanilla ?? '').startsWith('VANILLA'));
}
for (const id of IDS.filter((x) => !VANILLA.includes(x))) {
  check(`recipe '${id}' marked MỚI`, (findHideCraftRecipe(id)?.vanilla ?? '').startsWith('MỚI'));
}
check('bow needs Crafting 2', findHideCraftRecipe('bow')?.skillLevel === 2);
check('leather_pouch needs Crafting 2', findHideCraftRecipe('leather_pouch')?.skillLevel === 2);
check('leather_vest needs Crafting 3', findHideCraftRecipe('leather_vest')?.skillLevel === 3);
// loop12-A3: giáp da thú — công thức 2 Da hươu + 2 Gân thú + 1 Chỉ,
// Cần Chế tạo 3; hiệu ứng mặc (đỡ cắn 55%) pin ở check_clothing3d.mjs.
check('hide_armor needs Crafting 3', findHideCraftRecipe('hide_armor')?.skillLevel === 3);
check('hide_armor recipe: 2 deer_hide + 2 sinew + 1 thread',
  JSON.stringify(findHideCraftRecipe('hide_armor')?.ingredients) === JSON.stringify([[{ id: 'deer_hide', qty: 2 }], [{ id: 'sinew', qty: 2 }], [{ id: 'thread', qty: 1 }]]));
check('hide_armor crafts from the right bag (applyHideCraft)',
  (() => {
    const out = applyHideCraft(findHideCraftRecipe('hide_armor'), { deer_hide: 2, sinew: 2, thread: 1 }, 3);
    return !!out && out.hide_armor === 1 && !('deer_hide' in out) && !('sinew' in out) && !('thread' in out);
  })());
check('hide_armor needs Crafting 3 (Lv.2 fails)',
  applyHideCraft(findHideCraftRecipe('hide_armor'), { deer_hide: 2, sinew: 2, thread: 1 }, 2) === null);
check('arrow crafts x3', findHideCraftRecipe('arrow')?.output.qty === 3);
check('bow XP 40, vest XP 50', findHideCraftRecipe('bow')?.xp === 40 && findHideCraftRecipe('leather_vest')?.xp === 50);

// --- 2. canCraft: craftable when stocked + skilled, blocked otherwise -------
const count = (inv) => (id) => inv[id] ?? 0;
const full = {
  sinew: 2, plank: 1, bowstring: 1, branch: 1, feather: 1, stone: 1,
  bone: 5, water_bottle: 1, cloth: 1, deer_hide: 2, rabbit_pelt: 2,
  thread: 2, bone_glue: 1,
};
for (const r of HIDE_CRAFT_RECIPES) {
  check(`canCraft '${r.id}' with full bag + skill`, canCraftHideRecipe(r, count(full), r.skillLevel).ok);
  check(`canCraft '${r.id}' blocked at skill ${r.skillLevel - 1}`,
    !canCraftHideRecipe(r, count(full), r.skillLevel - 1).ok
    && canCraftHideRecipe(r, count(full), r.skillLevel - 1).reason === 'skill');
}
{
  // Missing ingredient blocks each recipe (drop one required id).
  const dropOne = (r) => {
    const inv = { ...full };
    const first = r.ingredients[0][0].id;
    delete inv[first];
    // Pouch has an alt group — deleting deer_hide alone must NOT block.
    return inv;
  };
  for (const r of HIDE_CRAFT_RECIPES) {
    if (r.id === 'leather_pouch') continue;
    check(`canCraft '${r.id}' blocked when missing ${r.ingredients[0][0].id}`,
      !canCraftHideRecipe(r, count(dropOne(r)), r.skillLevel).ok
      && canCraftHideRecipe(r, count(dropOne(r)), r.skillLevel).reason === 'missing');
  }
}
// Pouch alt ingredient: 1 deer_hide OR 2 rabbit_pelt (either works,
// 1 rabbit pelt alone does not).
{
  const r = findHideCraftRecipe('leather_pouch');
  const withHide = { deer_hide: 1, thread: 2 };
  const withPelts = { rabbit_pelt: 2, thread: 2 };
  const onePelt = { rabbit_pelt: 1, thread: 2 };
  const noHide = { thread: 2 };
  check('pouch: 1 deer_hide works', canCraftHideRecipe(r, count(withHide), 2).ok);
  check('pouch: 2 rabbit_pelt works', canCraftHideRecipe(r, count(withPelts), 2).ok);
  check('pouch: 1 rabbit_pelt blocked', !canCraftHideRecipe(r, count(onePelt), 2).ok);
  check('pouch: no hide blocked', !canCraftHideRecipe(r, count(noHide), 2).ok);
  check('pouch prefers deer_hide when both held',
    canCraftHideRecipe(r, count({ deer_hide: 1, rabbit_pelt: 2, thread: 2 }), 2).picks?.[0] === 0);
}

// --- 3. applyHideCraft: ingredients consumed, output added -------------------
{
  const bow = applyHideCraft(findHideCraftRecipe('bow'), { plank: 1, bowstring: 1 }, 2);
  check('apply bow: plank + bowstring consumed, bow +1',
    !!bow && bow.bow === 1 && !('plank' in bow) && !('bowstring' in bow), JSON.stringify(bow));
  const arrows = applyHideCraft(findHideCraftRecipe('arrow'), { branch: 1, feather: 1, stone: 1 }, 1);
  check('apply arrow: 1 branch/feather/stone -> 3 arrows',
    !!arrows && arrows.arrow === 3 && !('branch' in arrows), JSON.stringify(arrows));
  const pouch = applyHideCraft(findHideCraftRecipe('leather_pouch'), { rabbit_pelt: 2, thread: 2 }, 2);
  check('apply pouch (pelts): 2 pelts + 2 thread consumed, pouch +1, deer_hide untouched',
    !!pouch && pouch.leather_pouch === 1 && !('rabbit_pelt' in pouch) && !('thread' in pouch), JSON.stringify(pouch));
  const vest = applyHideCraft(findHideCraftRecipe('leather_vest'), { deer_hide: 2, bone_glue: 1, thread: 2 }, 3);
  check('apply vest: 2 hides + glue + thread consumed, vest +1',
    !!vest && vest.leather_vest === 1 && !('deer_hide' in vest), JSON.stringify(vest));
  check('apply blocked returns null (missing skill)',
    applyHideCraft(findHideCraftRecipe('leather_vest'), { deer_hide: 2, bone_glue: 1, thread: 2 }, 2) === null);
  check('apply blocked returns null (missing ingredient)',
    applyHideCraft(findHideCraftRecipe('bow'), { plank: 1 }, 2) === null);
}

// --- 4. Real effects (pure) --------------------------------------------------
check('pouch bonus is +4 kg', LEATHER_POUCH_BONUS_KG === 4);
check('effMaxWeight: 12 base, 16 with pouch, 20 strong+pouch, 14 weak+pouch',
  effMaxWeightKg(false, false, false) === 12 && effMaxWeightKg(false, false, true) === 16
  && effMaxWeightKg(true, false, true) === 20 && effMaxWeightKg(false, true, true) === 14);
check('vest bite reduction is 30%', LEATHER_VEST_BITE_REDUCTION === 0.3);
check('bite with vest: 10 -> 7, brute 20 -> 14; without vest unchanged',
  biteDamageWithVest(10, true) === 7 && biteDamageWithVest(20, true) === 14
  && biteDamageWithVest(10, false) === 10 && biteDamageWithVest(20, false) === 20);

// --- 5. main3d.ts wiring (static) --------------------------------------------
const itemsBlock = (() => {
  const i = main3d.indexOf('const ITEMS: Record<string, ItemDef> = {');
  const j = main3d.indexOf('\n};', i);
  return main3d.slice(i, j);
})();
for (const id of IDS) check(`ITEMS has '${id}'`, itemsBlock.includes(`id: '${id}'`));
check('bow is a ranged weapon: 30 DMG, range 26, ammo arrow, silent noise 6',
  itemsBlock.includes("bow: { id: 'bow'") && itemsBlock.includes('dmg: 30')
  && itemsBlock.includes('range: 26') && itemsBlock.includes("ammoId: 'arrow'")
  && itemsBlock.includes('noise: 6'));
check('arrow is ammo', itemsBlock.includes("arrow: { id: 'arrow'") && itemsBlock.includes("kind: 'ammo'"));
check('bone_knife is melee 25 DMG', itemsBlock.includes("bone_knife: { id: 'bone_knife'")
  && itemsBlock.includes('dmg: 25') && itemsBlock.includes('melee: true'));
check('craft modal renders the hide recipes from the table',
  main3d.includes('...HIDE_CRAFT_RECIPES.map') && main3d.includes("canCraftHideRecipe(r, (id) => countItem(id)"));
check('craft handler implements hide recipes generically',
  main3d.includes('findHideCraftRecipe(id)') && main3d.includes('canCraftHideRecipe(recipe, (x) => countItem(x)'));
check('craft handler refunds ingredients when the bag is full',
  main3d.includes('Túi quá nặng — không cầm nổi thành phẩm!'));
check('pouch raises the cap in addItem (first pouch counts before the check) (S10a: logic trong inventory3d.ts)',
  invSrc.includes("id === 'leather_pouch'") && invSrc.includes('LEATHER_POUCH_BONUS_KG'));
check('maxWeight recalculated on every bag change + on save load (S10a: wrapper in main3d, effMaxWeightKg in inventory3d)',
  main3d.includes('recalcMaxWeight()') && invSrc.includes('effMaxWeightKg('));
check('bow shoots silently: no gunshot / no muzzle flash for the bow (S10b: performAttack in combat3d)',
  combatSrc.includes("w.id === 'bow'") && combatSrc.includes('h.playSwing()')
  && combatSrc.includes("if (w.id !== 'bow')"));
check('vest reduces zombie bite damage at the bite site (S10b: bite roll in combat3d)',
  combatSrc.includes('biteDamageWithVest(') && combatSrc.includes("countItem('leather_vest') > 0"));
// UI đợt 1: pouch/vest không còn là dòng chữ HUD mà là ô moodle (icon +
// tooltip) — lợi ích vẫn hiện đúng tên + mô tả.
check('pouch + vest show as moodle badges',
  main3d.includes("pushMoodle('good', 'leather-pouch', '🎒', 'Bao da', 'Sức chứa +4 kg')")
  && main3d.includes("pushMoodle('good', 'leather-vest', '🦺', 'Áo da', 'Zombie cắn nhẹ hơn 30%')"));
check('hidecraft3d imported by main3d',
  main3d.includes("from './hidecraft3d'") && main3d.includes('HIDE_CRAFT_RECIPES'));

// --- 6. Butcher tool + material source ---------------------------------------
check('bone_knife is a butcher tool (after katana/axe)',
  animalsSrc.includes("'katana', 'axe', 'bone_knife'"));
check('loot never rolls deer_hide / sinew / bone (butchering only)',
  !lootSrc.includes('deer_hide') && !lootSrc.includes('sinew') && !lootSrc.includes("'bone'"));

if (fail > 0) {
  console.log(`\ncheck_hidecraft3d: ${fail} FAIL`);
  process.exit(1);
}
console.log('\ncheck_hidecraft3d: ALL PASS');
