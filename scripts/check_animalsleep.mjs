// GĐ81 animal sleep self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits + GĐ75
// deer + GĐ78 fawns + GĐ79 herd + GĐ80 graze unchanged), the sleep
// model (B42: animals have three actions — walk, eat, sleep — and
// sleeping leaves "Flattened herbs" + "Tuft of fur" tracks; a calm
// deer / fawn / rabbit at night lies down to sleep, head on the
// ground, then moves on), the alert penalty (a sleeping animal
// spots threats 4m later — a night-hunting opportunity), the loud
// noise startle (a gunshot / car crash / house alarm within
// earshot wakes a sleeper the same frame — sleeping-only), the
// scene wiring (night flag + live noises passed into the ticks,
// lying-down draw with folded legs) and the save contract
// (animals are ambient wildlife — NOT saved; sleep state is
// never saved either).
// ⚠️ TWO DEVIATIONS FROM VANILLA, BY THE BRIEF'S DESIGN (see
// src/animals.ts GĐ81 header): (1) vanilla B42.20 has NO fixed
// sleep window — herds sleep 60 game-minutes when the sleep timer
// (1500-1900 game-min) fires, the fixed windows are commented out;
// this phase sleeps animals at NIGHT (22:00-05:00). (2) vanilla
// animals have NO noise sense at all ("Neither does a gunshot") —
// the noise startle here is our own addition, sleeping-only.
// Run: node scripts/check_animalsleep.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'animalsleep-bundle.mjs');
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
  // GĐ81 module under test
  SLEEP_START_HOUR, SLEEP_END_HOUR, SLEEP_CHANCE, SLEEP_MIN_SEC, SLEEP_MAX_SEC,
  SLEEP_ALERT_PENALTY_M, isAnimalNightHour, sleepHash, noiseStartleThreat,
  DEER_SPEC, FAWN_SPEC, RABBIT_SPEC,
  deerThreat, fawnThreat, tickDeer, tickFawn, tickRabbit,
  animalThreat, grazeHash, butcherDeerYield, butcherFawnYield, butcherRabbitYield,
  // GĐ80 graze (must be unchanged)
  GRAZE_CHANCE, GRAZE_MIN_SEC, GRAZE_MAX_SEC, GRAZE_ALERT_PENALTY_M,
  // GĐ74 rabbits (must be unchanged)
  RABBIT_HP, RABBIT_FLEE_RADIUS, RABBIT_FLEE_RADIUS_SNEAK, RABBIT_ZOMBIE_FLEE_RADIUS,
  RABBIT_FLEE_SPEED, RABBIT_WANDER_SPEED, RABBIT_CALM_RADIUS, RABBIT_CALM_TIME_SEC,
  RABBIT_COUNT_PER_ZONE, RABBIT_BUTCHER_TIME_SEC, RABBIT_BUTCHER_MEAT, RABBIT_BUTCHER_HIDE,
  RABBIT_BUTCHER_SINEW, RABBIT_BUTCHER_BONES,
  // GĐ75 deer (must be unchanged)
  DEER_HP, DEER_FLEE_RADIUS, DEER_FLEE_RADIUS_SNEAK, DEER_ZOMBIE_FLEE_RADIUS,
  DEER_FLEE_SPEED, DEER_WANDER_SPEED, DEER_CALM_RADIUS, DEER_CALM_TIME_SEC,
  DEER_BUTCHER_TIME_SEC, DEER_BUTCHER_MEAT, DEER_BUTCHER_HIDE,
  DEER_BUTCHER_SINEW, DEER_BUTCHER_BONES,
  // GĐ78 fawns (must be unchanged)
  FAWN_HP, FAWN_FLEE_RADIUS, FAWN_FLEE_RADIUS_SNEAK, FAWN_ZOMBIE_FLEE_RADIUS,
  FAWN_FLEE_SPEED, FAWN_WANDER_SPEED, FAWN_CALM_RADIUS, FAWN_CALM_TIME_SEC,
  FAWN_BUTCHER_TIME_SEC, FAWN_BUTCHER_MEAT, FAWN_BUTCHER_HIDE,
  FAWN_BUTCHER_SINEW, FAWN_BUTCHER_BONES, FAWN_FOLLOW_RADIUS,
  // GĐ79 herd (must be unchanged)
  HERD_COUNT_PER_ZONE, HERD_DOES_MIN, HERD_DOES_MAX, HERD_FAWNS_MIN, HERD_FAWNS_MAX,
  HERD_RADIUS, HERD_ALARM_RADIUS,
  // audit: the things GĐ81 reuses (must already exist, unchanged)
  TRAP_ANIMALS,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const animalsSrc = readFileSync('src/animals.ts', 'utf8');

