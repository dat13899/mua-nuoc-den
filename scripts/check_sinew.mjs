// GĐ77 sinew + bones self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits, GĐ75 deer
// and GĐ76 blood trail unchanged; traps untouched; meat still cooks
// through cook_meat), the new butcher yields (deer 6 meat + 1 hide +
// 2 sinew + 5 bones, rabbit 2 meat + 1 hide + 1 sinew + 0 bones), the
// new items (sinew / sinew thread / bone / bone meal / bone knife),
// the three new recipes (sinew thread, bone knife, bone meal), the
// `alt` substitute mechanism (sinew thread IS thread for the sew
// recipes and the rod line), the bone-knife-as-butcher-knife change,
// the bone-meal fertiliser wiring, the craft XP grants, and the save
// contract (sinew/bones are plain items — no new save fields; an old
// save loads). Run: node scripts/check_sinew.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'sinew-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const {
  // GĐ77 module under test
  RABBIT_BUTCHER_SINEW, RABBIT_BUTCHER_BONES, DEER_BUTCHER_SINEW, DEER_BUTCHER_BONES,
  butcherRabbitYield, butcherDeerYield, findButcherKnife, BUTCHER_KNIFE_IDS,
  // GĐ74/75/76 (must be unchanged)
  RABBIT_HP, RABBIT_FLEE_SPEED, RABBIT_COUNT_PER_ZONE, RABBIT_BUTCHER_TIME_SEC,
  RABBIT_BUTCHER_MEAT, RABBIT_BUTCHER_HIDE, DEER_HP, DEER_FLEE_SPEED,
  // GĐ79: adults no longer spawn scattered 2/zone — they spawn as
  // ONE herd (1 buck + 2-3 does); the herd count replaces the old
  // DEER_COUNT_PER_ZONE (removed, see check_herd.mjs).
  HERD_COUNT_PER_ZONE, DEER_BUTCHER_TIME_SEC, DEER_BUTCHER_MEAT, DEER_BUTCHER_HIDE,
  BLOODTRAIL_DROP_EVERY_M, BLOODTRAIL_DROP_EVERY_M_HEAVY, BLOODTRAIL_HEAVY_HP_FRAC,
  BLOODTRAIL_LIFETIME_MIN, BLOODTRAIL_BLEED_PER_MIN,
  // audit: the things GĐ77 reuses (must already exist, unchanged)
  TRAP_ANIMALS, trapAnimalById, COOK_RECIPES, ITEM_DEFS, BARE_HANDS,
  recipeById, canCraft, consumeIngredients, removeDefs, countOfDef,
  freshSkills, makeItem, Inventory, RECIPES, SKILL_XP,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const trappingSrc = readFileSync('src/trapping.ts', 'utf8');
const craftingSrc = readFileSync('src/crafting.ts', 'utf8');

// --- audit: what GĐ77 reuses (and must NOT have changed) -------------------
check('audit: GĐ74 rabbits unchanged (HP 10, flee 5.5, 5/zone, butcher 8s, yield 2 meat + 1 hide)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_COUNT_PER_ZONE === 5 &&
  RABBIT_BUTCHER_TIME_SEC === 8 && RABBIT_BUTCHER_MEAT === 2 && RABBIT_BUTCHER_HIDE === 1,
  `${RABBIT_HP}/${RABBIT_FLEE_SPEED}/${RABBIT_COUNT_PER_ZONE}`);
check('audit: GĐ75 deer unchanged (HP 40, flee 7.0, 1 herd/zone, butcher 20s, yield 6 meat + 1 hide)',
  DEER_HP === 40 && DEER_FLEE_SPEED === 7.0 && HERD_COUNT_PER_ZONE === 1 &&
  DEER_BUTCHER_TIME_SEC === 20 && DEER_BUTCHER_MEAT === 6 && DEER_BUTCHER_HIDE === 1,
  `${DEER_HP}/${DEER_FLEE_SPEED}/${HERD_COUNT_PER_ZONE}`);
