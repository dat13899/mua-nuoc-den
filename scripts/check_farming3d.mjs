// loop1-farming check (node, no browser): farm plots + deep fishing
// for the 3D game. Runtime test of the pure module
// src/renderer3d/farming3d.ts (bundled with esbuild, same pattern as
// check_map_zombies) + static wiring asserts on
// src/renderer3d/main3d.ts, src/renderer3d/loot3d.ts and README.md
// (main3d touches document/THREE/WebGL at top level, so the DOM
// wiring itself is asserted statically; the eye-check after deploy
// covers the real behaviour).
//
// What it pins (numbers mirror the old 2D design + Zomboid vanilla):
// - 4 crops, Zomboid growth days 7/10/12/14, yields 2-3/2-4/2-4/2-3;
// - growth needs water (dry soil grows 0, 3 dry days kill), watering
//   +50 capped at 100, rain +30/day keeps a plot alive but slow;
// - bite chance 35% base, +20% dawn/dusk, +3%/Survival level, cap
//   85%; cast wait shrinks with level (Lv.1 14-20s, Lv.10 6-12s);
// - digging a plot can find 1-2 worms (~50%); canDigAt refuses
//   water / indoors / road / built-on / already-plotted spots.
// Fail-on-old: FAILS on master 9f6dd75 (no farming3d.ts at all).
// Run: node scripts/check_farming3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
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
  CROPS3D, CROP_IDS_3D, SEED_TO_CROP, FARM3D,
  freshPlot3D, growthMult3D, farmingGrowthMult3D, farmingYieldBonus3D,
  tickPlotDay, advancePlots, waterPlot, growthStage3D, isMature3D,
  harvestYield3D, plotLabel3D, canDigAt3D, rollDigWorms,
  fishBiteChance3D, fishWaitSec3D, rollCatchSpecies3D,
  tryFish3D, tryFarmInteract3D, tryReelInteract3D, resolveFishing3D,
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
check('crops: 5 kinds (cabbage/carrot/potato/tomato/herbs)', CROP_IDS_3D.join() === 'cabbage,carrot,potato,tomato,herbs', CROP_IDS_3D.join());
check('crops: Zomboid growth days 7/10/12/14 + herbs 5',
  CROPS3D.cabbage.growthDays === 7 && CROPS3D.carrot.growthDays === 10 &&
  CROPS3D.potato.growthDays === 12 && CROPS3D.tomato.growthDays === 14 &&
  CROPS3D.herbs.growthDays === 5, '');
check('crops: yields 2-3/2-4/2-4/2-3 + herbs 2-3',
  CROPS3D.cabbage.yieldMin === 2 && CROPS3D.cabbage.yieldMax === 3 &&
  CROPS3D.carrot.yieldMin === 2 && CROPS3D.carrot.yieldMax === 4 &&
  CROPS3D.potato.yieldMin === 2 && CROPS3D.potato.yieldMax === 4 &&
  CROPS3D.tomato.yieldMin === 2 && CROPS3D.tomato.yieldMax === 3 &&
  CROPS3D.herbs.yieldMin === 2 && CROPS3D.herbs.yieldMax === 3, '');
check('crops: herb crop maps seed_herbs -> herbs (food id = crop id)',
  CROPS3D.herbs.seedId === 'seed_herbs' && CROPS3D.herbs.foodId === 'herbs' && SEED_TO_CROP.seed_herbs === 'herbs', '');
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
// feat-hanoifood: rau thơm chín nhanh nhất (5 ngày), thu hoạch ra
// Thảo mộc — nguyên liệu phở/bún chả/bánh mì.
{
  const p = freshPlot3D(0.5, 0.5);
  p.crop = 'herbs';
  for (let d = 0; d < 5; d++) { p.water = 100; tickPlotDay(p, false, 1); }
  check('growth: watered herbs matures in 5 days', isMature3D(p) && p.progress >= 0.999, p.progress);
  check('growth: herbs yield 2-3 (Lv.1)', harvestYield3D('herbs', () => 0, 1) === 2 && harvestYield3D('herbs', () => 0.999, 1) === 3, '');
  check('growth: herb plot label says Rau thơm', plotLabel3D(p).includes('Rau thơm'), plotLabel3D(p));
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
const farmingSrc = readFileSync('src/renderer3d/farming3d.ts', 'utf8'); // S6c2: farm/fishing entries + try*3D live here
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
  sliceBetween(farmingSrc, 'export function tryFish3D', 'export function resolveFishing3D').includes("removeItem('worm', 1)"), '');
