import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ15 trapping self-check (node, no browser): snare / cage traps,
// bait, catch rolls, raw meat (Zomboid: trapping is learned by
// setting traps and taking animals out of them; a snare catches
// ground animals, a cage also catches birds; bait is worms or
// vegetables; bigger animals need a higher skill; raw meat must be
// cooked — eating it raw risks food poisoning).
//
// What the feature is (game code: src/trapping.ts + MapScene.ts):
// - Trapping is the 17th skill (0-10, XP 100*(n+1), cap 10, panel
//   [K]). Placing a trap gives +5 XP; collecting an animal gives
//   +10 (+1 per level).
// - Traps are build recipes (placement mode, outdoors only —
//   canTrapAt blocks indoors / water / roads / another trap on the
//   tile): a snare (1 rope + 1 stick) and a cage (2 planks + 1 rope
//   + 1 net). At most TRAP_MAX (10) traps at once.
// - Bait with E (3s timed action): a worm or vegetables. A baited
//   trap rolls a catch every few game-hours (180 min at level 0,
//   -12 min/level, floor 60); the chance is 25% + 3%/level + 15%
//   near trees and +15% near water (cap 85%). A caught animal eats
//   the bait; the trap keeps it until the player collects it (E).
// - Animals by level: mouse (any level, 1 meat), bird (2+, 1 meat,
//   cage only), rabbit (3+, 2 meat), squirrel (5+, 1 meat).
// - Collecting gives raw meat (bornMin stamped, spoils in a day);
//   cooking it (cook_meat, stove) gives roast meat. Eating raw meat
//   fresh is a 50% food-poisoning gamble (-8 HP); rotten meat always
//   poisons (the normal rotten-food rule).
// - An unbaited trap with no bait to set is taken down with E and
//   refunds its materials. A trap never catches without bait, and a
//   trap holding an animal never rolls again.
// - Save/load: traps (id / pos / kind / bait / placed + next-check
//   minutes / caught animal) round-trip; old saves without the field
//   load with none; a load never invents an animal.
//
// This check exercises the REAL pure functions (bundled with
// esbuild) for intervals / chances / rolls / placement / save
// validation, and source-checks the scene wiring that can only run
// inside Phaser. Run: node scripts/check_trapping.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'trapping-bundle.mjs');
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

// --- 0. the module exists (fail loudly on pre-GĐ15 code) ------------------
if (
  !M.freshTrap || !M.tickTraps || !M.rollAnimal || !M.trapAnimalById ||
  !M.trapCheckInterval || !M.trapCatchChance || !M.trapSiteBonus ||
  !M.canTrapAt || !M.nearestTrap || !M.isTrapBait
) {
  check('trapping module exists (freshTrap / tickTraps / rollAnimal / canTrapAt / ...)', false, 'exports missing');
  console.log(`\n${fail}/${total} TRAPPING CHECKS FAILED`);
  process.exit(1);
}

