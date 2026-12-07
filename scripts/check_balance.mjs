// fix-balance self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the difficulty-rebalance work:
//   B1  hunger/thirst drain near vanilla (24h / 32h to empty),
//       moodle thresholds untouched, starter food + water in the kit
//   B2  sparser spawns (nearSpawnFrac 0.15, 100m clear ring),
//       totals per difficulty untouched
//   B3  clothing bite/scratch defence (values, condition scaling,
//       downgrade in rollHitWound, Knox odds untouched)
//   B7  no more exhaustion death spiral (fatigue 0 no longer slows
//       walking, injured speed floor 0.65, fast idle recovery)
//   B4  starter flashlight in the kit
// Run: node scripts/check_balance.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'balance-bundle.mjs');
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
const seqRng = (values) => {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)];
};
const mulberry32 = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const {
  SURVIVAL, POP, MED, ITEM_DEFS, makeItem, freshMedical, addWound,
  speedMult, rollHitWound, clothingDefence,
} = M;

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const moodlesSrc = readFileSync('src/moodles.ts', 'utf8');

// --- B1: hunger / thirst drain near vanilla ---------------------------------
// hours to empty = 100 / (drainPerMin * 60)
const hungerHours = 100 / (SURVIVAL.hungerDrainPerMin * 60);
const thirstHours = 100 / (SURVIVAL.thirstDrainPerMin * 60);
check('B1: hunger 100->0 in ~24 game-hours (was 14)', approx(hungerHours, 24), hungerHours);
check('B1: thirst 100->0 in ~32 game-hours (was 10; vanilla ~35h at 2.875%/h)',
  approx(thirstHours, 32), thirstHours);
check('B1: moodle thresholds untouched (hungry/thirsty at 45/30/15)',
  moodlesSrc.includes('inp.hunger < 45') && moodlesSrc.includes('inp.hunger < 30') &&
  moodlesSrc.includes('inp.hunger < 15') && moodlesSrc.includes('inp.thirst < 45') &&
  moodlesSrc.includes('inp.thirst < 30') && moodlesSrc.includes('inp.thirst < 15'), '');
check('B1: starter food/water restore values unchanged (can +30, bottle +40)',
  ITEM_DEFS.canned_food?.hunger === 30 && ITEM_DEFS.water?.thirst === 40, '');

// --- B1 + B4: starting kit ----------------------------------------------------
check('B1/B4: fresh kit adds 1 canned food + 1 water + 1 flashlight (next to the GĐ82 pistol)',
  scene.includes("this.inventory.add(makeItem('canned_food'))") &&
  scene.includes("this.inventory.add(makeItem('water'))") &&
  scene.includes("this.inventory.add(makeItem('flashlight'))"), '');
const kitWeight =
  ITEM_DEFS.katana.weight + ITEM_DEFS.pistol_9mm.weight + 15 * ITEM_DEFS.ammo_9mm.weight +
  ITEM_DEFS.canned_food.weight + ITEM_DEFS.water.weight + ITEM_DEFS.flashlight.weight;
check('B1/B4: kit weighs 4.65 kg (katana 1.5 + pistol 1.0 + ammo 0.15 + can 0.6 + water 1.0 + torch 0.4)',
  approx(kitWeight, 4.65), kitWeight);
check('B1/B4: heaviest occupation kit (mechanic 3.2 kg) still totals < 8 kg min capacity (Weak)',
  kitWeight + 3.2 < 8, kitWeight + 3.2);
check('B4: flashlight is a real light (light 0.4, burns out over time)',
  (ITEM_DEFS.flashlight?.light ?? 0) > 0 && (ITEM_DEFS.flashlight?.burnPerMin ?? 0) > 0, '');

// --- B2: sparser spawns -------------------------------------------------------
check('B2: nearSpawnFrac 0.15 (was 0.35)', POP.nearSpawnFrac === 0.15, POP.nearSpawnFrac);
check('B2: spawnMinPlayerDist 100m (was 60)', POP.spawnMinPlayerDist === 100, POP.spawnMinPlayerDist);
check('B2: totals untouched — Normal 200 zombies, cap 400',
  POP.initial === 200 && POP.cap === 400, `${POP.initial}/${POP.cap}`);
