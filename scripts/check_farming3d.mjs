// loop1-farming check (node, no browser): farm plots + deep fishing
// for the 3D game. Runtime test of the pure module
// src/renderer3d/farming3d.ts (bundled with esbuild, same pattern as
// check_map_zombies) + static wiring asserts on
// src/renderer3d/main3d.ts, src/renderer3d/loot3d.ts and README.md
// (main3d touches document/THREE/WebGL at top level, so the DOM
// wiring itself is asserted statically; the eye-check after deploy
// covers the real behaviour).
//
// What it pins (numbers mirror 2D src/food.ts / src/fishing.ts):
// - 4 crops, Zomboid growth days 7/10/12/14, yields 2-3/2-4/2-4/2-3;
// - growth needs water (dry soil grows 0, 3 dry days kill), watering
//   +50 capped at 100, rain +30/day keeps a plot alive but slow;
// - bite chance 35% base, +20% dawn/dusk, +3%/Survival level, cap
//   85%; cast wait shrinks with level (Lv.1 14-20s, Lv.10 6-12s);
// - digging a plot can find 1-2 worms (~50%); canDigAt refuses
//   water / indoors / road / built-on / already-plotted spots.
// Fail-on-old: FAILS on master 9f6dd75 (no farming3d.ts at all).
// Run: node scripts/check_farming3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

// --- bundle the pure module (fail-on-old: missing on master 9f6dd75) ---
const out = join(tmpdir(), 'check-farming3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-farming3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: farming3d module missing/unbundlable (old code has no farming): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.tickPlotDay !== 'function' || typeof M.fishBiteChance3D !== 'function') {
  console.log('FAIL: farming3d exports missing (tickPlotDay / fishBiteChance3D)');
  process.exit(1);
}
const {
  CROPS3D, CROP_IDS_3D, FARM3D,
  freshPlot3D, growthMult3D, farmingGrowthMult3D, farmingYieldBonus3D,
  tickPlotDay, advancePlots, waterPlot, growthStage3D, isMature3D,
  harvestYield3D, plotLabel3D, canDigAt3D, rollDigWorms,
  fishBiteChance3D, fishWaitSec3D, rollCatchSpecies3D,
} = M;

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

// --- crops: same table as 2D food.ts ---------------------------------------
check('crops: 4 kinds (cabbage/carrot/potato/tomato)', CROP_IDS_3D.join() === 'cabbage,carrot,potato,tomato', CROP_IDS_3D.join());
check('crops: Zomboid growth days 7/10/12/14',
  CROPS3D.cabbage.growthDays === 7 && CROPS3D.carrot.growthDays === 10 &&
  CROPS3D.potato.growthDays === 12 && CROPS3D.tomato.growthDays === 14, '');
check('crops: yields 2-3/2-4/2-4/2-3',
  CROPS3D.cabbage.yieldMin === 2 && CROPS3D.cabbage.yieldMax === 3 &&
  CROPS3D.carrot.yieldMin === 2 && CROPS3D.carrot.yieldMax === 4 &&
  CROPS3D.potato.yieldMin === 2 && CROPS3D.potato.yieldMax === 4 &&
  CROPS3D.tomato.yieldMin === 2 && CROPS3D.tomato.yieldMax === 3, '');
check('crops: seed ids seed_<crop>, food id = crop id',
  CROP_IDS_3D.every((c) => CROPS3D[c].seedId === `seed_${c}` && CROPS3D[c].foodId === c), '');

// --- growth needs water ------------------------------------------------------
check('growthMult: 100/50 -> 1, 49/25 -> 0.7, 24/1 -> 0.3, 0 -> 0',
  growthMult3D(100) === 1 && growthMult3D(50) === 1 && growthMult3D(49) === 0.7 &&
  growthMult3D(25) === 0.7 && growthMult3D(24) === 0.3 && growthMult3D(1) === 0.3 &&
  growthMult3D(0) === 0, '');
check('farmingGrowthMult3D: Lv.1 -> 1, Lv.4 -> 1.21 (+7%/level above 1)',
  approx(farmingGrowthMult3D(1), 1) && approx(farmingGrowthMult3D(4), 1.21), farmingGrowthMult3D(4));