const {
  freshTrap, tickTraps, rollAnimal, trapAnimalById, trapCheckInterval,
  trapCatchChance, trapSiteBonus, canTrapAt, nearestTrap, isTrapBait,
  TRAP_MAX, TRAP_REACH, BAIT_TIME_SEC, TRAP_BASE_CHANCE,
  TRAP_CHANCE_PER_LEVEL, TRAP_SITE_BONUS, TRAP_SITE_RADIUS,
  TRAP_CHECK_BASE_MIN, TRAP_CHECK_PER_LEVEL_MIN, TRAP_CHECK_MIN_MIN,
  TRAP_CHANCE_CAP, TRAP_ANIMALS, TRAP_KIND_NAME, TRAP_BAITS,
  mulberry32, ITEM_DEFS, LOOT_TABLES, rollLoot, validateSave, SAVE_VERSION, makeItem,
  RECIPES, recipeById, canCraft, Inventory, eatValues, COOK_RECIPES, cookRecipeById,
  SKILL_IDS, SKILL_NAME, SKILL_EFFECT, SKILL_XP, freshSkills,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const trapSrc = readFileSync('src/trapping.ts', 'utf8');
const itemsSrc = readFileSync('src/items.ts', 'utf8');
const craftSrc = readFileSync('src/crafting.ts', 'utf8');
const foodSrc = readFileSync('src/food.ts', 'utf8');

// --- 1. the skill ------------------------------------------------------------
check('trapping is the 17th skill (13 + Electrical + Metalworking + Tailoring + Trapping)',
  SKILL_IDS.length === 17 && SKILL_IDS.includes('trapping'), `${SKILL_IDS.length} skills`);
check("trapping name is 'Bẫy thú'", SKILL_NAME.trapping === 'Bẫy thú', SKILL_NAME.trapping);
check('trapping has a panel effect line',
  typeof SKILL_EFFECT.trapping === 'string' && SKILL_EFFECT.trapping.length > 0, SKILL_EFFECT.trapping);
check('fresh skills start trapping at 0/0', (() => {
  const s = freshSkills();
  return s.trapping.level === 0 && s.trapping.xp === 0;
})(), 'not 0/0');
check('trapping XP: +5 per placed trap, +10 per collected animal',
  SKILL_XP.trappingPlace === 5 && SKILL_XP.trappingCatch === 10, `${SKILL_XP.trappingPlace} / ${SKILL_XP.trappingCatch}`);

// --- 2. constants ------------------------------------------------------------
check('at most 10 traps at once, E reach 2m, baiting takes 3s',
  TRAP_MAX === 10 && TRAP_REACH === 2 && BAIT_TIME_SEC === 3, `${TRAP_MAX} / ${TRAP_REACH} / ${BAIT_TIME_SEC}`);
check('check interval: 180 min at level 0, -12/level, floor 60',
  TRAP_CHECK_BASE_MIN === 180 && TRAP_CHECK_PER_LEVEL_MIN === 12 && TRAP_CHECK_MIN_MIN === 60,
  `${TRAP_CHECK_BASE_MIN} / ${TRAP_CHECK_PER_LEVEL_MIN} / ${TRAP_CHECK_MIN_MIN}`);
check('catch chance: 25% base + 3%/level, +15% per good spot, cap 85%',
  TRAP_BASE_CHANCE === 0.25 && TRAP_CHANCE_PER_LEVEL === 0.03 &&
  TRAP_SITE_BONUS === 0.15 && TRAP_CHANCE_CAP === 0.85,
  `${TRAP_BASE_CHANCE} / ${TRAP_CHANCE_PER_LEVEL} / ${TRAP_SITE_BONUS} / ${TRAP_CHANCE_CAP}`);
check('site radius is 8m', TRAP_SITE_RADIUS === 8, TRAP_SITE_RADIUS);
check('baits are worms + vegetables', TRAP_BAITS.includes('worm') && TRAP_BAITS.includes('vegetables') && TRAP_BAITS.length === 2, JSON.stringify(TRAP_BAITS));
check('worms + vegetables count as bait, a plank does not',
  isTrapBait('worm') && isTrapBait('vegetables') && !isTrapBait('plank'), 'isTrapBait wrong');
check('trap kind names are Vietnamese', TRAP_KIND_NAME.snare === 'Bẫy dây' && TRAP_KIND_NAME.cage === 'Bẫy lồng', JSON.stringify(TRAP_KIND_NAME));

// --- 3. intervals + chances ---------------------------------------------------
check('check interval shrinks with level (180 / 168 / 120 / 60)',
  trapCheckInterval(0) === 180 && trapCheckInterval(1) === 168 &&
  trapCheckInterval(5) === 120 && trapCheckInterval(10) === 60,
  `${trapCheckInterval(0)} / ${trapCheckInterval(1)} / ${trapCheckInterval(5)} / ${trapCheckInterval(10)}`);
check('check interval never goes below 60 (level 20 still 60)',
  trapCheckInterval(20) === 60, trapCheckInterval(20));
check('catch chance: 25% at L0 bare, 28% at L1, 55% at L10 bare',
  trapCatchChance(0, 0) === 0.25 && trapCatchChance(1, 0) === 0.28 && trapCatchChance(10, 0) === 0.55,
  `${trapCatchChance(0, 0)} / ${trapCatchChance(1, 0)} / ${trapCatchChance(10, 0)}`);
check('catch chance: L0 in a perfect spot is 55% (25 + 15 + 15)',
  trapCatchChance(0, 0.3) === 0.55, trapCatchChance(0, 0.3));
check('catch chance caps at 85% (L10 perfect spot is 85, not 115)',
  trapCatchChance(10, 0.3) === 0.85, trapCatchChance(10, 0.3));
check('site bonus: trees +15%, water +15%, both +30%, neither 0',
  trapSiteBonus(true, false) === 0.15 && trapSiteBonus(false, true) === 0.15 &&
  trapSiteBonus(true, true) === 0.3 && trapSiteBonus(false, false) === 0,
  `${trapSiteBonus(true, true)} / ${trapSiteBonus(false, false)}`);

// --- 4. animals -----------------------------------------------------------------
{
  const byId = Object.fromEntries(TRAP_ANIMALS.map((a) => [a.id, a]));
  check('4 animals with the right level gates + meat (mouse 0/1, bird 2/1, rabbit 3/2, squirrel 5/1)',
    TRAP_ANIMALS.length === 4 &&
    byId.mouse.minLevel === 0 && byId.mouse.meat === 1 &&
    byId.bird.minLevel === 2 && byId.bird.meat === 1 &&
    byId.rabbit.minLevel === 3 && byId.rabbit.meat === 2 &&
    byId.squirrel.minLevel === 5 && byId.squirrel.meat === 1,
    JSON.stringify(TRAP_ANIMALS.map((a) => `${a.id}:${a.minLevel}/${a.meat}`)));
  check('a snare never catches a bird (weight 0), a cage does',
    byId.bird.w.snare === 0 && byId.bird.w.cage > 0, `${byId.bird.w.snare} / ${byId.bird.w.cage}`);
  check('trapAnimalById resolves names', trapAnimalById('rabbit').name === 'Thỏ' && trapAnimalById('mouse').name === 'Chuột', trapAnimalById('rabbit').name);
  // statistical: level gates hold over many rolls
  const seen0 = new Set();
  const rng0 = mulberry32(0x7A90);
  for (let i = 0; i < 2000; i++) seen0.add(rollAnimal('snare', 0, rng0));
  check('level 0 snare only ever catches mice (2000 rolls)',
    seen0.size === 1 && seen0.has('mouse'), [...seen0].join(','));
  const seen2 = new Set();
  const rng2 = mulberry32(0x8212);
  for (let i = 0; i < 2000; i++) seen2.add(rollAnimal('cage', 2, rng2));
  check('level 2 cage catches mice + birds, never rabbits/squirrels (2000 rolls)',
    seen2.has('mouse') && seen2.has('bird') && !seen2.has('rabbit') && !seen2.has('squirrel'), [...seen2].join(','));
  const seen10 = new Set();
  const rng10 = mulberry32(0xA110);
  for (let i = 0; i < 4000; i++) seen10.add(rollAnimal('cage', 10, rng10));
  check('level 10 cage catches all 4 animals (4000 rolls)',
    seen10.size === 4, [...seen10].join(','));
  const seenSnare10 = new Set();
  for (let i = 0; i < 4000; i++) seenSnare10.add(rollAnimal('snare', 10, rng10));
  check('level 10 snare catches mice/rabbits/squirrels, never birds (4000 rolls)',
    seenSnare10.has('mouse') && seenSnare10.has('rabbit') && seenSnare10.has('squirrel') && !seenSnare10.has('bird'),
    [...seenSnare10].join(','));
}

// --- 5. fresh trap + the catch tick ----------------------------------------------
{
  const t = freshTrap(7, 100, 200, 'snare', 500, 0);
  check('a fresh trap is unbaited, uncaught, next check 180 min out',
    t.bait === null && t.caught === null && t.nextCheckMin === 680 && t.placedMin === 500 && t.kind === 'snare',
    `${t.bait} / ${t.caught} / ${t.nextCheckMin}`);
  // unbaited traps never roll, even long past their check time
  const u = freshTrap(1, 0, 0, 'cage', 0, 0);
  const outU = tickTraps([u], 10000, 0, () => 0, () => 0);
  check('an unbaited trap never catches, even after 10000 minutes',
    outU.length === 0 && u.caught === null && u.nextCheckMin === 180, `${outU.length} / ${u.nextCheckMin}`);
  // a baited trap before its check time does nothing
  const w = freshTrap(2, 0, 0, 'snare', 0, 0);
  w.bait = 'worm';
  const outW = tickTraps([w], 179, 0, () => 0, () => 0);
  check('a baited trap does nothing before its check time (179 < 180)',
    outW.length === 0 && w.bait === 'worm' && w.nextCheckMin === 180, `${outW.length} / ${w.nextCheckMin}`);
  // a baited trap at its check time with a lucky roll catches a mouse and eats the bait
  const c = freshTrap(3, 0, 0, 'snare', 0, 0);
  c.bait = 'worm';
  const outC = tickTraps([c], 180, 0, () => 0, () => 0);
  check('a baited trap at check time catches (rng 0) — mouse, bait eaten, next check +180',
    outC.length === 1 && outC[0].animal === 'mouse' && c.caught === 'mouse' && c.bait === null && c.nextCheckMin === 360,
    `${outC.length} / ${c.caught} / ${c.bait} / ${c.nextCheckMin}`);
  // a trap holding an animal never rolls again
  const outC2 = tickTraps([c], 10000, 0, () => 0, () => 0);
  check('a trap holding an animal never rolls again (still mouse at 10000 min)',
    outC2.length === 0 && c.caught === 'mouse' && c.nextCheckMin === 360, `${outC2.length} / ${c.nextCheckMin}`);
  // an unlucky roll: no catch, bait stays, next check rescheduled
  const m = freshTrap(4, 0, 0, 'cage', 0, 0);
  m.bait = 'vegetables';
  const outM = tickTraps([m], 180, 0, () => 0, () => 0.99);
  check('an unlucky roll (rng 0.99) misses — bait stays, next check +180',
    outM.length === 0 && m.caught === null && m.bait === 'vegetables' && m.nextCheckMin === 360,
    `${outM.length} / ${m.bait} / ${m.nextCheckMin}`);
  // sleeping through many checks: only ONE roll, next check from now
  const s = freshTrap(5, 0, 0, 'snare', 0, 0);
  s.bait = 'worm';
  const outS = tickTraps([s], 10000, 0, () => 0, () => 0.99);
  check('sleeping past many checks rolls only once (next check 10000+180, not 180*k)',
    outS.length === 0 && s.nextCheckMin === 10180, `${outS.length} / ${s.nextCheckMin}`);
  // a good spot raises the chance: rng 0.4 catches with +0.3 bonus (0.55) but not bare (0.25)
  const g = freshTrap(6, 0, 0, 'snare', 0, 0);
  g.bait = 'worm';
  const outG = tickTraps([g], 180, 0, () => 0.3, () => 0.4);
  check('a good spot matters (rng 0.4 catches at 55% with trees+water, would miss at 25%)',
    outG.length === 1, `${outG.length}`);
  // higher level checks sooner: level 5 next check is 120 min out
  const h = freshTrap(8, 0, 0, 'cage', 1000, 5);
  check('a level-5 trap checks every 120 min', h.nextCheckMin === 1120, h.nextCheckMin);
  // nearest trap
  const ts = [freshTrap(1, 0, 0, 'snare', 0, 0), freshTrap(2, 10, 0, 'cage', 0, 0)];
  check('nearest trap is the closest one within reach',
    nearestTrap(ts, 8, 0, 10)?.id === 2 && nearestTrap(ts, 100, 100, 6) === null,
    nearestTrap(ts, 8, 0, 10)?.id);
}

// --- 6. placement (canTrapAt) ------------------------------------------------------
{
  const open = {
    isWater: () => false, isInsideBuilding: () => false, roadEdgeDist: () => 5,
    builtNear: () => false, trapNear: () => false, actorNear: () => false, inBounds: () => true,
  };
  check('open grass is a legal trap spot', canTrapAt(10, 10, open).ok, JSON.stringify(canTrapAt(10, 10, open)));
  const water = { ...open, isWater: () => true };
  check('water is refused', !canTrapAt(0, 0, water).ok && canTrapAt(0, 0, water).reason.includes('nước'), canTrapAt(0, 0, water).reason);
  const indoor = { ...open, isInsideBuilding: () => true };
  check('indoors is refused', !canTrapAt(0, 0, indoor).ok && canTrapAt(0, 0, indoor).reason.includes('nhà'), canTrapAt(0, 0, indoor).reason);
  const road = { ...open, roadEdgeDist: () => -1 };
  check('a road is refused', !canTrapAt(0, 0, road).ok && canTrapAt(0, 0, road).reason.includes('đường'), canTrapAt(0, 0, road).reason);
  const roadEdge = { ...open, roadEdgeDist: () => 0.4 };
  check('the road shoulder (0.4m) is refused', !canTrapAt(0, 0, roadEdge).ok, 'allowed');
  const roadOk = { ...open, roadEdgeDist: () => 0.5 };
  check('0.5m off the road is allowed', canTrapAt(0, 0, roadOk).ok, 'refused');
  const built = { ...open, builtNear: () => true };
  check('a built object on the tile is refused', !canTrapAt(0, 0, built).ok, 'allowed');
  const trapped = { ...open, trapNear: () => true };
  check('another trap on the tile is refused', !canTrapAt(0, 0, trapped).ok && canTrapAt(0, 0, trapped).reason.includes('bẫy'), canTrapAt(0, 0, trapped).reason);
  const actor = { ...open, actorNear: () => true };
  check('an actor on the tile is refused', !canTrapAt(0, 0, actor).ok, 'allowed');
  const oob = { ...open, inBounds: () => false };
  check('outside the map is refused', !canTrapAt(0, 0, oob).ok, 'allowed');
}

// --- 7. recipes + items ------------------------------------------------------------
{
  const snare = recipeById('build_snare');
  const cage = recipeById('build_cage');
  check('snare recipe exists', !!snare, 'missing');
  check('cage recipe exists', !!cage, 'missing');
  const ing = (r) => Object.fromEntries(r.ingredients.map((i) => [i.id + (i.consumed ? '' : ' (tool)'), i.count]));
  check('snare: 1 rope + 1 stick, a build recipe (trap_snare)',
    snare.ingredients.some((i) => i.id === 'rope' && i.count === 1 && i.consumed) &&
    snare.ingredients.some((i) => i.id === 'stick' && i.count === 1 && i.consumed) &&
    snare.buildKind === 'trap_snare',
    JSON.stringify(ing(snare)));
  check('cage: 2 planks + 1 rope + 1 net, a build recipe (trap_cage)',
    cage.ingredients.some((i) => i.id === 'plank' && i.count === 2 && i.consumed) &&
    cage.ingredients.some((i) => i.id === 'rope' && i.count === 1 && i.consumed) &&
    cage.ingredients.some((i) => i.id === 'net' && i.count === 1 && i.consumed) &&
    cage.buildKind === 'trap_cage',
    JSON.stringify(ing(cage)));
  const inv = new Inventory();
  inv.items.push(makeItem('rope'), makeItem('stick'));
  check('canCraft: rope + stick can build a snare', canCraft(snare, inv).ok, canCraft(snare, inv).missing.join(','));
  check('canCraft: no rope, no snare', !canCraft(snare, (() => { const v = new Inventory(); v.items.push(makeItem('stick')); return v; })()).ok, 'crafted anyway');
  const invC = new Inventory();
  invC.items.push(makeItem('plank'), makeItem('plank'), makeItem('rope'), makeItem('net'));
  check('canCraft: 2 planks + rope + net can build a cage', canCraft(cage, invC).ok, canCraft(cage, invC).missing.join(','));
  check('canCraft: 1 plank cannot build a cage (short 1)', !canCraft(cage, (() => { const v = new Inventory(); v.items.push(makeItem('plank'), makeItem('rope'), makeItem('net')); return v; })()).ok, 'crafted anyway');
  const meat = cookRecipeById('cook_meat');
  check('cook recipe exists: roast game (1 raw meat -> 1 roast meat, stove)',
    !!meat && meat.needsStove === true && meat.timeSec === 12 &&
    meat.ingredients.some((i) => i.id === 'meat_raw' && i.count === 1) &&
    meat.result?.id === 'meat_cooked' && meat.result?.count === 1,
    meat ? JSON.stringify(meat) : 'missing');
  check('11 cook recipes now (7 GĐ5 + boil rainwater + roast game + 2 magazine recipes GĐ71)', // GĐ70: roast crucian carp (cá diếc) joins the GĐ5 fish recipes
    COOK_RECIPES.length === 11, COOK_RECIPES.length);
}
check('new item defs exist with the right kind/values',
  ITEM_DEFS.rope?.kind === 'misc' && ITEM_DEFS.rope?.weight === 0.3 &&
  ITEM_DEFS.net?.kind === 'misc' &&
  ITEM_DEFS.meat_raw?.kind === 'food' && ITEM_DEFS.meat_raw?.hunger === 5 &&
  ITEM_DEFS.meat_cooked?.kind === 'food' && ITEM_DEFS.meat_cooked?.hunger === 25,
  `${ITEM_DEFS.rope?.kind} / ${ITEM_DEFS.net?.kind} / ${ITEM_DEFS.meat_raw?.hunger} / ${ITEM_DEFS.meat_cooked?.hunger}`);
check('raw meat spoils in a day, roast meat in two',
  ITEM_DEFS.meat_raw?.shelfLifeMin === 1440 && ITEM_DEFS.meat_cooked?.shelfLifeMin === 2880,
  `${ITEM_DEFS.meat_raw?.shelfLifeMin} / ${ITEM_DEFS.meat_cooked?.shelfLifeMin}`);

// --- 8. raw meat is risky to eat raw --------------------------------------------------
{
  const now = 10000;
  const fresh = makeItem('meat_raw', now);
  const bad = eatValues(ITEM_DEFS.meat_raw, fresh, now, () => 0.0);
  check('fresh raw meat with an unlucky roll (rng 0) poisons (flag only, GĐ61: no instant HP hit)',
    bad.poisoned === true && bad.hpDelta === 0 && bad.hunger === 5, JSON.stringify(bad));
  const good = eatValues(ITEM_DEFS.meat_raw, fresh, now, () => 0.99);
  check('fresh raw meat with a lucky roll (rng 0.99) is safe (+5 hunger, no poison)',
    good.poisoned === false && good.hpDelta === 0 && good.hunger === 5, JSON.stringify(good));
  const rotten = makeItem('meat_raw', now - 2000);
  const rot = eatValues(ITEM_DEFS.meat_raw, rotten, now, () => 0.99);
  check('rotten raw meat always poisons (no hunger, even on a lucky roll — GĐ61: flag only, no instant HP hit)',
    rot.poisoned === true && rot.hunger === 0 && rot.hpDelta === 0, JSON.stringify(rot));
  const cooked = makeItem('meat_cooked', now);
  const ok = eatValues(ITEM_DEFS.meat_cooked, cooked, now, () => 0.0);
  check('roast meat never poisons (rng 0 still safe, +25 hunger)',
    ok.poisoned === false && ok.hpDelta === 0 && ok.hunger === 25, JSON.stringify(ok));
}

// --- 9. loot: rope / net drop in houses + trunks ---------------------------------------
{
  const inTable = (type, id) => LOOT_TABLES[type].entries.some((e) => e.id === id);
  check('rope drops on shelf / counter / desk / trunk',
    inTable('shelf', 'rope') && inTable('counter', 'rope') && inTable('desk', 'rope') && inTable('trunk', 'rope'),
    'missing somewhere');
  check('net drops on shelf / counter / trunk',
    inTable('shelf', 'net') && inTable('counter', 'net') && inTable('trunk', 'net'),
    'missing somewhere');
  check('raw meat is NEVER looted (only trapped animals give it)',
    !Object.values(LOOT_TABLES).some((t) => t.entries.some((e) => e.id === 'meat_raw' || e.id === 'meat_cooked')),
    'in a loot table');
  const seen = { rope: false, net: false };
  const rng = mulberry32(0x7A915);
  for (let i = 0; i < 4000; i++) {
    for (const type of ['shelf', 'counter', 'desk', 'trunk']) {
      for (const it of rollLoot(type, rng)) {
        if (it.defId in seen) seen[it.defId] = true;
      }
    }
  }
  check('4000 simulated container rolls drop rope + net', seen.rope && seen.net, JSON.stringify(seen));
}

// --- 10. save / load ----------------------------------------------------------------------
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
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: { items: [makeItem('katana')], wornBackpack: -1, wornOuter: -1, equippedWeapon: 0, baseCapacity: 15 },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [{ x: 110, y: 210, hp: 50, maxHp: 50, type: 'shambler', walk: 1, chase: 2.2, horde: 0, state: 'wander', targetX: 0, targetY: 0, retarget: 0, attackCd: 0, stuck: 0, stuckX: 0, stuckY: 0, stuckT: 0, phase: 0, shirt: 0, pants: 0, seed: 1, deathT: 0, carHitCd: 0, faceX: 0, faceY: 0, losT: 0, los: false, lastSeenX: 0, lastSeenY: 0, loseT: 0, invX: 0, invY: 0, invT: 0 }],
      hordes: [{ cx: 500, cy: 500, tx: 500, ty: 500, retarget: 0, radius: 10 }],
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
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      corpses: [],
      campfires: [],
      traps: [
        { id: 1, x: 105, y: 205, kind: 'snare', bait: 'worm', placedMin: 500, nextCheckMin: 680, caught: null },
        { id: 2, x: 300, y: 400, kind: 'cage', bait: null, placedMin: 600, nextCheckMin: 780, caught: 'rabbit' },
      ],
    },
  };
}
{
  const good = sampleSave();
  check('validateSave accepts a save WITH traps (baited + caught intact)',
    validateSave(good) !== null, 'rejected');
  const noField = sampleSave();
  delete noField.run.traps;
  check('validateSave accepts an old save WITHOUT the traps field',
    validateSave(noField) !== null, 'rejected');
  const badKind = sampleSave();
  badKind.run.traps[0].kind = 'pit';
  check('validateSave rejects a trap with an unknown kind',
    validateSave(badKind) === null, 'accepted');
  const badBait = sampleSave();
  badBait.run.traps[0].bait = 'stone';
  check('validateSave rejects a trap with an unknown bait',
    validateSave(badBait) === null, 'accepted');
  const badCaught = sampleSave();
  badCaught.run.traps[1].caught = 'dragon';
  check('validateSave rejects a trap with an unknown caught animal',
    validateSave(badCaught) === null, 'accepted');
  const badCheck = sampleSave();
  badCheck.run.traps[0].nextCheckMin = 'soon';
  check('validateSave rejects a trap with a non-numeric next check',
    validateSave(badCheck) === null, 'accepted');
  const unbaited = sampleSave();
  unbaited.run.traps = [{ id: 3, x: 0, y: 0, kind: 'snare', bait: null, placedMin: 0, nextCheckMin: 180, caught: null }];
  check('validateSave accepts an unbaited, uncaught trap (a load invents no animal)',
    validateSave(unbaited) !== null, 'rejected');
}
check('collectSaveData writes traps (plain copies)',
  scene.includes('traps: this.traps.map((t) => ({ ...t }))'),
  'collectSaveData missing traps');