check('wiring: tryFish no longer grants a fish instantly',
  !sliceBetween(farmingSrc, 'export function tryFish3D', 'export function resolveFishing3D').includes("addItem('fish'"), '');
check('wiring: tryFish waits (fishWaitSec3D) and resolves by bite chance (resolveFishing)',
  farmingSrc.includes('fishWaitSec3D(') && farmingSrc.includes('export function resolveFishing3D') &&
  farmingSrc.includes('fishBiteChance3D('), '');
check('wiring: registry routes farming (90) then fishing-cast (100)',
  (() => {
    const regPairs = [...farmingSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g)].map((m) => [m[1], Number(m[2])]);
    const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
    return pri('farm') === 90 && pri('fishing-cast') === 100 && farmingSrc.includes('act: (_t, ctx) => { tryFarmInteract3D(ctx); }') && farmingSrc.includes('act: (_t, ctx) => { tryFish3D(ctx); }');
  })(), '');
check('wiring: plots grow on day change (worldSim.tickFarmDays in animate, S10d)',
  main3d.includes('worldSim.tickFarmDays();'), '');
check('wiring: HUD warns when crops are ripe / thirsty',
  main3d.includes('Rau đã chín') && main3d.includes('Cây cần tưới nước'), '');
check('wiring: save stores plots + farm clock without a version bump',
  farmingSrc.includes('return { plots: h.plots(), farmLastDay: h.farmLastDay() }') && main3d.includes('v: 5,'), '');
check('wiring: load restores plots from the save',
  farmingSrc.includes('if (Array.isArray(data.plots))'), '');
check('wiring: loot can drop seeds and worms',
  loot3d.includes('seed_cabbage') && loot3d.includes("'worm'"), '');
check('wiring: README documents 3D farming/fishing',
  readme.includes('Nông trại & câu cá 3D'), '');

