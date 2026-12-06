import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ7 logic self-check (node, no browser): bundles src/skills.ts,
// src/items.ts, src/food.ts, src/medical.ts and src/crafting.ts with
// esbuild and asserts the character-creation / traits / XP / skill-
// effect / sneak / panic logic, plus the scene wiring (source checks).
// Run: node scripts/check_phase7.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase7-bundle.mjs');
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
  ITEM_DEFS, makeItem,
  // GĐ5 (farming / fishing hooks)
  CROPS, freshPlot, tickPlot, harvestYield, rollCatch, fishChance,
  // GĐ6 (healing hook)
  healRatePerHour,
  // GĐ4 (barricade hook)
  BARRICADE, addPlank, removePlank, applyDoorDamage,
  // GĐ7
  SKILL_IDS, SKILL_NAME, SKILL_XP, MAX_SKILL_LEVEL, BASE_CARRY_KG,
  freshSkills, xpForNext, skillLevel, gainXp,
  carryCapacity, strengthDamageMult, sprintSpeedMult,
  fitnessFatigueMult, fitnessRegenMult, sneakDetectionMult,
  lightfootedHearMult, carpentryTimeMult, plankHpForLevel,
  cookingHungerMult, firstAidHealMult, farmingGrowthMult,
  farmingYieldBonus, fishingLevelBonus,
  PANIC, panicDamageMult,
  OCCUPATIONS, occupationById,
  TRAITS, TRAIT_OPPOSITES, traitById, pointsOf, traitsValid, toggleTrait,
  SHIRT_COLORS, ACCENT_COLORS,
  defaultCharacter, traitEffects, startingSkills, buildCharacter,
  randomCharacter, bestSkill, isCookedFood, COOKED_FOOD_IDS,
  mulberry32,
} = M;

// --- occupations ---------------------------------------------------------------
// GĐ9: +1 occupation (mechanic) — 8 total
// GĐ15: +3 occupations (electrician / metalworker / tailor) — 11 total
// (mechanic already existed, so GĐ15 corrects it in place instead of re-adding it)
check('11 occupations, each with 1-3 starting skill levels and >= 1 item',
  OCCUPATIONS.length === 11 &&
  OCCUPATIONS.every((o) => {
    const lvs = Object.values(o.skills);
    return lvs.length >= 1 && lvs.every((lv) => lv >= 1 && lv <= 3) && o.items.length >= 1;
  }), JSON.stringify(OCCUPATIONS.map((o) => [o.id, o.skills, o.items])));
check('occupation ids: firefighter / police / carpenter / chef / nurse / farmer / fisherman / mechanic (GĐ9) + electrician / metalworker / tailor (GĐ15)',
  ['firefighter', 'police', 'carpenter', 'chef', 'nurse', 'farmer', 'fisherman', 'mechanic', 'electrician', 'metalworker', 'tailor']
    .every((id) => !!occupationById(id)), '');
check('mechanic starts Mechanics 3 + Electrical 1 with car parts + screwdriver (GĐ9, GĐ15: Electrical 1 added)',
  occupationById('mechanic').skills.mechanics === 3 &&
  occupationById('mechanic').skills.electrical === 1 &&
  occupationById('mechanic').items.some(([id]) => id === 'car_parts') &&
  occupationById('mechanic').items.some(([id]) => id === 'screwdriver'), '');
check('carpenter starts Carpentry 3, chef Cooking 3, nurse First Aid 3, farmer Farming 3, fisherman Fishing 3; GĐ15: electrician Electrical 3, metalworker Metalworking 3, tailor Tailoring 3',
  occupationById('carpenter').skills.carpentry === 3 &&
  occupationById('chef').skills.cooking === 3 &&
  occupationById('nurse').skills.firstAid === 3 &&
  occupationById('farmer').skills.farming === 3 &&
  occupationById('fisherman').skills.fishing === 3 &&
  occupationById('electrician')?.skills.electrical === 3 &&
  occupationById('metalworker')?.skills.metalworking === 3 &&
  occupationById('tailor')?.skills.tailoring === 3, '');
check('firefighter starts Strength 2 + Fitness 1; police Strength 1 + Fitness 1 + Sprinting 1 + Aiming 1 + Reloading 1 (GĐ11)',
  occupationById('firefighter').skills.strength === 2 &&
  occupationById('firefighter').skills.fitness === 1 &&
  occupationById('police').skills.strength === 1 &&
  occupationById('police').skills.fitness === 1 &&
  occupationById('police').skills.sprinting === 1 &&
  occupationById('police').skills.aiming === 1 &&
  occupationById('police').skills.reloading === 1, '');
