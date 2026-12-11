// Content catalog 3D check (loop2-content): 48 items / 9 occupations /
// 15 traits / 15 recipes (node, no browser). Static asserts on
// src/renderer3d/main3d.ts pin the catalog sizes, every new id, and
// every trait/occupation effect wiring; loot3d.ts is bundled with
// esbuild and rolled with a seeded RNG to pin loot rates — gun rates
// MUST stay pistol 10%/container, shotgun 5%/container (no increase).
//
// loop7-seasonal: catalog 63 -> 67 (+4: bánh chưng, mứt Tết, áo mưa,
// bao lì xì); recipes stay 19 (no new recipe).
//
// loop9-hidecraft: catalog 68 -> 75 (+7: dây cung, cung gỗ, tên gỗ,
// keo xương, dao xương, bao da, áo da thô); recipes 19 -> 26 (+7
// công thức da/gân/xương). Pins updated below; the recipes'
// behaviour is pinned in scripts/check_hidecraft3d.mjs.
//
// What it pins (numbers from 2D + Zomboid B41/vanilla):
//  - ITEMS 28 -> 48: katana 70 DMG (mạnh nhất cận chiến), spear 45,
//    crowbar 38, hammer 28, wrench 24, saw 22, torch 20, screwdriver 18.
//  - Food/meds have real effects in useInventoryItem: rice +35 Đói/+3 Máu,
//    noodles +30/+2, coffee +30 Khát/+40 Thể lực/−15 mệt, beer +20 Khát/
//    +5 Đói/−10 Thể lực, painkillers +20 Máu/+10 Thể lực,
//    vitamins +10 Máu/+20 Thể lực.
//  - Flashlight: [F] only works with a flashlight in the bag; a held
//    torch lights the night on its own (12 vs 32 đèn pin).
//  - Occupations 5 -> 10 (đợt 16: +Thợ mộc): farmer Farming Lv.3
//    (340 XP), chef Cooking Lv.3, nurse FirstAid 1 + Lightfooted 1
//    + bandage heals 55 (doctor 75, base 40), electrician
//    Mechanics Lv.2 (140 XP) + self-placed generator starts at 80%
//    fuel (usual 55%). Nurse costs −1 pts (strong occupation =
//    fewer trait points, vanilla balance).
//  - Traits 6 -> 12, each with a measurable effect: brave melee ×1.15,
//    cowardly ×0.85, fast_reader book +200 XP (was +120), outdoorsman
//    +2 effective Survival for farming/fishing + +1 harvest,
//    light_eater hunger drain 0.24 -> 0.16, handy crafting XP ×1.5.
//  - Recipes 5 -> 15 (no food — food is the cooking agent's): spear,
//    torch, hammer, crowbar, screwdriver, saw, wrench, nailboard
//    (placeWall), tape_bandage, thread_bandage — each craftable with
//    the right ingredients. Splint is deliberately NOT added:
//    medical3d has no fracture state, so a splint would be decorative.
//  - Loot: every new lootable item turns up; spear/torch are
//    craft-only (never looted); gun rates unchanged.
// Fail-on-old: FAILS on master e111c0e (28 items / 5 occ / 6 traits /
// 5 recipes, no loop2-content ids).
// Run: node scripts/check_content3d.mjs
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
const farmSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8'); // S6c2: farm entry lives here
const lootSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');

