import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ62 press self-check (node, no browser): bundles src/press.ts,
// src/items.ts, src/skills.ts, src/moodles.ts and src/save.ts with
// esbuild and asserts the Zomboid press rules — one newspaper read
// once for boredom relief (no XP), 11 skill magazines, an alarm clock
// that wakes you at a picked hour (04:00-10:00, Zomboid 3h/16h sleep
// bounds, 15m ring noise), loot rarity (shelf / desk / school), and
// save/load of the read flags + progress + alarm hour — plus the scene
// wiring (source checks).
// GĐ71 REWORK — magazines are vanilla RECIPE magazines now: reading
// one teaches 1-2 new recipes (15 total) and gives NO XP. The flat
// 25 XP of GĐ62 was the mod convention (W Patrick's Skill Literature),
// not vanilla — MAGAZINE_XP / MAGAZINE_MAX_LEVEL / magazineXpFor are
// gone, and this check FAILS on the old code (the recipe table and
// the magazine field on the new recipes do not exist there).
// Run: node scripts/check_press.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

// --- node localStorage polyfill (save.ts uses it at call time, like check_e2e)
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
  clear: () => store.clear(),
};

const out = __checkJoin(__checkTmpdir(), 'press-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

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
  // press.ts
  NEWSPAPER_READ_MIN,
  MAGAZINE_XP,
  MAGAZINE_READ_MIN,
  MAGAZINE_MAX_LEVEL,
  ALARM_HOUR_MIN,
  ALARM_HOUR_MAX,
  ALARM_DEFAULT_HOUR,
  ALARM_MIN_SLEEP_MIN,
  ALARM_MAX_SLEEP_MIN,
  ALARM_NOISE_RADIUS,
  MAGAZINE_RECIPES,
  magazineTitle,
  magazineSkillOf,
  recipesTaughtBy,
  magazineForRecipe,
  freshMagazinesRead,
  isMagazineRead,
  markMagazineRead,
  magazineXpFor,
  alarmWakeAt,
  freshPressSave,
  pressFromSave,
  // items.ts
  BOOK_SKILLS,
  MAGAZINE_SKILLS,
  MAGAZINE_TITLES,
  magazineDefId,
  NEWSPAPER_DEF_ID,
  ALARM_CLOCK_DEF_ID,
  ITEM_DEFS,
  LOOT_TABLES,
  SCHOOL_LOOT,
  rollLoot,
  makeItem,
  Inventory,
  // skills.ts
  SKILL_XP,
  gainXp,
  freshSkills,
  // survival.ts
  SURVIVAL,
  // moodles.ts
  MOOD,
  noteStimulus,
  stimulusForTimedKind,
  freshMoodState,
  // itemIcons.ts
  itemIconSpec,
  // crafting.ts
  RECIPES,
  recipeById,
  canCraft,
  isMagazineLocked,
  // food.ts
  COOK_RECIPES,
  cookRecipeById,
  // medical.ts
  freshMedical,
  addWound,
  applyPoultice,
  applyBandage,
  // sleep.ts
  classifySleepSpot,
  SLEEP_SPOTS,
  // fire.ts
  nearestPoolInRange,
  extinguishPool,
  EXTINGUISHER_USES,
  EXTINGUISHER_RANGE_M,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// --- the model: constants -----------------------------------------------
// Newspaper: a short 10-minute read (self-chosen — a newspaper is
// quicker than a 20-40 minute book volume). Magazine: 20 minutes
// (between a newspaper and a book volume). Alarm clock: Zomboid B42 —
// settable alarm, "The alarm also wakes you"; 15-tile ring; sleep
// never < 3h, never > 16h.
check('NEWSPAPER_READ_MIN is 10 game-minutes (short read, less than a 20-40 min book volume)', NEWSPAPER_READ_MIN === 10, NEWSPAPER_READ_MIN);
check('MAGAZINE_READ_MIN is 20 game-minutes (between a newspaper and a book volume)', MAGAZINE_READ_MIN === 20, MAGAZINE_READ_MIN);
check('alarm hour range is 04:00-10:00, default 07:00 (the game wake hour)', ALARM_HOUR_MIN === 4 && ALARM_HOUR_MAX === 10 && ALARM_DEFAULT_HOUR === 7, `${ALARM_HOUR_MIN}-${ALARM_HOUR_MAX} def ${ALARM_DEFAULT_HOUR}`);
check('Zomboid sleep bounds: never < 3h, never > 16h asleep', ALARM_MIN_SLEEP_MIN === 180 && ALARM_MAX_SLEEP_MIN === 960, `${ALARM_MIN_SLEEP_MIN}/${ALARM_MAX_SLEEP_MIN}`);
check('ALARM_NOISE_RADIUS is 15m (Zomboid: alarm clock sound radius 15 tiles)', ALARM_NOISE_RADIUS === 15, ALARM_NOISE_RADIUS);
check('read times convert to real seconds via minPerRealSec (10 min = 25s, 20 min = 50s)', (() => {
  return SURVIVAL.minPerRealSec === 0.4 && NEWSPAPER_READ_MIN / SURVIVAL.minPerRealSec === 25 && MAGAZINE_READ_MIN / SURVIVAL.minPerRealSec === 50;
})(), '');
// GĐ71: the flat-XP exports are GONE — a magazine gives no XP at all
// (vanilla recipe magazines). This assert fails on the GĐ62 code.
check('GĐ71: no flat magazine XP — MAGAZINE_XP / MAGAZINE_MAX_LEVEL / magazineXpFor no longer exist', MAGAZINE_XP === undefined && MAGAZINE_MAX_LEVEL === undefined && magazineXpFor === undefined, `${MAGAZINE_XP}/${MAGAZINE_MAX_LEVEL}/${typeof magazineXpFor}`);

// --- the 11 magazine items ------------------------------------------------
check('MAGAZINE_SKILLS is exactly the 11 learnable skills (same list as books/VHS)', JSON.stringify(MAGAZINE_SKILLS) === JSON.stringify(BOOK_SKILLS), MAGAZINE_SKILLS.join(','));
check('magazine titles are short 1993 names (Tạp chí Nấu ăn ngon, Xe máy, ...)', (() => {
  const want = {
    carpentry: 'Nghề mộc',
    cooking: 'Nấu ăn ngon',
    firstAid: 'Sức khỏe',
    farming: 'Nhà nông',
    fishing: 'Câu cá',
    mechanics: 'Xe máy',
    aiming: 'Bắn súng',
    reloading: 'Vũ khí',
    electrical: 'Điện tử',
    metalworking: 'Cơ khí',
    tailoring: 'May mặc',
  };
  return MAGAZINE_SKILLS.every((s) => MAGAZINE_TITLES[s] === want[s] && magazineTitle(s) === `Tạp chí ${want[s]}`);
})(), '');
check('magazineSkillOf maps magazine def ids to skills and null to anything else', (() => {
  return (
    magazineSkillOf('magazine_carpentry') === 'carpentry' &&
    magazineSkillOf('magazine_tailoring') === 'tailoring' &&
    magazineSkillOf('vhs_carpentry') === null &&
    magazineSkillOf('book_carpentry_1') === null &&
    magazineSkillOf('katana') === null &&
    magazineSkillOf('') === null
  );
})(), '');
const magazineDefIds = Object.keys(ITEM_DEFS).filter((id) => id.startsWith('magazine_'));
check('exactly 11 magazine defs exist (11 skills x 1 magazine)', magazineDefIds.length === 11, magazineDefIds.length);
check('every magazine def has kind magazine, weight 0.3, matching magazineSkill, and the right title', (() => {
  for (const skill of MAGAZINE_SKILLS) {
    const def = ITEM_DEFS[magazineDefId(skill)];
    if (!def) return false;
    if (def.kind !== 'magazine' || def.weight !== 0.3) return false;
    if (def.magazineSkill !== skill) return false;
    if (def.name !== magazineTitle(skill)) return false;
    if (def.name !== `Tạp chí ${MAGAZINE_TITLES[skill]}`) return false;
  }
  return true;
})(), '');
check('no magazines for the 5 non-learnable skills', (() => {
  for (const skill of ['strength', 'fitness', 'sprinting', 'sneaking', 'lightfooted']) {
    if (ITEM_DEFS[magazineDefId(skill)]) return false;
    if (magazineSkillOf(magazineDefId(skill))) return false;
  }
  return true;
})(), '');
check('worst real magazine label fits the 330px inventory column (UI rule)', (() => {
  // itemLabel() for a magazine is name + weight + the read / progress
  // suffix; the longest suffix is "  (Đã đọc 100%)". check_ui
  // estimates width as 7.5px/char and requires < 330px.
  const estW = (s) => s.length * 7.5;
  for (const skill of MAGAZINE_SKILLS) {
    const label = `${magazineTitle(skill)}  0.3kg  (Đã đọc 100%)`;
    if (estW(label) >= 330) return false;
  }
  return true;
})(), `longest: ${magazineTitle('cooking')}  0.3kg  (Đã đọc 100%)`);

// --- the newspaper + alarm clock items ------------------------------------
check('newspaper def: id newspaper, name Báo cũ, kind newspaper, weight 0.2', (() => {
  const def = ITEM_DEFS[NEWSPAPER_DEF_ID];
  return def && def.id === 'newspaper' && def.name === 'Báo cũ' && def.kind === 'newspaper' && def.weight === 0.2;
})(), JSON.stringify(ITEM_DEFS[NEWSPAPER_DEF_ID]));
check('alarm clock def: id alarm_clock, name Đồng hồ báo thức, kind misc, weight 1.0 (Zomboid item data)', (() => {
  const def = ITEM_DEFS[ALARM_CLOCK_DEF_ID];
  return def && def.id === 'alarm_clock' && def.name === 'Đồng hồ báo thức' && def.kind === 'misc' && def.weight === 1.0;
})(), JSON.stringify(ITEM_DEFS[ALARM_CLOCK_DEF_ID]));
check('item icons exist for the new kinds + the clock (GĐ45 lesson: Record<ItemKind> must cover every kind)', (() => {
  return (
    itemIconSpec('newspaper', 'newspaper').badge === '📰' &&
    itemIconSpec('magazine_carpentry', 'magazine').badge === '📗' &&
    itemIconSpec('alarm_clock', 'misc').badge === '⏰'
  );
})(), '');

// --- GĐ71: the magazine -> recipe table ------------------------------------
// 11 magazines teach 15 new recipes (13 craft + 2 cook). Every recipe
// id must exist, carry the matching `magazine` field, and be NEW —
// none of the 24 pre-GĐ71 recipes may be magazine-locked.
const MAGAZINE_RECIPE_IDS = Object.values(MAGAZINE_RECIPES).flat();
check('MAGAZINE_RECIPES covers all 11 magazine skills', MAGAZINE_SKILLS.every((s) => Array.isArray(MAGAZINE_RECIPES[s]) && MAGAZINE_RECIPES[s].length >= 1), '');
check('MAGAZINE_RECIPES teaches 15 recipes in total (11 magazines -> 1-2 each)', MAGAZINE_RECIPE_IDS.length === 15, MAGAZINE_RECIPE_IDS.length);
check('every magazine teaches 1-2 recipes (no empty, no 3+)', MAGAZINE_SKILLS.every((s) => MAGAZINE_RECIPES[s].length >= 1 && MAGAZINE_RECIPES[s].length <= 2), '');
check('no recipe is taught by two magazines', new Set(MAGAZINE_RECIPE_IDS).size === MAGAZINE_RECIPE_IDS.length, '');
check('every taught recipe exists in RECIPES or COOK_RECIPES', MAGAZINE_RECIPE_IDS.every((id) => recipeById(id) || cookRecipeById(id)), '');
check('every taught recipe carries the matching magazine field (both directions)', (() => {
  for (const skill of MAGAZINE_SKILLS) {
    for (const id of MAGAZINE_RECIPES[skill]) {
      const r = recipeById(id) || cookRecipeById(id);
      if (!r || r.magazine !== skill) return false;
    }
  }
  // and no other recipe claims a magazine field
  const all = [...RECIPES, ...COOK_RECIPES];
  return all.filter((r) => r.magazine).every((r) => MAGAZINE_RECIPE_IDS.includes(r.id));
})(), '');
check('exactly 15 recipes are magazine-locked (13 craft + 2 cook) — the 24 pre-GĐ71 recipes and the 9 pre-GĐ71 cook recipes are all open', (() => {
  const locked = [...RECIPES, ...COOK_RECIPES].filter((r) => r.magazine);
  return locked.length === 15 && locked.every((r) => MAGAZINE_RECIPE_IDS.includes(r.id));
})(), '');
check('recipesTaughtBy returns a copy per skill (mutating it does not corrupt the table)', (() => {
  const a = recipesTaughtBy('cooking');
  if (a.length !== 2 || !a.includes('cook_fish_soup') || !a.includes('cook_fried_rice')) return false;
  a.push('bogus');
  return recipesTaughtBy('cooking').length === 2;
})(), '');
check('magazineForRecipe round-trips: recipe -> skill -> table', MAGAZINE_RECIPE_IDS.every((id) => {
  const skill = magazineForRecipe(id);
  return skill !== null && MAGAZINE_RECIPES[skill].includes(id);
}) && magazineForRecipe('bandage') === null && magazineForRecipe('cook_rice') === null && magazineForRecipe('bogus') === null, '');
check('fresh run has read no magazines; mark/is are per-skill flags', (() => {
  const r = freshMagazinesRead();
  if (MAGAZINE_SKILLS.some((s) => isMagazineRead(r, s))) return false;
  markMagazineRead(r, 'fishing');
  return isMagazineRead(r, 'fishing') && !isMagazineRead(r, 'farming') && !isMagazineRead(r, 'cooking');
})(), '');

// --- GĐ71: each new recipe — ingredients, skill, time ----------------------
// [id, skill, timeSec, skillReq level or null, needsStove, ingredients:
//  [defId, count, consumed]]
const RECIPE_SPECS = [
  ['spear_fire', 'carpentry', 8, null, false, [['spear', 1, true], ['lighter', 1, false]]],
  ['poultice_herb', 'firstAid', 6, null, false, [['herbs', 1, true], ['cloth', 1, true]]],
  ['compost_quick', 'farming', 10, null, false, [['dry_leaves', 5, true]]],
  ['rod_craft', 'fishing', 10, null, false, [['stick', 1, true], ['wire', 1, true], ['thread', 1, true]]],
  ['rod_repair', 'fishing', 8, null, false, [['fishing_rod', 1, true], ['wire', 1, true]]],
  ['fire_extinguisher', 'mechanics', 8, null, false, [['metal_sheet', 1, true], ['gas_canister', 1, true]]],
  ['zip_gun', 'aiming', 15, 1, false, [['pipe', 1, true], ['nails', 2, true]]],
  ['shotgun_sawed', 'reloading', 10, null, false, [['shotgun_12g', 1, true], ['saw', 1, false]]],
  ['generator_craft', 'electrical', 30, 2, false, [['metal_sheet', 2, true], ['car_parts', 2, true], ['wire', 2, true], ['battery', 1, true]]],
  ['knife_steel', 'metalworking', 12, null, false, [['metal_sheet', 1, true], ['gas_canister', 1, true], ['welding_torch', 1, false]]],
  ['axe_steel', 'metalworking', 15, null, false, [['metal_sheet', 1, true], ['stick', 1, true], ['gas_canister', 1, true], ['welding_torch', 1, false]]],
  ['sleeping_bag', 'tailoring', 20, 2, false, [['cloth', 4, true], ['thread', 2, true]]],
  ['sweater_knit', 'tailoring', 20, 1, false, [['thread', 4, true], ['cloth', 2, true]]],
  ['cook_fish_soup', 'cooking', 15, null, true, [['fish_roach', 1, true], ['vegetables', 1, true], ['water', 1, true]]],
  ['cook_fried_rice', 'cooking', 12, null, true, [['rice', 1, true], ['vegetables', 1, true]]],
];
for (const [id, skill, timeSec, reqLv, needsStove, ings] of RECIPE_SPECS) {
  check(`GĐ71 recipe ${id}: ${skill}, ${timeSec}s, correct ingredients/tools/skillReq/stove`, (() => {
    const r = recipeById(id) || cookRecipeById(id);
    if (!r) return false;
    if (r.magazine !== skill) return false;
    if (r.timeSec !== timeSec) return false;
    if (Boolean(r.needsStove) !== needsStove) return false;
    if (reqLv === null) {
      if (r.skillReq) return false;
    } else if (!r.skillReq || r.skillReq.skill !== skill || r.skillReq.level !== reqLv) return false;
    if (r.ingredients.length !== ings.length) return false;
    return ings.every(([iid, count, consumed]) =>
      r.ingredients.some((i) => i.id === iid && i.count === count && i.consumed === consumed));
  })(), '');
}
check('the two forged blades are metalwork recipes (torch + gas, Metalworking XP)', (() => {
  const k = recipeById('knife_steel');
  const a = recipeById('axe_steel');
  return k?.metalwork === true && a?.metalwork === true;
})(), '');
check('rod_repair consumes the old rod and returns a fresh one (same def, 100% condition via makeItem)', (() => {
  const r = recipeById('rod_repair');
  return r?.result?.id === 'fishing_rod' && r?.result?.count === 1 && makeItem('fishing_rod').condition === 100;
})(), '');

// --- GĐ71: gating — unread = locked, read = craftable ----------------------
function invWith(...ids) {
  const inv = new Inventory();
  for (const id of ids) inv.add(makeItem(id));
  return inv;
}
function skillsAt(levels) {
  const s = freshSkills();
  for (const [skill, lv] of Object.entries(levels)) s[skill].level = lv;
  return s;
}
check('isMagazineLocked: magazine recipes locked unread, open after reading; old recipes never locked', (() => {
  const unread = freshMagazinesRead();
  const read = freshMagazinesRead();
  markMagazineRead(read, 'carpentry');
  return (
    isMagazineLocked(recipeById('spear_fire'), unread) === true &&
    isMagazineLocked(recipeById('spear_fire'), read) === false &&
    isMagazineLocked(recipeById('spear_fire'), undefined) === true &&
    isMagazineLocked(recipeById('bandage'), unread) === false &&
    isMagazineLocked(cookRecipeById('cook_fish_soup'), unread) === true &&
    isMagazineLocked(cookRecipeById('cook_rice'), unread) === false
  );
})(), '');
check('canCraft refuses an unread magazine recipe and names the magazine', (() => {
  const inv = invWith('spear', 'lighter');
  const chk = canCraft(recipeById('spear_fire'), inv, skillsAt({}), freshMagazinesRead());
  return chk.ok === false && chk.missing.some((m) => m.includes('Tạp chí Nghề mộc'));
})(), '');
check('canCraft allows the same recipe once the magazine is read (ingredients present)', (() => {
  const inv = invWith('spear', 'lighter');
  const read = freshMagazinesRead();
  markMagazineRead(read, 'carpentry');
  return canCraft(recipeById('spear_fire'), inv, skillsAt({}), read).ok === true;
})(), '');
check('canCraft still refuses when ingredients are missing even after reading', (() => {
  const read = freshMagazinesRead();
  markMagazineRead(read, 'carpentry');
  const chk = canCraft(recipeById('spear_fire'), new Inventory(), skillsAt({}), read);
  return chk.ok === false && chk.missing.some((m) => m.includes('Giáo gỗ'));
})(), '');
check('canCraft enforces the skill requirement on magazine recipes too (zip gun needs Aiming 1, generator Electrical 2)', (() => {
  const read = freshMagazinesRead();
  markMagazineRead(read, 'aiming');
  markMagazineRead(read, 'electrical');
  const zipNoSkill = canCraft(recipeById('zip_gun'), invWith('pipe', 'nails', 'nails'), skillsAt({ aiming: 0 }), read);
  const zipOk = canCraft(recipeById('zip_gun'), invWith('pipe', 'nails', 'nails'), skillsAt({ aiming: 1 }), read);
  const genNoSkill = canCraft(recipeById('generator_craft'), invWith('metal_sheet', 'metal_sheet', 'car_parts', 'car_parts', 'wire', 'wire', 'battery'), skillsAt({ electrical: 1 }), read);
  const genOk = canCraft(recipeById('generator_craft'), invWith('metal_sheet', 'metal_sheet', 'car_parts', 'car_parts', 'wire', 'wire', 'battery'), skillsAt({ electrical: 2 }), read);
  return zipNoSkill.ok === false && zipOk.ok === true && genNoSkill.ok === false && genOk.ok === true;
})(), '');
check('canCraft allows the cook recipes once the cooking magazine is read (stove is a scene check, not a canCraft check)', (() => {
  const read = freshMagazinesRead();
  markMagazineRead(read, 'cooking');
  const soup = canCraft(cookRecipeById('cook_fish_soup'), invWith('fish_roach', 'vegetables', 'water'), skillsAt({}), read);
  const rice = canCraft(cookRecipeById('cook_fried_rice'), invWith('rice', 'vegetables'), skillsAt({}), read);
  return soup.ok === true && rice.ok === true;
})(), '');

// --- GĐ71: the new item defs ------------------------------------------------
check('new weapon defs: spear_fire / zip_gun / shotgun_sawed / knife_steel / axe_steel', (() => {
  const sf = ITEM_DEFS.spear_fire;
  const zg = ITEM_DEFS.zip_gun;
  const ss = ITEM_DEFS.shotgun_sawed;
  const ks = ITEM_DEFS.knife_steel;
  const as = ITEM_DEFS.axe_steel;
  return (
    sf?.kind === 'weapon' && sf.damage === 22 && sf.range === 2.3 && sf.durability === 30 && sf.weight === 1.0 &&
    zg?.kind === 'weapon' && zg.isGun === true && zg.ammoId === 'ammo_9mm' && zg.magSize === 1 && zg.damage === 20 && zg.range === 10 && zg.wearPerShot === 2.0 &&
    ss?.kind === 'weapon' && ss.isGun === true && ss.ammoId === 'ammo_shell' && ss.magSize === 2 && ss.damage === 12 && ss.pellets === 8 && ss.spreadDeg === 20 && ss.range === 10 &&
    ks?.kind === 'weapon' && ks.damage === 18 && ks.durability === 60 && ks.weight === 0.5 &&
    as?.kind === 'weapon' && as.damage === 34 && as.durability === 120 && as.weight === 1.8
  );
})(), '');
check('new misc/medical defs: poultice (medical 0.1), fire_extinguisher (misc 2.0), sleeping_bag (misc 1.5)', (() => {
  return (
    ITEM_DEFS.poultice?.kind === 'medical' && ITEM_DEFS.poultice?.weight === 0.1 &&
    ITEM_DEFS.fire_extinguisher?.kind === 'misc' && ITEM_DEFS.fire_extinguisher?.weight === 2.0 &&
    ITEM_DEFS.sleeping_bag?.kind === 'misc' && ITEM_DEFS.sleeping_bag?.weight === 1.5
  );
})(), '');
check('new food defs: fish_soup (hunger 40, thirst 10, 2-day shelf), fried_rice (hunger 45, 2-day shelf)', (() => {
  const fs = ITEM_DEFS.fish_soup;
  const fr = ITEM_DEFS.fried_rice;
  return (
    fs?.kind === 'food' && fs.hunger === 40 && fs.thirst === 10 && fs.shelfLifeMin === 2 * 1440 &&
    fr?.kind === 'food' && fr.hunger === 45 && fr.shelfLifeMin === 2 * 1440
  );
})(), '');
check('the new craft results are NEVER looted (no loot table / school entry mentions them)', (() => {
  const ids = ['spear_fire', 'poultice', 'fire_extinguisher', 'zip_gun', 'shotgun_sawed', 'knife_steel', 'axe_steel', 'sleeping_bag', 'fish_soup', 'fried_rice'];
  const allEntries = [...Object.values(LOOT_TABLES).flatMap((t) => t.entries), ...SCHOOL_LOOT.entries];
  return ids.every((id) => !allEntries.some((e) => e.id === id));
})(), '');
check('crafting the new recipes trains the right skill (SKILL_XP constants exist)', (() => {
  return (
    SKILL_XP.farmingCompost === 6 &&
    SKILL_XP.fishingCraft === 5 &&
    SKILL_XP.mechanicsCraft === 5 &&
    SKILL_XP.aimingCraft === 5 &&
    SKILL_XP.reloadingCraft === 5
  );
})(), '');

// --- GĐ71: the poultice — bandage + disinfect in one step -------------------
check('applyPoultice bandages AND disinfects a laceration in one step (infection cleared)', (() => {
  const m = freshMedical();
  const w = addWound(m, 'laceration', 'torso', 0, () => 0.99); // rng 0.99: no Knox roll
  w.infection = 40;
  if (applyPoultice(m, w.id) !== true) return false;
  return w.bandaged === true && w.disinfected === true && w.infection === 0 && w.dirt === 0;
})(), '');
check('applyPoultice works on a burn (bandageable like any burn) but NOT on a fracture or an already-bandaged / stitched wound', (() => {
  const m = freshMedical();
  const burn = addWound(m, 'burn', 'armL', 0, () => 0.99);
  const frac = addWound(m, 'fracture', 'legL', 0, () => 0.99);
  const cut = addWound(m, 'laceration', 'armR', 0, () => 0.99);
  applyBandage(m, cut.id);
  const stitched = addWound(m, 'bite', 'legR', 0, () => 0.99);
  // stitch it first via the medical module's own stitch? stitch lives in medical.ts — use the wound flags directly:
  stitched.stitched = true;
  return (
    applyPoultice(m, burn.id) === true &&
    applyPoultice(m, frac.id) === false &&
    applyPoultice(m, cut.id) === false &&
    applyPoultice(m, stitched.id) === false &&
    applyPoultice(m, 9999) === false
  );
})(), '');
check('a plain bandage does NOT disinfect (the poultice is the only one-step bandage+disinfect)', (() => {
  const m = freshMedical();
  const w = addWound(m, 'laceration', 'torso', 0, () => 0.99);
  w.infection = 30;
  applyBandage(m, w.id);
  return w.bandaged === true && w.disinfected === false && w.infection === 30;
})(), '');

// --- GĐ71: the sleeping bag — any spot sleeps like a bed --------------------
check('classifySleepSpot: outdoors + sleeping bag = bed (no sore neck, full restore)', (() => {
  const spot = classifySleepSpot({ nearBed: false, insideBuilding: false, hotelBed: false, hasSleepingBag: true });
  return spot === 'bed' && SLEEP_SPOTS[spot].soreChance === 0 && SLEEP_SPOTS[spot].restoreMult === 1;
})(), '');
check('classifySleepSpot: indoors floor + sleeping bag = bed; without the bag it stays floor', (() => {
  const withBag = classifySleepSpot({ nearBed: false, insideBuilding: true, hotelBed: false, hasSleepingBag: true });
  const noBag = classifySleepSpot({ nearBed: false, insideBuilding: true, hotelBed: false });
  return withBag === 'bed' && noBag === 'floor';
})(), '');
check('classifySleepSpot: a real bed still wins over the bag (hotel bed = goodBed)', (() => {
  const hotel = classifySleepSpot({ nearBed: true, insideBuilding: true, hotelBed: true, hasSleepingBag: true });
  const plain = classifySleepSpot({ nearBed: true, insideBuilding: true, hotelBed: false, hasSleepingBag: true });
  return hotel === 'goodBed' && plain === 'bed';
})(), '');
check('classifySleepSpot: no bag, no bed = floor indoors / ground outdoors (unchanged)', (() => {
  return (
    classifySleepSpot({ nearBed: false, insideBuilding: true, hotelBed: false }) === 'floor' &&
    classifySleepSpot({ nearBed: false, insideBuilding: false, hotelBed: false }) === 'ground'
  );
})(), '');

// --- GĐ71: the fire extinguisher — 5 uses, 3m, molotov pools only ----------
check('EXTINGUISHER_USES is 5 and EXTINGUISHER_RANGE_M is 3', EXTINGUISHER_USES === 5 && EXTINGUISHER_RANGE_M === 3, `${EXTINGUISHER_USES}/${EXTINGUISHER_RANGE_M}`);
check('nearestPoolInRange finds the nearest pool whose edge is within 3m (inside a pool counts)', (() => {
  const pools = [
    { id: 1, x: 10, y: 0, r: 3, leftSec: 10 },
    { id: 2, x: 100, y: 0, r: 3, leftSec: 10 },
  ];
  // player at (0,0): pool 1 edge is 7m away — out of range
  if (nearestPoolInRange(pools, 0, 0) !== null) return false;
  // player at (5,0): pool 1 edge is 2m away — in range
  if (nearestPoolInRange(pools, 5, 0)?.id !== 1) return false;
  // player inside pool 2: edge distance is negative — in range
  if (nearestPoolInRange(pools, 100, 0)?.id !== 2) return false;
  // nearest wins when two pools are in range
  const two = [
    { id: 1, x: 4, y: 0, r: 1, leftSec: 10 },
    { id: 2, x: 2, y: 0, r: 1, leftSec: 10 },
  ];
  return nearestPoolInRange(two, 0, 0)?.id === 2;
})(), '');
check('extinguishPool removes only that pool (the rest keep burning)', (() => {
  const pools = [
    { id: 1, x: 10, y: 0, r: 3, leftSec: 10 },
    { id: 2, x: 20, y: 0, r: 3, leftSec: 10 },
  ];
  const out = extinguishPool(pools, pools[0]);
  return out.length === 1 && out[0].id === 2 && pools.length === 2;
})(), '');

// --- newspaper relief: boredom first, never XP -----------------------------
check('MOOD press reliefs are 10 boredom / 5 unhappiness / 5 stress (short read, less than a book 25/15/10)', MOOD.pressBoredomRelief === 10 && MOOD.pressUnhappinessRelief === 5 && MOOD.pressStressRelief === 5, `${MOOD.pressBoredomRelief}/${MOOD.pressUnhappinessRelief}/${MOOD.pressStressRelief}`);
check("stimulusForTimedKind maps 'readPress' and 'readMagazine' to the press class (both are short reads)", stimulusForTimedKind('readPress') === 'readPress' && stimulusForTimedKind('readMagazine') === 'readPress', '');
check("stimulusForTimedKind leaves book/TV/VHS and work classes alone", stimulusForTimedKind('read') === 'read' && stimulusForTimedKind('watchVhs') === 'watchVhs' && stimulusForTimedKind('craft') === 'work', '');
check('noteStimulus(readPress) relieves 10 boredom / 5 unhappiness / 5 stress and clamps at 0', (() => {
  const s = noteStimulus({ ...freshMoodState(), boredom: 50, unhappiness: 30, stress: 20 }, 'readPress');
  if (s.boredom !== 40 || s.unhappiness !== 25 || s.stress !== 15) return false;
  const floored = noteStimulus({ ...freshMoodState(), boredom: 3, unhappiness: 2, stress: 1 }, 'readPress');
  return floored.boredom === 0 && floored.unhappiness === 0 && floored.stress === 0;
})(), '');

// --- alarm wake hour: next occurrence, 3h min / 16h max ---------------------
// clockMin is absolute in-game minutes (day 1 = 1440..2879, day 2 = 2880..4319).
check('alarmWakeAt: 23:00 + alarm 05:00 wakes next day 05:00 (6h)', alarmWakeAt(1440 + 23 * 60, 5) === 1440 + 24 * 60 + 5 * 60, alarmWakeAt(1440 + 23 * 60, 5));
check('alarmWakeAt: 02:00 + alarm 05:00 wakes same day 05:00 (exactly 3h — the minimum, allowed)', alarmWakeAt(2880 + 2 * 60, 5) === 2880 + 5 * 60, alarmWakeAt(2880 + 2 * 60, 5));
check('alarmWakeAt: 01:30 + alarm 05:00 wakes same day 05:00 (3.5h)', alarmWakeAt(2880 + 90, 5) === 2880 + 5 * 60, alarmWakeAt(2880 + 90, 5));
check('alarmWakeAt: 01:00 + alarm 05:00 would be 4h — no push to the next day', alarmWakeAt(2880 + 60, 5) === 2880 + 5 * 60, alarmWakeAt(2880 + 60, 5));
check('alarmWakeAt: 04:30 + alarm 05:00 is 30 min away (< 3h) so it pushes to the next day — but that is 24.5h away (> 16h) so it clamps to 16h (20:30)', alarmWakeAt(2880 + 270, 5) === 2880 + 270 + 960, alarmWakeAt(2880 + 270, 5));
check('alarmWakeAt: 23:30 + alarm 04:00 wakes next day 04:00 (4.5h)', alarmWakeAt(1440 + 23 * 60 + 30, 4) === 1440 + 24 * 60 + 4 * 60, alarmWakeAt(1440 + 23 * 60 + 30, 4));
check('alarmWakeAt: 19:00 + alarm 10:00 wakes next day 10:00 (15h)', alarmWakeAt(1440 + 19 * 60, 10) === 1440 + 24 * 60 + 10 * 60, alarmWakeAt(1440 + 19 * 60, 10));
check('alarmWakeAt: 18:00 + alarm 10:00 wakes next day 10:00 (exactly 16h — the maximum, allowed)', alarmWakeAt(1440 + 18 * 60, 10) === 1440 + 24 * 60 + 10 * 60, alarmWakeAt(1440 + 18 * 60, 10));
check('alarmWakeAt: 06:00 + alarm 04:00 would be 22h away (> 16h) so it clamps to 16h (22:00)', alarmWakeAt(360, 4) === 360 + 960, alarmWakeAt(360, 4));
check('alarmWakeAt clamps the hour into 04:00-10:00 (02:00 behaves like 04:00, 12:00 like 10:00)', alarmWakeAt(1440 + 23 * 60, 2) === alarmWakeAt(1440 + 23 * 60, 4) && alarmWakeAt(1440 + 23 * 60, 12) === alarmWakeAt(1440 + 23 * 60, 10), '');

// --- loot: newspapers common, magazines rarer than books, clock moderate ----
check('shelf table contains the newspaper + all 11 magazine ids + the alarm clock', (() => {
  const ids = new Set(LOOT_TABLES.shelf.entries.map((e) => e.id));
  return ids.has('newspaper') && ids.has('alarm_clock') && MAGAZINE_SKILLS.every((s) => ids.has(magazineDefId(s)));
})(), '');
check('desk table contains the newspaper + all 11 magazine ids + the alarm clock', (() => {
  const ids = new Set(LOOT_TABLES.desk.entries.map((e) => e.id));
  return ids.has('newspaper') && ids.has('alarm_clock') && MAGAZINE_SKILLS.every((s) => ids.has(magazineDefId(s)));
})(), '');
check('SCHOOL_LOOT contains all 11 magazine ids', (() => {
  const ids = new Set(SCHOOL_LOOT.entries.map((e) => e.id));
  return MAGAZINE_SKILLS.every((s) => ids.has(magazineDefId(s)));
})(), '');
check('a shelf newspaper (1.5) is a touch commoner than a vol-1 book (1.2)', (() => {
  const nw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'newspaper')?.w ?? 0;
  const bw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'book_carpentry_1')?.w ?? 0;
  return nw === 1.5 && bw === 1.2 && nw > bw;
})(), '');
check('a shelf magazine (0.5) is rarer than a vol-1 book (1.2) and rarer than a tape (0.8) per title', (() => {
  const mw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const bw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'book_carpentry_1')?.w ?? 0;
  const tw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  return mw === 0.5 && bw === 1.2 && tw === 0.8 && mw < tw && mw < bw;
})(), '');
check('a desk magazine (0.3) is rarer than a shelf magazine (0.5)', (() => {
  const dw = LOOT_TABLES.desk.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const sw = LOOT_TABLES.shelf.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  return dw === 0.3 && sw === 0.5 && dw < sw;
})(), '');
check('school magazines (1.0) are weighted higher than shelf magazines (0.5), lower than school tapes (2.0)', (() => {
  const sc = SCHOOL_LOOT.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const sh = LOOT_TABLES.shelf.entries.find((e) => e.id === 'magazine_carpentry')?.w ?? 0;
  const tw = SCHOOL_LOOT.entries.find((e) => e.id === 'vhs_carpentry')?.w ?? 0;
  return sc === 1.0 && sh === 0.5 && tw === 2.0 && sc > sh && sc < tw;
})(), '');
check('alarm clock is 0.5 on shelf and desk (moderately rare)', (() => {
  const sh = LOOT_TABLES.shelf.entries.find((e) => e.id === 'alarm_clock')?.w ?? 0;
  const dk = LOOT_TABLES.desk.entries.find((e) => e.id === 'alarm_clock')?.w ?? 0;
  return sh === 0.5 && dk === 0.5;
})(), '');