check('every occupation starting item exists in ITEM_DEFS (real item ids)',
  OCCUPATIONS.every((o) => o.items.every(([id]) => !!ITEM_DEFS[id])),
  JSON.stringify(OCCUPATIONS.flatMap((o) => o.items.map(([id]) => id).filter((id) => !ITEM_DEFS[id]))));
check('occupation kits makeItem() cleanly (no unknown id crash)',
  OCCUPATIONS.every((o) =>
    o.items.every(([id, n]) => {
      for (let i = 0; i < n; i++) if (makeItem(id).defId !== id) return false;
      return true;
    })), '');
check('carpenter kit: hammer + saw; fisherman kit: fishing_rod + worm; nurse kit: bandage + alcohol; GĐ15: electrician wire + bulb, metalworker welding_torch + metal_sheet, tailor needle + thread',
  occupationById('carpenter').items.some(([id]) => id === 'hammer') &&
  occupationById('carpenter').items.some(([id]) => id === 'saw') &&
  occupationById('fisherman').items.some(([id]) => id === 'fishing_rod') &&
  occupationById('fisherman').items.some(([id]) => id === 'worm') &&
  occupationById('nurse').items.some(([id]) => id === 'bandage') &&
  occupationById('nurse').items.some(([id]) => id === 'alcohol') &&
  occupationById('electrician')?.items.some(([id]) => id === 'wire') &&
  occupationById('electrician')?.items.some(([id]) => id === 'bulb') &&
  occupationById('metalworker')?.items.some(([id]) => id === 'welding_torch') &&
  occupationById('metalworker')?.items.some(([id]) => id === 'metal_sheet') &&
  occupationById('tailor')?.items.some(([id]) => id === 'needle') &&
  occupationById('tailor')?.items.some(([id]) => id === 'thread'), '');

check('GĐ15: new occupation names (Vietnamese)',
  occupationById('electrician')?.name === 'Thợ điện' &&
  occupationById('metalworker')?.name === 'Thợ hàn' &&
  occupationById('tailor')?.name === 'Thợ may', '');
check('GĐ15: startingSkills for the new occupations (only the trade skill, nothing else)',
  startingSkills('electrician', []).electrical.level === 3 &&
  startingSkills('electrician', []).carpentry.level === 0 &&
  startingSkills('metalworker', []).metalworking.level === 3 &&
  startingSkills('metalworker', []).mechanics.level === 0 &&
  startingSkills('tailor', []).tailoring.level === 3 &&
  startingSkills('tailor', []).cooking.level === 0, '');
check('GĐ15: startingSkills(mechanic): Mechanics 3 + Electrical 1, nothing else',
  startingSkills('mechanic', []).mechanics.level === 3 &&
  startingSkills('mechanic', []).electrical.level === 1 &&
  startingSkills('mechanic', []).carpentry.level === 0, '');
check('GĐ15: buildCharacter(new occupations): occupation id + starting skill',
  buildCharacter({ occupationId: 'electrician', traitIds: [], shirtColor: 0, accentColor: 0 }).occupation.id === 'electrician' &&
  buildCharacter({ occupationId: 'electrician', traitIds: [], shirtColor: 0, accentColor: 0 }).skills.electrical.level === 3 &&
  buildCharacter({ occupationId: 'metalworker', traitIds: [], shirtColor: 0, accentColor: 0 }).skills.metalworking.level === 3 &&
  buildCharacter({ occupationId: 'tailor', traitIds: [], shirtColor: 0, accentColor: 0 }).skills.tailoring.level === 3 &&
  buildCharacter({ occupationId: 'mechanic', traitIds: [], shirtColor: 0, accentColor: 0 }).skills.electrical.level === 1, '');
check('GĐ15: every occupation kit + katana fits the 12 kg base capacity (Inventory.add drops over-capacity items silently)',
  OCCUPATIONS.every((o) => {
    const kit = o.items.reduce((w, [id, n]) => w + (ITEM_DEFS[id]?.weight ?? 99) * n, 0);
    return kit + ITEM_DEFS.katana.weight <= 12;
  }), JSON.stringify(OCCUPATIONS.map((o) => [o.id, o.items.reduce((w, [id, n]) => w + ITEM_DEFS[id].weight * n, 0)])));

