// GĐ80 grazing self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits + GĐ75
// deer + GĐ78 fawns + GĐ79 herd unchanged; rabbits never graze),
// the graze model (B42: animals have three actions — walk, eat,
// sleep — and eating leaves "Grazed herbs" tracks; a calm deer /
// fawn on grass stops to eat, head down, then moves on), the
// alert penalty (a grazing deer spots threats 2m later — a
// hunting opportunity, not just scenery), the scene wiring
// (isGrass passed into the deer/fawn ticks, head-down draw with
// a grass tuft) and the save contract (animals are ambient
// wildlife — NOT saved; grazing state is never saved either).
// Run: node scripts/check_graze.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'graze-bundle.mjs');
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
  // GĐ80 module under test
  GRAZE_CHANCE, GRAZE_MIN_SEC, GRAZE_MAX_SEC, GRAZE_ALERT_PENALTY_M, grazeHash,
  DEER_SPEC, FAWN_SPEC, RABBIT_SPEC,
  deerThreat, fawnThreat, tickDeer, tickFawn, tickRabbit,
  animalThreat, butcherDeerYield, butcherFawnYield, butcherRabbitYield,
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
  // audit: the things GĐ80 reuses (must already exist, unchanged)
  TRAP_ANIMALS,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const animalsSrc = readFileSync('src/animals.ts', 'utf8');

// --- audit: what GĐ80 reuses (and must NOT have changed) -------------------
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
check('audit: the graze state exists in the Animal type (wander | flee | graze | sleep — GĐ81 adds sleep)',
  animalsSrc.includes("state: 'wander' | 'flee' | 'graze' | 'sleep'"),
  '');

// --- constants: the graze table --------------------------------------------
check('graze: chance 0.4 per wander-arrival on grass (a deer spends a good share of calm time eating)',
  GRAZE_CHANCE === 0.4, GRAZE_CHANCE);
check('graze: 10-30s per graze (real seconds, like every other animal timer — long enough to watch, short enough to keep drifting)',
  GRAZE_MIN_SEC === 10 && GRAZE_MAX_SEC === 30 && GRAZE_MAX_SEC > GRAZE_MIN_SEC,
  `${GRAZE_MIN_SEC}-${GRAZE_MAX_SEC}`);
check('graze: alert penalty 2m (head down — a grazing deer spots threats 2m later)',
  GRAZE_ALERT_PENALTY_M === 2, GRAZE_ALERT_PENALTY_M);
check('graze: deer + fawn specs carry the chance, the rabbit spec has none (rabbits never graze)',
  DEER_SPEC.grazeChance === GRAZE_CHANCE && FAWN_SPEC.grazeChance === GRAZE_CHANCE &&
  (RABBIT_SPEC.grazeChance === undefined || RABBIT_SPEC.grazeChance === 0),
  `${DEER_SPEC.grazeChance}/${FAWN_SPEC.grazeChance}/${RABBIT_SPEC.grazeChance}`);
check('graze: the graze roll is a deterministic hash in [0, 1) — same seed + count rolls the same, different counts differ',
  grazeHash(0.5, 0, 0) >= 0 && grazeHash(0.5, 0, 0) < 1 &&
  grazeHash(0.5, 0, 0) === grazeHash(0.5, 0, 0) &&
  grazeHash(0.5, 0, 0) !== grazeHash(0.5, 1, 0) &&
  grazeHash(0.5, 0, 0) !== grazeHash(0.5, 0, 1),
  '');

// --- helpers -----------------------------------------------------------------
const mkDeer = (x, y, hp = DEER_HP, seed = 0.5) => ({
  id: 1, x, y, hp, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed, fleeT: 0, calmT: 0,
  trailDist: 0, grazeT: 0, grazeRolls: 0, sex: 'doe',
});
const mkFawn = (x, y, hp = FAWN_HP, seed = 0.5) => ({
  id: 1, x, y, hp, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed, fleeT: 0, calmT: 0,
  trailDist: 0, grazeT: 0, grazeRolls: 0,
});
const mkRabbit = (x, y, seed = 0.5) => ({
  id: 1, x, y, hp: RABBIT_HP, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed, fleeT: 0, calmT: 0,
  trailDist: 0, grazeT: 0, grazeRolls: 0,
});
const grass = () => true;
const noGrass = () => false;
const noBlock = () => false;

