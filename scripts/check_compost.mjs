import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ52 compost self-check (node, no browser): bundles src/compost.ts,
// src/food.ts, src/items.ts, src/crafting.ts and src/save.ts with
// esbuild and asserts the Zomboid compost rules — bin capacity 5,
// 7 days per input (Zomboid: 14 — halved for this game's farming
// loop, see compost.ts), rotten food + dry leaves as inputs, take
// earliest-ready first, fertilized plots grow 30% faster and yield
// +1, one compost per crop cycle, leaves gathered 1-2 near trees,
// and save/load (old saves without a compost field still load) —
// plus the scene wiring (source checks).
// Run: node scripts/check_compost.mjs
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

const out = __checkJoin(__checkTmpdir(), 'compost-bundle.mjs');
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
  // compost.ts
  COMPOST,
  freshCompostBin,
  compostReadyCount,
  compostStatus,
  canAddCompostInput,
  addCompostInput,
  takeCompost,
  fertilizerGrowthMult,
  fertilizerYieldBonus,
  leavesYield,
  compostBinFromSave,
  // food.ts
  freshPlot,
  tickPlot,
  harvestYield,
  plotLabel,
  // items.ts
  ITEM_DEFS,
  makeItem,
  // crafting.ts
  RECIPES,
  recipeById,
  // save.ts
  SAVE_VERSION,
  validateSave,
  writeSave,
  readSave,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const foodSrc = readFileSync('src/food.ts', 'utf8');
const entrySrc = readFileSync('scripts/check-entry.ts', 'utf8');

// --- the constants (Zomboid basis in compost.ts) -----------------------------
check('bin capacity is 5 (Zomboid composter)', COMPOST.binCap === 5, COMPOST.binCap);
check('compost takes 7 days per input (Zomboid 14, halved — see compost.ts)', COMPOST.compostDays === 7 && COMPOST.compostMin === 7 * 1440, `${COMPOST.compostDays}d / ${COMPOST.compostMin}min`);
check('fertilized growth is +30%', COMPOST.growthMult === 1.3, COMPOST.growthMult);
check('fertilized yield bonus is +1', COMPOST.yieldBonus === 1, COMPOST.yieldBonus);
check('leaf gathering takes 5s, yields 1-2, within 3m of a tree', COMPOST.leavesTimeSec === 5 && COMPOST.leavesMin === 1 && COMPOST.leavesMax === 2 && COMPOST.leavesRadiusM === 3, `${COMPOST.leavesTimeSec}s ${COMPOST.leavesMin}-${COMPOST.leavesMax} ${COMPOST.leavesRadiusM}m`);

// --- the bin: capacity, timing, take order -----------------------------------
check('fresh bin is empty (0 inputs, 0 ready, cap 5)', (() => {
  const b = freshCompostBin();
  const st = compostStatus(b, 0);
  return st.inputs === 0 && st.ready === 0 && st.cap === 5 && st.nextReadyDays === 0;
})(), JSON.stringify(compostStatus(freshCompostBin(), 0)));
check('bin accepts rotten food and dry leaves', (() => {
  const b = freshCompostBin();
  return addCompostInput(b, 'food', 0) && addCompostInput(b, 'leaves', 0) && b.inputs.length === 2;
})(), '');
check('bin refuses a 6th input (cap 5)', (() => {
  const b = freshCompostBin();
  for (let i = 0; i < 5; i++) addCompostInput(b, 'food', 0);
  return !addCompostInput(b, 'food', 0) && b.inputs.length === 5 && !canAddCompostInput(b);
})(), '');
check('nothing is ready before 7 days', (() => {
  const b = freshCompostBin();
  addCompostInput(b, 'food', 1000);
  return compostReadyCount(b, 1000 + 7 * 1440 - 1) === 0 && !takeCompost(b, 1000 + 7 * 1440 - 1);
})(), '');
check('input is ready exactly at +7 days and can be taken', (() => {
  const b = freshCompostBin();
  addCompostInput(b, 'food', 1000);
  const t = 1000 + 7 * 1440;
  return compostReadyCount(b, t) === 1 && takeCompost(b, t) && b.inputs.length === 0;
})(), '');
check('takeCompost takes the earliest-ready input first', (() => {
  const b = freshCompostBin();
  addCompostInput(b, 'food', 0); // ready at 7d
  addCompostInput(b, 'leaves', 1440); // ready at 8d
  const t = 8 * 1440;
  if (compostReadyCount(b, t) !== 2) return false;
  takeCompost(b, t);
  return b.inputs.length === 1 && b.inputs[0].kind === 'leaves' && b.inputs[0].readyMin === 1440 + 7 * 1440;
})(), '');
check('status reports days until the next input is ready', (() => {
  const b = freshCompostBin();
  addCompostInput(b, 'food', 0);
  const st = compostStatus(b, 3 * 1440);
  return st.inputs === 1 && st.ready === 0 && st.nextReadyDays === 4;
})(), JSON.stringify(compostStatus((() => { const b = freshCompostBin(); addCompostInput(b, 'food', 0); return b; })(), 3 * 1440)));
check('leavesYield is 1-2 (rng 0 -> 1, rng 0.99 -> 2)', leavesYield(() => 0) === 1 && leavesYield(() => 0.99) === 2, '');