// --- traits: point system ------------------------------------------------------
check('25 traits: 11 good (cost < 0) + 14 bad (cost > 0) — GĐ59 added the weight trio',
  TRAITS.length === 25 &&
  TRAITS.filter((t) => t.kind === 'good').length === 11 &&
  TRAITS.filter((t) => t.kind === 'bad').length === 14 &&
  TRAITS.every((t) => (t.kind === 'good') === (t.cost < 0)), '');
check('trait costs are Zomboid values (Strong -6, Athletic -10, Fast Learner -6, Brave -4, Handy -4, Outdoorsman -2; GĐ15: Keen Eyesight -2, Keen Hearing -6, Thick Skinned -6, Fast Healer -6, Graceful -4)',
  traitById('strong').cost === -6 && traitById('athletic').cost === -10 &&
  traitById('fastLearner').cost === -6 && traitById('brave').cost === -4 &&
  traitById('handy').cost === -4 && traitById('outdoorsman').cost === -2 &&
  traitById('keenEyesight').cost === -2 && traitById('keenHearing').cost === -6 &&
  traitById('thickSkinned').cost === -6 && traitById('fastHealer').cost === -6 &&
  traitById('graceful').cost === -4, '');
check('bad trait values (Weak +6, Unfit +6, Slow Learner +6, Cowardly +4, Hemophobic +5, Clumsy +4; GĐ15: Short Sighted +2, Deaf +6, Thin Skinned +6, Prone to Illness +4; GĐ60: Hemophobic corrected 4 -> 5 — B42.18/42.22 game files)',
  traitById('weak').cost === 6 && traitById('unfit').cost === 6 &&
  traitById('slowLearner').cost === 6 && traitById('cowardly').cost === 4 &&
  traitById('hemophobic').cost === 5 && traitById('clumsy').cost === 4 &&
  traitById('poorEyesight').cost === 2 && traitById('deaf').cost === 6 &&
  traitById('thinSkinned').cost === 6 && traitById('sickly').cost === 4, '');
check('pointsOf: empty 0, Strong -6, Strong+Weak 0, Strong+Unfit 0',
  pointsOf([]) === 0 && pointsOf(['strong']) === -6 &&
  pointsOf(['strong', 'weak']) === 0 && pointsOf(['strong', 'unfit']) === 0, '');
check('traitsValid: cannot start with negative points (Strong alone illegal)',
  traitsValid([]) && !traitsValid(['strong']) && traitsValid(['strong', 'weak']) &&
  traitsValid(['strong', 'unfit']) && !traitsValid(['athletic']) &&
  traitsValid(['athletic', 'unfit', 'weak']), '');
check('traitsValid rejects duplicates and unknown ids',
  !traitsValid(['weak', 'weak']) && !traitsValid(['notATrait']), '');
check('toggleTrait: on/off round-trip, opposite removes the old one (Strong -> Weak drops Strong)',
  (() => {
    let t = toggleTrait([], 'strong');
    if (JSON.stringify(t) !== JSON.stringify(['strong'])) return false;
    t = toggleTrait(t, 'weak');
    if (JSON.stringify(t) !== JSON.stringify(['weak'])) return false;
    t = toggleTrait(t, 'weak');
    return t.length === 0;
  })(), '');
check('toggleTrait: Handy -> Clumsy drops Handy; Hemophobic has no opposite',
  (() => {
    const t = toggleTrait(['handy'], 'clumsy');
    return JSON.stringify(t) === JSON.stringify(['clumsy']) &&
      toggleTrait(['hemophobic'], 'weak').length === 2;
  })(), '');
check('TRAIT_OPPOSITES covers the 9 pairs + Smoker/Athletic one-way (GĐ15 adds Keen Eyesight/Short Sighted, Keen Hearing/Deaf, Thick/Thin Skinned, Outdoorsman/Prone to Illness; no Hard of Hearing — Clumsy is used instead; GĐ56 adds Smoker -> Athletic)',
  Object.keys(TRAIT_OPPOSITES).length === 19 &&
  TRAIT_OPPOSITES.strong === 'weak' && TRAIT_OPPOSITES.athletic === 'unfit' &&
  TRAIT_OPPOSITES.fastLearner === 'slowLearner' && TRAIT_OPPOSITES.brave === 'cowardly' &&
  TRAIT_OPPOSITES.handy === 'clumsy' &&
  TRAIT_OPPOSITES.keenEyesight === 'poorEyesight' && TRAIT_OPPOSITES.keenHearing === 'deaf' &&
  TRAIT_OPPOSITES.thickSkinned === 'thinSkinned' && TRAIT_OPPOSITES.outdoorsman === 'sickly' &&
  TRAIT_OPPOSITES.smoker === 'athletic' &&
  !traitById('hardOfHearing'), '');