// --- audit: what GĐ81 reuses (and must NOT have changed) -------------------
check('audit: GĐ74 rabbits unchanged (HP 10, flee 5.5, 5/zone, butcher 8s, yield 2+1+1 sinew, 0 bones)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_COUNT_PER_ZONE === 5 &&
  RABBIT_BUTCHER_TIME_SEC === 8 && RABBIT_BUTCHER_MEAT === 2 && RABBIT_BUTCHER_HIDE === 1 &&
  RABBIT_BUTCHER_SINEW === 1 && RABBIT_BUTCHER_BONES === 0 &&
  RABBIT_FLEE_RADIUS === 12 && RABBIT_FLEE_RADIUS_SNEAK === 6 && RABBIT_ZOMBIE_FLEE_RADIUS === 8 &&
  RABBIT_WANDER_SPEED === 0.8 && RABBIT_CALM_RADIUS === 20 && RABBIT_CALM_TIME_SEC === 3,
  `${RABBIT_HP}/${RABBIT_FLEE_SPEED}/${RABBIT_COUNT_PER_ZONE}`);
check('audit: GĐ75 deer unchanged (HP 40, flee 7.0, flee radii 18/10/10m, butcher 20s, yield 6+1+2 sinew+5 bones)',
  DEER_HP === 40 && DEER_FLEE_SPEED === 7.0 &&
  DEER_BUTCHER_TIME_SEC === 20 && DEER_BUTCHER_MEAT === 6 && DEER_BUTCHER_HIDE === 1 &&
  DEER_BUTCHER_SINEW === 2 && DEER_BUTCHER_BONES === 5 &&
  DEER_FLEE_RADIUS === 18 && DEER_FLEE_RADIUS_SNEAK === 10 && DEER_ZOMBIE_FLEE_RADIUS === 10 &&
  DEER_WANDER_SPEED === 1.2 && DEER_CALM_RADIUS === 25 && DEER_CALM_TIME_SEC === 3,
  `${DEER_HP}/${DEER_FLEE_SPEED}/${DEER_FLEE_RADIUS}`);
check('audit: GĐ78 fawns unchanged (HP 15, flee 4.5, flee radii 12/6/8m, butcher 10s, yield 2+1+1 sinew, 0 bones, follow 8m)',
  FAWN_HP === 15 && FAWN_FLEE_SPEED === 4.5 &&
  FAWN_BUTCHER_TIME_SEC === 10 && FAWN_BUTCHER_MEAT === 2 && FAWN_BUTCHER_HIDE === 1 &&
  FAWN_BUTCHER_SINEW === 1 && FAWN_BUTCHER_BONES === 0 &&
  FAWN_FLEE_RADIUS === 12 && FAWN_FLEE_RADIUS_SNEAK === 6 && FAWN_ZOMBIE_FLEE_RADIUS === 8 &&
  FAWN_WANDER_SPEED === 1.0 && FAWN_CALM_RADIUS === 20 && FAWN_CALM_TIME_SEC === 3 &&
  FAWN_FOLLOW_RADIUS === 8,
  `${FAWN_HP}/${FAWN_FLEE_SPEED}/${FAWN_FLEE_RADIUS}`);
check('audit: GĐ79 herd unchanged (1 herd/zone, 1 buck + 2-3 does + 1-2 fawns, radius 15m, alarm 25m)',
  HERD_COUNT_PER_ZONE === 1 && HERD_DOES_MIN === 2 && HERD_DOES_MAX === 3 &&
  HERD_FAWNS_MIN === 1 && HERD_FAWNS_MAX === 2 && HERD_RADIUS === 15 && HERD_ALARM_RADIUS === 25,
  `${HERD_COUNT_PER_ZONE}/${HERD_DOES_MIN}-${HERD_DOES_MAX}/${HERD_FAWNS_MIN}-${HERD_FAWNS_MAX}`);