// --- loot rolls: measured rates match the tables ----------------------------
// (same seeded-roll harness as check_vhs)
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rollStats(table, rolls) {
  const rng = mulberry32(20261206);
  let newspapers = 0;
  let magazines = 0;
  let clocks = 0;
  let books = 0;
  for (let i = 0; i < rolls; i++) {
    const got = rollLoot('shelf', rng, undefined, table);
    for (const it of got) {
      const def = ITEM_DEFS[it.defId];
      if (def?.kind === 'newspaper') newspapers++;
      if (def?.kind === 'magazine') magazines++;
      if (it.defId === 'alarm_clock') clocks++;
      if (def?.kind === 'book') books++;
    }
  }
  return { rolls, newspapers, magazines, clocks, books };
}
const shelf = rollStats(LOOT_TABLES.shelf, 4000);
check('shelf rolls yield newspapers, magazines and alarm clocks (all three spawn)', shelf.newspapers > 0 && shelf.magazines > 0 && shelf.clocks > 0, `paper ${shelf.newspapers} mag ${shelf.magazines} clock ${shelf.clocks} / ${shelf.rolls} rolls`);
check('shelf rolls yield magazines strictly less often than skill books (rarer per roll)', shelf.magazines < shelf.books, `mag ${shelf.magazines} vs books ${shelf.books}`);
const school = rollStats(SCHOOL_LOOT, 4000);
check('school rolls yield magazines far more often than shelf rolls', (() => {
  const sRate = school.magazines / school.rolls;
  const shRate = shelf.magazines / shelf.rolls;
  return sRate > shRate * 1.5;
})(), `school ${(school.magazines / school.rolls).toFixed(3)} vs shelf ${(shelf.magazines / shelf.rolls).toFixed(3)} magazines/roll`);