// --- trait effects (real mechanics) ---------------------------------------------
check('Strong: +4 kg carry, +10% damage; Weak: -4 kg, -10% damage',
  carryCapacity(0, true, false) === 16 && carryCapacity(0, false, true) === 8 &&
  approx(traitEffects(['strong']).damageMult, 1.1) &&
  approx(traitEffects(['weak']).damageMult, 0.9) &&
  approx(traitEffects([]).damageMult, 1), '');
check('Athletic: run +5%, fatigue drain x0.8, regen x1.2; Unfit: run x0.95, drain x1.25',
  approx(traitEffects(['athletic']).runSpeedMult, 1.05) &&
  approx(traitEffects(['athletic']).fatigueDrainMult, 0.8) &&
  approx(traitEffects(['athletic']).fatigueRegenMult, 1.2) &&
  approx(traitEffects(['unfit']).runSpeedMult, 0.95) &&
  approx(traitEffects(['unfit']).fatigueDrainMult, 1.25), '');
check('Fast Learner +30% XP, Slow Learner -30% XP',
  approx(traitEffects(['fastLearner']).xpMult, 1.3) &&
  approx(traitEffects(['slowLearner']).xpMult, 0.7) &&
  approx(traitEffects([]).xpMult, 1), '');
check('Handy: craft time x0.85; Clumsy: x1.15',
  approx(traitEffects(['handy']).craftTimeMult, 0.85) &&
  approx(traitEffects(['clumsy']).craftTimeMult, 1.15), '');
check('Brave: panic rise x0.5; Cowardly: x1.5; Outdoorsman: +0.10 fishing',
  approx(traitEffects(['brave']).panicRiseMult, 0.5) &&
  approx(traitEffects(['cowardly']).panicRiseMult, 1.5) &&
  approx(traitEffects(['outdoorsman']).fishingBonus, 0.1) &&
  approx(traitEffects([]).fishingBonus, 0), '');
check('Hemophobic is a real flag the scene checks (effects.has)',
  traitEffects(['hemophobic']).has('hemophobic') && !traitEffects([]).has('hemophobic'), '');

// --- character build -------------------------------------------------------------
check('defaultCharacter: carpenter, no traits, 0 points, startable',
  (() => {
    const d = defaultCharacter();
    return d.occupationId === 'carpenter' && d.traitIds.length === 0 &&
      pointsOf(d.traitIds) === 0 && traitsValid(d.traitIds);
  })(), '');
check('buildCharacter(carpenter): Carpentry 3, everything else 0',
  (() => {
    const b = buildCharacter(defaultCharacter());
    return b.occupation.id === 'carpenter' && b.skills.carpentry.level === 3 &&
      SKILL_IDS.filter((id) => id !== 'carpentry').every((id) => b.skills[id].level === 0);
  })(), '');
check('buildCharacter(chef + handy): Cooking 3, Carpentry 1 (trait bonus)',
  (() => {
    const b = buildCharacter({ occupationId: 'chef', traitIds: ['handy'], shirtColor: 0, accentColor: 0 });
    return b.skills.cooking.level === 3 && b.skills.carpentry.level === 1;
  })(), '');
check('buildCharacter(fisherman + outdoorsman): Fishing 3, Farming 1',
  (() => {
    const b = buildCharacter({ occupationId: 'fisherman', traitIds: ['outdoorsman'], shirtColor: 0, accentColor: 0 });
    return b.skills.fishing.level === 3 && b.skills.farming.level === 1;
  })(), '');
check('buildCharacter(carpenter + handy): Carpentry stays 3 (max of occupation and trait)',
  buildCharacter({ occupationId: 'carpenter', traitIds: ['handy'], shirtColor: 0, accentColor: 0 }).skills.carpentry.level === 3, '');
check('buildCharacter falls back to carpenter for an unknown occupation id',
  buildCharacter({ occupationId: 'nope', traitIds: [], shirtColor: 0, accentColor: 0 }).occupation.id === 'carpenter', '');
check('startingSkills: occupation levels are a floor, not a sum',
  startingSkills('firefighter', []).strength.level === 2 &&
  startingSkills('firefighter', []).fitness.level === 1, '');
