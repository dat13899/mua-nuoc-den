import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ46 — Erosion self-check (node, no browser): bundles the pure
// modules via check-entry.ts and asserts the erosion system: the
// stage table by day survived, monotone stage growth, stage-gated
// visibility of cracks/grime (40% -> 100%, deterministic, subset
// grows only), weeds anchored at crack/grime spots (none at stage 0,
// all anchors at stage 4, radius grows), the forage bonus (+4% per
// stage, cap +16%, total success clamped to 0.95), save/load
// round-trip (old saves without the field still load), and the
// MapScene wiring (stage-filtered ground layer, weeds draw, forage
// bonus, save/restore).
//
// Run: node scripts/check_erosion.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'erosion-bundle.mjs');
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
function check(name, ok, detail = '') {
  total++;
  if (!ok) {
    fail++;
    console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// Fail-on-old: on master before GĐ46 the erosion module does not exist,
// so every export below is undefined — fail loudly instead of crashing.
if (typeof M.erosionStage !== 'function' || typeof M.erosionWeeds !== 'function') {
  console.log('FAIL erosion module missing (exports not found in bundle)');
  console.log(`\nSOME CHECKS FAILED (1/${total + 1} asserts)`);
  process.exit(1);
}

const {
  EROSION_MAX_STAGE,
  EROSION_STAGE_FIRST_DAY,
  EROSION_CRACK_FRAC,
  EROSION_GRIME_FRAC,
  EROSION_WEED_FRAC,
  erosionStage,
  erosionDetailFrac,
  erosionDetailVisible,
  visibleSurfaceDetails,
  erosionWeeds,
  forageBonus,
  drawErosionWeeds,
  forageRoll,
  scatterSurfaceDetails,
  validateSave,
  SAVE_VERSION,
  makeItem,
} = M;

// --- stage table ------------------------------------------------------------
check('stage 0: days 1..30 (erosion starts ~day 31, vanilla PZ)', erosionStage(1) === 0 && erosionStage(30) === 0, `d1=${erosionStage(1)} d30=${erosionStage(30)}`);
check('stage boundaries: 31/61/121/241 are the first days of stages 1..4',
  erosionStage(31) === 1 && erosionStage(60) === 1 &&
  erosionStage(61) === 2 && erosionStage(120) === 2 &&
  erosionStage(121) === 3 && erosionStage(240) === 3 &&
  erosionStage(241) === 4 && erosionStage(365) === 4 && erosionStage(1000) === 4,
  `d31=${erosionStage(31)} d61=${erosionStage(61)} d121=${erosionStage(121)} d241=${erosionStage(241)}`);
check('stage table matches EROSION_STAGE_FIRST_DAY', JSON.stringify(EROSION_STAGE_FIRST_DAY) === JSON.stringify([31, 61, 121, 241]), '');
check('max stage is 4', EROSION_MAX_STAGE === 4, '');
check('invalid days clamp to stage 0', erosionStage(0) === 0 && erosionStage(-5) === 0 && erosionStage(NaN) === 0, '');
check('stage never decreases over days 1..400', (() => {
  let prev = -1;
  for (let d = 1; d <= 400; d++) {
    const s = erosionStage(d);
    if (s < prev) return false;
    prev = s;
  }
  return true;
})(), '');

// --- visibility fractions ----------------------------------------------------
check('crack frac: 0.40 at stage 0, 1.00 at stage 4', EROSION_CRACK_FRAC[0] === 0.4 && EROSION_CRACK_FRAC[4] === 1.0, '');
check('grime frac: 0.40 at stage 0, 1.00 at stage 4', EROSION_GRIME_FRAC[0] === 0.4 && EROSION_GRIME_FRAC[4] === 1.0, '');
check('crack/grime fracs are monotone non-decreasing per stage', (() => {
  for (const f of [EROSION_CRACK_FRAC, EROSION_GRIME_FRAC]) {
    for (let s = 1; s <= 4; s++) if (f[s] < f[s - 1]) return false;
  }
  return true;
})(), '');
check('litter/puddle/pole/laundry/ac/sign always visible (frac 1)', ['litter', 'puddle', 'pole', 'laundry', 'ac', 'sign'].every((k) => erosionDetailFrac(k, 0) === 1 && erosionDetailFrac(k, 4) === 1), '');
check('weed frac: 0 at stage 0, 1.00 at stage 4', EROSION_WEED_FRAC[0] === 0 && EROSION_WEED_FRAC[4] === 1.0, '');

// --- stage-gated visibility on the real map -----------------------------------
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const details = scatterSurfaceDetails(map);
const cracks = details.filter((d) => d.kind === 'crack');
const grime = details.filter((d) => d.kind === 'grime');
const litter = details.filter((d) => d.kind === 'litter');
const puddles = details.filter((d) => d.kind === 'puddle');
check('real map has cracks + grime to gate', cracks.length > 50 && grime.length > 50, `cracks=${cracks.length} grime=${grime.length}`);
const vis = (stage) => visibleSurfaceDetails(details, stage);
const v0 = vis(0);
const v2 = vis(2);
const v4 = vis(4);
const count = (list, kind) => list.filter((d) => d.kind === kind).length;
check('visible cracks grow with stage (0 < 2 < 4)', count(v0, 'crack') < count(v2, 'crack') && count(v2, 'crack') < count(v4, 'crack'), `${count(v0, 'crack')} < ${count(v2, 'crack')} < ${count(v4, 'crack')}`);
check('visible grime grows with stage (0 < 2 < 4)', count(v0, 'grime') < count(v2, 'grime') && count(v2, 'grime') < count(v4, 'grime'), `${count(v0, 'grime')} < ${count(v2, 'grime')} < ${count(v4, 'grime')}`);
check('stage 4 shows ALL cracks + grime', count(v4, 'crack') === cracks.length && count(v4, 'grime') === grime.length, '');
check('stage-0 visible set is a subset of the stage-4 set (grows only, never flickers)', v0.every((d) => v4.includes(d)), '');
check('litter/puddle counts are identical at every stage (not erosion-gated)', count(v0, 'litter') === count(v4, 'litter') && count(v0, 'litter') === litter.length && count(v0, 'puddle') === count(v4, 'puddle') && count(v0, 'puddle') === puddles.length, '');
check('visibility is deterministic (same input -> same list)', (() => {
  const a = vis(2);
  const b = vis(2);
  return a.length === b.length && a.every((d, i) => d === b[i]);
})(), '');
check('filter returns a new list (does not mutate the scatter)', vis(0) !== details && details.length === cracks.length + grime.length + litter.length + puddles.length + details.filter((d) => ['pole', 'laundry', 'ac', 'sign'].includes(d.kind)).length, '');
check('erosionDetailVisible agrees with the list filter', cracks.every((d) => erosionDetailVisible(d, 4)) && v0.filter((d) => d.kind === 'crack').every((d) => erosionDetailVisible(d, 0)), '');

// --- weeds --------------------------------------------------------------------
const w0 = erosionWeeds(details, 0);
const w1 = erosionWeeds(details, 1);
const w2 = erosionWeeds(details, 2);
const w3 = erosionWeeds(details, 3);
const w4 = erosionWeeds(details, 4);
check('stage 0 has no weeds', w0.length === 0, '');
check('weed counts grow with stage (1 < 2 < 3 < 4)', w1.length < w2.length && w2.length < w3.length && w3.length < w4.length, `${w1.length} < ${w2.length} < ${w3.length} < ${w4.length}`);
check('stage 4 weeds cover every crack+grime anchor', w4.length === cracks.length + grime.length, `${w4.length} vs ${cracks.length + grime.length}`);
check('every weed sits exactly on a crack/grime anchor', (() => {
  const anchors = new Set([...cracks, ...grime].map((d) => `${d.x},${d.y}`));
  return w4.every((w) => anchors.has(`${w.x},${w.y}`));
})(), '');
check('weed radius grows with stage', w1.length > 0 && w4.length > 0 && w1[0].r < w4[0].r, `r1=${w1[0]?.r} r4=${w4[0]?.r}`);
check('weed radius is uniform within a stage', w2.every((w) => w.r === w2[0].r), '');
check('weeds are deterministic', (() => {
  const a = erosionWeeds(details, 3);
  const b = erosionWeeds(details, 3);
  return a.length === b.length && a.every((w, i) => w.x === b[i].x && w.y === b[i].y);
})(), '');

// --- weed drawing (recording mock) --------------------------------------------
function mockGraphics() {
  const calls = [];
  return {
    calls,
    fillStyle(c, a) { this._c = c; this._a = a; },
    fillEllipse(x, y, w, h) { calls.push({ op: 'ellipse', x, y, w, h, color: this._c, alpha: this._a }); },
    lineStyle() {},
    fillCircle() {},
    fillPoints() {},
    lineBetween() {},
  };
}
check('drawErosionWeeds draws 2 ellipses per in-view tuft', (() => {
  const g = mockGraphics();
  drawErosionWeeds(g, [{ x: 0, y: 0, r: 0.3 }], { minX: -10, maxX: 10, minY: -10, maxY: 10 });
  return g.calls.length === 2 && g.calls.every((c) => c.op === 'ellipse');
})(), '');
check('drawErosionWeeds culls tufts outside the view', (() => {
  const g = mockGraphics();
  drawErosionWeeds(g, [{ x: 500, y: 500, r: 0.3 }], { minX: -10, maxX: 10, minY: -10, maxY: 10 });
  return g.calls.length === 0;
})(), '');
check('drawErosionWeeds does not crash on an empty list', (() => {
  const g = mockGraphics();
  drawErosionWeeds(g, [], { minX: -10, maxX: 10, minY: -10, maxY: 10 });
  return g.calls.length === 0;
})(), '');

// --- forage bonus ---------------------------------------------------------------
check('forage bonus: +0.04/stage, cap +0.16', forageBonus(0) === 0 && forageBonus(1) === 0.04 && forageBonus(2) === 0.08 && forageBonus(4) === 0.16 && forageBonus(99) === 0.16, `b1=${forageBonus(1)} b4=${forageBonus(4)} b99=${forageBonus(99)}`);
check('forage success is clamped to 0.95 (keen + stage 4 cannot be certain)', (() => {
  // controlled rng: 0.94 succeeds only if success >= 0.95 (clamped),
  // 0.96 fails; without any bonus 0.94 fails (success 0.8).
  const r94 = () => 0.94;
  const r96 = () => 0.96;
  return forageRoll(r94, 0.1, 0.16) !== null && forageRoll(r96, 0.1, 0.16) === null && forageRoll(r94, 0, 0) === null;
})(), '');
check('erosion bonus alone improves foraging (0.85 roll)', (() => {
  const r85 = () => 0.85;
  return forageRoll(r85, 0, 0.16) !== null && forageRoll(r85, 0, 0) === null;
})(), '');
check('forageRoll without a bonus is unchanged (0.79 succeeds, 0.85 fails)', (() => {
  return forageRoll(() => 0.79, 0, 0) !== null && forageRoll(() => 0.85, 0, 0) === null;
})(), '');

// --- save/load -------------------------------------------------------------------
// Minimal valid save (same shape collectSaveData emits; see check_vhs).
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
    },
  };
}
check('a save WITH erosionStage validates', validateSave({ ...sampleSave(), run: { ...sampleSave().run, erosionStage: 2 } }) !== null, '');
check('a save WITHOUT erosionStage still validates (old save)', validateSave(sampleSave()) !== null, '');
check('a save with erosionStage 5 is rejected', (() => {
  const bad = sampleSave();
  bad.run.erosionStage = 5;
  return validateSave(bad) === null;
})(), '');
check('a save with erosionStage -1 is rejected', (() => {
  const bad = sampleSave();
  bad.run.erosionStage = -1;
  return validateSave(bad) === null;
})(), '');
check('a save with a non-numeric erosionStage is rejected', (() => {
  const bad = sampleSave();
  bad.run.erosionStage = 'heavy';
  return validateSave(bad) === null;
})(), '');

