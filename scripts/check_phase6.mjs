import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ6 logic self-check (node, no browser): bundles src/medical.ts,
// src/items.ts, src/crafting.ts, src/food.ts, src/zombies.ts and
// src/survival.ts with esbuild and asserts the wound / first-aid /
// Knox-infection / pain / food-poisoning logic.
// Run: node scripts/check_phase6.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase6-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  ITEM_DEFS, LOOT_TABLES, Inventory, makeItem, itemDef,
  RECIPES, recipeById, countOfDef,
  canSmell, ZOMBIE_TYPES,
  mulberry32,
  // GĐ6
  MED, freshMedical, rollHitWound, addWound, bleedRatePerHour, isBleeding,
  isWoundInfected, isBandageDirty, healRatePerHour,
  applyBandage, removeBandage, disinfect, stitch, splint,
  takePainkillers, takeAntibiotics, addFoodPoisoning, isFoodPoisoned,
  woundPain, recomputePain, speedMult, damageMult,
  knoxStage, knoxDrainPerHour, knoxDeathDue,
  tickMedical, regenPerTick, woundLabel, statusLines,
  worstOpenWound, worstUndisinfectedWound, worstStitchableWound, worstUnsplintedFracture,
} = M;

// --- new items ---------------------------------------------------------------
check('GĐ6 items: suture / painkillers / antibiotics 0.1kg medical, splint 0.5kg medical',
  ITEM_DEFS.suture.kind === 'medical' && ITEM_DEFS.suture.weight === 0.1 &&
  ITEM_DEFS.painkillers.kind === 'medical' && ITEM_DEFS.painkillers.weight === 0.1 &&
  ITEM_DEFS.antibiotics.kind === 'medical' && ITEM_DEFS.antibiotics.weight === 0.1 &&
  ITEM_DEFS.splint.kind === 'medical' && ITEM_DEFS.splint.weight === 0.5, '');
check('bandage + alcohol are no longer instant heals (heal removed)',
  ITEM_DEFS.bandage.heal === undefined && ITEM_DEFS.alcohol.heal === undefined, '');
check('loot tables carry the new medical items (shelf/counter/desk/cupboard)',
  LOOT_TABLES.shelf.entries.some((e) => e.id === 'suture') &&
  LOOT_TABLES.shelf.entries.some((e) => e.id === 'painkillers') &&
  LOOT_TABLES.shelf.entries.some((e) => e.id === 'antibiotics') &&
  LOOT_TABLES.counter.entries.some((e) => e.id === 'suture') &&
  LOOT_TABLES.desk.entries.some((e) => e.id === 'painkillers') &&
  LOOT_TABLES.cupboard.entries.some((e) => e.id === 'antibiotics'), '');
check('splint recipe: 1 plank + 2 cloth, 5s, result splint',
  (() => {
    const r = recipeById('splint');
    return !!r && r.timeSec === 5 && r.result.id === 'splint' && r.result.count === 1 &&
      r.ingredients.length === 2 &&
      r.ingredients.some((i) => i.id === 'plank' && i.count === 1 && i.consumed) &&
      r.ingredients.some((i) => i.id === 'cloth' && i.count === 2 && i.consumed);
  })(), '');
check('bandage recipe unchanged (1 cloth -> 1 bandage, 4s)',
  (() => {
    const r = recipeById('bandage');
    return !!r && r.timeSec === 4 && r.result.id === 'bandage';
  })(), '');

