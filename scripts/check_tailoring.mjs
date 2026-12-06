import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ14 tailoring self-check (node, no browser): bundles src/tailoring.ts,
// src/items.ts, src/skills.ts, src/crafting.ts and src/save.ts with
// esbuild and asserts the Zomboid tailoring rules — the skill itself
// (0-10, XP curve, cap), clothing condition + warmth scaling, tearing
// on wounds, mend / line gates + costs + effects, the cloth bag,
// sewing loot, ripping, and save/load (round-trip + old saves) — plus
// the scene wiring (source checks). Run: node scripts/check_tailoring.mjs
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

const out = __checkJoin(__checkTmpdir(), 'tailoring-bundle.mjs');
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

if (!M.rollClothTear || !M.canMend || !M.applyMend || !M.canLine || !M.applyLine || !M.TAILORING) {
  check('tailoring module exists (rollClothTear / canMend / applyMend / canLine / applyLine / TAILORING)', false, 'exports missing');
  console.log(`\n${fail}/${total} TAILORING CHECKS FAILED`);
  process.exit(1);
}

const {
  // tailoring.ts
  TAILORING,
  rollClothTear,
  canMend,
  applyMend,
  canLine,
  applyLine,
  // skills.ts
  SKILL_IDS,
  SKILL_NAME,
  SKILL_EFFECT,
  SKILL_XP,
  MAX_SKILL_LEVEL,
  freshSkills,
  gainXp,
  xpForNext,
  skillLevel,
  tailoringTimeMult,
  mendRestore,
  bestSkill,
  // items.ts
  ITEM_DEFS,
  LOOT_TABLES,
  Inventory,
  makeItem,
  itemDef,
  effectiveWarmth,
  LINED_WARMTH_BONUS,
  rollLoot,
  // crafting.ts
  RECIPES,
  recipeById,
  canCraft,
  skillReqMet,
  grantResult,
  // save.ts
  SAVE_VERSION,
  validateSave,
  deserializeInventory,
  serializeInventory,
  // iso.ts (seeded RNG for the simulations)
  mulberry32,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// --- helpers ---------------------------------------------------------------
function invWith(defIds) {
  const inv = new Inventory();
  for (const id of defIds) inv.add(makeItem(id));
  return inv;
}
function tornJacket(condition) {
  const it = makeItem('jacket');
  it.condition = condition;
  return it;
}

// --- 1. the skill itself ---------------------------------------------------
check('tailoring is a registered skill (17 skills total: 13 + Electrical + Metalworking + Tailoring + Trapping)', SKILL_IDS.includes('tailoring') && SKILL_IDS.includes('electrical') && SKILL_IDS.includes('metalworking') && SKILL_IDS.includes('trapping') && SKILL_IDS.length === 17, `${SKILL_IDS.length} skills`);
check('tailoring name is May vá', SKILL_NAME.tailoring === 'May vá', SKILL_NAME.tailoring);
check('tailoring has a panel effect line', typeof SKILL_EFFECT.tailoring === 'string' && SKILL_EFFECT.tailoring.length > 0, SKILL_EFFECT.tailoring);
check('fresh skills start tailoring at 0/0', (() => {
  const s = freshSkills();
  return s.tailoring.level === 0 && s.tailoring.xp === 0;
})(), '');
check('XP curve: 100 XP takes tailoring 0 -> 1', (() => {
  const s = freshSkills();
  return gainXp(s, 'tailoring', 100) === 1 && s.tailoring.level === 1;
})(), '');
check('XP curve: xpForNext(0) = 100, xpForNext(9) = 1000', xpForNext(0) === 100 && xpForNext(9) === 1000, `${xpForNext(0)} / ${xpForNext(9)}`);
check('cap: tailoring stops at 10 and discards leftover XP', (() => {
  const s = freshSkills();
  gainXp(s, 'tailoring', 100000);
  return s.tailoring.level === MAX_SKILL_LEVEL && s.tailoring.xp === 0;
})(), '');
check('tailoring XP awards (rip 5 / mend 10 / line 15 / bag 15)',
  SKILL_XP.tailoringPerRip === 5 && SKILL_XP.tailoringPerMend === 10 && SKILL_XP.tailoringPerLine === 15 && SKILL_XP.tailoringPerBag === 15,
  `${SKILL_XP.tailoringPerRip}/${SKILL_XP.tailoringPerMend}/${SKILL_XP.tailoringPerLine}/${SKILL_XP.tailoringPerBag}`);
check('tailoring speeds work: x1.0 at 0, x0.75 at 5, x0.5 at 10 (floor)',
  tailoringTimeMult(0) === 1 && tailoringTimeMult(5) === 0.75 && tailoringTimeMult(10) === 0.5, `${tailoringTimeMult(0)}/${tailoringTimeMult(5)}/${tailoringTimeMult(10)}`);
check('mend restores 30 + 5/level (35 at 1, 80 at 10)',
  mendRestore(1) === 35 && mendRestore(10) === 80, `${mendRestore(1)}/${mendRestore(10)}`);
check('bestSkill can name tailoring when it is highest', (() => {
  const s = freshSkills();
  s.tailoring.level = 4;
  return bestSkill(s).id === 'tailoring' && bestSkill(s).level === 4;
})(), '');

// --- 2. items --------------------------------------------------------------
check('needle def: tool, 0.05 kg', ITEM_DEFS.needle?.kind === 'tool' && ITEM_DEFS.needle?.weight === 0.05, JSON.stringify(ITEM_DEFS.needle));
check('thread def: misc, 0.05 kg', ITEM_DEFS.thread?.kind === 'misc' && ITEM_DEFS.thread?.weight === 0.05, JSON.stringify(ITEM_DEFS.thread));
check('ripped fabric def: misc, 0.2 kg', ITEM_DEFS.ripped_fabric?.kind === 'misc' && ITEM_DEFS.ripped_fabric?.weight === 0.2, JSON.stringify(ITEM_DEFS.ripped_fabric));
check('cloth bag def: backpack, +8 kg, 0.4 kg', ITEM_DEFS.bag_cloth?.kind === 'backpack' && ITEM_DEFS.bag_cloth?.capacity === 8 && ITEM_DEFS.bag_cloth?.weight === 0.4, JSON.stringify(ITEM_DEFS.bag_cloth));
check('bag capacity agrees with TAILORING.bagCapacity', TAILORING.bagCapacity === ITEM_DEFS.bag_cloth.capacity, `${TAILORING.bagCapacity} vs ${ITEM_DEFS.bag_cloth.capacity}`);
check('lining bonus agrees (TAILORING.lineWarmth = LINED_WARMTH_BONUS = 1)',
  TAILORING.lineWarmth === 1 && LINED_WARMTH_BONUS === 1, `${TAILORING.lineWarmth} / ${LINED_WARMTH_BONUS}`);
check('level gates are mend 1 / bag 2 / line 3',
  TAILORING.mendLevel === 1 && TAILORING.bagLevel === 2 && TAILORING.lineLevel === 3,
  `${TAILORING.mendLevel}/${TAILORING.bagLevel}/${TAILORING.lineLevel}`);

// --- 3. loot ---------------------------------------------------------------
function hasEntry(table, id) {
  return LOOT_TABLES[table].entries.some((e) => e.id === id);
}
check('wardrobe loots needle + thread + ripped fabric',
  hasEntry('wardrobe', 'needle') && hasEntry('wardrobe', 'thread') && hasEntry('wardrobe', 'ripped_fabric'), '');
check('shelf loots needle + thread + ripped fabric',
  hasEntry('shelf', 'needle') && hasEntry('shelf', 'thread') && hasEntry('shelf', 'ripped_fabric'), '');
check('desk loots needle + thread (no ripped fabric)', hasEntry('desk', 'needle') && hasEntry('desk', 'thread') && !hasEntry('desk', 'ripped_fabric'), '');
{
  const rng = mulberry32(0x7A1102);
  const found = { needle: 0, thread: 0, ripped_fabric: 0 };
  for (let i = 0; i < 2000; i++) {
    for (const it of rollLoot('wardrobe', rng)) {
      if (it.defId in found) found[it.defId]++;
    }
  }
  check('2000 wardrobe rolls find needle + thread + ripped fabric often',
    found.needle > 50 && found.thread > 50 && found.ripped_fabric > 50,
    JSON.stringify(found));
}

// --- 4. warmth vs condition -------------------------------------------------
check('pristine jacket gives its full +2 warmth', effectiveWarmth(ITEM_DEFS.jacket, makeItem('jacket')) === 2, '');
check('jacket at 50% condition gives half warmth (+1)', effectiveWarmth(ITEM_DEFS.jacket, tornJacket(50)) === 1, '');
check('jacket at 0% condition gives no warmth', effectiveWarmth(ITEM_DEFS.jacket, tornJacket(0)) === 0, '');
check('lined pristine sweater gives +4 (3 + 1)', (() => {
  const it = makeItem('sweater');
  it.lined = true;
  return effectiveWarmth(ITEM_DEFS.sweater, it) === 4;
})(), '');
check('lined sweater at 50% gives +2 ((3 + 1) x 0.5)', (() => {
  const it = makeItem('sweater');
  it.lined = true;
  it.condition = 50;
  return effectiveWarmth(ITEM_DEFS.sweater, it) === 2;
})(), '');
check('condition clamps: 150% counts as 100, negative as 0', (() => {
  const hi = makeItem('jacket');
  hi.condition = 150;
  const lo = makeItem('jacket');
  lo.condition = -20;
  return effectiveWarmth(ITEM_DEFS.jacket, hi) === 2 && effectiveWarmth(ITEM_DEFS.jacket, lo) === 0;
})(), '');
check('inventory warmth: 0.5 base, +2 pristine jacket = 2.5', (() => {
  const inv = new Inventory();
  const j = makeItem('jacket');
  inv.add(j);
  inv.equipOuter(j);
  return inv.warmth() === 2.5;
})(), '');
check('inventory warmth follows the tear: jacket at 50% -> 1.5 total', (() => {
  const inv = new Inventory();
  const j = tornJacket(50);
  inv.add(j);
  inv.equipOuter(j);
  return inv.warmth() === 1.5;
})(), '');

// --- 5. tearing on wounds ----------------------------------------------------
{
  const N = 5000;
  function tearStats(wound) {
    const rng = mulberry32(0x7EA2);
    let torn = 0;
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < N; i++) {
      const a = rollClothTear(wound, rng);
      if (a > 0) {
        torn++;
        min = Math.min(min, a);
        max = Math.max(max, a);
      }
    }
    return { rate: torn / N, min, max };
  }
  const sc = tearStats('scratch');
  const la = tearStats('laceration');
  const bi = tearStats('bite');
  check('scratch tears ~25% of the time', sc.rate > 0.21 && sc.rate < 0.29, sc.rate.toFixed(3));
  check('laceration tears ~50% of the time', la.rate > 0.46 && la.rate < 0.54, la.rate.toFixed(3));
  check('bite tears ~80% of the time', bi.rate > 0.76 && bi.rate < 0.84, bi.rate.toFixed(3));
  check('tear amounts stay in range (scratch 10-20, laceration 20-35, bite 30-50)',
    sc.min >= 10 && sc.max <= 20 && la.min >= 20 && la.max <= 35 && bi.min >= 30 && bi.max <= 50,
    `s ${sc.min}-${sc.max} / l ${la.min}-${la.max} / b ${bi.min}-${bi.max}`);
  check('bite tears strictly more than a scratch (amount ranges do not overlap)',
    TAILORING.tearAmount.bite[0] > TAILORING.tearAmount.scratch[1], '');
}