check('farmingYieldBonus3D: Lv.1/3 -> 0, Lv.4 -> +1, Lv.10 -> +3',
  farmingYieldBonus3D(1) === 0 && farmingYieldBonus3D(3) === 0 &&
  farmingYieldBonus3D(4) === 1 && farmingYieldBonus3D(10) === 3, '');

// Watered cabbage matures in exactly its 7 days (water topped to 100
// each morning, Lv.1: 1/7 per day at full water).
{
  const p = freshPlot3D(0.5, 0.5);
  p.crop = 'cabbage';
  for (let d = 0; d < 7; d++) { p.water = 100; tickPlotDay(p, false, 1); }
  check('growth: watered cabbage matures in 7 days', isMature3D(p) && p.progress >= 0.999, p.progress);
  check('growth: stage of a mature plot is 4', growthStage3D(p) === 4, growthStage3D(p));
}
// Dry soil: no growth at all, dead after 3 dry days.
{
  const p = freshPlot3D(0.5, 0.5);
  p.crop = 'carrot'; p.water = 0;
  tickPlotDay(p, false, 1);
  check('dry: 1 dry day, no growth, not dead yet', p.progress === 0 && p.dryDays === 1 && !p.dead, `${p.progress}/${p.dryDays}`);
  tickPlotDay(p, false, 1);
  tickPlotDay(p, false, 1);
  check('dry: dead after 3 consecutive dry days', p.dead === true && p.dryDays === 3, `${p.dead}/${p.dryDays}`);
}
// Half-wet soil grows slowly: water 30, no rain -> day 1 drains to
// 10 (0.3x), day 2 hits 0 (dry day 1).
{
  const p = freshPlot3D(0.5, 0.5);
  p.crop = 'cabbage'; p.water = 30;
  tickPlotDay(p, false, 1);
  check('water 30: day 1 drains to 10, grows 0.3x', p.water === 10 && approx(p.progress, 0.3 / 7), `${p.water}/${p.progress}`);
  tickPlotDay(p, false, 1);
  check('water 30: day 2 hits 0, counts a dry day', p.water === 0 && p.dryDays === 1, `${p.water}/${p.dryDays}`);
}
// Rain waters partly: dry plot + rain -> +30-20 = 10, grows; rain
// alone over 3 days never lets a watered plot go dry.
{
  const p = freshPlot3D(0.5, 0.5);
  p.crop = 'cabbage'; p.water = 0;
  tickPlotDay(p, true, 1);
  check('rain: dry plot gains 10 water (+30 rain, -20 drain)', p.water === 10 && p.dryDays === 0, `${p.water}/${p.dryDays}`);
  const q = freshPlot3D(1.5, 0.5);
  q.crop = 'cabbage'; q.water = 30;
  for (let d = 0; d < 3; d++) tickPlotDay(q, true, 1);
  check('rain: 3 rainy days never dry out (30 -> 60)', q.water === 60 && q.dryDays === 0 && !q.dead, `${q.water}/${q.dryDays}`);
}
// advancePlots: multi-day jump (debug set-day) = repeated daily ticks.
{
  const a = freshPlot3D(0.5, 0.5); a.crop = 'cabbage'; a.water = 100;
  const b = freshPlot3D(2.5, 0.5); b.crop = 'cabbage'; b.water = 100;
  for (let d = 0; d < 3; d++) tickPlotDay(a, false, 1);
  advancePlots([b], 3, false, 1);
  check('advancePlots(3 days) == 3x tickPlotDay', approx(a.progress, b.progress) && a.water === b.water, `${a.progress}/${b.progress}`);
  check('advancePlots(0/-2 days) is a no-op', (() => { const c = freshPlot3D(0.5, 0.5); c.crop = 'cabbage'; advancePlots([c], 0, false, 1); advancePlots([c], -2, false, 1); return c.progress === 0; })(), '');
}
// Watering: +50, capped at 100.
{
  const p = freshPlot3D(0.5, 0.5); p.water = 30;
  check('waterPlot: 30 -> 80', waterPlot(p) === 80, waterPlot(p));
  p.water = 80;
  check('waterPlot: 80 -> 100 (capped)', waterPlot(p) === 100, '');
}
// Stages + labels + harvest yield.
check('growthStage3D: 0 -> 0, 0.2 -> 1, 0.99 -> 4, 1 -> 4',
  growthStage3D({ progress: 0 }) === 0 && growthStage3D({ progress: 0.2 }) === 1 &&
  growthStage3D({ progress: 0.99 }) === 4 && growthStage3D({ progress: 1 }) === 4, '');