check('applySaveData restores traps + resumes the id counter',
  scene.includes('this.traps = (r.traps ?? []).map((t) => ({ ...t }));') &&
  scene.includes('this.trapNextId = this.traps.reduce((m, t) => Math.max(m, t.id), 0) + 1;'),
  'applySaveData missing traps');
check('save.ts declares the traps field + validation',
  saveSrc.includes('traps?: Trap[];') &&
  saveSrc.includes('function isTrapArray') &&
  saveSrc.includes('if (!isTrapArray(r.traps)) return null;'),
  'save.ts trap wiring missing');

// --- 11. scene wiring (source checks — the rest only runs inside Phaser) --------------
check('scene state holds traps + next id + a seeded catch RNG',
  scene.includes('private traps: Trap[] = [];') &&
  scene.includes('private trapNextId = 1;') &&
  scene.includes('private trapRng: () => number = Math.random;'),
  'trap state missing');
check('create() resets traps + seeds the catch RNG from the run seed',
  scene.includes('this.traps = [];') &&
  scene.includes('this.trapNextId = 1;') &&
  scene.includes('this.trapRng = mulberry32((this.runSeed ^ 0x74726170) >>> 0);'),
  'create() trap reset missing');
check('buildValidity counts traps as built objects (no wall on a trap)',
  scene.includes('this.traps.some((t) => Math.hypot(t.x - wx, t.y - wy) < r)'),
  'buildValidity ignores traps');