// --- 6. mending ---------------------------------------------------------------
check('canMend refuses non-clothing', !canMend(invWith(['needle', 'thread']), makeItem('plank'), 5).ok, '');
check('canMend refuses Tailoring 0 (needs level 1)', !canMend(invWith(['needle', 'thread']), tornJacket(60), 0).ok, '');
check('canMend refuses a pristine garment', (() => {
  const inv = invWith(['needle', 'thread']);
  const j = makeItem('jacket');
  inv.add(j);
  return !canMend(inv, j, 1).ok;
})(), '');
check('canMend refuses without a needle', (() => {
  const inv = invWith(['thread']);
  const j = tornJacket(60);
  inv.add(j);
  return !canMend(inv, j, 1).ok;
})(), '');
check('canMend refuses without thread', (() => {
  const inv = invWith(['needle']);
  const j = tornJacket(60);
  inv.add(j);
  return !canMend(inv, j, 1).ok;
})(), '');
check('canMend refuses a garment that is not in the inventory', (() => {
  const inv = invWith(['needle', 'thread']);
  return !canMend(inv, tornJacket(60), 1).ok;
})(), '');
check('canMend accepts a torn jacket at level 1 with needle + thread', (() => {
  const inv = invWith(['needle', 'thread']);
  const j = tornJacket(60);
  inv.add(j);
  return canMend(inv, j, 1).ok;
})(), '');
check('applyMend at level 1 restores 35 (60 -> 95) and eats 1 thread, keeps the needle', (() => {
  const inv = invWith(['needle', 'thread']);
  const j = tornJacket(60);
  inv.add(j);
  const restored = applyMend(inv, j, 1);
  const threads = inv.items.filter((i) => i.defId === 'thread').length;
  const needles = inv.items.filter((i) => i.defId === 'needle').length;
  return restored === 35 && j.condition === 95 && threads === 0 && needles === 1;
})(), '');
check('applyMend caps at 100 (95 -> 100 restores only 5)', (() => {
  const inv = invWith(['needle', 'thread']);
  const j = tornJacket(95);
  inv.add(j);
  const restored = applyMend(inv, j, 1);
  return restored === 5 && j.condition === 100;
})(), '');
check('applyMend at level 10 restores 80', (() => {
  const inv = invWith(['needle', 'thread']);
  const j = tornJacket(10);
  inv.add(j);
  return applyMend(inv, j, 10) === 80 && j.condition === 90;
})(), '');