// --- fertilizer: growth + yield ----------------------------------------------
check('fertilizerGrowthMult is 1.3 fertilized, 1 otherwise', fertilizerGrowthMult(true) === 1.3 && fertilizerGrowthMult(false) === 1, '');
check('fertilizerYieldBonus is +1 fertilized, 0 otherwise', fertilizerYieldBonus(true) === 1 && fertilizerYieldBonus(false) === 0, '');
check('fertilized plot grows 30% faster over one day (same water/farming/season)', (() => {
  const plain = freshPlot(10.5, 10.5);
  plain.crop = 'cabbage';
  plain.water = 100;
  const fed = freshPlot(11.5, 10.5);
  fed.crop = 'cabbage';
  fed.water = 100;
  fed.fertilized = true;
  tickPlot(plain, 1440, 0, 1);
  tickPlot(fed, 1440, 0, 1);
  // cabbage: 7 days; 1 day at full water = 1/7 progress, fertilized = 1.3/7
  return Math.abs(plain.progress - 1 / 7) < 1e-9 && Math.abs(fed.progress - 1.3 / 7) < 1e-9;
})(), '');
check('fertilized plot does not grow faster when the soil is dry', (() => {
  const fed = freshPlot(11.5, 10.5);
  fed.crop = 'cabbage';
  fed.water = 0;
  fed.fertilized = true;
  tickPlot(fed, 1440, 0, 1);
  return fed.progress === 0 && fed.dryDays >= 1;
})(), '');
check('harvestYield is exactly +1 higher fertilized (same rng)', (() => {
  const rng = () => 0; // lowest roll: yieldMin + bonuses
  const plain = harvestYield('cabbage', rng, 0, false);
  const fed = harvestYield('cabbage', rng, 0, true);
  return plain === 2 && fed === 3;
})(), '');
check('harvestYield fertilizer bonus stacks with the Farming bonus', (() => {
  const rng = () => 0;
  // farming level 6 = +2 yield (per 3 levels); fertilized adds +1 more
  return harvestYield('carrot', rng, 6, true) === 2 + 2 + 1;
})(), '');
check('freshPlot starts unfertilized; plotLabel names a fertilized plot', (() => {
  const p = freshPlot(10.5, 10.5);
  const startsPlain = p.fertilized === false;
  p.crop = 'cabbage';
  p.water = 80;
  const plain = plotLabel(p);
  p.fertilized = true;
  return startsPlain && plain.indexOf('bón phân') === -1 && plotLabel(p).includes('đã bón phân');
})(), '');
check('food.ts: tickPlot applies the fertilizer multiplier', foodSrc.includes('fertilizerGrowthMult(p.fertilized === true)'), '');
check('food.ts: harvestYield takes the fertilized flag', foodSrc.includes('fertilizerYieldBonus(fertilized)'), '');

// --- items + build recipe ------------------------------------------------------
check('ITEM_DEFS has dry_leaves (misc)', ITEM_DEFS.dry_leaves?.kind === 'misc' && ITEM_DEFS.dry_leaves?.name === 'Lá khô', JSON.stringify(ITEM_DEFS.dry_leaves));
check('ITEM_DEFS has compost (misc)', ITEM_DEFS.compost?.kind === 'misc' && ITEM_DEFS.compost?.name === 'Phân compost', JSON.stringify(ITEM_DEFS.compost));
check('makeItem builds both new items', makeItem('dry_leaves').defId === 'dry_leaves' && makeItem('compost').defId === 'compost', '');
check('build_composter recipe exists (Carpentry 2, 5 planks + 4 nails + hammer + saw)', (() => {
  const r = recipeById('build_composter');
  if (!r || r.buildKind !== 'composter' || r.skillReq?.skill !== 'carpentry' || r.skillReq?.level !== 2) return false;
  const ing = Object.fromEntries(r.ingredients.map((i) => [i.id, i]));
  return ing.plank?.count === 5 && ing.nails?.count === 4 && ing.hammer && !ing.hammer.consumed && ing.saw && !ing.saw.consumed;
})(), JSON.stringify(recipeById('build_composter')));
check('RECIPES still lists the rain collector (no recipe lost)', RECIPES.some((r) => r.id === 'build_collector'), '');