check('placement validates traps with the trap rule (no road / no trap)',
  scene.includes('private trapValidity(x: number, y: number)') &&
  scene.includes('canTrapAt(x, y, {') &&
  (scene.match(/this\.placing\.buildKind === 'trap_snare' \|\| this\.placing\.buildKind === 'trap_cage'/g) || []).length >= 2,
  'trapValidity / placement branching missing');
check('tickWeather ticks traps (game-minutes, all 3 update branches)',
  scene.includes('tickTraps(this.traps, this.clockMin, trapLv, (x, y) => this.trapSiteBonusAt(x, y), this.trapRng)'),
  'no trap tick in tickWeather');
check('a catch shows a notice (the animal waits in the trap until collected)',
  scene.includes('Bẫy của bạn bắt được ${trapAnimalById(c.animal).name}!'),
  'no catch notice');
check('completeTimed builds a trap (not a Built) with the cap + placement re-checked',
  scene.includes("if (a.buildKind === 'trap_snare' || a.buildKind === 'trap_cage') {") &&
  scene.includes('freshTrap(') &&
  scene.includes('this.traps.length >= TRAP_MAX') &&
  scene.includes("this.gainSkillXp('trapping', SKILL_XP.trappingPlace)"),
  'no trap build branch in completeTimed');
