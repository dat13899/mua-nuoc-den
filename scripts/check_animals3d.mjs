// loop6-animals check (node, no browser): live wild animals for
// the 3D game — rabbits + deer (+ fawns in the herd) that graze,
// flee, sleep at night, leave a butcherable carcass, and feed the
// trap density bonus with real animals. Runtime test of the pure
// module src/renderer3d/animals3d.ts (bundled with esbuild, same
// pattern as check_forage3d.mjs) + static wiring asserts on
// src/renderer3d/main3d.ts / world3d.ts and README.md (main3d
// touches document/THREE/WebGL at top level, so the DOM wiring
// itself is asserted statically; the eye-check after deploy covers
// the real behaviour).
//
// What it pins (numbers mirror the old 2D design, GĐ74–GĐ81):
// - HP rabbit 10 / deer 40 / fawn 15; flee speed 5.5 / 7.0 / 4.5
//   m/s (deer outruns a sprinting player, fawn does not); flee
//   radius rabbit 8 / deer 12 / fawn 8 m (brief "~8m" — 2D uses
//   12/18/12, scaled down for the dense 3D districts); calm
//   radius 20/25/20 m, calm time 3 s;
// - rabbits per zone 5 + 1 per erosion stage (5–9: day 1 -> 5,
//   day 31 -> 6, 61 -> 7, 121 -> 8, 241 -> 9); one herd per zone:
//   exactly 1 buck + 2–3 does + 1–2 fawns (4–6 animals);
// - graze (deer/fawns only): 40% on grass by day, 10–30 s, -2 m
//   alert; sleep (all species): 50% at night 22:00–05:00,
//   150–450 s, -4 m alert, wakes at daybreak; loud noise wakes a
//   sleeper only (wandering/grazing animals ignore noise);
// - herd alarm: a fleeing deer alarms mates within 25 m; rabbits
//   are solitary (no alarm); fawns stay within 8 m of mother;
// - butcher: rabbit 2 meat + 1 rabbit_pelt + 1 sinew; deer 6 meat
//   + 1 deer_hide + 2 sinew + 5 bone; fawn 2 meat + 1 rabbit_pelt
//   + 1 sinew; needs Katana/Rìu (no knife item in 3D); meat is
//   raw_meat, spoil 2 days (cooking3d table);
// - traps: +5% per live animal within 25 m (cap +15%) — counted
//   on real animals, not an abstract number;
// - save: per-zone snapshot/merge (gen-vanish pattern); old saves
//   without `animals` spawn fresh, no version bump.
// Fail-on-old: FAILS on master fc7100f (no animals3d.ts at all).
// Run: node scripts/check_animals3d.mjs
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