check('B2: near ring is 100-300m (radius unchanged)', POP.nearSpawnRadius === 300, POP.nearSpawnRadius);
// Expected near-spawn zombies inside a 250m disc: 200 * 0.15 in the
// 100-300m annulus, of which (250^2-100^2)/(300^2-100^2) fall inside
// 250m. Was ~48 with 0.35/60m; now ~20.
const nearInDisc =
  200 * POP.nearSpawnFrac * ((250 * 250 - 100 * 100) / (300 * 300 - 100 * 100));
check('B2: expected near-spawn zombies in a 250m disc ~20 (was ~48)',
  nearInDisc < 25, nearInDisc);

// --- B3: clothing bite/scratch defence ---------------------------------------
const garments = ['coat_leather', 'jacket', 'sweater', 'raincoat', 'ao_mua', 'tshirt'];
check('B3: all 6 garments list bite + scratch defence in (0, 1)',
  garments.every((g) => {
    const d = ITEM_DEFS[g];
    return d && d.biteDefence > 0 && d.biteDefence < 1 && d.scratchDefence > 0 && d.scratchDefence < 1;
  }), '');
check('B3: defence ordered vanilla-style — leather > jacket > sweater > raincoat > ao_mua > tshirt (bite)',
  ITEM_DEFS.coat_leather.biteDefence > ITEM_DEFS.jacket.biteDefence &&
  ITEM_DEFS.jacket.biteDefence > ITEM_DEFS.sweater.biteDefence &&
  ITEM_DEFS.sweater.biteDefence > ITEM_DEFS.raincoat.biteDefence &&
  ITEM_DEFS.raincoat.biteDefence > ITEM_DEFS.ao_mua.biteDefence &&
  ITEM_DEFS.ao_mua.biteDefence > ITEM_DEFS.tshirt.biteDefence, '');
check('B3: leather coat 0.6 bite / 0.8 scratch, t-shirt 0.05 / 0.15',
  ITEM_DEFS.coat_leather.biteDefence === 0.6 && ITEM_DEFS.coat_leather.scratchDefence === 0.8 &&
  ITEM_DEFS.tshirt.biteDefence === 0.05 && ITEM_DEFS.tshirt.scratchDefence === 0.15, '');
const leather = clothingDefence(ITEM_DEFS.coat_leather, { condition: 100 });
check('B3: clothingDefence pristine leather = { bite 0.6, scratch 0.8 }',
  approx(leather.bite, 0.6) && approx(leather.scratch, 0.8), JSON.stringify(leather));
const tornLeather = clothingDefence(ITEM_DEFS.coat_leather, { condition: 50 });
check('B3: torn (50%) leather defends half as well (condition-scaled, like warmth)',
  approx(tornLeather.bite, 0.3) && approx(tornLeather.scratch, 0.4), JSON.stringify(tornLeather));
check('B3: no-defence garment defends 0',
  JSON.stringify(clothingDefence({}, { condition: 100 })) === JSON.stringify({ bite: 0, scratch: 0 }), '');
// Deterministic downgrade rolls. rng order in rollHitWound (normal
// skin): part, fracture, noWound, wound-type, defence.
const leatherDef = { bite: 0.6, scratch: 0.8 };
const biteSeq = [0.1, 0.5, 0.5, 0.9, 0.5]; // bite, defence roll 0.5 < 0.6
check('B3: leather downgrades a bite to a laceration',
  rollHitWound('shambler', seqRng(biteSeq), 'normal', leatherDef).wound === 'laceration' &&
  rollHitWound('shambler', seqRng(biteSeq), 'normal', leatherDef).blockedByClothing === true, '');
check('B3: same roll with no clothing stays a bite',
  rollHitWound('shambler', seqRng(biteSeq), 'normal').wound === 'bite', '');
check('B3: leather blocks a scratch outright (no wound)',
  rollHitWound('shambler', seqRng([0.1, 0.5, 0.5, 0.1, 0.1]), 'normal', leatherDef).wound === null, '');