check('audit: GĐ76 blood trail unchanged (drop every 2m light / 1m heavy, heavy below 30% HP, 30 min life, bleed 1 HP/min)',
  BLOODTRAIL_DROP_EVERY_M === 2 && BLOODTRAIL_DROP_EVERY_M_HEAVY === 1 &&
  BLOODTRAIL_HEAVY_HP_FRAC === 0.3 && BLOODTRAIL_LIFETIME_MIN === 30 &&
  BLOODTRAIL_BLEED_PER_MIN === 1,
  `${BLOODTRAIL_DROP_EVERY_M}/${BLOODTRAIL_DROP_EVERY_M_HEAVY}/${BLOODTRAIL_LIFETIME_MIN}`);
check('audit: GĐ15 trap rabbit still gives 2 abstract meat (traps untouched, no sinew/bone there)',
  trapAnimalById('rabbit').meat === 2 && TRAP_ANIMALS.find((a) => a.id === 'rabbit')?.meat === 2 &&
  !trappingSrc.includes('sinew') && !trappingSrc.includes('animal_bone') && !trappingSrc.includes('bone_meal'),
  '');
check('audit: animal meat is still the existing meat_raw, cooked by the existing cook_meat recipe',
  (() => {
    const r = COOK_RECIPES.find((x) => x.id === 'cook_meat');
    return !!r && r.ingredients.some((i) => i.id === 'meat_raw' && i.count === 1) && r.result.id === 'meat_cooked';
  })(),
  '');
check('audit: NO head item exists (B42 gives a head too — the game has no trophy/mount system, same call as the antlers in GĐ75)',
  !ITEM_DEFS.deer_head && !ITEM_DEFS.rabbit_head && !ITEM_DEFS.animal_head && !ITEM_DEFS.head && !ITEM_DEFS.stag_head,
  '');

// --- butcher yields ------------------------------------------------------------
check('butcher: rabbit yield is 2 meat + 1 hide + 1 sinew + 0 bones (B42: meat + small hide; sinew — "bigger animals give more", a rabbit gives some; bones too small to carve)',
  (() => {
    const y = butcherRabbitYield();
    return y.meat === 2 && y.hide === 1 && y.sinew === 1 && y.bones === 0 &&
      RABBIT_BUTCHER_SINEW === 1 && RABBIT_BUTCHER_BONES === 0;
  })(),
  JSON.stringify(butcherRabbitYield()));
check('butcher: deer yield is 6 meat + 1 hide + 2 sinew + 5 bones (B42: "Venison, a deer hide, sinew, bones and a head")',
  (() => {
    const y = butcherDeerYield();
    return y.meat === 6 && y.hide === 1 && y.sinew === 2 && y.bones === 5 &&
      DEER_BUTCHER_SINEW === 2 && DEER_BUTCHER_BONES === 5;
  })(),
  JSON.stringify(butcherDeerYield()));
check('butcher: deer bones sit at the low end of the published adult range (Animal Bone 5-8, eso-ui)',
  DEER_BUTCHER_BONES >= 5 && DEER_BUTCHER_BONES <= 8,
  DEER_BUTCHER_BONES);
check('butcher: deer gives strictly more sinew and bones than a rabbit (2 > 1, 5 > 0)',
  DEER_BUTCHER_SINEW > RABBIT_BUTCHER_SINEW && DEER_BUTCHER_BONES > RABBIT_BUTCHER_BONES,
  '');

// --- new items ------------------------------------------------------------------
check('item: animal_sinew exists (misc, 0.1 kg)',
  ITEM_DEFS.animal_sinew?.kind === 'misc' && ITEM_DEFS.animal_sinew?.weight === 0.1,
  JSON.stringify(ITEM_DEFS.animal_sinew));
check('item: sinew_thread exists (misc, 0.05 kg — the same weight as thread)',
  ITEM_DEFS.sinew_thread?.kind === 'misc' && ITEM_DEFS.sinew_thread?.weight === 0.05 &&
  ITEM_DEFS.thread?.weight === 0.05,
  JSON.stringify(ITEM_DEFS.sinew_thread));
check('item: animal_bone exists (misc, 0.3 kg)',
  ITEM_DEFS.animal_bone?.kind === 'misc' && ITEM_DEFS.animal_bone?.weight === 0.3,
  JSON.stringify(ITEM_DEFS.animal_bone));
check('item: bone_meal exists (misc, 0.3 kg)',
  ITEM_DEFS.bone_meal?.kind === 'misc' && ITEM_DEFS.bone_meal?.weight === 0.3,
  JSON.stringify(ITEM_DEFS.bone_meal));