// --- the graze roll ------------------------------------------------------------
check('roll: ~40% of deer graze on one grass arrival (200 seeds, one decision each — expect 0.25-0.55)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass);
      if (d.state === 'graze') grazed++;
    }
    return grazed >= 50 && grazed <= 110;
  })(),
  '');
check('roll: ~40% of fawns graze on one grass arrival too (200 seeds — same chance as adults)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 200; i++) {
      const f = mkFawn(0, 0, FAWN_HP, i / 200);
      tickFawn(f, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass);
      if (f.state === 'graze') grazed++;
    }
    return grazed >= 50 && grazed <= 110;
  })(),
  '');
check('roll: 0 of 200 deer graze when there is no grass underfoot (grazing needs grass, not just a roll)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, noGrass);
      if (d.state === 'graze') grazed++;
    }
    return grazed === 0;
  })(),
  '');
check('roll: 0 of 200 deer graze when no grass test is passed at all (old callers without isGrass never graze)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock);
      if (d.state === 'graze') grazed++;
    }
    return grazed === 0;
  })(),
  '');
check('roll: 0 of 200 rabbits graze on grass (rabbits have no grazeChance — they keep hopping)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 200; i++) {
      const r = mkRabbit(0, 0, i / 200);
      tickRabbit(r, 0.5, 1000, 1000, false, [], noBlock);
      if (r.state === 'graze') grazed++;
    }
    return grazed === 0;
  })(),
  '');
check('roll: a deer that rolled "no" once rolls differently next time (grazeRolls advances on every decision)',
  (() => {
    // find a seed that does NOT graze on its first decision, then
    // check its second decision is not the same roll
    for (let i = 0; i < 200; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 200);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass);
      if (d.state !== 'graze' && d.grazeRolls === 1) {
        const first = grazeHash(i / 200, 0, 0);
        const second = grazeHash(i / 200, 1, 0);
        return first !== second && first >= GRAZE_CHANCE;
      }
    }
    return false;
  })(),
  '');
check('roll: an anchor-forced fawn never grazes (a fawn that strayed past its mother turns back, it does not eat out there)',
  (() => {
    let grazed = 0;
    for (let i = 0; i < 50; i++) {
      const f = mkFawn(30, 0, FAWN_HP, i / 50);
      const anchor = { x: 0, y: 0, radius: FAWN_FOLLOW_RADIUS };
      tickFawn(f, 0.5, 1000, 1000, false, [], noBlock, anchor, undefined, grass);
      if (f.state === 'graze') grazed++;
    }
    return grazed === 0;
  })(),
  '');

// --- while grazing ---------------------------------------------------------------
check('graze: a grazing deer stands still (position identical over 10 ticks of 0.5s)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'graze';
    d.grazeT = 20;
    for (let i = 0; i < 10; i++) tickDeer(d, 0.5, 1000, 1000, false, [], noBlock);
    return d.state === 'graze' && d.x === 0 && d.y === 0;
  })(),
  '');
check('graze: a grazing fawn stands still too (same rule, 0.6x animal)',
  (() => {
    const f = mkFawn(0, 0);
    f.state = 'graze';
    f.grazeT = 20;
    for (let i = 0; i < 10; i++) tickFawn(f, 0.5, 1000, 1000, false, [], noBlock);
    return f.state === 'graze' && f.x === 0 && f.y === 0;
  })(),
  '');
check('graze: a graze lasts 10-30s then the deer wanders on (grazeT 15 -> wander after exactly 15 ticks of 1s)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'graze';
    d.grazeT = 15;
    let ticks = 0;
    while (d.state === 'graze' && ticks < 40) {
      tickDeer(d, 1, 1000, 1000, false, [], noBlock);
      ticks++;
    }
    return d.state === 'wander' && ticks === 15 && d.retarget === 0;
  })(),
  '');