// --- compostBinFromSave (old / corrupt saves) ----------------------------------
check('compostBinFromSave(undefined) = fresh empty bin', (() => {
  const b = compostBinFromSave(undefined);
  return b.inputs.length === 0;
})(), '');
check('compostBinFromSave keeps a valid bin', (() => {
  const b = compostBinFromSave({ inputs: [{ kind: 'food', readyMin: 10000 }, { kind: 'leaves', readyMin: 20000 }] });
  return b.inputs.length === 2 && b.inputs[0].kind === 'food' && b.inputs[1].readyMin === 20000;
})(), '');
check('compostBinFromSave drops a bad-kind input', (() => {
  const b = compostBinFromSave({ inputs: [{ kind: 'rock', readyMin: 10000 }, { kind: 'food', readyMin: 10000 }] });
  return b.inputs.length === 1 && b.inputs[0].kind === 'food';
})(), '');
check('compostBinFromSave drops a non-numeric readyMin', (() => {
  const b = compostBinFromSave({ inputs: [{ kind: 'food', readyMin: 'soon' }] });
  return b.inputs.length === 0;
})(), '');
check('compostBinFromSave trims inputs over the cap (5 kept)', (() => {
  const b = compostBinFromSave({ inputs: Array.from({ length: 8 }, (_, i) => ({ kind: 'food', readyMin: i })) });
  return b.inputs.length === 5;
})(), '');
check('compostBinFromSave(garbage) = fresh empty bin', compostBinFromSave('nonsense').inputs.length === 0 && compostBinFromSave(null).inputs.length === 0, '');

// --- save/load: compost round-trip (validateSave) ------------------------------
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
        items: [makeItem('katana')],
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
      built: [
        { x: 10, y: 10, kind: 'composter', loot: [], compost: { inputs: [{ kind: 'food', readyMin: 10000 }, { kind: 'leaves', readyMin: 20000 }] } },
        { x: 11, y: 10, kind: 'collector', loot: [], water: 12 },
      ],
      plots: [['10,10', { x: 10.5, y: 10.5, crop: 'cabbage', progress: 0.5, water: 80, dryDays: 0, dead: false, fertilized: true }]],
      generators: [],
      cars: [],
      driving: -1,
      fuelPumps: [],
      radioOn: false,
      radioMin: 0,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
      books: { read: { carpentry: 1 }, progress: {} },
      vhs: { watched: {}, progress: {} },
      exercise: {
        strain: { arms: { value: 68, atMin: 600 } },
        progress: { pushups: 0.5 },
      },
      weight: { kg: 80, kcalToday: 900, lastDay: 3 },
    },
  };
}
check('a save WITH a compost bin validates', validateSave(sampleSave()) !== null, '');
check('a save WITHOUT the compost field still validates (old save)', (() => {
  const old = sampleSave();
  delete old.run.built[0].compost;
  return validateSave(old) !== null;
})(), '');
check('a save with a bad compost kind is rejected', (() => {
  const bad = sampleSave();
  bad.run.built[0].compost.inputs[0].kind = 'rock';
  return validateSave(bad) === null;
})(), '');
check('a save with a non-numeric compost readyMin is rejected', (() => {
  const bad = sampleSave();
  bad.run.built[0].compost.inputs[0].readyMin = 'soon';
  return validateSave(bad) === null;
})(), '');
check('a save with 6 compost inputs is rejected', (() => {
  const bad = sampleSave();
  bad.run.built[0].compost.inputs = Array.from({ length: 6 }, (_, i) => ({ kind: 'food', readyMin: i }));
  return validateSave(bad) === null;
})(), '');
check('writeSave/readSave round-trips the compost bin', (() => {
  const s = sampleSave();
  writeSave(s);
  const back = readSave();
  return (
    back !== null &&
    back.run.built[0].compost?.inputs.length === 2 &&
    back.run.built[0].compost?.inputs[0].readyMin === 10000 &&
    back.run.built[0].compost?.inputs[1].kind === 'leaves' &&
    back.run.plots[0][1].fertilized === true
  );
})(), '');
check('save.ts validates the compost field (isCompostBin wired into isBuiltArray)', saveSrc.includes('isCompostBin') && saveSrc.includes('isCompostBin((b as { compost?: unknown }).compost)'), '');