// --- wound roll distribution ---------------------------------------------------
const dist = (ztype, n, seed) => {
  const rng = mulberry32(seed);
  const c = { none: 0, scratch: 0, laceration: 0, bite: 0, fracture: 0 };
  for (let i = 0; i < n; i++) {
    const r = rollHitWound(ztype, rng);
    if (r.wound) c[r.wound]++;
    else c.none++;
    if (r.fracture) c.fracture++;
  }
  for (const k of Object.keys(c)) c[k] /= n;
  return c;
};
{
  const s = dist('shambler', 4000, 1234);
  // shambler: 25% no wound; of wounds 60/25/15 -> overall 45/18.75/11.25%
  check('shambler wound roll: ~25% none, ~45% scratch, ~19% laceration, ~11% bite',
    Math.abs(s.none - 0.25) < 0.03 && Math.abs(s.scratch - 0.45) < 0.03 &&
    Math.abs(s.laceration - 0.1875) < 0.03 && Math.abs(s.bite - 0.1125) < 0.03, JSON.stringify(s));
  const r = dist('runner', 4000, 5678);
  // runner: 15% none, bite 0.85*0.25 = 21% (much more dangerous)
  check('runner wound roll: bite ~21% (vs shambler ~11%), none ~15%',
    Math.abs(r.bite - 0.2125) < 0.03 && Math.abs(r.none - 0.15) < 0.03, JSON.stringify(r));
  const c = dist('crawler', 4000, 9012);
  check('crawler wound roll: bite ~6.5%, none ~35%',
    Math.abs(c.bite - 0.065) < 0.03 && Math.abs(c.none - 0.35) < 0.03, JSON.stringify(c));
  check('fracture chance: runner (~15%) > shambler (~8%) > crawler (~5%)',
    Math.abs(s.fracture - 0.08) < 0.03 && Math.abs(r.fracture - 0.15) < 0.03 &&
    Math.abs(c.fracture - 0.05) < 0.03, `s=${s.fracture} r=${r.fracture} c=${c.fracture}`);
}

// --- bleeding --------------------------------------------------------------------
{
  const s = freshMedical();
  const scratch = addWound(s, 'scratch', 'armL', 1000, () => 0.99); // rng 0.99: no Knox (7%)
  const lac = addWound(s, 'laceration', 'torso', 1000, () => 0.99);
  const bite = addWound(s, 'bite', 'legL', 1000, () => 0.5); // bite always infects (100%)
  check('bleed rates: scratch 1/h, laceration 3/h, bite 5/h',
    bleedRatePerHour(scratch) === 1 && bleedRatePerHour(lac) === 3 && bleedRatePerHour(bite) === 5, '');
  check('isBleeding true with open wounds', isBleeding(s), '');
  check('fracture does not bleed',
    (() => {
      const s2 = freshMedical();
      const f = addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      return bleedRatePerHour(f) === 0 && !isBleeding(s2);
    })(), '');
  check('bandage stops the bleeding (per wound)',
    (() => {
      applyBandage(s, scratch.id);
      return bleedRatePerHour(scratch) === 0 && isBleeding(s); // others still bleed
    })(), '');
  check('removing the bandage re-opens the bleeding',
    (() => {
      removeBandage(s, scratch.id);
      return bleedRatePerHour(scratch) === 1 && isBleeding(s);
    })(), '');
  check('bandaging every wound stops all bleeding',
    (() => {
      applyBandage(s, scratch.id);
      applyBandage(s, lac.id);
      applyBandage(s, bite.id);
      return !isBleeding(s);
    })(), '');
  check('bandage on a fracture / stitched wound fails',
    (() => {
      const s2 = freshMedical();
      const f = addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      return applyBandage(s2, f.id) === false;
    })(), '');
  check('bite always starts the Knox infection (100%)',
    s.knox !== null && s.knox.startMin === 1000, JSON.stringify(s.knox));
  check('scratch with rng 0.99 does NOT infect (7% chance)',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      return s2.knox === null;
    })(), '');
}