check('randomCharacter: 50 seeds all startable, no opposite pairs, known occupation',
  (() => {
    let reason = '';
    for (let seed = 1; seed <= 50 && !reason; seed++) {
      const c = randomCharacter(mulberry32(seed));
      if (!occupationById(c.occupationId)) reason = `bad occ ${c.occupationId}`;
      else if (!traitsValid(c.traitIds)) reason = `invalid traits ${c.traitIds}`;
      else if (!SHIRT_COLORS.some((s) => s.color === c.shirtColor)) reason = 'bad shirt';
      else if (!ACCENT_COLORS.some((s) => s.color === c.accentColor)) reason = 'bad accent';
      else {
        for (const id of c.traitIds) {
          const opp = TRAIT_OPPOSITES[id];
          if (opp && c.traitIds.includes(opp)) reason = `opposites ${id}/${opp}`;
        }
      }
    }
    if (reason) console.log(`    (randomCharacter failure: ${reason})`);
    return reason === '';
  })(), '');
check('appearance palettes: 4 shirts, 3 accents',
  SHIRT_COLORS.length === 4 && ACCENT_COLORS.length === 3, '');
check('bestSkill: carpenter build -> carpentry 3; fresh skills -> strength 0 (never null)',
  (() => {
    const b = bestSkill(buildCharacter(defaultCharacter()).skills);
    const f = bestSkill(freshSkills());
    return b.id === 'carpentry' && b.level === 3 && f.id === 'strength' && f.level === 0;
  })(), '');

// --- XP and levels ------------------------------------------------------------------
check('xpForNext: 100 / 200 / 300 ... 1000 at level 9, Infinity at cap',
  xpForNext(0) === 100 && xpForNext(1) === 200 && xpForNext(9) === 1000 &&
  xpForNext(10) === Infinity, '');
check('gainXp: 250 XP -> 1 level (100 spent, 150 kept toward 200)',
  (() => {
    const s = freshSkills();
    const g = gainXp(s, 'strength', 250);
    return g === 1 && s.strength.level === 1 && s.strength.xp === 150;
  })(), '');
check('gainXp: multi-level jump (level 1 + 1000 XP -> level 4, 250 left)',
  (() => {
    const s = freshSkills();
    gainXp(s, 'strength', 250);
    const g = gainXp(s, 'strength', 1000);
    return g === 3 && s.strength.level === 4 && s.strength.xp === 250;
  })(), '');
check('gainXp: level cap 10 — leftover XP discarded, further XP gains 0 levels',
  (() => {
    const s = freshSkills();
    const g = gainXp(s, 'strength', 100000);
    return g === 10 && s.strength.level === 10 && s.strength.xp === 0 &&
      gainXp(s, 'strength', 500) === 0 && s.strength.level === 10;
  })(), '');
check('gainXp: Fast Learner 1.3x (100 XP -> 130, levels up with 30 left); Slow Learner 0.7x (70, no level)',
  (() => {
    const a = freshSkills();
    const ga = gainXp(a, 'strength', 100, 1.3);
    const b = freshSkills();
    const gb = gainXp(b, 'strength', 100, 0.7);
    return ga === 1 && approx(a.strength.xp, 30) && gb === 0 && approx(b.strength.xp, 70);
  })(), '');
check('gainXp: zero / negative XP gains nothing',
  (() => {
    const s = freshSkills();
    return gainXp(s, 'strength', 0) === 0 && gainXp(s, 'strength', -5) === 0 &&
      s.strength.xp === 0;
  })(), '');
check('skillLevel reads the level (0 default, 3 after carpenter start)',
  skillLevel(freshSkills(), 'carpentry') === 0 &&
  skillLevel(buildCharacter(defaultCharacter()).skills, 'carpentry') === 3, '');
check('MAX_SKILL_LEVEL is 10; 17 skills (GĐ11 adds Aiming + Reloading, GĐ14 adds Electrical + Metalworking + Tailoring, GĐ15 adds Trapping); SKILL_XP pacing values all positive',
  MAX_SKILL_LEVEL === 10 && SKILL_IDS.length === 17 && SKILL_IDS.includes('aiming') && SKILL_IDS.includes('reloading') && SKILL_IDS.includes('electrical') && SKILL_IDS.includes('metalworking') && SKILL_IDS.includes('tailoring') && SKILL_IDS.includes('trapping') &&
  Object.values(SKILL_XP).every((v) => typeof v === 'number' && v > 0), '');