// --- 7. lining ------------------------------------------------------------------
check('canLine refuses Tailoring 2 (needs level 3)', (() => {
  const inv = invWith(['cloth', 'cloth', 'thread']);
  const s = makeItem('sweater');
  inv.add(s);
  return !canLine(inv, s, 2).ok;
})(), '');
check('canLine refuses an already-lined garment', (() => {
  const inv = invWith(['cloth', 'cloth', 'thread']);
  const s = makeItem('sweater');
  s.lined = true;
  inv.add(s);
  return !canLine(inv, s, 5).ok;
})(), '');
check('canLine refuses without enough cloth (needs 2)', (() => {
  const inv = invWith(['cloth', 'thread']);
  const s = makeItem('sweater');
  inv.add(s);
  return !canLine(inv, s, 3).ok;
})(), '');
check('canLine refuses without thread', (() => {
  const inv = invWith(['cloth', 'cloth']);
  const s = makeItem('sweater');
  inv.add(s);
  return !canLine(inv, s, 3).ok;
})(), '');
check('canLine accepts a pristine sweater at level 3 with 2 cloth + 1 thread', (() => {
  const inv = invWith(['cloth', 'cloth', 'thread']);
  const s = makeItem('sweater');
  inv.add(s);
  return canLine(inv, s, 3).ok;
})(), '');
check('applyLine marks lined, eats 2 cloth + 1 thread, warmth +1', (() => {
  const inv = invWith(['cloth', 'cloth', 'thread']);
  const s = makeItem('sweater');
  inv.add(s);
  applyLine(inv, s);
  const cloths = inv.items.filter((i) => i.defId === 'cloth').length;
  const threads = inv.items.filter((i) => i.defId === 'thread').length;
  return s.lined === true && cloths === 0 && threads === 0 && effectiveWarmth(ITEM_DEFS.sweater, s) === 4;
})(), '');