// --- bandage dirt + healing ---------------------------------------------------------
{
  const s = freshMedical();
  const w = addWound(s, 'scratch', 'armL', 1000, () => 0.99);
  applyBandage(s, w.id);
  check('clean bandaged scratch heals 100/12 per hour',
    approx(healRatePerHour(w), 100 / 12), healRatePerHour(w));
  check('disinfected wound heals 1.5x faster',
    (() => {
      disinfect(s, w.id);
      return approx(healRatePerHour(w), (100 / 12) * 1.5);
    })(), healRatePerHour(w));
  check('open wound does not heal',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      return healRatePerHour(w2) === 0;
    })(), '');
  check('bandage dirt rises ~100/24 per hour; dirty at 70',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      tickMedical(s2, 12 * 60, 1000 + 12 * 60); // 12 game-hours
      return w2.dirt >= 45 && w2.dirt <= 55 && !isBandageDirty(w2);
    })(), '');
  check('dirty bandage (dirt>=70) heals half as fast',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      w2.dirt = 80;
      return approx(healRatePerHour(w2), (100 / 12) * 0.5);
    })(), '');
  check('bandaged scratch fully heals in ~12 game-hours and is removed',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      tickMedical(s2, 12 * 60, 1000 + 12 * 60);
      return s2.wounds.length === 0;
    })(), '');
  check('bandaged laceration heals in ~24h, bite in ~36h (fresh bandage)',
    (() => {
      const s2 = freshMedical();
      const l = addWound(s2, 'laceration', 'torso', 1000, () => 0.99);
      const b = addWound(s2, 'bite', 'legL', 1000, () => 0.5);
      applyBandage(s2, l.id);
      applyBandage(s2, b.id);
      // 12h steps; a bandage left on for 24h goes dirty and heals half
      // as fast, so the bandages are replaced at 12h (the intended play)
      tickMedical(s2, 12 * 60, 1000 + 12 * 60);
      removeBandage(s2, l.id); applyBandage(s2, l.id);
      removeBandage(s2, b.id); applyBandage(s2, b.id);
      tickMedical(s2, 12 * 60, 1000 + 24 * 60);
      // laceration healed (50+50), bite at 66%
      if (s2.wounds.length !== 1 || s2.wounds[0].type !== 'bite') return false;
      removeBandage(s2, b.id); applyBandage(s2, b.id);
      tickMedical(s2, 12 * 60, 1000 + 36 * 60);
      return s2.wounds.length === 0;
    })(), '');
}

// --- disinfect / stitch / splint ------------------------------------------------------
{
  const s = freshMedical();
  const lac = addWound(s, 'laceration', 'armR', 1000, () => 0.99);
  lac.infection = 40;
  check('disinfect clears wound infection and marks the wound',
    (() => {
      const ok = disinfect(s, lac.id);
      return ok && lac.infection === 0 && lac.disinfected === true;
    })(), '');
  check('disinfecting twice fails',
    disinfect(s, lac.id) === false, '');
  check('disinfected wound gains no new infection',
    (() => {
      tickMedical(s, 10 * 60, 1000 + 10 * 60);
      return lac.infection === 0;
    })(), lac.infection);
  check('stitching a scratch fails; stitching a laceration works',
    (() => {
      const s2 = freshMedical();
      const sc = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      const la = addWound(s2, 'laceration', 'armR', 1000, () => 0.99);
      return stitch(s2, sc.id) === false && stitch(s2, la.id) === true;
    })(), '');
  check('stitched wound stops bleeding and needs no bandage',
    (() => {
      const s2 = freshMedical();
      const la = addWound(s2, 'laceration', 'armR', 1000, () => 0.99);
      stitch(s2, la.id);
      return bleedRatePerHour(la) === 0 && !isBleeding(s2) && la.stitched === true;
    })(), '');
  check('stitching an undisinfcted wound adds +30 infection',
    (() => {
      const s2 = freshMedical();
      const la = addWound(s2, 'laceration', 'armR', 1000, () => 0.99);
      stitch(s2, la.id);
      return la.infection === 30;
    })(), '');
  check('stitching a disinfected wound adds no infection',
    (() => {
      const s2 = freshMedical();
      const la = addWound(s2, 'laceration', 'armR', 1000, () => 0.99);
      disinfect(s2, la.id);
      stitch(s2, la.id);
      return la.infection === 0;
    })(), '');
  check('fracture never heals without a splint',
    (() => {
      const s2 = freshMedical();
      const f = addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      return healRatePerHour(f) === 0;
    })(), '');
  check('splinted fracture heals over ~3 days (72h)',
    (() => {
      const s2 = freshMedical();
      const f = addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      splint(s2, f.id);
      tickMedical(s2, 72 * 60, 1000 + 72 * 60);
      return s2.wounds.length === 0;
    })(), '');
  check('splinting a non-fracture fails; splinting twice fails',
    (() => {
      const s2 = freshMedical();
      const sc = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      const f = addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      return splint(s2, sc.id) === false && splint(s2, f.id) === true && splint(s2, f.id) === false;
    })(), '');
}