// --- loop3-fishing: Monte Carlo — is 0 bites in 5 casts a broken
// roll, or bad luck? (eye-check on live: night x2, dawn x1, dusk x2,
// 0 bites, 1 worm lost per cast). The pure bite function is checked
// against the design rate per hour, the eye-test mix is priced
// exactly, and the full cast is simulated WITH the game-clock drift
// (4 game-min per real second x a 14-20s Lv.1 wait) to show what the
// old resolve-time roll did to the dawn/dusk bonus.
// Fail-on-old: the two wiring asserts below FAIL on master 5826b29
// (resolveFishing rolled at the resolve hour; the prompt cache key
// had no worm count). The Monte Carlo rates PASS on old code too —
// they are the evidence the pure roll was never broken.
{
  const mc = (hour, level, seed, N = 20000) => {
    const rnd = mulberry32(seed);
    let caught = 0;
    for (let i = 0; i < N; i++) if (rnd() < fishBiteChance3D(hour, level)) caught++;
    return caught / N;
  };
  const rate = (name, got, want, tol = 0.02) =>
    check(`Monte Carlo ${name}: measured ${(100 * got).toFixed(1)}% vs design ${(100 * want).toFixed(0)}%`,
      Math.abs(got - want) < tol, `${(100 * got).toFixed(1)}%`);
  rate('night 02h Lv.1 bite rate', mc(2, 1, 701), 0.35);
  rate('dawn 06h Lv.1 bite rate', mc(6, 1, 702), 0.55);
  rate('midday 12h Lv.1 bite rate', mc(12, 1, 703), 0.35);
  rate('dusk 18h Lv.1 bite rate', mc(18, 1, 704), 0.55);
  rate('night 22h Lv.1 bite rate', mc(22, 1, 705), 0.35);
  rate('dawn 06h Lv.10 bite rate', mc(6, 10, 706), 0.82);
  // Exact price of the eye-test run at design rates (Lv.1):
  // 0.65^2 (night) x 0.45^3 (dawn/dusk) = 3.85% — unlucky (~1 in 26),
  // not impossible: the RNG was not broken.
  const p0of5 = 0.65 ** 2 * 0.45 ** 3;
  check(`eye-test mix 0/5 at design rates: P = ${(100 * p0of5).toFixed(2)}% (unlucky, not impossible)`,
    p0of5 > 0.01 && p0of5 < 0.1, `${(100 * p0of5).toFixed(2)}%`);
  // Clock-drift simulation of the OLD resolve-time roll: cast at a
  // uniform minute inside the hour, wait U[14,20]s real x 4
  // game-min/s, roll at the resolve hour. A 07:xx / 19:xx cast kept
  // the +20% bonus ~0% of the time (effective rate ~35%, not 55%).
  const driftRate = (castHour, seed, N = 20000) => {
    const rnd = mulberry32(seed);
    let caught = 0;
    for (let i = 0; i < N; i++) {
      const castMin = castHour * 60 + Math.floor(rnd() * 60);
      const resolveHour = Math.floor((castMin + (14 + rnd() * 6) * 4) / 60) % 24;
      if (rnd() < fishBiteChance3D(resolveHour, 1)) caught++;
    }
    return caught / N;
  };
  const d7 = driftRate(7, 711);
  const d19 = driftRate(19, 712);
  check(`drift (old roll): cast 07:xx kept only ~35% effective (got ${(100 * d7).toFixed(1)}%, design 55%)`,
    d7 > 0.30 && d7 < 0.40, `${(100 * d7).toFixed(1)}%`);
  check(`drift (old roll): cast 19:xx kept only ~35% effective (got ${(100 * d19).toFixed(1)}%, design 55%)`,
    d19 > 0.30 && d19 < 0.40, `${(100 * d19).toFixed(1)}%`);
  check(`drift (old roll): cast 06:xx mostly kept the bonus (got ${(100 * driftRate(6, 713)).toFixed(1)}%, design 55%)`,
    driftRate(6, 713) > 0.48 && driftRate(6, 713) < 0.56, '');
}

// --- loop3-fishing wiring ------------------------------------------------------
check('wiring: bite roll uses the CAST hour, not the resolve hour (fishing.hour)',
  sliceBetween(farmingSrc, 'export function tryFish3D', 'export function resolveFishing3D').includes('hour: Math.floor(ctx.gameMinutes / 60) % 24') &&
  sliceBetween(farmingSrc, 'export function resolveFishing3D', 'export function tryReelInteract3D').includes('const hour = f.hour;') &&
  !sliceBetween(farmingSrc, 'export function resolveFishing3D', 'export function tryReelInteract3D').includes('Math.floor(ctx.gameMinutes / 60)'), '');
check('wiring: fishing-cast prompt reads the worm count live (no stale "đã có mồi" at 0 worms)',
  // S4: farmPromptText + its cache are gone — the registry resolves
  // fresh every frame, so the prompt cannot go stale; the worm
  // count is read live in the fishing-cast entry prompt.
  !main3d.includes('farmPromptCache') && /id: 'fishing-cast', priority: 100/.test(farmingSrc)
  && farmingSrc.includes("countItem('worm') > 0 ? '🎣 [E] Câu cá (đã có mồi)' : '🎣 [E] Câu cá (cần Giun làm mồi)'"), '');
check('wiring: README still documents the bite rates (35% +20% dawn/dusk)',
  readme.includes('35% cơ bản, +20% lúc bình minh'), '');