check('audit: GĐ80 graze unchanged (chance 0.4, 10-30s, penalty 2m, deer + fawn graze, rabbit never grazes)',
  GRAZE_CHANCE === 0.4 && GRAZE_MIN_SEC === 10 && GRAZE_MAX_SEC === 30 &&
  GRAZE_ALERT_PENALTY_M === 2 && DEER_SPEC.grazeChance === 0.4 && FAWN_SPEC.grazeChance === 0.4 &&
  (RABBIT_SPEC.grazeChance === undefined || RABBIT_SPEC.grazeChance === 0),
  `${GRAZE_CHANCE}/${GRAZE_MIN_SEC}-${GRAZE_MAX_SEC}/${GRAZE_ALERT_PENALTY_M}`);
check('audit: butcher yields unchanged (rabbit 2+1+1+0, deer 6+1+2+5, fawn 2+1+1+0)',
  (() => {
    const r = butcherRabbitYield();
    const d = butcherDeerYield();
    const f = butcherFawnYield();
    return r.meat === 2 && r.hide === 1 && r.sinew === 1 && r.bones === 0 &&
      d.meat === 6 && d.hide === 1 && d.sinew === 2 && d.bones === 5 &&
      f.meat === 2 && f.hide === 1 && f.sinew === 1 && f.bones === 0;
  })(),
  '');
check('audit: GĐ15 traps untouched (still abstract catches, no live-animal entity there)',
  TRAP_ANIMALS.length > 0 && TRAP_ANIMALS.every((a) => typeof a.meat === 'number'),
  '');
check('audit: the sleep state exists in the Animal type (wander | flee | graze | sleep)',
  animalsSrc.includes("state: 'wander' | 'flee' | 'graze' | 'sleep'"),
  '');

// --- constants: the sleep table --------------------------------------------
check('sleep: night window 22:00-05:00 (the brief\'s design — vanilla B42.20 has NO fixed sleep window, see animals.ts)',
  SLEEP_START_HOUR === 22 && SLEEP_END_HOUR === 5,
  `${SLEEP_START_HOUR}-${SLEEP_END_HOUR}`);
check('sleep: isAnimalNightHour — 22/23/0/4 are night, 5/12/21 are day',
  isAnimalNightHour(22) && isAnimalNightHour(23) && isAnimalNightHour(0) && isAnimalNightHour(4) &&
  !isAnimalNightHour(5) && !isAnimalNightHour(12) && !isAnimalNightHour(21),
  '');
check('sleep: chance 0.5 per wander-arrival at night (a herd spends most of the night bedding down)',
  SLEEP_CHANCE === 0.5, SLEEP_CHANCE);
check('sleep: 150-450s per sleep = 1-3 game-hours at normal clock speed (1 game-hour is 150 real seconds at 0.4 min/s)',
  SLEEP_MIN_SEC === 150 && SLEEP_MAX_SEC === 450 && SLEEP_MAX_SEC > SLEEP_MIN_SEC &&
  SLEEP_MIN_SEC * 0.4 === 60 && SLEEP_MAX_SEC * 0.4 === 180,
  `${SLEEP_MIN_SEC}-${SLEEP_MAX_SEC}`);
check('sleep: alert penalty 4m (a sleeping animal spots threats 4m later — night hunting is the point)',
  SLEEP_ALERT_PENALTY_M === 4, SLEEP_ALERT_PENALTY_M);
check('sleep: all three specs carry the chance (deer + fawn + rabbit all sleep — same 0.5)',
  DEER_SPEC.sleepChance === SLEEP_CHANCE && FAWN_SPEC.sleepChance === SLEEP_CHANCE &&
  RABBIT_SPEC.sleepChance === SLEEP_CHANCE,
  `${DEER_SPEC.sleepChance}/${FAWN_SPEC.sleepChance}/${RABBIT_SPEC.sleepChance}`);