// --- 8. cloth bag ---------------------------------------------------------------
{
  const bag = recipeById('sew_bag');
  check('sew_bag recipe exists (Tailoring 2, 4 cloth + 2 thread -> bag)', !!bag &&
    bag.skillReq?.skill === 'tailoring' && bag.skillReq?.level === TAILORING.bagLevel &&
    bag.ingredients.find((i) => i.id === 'cloth')?.count === TAILORING.bagCloth &&
    bag.ingredients.find((i) => i.id === 'thread')?.count === TAILORING.bagThread &&
    bag.result?.id === 'bag_cloth', JSON.stringify(bag?.skillReq));
  check('skillReqMet: bag needs Tailoring 2 (level 1 fails, level 2 passes)', (() => {
    const l1 = freshSkills();
    l1.tailoring.level = 1;
    const l2 = freshSkills();
    l2.tailoring.level = 2;
    return !skillReqMet(bag, l1) && skillReqMet(bag, l2);
  })(), '');
  check('canCraft lists the missing skill at level 1', (() => {
    const inv = invWith(['cloth', 'cloth', 'cloth', 'cloth', 'thread', 'thread']);
    const l1 = freshSkills();
    l1.tailoring.level = 1;
    const chk = canCraft(bag, inv, l1);
    return !chk.ok && chk.missing.some((m) => m.includes('May vá'));
  })(), '');
  check('canCraft passes at level 2 with the ingredients', (() => {
    const inv = invWith(['cloth', 'cloth', 'cloth', 'cloth', 'thread', 'thread']);
    const l2 = freshSkills();
    l2.tailoring.level = 2;
    return canCraft(bag, inv, l2).ok;
  })(), '');
  check('grantResult for sew_bag gives a cloth bag', (() => {
    const inv = new Inventory();
    grantResult(bag, inv);
    return inv.items.some((i) => i.defId === 'bag_cloth');
  })(), '');
}
check('wearing the cloth bag gives +8 kg (12 -> 20)', (() => {
  const inv = new Inventory();
  const b = makeItem('bag_cloth');
  inv.add(b);
  inv.equipBackpack(b);
  return inv.capacity === 20;
})(), '');
check('a cloth bag does NOT stack with a real backpack (school bag replaces it: 26, not 34)', (() => {
  const inv = new Inventory();
  const b = makeItem('bag_cloth');
  const s = makeItem('backpack_school');
  inv.add(b);
  inv.add(s);
  inv.equipBackpack(b);
  inv.equipBackpack(s);
  return inv.capacity === 26 && inv.wornBackpack === s;
})(), '');

