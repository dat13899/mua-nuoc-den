import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ15 traits self-check (node, no browser): bundles the pure modules
// with esbuild and asserts the 9 new traits (points, opposites,
// TraitEffects) plus every real hook: thick/thin skin wound rolls,
// Fast Healer rate, forage find bonus, cold resist, groan range, and
// the CreationScene two-column layout fits an 881px screen.
// Run: node scripts/check_traits.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'traits-bundle.mjs');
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  TRAITS, TRAIT_OPPOSITES, traitById, pointsOf, traitsValid, toggleTrait,
  traitEffects,
  MED, rollHitWound, healRatePerHour, tickMedical, freshMedical,
  forageRoll, bodyTempTarget,
} = M;

/** rng returning the given values in order (then repeating the last). */
const seqRng = (values) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};

// --- the 9 new traits ----------------------------------------------------------
// GĐ56: +1 bad trait (Smoker) → 22 traits total: 11 good + 11 bad
// GĐ59: +3 bad traits (Underweight / Overweight / Obese) → 25 traits
// total: 11 good + 14 bad
check('25 traits total: 11 good + 14 bad (was 22: 11 + 11; GĐ59 added the weight trio)',
  TRAITS.length === 25 &&
  TRAITS.filter((t) => t.kind === 'good').length === 11 &&
  TRAITS.filter((t) => t.kind === 'bad').length === 14, TRAITS.length);
check('new good costs (Zomboid: Keen Eyesight -2, Keen Hearing -6, Fast Healer -6, Graceful -4; Thick Skinned -8 clamped to -6)',
  traitById('keenEyesight').cost === -2 && traitById('keenHearing').cost === -6 &&
  traitById('thickSkinned').cost === -6 && traitById('fastHealer').cost === -6 &&
  traitById('graceful').cost === -4, '');
check('new bad costs (Short Sighted +2, Prone to Illness +4; Thin Skinned +8 and Deaf +12 clamped to +6)',
  traitById('poorEyesight').cost === 2 && traitById('sickly').cost === 4 &&
  traitById('thinSkinned').cost === 6 && traitById('deaf').cost === 6, '');
check('opposites: 9 pairs + Smoker/Athletic one-way (19 entries), toggleTrait drops the opposite both ways',
  Object.keys(TRAIT_OPPOSITES).length === 19 &&
  TRAIT_OPPOSITES.keenEyesight === 'poorEyesight' && TRAIT_OPPOSITES.poorEyesight === 'keenEyesight' &&
  TRAIT_OPPOSITES.keenHearing === 'deaf' && TRAIT_OPPOSITES.deaf === 'keenHearing' &&
  TRAIT_OPPOSITES.thickSkinned === 'thinSkinned' && TRAIT_OPPOSITES.thinSkinned === 'thickSkinned' &&
  TRAIT_OPPOSITES.outdoorsman === 'sickly' && TRAIT_OPPOSITES.sickly === 'outdoorsman' &&
  // GĐ56: Smoker is mutually exclusive with Athletic (B42), declared
  // one-way — the toggleTrait reverse lookup makes both directions drop
  TRAIT_OPPOSITES.smoker === 'athletic' &&
  JSON.stringify(toggleTrait(['athletic'], 'smoker')) === JSON.stringify(['smoker']) &&
  JSON.stringify(toggleTrait(['smoker'], 'athletic')) === JSON.stringify(['athletic']) &&
  JSON.stringify(toggleTrait(['keenHearing'], 'deaf')) === JSON.stringify(['deaf']) &&
  JSON.stringify(toggleTrait(['sickly'], 'outdoorsman')) === JSON.stringify(['outdoorsman']), '');
check('points: Keen Hearing needs a +6 bad trait to balance (Deaf / Weak / Unfit)',
  !traitsValid(['keenHearing']) && traitsValid(['keenHearing', 'deaf']) &&
  traitsValid(['keenHearing', 'weak']) && pointsOf(['thickSkinned', 'thinSkinned']) === 0, '');

// --- TraitEffects: new fields ---------------------------------------------------
check('Graceful: moveNoiseMult 0.75 (zombie hear distance / 0.75); default 1',
  approx(traitEffects(['graceful']).moveNoiseMult, 0.75) &&
  approx(traitEffects([]).moveNoiseMult, 1), '');
check('Fast Healer: healMult 1.3; default 1',
  approx(traitEffects(['fastHealer']).healMult, 1.3) &&
  approx(traitEffects([]).healMult, 1), '');
check('Outdoorsman coldResist +1.5, Prone to Illness -1.5, default 0',
  approx(traitEffects(['outdoorsman']).coldResist, 1.5) &&
  approx(traitEffects(['sickly']).coldResist, -1.5) &&
  approx(traitEffects([]).coldResist, 0), '');
check('Keen Eyesight forageFindBonus +0.10, Short Sighted -0.10, default 0',
  approx(traitEffects(['keenEyesight']).forageFindBonus, 0.1) &&
  approx(traitEffects(['poorEyesight']).forageFindBonus, -0.1) &&
  approx(traitEffects([]).forageFindBonus, 0), '');