// --- save/load: read flags + progress + alarm hour round-trip ----------------
// Minimal valid save (same shape collectSaveData emits; see check_e2e).
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 677,
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: {
        items: [makeItem('katana'), makeItem('magazine_carpentry'), makeItem('magazine_cooking'), makeItem('newspaper'), makeItem('alarm_clock')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15,
      },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [],
      hordes: [],
      pickups: [],
      groundItems: [],
      containerLoot: [],
      doorOpen: [],
      interiors: [],
      barricades: [],
      built: [],
      plots: [],
      generators: [],
      cars: [],
      driving: -1,
      fuelPumps: [],
      radioOn: false,
      radioMin: 0,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      books: { read: { carpentry: 1, cooking: 2 }, progress: { book_carpentry_2: 0.5 } },
      vhs: { watched: { carpentry: true, cooking: false }, progress: { vhs_carpentry: 0.5 } },
      press: {
        newspaperRead: true,
        magazinesRead: { carpentry: true, cooking: false },
        progress: { magazine_carpentry: 0.5 },
        alarmHour: 5,
      },
    },
  };
}
check('a save WITH press validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT press still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.press;
  return validateSave(old) !== null;
})(), '');
check('a save with a non-boolean newspaper flag is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.newspaperRead = 'yes';
  return validateSave(bad) === null;
})(), '');
check('a save with a non-boolean magazine flag is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.magazinesRead.carpentry = 'yes';
  return validateSave(bad) === null;
})(), '');
check('a save with progress > 1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.progress.magazine_carpentry = 1.5;
  return validateSave(bad) === null;
})(), '');
check('a save with alarmHour 25 is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.alarmHour = 25;
  return validateSave(bad) === null;
})(), '');
check('a save with a fractional alarmHour is rejected', (() => {
  const bad = sampleSave();
  bad.run.press.alarmHour = 5.5;
  return validateSave(bad) === null;
})(), '');
check('a save with press of the wrong shape is rejected', (() => {
  const bad = sampleSave();
  bad.run.press = 'read them all';
  return validateSave(bad) === null;
})(), '');
check('write -> read round-trips press + the press items in the inventory', (() => {
  writeSave(sampleSave());
  const back = readSave();
  if (back === null) return false;
  const p = back.run.press;
  return (
    p.newspaperRead === true &&
    p.magazinesRead.carpentry === true &&
    p.magazinesRead.cooking === false &&
    p.progress.magazine_carpentry === 0.5 &&
    p.alarmHour === 5 &&
    back.run.inventory.items.some((it) => it.defId === 'magazine_carpentry') &&
    back.run.inventory.items.some((it) => it.defId === 'newspaper') &&
    back.run.inventory.items.some((it) => it.defId === 'alarm_clock')
  );
})(), '');
check('save.ts declares the press field as optional on RunSave', /press\?: \{/.test(saveSrc), '');
check('save.ts validates press in validateSave', saveSrc.includes('if (!isPress(r.press)) return null;'), '');
check('pressFromSave: undefined loads fresh (nothing read, no alarm)', (() => {
  const p = pressFromSave(undefined);
  return p.newspaperRead === false && Object.keys(p.magazinesRead).length === 0 && Object.keys(p.progress).length === 0 && p.alarmHour === null;
})(), '');
check('pressFromSave sanitizes: bad flags dropped, progress clamped, out-of-range alarm hour becomes null', (() => {
  const p = pressFromSave({
    newspaperRead: 'yes',
    magazinesRead: { carpentry: true, cooking: 'yes' },
    progress: { magazine_carpentry: 1.5, magazine_cooking: -0.2, magazine_fishing: 0.4 },
    alarmHour: 25,
  });
  return (
    p.newspaperRead === false &&
    p.magazinesRead.carpentry === true &&
    p.magazinesRead.cooking === undefined &&
    p.progress.magazine_carpentry === 1 &&
    p.progress.magazine_cooking === 0 &&
    p.progress.magazine_fishing === 0.4 &&
    p.alarmHour === null
  );
})(), '');
// GĐ71: an old save that read a magazine under GĐ62's flat-XP rules
// loads with the read flag intact — so the recipes it teaches are
// unlocked at once, with no re-read needed (the scene gates on the
// same flag, not on XP earned).
check('GĐ71: an old save with a magazine already read unlocks its recipes on load (flag -> recipes, no re-read)', (() => {
  const old = sampleSave(); // magazinesRead.carpentry === true, read under GĐ62
  const back = validateSave(old);
  if (back === null) return false;
  const p = pressFromSave(back.run.press);
  return (
    isMagazineRead(p.magazinesRead, 'carpentry') === true &&
    isMagazineLocked(recipeById('spear_fire'), p.magazinesRead) === false &&
    canCraft(recipeById('spear_fire'), invWith('spear', 'lighter'), skillsAt({}), p.magazinesRead).ok === true
  );
})(), '');

// --- scene wiring (source checks) -------------------------------------------
check('scene: TimedAction has readPress/readMagazine kinds with a press reference', /kind: .*'readPress'.*'readMagazine'/.test(scene) && /press\?: ItemInstance; \/\/ GĐ62/.test(scene), '');
check('scene: using a newspaper starts a readPress timed action (10 min, resumable)', (() => {
  const i = scene.indexOf("def.kind === 'newspaper'");
  const body = scene.slice(i, i + 1200);
  return body.includes("kind: 'readPress'") && body.includes('NEWSPAPER_READ_MIN / SURVIVAL.minPerRealSec') && body.includes('this.pressProgress[inst.defId]');
})(), '');
check('scene: a newspaper already read is refused', (() => {
  const i = scene.indexOf("def.kind === 'newspaper'");
  const body = scene.slice(i, i + 600);
  return body.includes('if (this.newspaperRead)') && body.includes('Đã đọc tờ báo này rồi');
})(), '');
check('scene: using a magazine starts a readMagazine timed action (20 min, NO level cap — any level can learn the recipes)', (() => {
  const i = scene.indexOf("def.kind === 'magazine'");
  const body = scene.slice(i, i + 1600);
  return (
    body.includes("kind: 'readMagazine'") &&
    body.includes('MAGAZINE_READ_MIN / SURVIVAL.minPerRealSec') &&
    body.includes('isMagazineRead(this.magazinesRead, skill)') &&
    !body.includes('MAGAZINE_MAX_LEVEL')
  );
})(), '');
check('scene: using an alarm clock from the inventory explains the alarm is set at bedtime', scene.includes('Đồng hồ báo thức — đặt giờ dậy lúc đi ngủ'), '');
check('scene: cancelling a press read keeps the pages read (fraction into pressProgress)', (() => {
  const i = scene.indexOf('private cancelTimed');
  const body = scene.slice(i, i + 2200);
  return body.includes("this.timed.kind === 'readPress'") && body.includes("this.timed.kind === 'readMagazine'") && body.includes('this.pressProgress[this.timed.press.defId] = frac');
})(), '');
check('scene: completing a newspaper read marks it read and clears progress (no XP — the relief came from the stimulus)', (() => {
  const i = scene.indexOf("a.kind === 'readPress'");
  const body = scene.slice(i, i + 1200);
  return (
    body.includes('this.newspaperRead = true') &&
    body.includes('delete this.pressProgress[paper.defId]') &&
    body.includes('!this.inventory.items.includes(paper)')
  );
})(), '');
check('scene: completing a magazine read marks it read, lists the recipes learned, and gives NO XP (no gainSkillXp in that branch)', (() => {
  const i = scene.indexOf("a.kind === 'readMagazine'");
  // the block ends at the next timed-action branch — slice exactly to
  // it, so the exercise branch below (which DOES grant XP) cannot
  // leak into this check.
  const end = scene.indexOf('// GĐ47: finishing one exercise set', i);
  const body = scene.slice(i, end);
  return (
    body.includes('markMagazineRead(this.magazinesRead, skill)') &&
    body.includes('recipesTaughtBy(skill)') &&
    body.includes('học được công thức') &&
    body.includes('delete this.pressProgress[mag.defId]') &&
    !body.includes('gainSkillXp')
  );
})(), '');
check('scene: after a magazine read the craft AND cook panels rebuild so the new recipes show up', (() => {
  const i = scene.indexOf("a.kind === 'readMagazine'");
  const body = scene.slice(i, i + 1800);
  return body.includes('if (this.craftOpen) this.buildCraftPanel();') && body.includes('if (this.cookOpen) this.buildCookPanel();');
})(), '');
check('scene: gainSkillXp still has a skipBook flag (VHS uses it — the book multiplier drops to 1)', (() => {
  const i = scene.indexOf('private gainSkillXp');
  const body = scene.slice(i, i + 600);
  return body.includes('skipBook = false') && body.includes('skipBook ? 1 : bookXpMultiplier');
})(), '');
check('scene: the craft panel hides magazine-locked recipes (isMagazineLocked filter)', (() => {
  const i = scene.indexOf('private buildCraftPanel');
  const body = scene.slice(i, i + 1400);
  return body.includes('isMagazineLocked(r, this.magazinesRead)');
})(), '');
check('scene: the cook panel hides magazine-locked recipes (isMagazineLocked filter)', (() => {
  const i = scene.indexOf('private buildCookPanel');
  const body = scene.slice(i, i + 1400);
  return body.includes('isMagazineLocked(r, this.magazinesRead)');
})(), '');
check('scene: craft/cook selection passes the read magazines into canCraft (the missing list names the magazine)', (() => {
  return (
    scene.includes('canCraft(r, this.inventory, this.character.skills, this.magazinesRead)') &&
    scene.includes('canCraft(sel, this.inventory, this.character.skills, this.magazinesRead)')
  );
})(), '');
check('scene: crafting a magazine recipe trains its skill (XP chain covers the 13 craft recipes)', (() => {
  const i = scene.indexOf("a.recipeId === 'spear'");
  // GĐ77: window widened 3200 -> 3600 — the grind_bone_meal and
  // make_sinew_thread XP branches lengthened the chain.
  const body = scene.slice(i, i + 3600);
  return (
    body.includes("a.recipeId === 'spear_fire'") &&
    body.includes("a.recipeId === 'poultice_herb'") &&
    body.includes("a.recipeId === 'compost_quick'") &&
    body.includes("a.recipeId === 'rod_craft'") &&
    body.includes("a.recipeId === 'fire_extinguisher'") &&
    body.includes("a.recipeId === 'zip_gun'") &&
    body.includes("a.recipeId === 'shotgun_sawed'") &&
    body.includes("a.recipeId === 'generator_craft'") &&
    body.includes("a.recipeId === 'sleeping_bag'") &&
    body.includes("a.recipeId === 'sweater_knit'")
  );
})(), '');
check('scene: the health panel offers Đắp thuốc when a poultice is carried (button next to Băng)', (() => {
  const i = scene.indexOf('private buildHealthPanel');
  const body = scene.slice(i, i + 9000);
  return body.includes("`Đắp thuốc (${countOfDef(this.inventory, 'poultice')})`") && body.includes("this.treatSelected('poultice')");
})(), '');
check("scene: treatSelected handles 'poultice' via applyPoultice (bandage + disinfect in one step)", (() => {
  const i = scene.indexOf('private treatSelected');
  const body = scene.slice(i, i + 4200);
  return body.includes("'poultice'") && body.includes('applyPoultice(m, w.id)') && body.includes("action === 'poultice' ? 'poultice'");
})(), '');
check('scene: using a fire extinguisher sprays the nearest pool within 3m and spends one use (5 per canister)', (() => {
  const i = scene.indexOf("inst.defId === 'fire_extinguisher'");
  const body = scene.slice(i, i + 1600);
  return (
    body.includes('nearestPoolInRange(this.firePools, this.player.x, this.player.y)') &&
    body.includes('extinguishPool(this.firePools, pool)') &&
    body.includes('inst.uses = usesLeft - 1') &&
    body.includes('EXTINGUISHER_USES')
  );
})(), '');
check('scene: startSleep counts a carried sleeping bag when classifying the spot', (() => {
  const i = scene.indexOf('private startSleep');
  const body = scene.slice(i, i + 1600);
  return body.includes("hasSleepingBag: countOfDef(this.inventory, 'sleeping_bag') > 0");
})(), '');
check('scene: the inventory label shows the extinguisher uses left (like the gun cleaning kit)', (() => {
  const i = scene.indexOf('private itemLabel');
  const body = scene.slice(i, i + 5600); // GĐ71: the extinguisher label sits after the cleaning-kit label
  return body.includes("inst.defId === 'fire_extinguisher'") && body.includes('(còn ${left} lần)');
})(), '');
check('scene: inventory panel offers Đọc [U] for newspapers and magazines', (() => {
  const i = scene.indexOf("def.kind === 'newspaper' || def.kind === 'magazine'");
  return i > 0 && scene.slice(i, i + 300).includes("'Đọc [U]'");
})(), '');
check('scene: item labels show read status for newspapers and magazines', (() => {
  const i = scene.indexOf('private itemLabel');
  const body = scene.slice(i, i + 5600); // GĐ62: the newspaper/magazine labels sit after the VHS block; GĐ70: rod-condition label widened itemLabel; GĐ71: extinguisher label widened it again
  return body.includes("def.kind === 'newspaper'") && body.includes("def.kind === 'magazine'") && body.includes('this.pressProgress[inst.defId]');
})(), '');
check('scene: trySleep opens the alarm picker at night when the player carries a clock', (() => {
  const i = scene.indexOf('private trySleep');
  const body = scene.slice(i, i + 1400);
  return body.includes("countOfDef(this.inventory, 'alarm_clock') > 0") && body.includes('this.openAlarmPanel()') && body.includes('isNight');
})(), '');
check('scene: startSleep wakes at the alarm hour (alarmWakeAt) or the default wake (sleepWakeAt)', (() => {
  const i = scene.indexOf('private startSleep');
  const body = scene.slice(i, i + 1400);
  return body.includes('alarmWakeAt(this.clockMin, alarmHour)') && body.includes('sleepWakeAt(this.clockMin)') && body.includes('this.sleepAlarmHour = alarmHour');
})(), '');
check('scene: the alarm ringing wakes the player with a 15m noise event (Zomboid: zombies hear it)', (() => {
  const i = scene.indexOf('private updateSleepWake');
  const body = scene.slice(i, i + 900);
  return body.includes('ALARM_NOISE_RADIUS') && body.includes('this.emitNoiseRadius(this.player.x, this.player.y, ALARM_NOISE_RADIUS)') && body.includes('Báo thức reo');
})(), '');
check('scene: wakeUp takes a natural flag (alarm + timer + fully-rested wakes count as natural)', (() => {
  const i = scene.indexOf('private wakeUp');
  const body = scene.slice(i, i + 900);
  return body.includes('private wakeUp(reason: string, natural = false)') && body.includes('if (natural)') && body.includes('this.sleepAlarmHour = null');
})(), '');
check('scene: the alarm picker lists 04:00-10:00, marks the last hour, and its rows are SF0 (GĐ53 lesson)', (() => {
  const i = scene.indexOf('private openAlarmPanel');
  const body = scene.slice(i, i + 4200);
  return (
    body.includes('ALARM_HOUR_MIN') &&
    body.includes('ALARM_HOUR_MAX') &&
    body.includes('Ngủ không báo thức (dậy 07:00)') &&
    body.includes('(lần trước)') &&
    body.includes('setScrollFactor(0)')
  );
})(), '');
check('scene: the alarm panel is a real panel (anyPanelOpen + Esc close + closeAllOverlays)', scene.includes('this.alarmPanelOpen') && scene.includes('if (esc && this.alarmPanelOpen) this.closeAlarmPanel();') && scene.includes('this.closeAlarmPanel();'), '');
check('scene: the sleep overlay shows the alarm hour while asleep', (() => {
  const i = scene.indexOf('Đang ngủ (${SLEEP_SPOTS[this.sleepSpot].label})');
  return i > 0 && scene.slice(i, i + 300).includes('báo thức');
})(), '');
check('scene: create() resets newspaper/magazine/alarm state for a fresh run', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return (
    body.includes('this.newspaperRead = false;') &&
    body.includes('this.magazinesRead = freshMagazinesRead();') &&
    body.includes('this.pressProgress = {};') &&
    body.includes('this.alarmHour = null;')
  );
})(), '');
check('scene: collectSaveData persists press (read flags + progress + alarm hour)', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 5200); // GĐ62: the press block sits after the vhs block
  return body.includes('newspaperRead: this.newspaperRead') && body.includes('magazinesRead: { ...this.magazinesRead }') && body.includes('alarmHour: this.alarmHour');
})(), '');
check('scene: applySaveData restores press via pressFromSave (old saves load fresh)', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 14000);
  return body.includes('pressFromSave(r.press)') && body.includes('this.newspaperRead = press.newspaperRead') && body.includes('this.alarmHour = press.alarmHour');
})(), '');

console.log(`\n${total - fail}/${total} press checks passed`);
if (fail > 0) {
  console.log('SOME PRESS CHECKS FAILED');
  process.exit(1);
}
console.log('ALL PRESS CHECKS PASSED');