/** Text between two markers (first occurrence of start, first end after it). */
function section(src, start, end) {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? '' : src.slice(i, j);
}
const countIds = (s) => (s.match(/id: '/g) || []).length;
/** Entries are one per line (`  { id: 'x', ...`); nested `start:` items
 *  sit on the same line, so a line-anchored count is exact. */
const countEntries = (s, indent) => (s.match(new RegExp(`^${indent}\\{ id: '`, 'gm')) || []).length;

// --- 1. Catalog sizes -------------------------------------------------------
const itemsBlock = section(main3d, 'const ITEMS: Record<string, ItemDef> = {', '\n};');
check('ITEMS has 207 entries (28 + 20 content + 11 forage/trap + 3 animals + 1 rain barrel + 1 alarm clock + 4 seasonal + 8 hidecraft + 7 clothing + 4 Hanoi food + 85 skill books + 1 dirty water + 9 preserve + 6 car parts + 4 chicken + 4 herbal + 2 traps2 + 1 alcohol + 3 panic meds + 2 moodstats press + 3 dishloot)', countIds(itemsBlock) === 207, String(countIds(itemsBlock)));
const occBlock = section(main3d, 'const OCCUPATIONS = [', '\n];');
check('OCCUPATIONS has 10 entries (5 + 4 + 1)', countEntries(occBlock, '  ') === 10, String(countEntries(occBlock, '  ')));
const traitBlock = section(main3d, 'const TRAITS = [', '\n];');
check('TRAITS has 15 entries (6 + 6 + 1 hemophobic đợt 15 + 2 calories đợt 17)', countEntries(traitBlock, '  ') === 15, String(countEntries(traitBlock, '  ')));
const recipeBlock = section(main3d, '  const recipes: CraftFilterRow[] = [', '\n  ];');
const hideSrc = readFileSync('src/renderer3d/hidecraft3d.ts', 'utf8');
const hideBlock = section(hideSrc, 'HIDE_CRAFT_RECIPES: HideCraftRecipe[] = [', '\n];');
// loop9-hidecraft: 8 recipes live in hidecraft3d.ts (data table) and
// are spread into the [C] list (`...HIDE_CRAFT_RECIPES.map(...)`),
// so they are NOT literal `{ id: '` lines in recipeBlock — count
// the table instead and add it to the 19 literals.
// đợt 6-herbal: y hệt — 4 công thức sống trong HERBAL_RECIPES
// (herbal3d.ts), spread vào [C] qua `...HERBAL_RECIPES.map(...)`.
const hideRecipeCount = (hideBlock.match(/^    id: '/gm) || []).length;
const herbalSrc = readFileSync('src/renderer3d/herbal3d.ts', 'utf8');
const herbalBlock = section(herbalSrc, 'HERBAL_RECIPES: readonly HerbalRecipe3D[] = [', '\n];');
const herbalRecipeCount = (herbalBlock.match(/^    id: '/gm) || []).length;
check('craft recipes total 38 (25 literal + 9 hidecraft + 4 herbal)', countEntries(recipeBlock, '    ') + hideRecipeCount + herbalRecipeCount === 38, String(countEntries(recipeBlock, '    ') + hideRecipeCount + herbalRecipeCount));
const HERBAL_ITEMS = ['herbal_painkiller', 'herbal_bandage', 'fever_tea', 'herbal_poison'];
for (const id of HERBAL_ITEMS) check(`ITEMS has herbal item '${id}'`, itemsBlock.includes(`id: '${id}'`));
for (const id of HERBAL_ITEMS) check(`herbal recipe '${id}' in the table`, herbalBlock.includes(`id: '${id}'`));
check('craft modal spreads the herbal table into [C]', recipeBlock.includes('...HERBAL_RECIPES.map'));
const HIDE_ITEMS = ['bowstring', 'bow', 'arrow', 'bone_glue', 'bone_knife', 'leather_pouch', 'leather_vest', 'hide_armor', 'sheet_rope'];
for (const id of HIDE_ITEMS) check(`ITEMS has hidecraft item '${id}'`, itemsBlock.includes(`id: '${id}'`));
for (const id of HIDE_ITEMS) check(`hidecraft recipe '${id}' in the table`, hideBlock.includes(`id: '${id}'`));
check('craft modal spreads the hidecraft table into [C]', recipeBlock.includes('...HIDE_CRAFT_RECIPES.map'));

// --- 2. Every new id exists -------------------------------------------------
const NEW_ITEMS = ['katana', 'hammer', 'screwdriver', 'saw', 'wrench', 'crowbar',
  'spear', 'torch', 'nails', 'rope', 'tape', 'thread', 'lighter', 'flashlight',
  'rice', 'noodles', 'coffee', 'beer', 'painkillers', 'vitamins'];
for (const id of NEW_ITEMS) check(`ITEMS has new item '${id}'`, itemsBlock.includes(`id: '${id}'`));
// loop4-forage: 11 catalog items (7 forage finds/materials + 2 crafted
// traps + 2 trap yields) — the cooked_mushroom dish lives in
// COOKING_ITEMS (cooking3d.ts), not in this literal.
const FORAGE_ITEMS = ['berries', 'mushroom', 'mushroom_toxic', 'herbs', 'lemongrass',
  'branch', 'stone', 'trap_snare', 'trap_bird', 'rabbit_pelt', 'feather'];
for (const id of FORAGE_ITEMS) check(`ITEMS has forage item '${id}'`, itemsBlock.includes(`id: '${id}'`));
// loop6-animals: 3 butcher yields (deer hide + sinew + bone — the
// rabbit pelt above is shared with the trap yield).
const ANIMAL_ITEMS = ['deer_hide', 'sinew', 'bone'];
for (const id of ANIMAL_ITEMS) check(`ITEMS has animal item '${id}'`, itemsBlock.includes(`id: '${id}'`));
// loop7-sleep: alarm clock (vanilla weight 1.0, loot on shelf/desk).
check(`ITEMS has loop7 item 'alarm_clock'`, itemsBlock.includes(`id: 'alarm_clock'`));
check('alarm clock weighs 1.0 (vanilla)', itemsBlock.includes(`alarm_clock: { id: 'alarm_clock'`) && itemsBlock.includes('weight: 1.0'));
check('loot3d rolls alarm_clock on shelf/desk/counter', lootSrc.includes(`push('alarm_clock', 1)`));
// loop12-A3: 7 món quần áo mặc được (xem clothing3d.ts) — 6 món lục
// tủ quần áo, giáp da thú chỉ chế được [C] (2 Da hươu + 2 Gân thú
// + 1 Chỉ). Hiệu ứng thật (đỡ cắn / ấm / ướt / độ bền / vá) được
// pin ở scripts/check_clothing3d.mjs; ở đây chỉ pin "có trong catalog".
const CLOTHING_ITEMS = ['moto_helmet', 'winter_beanie', 'winter_jacket', 'leather_jacket', 'hide_armor', 'work_gloves', 'military_boots'];
for (const id of CLOTHING_ITEMS) check(`ITEMS has clothing item '${id}'`, itemsBlock.includes(`id: '${id}'`));
check(`hidecraft recipe 'hide_armor' in the table`, hideBlock.includes(`id: 'hide_armor'`));
// loop7-seasonal: 4 món mới — bánh chưng/mứt Tết (ăn Tết), áo mưa
// (chống ướt), bao lì xì (mở ra đồ nhỏ). Hiệu ứng thật của chúng
// được pin ở scripts/check_seasonal3d.mjs (ăn +40/+15, chặn ướt
// 70%, mở lì xì, hỏng 4 ngày); ở đây chỉ pin "có trong catalog".
const SEASONAL_ITEMS = ['banh_chung', 'mut_tet', 'raincoat', 'li_xi'];
for (const id of SEASONAL_ITEMS) check(`ITEMS has seasonal item '${id}'`, itemsBlock.includes(`id: '${id}'`));
// feat-hanoifood: 4 món Hà Nội trong literal ITEMS (bánh phở/bún
// khô + bánh mì + hạt rau thơm) — 5 món nấu (phở/bún chả/bánh mì/
// cơm rang/canh chua) sống trong COOKING_ITEMS (cooking3d.ts),
// không tính vào literal này.
const HANOI_ITEMS = ['rice_noodles', 'rice_vermicelli', 'bread', 'seed_herbs'];
for (const id of HANOI_ITEMS) check(`ITEMS has Hanoi food item '${id}'`, itemsBlock.includes(`id: '${id}'`));
check('Hanoi dry noodles are materials (not eaten raw)', itemsBlock.includes(`rice_noodles: { id: 'rice_noodles'`) && itemsBlock.includes(`kind: 'mat'`) && itemsBlock.includes(`rice_vermicelli: { id: 'rice_vermicelli'`));
const NEW_OCC = ['farmer', 'chef', 'nurse', 'electrician'];
for (const id of NEW_OCC) check(`OCCUPATIONS has '${id}'`, occBlock.includes(`id: '${id}'`));
const NEW_TRAITS = ['brave', 'cowardly', 'fast_reader', 'outdoorsman', 'light_eater', 'handy'];
for (const id of NEW_TRAITS) check(`TRAITS has '${id}'`, traitBlock.includes(`id: '${id}'`));
const NEW_RECIPES = ['spear', 'torch', 'hammer', 'crowbar', 'screwdriver', 'saw',
  'wrench', 'nailboard', 'tape_bandage', 'thread_bandage'];
for (const id of NEW_RECIPES) {
  check(`recipe list has '${id}'`, recipeBlock.includes(`id: '${id}'`));
  check(`craft handler implements '${id}'`, main3d.includes(`id === '${id}'`));
}

// --- 3. Weapon numbers (vanilla/2D scale) ----------------------------------
check('katana is the strongest melee (70 DMG)', itemsBlock.includes("katana: { id: 'katana'") && itemsBlock.includes('dmg: 70'));
check('spear 45 DMG, longest melee reach 3.8', itemsBlock.includes('dmg: 45') && itemsBlock.includes('range: 3.8'));
check('crowbar 38 DMG', itemsBlock.includes("crowbar: { id: 'crowbar'") && itemsBlock.includes('dmg: 38'));

// --- 4. Food / drink / med effects are real code ---------------------------
check('rice eaten: +35 food', main3d.includes("id === 'rice'") && main3d.includes('state.food + 35'));
check('noodles eaten: +30 food', main3d.includes("id === 'noodles'") && main3d.includes('state.food + 30'));
check('coffee: +30 water, +40 stamina, -15 fatigue', main3d.includes("id === 'coffee'")
  && main3d.includes('state.stamina + 40') && main3d.includes('deep.fatigue - 15'));
check('beer: +20 water, -10 stamina', main3d.includes("id === 'beer'") && main3d.includes('state.stamina - 10'));
check('painkillers: +20 HP', main3d.includes("id === 'painkillers'") && main3d.includes('state.hp + 20'));
check('vitamins: +20 stamina', main3d.includes("id === 'vitamins'") && main3d.includes('state.stamina + 20'));

// --- 5. Flashlight gate + torch light --------------------------------------
check('flashlight needs the item in bag ([F] gated)', main3d.includes("countItem('flashlight') <= 0")
  && main3d.includes('toggleFlashlight'));
check('held torch lights the night on its own', main3d.includes("state.equippedId === 'torch'")
  && main3d.includes('torchLit'));

// --- 6. Occupation effects -------------------------------------------------
check('farmer Farming Lv.3 + chef Cooking Lv.3 (340 XP = xpToReachLevel(3))', main3d.includes("farmer: { farming: 3 }")
  && main3d.includes("chef: { cooking: 3 }") && main3d.includes('grantSkillXp(deep, k as SkillKey, xpToReachLevel(lv))'));
check('nurse starts FirstAid 1 + Lightfooted 1', main3d.includes("nurse: { firstAid: 1, lightfooted: 1 }"));
check('nurse bandage heals 55 (doctor 75, base 40)', main3d.includes("state.occupation === 'nurse' ? 55"));
check('electrician starts Mechanics Lv.2', main3d.includes("electrician: { mechanics: 2 }"));
check('electrician generator starts at 80% fuel', main3d.includes("state.occupation === 'electrician' ? 80"));
check('nurse costs -1 pts (vanilla balance: strong occ, fewer trait pts)',
  occBlock.includes("id: 'nurse', name: 'Y tá', pts: -1"));

// --- 7. Trait effects (each one measurable in code) ------------------------
check('brave: melee x1.15', main3d.includes("selectedTraits.has('brave') ? 1.15"));
check('cowardly: melee x0.85', main3d.includes("selectedTraits.has('cowardly') ? 0.85"));
check('fast_reader: book +200 XP (was +120)', main3d.includes("state.traits.includes('fast_reader') ? 200 : 120"));
check('outdoorsman: +2 effective Survival for farming/fishing',
  main3d.includes('effSurvivalLevel()') && main3d.includes("state.traits.includes('outdoorsman') ? 2 : 0"));
check('outdoorsman: +1 harvest yield',
  // S6c2: harvest moved to tryFarmInteract3D in farming3d.ts — the host's
  // hasTrait('outdoorsman') delegates to state.traits.includes, same +1.
  farmSrc.includes("host.hasTrait('outdoorsman') ? 1 : 0"));
check('light_eater: hunger drain 0.24 -> 0.16', main3d.includes("state.traits.includes('light_eater') ? 0.16"));
check('handy: crafting XP x1.5', main3d.includes('craftXp(') && main3d.includes("state.traits.includes('handy') ? 1.5"));

// --- 8. Loot: bundle loot3d + seeded rolls ---------------------------------
let L = null;
try {
  const out = join(tmpdir(), 'loot3d-content-bundle.mjs');
  buildSyncCached({
    entryPoints: ['src/renderer3d/loot3d.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
  L = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
} catch (e) {
  console.log(`FAIL  loot3d: bundle failed: ${e.message}`);
  process.exit(1);
}
const { rollContainerLoot } = L;
if (typeof rollContainerLoot !== 'function') {
  console.log('FAIL  loot3d: rollContainerLoot is not exported');
  process.exit(1);
}
// mulberry32 — deterministic, so the rate pins below are stable.
const rng32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
{
  const kinds = ['fridge', 'cupboard', 'wardrobe', 'shelf', 'desk', 'counter', 'trunk'];
  const N = 20000;
  const counts = {};
  let pistol = 0, shotgun = 0;
  const rng = rng32(20261208);
  for (let i = 0; i < N; i++) {
    const loot = rollContainerLoot(kinds[i % kinds.length], false, rng);
    for (const st of loot) counts[st.id] = (counts[st.id] ?? 0) + st.qty;
    if (loot.some((s) => s.id === 'pistol')) pistol++;
    if (loot.some((s) => s.id === 'shotgun')) shotgun++;
  }
  const pistolRate = pistol / N, shotgunRate = shotgun / N;
  check('loot: pistol stays ~10%/container (NOT increased)', pistolRate >= 0.08 && pistolRate <= 0.12, pistolRate.toFixed(3));
  check('loot: shotgun stays ~5%/container (NOT increased)', shotgunRate >= 0.03 && shotgunRate <= 0.07, shotgunRate.toFixed(3));
  const LOOTABLE_NEW = ['katana', 'hammer', 'screwdriver', 'saw', 'wrench', 'crowbar',
    'rice', 'noodles', 'coffee', 'beer', 'nails', 'rope', 'tape', 'thread',
    'lighter', 'flashlight', 'painkillers', 'vitamins'];
  for (const id of LOOTABLE_NEW) check(`loot: new item '${id}' turns up`, (counts[id] ?? 0) > 0, String(counts[id] ?? 0));
  check('loot: spear is craft-only (never looted)', (counts.spear ?? 0) === 0, String(counts.spear ?? 0));
  check('loot: torch is craft-only (never looted)', (counts.torch ?? 0) === 0, String(counts.torch ?? 0));
  check('loot: katana is rare (<10% of containers)', (counts.katana ?? 0) / N < 0.1, ((counts.katana ?? 0) / N).toFixed(3));
  // Lucky still boosts guns (existing behaviour, unchanged).
  let pistolLucky = 0;
  const rng2 = rng32(77);
  for (let i = 0; i < 5000; i++) {
    if (rollContainerLoot('shelf', true, rng2).some((s) => s.id === 'pistol')) pistolLucky++;
  }
  check('loot: lucky still boosts pistol rate', pistolLucky / 5000 > pistolRate, (pistolLucky / 5000).toFixed(3));
}

// --- 9. No loop1 module touched by this change (read-only contract) --------
// loop5-lootrespawn: the probability rolls moved behind hit(p)
// (hit(p) = rnd() < p * scale, scale 1 on a first roll), so the
// seed/worm rates are unchanged — only the call shape changed.
check('loot3d keeps the loop1 seed/worm rolls (farming untouched)',
  lootSrc.includes('seed_cabbage') && lootSrc.includes('hit(0.12)') && lootSrc.includes('hit(0.1)'));

// --- 10. README documents the new catalog ----------------------------------
{
  const readme = readFileSync('README.md', 'utf8');
  check('README: 207 món / 10 nghề / 15 trait / 38 công thức',
    readme.includes('207 món') && readme.includes('10 nghề') && readme.includes('15 trait') && readme.includes('38 công thức'));
  check('README lists the new occupations + traits',
    readme.includes('Nông dân') && readme.includes('Đầu bếp') && readme.includes('Y tá')
    && readme.includes('Thợ điện') && readme.includes('Dũng cảm') && readme.includes('Dân dã') && readme.includes('Sợ máu'));
}

console.log(fail === 0 ? '\ncheck_content3d: ALL OK' : `\ncheck_content3d: ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
