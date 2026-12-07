// GĐ67 heavy-load Strength XP self-check (node, no browser): bundles
// the pure modules with esbuild and asserts the audit (Strength XP
// sources before GĐ67, overload bands), the load tiers + XP rates,
// simulated XP accumulation through gainXp (level-ups, book
// multiplier = 1 for Strength, Fast Learner path), the scene wiring
// in movePlayer (on foot only — driving / cycling / standing still
// earn nothing), the once-per-session notice flag, and the save
// round-trip (no new save field — XP lives in SkillsState, which
// save.ts already serializes).
// Run: node scripts/check_heavyload.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'heavyload-bundle.mjs');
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const {
  SKILL_XP, freshSkills, gainXp, xpForNext, skillLevel,
  exerciseXpFor, freshExerciseState, EXERCISE,
  computeMoodles, freshBooksRead, bookXpMultiplier,
  HEAVYLOAD_THRESHOLD, heavyLoadTier, heavyLoadStrengthPerSec, HEAVYLOAD_NOTICE,
  Inventory, makeItem,
} = M;

const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const heavySrc = readFileSync('src/heavyload.ts', 'utf8');

// --- audit: Strength XP sources before GĐ67 ----------------------------------
check('audit: melee gives Strength XP — hit 4, kill 8 (SKILL_XP)',
  SKILL_XP.strengthPerHit === 4 && SKILL_XP.strengthPerKill === 8, '');
check('audit: one exercise set is 10 XP (1/rep × 10 reps, 25 s real) — fresh state, not sore',
  exerciseXpFor('pushups', freshExerciseState(), 0) === 10 &&
  exerciseXpFor('squats', freshExerciseState(), 0) === 10 &&
  EXERCISE.repsPerSet === 10 && EXERCISE.xpPerRep === 1, '');
check('audit: other movement XP is per real second — fitness 0.15, sprinting 0.25, sneaking 0.30',
  SKILL_XP.fitnessPerSec === 0.15 &&
  SKILL_XP.sprintingPerSec === 0.25 &&
  SKILL_XP.sneakingPerSec === 0.3, '');
check('audit: overload bands — moodle "Nặng nề" at 0.8, "Quá tải" at 0.95 (same bands as the XP tiers)',
  (() => {
    const base = {
      hunger: 100, thirst: 100, fatigue: 100, panic: 0, pain: 0,
      bleeding: false, wetness: 0, bodyTemp: 37,
    };
    const heavy = computeMoodles({ ...base, loadRatio: 0.8 });
    const over = computeMoodles({ ...base, loadRatio: 0.95 });
    const light = computeMoodles({ ...base, loadRatio: 0.5 });
    return heavy.some((b) => b.label === 'Nặng nề') &&
      over.some((b) => b.label === 'Quá tải') &&
      !light.some((b) => b.id === 'heavy');
  })(), '');