check('completeTimed baits a trap (3s action, bait consumed, next check scheduled)',
  scene.includes("if (a.kind === 'baitTrap' && a.trapId !== undefined && a.baitId) {") &&
  scene.includes('t.bait = a.baitId;') &&
  scene.includes('removeDefs(this.inventory, a.baitId, 1);') &&
  scene.includes('t.nextCheckMin = this.clockMin + trapCheckInterval('),
  'no baitTrap completion in completeTimed');
check('updateInteract offers a trap (collect / bait / take down / waiting)',
  scene.includes("kind: 'trap'") &&
  scene.includes('E: lấy thịt') &&
  scene.includes('E: đặt mồi') &&
  scene.includes('E: dỡ bẫy') &&
  scene.includes('đang chờ thú...'),
  'no trap interact');
check('interact dispatches trap (collect / bait / take down / waiting notice)',
  scene.includes("t.kind === 'trap' && t.trap !== undefined") &&
  scene.includes('this.collectTrap(trap);') &&
  scene.includes('this.startBaitTrap(trap);') &&
  scene.includes('this.removeTrap(trap);'),
  'no trap dispatch in interact()');
check('startBaitTrap starts a 3s bait action (worms first, vegetables fallback)',
  scene.includes('private startBaitTrap(t: Trap)') &&
  scene.includes("kind: 'baitTrap'") &&
  scene.includes("const baitId = countOfDef(this.inventory, 'worm') > 0 ? 'worm' : 'vegetables';"),
  'no startBaitTrap');
