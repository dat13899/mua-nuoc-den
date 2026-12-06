// GĐ59 weight traits self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the Underweight / Overweight /
// Obese traits (Zomboid B41 points + band-correct starting weights),
// their mutual exclusivity as a group, that Obese does NOT exclude
// Athletic (B42.18 game-files exclusion table), the starting-weight
// helper, the GĐ51 band penalties at each starting weight, the scene
// wiring (fresh run starts at the trait weight), and the save
// round-trip (old saves load at 80 kg).
// Run: node scripts/check_weighttraits.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'weighttraits-bundle.mjs');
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
  TRAITS, traitById, TRAIT_OPPOSITES, TRAIT_EXCLUSIVE_GROUPS,
  traitsConflict, toggleTrait, pointsOf, traitsValid,
  startingWeightKg, TRAIT_START_WEIGHT_KG, randomCharacter,
  buildCharacter, defaultCharacter, mulberry32,
  WEIGHT, weightBand, weightSkillPenalty, weightSpeedMult,
  weightFatigueDrainMult, weightHealMult, freshWeightState,
  weightFromSave, weightLine,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const creation = readFileSync('src/scenes/CreationScene.ts', 'utf8');

const WEIGHT_IDS = ['underweight', 'overweight', 'obese'];

// --- the 3 traits exist, bad, Zomboid B41 points ------------------------------
check('3 weight traits exist, all bad (Thiếu cân / Thừa cân / Béo phì)',
  WEIGHT_IDS.every((id) => traitById(id)?.kind === 'bad') &&
  traitById('underweight').name === 'Thiếu cân' &&
  traitById('overweight').name === 'Thừa cân' &&
  traitById('obese').name === 'Béo phì',
  JSON.stringify(WEIGHT_IDS.map((id) => traitById(id))));
check('points are the Zomboid B41 values: Underweight +6, Overweight +6, Obese +10',
  traitById('underweight').cost === 6 &&
  traitById('overweight').cost === 6 &&
  traitById('obese').cost === 10, '');
check('each weight trait alone is a legal start (points >= 0)',
  WEIGHT_IDS.every((id) => traitsValid([id])) &&
  pointsOf(['obese']) === 10 && pointsOf(['underweight', 'athletic']) === -4 &&
  !traitsValid(['underweight', 'athletic']), '');
check('trait descs state the starting weight (55 / 105 / 110 kg)',
  traitById('underweight').desc.includes('55 kg') &&
  traitById('overweight').desc.includes('105 kg') &&
  traitById('obese').desc.includes('110 kg'), '');

// --- starting weights -----------------------------------------------------------
check('startingWeightKg: no trait 80 kg, Underweight 55, Overweight 105, Obese 110',
  startingWeightKg([]) === 80 &&
  startingWeightKg(['underweight']) === 55 &&
  startingWeightKg(['overweight']) === 105 &&
  startingWeightKg(['obese']) === 110 &&
  startingWeightKg(['strong', 'obese']) === 110, '');
check('TRAIT_START_WEIGHT_KG matches the helper (single source of truth)',
  TRAIT_START_WEIGHT_KG.underweight === 55 &&
  TRAIT_START_WEIGHT_KG.overweight === 105 &&
  TRAIT_START_WEIGHT_KG.obese === 110 &&
  Object.keys(TRAIT_START_WEIGHT_KG).length === 3, '');
check('default start is the Zomboid 80 kg (WEIGHT.startKg)',
  WEIGHT.startKg === 80 && startingWeightKg([]) === WEIGHT.startKg, '');

// --- band penalties apply at the starting weight --------------------------------
check('Underweight start 55 kg is in the under band (penalty from day one)',
  weightBand(55) === 'under' &&
  weightSkillPenalty(55).strength === 1 &&
  weightSkillPenalty(55).fitness === 1 &&
  weightHealMult(55) === 0.75, '');
check('Overweight start 105 kg is in the over band (penalty from day one)',
  weightBand(105) === 'over' &&
  weightSkillPenalty(105).strength === 0 &&
  weightSkillPenalty(105).fitness === 1 &&
  weightSpeedMult(105) === 0.9 &&
  weightFatigueDrainMult(105) === 1.25, '');
check('Obese start 110 kg is in the over band (same band penalty, 10 kg to lose vs 5)',
  weightBand(110) === 'over' &&
  weightSkillPenalty(110).fitness === 1 &&
  weightSpeedMult(110) === 0.9, '');
check('no-trait start 80 kg is penalty-free (normal band)',
  weightBand(80) === 'normal' &&
  weightSkillPenalty(80).strength === 0 &&
  weightSkillPenalty(80).fitness === 0 &&
  weightSpeedMult(80) === 1 &&
  weightHealMult(80) === 1, '');
check('Health-panel line names the band at each starting weight',
  weightLine(55).includes('Thiếu cân') &&
  weightLine(105).includes('Thừa cân') &&
  weightLine(110).includes('Thừa cân') &&
  weightLine(80).includes('Bình thường'), '');

// --- mutual exclusivity (one body, one weight) ----------------------------------
check('TRAIT_EXCLUSIVE_GROUPS holds exactly the weight trio',
  TRAIT_EXCLUSIVE_GROUPS.length === 1 &&
  JSON.stringify([...TRAIT_EXCLUSIVE_GROUPS[0]].sort()) === JSON.stringify([...WEIGHT_IDS].sort()), '');