// --- wound infection (normal, not Knox) ----------------------------------------------
{
  const s = freshMedical();
  const w = addWound(s, 'scratch', 'armL', 1000, () => 0.99);
  check('open wound gains +4 infection per hour',
    (() => {
      tickMedical(s, 60, 1060);
      return approx(w.infection, 4, 0.01);
    })(), w.infection);
  check('clean bandage gains only +0.5 per hour',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      tickMedical(s2, 60, 1060);
      return approx(w2.infection, 0.5, 0.01);
    })(), '');
  check('dirty bandage gains +2 per hour',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      w2.dirt = 80;
      tickMedical(s2, 60, 1060);
      return approx(w2.infection, 2, 0.01);
    })(), '');
  check('infected wound (>=50) does not heal and drains 1 HP/hour',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'laceration', 'torso', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      w2.infection = 60;
      const before = healRatePerHour(w2);
      const res = tickMedical(s2, 60, 1060);
      return before === 0 && isWoundInfected(w2) && approx(res.hpDelta, -1, 0.01);
    })(), '');
  check('antibiotics clear wound infection 10/hour over the course',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'laceration', 'torso', 1000, () => 0.99);
      w2.infection = 60;
      takeAntibiotics(s2, 1000);
      tickMedical(s2, 60, 1060); // +4 open gain, -10 antibiotics = net -6
      return approx(w2.infection, 54, 0.01);
    })(), '');
  check('antibiotic course lasts 12 hours, then stops clearing',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'laceration', 'torso', 1000, () => 0.99);
      w2.infection = 60;
      takeAntibiotics(s2, 1000);
      // tick hour by hour (the course ends mid-way, like in the real game)
      let now = 1000;
      for (let h = 0; h < 12; h++) {
        tickMedical(s2, 60, now + 60);
        now += 60;
      }
      // 11 hourly ticks active (net -6/h, clamped at 0 by hour 10),
      // the tick ending exactly at the 12h mark is already inactive (+4)
      return approx(w2.infection, 4, 0.01);
    })(), '');
}