check('SKILL_XP pacing: ~6 kills to Strength 1 (2 hits x 4 + 8 per kill = 16/kill)',
  SKILL_XP.strengthPerHit === 4 && SKILL_XP.strengthPerKill === 8 &&
  100 / (2 * SKILL_XP.strengthPerHit + SKILL_XP.strengthPerKill) < 7, '');

// --- skill effects ------------------------------------------------------------------
check('carry: base 12 kg, +1 kg per Strength level (12 / 17 / 22)',
  carryCapacity(0, false, false) === BASE_CARRY_KG &&
  carryCapacity(5, false, false) === 17 && carryCapacity(10, false, false) === 22, '');
check('Strength damage: +5% per level (x1.0 / x1.2 / x1.5)',
  approx(strengthDamageMult(0), 1) && approx(strengthDamageMult(4), 1.2) &&
  approx(strengthDamageMult(10), 1.5), '');
check('Sprinting: +2% run speed per level (x1.0 / x1.2 at 10)',
  approx(sprintSpeedMult(0), 1) && approx(sprintSpeedMult(10), 1.2), '');
check('Fitness: running fatigue -5%/level (floor x0.5), rest regen +10%/level (x2.0 at 10)',
  approx(fitnessFatigueMult(0), 1) && approx(fitnessFatigueMult(10), 0.5) &&
  approx(fitnessRegenMult(0), 1) && approx(fitnessRegenMult(10), 2), '');
check('Sneaking: not sneaking = x1; sneaking level 0 = x0.6, level 5 = x0.5, level 10 = x0.4 (floor)',
  approx(sneakDetectionMult(false, 10), 1) &&
  approx(sneakDetectionMult(true, 0), 0.6) &&
  approx(sneakDetectionMult(true, 5), 0.5) &&
  approx(sneakDetectionMult(true, 10), 0.4), '');
check('sneak math: a zombie 20m away with 25m sight cannot see a sneaking player (20 / 0.5 = 40 > 25)',
  20 / sneakDetectionMult(true, 5) > 25 && 20 / sneakDetectionMult(false, 5) < 25, '');
check('Lightfooted: hearing x1.0 / x0.6 at 10 (floor)',
  approx(lightfootedHearMult(0), 1) && approx(lightfootedHearMult(10), 0.6), '');
check('Carpentry: timed work -5%/level (floor x0.5); plank HP 30 + 3/level (30 / 39 / 60)',
  approx(carpentryTimeMult(0), 1) && approx(carpentryTimeMult(10), 0.5) &&
  plankHpForLevel(0) === 30 && plankHpForLevel(3) === 39 && plankHpForLevel(10) === 60, '');
check('Cooking: cooked food +5% hunger per level (x1.0 / x1.5 at 10)',
  approx(cookingHungerMult(0), 1) && approx(cookingHungerMult(10), 1.5), '');
check('First Aid: healing +8%/level (x1.0 / x1.4 / x1.8)',
  approx(firstAidHealMult(0), 1) && approx(firstAidHealMult(5), 1.4) &&
  approx(firstAidHealMult(10), 1.8), '');
check('Farming: growth +7%/level (x1.7 at 10), yield +1 per 3 levels (0 / 1 / 3)',
  approx(farmingGrowthMult(10), 1.7) &&
  farmingYieldBonus(0) === 0 && farmingYieldBonus(3) === 1 && farmingYieldBonus(10) === 3, '');
check('Fishing: +3% catch per level (0.03 / 0.30 at 10)',
  approx(fishingLevelBonus(0), 0) && approx(fishingLevelBonus(10), 0.3), '');
check('isCookedFood: cooked_rice / soup / fish_cooked / canned_heated / meat_cooked yes; canned_beans / apple no',
  isCookedFood('cooked_rice') && isCookedFood('soup') && isCookedFood('fish_cooked') &&
  isCookedFood('canned_heated') && isCookedFood('meat_cooked') && !isCookedFood('canned_beans') && !isCookedFood('apple') &&
  COOKED_FOOD_IDS.size === 5, '');

// --- skill effects wired into GĐ4/5/6 systems ---------------------------------------
check('GĐ4 barricade: addPlank with Carpentry 10 plank HP 60 survives 5 shambler hits (10 dmg each)',
  (() => {
    const s = { planks: 0, plankHp: 0, doorHp: 100 };
    addPlank(s, plankHpForLevel(10));
    for (let i = 0; i < 5; i++) applyDoorDamage(s, 10, plankHpForLevel(10));
    if (s.planks !== 1) return false; // broke too early
    applyDoorDamage(s, 10, plankHpForLevel(10));
    return s.planks === 0; // 6th hit breaks it
  })(), '');