check('sleep: the sleep roll is a deterministic hash in [0, 1) — same seed + count rolls the same, different counts differ',
  sleepHash(0.5, 0, 0) >= 0 && sleepHash(0.5, 0, 0) < 1 &&
  sleepHash(0.5, 0, 0) === sleepHash(0.5, 0, 0) &&
  sleepHash(0.5, 0, 0) !== sleepHash(0.5, 1, 0) &&
  sleepHash(0.5, 0, 0) !== sleepHash(0.5, 0, 1),
  '');
check('sleep: the sleep hash is an independent stream from the graze hash (different constants, not a re-roll of eat)',
  sleepHash(0.5, 0, 0) !== grazeHash(0.5, 0, 0) || sleepHash(0.5, 1, 0) !== grazeHash(0.5, 1, 0),
  '');

// --- helpers -----------------------------------------------------------------
const mkDeer = (x, y, hp = DEER_HP, seed = 0.5) => ({
  id: 1, x, y, hp, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed, fleeT: 0, calmT: 0,
  trailDist: 0, grazeT: 0, grazeRolls: 0, sleepT: 0, sleepRolls: 0, sex: 'doe',
});
const mkFawn = (x, y, hp = FAWN_HP, seed = 0.5) => ({
  id: 1, x, y, hp, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed, fleeT: 0, calmT: 0,
  trailDist: 0, grazeT: 0, grazeRolls: 0, sleepT: 0, sleepRolls: 0,
});
const mkRabbit = (x, y, seed = 0.5) => ({
  id: 1, x, y, hp: RABBIT_HP, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed, fleeT: 0, calmT: 0,
  trailDist: 0, grazeT: 0, grazeRolls: 0, sleepT: 0, sleepRolls: 0,
});
const grass = () => true;
const noBlock = () => false;
const NIGHT = true;
const DAY = false;

// --- the sleep roll ------------------------------------------------------------
check('roll: ~50% of deer sleep on one night arrival (200 seeds, one decision each — expect 0.35-0.65)',
  (() => {
    let slept = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, NIGHT);
      if (d.state === 'sleep') slept++;
    }
    return slept >= 70 && slept <= 130;
  })(),
  '');
check('roll: ~50% of fawns sleep on one night arrival too (200 seeds — same chance as adults)',
  (() => {
    let slept = 0;
    for (let i = 0; i < 200; i++) {
      const f = mkFawn(0, 0, FAWN_HP, i / 200);
      tickFawn(f, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, NIGHT);
      if (f.state === 'sleep') slept++;
    }
    return slept >= 70 && slept <= 130;
  })(),
  '');
check('roll: ~50% of rabbits sleep on one night arrival too (200 seeds — rabbits DO sleep, unlike grazing)',
  (() => {
    let slept = 0;
    for (let i = 0; i < 200; i++) {
      const r = mkRabbit(0, 0, i / 200);
      tickRabbit(r, 0.5, 1000, 1000, false, [], noBlock, NIGHT);
      if (r.state === 'sleep') slept++;
    }
    return slept >= 70 && slept <= 130;
  })(),
  '');
check('roll: 0 of 200 deer sleep during the day (isNight=false — sleep is a night action only)',
  (() => {
    let slept = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, DAY);
      if (d.state === 'sleep') slept++;
    }
    return slept === 0;
  })(),
  '');
check('roll: 0 of 200 deer sleep when no night flag is passed at all (old callers without isNight never sleep)',
  (() => {
    let slept = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass);
      if (d.state === 'sleep') slept++;
    }
    return slept === 0;
  })(),
  '');
check('roll: 0 of 200 deer GRAZE on a night arrival on grass (grazing is a daytime action — night is walk/sleep)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, NIGHT);
      if (d.state === 'graze') grazed++;
    }
    return grazed === 0;
  })(),
  '');
check('roll: a deer that rolled "no" once rolls differently next time (sleepRolls advances on every night decision)',
  (() => {
    // find a seed that does NOT sleep on its first night decision, then
    // check its second decision is not the same roll
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, NIGHT);
      if (d.state !== 'sleep' && d.sleepRolls === 1) {
        const first = sleepHash(i / 200, 0, 0);
        const second = sleepHash(i / 200, 1, 0);
        return first !== second && first >= SLEEP_CHANCE;
      }
    }
    return false;
  })(),
  '');