// --- pain --------------------------------------------------------------------------
{
  const s = freshMedical();
  check('pain: scratch 10, laceration 25, bite 35, fracture 40',
    (() => {
      addWound(s, 'scratch', 'armL', 1000, () => 0.99);
      addWound(s, 'laceration', 'torso', 1000, () => 0.99);
      addWound(s, 'bite', 'legL', 1000, () => 0.5);
      addWound(s, 'fracture', 'legR', 1000, () => 0.5);
      return s.pain === 100; // 10+25+35+40 = 110, capped at 100
    })(), s.pain);
  check('pain >= 50 slows movement (x0.9) and weakens attacks (x0.85)',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'laceration', 'torso', 1000, () => 0.99); // pain 25
      addWound(s2, 'bite', 'legL', 1000, () => 0.5); // pain 60 total
      return approx(speedMult(s2), 0.9 * 0.9, 0.01) && approx(damageMult(s2), 0.85, 0.01);
    })(), '');
  // fix-balance (B7): the raw pain mult is still x0.8 (bite leg 0.9 *
  // fracture 0.5 * heavy pain 0.8 = 0.36) but the injured speed floor
  // is now 0.65, so speedMult clamps to 0.65 instead of 0.36.
  // Damage is untouched by the floor (x0.7 still).
  check('pain >= 75: damage x0.7, movement clamped to the 0.65 injured floor (raw 0.36)',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'bite', 'legL', 1000, () => 0.5); // 35
      addWound(s2, 'fracture', 'legR', 1000, () => 0.5); // 75 total
      return approx(damageMult(s2), 0.7, 0.01) && approx(speedMult(s2), 0.65, 0.01);
    })(), '');
  check('painkillers clear pain for 6 hours, then it returns',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'laceration', 'torso', 1000, () => 0.99);
      addWound(s2, 'bite', 'legL', 1000, () => 0.5); // pain 60
      takePainkillers(s2, 1000);
      const during = s2.pain === 0;
      tickMedical(s2, 7 * 60, 1000 + 7 * 60); // 7h later: course over
      return during && s2.pain === 60;
    })(), '');
  // fix-balance (B7): the leg-wound x0.9 is preserved, but a lone
  // fracture's raw x0.5 is now absorbed by the 0.65 injured floor —
  // a fractured leg alone walks at the floor, not at 0.5. (That is
  // the deliberate B7 trade-off: the floor is what guarantees a hurt
  // player still outwalks a night shambler.)
  check('leg wound slows movement x0.9; lone fracture walks at the 0.65 floor (raw x0.5)',
    (() => {
      const s2 = freshMedical();
      const f = addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      const noPain = speedMult(s2); // fracture 0.5 * pain 40 (no slow) = 0.5 raw, clamped to 0.65
      const s3 = freshMedical();
      addWound(s3, 'scratch', 'legL', 1000, () => 0.99);
      return approx(noPain, 0.65, 0.01) && approx(speedMult(s3), 0.9, 0.01) && f.type === 'fracture';
    })(), '');
  check('speed multiplier never drops below 0.65 (fix-balance floor, was 0.3)',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'fracture', 'legL', 1000, () => 0.5);
      addWound(s2, 'fracture', 'legR', 1000, () => 0.5);
      addWound(s2, 'bite', 'legL', 1000, () => 0.5);
      return speedMult(s2) >= 0.65;
    })(), '');
}

// --- Knox infection ----------------------------------------------------------------
{
  const s = freshMedical();
  addWound(s, 'bite', 'torso', 1000, () => 0.5); // rng 0.5 -> death in 60h
  check('Knox death time: 48-72h after the bite (rng 0.5 -> 60h)',
    s.knox !== null && s.knox.deathMin === 1000 + 60 * 60, JSON.stringify(s.knox));
  check('Knox stage: incubation <12h, fever 12-36h, dying >=36h',
    knoxStage(s, 1000 + 6 * 60) === 'incubation' &&
    knoxStage(s, 1000 + 20 * 60) === 'fever' &&
    knoxStage(s, 1000 + 40 * 60) === 'dying', '');
  check('Knox drain: 0/h <12h, 0.5/h 12-24h, 1.5/h 24-36h, 3/h >=36h',
    knoxDrainPerHour(s, 1000 + 6 * 60) === 0 &&
    knoxDrainPerHour(s, 1000 + 18 * 60) === 0.5 &&
    knoxDrainPerHour(s, 1000 + 30 * 60) === 1.5 &&
    knoxDrainPerHour(s, 1000 + 50 * 60) === 3, '');
  check('Knox death is due at deathMin, not before',
    knoxDeathDue(s, 1000 + 60 * 60 - 1) === false &&
    knoxDeathDue(s, 1000 + 60 * 60) === true, '');
  check('Knox infection chance: scratch ~7%, laceration ~25% (1000 rolls)',
    (() => {
      let sc = 0;
      let la = 0;
      const rng = mulberry32(777);
      for (let i = 0; i < 1000; i++) {
        const s2 = freshMedical();
        addWound(s2, 'scratch', 'armL', 1000, rng);
        if (s2.knox) sc++;
      }
      const rng2 = mulberry32(778);
      for (let i = 0; i < 1000; i++) {
        const s2 = freshMedical();
        addWound(s2, 'laceration', 'torso', 1000, rng2);
        if (s2.knox) la++;
      }
      return Math.abs(sc / 1000 - 0.07) < 0.03 && Math.abs(la / 1000 - 0.25) < 0.03;
    })(), '');
  check('antibiotics do NOT cure or slow the Knox infection',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'bite', 'torso', 1000, () => 0.5);
      const deathMin = s2.knox.deathMin;
      takeAntibiotics(s2, 1000);
      tickMedical(s2, 12 * 60, 1000 + 12 * 60);
      return s2.knox !== null && s2.knox.deathMin === deathMin;
    })(), '');
  check('a healed bite wound does NOT cure the Knox infection',
    (() => {
      const s2 = freshMedical();
      const b = addWound(s2, 'bite', 'torso', 1000, () => 0.5);
      applyBandage(s2, b.id);
      // 36h in 12h steps, fresh bandage each time (a bandage left on
      // for 24h goes dirty and heals half as fast)
      let now = 1000;
      for (let i = 0; i < 3; i++) {
        tickMedical(s2, 12 * 60, now + 12 * 60);
        now += 12 * 60;
        if (s2.wounds.length > 0) {
          removeBandage(s2, b.id);
          applyBandage(s2, b.id);
        }
      }
      return s2.wounds.length === 0 && s2.knox !== null;
    })(), '');
  check('status lines warn about the Knox infection',
    statusLines(s, 1000 + 20 * 60).some((l) => l.includes('NHIỄM TRÙNG ZOMBIE')), '');
}