check('B3: leather downgrades a laceration to a scratch (mean defence 0.7, roll 0.5)',
  rollHitWound('shambler', seqRng([0.1, 0.5, 0.5, 0.7, 0.5]), 'normal', leatherDef).wound === 'scratch', '');
check('B3: Knox odds per wound type UNCHANGED (7% / 25% / 100%)',
  MED.knoxChance.scratch === 0.07 && MED.knoxChance.laceration === 0.25 && MED.knoxChance.bite === 1.0, '');
check('B3: zombie wound-type roll UNCHANGED (shambler 60/25/15)',
  MED.woundType.shambler.scratch === 0.6 && MED.woundType.shambler.laceration === 0.25 &&
  MED.woundType.shambler.bite === 0.15, '');
// Monte-Carlo: P(Knox) per landed shambler hit, leather vs bare.
// No defence: 0.75 * (0.6*0.07 + 0.25*0.25 + 0.15*1.0) ≈ 0.191.
// Leather must cut it by at least a third.
const knoxProb = (def, n = 5000) => {
  const rng = mulberry32(12345);
  let knox = 0;
  for (let i = 0; i < n; i++) {
    const r = rollHitWound('shambler', rng, 'normal', def);
    if (r.wound) knox += MED.knoxChance[r.wound];
  }
  return knox / n;
};
const knoxBare = knoxProb({ bite: 0, scratch: 0 });
const knoxLeather = knoxProb(leatherDef);
check(`B3: leather coat cuts P(Knox)/hit by >= a third (bare ${knoxBare.toFixed(3)} -> leather ${knoxLeather.toFixed(3)})`,
  knoxBare > 0.15 && knoxBare < 0.24 && knoxLeather < knoxBare * 0.67,
  `${knoxBare.toFixed(3)} -> ${knoxLeather.toFixed(3)}`);
check('B3: scene passes worn-clothing defence into the wound roll',
  scene.includes('clothingDefence(itemDef(outer), outer)'), '');

// --- B7: no more exhaustion death spiral -------------------------------------
check('B7: fatigue 0 no longer slows walking (fatigueSlowMult 1.0, was 0.6)',
  SURVIVAL.fatigueSlowMult === 1.0, SURVIVAL.fatigueSlowMult);
check('B7: injured speed floor 0.65 (was 0.3)', MED.minSpeedMult === 0.65, MED.minSpeedMult);
check('B7: standing still recovers fatigue 4x faster (0.5/min, was 0.125)',
  SURVIVAL.idleFatigueRegenPerMin === 0.5, SURVIVAL.idleFatigueRegenPerMin);
check('B7: day-long fatigue drain unchanged (~16h awake to empty)',
  approx(SURVIVAL.fatigueDrainPerMin, 100 / (16 * 60)), SURVIVAL.fatigueDrainPerMin);
// Worst injured state: fractured leg + bite on the other leg
// (pain 40 + 35 = 75, heavy pain) — raw mult 0.5 * 0.9 * 0.8 = 0.36,
// clamped to the floor. Unchanged: an unhurt player walks at x1.
const worst = freshMedical();
addWound(worst, 'fracture', 'legL', 0, () => 1);
addWound(worst, 'bite', 'legR', 0, () => 1);
check('B7: worst injured speedMult is the 0.65 floor (fracture + bite + heavy pain)',
  approx(speedMult(worst), 0.65), speedMult(worst));
check('B7: unhurt speedMult is still 1', approx(speedMult(freshMedical()), 1), '');
const worstWalk = SURVIVAL.walkSpeed * SURVIVAL.fatigueSlowMult * speedMult(worst);
const nightChase = SURVIVAL.zombieChaseSpeed * SURVIVAL.zombieNightSpeedMult;
check(`B7: worst-case exhausted+injured walk ${worstWalk.toFixed(2)} m/s still outruns a night shambler chase (${nightChase.toFixed(2)} m/s)`,
  worstWalk > nightChase, worstWalk);

console.log(`\ncheck_balance: ${total - fail}/${total} passed`);
process.exit(fail ? 1 : 0);