check('GĐ4 barricade: level 0 plank (30 HP) breaks on the 3rd hit',
  (() => {
    const s = { planks: 0, plankHp: 0, doorHp: 100 };
    addPlank(s, plankHpForLevel(0));
    applyDoorDamage(s, 10, plankHpForLevel(0));
    applyDoorDamage(s, 10, plankHpForLevel(0));
    if (s.planks !== 1) return false; // broke too early
    applyDoorDamage(s, 10, plankHpForLevel(0));
    return s.planks === 0;
  })(), '');
check('GĐ4 barricade: removePlank re-arms the next plank at the carpentry HP',
  (() => {
    const s = { planks: 0, plankHp: 0, doorHp: 100 };
    addPlank(s, plankHpForLevel(10));
    addPlank(s, plankHpForLevel(10));
    removePlank(s, plankHpForLevel(10));
    return s.planks === 1 && s.plankHp === 60;
  })(), '');
check('GĐ5 farming: 1 day of wet cabbage grows 1/7 at Farming 0, 1.7x faster at Farming 10',
  (() => {
    const a = freshPlot(0, 0);
    a.crop = 'cabbage';
    a.water = 100;
    tickPlot(a, 1440, 0);
    const b = freshPlot(0, 0);
    b.crop = 'cabbage';
    b.water = 100;
    tickPlot(b, 1440, 10);
    return approx(a.progress, 1 / 7) && approx(b.progress, (1 / 7) * 1.7);
  })(), '');
check('GĐ5 harvest: cabbage rng 0.99 yields 3 at Farming 0, 4 at Farming 3, 6 at Farming 10',
  harvestYield('cabbage', () => 0.99, 0) === 3 &&
  harvestYield('cabbage', () => 0.99, 3) === 4 &&
  harvestYield('cabbage', () => 0.99, 10) === 6, '');
check('GĐ5 fishing: fixed roll 0.5 at noon misses at Fishing 0, catches at Fishing 10 (GĐ70: rollCatch now returns { id, size })',
  rollCatch(() => 0.5, 12, 0) === null && rollCatch(() => 0.5, 12, 10)?.id === 'fish_roach', '');
check('GĐ5 fishing: Outdoorsman +0.10 turns a 0.4 roll at noon into a catch',
  rollCatch(() => 0.4, 12, 0, 0) === null && rollCatch(() => 0.4, 12, 0, 0.1) !== null, '');
check('GĐ5 fishing: fishChance caps at 0.85 (dawn + Fishing 10 + Outdoorsman)',
  approx(fishChance(6, 10, 0.1), 0.85), '');
check('GĐ6 healing: bandaged scratch heals 1.4x faster at First Aid 5 than at 0',
  (() => {
    const w = {
      id: 0, part: 'chest', type: 'scratch', startMin: 0, heal: 0,
      bandaged: true, dirt: 0, disinfected: false, stitched: false,
      splinted: false, infection: 0,
    };
    const r0 = healRatePerHour(w, 0);
    const r5 = healRatePerHour(w, 5);
    return r0 > 0 && approx(r5 / r0, 1.4);
  })(), '');

// --- panic ---------------------------------------------------------------------------
check('PANIC constants: rise 8/s, decay 15/s, range 10m, show at 25',
  PANIC.risePerSec === 8 && PANIC.decayPerSec === 15 &&
  PANIC.range === 10 && PANIC.showAt === 25, '');
check('panic damage: 0 panic = full damage; 100 panic = -20% (Brave -10%, Cowardly -30%); 50 panic = half',
  approx(panicDamageMult(0, false, false), 1) &&
  approx(panicDamageMult(100, false, false), 0.8) &&
  approx(panicDamageMult(100, true, false), 0.9) &&
  approx(panicDamageMult(100, false, true), 0.7) &&
  approx(panicDamageMult(50, false, false), 0.9), '');

// --- scene wiring (source checks) ----------------------------------------------------
const mapScene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const mainTs = readFileSync('src/main.ts', 'utf8');
const creation = readFileSync('src/scenes/CreationScene.ts', 'utf8');
check('MapScene reads the creation choice from the registry and builds the character',
  mapScene.includes("registry.get('character')") && mapScene.includes('buildCharacter('), '');