check('traitsConflict: every pair of the trio conflicts, nothing else does',
  traitsConflict('underweight', 'overweight') &&
  traitsConflict('underweight', 'obese') &&
  traitsConflict('overweight', 'obese') &&
  !traitsConflict('underweight', 'strong') &&
  !traitsConflict('obese', 'smoker') &&
  !traitsConflict('underweight', 'underweight'), '');
check('toggleTrait drops the group-mate (all 6 directions)',
  JSON.stringify(toggleTrait(['underweight'], 'overweight')) === JSON.stringify(['overweight']) &&
  JSON.stringify(toggleTrait(['overweight'], 'underweight')) === JSON.stringify(['underweight']) &&
  JSON.stringify(toggleTrait(['underweight'], 'obese')) === JSON.stringify(['obese']) &&
  JSON.stringify(toggleTrait(['obese'], 'underweight')) === JSON.stringify(['underweight']) &&
  JSON.stringify(toggleTrait(['overweight'], 'obese')) === JSON.stringify(['obese']) &&
  JSON.stringify(toggleTrait(['obese'], 'overweight')) === JSON.stringify(['overweight']), '');
check('toggleTrait keeps non-group traits when swapping weight traits',
  JSON.stringify(toggleTrait(['underweight', 'strong'], 'obese')) === JSON.stringify(['strong', 'obese']) &&
  JSON.stringify(toggleTrait(['obese'], 'underweight')) === JSON.stringify(['underweight']), '');
check('toggleTrait still drops opposite pairs (Strong/Weak untouched by the group)',
  JSON.stringify(toggleTrait(['strong'], 'weak')) === JSON.stringify(['weak']) &&
  JSON.stringify(toggleTrait(['weak'], 'strong')) === JSON.stringify(['strong']), '');
// B42.18 exclusion table checked against the game files (zap-hosting
// trait calculator): Athletic is exclusive with Fit, Unfit, Out of
// Shape and Smoker ONLY — Obese is not among them (only the extreme
// Very Low Weight state blocks Athletic, pzfans B42.19). The brief's
// "Obese excludes Athletic?" guess was checked and is NOT confirmed.
check('Obese does NOT exclude Athletic (B42.18 game-files table) — both directions keep both',
  TRAIT_OPPOSITES.obese === undefined &&
  JSON.stringify(toggleTrait(['athletic'], 'obese')) === JSON.stringify(['athletic', 'obese']) &&
  JSON.stringify(toggleTrait(['obese'], 'athletic')) === JSON.stringify(['obese', 'athletic']), '');
const randomOk = (() => {
  for (let s = 0; s < 200; s++) {
    const c = randomCharacter(mulberry32(s));
    const n = WEIGHT_IDS.filter((id) => c.traitIds.includes(id)).length;
    if (n > 1) return `seed ${s}: ${c.traitIds.join(',')}`;
    if (!traitsValid(c.traitIds)) return `seed ${s}: invalid points`;
  }
  return true;
})();
check('randomCharacter never picks two weight traits (200 seeded rolls, all legal)',
  randomOk === true, randomOk);
check('buildCharacter keeps the weight trait in the choice (scene reads it for the start weight)',
  buildCharacter({ ...defaultCharacter(), traitIds: ['obese'] }).choice.traitIds.includes('obese') &&
  buildCharacter({ ...defaultCharacter(), traitIds: ['underweight'] }).choice.traitIds.includes('underweight'), '');

// --- scene wiring -----------------------------------------------------------------
check('MapScene starts the run weight from the traits (freshWeightState(startingWeightKg(...)))',
  scene.includes('freshWeightState(startingWeightKg(this.character.choice.traitIds))'), '');
check('CreationScene shows the starting weight in the summary (startingWeightKg + band)',
  creation.includes('startingWeightKg(this.traitIds)') &&
  creation.includes('Cân nặng khởi đầu:') &&
  creation.includes('weightBand(startKg)'), '');

// --- save -------------------------------------------------------------------------
check('freshWeightState honours the start kg (55 / 105 / 110 / 80) and clamps',
  freshWeightState(55).kg === 55 &&
  freshWeightState(105).kg === 105 &&
  freshWeightState(110).kg === 110 &&
  freshWeightState().kg === 80 &&
  freshWeightState(999).kg === 140 &&
  freshWeightState(0).kg === 35, '');
check('old saves (no weight field) load at 80 kg; a saved Obese run keeps its kilos',
  weightFromSave(undefined).kg === 80 &&
  weightFromSave(null).kg === 80 &&
  weightFromSave({}).kg === 80 &&
  weightFromSave({ kg: 110, kcalToday: 0, lastDay: 3 }).kg === 110 &&
  weightFromSave({ kg: 55, kcalToday: 100, lastDay: 2 }).kg === 55, '');

console.log(fail === 0 ? `\nALL WEIGHTTRAITS CHECKS PASSED (${total} asserts)` : `\n${fail}/${total} WEIGHTTRAITS CHECKS FAILED`);
process.exit(fail === 0 ? 0 : 1);