// --- 9. ripping -------------------------------------------------------------------
{
  const rip = recipeById('rip_fabric');
  check('rip_fabric recipe exists (1 ripped fabric -> 1 thread)', !!rip &&
    rip.ingredients.length === 1 && rip.ingredients[0].id === 'ripped_fabric' && rip.ingredients[0].count === 1 &&
    rip.result?.id === 'thread' && rip.result?.count === 1, JSON.stringify(rip));
  check('grantResult for rip_fabric gives thread', (() => {
    const inv = new Inventory();
    grantResult(rip, inv);
    return inv.items.some((i) => i.defId === 'thread');
  })(), '');
}
check('rip_sheet still gives 4 cloth, rip_tshirt 2 cloth (unchanged)',
  recipeById('rip_sheet')?.result?.id === 'cloth' && recipeById('rip_sheet')?.result?.count === 4 &&
  recipeById('rip_tshirt')?.result?.id === 'cloth' && recipeById('rip_tshirt')?.result?.count === 2, '');
check('all tailoring recipes are listed in RECIPES', ['rip_fabric', 'sew_bag'].every((id) => RECIPES.some((r) => r.id === id)), '');

// --- 10. save / load ---------------------------------------------------------------
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 9 * 60 + 137,
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, tailoring: { level: 4, xp: 30 } },
      inventory: { items: [makeItem('katana')], wornBackpack: -1, wornOuter: -1, equippedWeapon: 0, baseCapacity: 15 },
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
    },
  };
}
{
  const good = sampleSave();
  const jacket = makeItem('jacket');
  jacket.condition = 55;
  jacket.lined = true;
  good.run.inventory.items.push(jacket);
  good.run.inventory.wornOuter = 1;
  check('validateSave accepts a save with tailoring skill + a torn lined garment',
    validateSave(good) !== null, 'rejected');
  check('deserializeInventory keeps condition + lined + wornOuter', (() => {
    const { inventory } = deserializeInventory(good.run.inventory);
    const j = inventory.items[1];
    return j.condition === 55 && j.lined === true && inventory.wornOuter === j &&
      Math.abs(effectiveWarmth(ITEM_DEFS.jacket, j) - 1.65) < 1e-9;
  })(), '');
  check('serializeInventory round-trips the garment state', (() => {
    const { inventory } = deserializeInventory(good.run.inventory);
    const back = serializeInventory(inventory, null);
    return back.items[1].condition === 55 && back.items[1].lined === true && back.wornOuter === 1;
  })(), '');
}
{
  // an old save: no tailoring skill, no lined flag, pristine garment
  const old = sampleSave();
  delete old.run.skills.tailoring;
  const jacket = makeItem('jacket');
  old.run.inventory.items.push(jacket);
  old.run.inventory.wornOuter = 1;
  check('validateSave accepts an old save without the tailoring skill', validateSave(old) !== null, 'rejected');
  check('old save merges to tailoring 0 (applySaveData pattern)', (() => {
    const merged = { ...freshSkills(), ...old.run.skills };
    return merged.tailoring.level === 0 && merged.tailoring.xp === 0 && merged.strength.level === 3;
  })(), '');
  check('old garment (no lined flag) loads as unlined with full warmth', (() => {
    const { inventory } = deserializeInventory(old.run.inventory);
    const j = inventory.items[1];
    return j.lined !== true && effectiveWarmth(ITEM_DEFS.jacket, j) === 2;
  })(), '');
}
{
  const bad = sampleSave();
  bad.run.skills.tailoring = { level: 'x', xp: 0 };
  check('validateSave rejects a non-numeric tailoring level', validateSave(bad) === null, 'accepted');
}