// --- S6c2: tryFish3D / resolveFishing3D / tryFarmInteract3D with mock hosts --
// The moved [E] actions run in node against fake worlds: inventory map,
// plot list, fishing state, toast sink. No browser, no main3d.
{
  const makeFishWorld = (over = {}) => {
    const inv = new Map(over.inv ?? [['worm', 2]]);
    let fishing = over.fishing ?? null;
    const toasts = [];
    const xpCalls = [];
    const host = {
      fishing: () => fishing,
      setFishing: (f) => { fishing = f; },
      isNearWater: () => over.nearWater ?? true,
      survivalLevel: () => over.level ?? 1,
      playerPos: () => ({ x: 0, z: 0 }),
      addItem: (id, qty) => { inv.set(id, (inv.get(id) ?? 0) + qty); return true; },
      removeItem: (id, qty) => { inv.set(id, (inv.get(id) ?? 0) - qty); return true; },
      addSurvivalXp: (n) => { xpCalls.push(n); },
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      syncHud: () => {},
      persist: () => {},
      blocked: () => over.blocked ?? false,
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 360, nowMs: 1000,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      fish: host,
    };
    return { inv, toasts, xpCalls, host, ctx, get fishing() { return fishing; } };
  };
  // Cast with a worm near water: worm gone, line out with CAST hour 6.
  const f1 = makeFishWorld();
  check('S6c2 tryFish3D: casts with a worm, snapshots the cast hour',
    tryFish3D(f1.ctx) === true && (f1.inv.get('worm') ?? 0) === 1 &&
    f1.fishing !== null && f1.fishing.hour === 6 &&
    f1.toasts.some((m) => m.includes('Đã quăng cần')), '');
  // Cast again while the line is out: reels in (cancel).
  check('S6c2 tryFish3D: casting again reels the line in',
    tryFish3D(f1.ctx) === true && f1.fishing === null &&
    f1.toasts.some((m) => m.includes('Thôi câu cá')), '');
  // Not near water: toast, no worm spent.
  const f2 = makeFishWorld({ nearWater: false });
  check('S6c2 tryFish3D: not near water -> toast, no worm spent',
    tryFish3D(f2.ctx) === true && (f2.inv.get('worm') ?? 0) === 2 &&
    f2.fishing === null && f2.toasts.some((m) => m.includes('sát bờ hồ')), '');
  // No worm: toast, no cast.
  const f3 = makeFishWorld({ inv: [] });
  check('S6c2 tryFish3D: no worm -> toast, no cast',
    tryFish3D(f3.ctx) === true && f3.fishing === null &&
    f3.toasts.some((m) => m.includes('Cần Giun làm mồi')), '');
  // Blocked world: false.
  const f4 = makeFishWorld({ blocked: true });
  check('S6c2 tryFish3D: blocked world -> false',
    tryFish3D(f4.ctx) === false, '');
  // Resolve with a forced bite (rng 0): +1 fish, line cleared.
  const f5 = makeFishWorld({ fishing: { startedAt: 0, waitMs: 15000, x: 0, z: 0, hour: 6 } });
  const realRandom = Math.random;
  Math.random = () => 0;
  try { resolveFishing3D(f5.ctx); } finally { Math.random = realRandom; }
  check('S6c2 resolveFishing3D: forced bite at the cast hour -> +1 fish',
    f5.fishing === null && (f5.inv.get('fish') ?? 0) === 1 &&
    f5.toasts.some((m) => m.includes('Câu được')), '');
  // Resolve with a forced miss (rng 0.99): +5 XP, no fish.
  const f6 = makeFishWorld({ fishing: { startedAt: 0, waitMs: 15000, x: 0, z: 0, hour: 6 } });
  Math.random = () => 0.99;
  try { resolveFishing3D(f6.ctx); } finally { Math.random = realRandom; }
  check('S6c2 resolveFishing3D: forced miss -> +5 XP, no fish',
    f6.fishing === null && (f6.inv.get('fish') ?? 0) === 0 &&
    f6.xpCalls.includes(5) && f6.toasts.some((m) => m.includes('không cắn câu')), '');
  // Reel entry: only while a line is out.
  check('S6c2 tryReelInteract3D: reels in only while a line is out',
    tryReelInteract3D(f1.ctx) === false && tryReelInteract3D(f5.ctx) === false, '');
}
{
  const makeFarmWorld = (over = {}) => {
    const inv = new Map(over.inv ?? []);
    const plots = over.plots ?? [];
    const toasts = [];
    const xpCalls = [];
    const host = {
      nearestPlot: (_maxD) => plots[0] ?? null,
      digSpot: () => ({ x: 1, z: 2 }),
      isForageGround: (_x, _z) => over.forageGround ?? false,
      placeCheck: (_x, _z) => over.placeCheck ?? { ok: true, reason: '' },
      removePlot: (pl) => { const i = plots.indexOf(pl); if (i >= 0) plots.splice(i, 1); },
      addPlot: (pl) => { plots.push(pl); },
      plotChanged: () => {},
      hasTrait: (_id) => false,
      survivalLevel: () => 1,
      addItem: (id, qty) => { inv.set(id, (inv.get(id) ?? 0) + qty); return true; },
      removeItem: (id, qty) => { inv.set(id, (inv.get(id) ?? 0) - qty); return true; },
      addSurvivalXp: (n) => { xpCalls.push(n); },
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      persist: () => {},
      blocked: () => over.blocked ?? false,
      zoneSlug: () => 'pho-co',
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      farm: host,
    };
    return { inv, plots, toasts, xpCalls, host, ctx };
  };
  // Dead plot: cleared.
  const g1 = makeFarmWorld({ plots: [{ x: 0, z: 0, crop: 'cabbage', progress: 0.5, water: 50, dryDays: 0, dead: true }] });
  check('S6c2 tryFarmInteract3D: clears a dead plot',
    tryFarmInteract3D(g1.ctx) === true && g1.plots.length === 0 &&
    g1.toasts.some((m) => m.includes('Đã dọn luống cây chết')), '');
  // Empty plot + cabbage seed: plants cabbage first.
  const g2 = makeFarmWorld({ inv: [['seed_cabbage', 1]], plots: [{ x: 0, z: 0, crop: null, progress: 0, water: 50, dryDays: 0, dead: false }] });
  check('S6c2 tryFarmInteract3D: plants cabbage from the first seed in the bag',
    tryFarmInteract3D(g2.ctx) === true && g2.plots[0].crop === 'cabbage' &&
    (g2.inv.get('seed_cabbage') ?? 0) === 0 && g2.xpCalls.includes(10), '');
  // Empty plot, no seeds: toast.
  const g3 = makeFarmWorld({ plots: [{ x: 0, z: 0, crop: null, progress: 0, water: 50, dryDays: 0, dead: false }] });
  check('S6c2 tryFarmInteract3D: empty plot with no seeds -> toast',
    tryFarmInteract3D(g3.ctx) === true &&
    g3.toasts.some((m) => m.includes('Cần Hạt giống')), '');
  // Mature plot: harvests, plot resets.
  const g4 = makeFarmWorld({ plots: [{ x: 0, z: 0, crop: 'cabbage', progress: 1, water: 50, dryDays: 0, dead: false }] });
  check('S6c2 tryFarmInteract3D: harvests a mature plot and resets it',
    tryFarmInteract3D(g4.ctx) === true && (g4.inv.get('cabbage') ?? 0) >= 1 &&
    g4.plots[0].crop === null && g4.xpCalls.includes(20), '');
  // No plot on forage ground: declines (forage claims [E] instead).
  const g5 = makeFarmWorld({ forageGround: true });
  check('S6c2 tryFarmInteract3D: no plot on forage ground -> false',
    tryFarmInteract3D(g5.ctx) === false && g5.plots.length === 0, '');
  // No plot, diggable spot: digs a new plot.
  const g6 = makeFarmWorld();
  check('S6c2 tryFarmInteract3D: digs a new plot on diggable ground',
    tryFarmInteract3D(g6.ctx) === true && g6.plots.length === 1 &&
    g6.plots[0].zone === 'pho-co' && g6.xpCalls.includes(10), '');
  // Blocked world: false.
  const g7 = makeFarmWorld({ blocked: true });
  check('S6c2 tryFarmInteract3D: blocked world -> false',
    tryFarmInteract3D(g7.ctx) === false, '');
}

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