check('item: bone_knife exists (weapon, 8 dmg — weaker than a kitchen knife 12, 20 durability vs 30)',
  ITEM_DEFS.bone_knife?.kind === 'weapon' && ITEM_DEFS.bone_knife?.damage === 8 &&
  ITEM_DEFS.bone_knife?.damage < ITEM_DEFS.knife?.damage &&
  ITEM_DEFS.bone_knife?.durability === 20 && ITEM_DEFS.bone_knife?.durability < ITEM_DEFS.knife?.durability,
  JSON.stringify(ITEM_DEFS.bone_knife));
check('item: sinew/bones are NOT lootable (each new id appears exactly twice in items.ts — the def key + the id value — never in a loot table)',
  (() => {
    const itemsSrc = readFileSync('src/items.ts', 'utf8');
    return ['animal_sinew', 'sinew_thread', 'animal_bone', 'bone_meal', 'bone_knife'].every(
      // \b keeps `make_sinew_thread` (a recipe id in a comment) from
      // counting as the `sinew_thread` item.
      (id) => (itemsSrc.match(new RegExp(`\\b${id}\\b`, 'g')) || []).length === 2,
    );
  })(),
  '');

// --- butcher knives ---------------------------------------------------------------
check('butcher: THREE knives count now (kitchen + forged steel + bone knife), no knife means no butcher',
  BUTCHER_KNIFE_IDS.length === 3 && BUTCHER_KNIFE_IDS.includes('bone_knife') &&
  findButcherKnife((id) => id === 'knife') === 'knife' &&
  findButcherKnife((id) => id === 'knife_steel') === 'knife_steel' &&
  findButcherKnife((id) => id === 'bone_knife') === 'bone_knife' &&
  findButcherKnife(() => false) === null,
  JSON.stringify(BUTCHER_KNIFE_IDS));
check('butcher: findButcherKnife prefers a steel knife over a bone knife when both are held',
  findButcherKnife((id) => id === 'knife_steel' || id === 'bone_knife') === 'knife_steel' &&
  findButcherKnife((id) => id === 'knife' || id === 'bone_knife') === 'knife',
  '');

// --- new recipes ------------------------------------------------------------------
check('recipe: make_sinew_thread — 1 sinew + hammer (tool) -> 2 sinew thread, 5s, no skill req (B42: "Hammer it into sinew thread")',
  (() => {
    const r = recipeById('make_sinew_thread');
    return !!r && r.result.id === 'sinew_thread' && r.result.count === 2 && r.timeSec === 5 &&
      !r.skillReq &&
      r.ingredients.some((i) => i.id === 'animal_sinew' && i.count === 1 && i.consumed) &&
      r.ingredients.some((i) => i.id === 'hammer' && i.consumed === false);
  })(),
  '');
check('recipe: carve_bone_knife — 1 bone + 1 sinew thread (binding) -> bone knife, 10s, no skill req',
  (() => {
    const r = recipeById('carve_bone_knife');
    return !!r && r.result.id === 'bone_knife' && r.result.count === 1 && r.timeSec === 10 &&
      !r.skillReq &&
      r.ingredients.some((i) => i.id === 'animal_bone' && i.count === 1 && i.consumed) &&
      r.ingredients.some((i) => i.id === 'sinew_thread' && i.count === 1 && i.consumed);
  })(),
  '');
check('recipe: grind_bone_meal — 1 bone + hammer (tool) -> 1 bone meal, 5s, no skill req',
  (() => {
    const r = recipeById('grind_bone_meal');
    return !!r && r.result.id === 'bone_meal' && r.result.count === 1 && r.timeSec === 5 &&
      !r.skillReq &&
      r.ingredients.some((i) => i.id === 'animal_bone' && i.count === 1 && i.consumed) &&
      r.ingredients.some((i) => i.id === 'hammer' && i.consumed === false);
  })(),
  '');
check('recipes: 3 new craft recipes join RECIPES (42 total: 33 craft + 9 build)',
  RECIPES.length === 42 &&
  ['make_sinew_thread', 'carve_bone_knife', 'grind_bone_meal'].every((id) => !!recipeById(id)),
  RECIPES.length);