check('roll: an anchor-forced fawn never sleeps (a fawn that strayed past its mother turns back, it does not sleep out there)',
  (() => {
    let slept = 0;
    for (let i = 0; i < 50; i++) {
      const f = mkFawn(30, 0, FAWN_HP, i / 50);
      const anchor = { x: 0, y: 0, radius: FAWN_FOLLOW_RADIUS };
      tickFawn(f, 0.5, 1000, 1000, false, [], noBlock, anchor, undefined, grass, NIGHT);
      if (f.state === 'sleep') slept++;
    }
    return slept === 0;
  })(),
  '');
check('roll: sleep needs no grass (a deer beds down where it stands — 0 of 200 fail to sleep for lack of grass alone)',
  (() => {
    // same seeds with and without a grass test must sleep identically
    // (the sleep roll does not consult isGrass at all)
    let withGrass = 0;
    let withoutGrass = 0;
    for (let i = 0; i < 200; i++) {
      const a = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(a, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, NIGHT);
      if (a.state === 'sleep') withGrass++;
      const b = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(b, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT);
      if (b.state === 'sleep') withoutGrass++;
    }
    return withGrass === withoutGrass && withGrass >= 70;
  })(),
  '');

// --- while sleeping ---------------------------------------------------------------
check('sleep: a sleeping deer lies still (position identical over 10 ticks of 0.5s at night)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'sleep';
    d.sleepT = 200;
    for (let i = 0; i < 10; i++) tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT);
    return d.state === 'sleep' && d.x === 0 && d.y === 0;
  })(),
  '');
check('sleep: a sleeping fawn lies still too (same rule, 0.6x animal)',
  (() => {
    const f = mkFawn(0, 0);
    f.state = 'sleep';
    f.sleepT = 200;
    for (let i = 0; i < 10; i++) tickFawn(f, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT);
    return f.state === 'sleep' && f.x === 0 && f.y === 0;
  })(),
  '');
check('sleep: a sleeping rabbit lies still too (same rule — rabbits bed down at night like deer)',
  (() => {
    const r = mkRabbit(0, 0);
    r.state = 'sleep';
    r.sleepT = 200;
    for (let i = 0; i < 10; i++) tickRabbit(r, 0.5, 1000, 1000, false, [], noBlock, NIGHT);
    return r.state === 'sleep' && r.x === 0 && r.y === 0;
  })(),
  '');
check('sleep: a sleep lasts 150-450s then the deer wanders on (sleepT 150 -> wander after exactly 150 ticks of 1s)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'sleep';
    d.sleepT = 150;
    let ticks = 0;
    while (d.state === 'sleep' && ticks < 600) {
      tickDeer(d, 1, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT);
      ticks++;
    }
    return d.state === 'wander' && ticks === 150 && d.sleepT === 0 && d.retarget === 0;
  })(),
  '');
check('sleep: a rolled sleep always lasts within 150-450s (20 seeds, step 1s until it ends)',
  (() => {
    for (let i = 0; i < 20; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 20);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass, NIGHT);
      if (d.state !== 'sleep') continue;
      let ticks = 0;
      while (d.state === 'sleep' && ticks < 600) {
        tickDeer(d, 1, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT);
        ticks++;
      }
      if (ticks < SLEEP_MIN_SEC || ticks > SLEEP_MAX_SEC) return false;
    }
    return true;
  })(),
  '');
check('sleep: sleeping does NOT heal (a wounded deer at 20 HP is still at 20 HP after a full sleep)',
  (() => {
    const d = mkDeer(0, 0, 20);
    d.state = 'sleep';
    d.sleepT = 20;
    for (let i = 0; i < 20; i++) tickDeer(d, 1, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT);
    return d.hp === 20 && d.state === 'wander';
  })(),
  '');