// --- bundle the pure module (fail-on-old: missing on master fc7100f) ---
const out = join(tmpdir(), 'check-animals3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-animals3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: animals3d module missing/unbundlable (old code has no live animals): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.tickAnimal3D !== 'function' || typeof M.butcherYield3D !== 'function') {
  console.log('FAIL: animals3d exports missing (tickAnimal3D / butcherYield3D)');
  process.exit(1);
}
const {
  ANIMALS3D, ANIMAL_HP_3D, ANIMAL_NAME_3D, ANIMAL_SPEC_3D,
  BUTCHER_TOOL_IDS_3D,
  animalHash3D, animalSpec3D, animalThreat3D, butcherYield3D,
  butcherYieldText3D, carcassesForZone, countAnimalsNear3D,
  findButcherTool3D, herdAlarmThreat3D, herdSize3D, isAnimalNightHour3D,
  mergeAnimalSave, mergeCarcassSave, newAnimal3D, noiseStartleThreat3D,
  pickAnimalSpawn3D, pickFawnNearDoe3D, pickHerdComposition3D,
  pruneCarcasses3D, rabbitCountForDay3D, snapshotAnimalStore,
  snapshotCarcassStore, animalsForZone, tickAnimal3D,
  tryButcherInteract3D,
  TRAPS3D, trapAnimalBonus3D, SPOIL_DAYS_3D, createSpatialIndex,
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

/** A fresh animal literal for step tests (seed varies the rolls). */
function mkAnimal(kind, seed, x = 0, z = 0, state = 'wander') {
  return {
    id: 1, kind, x, z, vx: 0, vz: 0,
    hp: ANIMAL_HP_3D[kind], alive: true, state,
    tx: x, tz: z, retarget: 0, phase: 0, seed,
    fleeT: 0, calmT: 0, grazeT: 0, grazeRolls: 0, sleepT: 0, sleepRolls: 0,
  };
}

/** Base tick context: player far away, no zombies, open ground. */
function baseCtx(over = {}) {
  return {
    px: 1000, pz: 1000, zombies: [],
    isBlocked: () => false,
    isGrass: () => true,
    isNight: false, noises: [], alarms: [],
    ...over,
  };
}

// --- constants ------------------------------------------------------------
check('HP: rabbit 10 / deer 40 / fawn 15 (2D + brief)',
  ANIMAL_HP_3D.rabbit === 10 && ANIMAL_HP_3D.deer === 40 && ANIMAL_HP_3D.fawn === 15, '');
check('flee speed: rabbit 5.5 / deer 7.0 / fawn 4.5 (deer outruns a sprinting player 6.5)',
  approx(ANIMAL_SPEC_3D.rabbit.fleeSpeed, 5.5) && approx(ANIMAL_SPEC_3D.deer.fleeSpeed, 7.0) &&
  approx(ANIMAL_SPEC_3D.fawn.fleeSpeed, 4.5), '');
check('flee radius: rabbit 8 / deer 12 / fawn 8 m (brief ~8m; 2D 12/18/12 scaled down for 3D)',
  ANIMAL_SPEC_3D.rabbit.fleeRadius === 8 && ANIMAL_SPEC_3D.deer.fleeRadius === 12 &&
  ANIMAL_SPEC_3D.fawn.fleeRadius === 8, '');
check('wander speed 0.8/1.2/1.0, calm radius 20/25/20, calm time 3s (2D)',
  approx(ANIMAL_SPEC_3D.rabbit.wanderSpeed, 0.8) && approx(ANIMAL_SPEC_3D.deer.wanderSpeed, 1.2) &&
  approx(ANIMAL_SPEC_3D.fawn.wanderSpeed, 1.0) &&
  ANIMAL_SPEC_3D.rabbit.calmRadius === 20 && ANIMAL_SPEC_3D.deer.calmRadius === 25 &&
  ANIMAL_SPEC_3D.rabbit.calmTimeSec === 3 && ANIMAL_SPEC_3D.deer.calmTimeSec === 3, '');
check('ANIMALS3D: sleep 22-05, chance 0.5, 150-450s, -4m; graze 0.4, 10-30s, -2m (2D)',
  ANIMALS3D.sleepStartHour === 22 && ANIMALS3D.sleepEndHour === 5 && ANIMALS3D.sleepChance === 0.5 &&
  ANIMALS3D.sleepMinSec === 150 && ANIMALS3D.sleepMaxSec === 450 && ANIMALS3D.sleepAlertPenaltyM === 4 &&
  ANIMALS3D.grazeChance === 0.4 && ANIMALS3D.grazeMinSec === 10 && ANIMALS3D.grazeMaxSec === 30 &&
  ANIMALS3D.grazeAlertPenaltyM === 2, '');
check('ANIMALS3D: butcher 10/20/10 game-minutes, reach 2.8m, +25 XP, herd 15m / alarm 25m',
  ANIMALS3D.butcherMinutes.rabbit === 10 && ANIMALS3D.butcherMinutes.deer === 20 &&
  ANIMALS3D.butcherMinutes.fawn === 10 && ANIMALS3D.butcherReach === 2.8 &&
  ANIMALS3D.xpPerButcher === 25 && ANIMALS3D.herdRadius === 15 && ANIMALS3D.herdAlarmRadius === 25, '');

// --- spawn counts -----------------------------------------------------------
check('rabbitCountForDay3D: day 1 -> 5, 31 -> 6, 61 -> 7, 121 -> 8, 241/500 -> 9 (5 + 1/stage)',
  rabbitCountForDay3D(1) === 5 && rabbitCountForDay3D(30) === 5 &&
  rabbitCountForDay3D(31) === 6 && rabbitCountForDay3D(61) === 7 &&
  rabbitCountForDay3D(121) === 8 && rabbitCountForDay3D(241) === 9 && rabbitCountForDay3D(500) === 9, '');
{
  const rnd = mulberry32(901);
  let ok = true, min = 99, max = 0;
  for (let i = 0; i < 500; i++) {
    const c = pickHerdComposition3D(rnd);
    if (c.bucks !== 1 || c.does < 2 || c.does > 3 || c.fawns < 1 || c.fawns > 2) ok = false;
    min = Math.min(min, herdSize3D(c)); max = Math.max(max, herdSize3D(c));
  }
  check('herd: always 1 buck + 2-3 does + 1-2 fawns (4-6 animals)', ok && min === 4 && max === 6, `size ${min}-${max}`);
}
check('isAnimalNightHour3D: 22/0/4 night, 5/12/21 day',
  isAnimalNightHour3D(22) && isAnimalNightHour3D(0) && isAnimalNightHour3D(4) &&
  !isAnimalNightHour3D(5) && !isAnimalNightHour3D(12) && !isAnimalNightHour3D(21), '');

// --- threat -----------------------------------------------------------------
check('animalThreat3D: player at 5m scares a rabbit (radius 8), at 9m does not',
  !!animalThreat3D(mkAnimal('rabbit', 1), 5, 0, [], animalSpec3D('rabbit')) &&
  !animalThreat3D(mkAnimal('rabbit', 1), 9, 0, [], animalSpec3D('rabbit')), '');
check('animalThreat3D: player at 10m scares a deer (radius 12), at 13m does not',
  !!animalThreat3D(mkAnimal('deer', 1), 10, 0, [], animalSpec3D('deer')) &&
  !animalThreat3D(mkAnimal('deer', 1), 13, 0, [], animalSpec3D('deer')), '');
check('animalThreat3D: a zombie at 5m scares a rabbit (zombies never chase, only scare)',
  !!animalThreat3D(mkAnimal('rabbit', 1), 1000, 1000, [{ x: 5, z: 0, alive: true }], animalSpec3D('rabbit')), '');
check('animalThreat3D: a dead zombie does not scare',
  !animalThreat3D(mkAnimal('rabbit', 1), 1000, 1000, [{ x: 5, z: 0, alive: false }], animalSpec3D('rabbit')), '');
check('animalThreat3D: sleeping deer spots the player 4m later (12 -> 8)',
  !!animalThreat3D(mkAnimal('deer', 1, 0, 0, 'sleep'), 7, 0, [], animalSpec3D('deer')) &&
  !animalThreat3D(mkAnimal('deer', 1, 0, 0, 'sleep'), 9, 0, [], animalSpec3D('deer')), '');
check('animalThreat3D: grazing deer spots the player 2m later (12 -> 10)',
  !!animalThreat3D(mkAnimal('deer', 1, 0, 0, 'graze'), 9, 0, [], animalSpec3D('deer')) &&
  !animalThreat3D(mkAnimal('deer', 1, 0, 0, 'graze'), 11, 0, [], animalSpec3D('deer')), '');
check('herdAlarmThreat3D: mate within 25m shares the threat; 30m away does not',
  !!herdAlarmThreat3D([{ x: 0, z: 0, tx: 100, tz: 0 }], 20, 0) &&
  !herdAlarmThreat3D([{ x: 0, z: 0, tx: 100, tz: 0 }], 30, 0), '');
check('noiseStartleThreat3D: noise in radius reaches the animal; out of radius does not',
  !!noiseStartleThreat3D([{ x: 10, z: 0, radius: 50 }], 0, 0) &&
  !noiseStartleThreat3D([{ x: 60, z: 0, radius: 50 }], 0, 0), '');

// --- threat via zombie index (O1a) -----------------------------------------
// Same threat as the full scan, but only candidates in the animal's
// cells are measured: 19 animals x up to 250 zombies ~= 4750 hypot
// per frame before, a handful of candidates after.
/** Live-only index from a zombies array (same rule as S3: only live zombies are inserted). */
function indexOfZombies(zs) {
  const idx = createSpatialIndex(25);
  zs.forEach((z, i) => { if (z.alive !== false) idx.insert(i, z.x, z.z); });
  return idx;
}
const sameThreat = (t1, t2) => JSON.stringify(t1) === JSON.stringify(t2);
{
  // Fixed fixture: in-range, out-of-range, exactly-on-boundary, dead, far.
  const zs = [
    { x: 5, z: 0, alive: true },    // in range (nearest)
    { x: 6, z: 6, alive: true },    // ~8.49: out for rabbit, in for deer
    { x: -7, z: 0, alive: true },   // in range, farther
    { x: 8, z: 0, alive: true },    // exactly at rabbit zr=8: must NOT scare
    { x: 3, z: 0, alive: false },   // dead + closest: must NOT scare
    { x: 100, z: 100, alive: true },
    { x: -20, z: -20, alive: true },
  ];
  const idx = indexOfZombies(zs);
  const spec = (k) => animalSpec3D(k);
  check('animalThreat3D+index: rabbit picks the nearest live zombie (5,0), ignores dead (3,0) + boundary (8,0)',
    sameThreat(animalThreat3D(mkAnimal('rabbit', 1), 1000, 1000, zs, spec('rabbit'), idx), { x: 5, z: 0 }), '');
  check('animalThreat3D+index: deer also picks (5,0); (6,6) is in deer range but farther',
    sameThreat(animalThreat3D(mkAnimal('deer', 1), 1000, 1000, zs, spec('deer'), idx), { x: 5, z: 0 }), '');
  check('animalThreat3D+index: sleeping rabbit is safe (zr 8-4=4, dead at 3m ignored)',
    animalThreat3D(mkAnimal('rabbit', 1, 0, 0, 'sleep'), 1000, 1000, zs, spec('rabbit'), idx) === null, '');
  check('animalThreat3D+index: sleeping deer still flees the 5m zombie (zr 10-4=6)',
    sameThreat(animalThreat3D(mkAnimal('deer', 1, 0, 0, 'sleep'), 1000, 1000, zs, spec('deer'), idx), { x: 5, z: 0 }), '');
  check('animalThreat3D+index: grazing deer picks (5,0) (zr 10-2=8)',
    sameThreat(animalThreat3D(mkAnimal('deer', 1, 0, 0, 'graze'), 1000, 1000, zs, spec('deer'), idx), { x: 5, z: 0 }), '');
  check('animalThreat3D+index: zombie exactly at the flee radius does NOT scare (query returns <=, re-filter is <)',
    animalThreat3D(mkAnimal('rabbit', 1), 1000, 1000, [{ x: 8, z: 0, alive: true }], spec('rabbit'), indexOfZombies([{ x: 8, z: 0, alive: true }])) === null, '');
  check('animalThreat3D+index: stale dead entry in the index does not scare (alive guard)',
    (() => {
      const stale = createSpatialIndex(25);
      stale.insert(0, 3, 0);
      return animalThreat3D(mkAnimal('rabbit', 1), 1000, 1000, [{ x: 3, z: 0, alive: false }], spec('rabbit'), stale) === null;
    })(), '');
  // Randomised agreement: 250 zombies + 19 animals (audit's worst case),
  // index vs full scan must agree for every animal/kind/state.
  const rnd = mulberry32(1337);
  const bigZs = [];
  for (let i = 0; i < 250; i++) {
    bigZs.push({ x: (rnd() * 2 - 1) * 200, z: (rnd() * 2 - 1) * 200, alive: rnd() > 0.1 });
  }
  const bigIdx = indexOfZombies(bigZs);
  let agree = true;
  const kinds = ['rabbit', 'deer', 'fawn'];
  const states = ['wander', 'graze', 'sleep'];
  for (let i = 0; i < 19; i++) {
    const a = mkAnimal(kinds[i % 3], 100 + i, (rnd() * 2 - 1) * 200, (rnd() * 2 - 1) * 200, states[i % 3]);
    const sp = spec(a.kind);
    if (!sameThreat(
      animalThreat3D(a, 1000, 1000, bigZs, sp, bigIdx),
      animalThreat3D(a, 1000, 1000, bigZs, sp),
    )) { agree = false; break; }
  }
  check('animalThreat3D+index: agrees with the full scan for 19 animals x 250 zombies (seeded)', agree, '');
  check('tickAnimal3D+index: deer flees a 5m zombie through the index path',
    (() => {
      const a = mkAnimal('deer', 7);
      const fled = tickAnimal3D(a, 1, baseCtx({
        px: 1000, pz: 1000,
        zombies: [{ x: 5, z: 0, alive: true }],
        zombieIndex: indexOfZombies([{ x: 5, z: 0, alive: true }]),
      }));
      return fled === 'fled' && a.state === 'flee';
    })(), '');
}

// --- the step: flee / calm ---------------------------------------------------

// --- the step: flee / calm ---------------------------------------------------
{
  const a = mkAnimal('rabbit', 3);
  const fled = tickAnimal3D(a, 1, baseCtx({ px: 5, pz: 0 }));
  check('tick: player at 5m -> rabbit flees (returns fled) and runs AWAY from the player',
    fled === 'fled' && a.state === 'flee' && a.x < 0, `x=${a.x.toFixed(2)} state=${a.state}`);
}
{
  const a = mkAnimal('deer', 3);
  a.state = 'flee'; a.tx = -30; a.tz = 0; a.x = 0; a.z = 0;
  // isGrass false: a deer that just calmed down must not instantly
  // roll graze in the same tick (the test wants the wander state).
  tickAnimal3D(a, 1, baseCtx({ isGrass: () => false }));
  tickAnimal3D(a, 1, baseCtx({ isGrass: () => false }));
  tickAnimal3D(a, 1, baseCtx({ isGrass: () => false }));
  check('tick: fleeing deer calms back to wander after 3s with the threat far away',
    a.state === 'wander', a.state);
}
{
  // A fleeing animal that already ran to its target calms down even
  // inside the calm radius (2D GĐ79 freeze fix). Small dt (real
  // frames), 30 ticks = 3 s of calm time.
  const a = mkAnimal('rabbit', 3);
  a.state = 'flee'; a.tx = 0; a.tz = 0; a.x = 0; a.z = 0;
  for (let i = 0; i < 30; i++) tickAnimal3D(a, 0.1, baseCtx({ px: 15, pz: 0 }));
  check('tick: arrived fleeing rabbit calms down after 3s (no frozen flee state)',
    a.state === 'wander', a.state);
}
{
  const a = mkAnimal('rabbit', 3);
  tickAnimal3D(a, 1, baseCtx({ px: 5, pz: 0, isBlocked: (x) => x < -2 }));
  check('tick: fleeing animal slides along a wall (axis-separated, never teleports through)',
    a.x >= -2 && a.z !== 0, `x=${a.x.toFixed(2)} z=${a.z.toFixed(2)}`);
}

// --- the step: graze / sleep --------------------------------------------------
{
  // Monte Carlo over seeds: ~40% of calm deer on grass by day graze.
  let grazed = 0;
  const N = 200;
  for (let s = 0; s < N; s++) {
    const a = mkAnimal('deer', s + 1);
    tickAnimal3D(a, 0.1, baseCtx());
    if (a.state === 'graze') grazed++;
  }
  check(`tick: ~40% of calm deer graze on grass by day (got ${(100 * grazed / N).toFixed(0)}%)`,
    grazed / N > 0.28 && grazed / N < 0.52, `${grazed}/${N}`);
}
{
  // Rabbits never graze (2D GĐ80).
  let grazed = 0;
  for (let s = 0; s < 200; s++) {
    const a = mkAnimal('rabbit', s + 1);
    tickAnimal3D(a, 0.1, baseCtx());
    if (a.state === 'graze') grazed++;
  }
  check('tick: rabbits NEVER graze (0/200)', grazed === 0, `${grazed}`);
}
{
  // Deer never graze at night (graze is a daytime action).
  let grazed = 0;
  for (let s = 0; s < 200; s++) {
    const a = mkAnimal('deer', s + 1);
    tickAnimal3D(a, 0.1, baseCtx({ isNight: true }));
    if (a.state === 'graze') grazed++;
  }
  check('tick: deer never graze at night (0/200)', grazed === 0, `${grazed}`);
}
{
  // Monte Carlo: ~50% of calm animals sleep at night.
  let slept = 0;
  const N = 200;
  for (let s = 0; s < N; s++) {
    const a = mkAnimal('rabbit', s + 1);
    tickAnimal3D(a, 0.1, baseCtx({ isNight: true }));
    if (a.state === 'sleep') slept++;
  }
  check(`tick: ~50% of calm animals sleep at night (got ${(100 * slept / N).toFixed(0)}%)`,
    slept / N > 0.38 && slept / N < 0.62, `${slept}/${N}`);
}
{
  // A grazer stops eating when its timer runs out.
  const a = mkAnimal('deer', 3, 0, 0, 'graze');
  a.grazeT = 5;
  tickAnimal3D(a, 6, baseCtx());
  check('tick: grazer returns to wander when the graze timer runs out',
    a.state === 'wander' && a.grazeT === 0, a.state);
}
{
  // A sleeper wakes at daybreak even with time left on the timer.
  const a = mkAnimal('deer', 3, 0, 0, 'sleep');
  a.sleepT = 200;
  tickAnimal3D(a, 1, baseCtx({ isNight: false }));
  check('tick: sleeper wakes at daybreak (timer not run out)',
    a.state === 'wander' && a.sleepT === 0, a.state);
}
{
  // A loud noise wakes a sleeper; a wandering animal ignores it
  // (tested by day so the wanderer cannot roll sleep in the same
  // tick and muddy the result).
  const s = mkAnimal('deer', 3, 0, 0, 'sleep');
  s.sleepT = 200;
  const fled = tickAnimal3D(s, 0.1, baseCtx({ isNight: true, noises: [{ x: 10, z: 0, radius: 50 }] }));
  const w = mkAnimal('deer', 3);
  const fledW = tickAnimal3D(w, 0.1, baseCtx({ isNight: false, noises: [{ x: 10, z: 0, radius: 50 }] }));
  check('tick: gunshot wakes a sleeping deer (fled); a wandering deer ignores the noise',
    fled === 'fled' && s.state === 'flee' && fledW === null && w.state === 'wander',
    `sleeper=${s.state} wanderer=${w.state}`);
}

// --- the step: herd alarm + fawn anchor ---------------------------------------
{
  const b = mkAnimal('deer', 5, 20, 0);
  const fled = tickAnimal3D(b, 0.1, baseCtx({ alarms: [{ x: 0, z: 0, tx: 100, tz: 0 }] }));
  const r = mkAnimal('rabbit', 5, 20, 0);
  const fledR = tickAnimal3D(r, 0.1, baseCtx({ alarms: [{ x: 0, z: 0, tx: 100, tz: 0 }] }));
  check('tick: alarmed herd-mate makes a deer flee; a solitary rabbit ignores the alarm',
    fled === 'fled' && b.state === 'flee' && fledR === null && r.state === 'wander',
    `deer=${b.state} rabbit=${r.state}`);
}
{
  // A fawn past its follow radius turns back toward its mother.
  const f = mkAnimal('fawn', 7, 20, 0);
  f.tx = 20; f.tz = 0; f.retarget = 0;
  tickAnimal3D(f, 0.1, baseCtx({ anchor: { x: 0, z: 0, radius: ANIMALS3D.fawnFollowRadius } }));
  check('tick: fawn 20m from mother turns back toward her (target within 5m of mother)',
    Math.hypot(f.tx - 0, f.tz - 0) < 5, `tx=${f.tx.toFixed(1)} tz=${f.tz.toFixed(1)}`);
}

// --- spawn picking -------------------------------------------------------------
{
  const rnd = mulberry32(777);
  const p = pickAnimalSpawn3D(
    () => ({ x: (rnd() - 0.5) * 200, z: (rnd() - 0.5) * 200 }),
    (x, z) => x > 0, 100, 0, 40, 60);
  check('pickAnimalSpawn3D: keeps the spot on grass and >=40m from the player',
    !!p && p.x > 0 && Math.hypot(p.x - 100, p.z) >= 40, JSON.stringify(p));
  const none = pickAnimalSpawn3D(() => ({ x: 0, z: 0 }), () => false, 0, 0);
  check('pickAnimalSpawn3D: null when the map has no acceptable spot (never spawns on a road/lake)',
    none === null, '');
  const near = pickFawnNearDoe3D(() => ({ x: 3, z: 0 }), () => true);
  check('pickFawnNearDoe3D: fawn spawns in the 2-4m ring by its mother',
    !!near && Math.hypot(near.x, near.z) >= 2 - 1e-9, JSON.stringify(near));
}

// --- butcher ---------------------------------------------------------------------
check('butcherYield3D rabbit: 2 meat + 1 rabbit_pelt + 1 sinew, no bones',
  JSON.stringify(butcherYield3D('rabbit')) === JSON.stringify({ meat: 2, hideId: 'rabbit_pelt', hide: 1, sinew: 1, bones: 0 }), '');
check('butcherYield3D deer: 6 meat + 1 deer_hide + 2 sinew + 5 bones',
  JSON.stringify(butcherYield3D('deer')) === JSON.stringify({ meat: 6, hideId: 'deer_hide', hide: 1, sinew: 2, bones: 5 }), '');
check('butcherYield3D fawn: 2 meat + 1 rabbit_pelt (small hide) + 1 sinew, no bones',
  JSON.stringify(butcherYield3D('fawn')) === JSON.stringify({ meat: 2, hideId: 'rabbit_pelt', hide: 1, sinew: 1, bones: 0 }), '');
check('butcherYieldText3D deer lists meat + hide + sinew + bones',
  butcherYieldText3D('deer') === '+6 Thịt tươi, +1 Da hươu, +2 Gân thú, +5 Xương thú',
  butcherYieldText3D('deer'));
check('findButcherTool3D: katana preferred, axe fallback, bone_knife last, null with none',
  findButcherTool3D((id) => id === 'katana' || id === 'axe') === 'katana' &&
  findButcherTool3D((id) => id === 'axe') === 'axe' &&
  findButcherTool3D((id) => id === 'bone_knife') === 'bone_knife' &&
  findButcherTool3D(() => false) === null, '');
check('BUTCHER_TOOL_IDS_3D is [katana, axe, bone_knife] (loop9-hidecraft: crafted bone knife butchers too)',
  JSON.stringify([...BUTCHER_TOOL_IDS_3D]) === JSON.stringify(['katana', 'axe', 'bone_knife']), '');
check('spoil: raw_meat 2 days (butchered meat rots on the cooking3d clock)',
  SPOIL_DAYS_3D.raw_meat === 2, String(SPOIL_DAYS_3D.raw_meat));

// --- traps: live-animal density ---------------------------------------------------
{
  const animals = [
    { x: 0, z: 0, alive: true }, { x: 10, z: 0, alive: true },
    { x: 30, z: 0, alive: true }, { x: 5, z: 0, alive: false },
  ];
  const n = countAnimalsNear3D(animals, 0, 0, TRAPS3D.animalRadius);
  check('countAnimalsNear3D: 2 live animals within 25m (dead + far ones excluded)',
    n === 2, String(n));
  check('trap density bonus: +5%/animal, capped +15% (3 animals -> 15%)',
    approx(trapAnimalBonus3D(1), 0.05) && approx(trapAnimalBonus3D(2), 0.1) &&
    approx(trapAnimalBonus3D(3), 0.15) && approx(trapAnimalBonus3D(9), 0.15), '');
}

// --- per-zone save ---------------------------------------------------------------
{
  const a1 = newAnimal3D(1, 'rabbit', 10, 20, mulberry32(11), { zone: 'hoang_cau' });
  const a2 = newAnimal3D(2, 'deer', 30, 40, mulberry32(12), { zone: 'bach_mai', sex: 'doe' });
  let store = snapshotAnimalStore([], 'hoang_cau', [a1]);
  store = snapshotAnimalStore(store, 'bach_mai', [a2]);
  check('snapshotAnimalStore: both zones kept, zone-tagged',
    store.length === 2 && animalsForZone(store, 'hoang_cau').length === 1 &&
    animalsForZone(store, 'bach_mai').length === 1, JSON.stringify(store.map((a) => a.zone)));
  store = snapshotAnimalStore(store, 'hoang_cau', []);
  check('snapshotAnimalStore: leaving a zone with no animals clears that zone only',
    store.length === 1 && animalsForZone(store, 'bach_mai').length === 1, '');
  const merged = mergeAnimalSave(store, [{ id: 9, kind: 'rabbit', x: 30.1, z: 40.1, hp: 5 }], 'bach_mai');
  check('mergeAnimalSave: same zone <0.6m away keeps the store entry (dedup)',
    merged.length === 1, String(merged.length));
  const merged2 = mergeAnimalSave(store, [
    { id: 9, kind: 'rabbit', x: 100, z: 100, hp: 5 },
    { id: 10, kind: 'deer', x: 110, z: 100, alive: false },
    { id: 11, kind: 'zombie', x: 120, z: 100 },
    { id: 12, kind: 'fawn', x: 130, z: 100 },
  ], 'hoang_cau');
  check('mergeAnimalSave: adds valid entries, drops dead/malformed, zone-less -> fallback zone',
    merged2.length === 3 && animalsForZone(merged2, 'hoang_cau').length === 2 &&
    merged2.find((a) => a.id === 12)?.kind === 'fawn' &&
    merged2.find((a) => a.id === 9)?.hp === 5, '');
  check('mergeAnimalSave: non-array input returns the store unchanged',
    mergeAnimalSave(store, undefined, 'hoang_cau') === store, '');
}
{
  let cs = snapshotCarcassStore([], 'hoang_cau', [{ id: 1, kind: 'deer', x: 5, z: 5, bornDay: 3, zone: 'hoang_cau' }]);
  check('snapshotCarcassStore/carcassesForZone: carcass survives per-zone',
    carcassesForZone(cs, 'hoang_cau').length === 1 && carcassesForZone(cs, 'bach_mai').length === 0, '');
  cs = mergeCarcassSave(cs, [{ id: 2, kind: 'rabbit', x: 50, z: 50, bornDay: 4 }], 'bach_mai');
  check('mergeCarcassSave: adds zone-less entry to the fallback zone',
    carcassesForZone(cs, 'bach_mai').length === 1, '');
  const many = [];
  for (let i = 0; i < 22; i++) many.push({ id: i, kind: 'rabbit', x: i, z: 0, bornDay: 1 });
  for (let i = 0; i < 12; i++) many.push({ id: 100 + i, kind: 'deer', x: i, z: 0, bornDay: 1 });
  const pruned = pruneCarcasses3D(many);
  check('pruneCarcasses3D: caps at 20 rabbits / 10 deer (oldest dropped)',
    pruned.filter((c) => c.kind === 'rabbit').length === 20 &&
    pruned.filter((c) => c.kind === 'deer').length === 10, `${pruned.length}`);
}

// --- static wiring ---------------------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim3dSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: tickFrame + trickle sống ở đây
const combatSrc = readFileSync('src/renderer3d/combat3d.ts', 'utf8'); // S10b: performAttack + throwMolotov sống ở đây
const world3d = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const animals3dSrc = readFileSync('src/renderer3d/animals3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const i = src.indexOf(from);
  if (i < 0) return '';
  const j = to ? src.indexOf(to, i + from.length) : src.length;
  return src.slice(i, j < 0 ? src.length : j);
};

check('wiring: world3d spawns on park/grass landuse (not road offsets)',
  world3d.includes('isGrassPoint3D') && world3d.includes("lu.kind === 'park' || lu.kind === 'grass'") &&
  world3d.includes('rabbitCountForDay3D'), '');
check('wiring: world3d has a fawn mesh + carcass mesh',
  world3d.includes('fawnMesh') && world3d.includes('carcassMesh'), '');
check('wiring: world3d steps animals with tickAnimal3D (graze/sleep/flee/herd)',
  world3d.includes('tickAnimal3D(a, dt,'), '');
check('wiring: world3d hitAnimalNear leaves a carcass (no meat straight to the bag)',
  world3d.includes('this.carcasses.push(') && world3d.includes('pruneCarcasses3D'), '');
check('wiring: world3d restores stored animals + nearestCarcass for [E] butcher',
  world3d.includes('restoreAnimals(') && world3d.includes('nearestCarcass('), '');
check('wiring: worldSim passes night + noises + zombies to worldMgr.update (S10d)',
  worldSim3dSrc.includes('isNight: isAnimalNightHour3D(') && worldSim3dSrc.includes('noises: this.sim.noiseEvents') &&
  worldSim3dSrc.includes('this.sim.clearNoiseEvents()'), '');
check('wiring: worldSim passes zombieIndex to worldMgr.update for animals (O1a, S10d)',
  sliceBetween(worldSim3dSrc, 'worldMgr.update(', 'clearNoiseEvents()').includes('zombieIndex,'), '');
check('wiring: world3d forwards zombieIndex to tickAnimal3D (O1a)',
  world3d.includes('zombieIndex: animalOpts?.zombieIndex'), '');
check('wiring: animalThreat3D queries the zombie index, fallback scan kept (O1a)',
  animals3dSrc.includes('zombieIndex.queryRadius(a.x, a.z, zr, threatScratch)') &&
  animals3dSrc.includes('zombieIndex?: SpatialIndex | null'), '');
check('wiring: gunshot + molotov register a loud noise (wakes sleepers) (S10b)',
  sliceBetween(combatSrc, 'h.playGunshot(w.id', 'for (let pi = 0;').includes('h.noiseEvent(p.x, p.z, w.noise')
  && combatSrc.includes('h.noiseEvent(tx, tz, 45)')
  && main3d.includes('noiseEvent: (x, z, radius) => { noiseEvents.push({ x, z, radius }); }'), '');
check('wiring: melee kill leaves a carcass + [E] hint (no auto meat) (S10b)',
  sliceBetween(combatSrc, 'if (hit) h.playHitThud();', 'this.alert(p.x, p.z, w?.noise').includes('Đã hạ') &&
  !main3d.includes("hunted === 'deer' ? 3 : 1"), '');
check('wiring: gun kill also leaves a carcass (hitAnimalNear at the impact point) (S10b)',
  sliceBetween(combatSrc, 'const aim = 1 + (h.aimingLevel() - 1) * 0.1;', 'h.syncHud();\n  }\n\n  throwMolotov(): void {').includes('hitAnimalNear(p.x + dx * hitDist'), '');
check('wiring: registry order is traps (80) -> barrel (85) -> butcher (88) -> farming (90)',
  (() => {
    // S5: the trap entry lives in forage3d.ts (registerTrapInteracts);
    // S6c2: rain-barrel in rainbarrel3d.ts, butcher in animals3d.ts,
    // farm in farming3d.ts — merge all tables like check_forage3d.
    const forage3d = readFileSync('src/renderer3d/forage3d.ts', 'utf8');
    const rainbarrel3d = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8');
    const farming3d = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
    const regPairs = [
      ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...forage3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...rainbarrel3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...animals3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...farming3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ].map((m) => [m[1], Number(m[2])]);
    const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
    return pri('trap') === 80 && pri('rain-barrel') === 85 && pri('butcher') === 88 && pri('farm') === 90;
  })(), '');
check('wiring: butcher prompt lives in the butcher registry entry after the barrel, before the farm plot (same order as the handler)',
  (() => {
    // S6c2: prompts live in their own modules now — order is by
    // registry priority (85 barrel < 88 butcher < 90 farm), and each
    // prompt string lives in its module's entry.
    const rainbarrel3d = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8');
    const farming3d = readFileSync('src/renderer3d/farming3d.ts', 'utf8');
    const regPairs = [
      ...rainbarrel3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...animals3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
      ...farming3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
    ].map((m) => [m[1], Number(m[2])]);
    const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
    return pri('rain-barrel') === 85 && pri('butcher') === 88 && pri('farm') === 90 &&
      rainbarrel3d.includes('barrelLabel3D(') && animals3dSrc.includes('butcherPromptText3D(ctx)') &&
      farming3d.includes('plotLabel3D(p)');
  })(), '');
check('wiring: no stale prompt after a kill (registry resolves fresh every frame, no farm prompt cache)',
  !main3d.includes('function farmPromptText') && !main3d.includes('farmPromptCache') && main3d.includes("const promptText = anyModalOpen() ? '' : interactPrompt(buildInteractCtx());"), '');
check('wiring: butcher advances the clock + medical tick and pays the 2D yield',
  sliceBetween(animals3dSrc, 'export function tryButcherInteract3D', 'export function registerButcherInteracts').includes('ANIMALS3D.butcherMinutes[c.kind]') &&
  sliceBetween(animals3dSrc, 'export function tryButcherInteract3D', 'export function registerButcherInteracts').includes('advanceMedical(mins)') &&
  sliceBetween(animals3dSrc, 'export function tryButcherInteract3D', 'export function registerButcherInteracts').includes("addItem(y.hideId, y.hide)"), '');
check('wiring: butcher needs a sharp blade (Katana/Rìu) or shows the toast',
  sliceBetween(animals3dSrc, 'export function tryButcherInteract3D', 'export function registerButcherInteracts').includes('findButcherTool3D'), '');
check('wiring: trap density counts real live animals (countAnimalsNear3D)',
  sliceBetween(main3d, 'function trapSite(', 'function tickTrapDays').includes('countAnimalsNear3D(worldMgr.animals'), '');
check('wiring: respawn trickle tops rabbits up + one doe when the herd is gone (S10d)',
  worldSim3dSrc.includes('this.trickleAnimals()') && worldSim3dSrc.includes('rabbitCountForDay3D(this.sim.state.day)') &&
  worldSim3dSrc.includes("this.sim.worldMgr.spawnAnimal('deer', spot.x, spot.z, { sex: 'doe' })"), '');
check('wiring: save stores animals + carcasses, load merges them (no version bump)',
  animals3dSrc.includes('return { animals: h.animals(), animalCarcasses: h.carcasses() }') &&
  animals3dSrc.includes('mergeAnimalSave(h.animals(), data.animals') &&
  animals3dSrc.includes('mergeCarcassSave(h.carcasses(), data.animalCarcasses') &&
  main3d.includes('v: 5,'), '');
check('wiring: loadZone snapshots animals before clear + restores the zone store on both paths',
  main3d.includes('snapshotAnimalStore(animalStore, prevZone, worldMgr.liveAnimals())') &&
  main3d.includes('worldMgr.restoreAnimals(stored, carcassesForZone(animalCarcasses, fileSlug))'), '');
check('wiring: new character clears the animal store + live animals',
  sliceBetween(main3d, 'function startNewCharacterRun()', '  enterPlayingPhase();').includes('animalStore = [];') &&
  sliceBetween(main3d, 'function startNewCharacterRun()', '  enterPlayingPhase();').includes('worldMgr.clear();'), '');
check('wiring: new items deer_hide / sinew / bone exist in the catalog',
  main3d.includes("deer_hide: { id: 'deer_hide'") && main3d.includes("sinew: { id: 'sinew'") &&
  main3d.includes("bone: { id: 'bone'"), '');
check('wiring: README documents live 3D animals',
  readme.includes('Thú hoang sống 3D'), '');

// --- S6c2: tryButcherInteract3D with a mock host -----------------------------
// The moved [E] action runs in node against a fake world: carcass list,
// inventory map, clock/medical recorders, toast sink. No browser.
{
  const makeWorld = (over = {}) => {
    const inv = new Map(over.inv ?? [['katana', 1]]);
    const carcasses = over.carcasses ?? [{ id: 'c1', kind: 'rabbit', x: 0, z: 0, dayDied: 1, loot: null }];
    const removed = [];
    const toasts = [];
    const clockCalls = [];
    const medCalls = [];
    const gameOvers = [];
    const xpCalls = [];
    const host = {
      nearestCarcass: () => carcasses[0] ?? null,
      removeCarcass: (id) => { removed.push(id); const i = carcasses.findIndex((c) => c.id === id); if (i >= 0) carcasses.splice(i, 1); },
      advanceClock: (mins) => { clockCalls.push(mins); },
      advanceMedical: (mins) => { medCalls.push(mins); return over.medicalDeath ?? false; },
      gameOver: (msg) => { gameOvers.push(msg); },
      addItem: (id, qty) => { inv.set(id, (inv.get(id) ?? 0) + qty); return true; },
      addSurvivalXp: (n) => { xpCalls.push(n); },
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      persist: () => {},
      blocked: () => over.blocked ?? false,
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      butcher: host,
    };
    return { inv, carcasses, removed, toasts, clockCalls, medCalls, gameOvers, xpCalls, host, ctx };
  };
  // Rabbit + katana: 10 min, yield paid, carcass removed.
  const w1 = makeWorld();
  const y1 = butcherYield3D('rabbit');
  check('S6c2 tryButcherInteract3D: butchers a rabbit in 10 min, pays the yield',
    tryButcherInteract3D(w1.ctx) === true && w1.clockCalls.join() === '10' &&
    (w1.inv.get('raw_meat') ?? 0) === y1.meat && (w1.inv.get(y1.hideId) ?? 0) === y1.hide &&
    w1.removed.join() === 'c1' && w1.toasts.some((m) => m.includes('Xẻ thịt')),
    `${[...w1.inv.entries()]}`);
  // Deer takes 20 min.
  const w2 = makeWorld({ carcasses: [{ id: 'c2', kind: 'deer', x: 0, z: 0, dayDied: 1, loot: null }] });
  const y2 = butcherYield3D('deer');
  check('S6c2 tryButcherInteract3D: deer takes 20 min',
    tryButcherInteract3D(w2.ctx) === true && w2.clockCalls.join() === '20' &&
    (w2.inv.get('raw_meat') ?? 0) === y2.meat, '');
  // No sharp blade: toast, carcass kept, no clock.
  const w3 = makeWorld({ inv: [] });
  check('S6c2 tryButcherInteract3D: no blade -> toast, carcass kept',
    tryButcherInteract3D(w3.ctx) === true && w3.carcasses.length === 1 &&
    w3.clockCalls.length === 0 && w3.toasts.some((m) => m.includes('Cần dao sắc')), '');
  // No carcass: false.
  const w4 = makeWorld({ carcasses: [] });
  check('S6c2 tryButcherInteract3D: no carcass -> false',
    tryButcherInteract3D(w4.ctx) === false, '');
  // Blocked world: false.
  const w5 = makeWorld({ blocked: true });
  check('S6c2 tryButcherInteract3D: blocked world -> false',
    tryButcherInteract3D(w5.ctx) === false && w5.carcasses.length === 1, '');
  // Knox death during butchering: game over, carcass kept.
  const w6 = makeWorld({ medicalDeath: true });
  check('S6c2 tryButcherInteract3D: Knox death -> game over, carcass kept',
    tryButcherInteract3D(w6.ctx) === true && w6.gameOvers.some((m) => m.includes('nhiễm Knox')) &&
    w6.carcasses.length === 1, '');
}

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