check('graze: a rolled graze always lasts within 10-30s (20 seeds, step 1s until it ends)',
  (() => {
    for (let i = 0; i < 20; i++) {
      const d = mkDeer(0, 0, DEER_HP, i / 20);
      tickDeer(d, 0.5, 1000, 1000, false, [], noBlock, undefined, undefined, grass);
      if (d.state !== 'graze') continue;
      let ticks = 0;
      while (d.state === 'graze' && ticks < 40) {
        tickDeer(d, 1, 1000, 1000, false, [], noBlock);
        ticks++;
      }
      if (ticks < GRAZE_MIN_SEC || ticks > GRAZE_MAX_SEC + 1) return false;
    }
    return true;
  })(),
  '');
check('graze: grazing does NOT heal (a wounded deer at 20 HP is still at 20 HP after a full graze)',
  (() => {
    const d = mkDeer(0, 0, 20);
    d.state = 'graze';
    d.grazeT = 20;
    for (let i = 0; i < 20; i++) tickDeer(d, 1, 1000, 1000, false, [], noBlock);
    return d.hp === 20 && d.state === 'wander';
  })(),
  '');

// --- threat while grazing: the alert penalty --------------------------------------
check('alert: a grazing deer does NOT notice a walking player at 17m (18-2=16m), but an alert deer does',
  !deerThreat({ ...mkDeer(0, 0), state: 'graze' }, 17, 0, false, []) &&
  !!deerThreat(mkDeer(0, 0), 17, 0, false, []),
  '');
check('alert: a grazing deer still notices a walking player at 15m (inside the shrunk 16m radius)',
  !!deerThreat({ ...mkDeer(0, 0), state: 'graze' }, 15, 0, false, []),
  '');
check('alert: a grazing deer does NOT notice a sneaking player at 9m (10-2=8m), but notices one at 7m',
  !deerThreat({ ...mkDeer(0, 0), state: 'graze' }, 9, 0, true, []) &&
  !!deerThreat({ ...mkDeer(0, 0), state: 'graze' }, 7, 0, true, []),
  '');
check('alert: a grazing deer does NOT notice a zombie at 9m (10-2=8m), but notices one at 7m',
  !deerThreat({ ...mkDeer(0, 0), state: 'graze' }, 100, 100, false, [{ x: 9, y: 0 }]) &&
  !!deerThreat({ ...mkDeer(0, 0), state: 'graze' }, 100, 100, false, [{ x: 7, y: 0 }]),
  '');
check('alert: a grazing fawn does NOT notice a walking player at 11m (12-2=10m), but notices one at 9m',
  !fawnThreat({ ...mkFawn(0, 0), state: 'graze' }, 11, 0, false, []) &&
  !!fawnThreat({ ...mkFawn(0, 0), state: 'graze' }, 9, 0, false, []),
  '');
check('alert: the penalty is exactly 2m on every radius (deer 18/10/10 -> 16/8/8, fawn 12/6/8 -> 10/4/6)',
  DEER_FLEE_RADIUS - GRAZE_ALERT_PENALTY_M === 16 &&
  DEER_FLEE_RADIUS_SNEAK - GRAZE_ALERT_PENALTY_M === 8 &&
  DEER_ZOMBIE_FLEE_RADIUS - GRAZE_ALERT_PENALTY_M === 8 &&
  FAWN_FLEE_RADIUS - GRAZE_ALERT_PENALTY_M === 10 &&
  FAWN_FLEE_RADIUS_SNEAK - GRAZE_ALERT_PENALTY_M === 4 &&
  FAWN_ZOMBIE_FLEE_RADIUS - GRAZE_ALERT_PENALTY_M === 6,
  '');
check('alert: a grazing deer bolts the SAME frame a threat appears (no delay — grazing never slows fleeing)',
  (() => {
    const d = mkDeer(0, 0);
    d.state = 'graze';
    d.grazeT = 20;
    const fled = tickDeer(d, 0.1, 10, 0, false, [], noBlock);
    return fled === 'fled' && d.state === 'flee' && d.grazeT === 0 && d.x < 0;
  })(),
  '');