// --- the `alt` substitute mechanism -------------------------------------------------
function invWith(...ids) {
  const inv = new Inventory();
  for (const id of ids) inv.add(makeItem(id));
  return inv;
}
check('alt: sew_rabbit_pouch is craftable with hide + SINEW THREAD (no thread) + Tailoring 1',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    const skills = freshSkills();
    skills.tailoring.level = 1;
    return canCraft(r, invWith('rabbit_hide', 'sinew_thread'), skills).ok;
  })(),
  '');
check('alt: sew_leather_coat is craftable with hide + 2 SINEW THREAD + Tailoring 2',
  (() => {
    const r = recipeById('sew_leather_coat');
    const skills = freshSkills();
    skills.tailoring.level = 2;
    return canCraft(r, invWith('deer_hide', 'sinew_thread', 'sinew_thread'), skills).ok;
  })(),
  '');
check('alt: sew_bag is craftable with cloth + 2 SINEW THREAD + Tailoring 2',
  (() => {
    const r = recipeById('sew_bag');
    const skills = freshSkills();
    skills.tailoring.level = 2;
    return canCraft(r, invWith('cloth', 'cloth', 'cloth', 'cloth', 'sinew_thread', 'sinew_thread'), skills).ok;
  })(),
  '');
check('alt: a MIXED bag works — 1 thread + 1 sinew thread satisfies a 2-thread recipe',
  (() => {
    const r = recipeById('sew_bag');
    const skills = freshSkills();
    skills.tailoring.level = 2;
    return canCraft(r, invWith('cloth', 'cloth', 'cloth', 'cloth', 'thread', 'sinew_thread'), skills).ok;
  })(),
  '');
check('alt: rod_craft accepts sinew thread as the fishing line (stick + wire + sinew thread)',
  (() => {
    const r = recipeById('rod_craft');
    return canCraft(r, invWith('stick', 'wire', 'sinew_thread'), freshSkills(), { fishing: true }).ok;
  })(),
  '');
check('alt: sweater_knit accepts sinew thread (4 sinew thread + 2 cloth, Tailoring 1)',
  (() => {
    const r = recipeById('sweater_knit');
    const skills = freshSkills();
    skills.tailoring.level = 1;
    return canCraft(r, invWith('sinew_thread', 'sinew_thread', 'sinew_thread', 'sinew_thread', 'cloth', 'cloth'), skills, { tailoring: true }).ok;
  })(),
  '');
check('alt: with neither thread nor sinew thread the recipe fails and the missing message names the alternative',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    const skills = freshSkills();
    skills.tailoring.level = 1;
    const chk = canCraft(r, invWith('rabbit_hide'), skills);
    return !chk.ok && chk.missing.join(' ').includes('Chỉ gân');
  })(),
  '');
check('alt: consumeIngredients spends THREAD first and keeps the sinew thread when both are held',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    const inv = invWith('rabbit_hide', 'thread', 'sinew_thread');
    consumeIngredients(r, inv);
    return countOfDef(inv, 'thread') === 0 && countOfDef(inv, 'sinew_thread') === 1 &&
      countOfDef(inv, 'rabbit_hide') === 0;
  })(),
  '');
check('alt: consumeIngredients falls back to sinew thread when no thread is held',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    const inv = invWith('rabbit_hide', 'sinew_thread');
    consumeIngredients(r, inv);
    return countOfDef(inv, 'sinew_thread') === 0 && countOfDef(inv, 'rabbit_hide') === 0;
  })(),
  '');
check('alt: removeDefs returns how many it removed (the count consumeIngredients spends from)',
  (() => {
    const inv = invWith('thread', 'thread');
    return removeDefs(inv, 'thread', 1) === 1 && removeDefs(inv, 'thread', 5) === 1 &&
      countOfDef(inv, 'thread') === 0;
  })(),
  '');
check('alt: plain thread still works exactly as before (no regression on the old path)',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    const skills = freshSkills();
    skills.tailoring.level = 1;
    return canCraft(r, invWith('rabbit_hide', 'thread'), skills).ok;
  })(),
  '');