// --- scene wiring (source checks) ------------------------------------------------
check('scene: imports the compost module', scene.includes("from '../compost'") && scene.includes('freshCompostBin') && scene.includes('compostStatus'), '');
check('scene: InteractKind has composter + leaves', scene.includes("| 'composter'") && scene.includes("| 'leaves'"), '');
check('scene: composter pill (take / add / state) near a bin', (() => {
  const i = scene.indexOf('GĐ52: composter bins');
  const body = scene.slice(i, i + 1500);
  return body.includes("kind: 'composter'") && body.includes('có ${st.ready} phân compost') && body.includes('bỏ ${input.name} vào ủ');
})(), '');
check('scene: leaf gathering pill near trees (beats forage at 1.5)', (() => {
  const i = scene.indexOf('GĐ52: gather dry leaves near a tree');
  const body = scene.slice(i, i + 600);
  return body.includes("kind: 'leaves'") && body.includes('dist: 1.5') && body.includes('treesNear(px, py, COMPOST.leavesRadiusM)');
})(), '');
check('scene: E on a composter runs useComposter (take > add > info)', (() => {
  const i = scene.indexOf('private useComposter');
  const body = scene.slice(i, i + 2500);
  return body.includes('takeCompost(b.compost, this.clockMin)') && body.includes('addCompostInput(b.compost, input.kind, this.clockMin)') && body.includes('compostInputChoice()');
})(), '');
check('scene: rotten food is the first compost input (freshness 0), leaves second', (() => {
  const i = scene.indexOf('private compostInputChoice');
  const body = scene.slice(i, i + 900);
  return body.includes("freshnessOf(def, it.bornMin, this.clockMin, it.fridgeMin) <= 0") && body.includes("it.defId === 'dry_leaves'");
})(), '');
check('scene: leaf gathering is a 5s timed action granting 1-2 leaves', (() => {
  const i = scene.indexOf("a.kind === 'leaves'");
  const body = scene.slice(i, i + 1200);
  return body.includes('leavesYield(Math.random)') && body.includes("makeItem('dry_leaves', this.clockMin)");
})(), '');
check('scene: plot panel offers fertilize (growing crop, has compost)', (() => {
  const i = scene.indexOf('private plotActionsFor');
  // GĐ77: window widened 2600 -> 3200 (the bone-meal alternative
  // lengthened the fertilise block) and the literal updated — the
  // ternary `? 'fertilize' : 'none'` is gone: compost is now offered
  // first in an if/else, bone meal when there is no compost.
  const body = scene.slice(i, i + 3200);
  return body.includes("act: 'fertilize',") && body.includes("countOfDef(this.inventory, 'compost')") && body.includes('lớn nhanh hơn 30%, thu hoạch +1');
})(), '');
check('scene: fertilize consumes 1 compost and marks the plot', (() => {
  const i = scene.indexOf("a.act === 'fertilize'");
  const body = scene.slice(i, i + 800);
  return body.includes("removeDefs(this.inventory, 'compost', 1)") && body.includes('p.fertilized = true');
})(), '');
check('scene: harvest passes the fertilized flag and consumes it', (() => {
  const i = scene.indexOf("a.act === 'harvest'");
  const body = scene.slice(i, i + 1400);
  return body.includes('p.fertilized === true') && body.includes('p.fertilized = false');
})(), '');
check('scene: planting / clearing resets the fertilizer', scene.includes('p.fertilized = false;') && scene.includes('a fresh crop starts unfertilized'), '');
check('scene: plot panel shows the fertilized state line', scene.includes('Đã bón phân compost: lớn nhanh hơn 30%, thu hoạch +1'), '');
check('scene: composter is built with a fresh empty bin', scene.includes("compost: a.buildKind === 'composter' ? freshCompostBin() : undefined"), '');
check('scene: collectSaveData persists the compost bin', (() => {
  const i = scene.indexOf('private collectSaveData');
  const body = scene.slice(i, i + 7000);
  return body.includes('compost: b.compost') && body.includes('inputs: b.compost.inputs.map((i) => ({ ...i }))');
})(), '');
check('scene: applySaveData restores the bin via compostBinFromSave', (() => {
  const i = scene.indexOf('private applySaveData');
  const body = scene.slice(i, i + 9000);
  return body.includes('compostBinFromSave(b.compost)');
})(), '');
check('scene: composter draws a green dot when compost is ready', scene.includes("bl.kind === 'composter'") && scene.includes('compostReadyCount(bl.compost, this.clockMin) > 0'), '');
check('scene: using compost / leaves from the inventory hints at the right place', scene.includes("inst.defId === 'compost'") && scene.includes("inst.defId === 'dry_leaves'"), '');
check('check-entry re-exports the compost module', entrySrc.includes("export * from '../src/compost';"), '');

console.log(`\n${fail === 0 ? 'ALL COMPOST CHECKS PASSED' : `${fail} COMPOST CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