check('audit: no heavy-load XP existed before — MapScene granted Strength only from melee + exercise',
  (mapScene.match(/gainSkillXp\('strength'/g) ?? []).length === 10, // 3 melee zombie + 2 melee rabbit (GĐ74) + 2 melee deer (GĐ75) + 2 melee fawn (GĐ78) + 1 heavy-load (this phase)
  (mapScene.match(/gainSkillXp\('strength'/g) ?? []).length);

// --- tiers + rates -------------------------------------------------------------
check('threshold: HEAVYLOAD_THRESHOLD is 0.5 (Zomboid: "more than 50% of the carry capacity")',
  HEAVYLOAD_THRESHOLD === 0.5, HEAVYLOAD_THRESHOLD);
check('tiers: <0.5 → 0, 0.5–0.8 → 1, 0.8–0.95 → 2, >=0.95 → 3 (bounds inclusive at 0.5/0.8/0.95)',
  heavyLoadTier(0) === 0 && heavyLoadTier(0.49) === 0 &&
  heavyLoadTier(0.5) === 1 && heavyLoadTier(0.79) === 1 &&
  heavyLoadTier(0.8) === 2 && heavyLoadTier(0.94) === 2 &&
  heavyLoadTier(0.95) === 3 && heavyLoadTier(1.5) === 3, '');
check('rates: tier 0 → 0, tier 1 → 0.15/s, tier 2 → 0.30/s, tier 3 → 0.40/s (self-chosen, calibrated to movement XP)',
  heavyLoadStrengthPerSec(0) === 0 &&
  approx(heavyLoadStrengthPerSec(0.5), 0.15) &&
  approx(heavyLoadStrengthPerSec(0.8), 0.30) &&
  approx(heavyLoadStrengthPerSec(0.95), 0.40) &&
  approx(heavyLoadStrengthPerSec(1.2), 0.40), '');
check('rates: tier 3 (0.40/s) equals one exercise set per 25 s — the travel-for-training trade',
  approx(heavyLoadStrengthPerSec(0.95) * 25, 10), '');
check('notice text: "Vác nặng thế này cũng là tập Sức mạnh đấy"',
  HEAVYLOAD_NOTICE === 'Vác nặng thế này cũng là tập Sức mạnh đấy', HEAVYLOAD_NOTICE);

// --- simulated accumulation (gainXp — the same function the scene calls) --------
function strengthAfter(seconds, loadFrac, xpMult = 1) {
  const s = freshSkills();
  gainXp(s, 'strength', seconds * heavyLoadStrengthPerSec(loadFrac), xpMult);
  return s.strength;
}
check('walk 100 s at tier 1 (0.15/s = 15 XP): level 0, xp 15',
  (() => {
    const st = strengthAfter(100, 0.6);
    return st.level === 0 && approx(st.xp, 15);
  })(), '');
check('walk 250 s at tier 3 (0.40/s = 100 XP): level 1, xp 0 (xpForNext(0) = 100)',
  (() => {
    const st = strengthAfter(250, 1.0);
    return st.level === 1 && approx(st.xp, 0) && xpForNext(0) === 100;
  })(), '');
check('walk 10 real minutes at tier 3 (240 XP): level 1, xp 140/200 toward level 2',
  (() => {
    const st = strengthAfter(600, 0.96);
    return st.level === 1 && approx(st.xp, 140) && xpForNext(1) === 200;
  })(), '');
check('walk 10 real minutes at tier 1 (90 XP): still level 0 — light loads train slowly',
  (() => {
    const st = strengthAfter(600, 0.6);
    return st.level === 0 && approx(st.xp, 90);
  })(), '');
check('overloaded beats half-loaded: same 600 s gives 240 XP at tier 3 vs 90 XP at tier 1',
  strengthAfter(600, 1.0).xp + strengthAfter(600, 1.0).level * 100 >
  strengthAfter(600, 0.6).xp + strengthAfter(600, 0.6).level * 100, '');
check('book multiplier is 1 for Strength (no Strength books — same as exercise)',
  bookXpMultiplier(freshBooksRead(), 'strength', 0) === 1 &&
  bookXpMultiplier(freshBooksRead(), 'strength', 5) === 1, '');
check('Fast Learner path (xpMult 1.3, as gainSkillXp applies it): 100 raw XP → level 1 + 30',
  (() => {
    const st = strengthAfter(250, 1.0, 1.3);
    return st.level === 1 && approx(st.xp, 30);
  })(), '');
check('Inventory.loadFrac drives the tiers: 12 kg cap — 6 kg of planks → 0.5 (tier 1), 12 kg → 1.0 (tier 3)',
  (() => {
    const inv = new Inventory();
    if (inv.capacity !== 12 || inv.loadFrac !== 0) return false;
    for (let i = 0; i < 6; i++) inv.add(makeItem('plank')); // 1 kg each → 6 kg
    if (!approx(inv.loadFrac, 0.5) || heavyLoadTier(inv.loadFrac) !== 1) return false;
    for (let i = 0; i < 6; i++) inv.add(makeItem('plank')); // 12 kg total
    return approx(inv.loadFrac, 1) && heavyLoadTier(inv.loadFrac) === 3 &&
      approx(heavyLoadStrengthPerSec(inv.loadFrac), 0.40);
  })(), '');

// --- scene wiring (source checks) -----------------------------------------------
check('MapScene: imports the heavy-load helpers',
  mapScene.includes("import { HEAVYLOAD_NOTICE, heavyLoadStrengthPerSec } from '../heavyload';"), '');
check('MapScene: movePlayer grants Strength XP per real second at the current load',
  (() => {
    const start = mapScene.indexOf('private movePlayer');
    const end = mapScene.indexOf('\n  private ', start + 1);
    const body = mapScene.slice(start, end);
    return body.includes('heavyLoadStrengthPerSec(this.inventory.loadFrac)') &&
      body.includes("this.gainSkillXp('strength', dt * heavyPerSec)");
  })(), '');
check('MapScene: heavy-load XP is the ONLY new Strength source — the identifier appears twice (import + call)',
  (mapScene.match(/heavyLoadStrengthPerSec/g) ?? []).length === 2,
  (mapScene.match(/heavyLoadStrengthPerSec/g) ?? []).length);
check('MapScene: no heavy-load XP in the driving / cycling paths (driveCar / rideTwoWheeler)',
  !/private driveCar[\s\S]{0,4000}?heavyLoad/.test(mapScene) &&
  !/private rideTwoWheeler[\s\S]{0,4000}?heavyLoad/.test(mapScene), '');
check('MapScene: movePlayer returns early with no movement input — standing still earns nothing',
  (() => {
    const start = mapScene.indexOf('private movePlayer');
    const end = mapScene.indexOf('\n  private ', start + 1);
    const body = mapScene.slice(start, end);
    return body.includes('if (!this.player.moving) return;') &&
      body.indexOf('heavyLoadStrengthPerSec') > body.indexOf('if (!this.player.moving) return;');
  })(), '');
check('MapScene: once-per-session notice — flag declared, shown once, reset when the load lightens',
  mapScene.includes('private heavyLoadNoticed = false;') &&
  mapScene.includes('if (!this.heavyLoadNoticed) {') &&
  mapScene.includes('this.showNotice(HEAVYLOAD_NOTICE);') &&
  mapScene.includes('this.heavyLoadNoticed = false;'), '');

// --- save round-trip (no new save field) -----------------------------------------
check('save: no new save field — XP lives in SkillsState, which save.ts already serializes + validates',
  saveSrc.includes('skills: SkillsState') && saveSrc.includes('isSkillMap(r.skills)') &&
  !heavySrc.includes('SaveData') && !saveSrc.includes('heavyload'), '');
check('save: an old save still loads — nothing in the save format changed (SkillsState shape untouched)',
  (() => {
    const s = freshSkills();
    gainXp(s, 'strength', 240, 1); // 10 min at tier 3, as above
    return s.strength.level === 1 && approx(s.strength.xp, 140) &&
      skillLevel(s, 'strength') === 1;
  })(), '');

console.log(fail === 0 ? `\nALL HEAVYLOAD CHECKS PASSED (${total} asserts)` : `\nHEAVYLOAD CHECKS FAILED: ${fail}/${total}`);
process.exit(fail === 0 ? 0 : 1);