check('MapScene has the skills panel (L): openSkills / closeSkills / buildSkillsPanel',
  mapScene.includes('openSkills') && mapScene.includes('closeSkills') &&
  mapScene.includes('buildSkillsPanel') && mapScene.includes('skillsPanel'), '');
check('MapScene wires sneak (C key, sneaking flag, sneakDetectionMult, lightfootedHearMult)',
  // Mobile refactor: the C key is now read via the shared keyJustDown('C')
  // helper (keyboard + touch feed one VirtualInput) instead of raw JustDown.
  // controls-rework: sneak moved M -> C (Zomboid C).
  (mapScene.includes('this.keys.C') || mapScene.includes("keyJustDown('C')")) && mapScene.includes('this.sneaking') &&
  mapScene.includes('sneakDetectionMult') && mapScene.includes('lightfootedHearMult'), '');
check('MapScene wires XP gains (gainSkillXp on hits, kills, running, sneaking, crafting, cooking, treatment, farming, fishing)',
  mapScene.includes('gainSkillXp') &&
  mapScene.includes("gainSkillXp('strength', SKILL_XP.strengthPerHit)") &&
  mapScene.includes("gainSkillXp('strength', SKILL_XP.strengthPerKill)") &&
  mapScene.includes("gainSkillXp('fitness', dt * SKILL_XP.fitnessPerSec)") &&
  mapScene.includes("gainSkillXp('sneaking', dt * SKILL_XP.sneakingPerSec)") &&
  mapScene.includes("gainSkillXp('cooking', SKILL_XP.cookingPerDish)") &&
  mapScene.includes("gainSkillXp('firstAid', SKILL_XP.firstAidPerTreat)") &&
  mapScene.includes("gainSkillXp('farming', SKILL_XP.farmingHarvest)") &&
  mapScene.includes("gainSkillXp('fishing', FISHING_XP_BY_SIZE[caught.size])"), ''); // GĐ70: XP scales by fish size
check('MapScene wires skill effects (carry, damage, speed, fatigue, carpentry time, plank HP, cooking, healing, growth, yield, catch)',
  mapScene.includes('carryCapacity(') && mapScene.includes('strengthDamageMult(') &&
  mapScene.includes('sprintSpeedMult(') && mapScene.includes('fitnessFatigueMult(') &&
  mapScene.includes('fitnessRegenMult(') && mapScene.includes('carpentryTimeMult(') &&
  mapScene.includes('plankHpForLevel(') && mapScene.includes('cookingHungerMult(') &&
  mapScene.includes('skillLevel(this.character.skills, \'firstAid\')') &&
  mapScene.includes('tickPlot(p, gmin, farmLv, seasonMult)') && // GĐ8: winter stops growth
  mapScene.includes('harvestYield(cid, Math.random, skillLevel(this.character.skills, \'farming\'), p.fertilized === true)') && // GĐ52: fertilizer adds +1 yield
  mapScene.includes('rollCatch('), '');
check('MapScene wires panic (tickPanic, addPanic, panicDamageMult, Hemophobic +30)',
  mapScene.includes('tickPanic') && mapScene.includes('addPanic(30)') &&
  mapScene.includes('panicDamageMult(') && mapScene.includes("has('hemophobic')"), '');
check('MapScene death screen shows occupation + best skill + "Nhân vật mới" (N)',
  mapScene.includes('this.character.occupation.name') &&
  mapScene.includes('bestSkill(this.character.skills)') &&
  mapScene.includes("scene.start('CreationScene')"), '');
check('MapScene draws the ninja in the chosen shirt / accent colours',
  mapScene.includes('this.shirtColor') && mapScene.includes('this.accentColor'), '');
check('main.ts boots MenuScene -> CreationScene -> MapScene (GĐ10 menu first)',
  mainTs.includes('MenuScene') && mainTs.includes('scene: [MenuScene, CreationScene, MapScene]'), '');
check('CreationScene enforces the point rule (pointsOf / traitsValid) and random + start',
  creation.includes('pointsOf') && creation.includes('traitsValid') &&
  creation.includes('randomCharacter') && creation.includes("registry.set('character'"), '');

// --- summary -----------------------------------------------------------------------------
try { unlinkSync(out); } catch { /* already gone */ }
console.log(fail === 0 ? '\nGĐ7 ALL OK' : `\nGĐ7 ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