// --- craft XP -----------------------------------------------------------------------
check('XP: SKILL_XP has tailoringPerSinew 5 and farmingBoneMeal 3 (both positive)',
  SKILL_XP.tailoringPerSinew === 5 && SKILL_XP.farmingBoneMeal === 3,
  `${SKILL_XP.tailoringPerSinew}/${SKILL_XP.farmingBoneMeal}`);
check('scene: hammering sinew thread trains Tailoring (make_sinew_thread + tailoringPerSinew)',
  scene.includes("a.recipeId === 'make_sinew_thread'") &&
  scene.includes("gainSkillXp('tailoring', SKILL_XP.tailoringPerSinew)"),
  '');
check('scene: grinding bone meal trains Farming (grind_bone_meal + farmingBoneMeal)',
  scene.includes("a.recipeId === 'grind_bone_meal'") &&
  scene.includes("gainSkillXp('farming', SKILL_XP.farmingBoneMeal)"),
  '');
check('scene: the rabbit-hide pouch finally trains Tailoring (GĐ74 gap — sew_rabbit_pouch joins the sew XP branch)',
  scene.includes("a.recipeId === 'sew_rabbit_pouch'") &&
  scene.includes("gainSkillXp('tailoring', SKILL_XP.tailoringPerBag)"),
  '');
check('scene: the bone knife grants no XP by design (whittling is a chore, like butchering)',
  scene.includes('carve_bone_knife grants no XP by design'),
  '');

// --- scene wiring: butcher yields ------------------------------------------------------
check('scene: completeTimed butcher pays sinew too and the notice lists it',
  scene.includes("if (a.kind === 'butcher')") &&
  scene.includes("makeItem('animal_sinew', this.clockMin)") &&
  scene.includes('gân thú — nấu thịt lên mà ăn!'),
  '');
check('scene: completeTimed butcherDeer pays sinew + bones and the notice lists both',
  scene.includes("if (a.kind === 'butcherDeer')") &&
  scene.includes("makeItem('animal_bone', this.clockMin)") &&
  scene.includes('xương thú — nấu thịt lên mà ăn!'),
  '');
check('scene: the knife notices now list the bone knife as a butcher knife',
  scene.includes('Cần dao (Dao bếp / Dao thép / Dao xương) để xẻ thịt thỏ') &&
  scene.includes('Cần dao (Dao bếp / Dao thép / Dao xương) để xẻ thịt hươu'),
  '');

// --- scene wiring: bone-meal fertiliser --------------------------------------------------
check('scene: the plot panel offers bone meal when there is no compost (fertilizeBone action)',
  scene.includes("act: 'fertilizeBone'") &&
  scene.includes('Bón bột xương (còn ${m})'),
  '');
check('scene: the fertilizeBone handler consumes bone_meal and fertilises like compost',
  scene.includes("a.act === 'fertilizeBone'") &&
  scene.includes("removeDefs(this.inventory, 'bone_meal', 1)") &&
  scene.includes('Đã bón bột xương — cây lớn nhanh hơn 30%, thu hoạch +1'),
  '');
check('scene: compost is still offered first when both fertilisers are held',
  scene.includes("act: 'fertilize',") && scene.includes('Bón phân compost (còn ${n})'),
  '');
check('scene: using bone meal from the bag points at the plot panel (like compost)',
  scene.includes("inst.defId === 'bone_meal'") &&
  scene.includes('Bột xương: bón cho luống đang trồng'),
  '');

// --- save contract ------------------------------------------------------------------------
check('save: sinew/bones are plain items — no new save fields (save.ts never mentions them)',
  !saveSrc.includes('animal_sinew') && !saveSrc.includes('sinew_thread') &&
  !saveSrc.includes('animal_bone') && !saveSrc.includes('bone_meal') &&
  !saveSrc.includes('bone_knife'),
  '');
check('save: old save loads — the butcher-yield change touches no save shape (animals are ambient, items serialize wholesale)',
  !saveSrc.includes('butcherRabbitYield') && !saveSrc.includes('butcherDeerYield'),
  '');
check('crafting: the alt field is declared on Ingredient (not a one-off hack in one recipe)',
  craftingSrc.includes('alt?: string[]'),
  '');

console.log(`\n${total - fail}/${total} sinew asserts passed`);
if (fail > 0) {
  console.log('SINEW CHECKS FAILED');
  process.exit(1);
}
console.log('ALL SINEW CHECKS PASSED');