check('sleep: daybreak wakes a sleeper at once (sleepT 1000, ticked by day -> wander, timer cleared, no movement that frame)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'sleep';
    d.sleepT = 1000;
    tickDeer(d, 1, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, DAY);
    return d.state === 'wander' && d.sleepT === 0 && d.x === 0 && d.y === 0;
  })(),
  '');
check('sleep: a sleeper never sleeps past 05:00 — the night flag, not the timer, ends the sleep (05:00 is day)',
  !isAnimalNightHour(5) && isAnimalNightHour(4),
  '');

// --- threat while sleeping: the alert penalty --------------------------------------
check('alert: a sleeping deer does NOT notice a walking player at 17m (18-4=14m), but an alert deer does',
  !deerThreat({ ...mkDeer(0, 0), state: 'sleep' }, 17, 0, false, []) &&
  !!deerThreat(mkDeer(0, 0), 17, 0, false, []),
  '');
check('alert: a sleeping deer still notices a walking player at 13m (inside the shrunk 14m radius)',
  !!deerThreat({ ...mkDeer(0, 0), state: 'sleep' }, 13, 0, false, []),
  '');
check('alert: a sleeping deer does NOT notice a sneaking player at 9m (10-4=6m), but notices one at 5m',
  !deerThreat({ ...mkDeer(0, 0), state: 'sleep' }, 9, 0, true, []) &&
  !!deerThreat({ ...mkDeer(0, 0), state: 'sleep' }, 5, 0, true, []),
  '');
check('alert: a sleeping deer does NOT notice a zombie at 9m (10-4=6m), but notices one at 5m',
  !deerThreat({ ...mkDeer(0, 0), state: 'sleep' }, 100, 100, false, [{ x: 9, y: 0 }]) &&
  !!deerThreat({ ...mkDeer(0, 0), state: 'sleep' }, 100, 100, false, [{ x: 5, y: 0 }]),
  '');
check('alert: a sleeping fawn does NOT notice a walking player at 11m (12-4=8m), but notices one at 7m',
  !fawnThreat({ ...mkFawn(0, 0), state: 'sleep' }, 11, 0, false, []) &&
  !!fawnThreat({ ...mkFawn(0, 0), state: 'sleep' }, 7, 0, false, []),
  '');
check('alert: a sleeping rabbit does NOT notice a walking player at 11m (12-4=8m), but notices one at 7m',
  !animalThreat({ ...mkRabbit(0, 0), state: 'sleep' }, 11, 0, false, [], RABBIT_SPEC) &&
  !!animalThreat({ ...mkRabbit(0, 0), state: 'sleep' }, 7, 0, false, [], RABBIT_SPEC),
  '');
check('alert: the penalty is exactly 4m on every radius (deer 18/10/10 -> 14/6/6, fawn + rabbit 12/6/8 -> 8/2/4)',
  DEER_FLEE_RADIUS - SLEEP_ALERT_PENALTY_M === 14 &&
  DEER_FLEE_RADIUS_SNEAK - SLEEP_ALERT_PENALTY_M === 6 &&
  DEER_ZOMBIE_FLEE_RADIUS - SLEEP_ALERT_PENALTY_M === 6 &&
  FAWN_FLEE_RADIUS - SLEEP_ALERT_PENALTY_M === 8 &&
  FAWN_FLEE_RADIUS_SNEAK - SLEEP_ALERT_PENALTY_M === 2 &&
  FAWN_ZOMBIE_FLEE_RADIUS - SLEEP_ALERT_PENALTY_M === 4 &&
  RABBIT_FLEE_RADIUS - SLEEP_ALERT_PENALTY_M === 8 &&
  RABBIT_FLEE_RADIUS_SNEAK - SLEEP_ALERT_PENALTY_M === 2 &&
  RABBIT_ZOMBIE_FLEE_RADIUS - SLEEP_ALERT_PENALTY_M === 4,
  '');
check('alert: a sleeping deer bolts the SAME frame a threat appears (no delay — sleeping never slows fleeing)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'sleep';
    d.sleepT = 200;
    const fled = tickDeer(d, 0.1, 10, 0, false, [], noBlock, undefined, undefined, undefined, NIGHT);
    return fled === 'fled' && d.state === 'flee' && d.sleepT === 0 && d.x < 0;
  })(),
  '');