// --- scene wiring (source-text checks, like check_vhs) ---------------------------
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const foodSrc = readFileSync('src/food.ts', 'utf8');
check('scene: imports the erosion module', scene.includes("from '../erosion'") && scene.includes('erosionStage'), '');
check('scene: rebuildErosion() exists and derives the stage from the day', scene.includes('private rebuildErosion') && scene.includes('erosionStage(clockParts(this.clockMin).day)'), '');
check('scene: tickClock rebuilds erosion when the stage changes', scene.includes('if (erosionStage(clockParts(this.clockMin).day) !== this.erosionStage) this.rebuildErosion();'), '');
check('scene: create() builds the erosion layer after scattering the surface', (() => {
  const i = scene.indexOf('this.surface = scatterSurfaceDetails(this.map);');
  const j = scene.indexOf('this.rebuildErosion();', i);
  return i !== -1 && j !== -1 && j - i < 400;
})(), '');
check('scene: ground draw uses the stage-filtered list + draws weeds', scene.includes('drawSurfaceDetails(g, this.erosionSurface,') && scene.includes('drawErosionWeeds(g, this.erosionWeeds,'), '');
check('scene: raised layer still uses the full list (poles/laundry/AC/signs are not erosion-gated)', scene.includes('for (const d of this.surface)') && scene.includes("if (d.kind !== 'pole' && d.kind !== 'laundry' && d.kind !== 'ac' && d.kind !== 'sign') continue;"), '');
check('scene: forage rolls pass the erosion bonus (both rolls)', (scene.match(/forageRoll\(Math\.random, findBonus, forageBonus\(this\.erosionStage\)\)/g) || []).length === 2, '');
check('scene: collectSaveData persists erosionStage', scene.includes('erosionStage: this.erosionStage,'), '');
check('scene: applySaveData restores erosionStage, defaulting to the stage by day', scene.includes('r.erosionStage') && scene.includes('Math.max(0, Math.min(EROSION_MAX_STAGE, Math.floor(r.erosionStage)))'), '');
check('save.ts: RunSave declares optional erosionStage', saveSrc.includes('erosionStage?: number'), '');
check('save.ts: validateSave guards the optional erosionStage', saveSrc.includes('r.erosionStage !== undefined'), '');
check('food.ts: forageRoll takes an erosion bonus and clamps success to 0.95', foodSrc.includes('erosionBonus = 0') && foodSrc.includes('Math.min(0.95, 0.8 + findBonus + erosionBonus)'), '');

console.log(fail === 0 ? `\nALL EROSION CHECKS PASSED (${total} asserts)` : `\nSOME CHECKS FAILED (${fail}/${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