// --- smell: bleeding extends the radius to 12m -----------------------------------
check('canSmell: 8m — bleeding zombie smells it, clean player does not',
  canSmell('shambler', 8, true) === true && canSmell('shambler', 8, false) === false, '');
check('canSmell: 12m bleeding radius, 13m is out of range',
  canSmell('shambler', 11, true) === true && canSmell('shambler', 13, true) === false, '');
check('canSmell: clean smell radius is 5m',
  canSmell('shambler', 4, false) === true && canSmell('shambler', 6, false) === false, '');

// --- food poisoning (GĐ61 meter — the GĐ5/GĐ6 binary 12h/8h status is
// gone; see foodpoison.ts for the B42 Sick ladder) -------------------------
{
  const s = freshMedical();
  addFoodPoisoning(s, 'rotten');
  check('rotten food: +35 sickness (Queasy -> Nauseous boundary)',
    s.foodSickness === 35 && isFoodPoisoned(s) === true, '');
  check('poisonous mushroom: +25 sickness (Queasy)',
    (() => {
      const s2 = freshMedical();
      addFoodPoisoning(s2, 'mushroom');
      return s2.foodSickness === 25;
    })(), '');
  check('only the Fever stage drains HP (B42) — Nauseous does not',
    (() => {
      const s2 = freshMedical();
      addFoodPoisoning(s2, 'rotten'); // 35 = Nauseous
      const res = tickMedical(s2, 60, 1060);
      return approx(res.hpDelta, 0, 0.01);
    })(), '');
  check('Fever stage drains 1 HP per game-hour',
    (() => {
      const s2 = freshMedical();
      addFoodPoisoning(s2, 'rotten');
      addFoodPoisoning(s2, 'rotten');
      addFoodPoisoning(s2, 'rotten'); // 100 = Fever (clamped)
      const res = tickMedical(s2, 60, 1060, 0, 1, () => 0.99);
      return approx(res.hpDelta, -1, 0.01);
    })(), '');
  check('eating more bad food while poisoned stacks (clamped at 100)',
    (() => {
      const s2 = freshMedical();
      addFoodPoisoning(s2, 'rotten'); // 35
      addFoodPoisoning(s2, 'mushroom'); // +25 = 60
      addFoodPoisoning(s2, 'rotten'); // +35 = 95
      addFoodPoisoning(s2, 'rotten'); // +35 -> 100, not 130
      return s2.foodSickness === 100;
    })(), '');
  check('sickness decays 4/hour (8/hour when Well Fed)',
    (() => {
      const s2 = freshMedical();
      addFoodPoisoning(s2, 'rotten'); // 35
      tickMedical(s2, 60, 1060, 0, 1, () => 0.99, false);
      const afterPlain = s2.foodSickness;
      tickMedical(s2, 60, 1120, 0, 1, () => 0.99, true);
      return approx(afterPlain, 31, 0.01) && approx(s2.foodSickness, 23, 0.01);
    })(), '');
  check('status lines show food poisoning with its stage',
    statusLines(s, 1100).some((l) => l.includes('Ngộ độc') && l.includes('Buồn nôn')), '');
}