check('alert: a sleeping fawn bolts with its mother\'s alarm too (herd alarm still reaches a sleeper)',
  (() => {
    const f = mkFawn(0, 0);
    f.state = 'sleep';
    f.sleepT = 200;
    const alarms = [{ x: 5, y: 0, tx: 30, ty: 0 }];
    const fled = tickFawn(f, 0.1, 1000, 1000, false, [], noBlock, undefined, alarms, undefined, NIGHT);
    return fled === 'fled' && f.state === 'flee' && f.sleepT === 0;
  })(),
  '');
check('alert: a non-sleeping deer is unchanged by the penalty (player at 17m still scares an alert deer)',
  !!animalThreat(mkDeer(0, 0), 17, 0, false, [], DEER_SPEC) &&
  !animalThreat({ ...mkDeer(0, 0), state: 'sleep' }, 17, 0, false, [], DEER_SPEC),
  '');

// --- loud noise startle (sleeping-only) --------------------------------------------
check('noise: a gunshot 30m away startles a sleeping deer (player 1000m out — no direct threat, the noise alone wakes it)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'sleep';
    d.sleepT = 200;
    const noises = [{ x: 30, y: 0, radius: 60 }];
    const fled = tickDeer(d, 0.1, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT, noises);
    return fled === 'fled' && d.state === 'flee' && d.sleepT === 0 && d.x < 0;
  })(),
  '');
check('noise: a gunshot 61m away does NOT startle (beyond its 60m radius — the sleeper keeps sleeping)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'sleep';
    d.sleepT = 200;
    const noises = [{ x: 61, y: 0, radius: 60 }];
    const fled = tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT, noises);
    return fled === null && d.state === 'sleep' && d.x === 0 && d.y === 0;
  })(),
  '');
check('noise: a door slam (15m) at 14m startles, at 16m it does not (the radius is the boundary, not the flee radius)',
  (() => {
    const a = mkDeer(0, 0);
    a.state = 'sleep';
    a.sleepT = 200;
    const fledA = tickDeer(a, 0.1, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT, [{ x: 14, y: 0, radius: 15 }]);
    const b = mkDeer(0, 0);
    b.state = 'sleep';
    b.sleepT = 200;
    const fledB = tickDeer(b, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, NIGHT, [{ x: 16, y: 0, radius: 15 }]);
    return fledA === 'fled' && a.state === 'flee' && fledB === null && b.state === 'sleep';
  })(),
  '');
check('noise: a car crash 20m away startles a sleeping rabbit too (not just deer — all three species startle)',
  (() => {
    const r = mkRabbit(0, 0);
    r.state = 'sleep';
    r.sleepT = 200;
    const noises = [{ x: 20, y: 0, radius: 30 }];
    const fled = tickRabbit(r, 0.1, 1000, 1000, false, [], noBlock, NIGHT, noises);
    return fled === 'fled' && r.state === 'flee' && r.sleepT === 0 && r.x < 0;
  })(),
  '');
check('noise: a gunshot does NOT startle a WANDERING deer (player far, noise 30m — noise-startle is sleeping-only)',
  (() => {
    const d = mkDeer(0, 0);
    const fled = tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, DAY, [{ x: 30, y: 0, radius: 60 }]);
    return fled === null && d.state === 'wander';
  })(),
  '');
check('noise: a gunshot does NOT startle a GRAZING deer (player far, noise 30m — a grazer keeps eating)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'graze';
    d.grazeT = 20;
    const fled = tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, undefined, DAY, [{ x: 30, y: 0, radius: 60 }]);
    return fled === null && d.state === 'graze' && d.grazeT < 20;
  })(),
  '');
check('noise: noiseStartleThreat picks the NEAREST reaching noise (door 10m beats gunshot 50m) and null when nothing reaches',
  (() => {
    const near = noiseStartleThreat(
      [{ x: 50, y: 0, radius: 60 }, { x: 10, y: 0, radius: 15 }],
      0, 0,
    );
    const none = noiseStartleThreat([{ x: 61, y: 0, radius: 60 }], 0, 0);
    const empty = noiseStartleThreat([], 0, 0);
    return near !== null && near.x === 10 && near.y === 0 && none === null && empty === null;
  })(),
  '');