check('collectTrap gives raw meat (rabbit = 2) + XP, resets the trap for fresh bait',
  scene.includes('private collectTrap(t: Trap)') &&
  scene.includes("const inst = makeItem('meat_raw', this.clockMin);") &&
  scene.includes("this.gainSkillXp('trapping', SKILL_XP.trappingCatch + lv)") &&
  scene.includes('t.caught = null;'),
  'no collectTrap');
check('removeTrap refunds the materials (snare: rope+stick, cage: planks+rope+net)',
  scene.includes('private removeTrap(t: Trap)') &&
  scene.includes("const back: string[] = t.kind === 'snare' ? ['rope', 'stick'] : ['plank', 'plank', 'rope', 'net'];"),
  'no removeTrap');
check('the spot bonus reads trees + water at the trap (8m)',
  scene.includes('private trapSiteBonusAt(x: number, y: number)') &&
  scene.includes('this.treesNear(x, y, TRAP_SITE_RADIUS)') &&
  scene.includes('this.waterDist(x, y) <= TRAP_SITE_RADIUS'),
  'no trapSiteBonusAt');
check('skills panel lists Trapping (17 rows) with its catch-chance effect line',
  scene.includes("'trapping', // GĐ15") &&
  scene.includes('trapping: (lv) =>') &&
  scene.includes('trapCatchChance(lv, 0)') &&
  scene.includes('trapCheckInterval(lv)'),
  'no trapping panel row');