check('alert: a grazing fawn bolts with its mother\'s alarm too (herd alarm still reaches a grazer)',
  (() => {
    const f = mkFawn(0, 0);
    f.state = 'graze';
    f.grazeT = 20;
    const alarms = [{ x: 5, y: 0, tx: 30, ty: 0 }];
    const fled = tickFawn(f, 0.1, 1000, 1000, false, [], noBlock, undefined, alarms);
    return fled === 'fled' && f.state === 'flee';
  })(),
  '');
check('alert: a non-grazing deer is unchanged by the penalty (player at 17m still scares an alert deer)',
  !!animalThreat(mkDeer(0, 0), 17, 0, false, [], DEER_SPEC) &&
  !animalThreat({ ...mkDeer(0, 0), state: 'graze' }, 17, 0, false, [], DEER_SPEC),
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
const updateDeerFn = (() => {
  const i = scene.indexOf('private updateDeer(');
  return scene.slice(i, scene.indexOf('private killDeer('));
})();
const updateFawnsFn = (() => {
  const i = scene.indexOf('private updateFawns(');
  return scene.slice(i, scene.indexOf('private killFawn('));
})();
check('wiring: updateDeer passes the grass test into tickDeer (grazing needs grass underfoot)',
  updateDeerFn.includes('(x, y) => this.isGrassSpot(x, y)'),
  '');
check('wiring: updateFawns passes the grass test into tickFawn',
  updateFawnsFn.includes('(x, y) => this.isGrassSpot(x, y)'),
  '');
check('wiring: drawDeer has a graze branch — head down at the grass (state === \'graze\')',
  deerFn.includes("d.state === 'graze'"),
  '');
check('wiring: drawDeer draws the grass it is eating (a torn green tuft at the mouth)',
  deerFn.includes('0x5a8a3a') && deerFn.includes('0x7ab54a'),
  '');
check('wiring: a grazing buck\'s antlers ride low with the head (antlers are drawn in the graze branch too — GĐ81: 3 buck branches now, alert + graze + sleep)',
  deerFn.includes("grazing") && deerFn.split("if (d.sex === 'buck')").length === 4,
  '');
check('wiring: drawFawn has a graze branch — head down at the grass, same nibble as an adult',
  fawnFn.includes("f.state === 'graze'") && fawnFn.includes('0x5a8a3a'),
  '');
check('wiring: drawFawn never draws antlers, grazing or not (the antler colour 0xd8cdb8 lives only in drawDeer)',
  !fawnFn.includes('0xd8cdb8'),
  '');
check('wiring: drawRabbit has NO graze branch (rabbits keep hopping — no head-down graze)',
  !rabbitFn.includes('graze'),
  '');
check('wiring: every animal spawn initialises the graze fields (5 literals: 2 rabbit + 1 deer + 2 fawn)',
  (scene.match(/grazeT: 0,/g) || []).length === 5 &&
  (scene.match(/grazeRolls: 0,/g) || []).length === 5,
  `${(scene.match(/grazeT: 0,/g) || []).length}`);
check('wiring: the scene still spawns the same herds (1 buck + does + fawns around one meadow — grazing did not touch spawn)',
  scene.includes('this.spawnHerdAdult(\'buck\')') && scene.includes('this.spawnHerdFawns()'),
  '');

// --- save contract ----------------------------------------------------------------------
check('save: grazing is never saved (animals are ambient wildlife — no graze field in save.ts)',
  !saveSrc.includes('graze'),
  '');
check('save: animals are still not saved at all (no deer / fawn / rabbit lists in save.ts)',
  !saveSrc.includes('deer') && !saveSrc.includes('fawn') && !saveSrc.includes('rabbits'),
  '');

console.log(`\n${total - fail}/${total} GRAZE CHECKS PASSED`);
if (fail > 0) {
  console.log(`${fail} GRAZE CHECKS FAILED`);
  process.exit(1);
}