check('harvestYield3D: Lv.1 cabbage rng 0 -> 2, rng ~1 -> 3',
  harvestYield3D('cabbage', () => 0, 1) === 2 && harvestYield3D('cabbage', () => 0.999, 1) === 3, '');
check('harvestYield3D: Lv.10 cabbage rng 0 -> 5 (+3 level bonus)',
  harvestYield3D('cabbage', () => 0, 10) === 5, harvestYield3D('cabbage', () => 0, 10));
{
  const dead = { crop: 'cabbage', progress: 0.5, water: 0, dryDays: 3, dead: true };
  const empty = freshPlot3D(0.5, 0.5);
  const ripe = { crop: 'tomato', progress: 1, water: 40, dryDays: 0, dead: false };
  check('plotLabel3D: dead / empty / ripe wordings',
    plotLabel3D(dead).includes('đã chết') && plotLabel3D(empty).includes('trống') &&
    plotLabel3D(ripe).includes('đã chín'), plotLabel3D(ripe));
}

// --- canDigAt ------------------------------------------------------------------
const grassWorld = {
  isWater: () => false,
  isInsideBuilding: () => false,
  roadEdgeDist: () => 5,
  builtNear: () => false,
  plotNear: () => false,
  inBounds: () => true,
};
check('canDigAt: grass near a house is OK', canDigAt3D(10.5, 10.5, grassWorld).ok, '');
check('canDigAt: refuses water', !canDigAt3D(10.5, 10.5, { ...grassWorld, isWater: () => true }).ok, '');
check('canDigAt: refuses indoors', !canDigAt3D(10.5, 10.5, { ...grassWorld, isInsideBuilding: () => true }).ok, '');
check('canDigAt: refuses on the road (edge dist 0)', !canDigAt3D(10.5, 10.5, { ...grassWorld, roadEdgeDist: () => 0 }).ok, '');
check('canDigAt: refuses next to a built wall', !canDigAt3D(10.5, 10.5, { ...grassWorld, builtNear: () => true }).ok, '');
check('canDigAt: refuses on top of another plot', !canDigAt3D(10.5, 10.5, { ...grassWorld, plotNear: () => true }).ok, '');
check('canDigAt: refuses out of bounds', !canDigAt3D(10.5, 10.5, { ...grassWorld, inBounds: () => false }).ok, '');

// --- digging for worms ---------------------------------------------------------
check('rollDigWorms: rng 0.6 -> 0 worms', rollDigWorms(() => 0.6) === 0, '');
check('rollDigWorms: rng 0.1 then 0.1 -> 2 worms', (() => { const seq = [0.1, 0.1]; let i = 0; return rollDigWorms(() => seq[i++]); })() === 2, '');
check('rollDigWorms: rng 0.1 then 0.9 -> 1 worm', (() => { const seq = [0.1, 0.9]; let i = 0; return rollDigWorms(() => seq[i++]); })() === 1, '');
{
  const rnd = mulberry32(20261208);
  let found = 0;
  const N = 10000;
  for (let i = 0; i < N; i++) if (rollDigWorms(rnd) > 0) found++;
  check(`rollDigWorms: ~50% of digs find worms (got ${(100 * found / N).toFixed(1)}%)`,
    found / N > 0.45 && found / N < 0.55, `${(100 * found / N).toFixed(1)}%`);
}