check('traps join the depth sort and are drawn (snare / cage / bait / animal)',
  scene.includes('items.push({ depth: t.x + t.y, trap: t, alpha: 1 });') &&
  // PIXELLAB TRIAL: the sorted loop draws into gg (the layer variable),
  // not g any more.
  scene.includes('else if (it.trap) this.drawTrap(gg, it.trap);') &&
  scene.includes('private drawTrap(g: Phaser.GameObjects.Graphics, t: Trap)'),
  'no trap drawing');
check('placement hint names the traps (bẫy dây / bẫy lồng)',
  scene.includes("'bẫy dây'") && scene.includes("'bẫy lồng'"),
  'no trap hint');
check('crafting.ts adds the trap build kinds + the 2 trap recipes',
  craftSrc.includes("type BuildKind = 'wall' | 'floor' | 'crate' | 'collector' | 'generator' | 'campfire' | 'trap_snare' | 'trap_cage' | 'composter';") && // GĐ52 adds the composter kind
  craftSrc.includes("id: 'build_snare'") &&
  craftSrc.includes("id: 'build_cage'"),
  'crafting.ts trap wiring missing');
check('items.ts defines rope / net / raw + roast meat + the trapping book name',
  itemsSrc.includes("rope: { id: 'rope'") &&
  itemsSrc.includes("net: { id: 'net'") &&
  itemsSrc.includes("meat_raw: { id: 'meat_raw'") &&
  itemsSrc.includes("meat_cooked: { id: 'meat_cooked'") &&
  itemsSrc.includes("trapping: 'Bẫy thú'"),
  'items.ts trap defs missing');
check('food.ts adds the roast-game recipe + the raw-meat poison rule',
  foodSrc.includes("id: 'cook_meat'") &&
  foodSrc.includes('meatRawPoisonChance'),
  'food.ts trap wiring missing');
check('trapping.ts states the Zomboid rules (snare / cage / bait / level gates)',
  trapSrc.includes('Zomboid') && trapSrc.includes('snare') && trapSrc.includes('cage') && trapSrc.includes('bait'),
  'trapping.ts header missing');

// --- 12. the trap cap gates placement ------------------------------------------------
{
  const gates = (scene.match(/this\.traps\.length >= TRAP_MAX/g) || []).length;
  check('the trap cap is checked at placement completion (1 gate)',
    gates === 1, `${gates} checks`);
}

// --- summary ---------------------------------------------------------------------------
console.log(fail === 0 ? `\nALL TRAPPING CHECKS PASSED (${total} asserts)` : `\n${fail}/${total} TRAPPING CHECKS FAILED`);
process.exit(fail ? 1 : 0);