check('Keen Hearing groanRange 35m (was 25); default 25; Deaf is a has() flag',
  traitEffects(['keenHearing']).groanRange === 35 &&
  traitEffects([]).groanRange === 25 &&
  traitEffects(['deaf']).has('deaf') && !traitEffects([]).has('deaf'), '');
check('skin: thick / thin / normal (opposites can never both be set)',
  traitEffects(['thickSkinned']).skin === 'thick' &&
  traitEffects(['thinSkinned']).skin === 'thin' &&
  traitEffects([]).skin === 'normal', '');

// --- thick / thin skin: wound rolls (deterministic sequences) -------------------
// seq: part 0.1 (torso), fracture 0.9 (no), noWound 0.9 (wound), type 0.7
// (shambler laceration), shift 0.1 (shifts one step)
check('skin shifts the wound one step: thick laceration -> scratch, thin laceration -> bite',
  rollHitWound('shambler', seqRng([0.1, 0.9, 0.9, 0.7, 0.1]), 'normal').wound === 'laceration' &&
  rollHitWound('shambler', seqRng([0.1, 0.9, 0.9, 0.7, 0.1]), 'thick').wound === 'scratch' &&
  rollHitWound('shambler', seqRng([0.1, 0.9, 0.9, 0.7, 0.1]), 'thin').wound === 'bite', '');
// seq: part 0.1, fracture 0.9 (no), noWound 0.3 — between normal 0.25 and
// thick 0.40, above thin 0.10
check('thick skin walks away clean more often (noWound +0.15); thin less (noWound -0.15)',
  rollHitWound('shambler', seqRng([0.1, 0.9, 0.3]), 'normal').wound !== null &&
  rollHitWound('shambler', seqRng([0.1, 0.9, 0.3]), 'thick').wound === null &&
  rollHitWound('shambler', seqRng([0.1, 0.9, 0.3]), 'thin').wound !== null, '');
// seq: part 0.1, fracture 0.01 (< 0.08 shambler), part 0.9 (legR),
// noWound 0.7 (wound), type 0.7 (laceration), shift 0.9 (no shift)
check('fractures are bone, not skin: same fracture roll for all skins',
  rollHitWound('shambler', seqRng([0.1, 0.01, 0.9, 0.7, 0.9]), 'normal').fracture === true &&
  rollHitWound('shambler', seqRng([0.1, 0.01, 0.9, 0.7, 0.9]), 'thick').fracture === true &&
  rollHitWound('shambler', seqRng([0.1, 0.01, 0.9, 0.7, 0.9]), 'thin').fracture === true, '');
// statistical: 2000 seeded rolls, thick must wound less and lighter
check('skin shifts the distribution over 2000 seeded rolls (thick < normal < thin wound rate)',
  (() => {
    let seed = 12345;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const rates = {};
    const sev = { scratch: 1, laceration: 2, bite: 3 };
    for (const skin of ['thick', 'normal', 'thin']) {
      let wounded = 0;
      let sevSum = 0;
      for (let i = 0; i < 2000; i++) {
        const r = rollHitWound('shambler', rng, skin);
        if (r.wound) { wounded++; sevSum += sev[r.wound]; }
      }
      rates[skin] = { woundRate: wounded / 2000, avgSev: wounded ? sevSum / wounded : 0 };
    }
    return rates.thick.woundRate < rates.normal.woundRate &&
      rates.normal.woundRate < rates.thin.woundRate &&
      rates.thick.avgSev < rates.normal.avgSev &&
      rates.normal.avgSev < rates.thin.avgSev;
  })(), '');

// --- Fast Healer ----------------------------------------------------------------
const scratchWound = {
  id: 1, part: 'armL', type: 'scratch', startMin: 0, heal: 0,
  bandaged: true, dirt: 0, disinfected: false, stitched: false,
  splinted: false, infection: 0,
};
check('healRatePerHour: Fast Healer x1.3 exactly (bandaged scratch, First Aid 0)',
  approx(healRatePerHour(scratchWound, 0, 1.3) / healRatePerHour(scratchWound, 0, 1), 1.3) &&
  approx(healRatePerHour(scratchWound, 0, 1), 100 / MED.healHours.scratch), '');
check('healRatePerHour: Fast Healer speeds a splinted fracture too',
  approx(healRatePerHour({ ...scratchWound, type: 'fracture', splinted: true }, 0, 1.3) /
    healRatePerHour({ ...scratchWound, type: 'fracture', splinted: true }, 0, 1), 1.3) &&
  healRatePerHour({ ...scratchWound, type: 'fracture', splinted: false }, 0, 1.3) === 0, '');
check('tickMedical: 60 game-min heals 1.3x with Fast Healer',
  (() => {
    const mk = () => {
      const s = freshMedical();
      s.wounds = [{ ...scratchWound }];
      return s;
    };
    const a = mk();
    tickMedical(a, 60, 0, 0, 1);
    const b = mk();
    tickMedical(b, 60, 0, 0, 1.3);
    return approx(b.wounds[0].heal / a.wounds[0].heal, 1.3) && approx(a.wounds[0].heal, 100 / 12);
  })(), '');