// --- deep fishing --------------------------------------------------------------
check('fishBiteChance3D: Lv.1 midday 35%', approx(fishBiteChance3D(12, 1), 0.35), fishBiteChance3D(12, 1));
check('fishBiteChance3D: Lv.1 dawn 55% (+20%)', approx(fishBiteChance3D(6, 1), 0.55), fishBiteChance3D(6, 1));
check('fishBiteChance3D: Lv.1 dusk 55%', approx(fishBiteChance3D(18, 1), 0.55), fishBiteChance3D(18, 1));
check('fishBiteChance3D: Lv.10 dawn 82% (0.35+0.2+0.27)', approx(fishBiteChance3D(6, 10), 0.82), fishBiteChance3D(6, 10));
check('fishBiteChance3D: rises with Survival level', fishBiteChance3D(12, 10) > fishBiteChance3D(12, 1), '');
check('fishBiteChance3D: capped at 85% (Lv.20 dawn)', fishBiteChance3D(6, 20) === 0.85, fishBiteChance3D(6, 20));
check('fishWaitSec3D: Lv.1 waits 14-20s, Lv.10 waits 6-12s',
  fishWaitSec3D(1, () => 0) === 14 && approx(fishWaitSec3D(1, () => 0.999), 19.994, 0.01) &&
  fishWaitSec3D(10, () => 0) === 6 && approx(fishWaitSec3D(10, () => 0.999), 11.994, 0.01), '');
check('fishWaitSec3D: higher level waits less', fishWaitSec3D(1, () => 0) > fishWaitSec3D(5, () => 0) && fishWaitSec3D(5, () => 0) > fishWaitSec3D(10, () => 0), '');
check('rollCatchSpecies3D: Lv.1 rng 0.1 -> Ca ro, 0.9 -> Ca diec',
  rollCatchSpecies3D(1, () => 0.1) === 'Cá rô' && rollCatchSpecies3D(1, () => 0.9) === 'Cá diếc', '');
check('rollCatchSpecies3D: Lv.4 rng 0.1 -> Ca tre (needs Lv.4+)',
  rollCatchSpecies3D(4, () => 0.1) === 'Cá trê' && rollCatchSpecies3D(3, () => 0.1) !== 'Cá trê', '');
check('rollCatchSpecies3D: Lv.2 rng 0.3 -> Ca chep (needs Lv.2+)',
  rollCatchSpecies3D(2, () => 0.3) === 'Cá chép' && rollCatchSpecies3D(1, () => 0.3) !== 'Cá chép', '');

// --- wiring in the live game ---------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const loot3d = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

check('wiring: main3d imports farming3d', main3d.includes("from './farming3d'"), '');
check('wiring: catalog has 4 seeds + worm + 4 veg',
  ['seed_cabbage', 'seed_carrot', 'seed_potato', 'seed_tomato', 'worm', 'cabbage', 'carrot', 'potato', 'tomato']
    .every((id) => main3d.includes(`id: '${id}'`)), '');
check('wiring: tryFish consumes a worm at the cast',
  sliceBetween(main3d, 'function tryFish()', 'function resolveFishing()').includes("removeItem('worm', 1)"), '');
check('wiring: tryFish no longer grants a fish instantly',
  !sliceBetween(main3d, 'function tryFish()', 'function resolveFishing()').includes("addItem('fish'"), '');
check('wiring: tryFish waits (fishWaitSec3D) and resolves by bite chance (resolveFishing)',
  main3d.includes('fishWaitSec3D(') && main3d.includes('function resolveFishing()') &&
  main3d.includes('fishBiteChance3D('), '');
check('wiring: tryInteractE routes to farming then fishing',
  main3d.includes('if (tryFarmInteract()) return;') && main3d.includes('tryFish();'), '');
check('wiring: plots grow on day change (tickFarmDays in animate)',
  main3d.includes('tickFarmDays();'), '');
check('wiring: HUD warns when crops are ripe / thirsty',
  main3d.includes('Rau đã chín') && main3d.includes('Cây cần tưới nước'), '');
check('wiring: save stores plots + farm clock without a version bump',
  main3d.includes('plots: farmPlots') && main3d.includes('farmLastDay') && main3d.includes('v: 5'), '');
check('wiring: load restores plots from the save',
  main3d.includes('Array.isArray(restore.plots)'), '');
check('wiring: loot can drop seeds and worms',
  loot3d.includes('seed_cabbage') && loot3d.includes("'worm'"), '');
check('wiring: README documents 3D farming/fishing',
  readme.includes('Nông trại & câu cá 3D'), '');

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