// --- scene wiring -------------------------------------------------------------------
const deerFn = (() => {
  const i = scene.indexOf('private drawDeer(');
  return scene.slice(i, scene.indexOf('private drawDeerCarcass('));
})();
const fawnFn = (() => {
  const i = scene.indexOf('private drawFawn(');
  return scene.slice(i, scene.indexOf('private drawFawnCarcass('));
})();
const rabbitFn = (() => {
  const i = scene.indexOf('private drawRabbit(');
  return scene.slice(i, scene.indexOf('private drawRabbitCarcass('));
})();
const updateRabbitsFn = (() => {
  const i = scene.indexOf('private updateRabbits(');
  return scene.slice(i, scene.indexOf('private killRabbit('));
})();
const updateDeerFn = (() => {
  const i = scene.indexOf('private updateDeer(');
  return scene.slice(i, scene.indexOf('private killDeer('));
})();
const updateFawnsFn = (() => {
  const i = scene.indexOf('private updateFawns(');
  return scene.slice(i, scene.indexOf('private killFawn('));
})();
check('wiring: updateRabbits passes the night flag + the live noises into tickRabbit',
  updateRabbitsFn.includes('isAnimalNightHour') && updateRabbitsFn.includes('noises'),
  '');
check('wiring: updateDeer passes the night flag + the live noises into tickDeer',
  updateDeerFn.includes('isAnimalNightHour') && updateDeerFn.includes('noises'),
  '');
check('wiring: updateFawns passes the night flag + the live noises into tickFawn',
  updateFawnsFn.includes('isAnimalNightHour') && updateFawnsFn.includes('noises'),
  '');
check('wiring: drawDeer has a sleep branch — lying down, legs folded, head on the ground (state === \'sleep\')',
  deerFn.includes("d.state === 'sleep'") && deerFn.includes('folded under the body'),
  '');
check('wiring: a sleeping buck\'s antlers lie low with the head (antlers are drawn in the sleep branch too — 3 buck branches now)',
  deerFn.split("if (d.sex === 'buck')").length === 4,
  '');
check('wiring: drawFawn has a sleep branch — lying down, head on the ground, ears flat (state === \'sleep\')',
  fawnFn.includes("f.state === 'sleep'") && fawnFn.includes('folded under the body'),
  '');
check('wiring: drawFawn never draws antlers, sleeping or not (the antler colour 0xd8cdb8 lives only in drawDeer)',
  !fawnFn.includes('0xd8cdb8'),
  '');
check('wiring: drawRabbit has a sleep branch — ears laid back flat along the ground (state === \'sleep\')',
  rabbitFn.includes("r.state === 'sleep'") && rabbitFn.includes('laid back'),
  '');
check('wiring: every animal spawn initialises the sleep fields (5 literals: 2 rabbit + 1 deer + 2 fawn)',
  (scene.match(/sleepT: 0,/g) || []).length === 5 &&
  (scene.match(/sleepRolls: 0,/g) || []).length === 5,
  `${(scene.match(/sleepT: 0,/g) || []).length}`);
check('wiring: the scene still spawns the same herds (1 buck + does + fawns around one meadow — sleep did not touch spawn)',
  scene.includes('this.spawnHerdAdult(\'buck\')') && scene.includes('this.spawnHerdFawns()'),
  '');

// --- save contract ----------------------------------------------------------------------
check('save: sleep is never saved (animals are ambient wildlife — no sleepT / sleepRolls field in save.ts)',
  !saveSrc.includes('sleepT') && !saveSrc.includes('sleepRolls'),
  '');
check('save: animals are still not saved at all (no deer / fawn / rabbit lists in save.ts)',
  !saveSrc.includes('deer') && !saveSrc.includes('fawn') && !saveSrc.includes('rabbits'),
  '');

console.log(`\n${total - fail}/${total} ANIMALSLEEP CHECKS PASSED`);
if (fail > 0) {
  console.log(`${fail} ANIMALSLEEP CHECKS FAILED`);
  process.exit(1);
}