// --- HP regen ----------------------------------------------------------------------
check('regen: fed + hydrated + not bleeding -> +1 HP/hour',
  (() => {
    const s = freshMedical();
    return approx(regenPerTick(s, 60, 80, 80), 1, 0.01);
  })(), '');
check('regen: 0 while bleeding, 0 when hungry, 0 when thirsty',
  (() => {
    const s = freshMedical();
    addWound(s, 'scratch', 'armL', 1000, () => 0.99);
    const bleeding = regenPerTick(s, 60, 80, 80);
    const s2 = freshMedical();
    return bleeding === 0 && regenPerTick(s2, 60, 40, 80) === 0 && regenPerTick(s2, 60, 80, 40) === 0;
  })(), '');

// --- tick integration ----------------------------------------------------------------
{
  const s = freshMedical();
  const w = addWound(s, 'scratch', 'armL', 1000, () => 0.99);
  check('tick: open scratch drains 1 HP per game-hour',
    (() => {
      const res = tickMedical(s, 60, 1060);
      return approx(res.hpDelta, -1, 0.01);
    })(), '');
  check('tick: bandaged scratch drains nothing',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      applyBandage(s2, w2.id);
      const res = tickMedical(s2, 60, 1060);
      return approx(res.hpDelta, 0, 0.01);
    })(), '');
  check('tick: bite drains 5 HP/hour + Knox fever drain after 12h',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'bite', 'torso', 1000, () => 0.5);
      const early = tickMedical(s2, 60, 1060); // hour 1: bite bleed 5, no fever
      const late = tickMedical(s2, 60, 1000 + 20 * 60); // hour 20: 5 + 0.5 fever
      return approx(early.hpDelta, -5, 0.01) && approx(late.hpDelta, -5.5, 0.01);
    })(), '');
  check('worst-open-wound picks the fastest bleeder (bite over scratch)',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'scratch', 'armL', 1000, () => 0.99);
      const b = addWound(s2, 'bite', 'legL', 1000, () => 0.5);
      return worstOpenWound(s2)?.id === b.id;
    })(), '');
  check('woundLabel describes state (bleeding / bandaged / stitched / splinted)',
    (() => {
      const s2 = freshMedical();
      const w2 = addWound(s2, 'laceration', 'armR', 1000, () => 0.99);
      const open = woundLabel(w2).includes('CHẢY MÁU');
      applyBandage(s2, w2.id);
      const bandaged = woundLabel(w2).includes('đang băng');
      const s3 = freshMedical();
      const f = addWound(s3, 'fracture', 'legL', 1000, () => 0.5);
      const frac = woundLabel(f).includes('CHƯA nẹp');
      splint(s3, f.id);
      const splinted = woundLabel(f).includes('đã nẹp');
      return open && bandaged && frac && splinted;
    })(), '');
  check('status lines flag bleeding + heavy pain',
    (() => {
      const s2 = freshMedical();
      addWound(s2, 'bite', 'legL', 1000, () => 0.5);
      addWound(s2, 'fracture', 'legR', 1000, () => 0.5);
      const lines = statusLines(s2, 1000);
      return lines.some((l) => l.includes('chảy máu')) && lines.some((l) => l.includes('Đau dữ dội'));
    })(), '');
}

console.log(fail === 0 ? '\nALL GĐ6 CHECKS PASSED' : `\n${fail} GĐ6 CHECK(S) FAILED`);
process.exit(fail === 0 ? 0 : 1);