// --- 11. scene wiring (source checks) --------------------------------------------
check('scene: a wound can tear the worn outer layer',
  scene.includes('rollClothTear(roll.wound, Math.random)') && scene.includes('bị rách!'), '');
check('scene: completeTimed handles mend (canMend + applyMend + XP)',
  scene.includes("a.kind === 'mend'") && scene.includes('applyMend(this.inventory, target, lv)') &&
  scene.includes('SKILL_XP.tailoringPerMend'), '');
check('scene: completeTimed handles line (canLine + applyLine + XP)',
  scene.includes("a.kind === 'line'") && scene.includes('applyLine(this.inventory, target)') &&
  scene.includes('SKILL_XP.tailoringPerLine'), '');
check('scene: ripping trains tailoring (rip_sheet / rip_tshirt / rip_fabric)',
  scene.includes("a.recipeId === 'rip_sheet'") && scene.includes("a.recipeId === 'rip_fabric'") &&
  scene.includes('SKILL_XP.tailoringPerRip'), '');
check('scene: ripping ripped fabric also grants 1 cloth (recipe result is thread only)',
  scene.includes("a.recipeId === 'rip_fabric'") && scene.includes("makeItem('cloth'"), '');
check('scene: sewing a bag trains tailoring', scene.includes("a.recipeId === 'sew_bag'") && scene.includes('SKILL_XP.tailoringPerBag'), '');
check('scene: mend/line get faster with Tailoring (startTimed)',
  scene.includes("a.kind === 'mend' || a.kind === 'line'") && scene.includes('tailoringTimeMult(skillLevel(this.character.skills, \'tailoring\'))'), '');
check('scene: inventory panel has Vá / Lót buttons for clothing',
  scene.includes("mkBtn(bx, 'Vá'") && scene.includes("mkBtn(bx, 'Lót'") &&
  scene.includes('this.mendSelected()') && scene.includes('this.lineSelected()'), '');
check('scene: skills panel lists tailoring (row + effect)',
  scene.includes("'tailoring', // GĐ14") && scene.includes('tailoring: (lv) =>'), '');
check('scene: wearing a garment shows its effective warmth',
  scene.includes('effectiveWarmth(def, inst)') && scene.includes('Đã mặc:'), '');
check('scene: inventory labels show torn condition and lining',
  scene.includes('(rách ${') && scene.includes('(Đã lót)'), '');
check('scene: craft panel + craft start pass skills to canCraft (skill gate)',
  scene.includes('canCraft(r, this.inventory, this.character.skills, this.magazinesRead)') &&
  scene.includes('canCraft(sel, this.inventory, this.character.skills, this.magazinesRead)'), '');
check('check_all wires the tailoring check', checkAll.includes('check_tailoring.mjs'), '');

console.log(`\n${fail === 0 ? 'ALL TAILORING CHECKS PASSED' : `${fail} TAILORING CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