// --- forage find bonus ------------------------------------------------------------
// GĐ61: the herbs band split 2:1 herbs:lemongrass — 0.70 still finds
// herbs (x = 0.875), 0.79 now finds lemongrass (x = 0.9875).
check('forageRoll: base bands unchanged (0.39 berries / 0.64 mushroom / 0.70 herbs / 0.79 lemongrass / 0.81 nothing)',
  forageRoll(seqRng([0.39, 0.5]), 0)?.id === 'berries' &&
  forageRoll(seqRng([0.64, 0.5]), 0)?.id === 'mushroom' &&
  forageRoll(seqRng([0.70, 0.5]), 0)?.id === 'herbs' &&
  forageRoll(seqRng([0.79, 0.5]), 0)?.id === 'lemongrass' &&
  forageRoll(seqRng([0.81]), 0) === null, '');
check('forageRoll: Keen Eyesight finds at 0.85 (base finds nothing); Short Sighted misses at 0.75 (base finds lemongrass)',
  forageRoll(seqRng([0.85, 0.5]), 0) === null &&
  forageRoll(seqRng([0.85, 0.5]), 0.1) !== null &&
  forageRoll(seqRng([0.75]), 0) !== null &&
  forageRoll(seqRng([0.75]), -0.1) === null, '');

// --- cold resist ------------------------------------------------------------------
check('bodyTempTarget: cold resist shifts the target (+1.5 outdoorsman, -1.5 sickly) at 10C, no warmth',
  approx(bodyTempTarget(10, 0, 0, false, false, false, 0), 34.5) &&
  approx(bodyTempTarget(10, 0, 0, false, false, false, 1.5), 36) &&
  approx(bodyTempTarget(10, 0, 0, false, false, false, -1.5), 33), '');
check('bodyTempTarget: cold resist does nothing when there is no cold stress (20C)',
  approx(bodyTempTarget(20, 0, 0, false, false, false, 1.5), 37) &&
  approx(bodyTempTarget(20, 0, 0, false, false, false, -1.5), 37), '');
check('bodyTempTarget: default coldResist 0 keeps the old numbers (heat path untouched)',
  approx(bodyTempTarget(10, 0, 0, false, false, false), 34.5) &&
  approx(bodyTempTarget(35, 0, 0, false, false, false), 38.5), '');

// --- scene wiring (source checks) -------------------------------------------------
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('scene: zombieHit passes the skin + worn-clothing defence to the wound roll (fix-balance B3)',
  scene.includes('rollHitWound(') &&
  scene.includes('this.character.effects.skin') &&
  scene.includes('clothingDefence(itemDef(outer), outer)'), '');
check('scene: tickMedical passes healMult',
  scene.includes('this.character.effects.healMult'), '');
check('scene: zombie hearing divides by moveNoiseMult (Graceful stacks with Lightfooted)',
  scene.includes('d / (sneakMult * hearMult * weatherHearMult * this.character.effects.moveNoiseMult)'), '');
check('scene: groans use groanRange and Deaf silences them',
  scene.includes("this.character.effects.has('deaf') ? -1 : this.character.effects.groanRange") &&
  scene.includes('<= groanRange'), '');
check('scene: bodyTempTarget passes coldResist',
  scene.includes('this.character.effects.coldResist'), '');
check('scene: forage passes forageFindBonus + erosion bonus (both the main roll and the Outdoorsman re-roll)',
  (scene.match(/forageRoll\(Math\.random, findBonus, forageBonus\(this\.erosionStage\)\)/g) || []).length === 2 &&
  scene.includes('const findBonus = this.character.effects.forageFindBonus'), '');

// --- creation layout: 21 traits must fit ------------------------------------------
const creation = readFileSync('src/scenes/CreationScene.ts', 'utf8');
const goodCount = TRAITS.filter((t) => t.kind === 'good').length;
const rowH = Number(/const TRAIT_ROW_H = (\d+)/.exec(creation)?.[1]);
check('creation: traits in two sub-columns (good left, bad right) with a 62px row',
  creation.includes("drawTraits('Tốt (tốn điểm)'") &&
  creation.includes("drawTraits('Xấu (cho điểm)'") &&
  creation.includes('const subW = Math.floor((colW - 10) / 2)') &&
  rowH === 62, `rowH=${rowH}`);
check('creation: tallest trait column ends on-screen at 1396x881 (topY 96 + 56 + 22 + 11 rows x 62px)',
  96 + 56 + 22 + goodCount * rowH <= 881, `${96 + 56 + 22 + goodCount * rowH}px`);
check('creation: trait descriptions still 14px (UI font law)',
  /t\.desc, \{\s*fontSize: '14px'/.test(creation), '');

unlinkSync(out);
console.log(`\n${fail === 0 ? 'ALL TRAIT CHECKS PASSED' : `${fail} TRAIT CHECK(S) FAILED`} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
