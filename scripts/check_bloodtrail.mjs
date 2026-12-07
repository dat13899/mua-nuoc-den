// GĐ76 blood-trail self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits + GĐ75
// deer unchanged; GĐ13 zombie-corpse pools and GĐ60 player blood
// untouched), the trail model (drop spacing by wound severity,
// 30-game-minute lifetime with fading, bleed-out for severe wounds
// only), the flight-path simulation (drops land in order along the
// path the animal actually ran), the scene wiring (tick hooks /
// bleed-out kill / sweep / drawing / reset) and the save contract
// (the trail is ambient wildlife state — NOT saved; an old save
// loads and starts with a clean ground). Run: node scripts/check_bloodtrail.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'bloodtrail-bundle.mjs');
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
  // GĐ76 module under test
  BLOODTRAIL_DROP_EVERY_M, BLOODTRAIL_DROP_EVERY_M_HEAVY, BLOODTRAIL_HEAVY_HP_FRAC,
  BLOODTRAIL_LIFETIME_MIN, BLOODTRAIL_CAP, BLOODTRAIL_BLEED_PER_MIN,
  BLOODTRAIL_DROP_RADIUS_M, BLOODTRAIL_DROP_RADIUS_M_HEAVY,
  BLOODTRAIL_DROP_ALPHA, BLOODTRAIL_DROP_ALPHA_HEAVY, BLOODTRAIL_FADE_FLOOR,
  isWounded, isSeverelyWounded, dropSpacingM, dropRadiusM, dropAlpha,
  dropExpired, sweepBloodTrail, stepBloodTrail, bleedHp,
  // GĐ74/GĐ75 animals (must be unchanged)
  RABBIT_HP, DEER_HP, RABBIT_SPEC, DEER_SPEC, RABBIT_FLEE_SPEED, DEER_FLEE_SPEED,
  // audit: the things GĐ76 reuses (must already exist, unchanged)
  CORPSE_ROT_MIN, CORPSE_MAX, spawnBloodBurst, addBloodDecal,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const zoneSrc = readFileSync('src/zonetransfer.ts', 'utf8');
const corpsesSrc = readFileSync('src/corpses.ts', 'utf8');
const bloodSrc = readFileSync('src/blood.ts', 'utf8');
const animalsSrc = readFileSync('src/animals.ts', 'utf8');
const entrySrc = readFileSync('scripts/check-entry.ts', 'utf8');
const trailSrc = readFileSync('src/bloodtrail.ts', 'utf8');
const approx = (a, b) => Math.abs(a - b) < 1e-9;

// --- audit: what GĐ76 reuses (and must NOT have changed) -------------------
check('audit: GĐ74 rabbits unchanged (HP 10, flee 5.5 m/s)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_SPEC.fleeSpeed === 5.5, `${RABBIT_HP}/${RABBIT_FLEE_SPEED}`);
check('audit: GĐ75 deer unchanged (HP 40, flee 7.0 m/s)',
  DEER_HP === 40 && DEER_FLEE_SPEED === 7.0 && DEER_SPEC.fleeSpeed === 7.0, `${DEER_HP}/${DEER_FLEE_SPEED}`);
check('audit: GĐ13 zombie-corpse pools unchanged (rot 12h, cap 100, no trail)',
  CORPSE_ROT_MIN === 12 * 60 && CORPSE_MAX === 100 && !corpsesSrc.includes('trail'),
  `${CORPSE_ROT_MIN}/${CORPSE_MAX}`);
check('audit: GĐ60 player blood untouched (blood.ts has no trail)',
  !bloodSrc.includes('trail') && !trailSrc.includes("from '../blood'") && !trailSrc.includes("from './blood'"),
  '');
check('audit: GĐ25 blood-burst VFX still exists (the trail draws ground drops, it does not replace the burst)',
  typeof spawnBloodBurst === 'function' && typeof addBloodDecal === 'function', '');
check('audit: animals.ts carries the per-animal trail accumulator (trailDist on Animal)',
  animalsSrc.includes('trailDist: number;'), '');

// --- model: constants ---------------------------------------------------------
check('model: drop spacing light 2m / heavy 1m, severe below 30% HP',
  BLOODTRAIL_DROP_EVERY_M === 2 && BLOODTRAIL_DROP_EVERY_M_HEAVY === 1 && BLOODTRAIL_HEAVY_HP_FRAC === 0.3,
  `${BLOODTRAIL_DROP_EVERY_M}/${BLOODTRAIL_DROP_EVERY_M_HEAVY}/${BLOODTRAIL_HEAVY_HP_FRAC}`);
check('model: lifetime 30 game-minutes, cap 60 drops, bleed 1 HP per game-minute',
  BLOODTRAIL_LIFETIME_MIN === 30 && BLOODTRAIL_CAP === 60 && BLOODTRAIL_BLEED_PER_MIN === 1,
  `${BLOODTRAIL_LIFETIME_MIN}/${BLOODTRAIL_CAP}/${BLOODTRAIL_BLEED_PER_MIN}`);
check('model: heavy drops bigger (0.3m vs 0.16m) and darker (alpha 0.8 vs 0.5)',
  BLOODTRAIL_DROP_RADIUS_M_HEAVY === 0.3 && BLOODTRAIL_DROP_RADIUS_M === 0.16 &&
  BLOODTRAIL_DROP_ALPHA_HEAVY === 0.8 && BLOODTRAIL_DROP_ALPHA === 0.5 && BLOODTRAIL_FADE_FLOOR === 0.3,
  '');

// --- model: wound severity ----------------------------------------------------
check('model: unwounded animal is not wounded (40/40, 10/10)',
  !isWounded(40, 40) && !isWounded(10, 10) && !isWounded(0, 40), '');
check('model: wounded animal is wounded (39/40, 5/40, 9/10)',
  isWounded(39, 40) && isWounded(5, 40) && isWounded(9, 10), '');
check('model: exactly 30% HP is NOT severe (12/40, 3/10); below it is (11/40, 2/10)',
  !isSeverelyWounded(12, 40) && !isSeverelyWounded(3, 10) &&
  isSeverelyWounded(11, 40) && isSeverelyWounded(2, 10), '');
check('model: spacing is 2m light (28/40 knife nick) and 1m heavy (5/40 pistol shot)',
  dropSpacingM(28, 40) === 2 && dropSpacingM(5, 40) === 1 && dropSpacingM(39, 40) === 2, '');
check('model: drop radius by weight (light 0.16, heavy 0.3)',
  dropRadiusM(false) === 0.16 && dropRadiusM(true) === 0.3, '');

// --- model: fading ------------------------------------------------------------
check('model: fresh drop is full alpha (light 0.5, heavy 0.8)',
  approx(dropAlpha(false, 0), 0.5) && approx(dropAlpha(true, 0), 0.8), '');
check('model: halfway through life the drop is faded but visible (light: 0.5 * 0.65 = 0.325)',
  approx(dropAlpha(false, 15), 0.325), dropAlpha(false, 15));
check('model: at/past the lifetime the drop is gone (alpha 0)',
  dropAlpha(false, 30) === 0 && dropAlpha(true, 30) === 0 && dropAlpha(false, 45) === 0, '');
check('model: drop expires exactly at 30 game-minutes (born 100, gone at 130, alive at 129)',
  !dropExpired({ bornMin: 100 }, 129) && dropExpired({ bornMin: 100 }, 130), '');

// --- model: sweep -------------------------------------------------------------
check('model: sweep removes dried drops only (born 100: kept at 129, gone at 130)',
  sweepBloodTrail([{ id: 1, bornMin: 100, heavy: false }, { id: 2, bornMin: 100, heavy: true }], 129).length === 2 &&
  sweepBloodTrail([{ id: 1, bornMin: 100, heavy: false }, { id: 2, bornMin: 100, heavy: true }], 130).length === 0,
  '');
check('model: sweep enforces the cap oldest-first (65 fresh drops -> 60, first kept id 6)',
  (() => {
    const drops = [];
    for (let i = 1; i <= 65; i++) drops.push({ id: i, x: i, y: 0, bornMin: 100, heavy: false });
    const kept = sweepBloodTrail(drops, 100);
    return kept.length === 60 && kept[0].id === 6 && kept[59].id === 65;
  })(), '');

// --- model: stepping the trail --------------------------------------------------
const fixedRng = () => 0.5; // zero jitter — drops land exactly on the path
check('model: wounded deer fleeing 10m at spacing 2m leaves 5 drops, in path order',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 20, trailDist: 0 }; // deer 20/40 = 50%, light wound
    let id = 1;
    for (let s = 0; s < 5; s++) {
      a.x += 2;
      id = stepBloodTrail(drops, a, 40, 2, 100, id, fixedRng);
    }
    return drops.length === 5 && drops.every((d, i) => i === 0 || d.x > drops[i - 1].x) &&
      drops.every((d) => d.heavy === false) && approx(drops[0].x, 2) && approx(drops[4].x, 10) &&
      drops.every((d) => d.bornMin === 100) && id === 6;
  })(), '');
check('model: the accumulator carries leftovers (1m steps at spacing 2m: a drop every 2nd step, 1m left over)',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 39, trailDist: 0 };
    let id = 1;
    for (let s = 0; s < 5; s++) {
      a.x += 1;
      id = stepBloodTrail(drops, a, 40, 1, 100, id, fixedRng);
    }
    return drops.length === 2 && a.trailDist === 1 && id === 3;
  })(), '');
check('model: severely wounded deer drops every 1m, all heavy (11/40 over 4m -> 4 heavy drops)',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 11, trailDist: 0 };
    let id = 1;
    id = stepBloodTrail(drops, a, 40, 4, 100, id, fixedRng);
    return drops.length === 4 && drops.every((d) => d.heavy === true) && id === 5;
  })(), '');
check('model: unwounded animal leaves nothing (40/40 over 10m -> 0 drops)',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 40, trailDist: 0 };
    const id = stepBloodTrail(drops, a, 40, 10, 100, 1, fixedRng);
    return drops.length === 0 && id === 1;
  })(), '');
check('model: dead animal leaves nothing (0/40 over 10m -> 0 drops)',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 0, trailDist: 0 };
    const id = stepBloodTrail(drops, a, 40, 10, 100, 1, fixedRng);
    return drops.length === 0 && id === 1;
  })(), '');
check('model: the cap is enforced while stepping (70m at spacing 1m -> 60 drops, first kept id 11)',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 11, trailDist: 0 };
    const id = stepBloodTrail(drops, a, 40, 70, 100, 1, fixedRng);
    return drops.length === 60 && drops[0].id === 11 && id === 71;
  })(), '');
check('model: drops sit on the path the animal ran (jittered at most +-0.15m off the line)',
  (() => {
    const drops = [];
    const a = { x: 0, y: 0, hp: 20, trailDist: 0 };
    let id = 1;
    for (let s = 0; s < 4; s++) {
      a.x += 2;
      id = stepBloodTrail(drops, a, 40, 2, 100, id); // real rng
    }
    return drops.length === 4 && drops.every((d) => Math.abs(d.y) <= 0.15 && d.x >= 1.85);
  })(), '');

// --- model: bleed-out -----------------------------------------------------------
check('model: light wounds do NOT bleed out (deer 28/40 over 5 game-min stays 28)',
  bleedHp(28, 40, 5) === 28 && bleedHp(39, 40, 60) === 39, '');
check('model: severe wounds bleed 1 HP per game-minute (deer 11/40 over 2.5 min -> 8.5)',
  approx(bleedHp(11, 40, 2.5), 8.5), bleedHp(11, 40, 2.5));
check('model: a pistol-shot deer (5/40) dies in 5 game-minutes if left to run',
  approx(bleedHp(5, 40, 5), 0), bleedHp(5, 40, 5));
check('model: a rabbit at 2/10 HP dies in 2 game-minutes (bleed-out kills, the caller makes the carcass)',
  approx(bleedHp(2, 10, 2), 0) && bleedHp(2, 10, 1) === 1, '');
check('model: a dead animal stays dead (bleedHp(0) is 0)',
  bleedHp(0, 40, 5) === 0, '');

// --- scene wiring ---------------------------------------------------------------
check('scene: bloodTrail list + nextId fields exist',
  scene.includes('private bloodTrail: BloodDrop[] = [];') && scene.includes('private bloodTrailNextId = 1;'), '');
check('scene: a fresh run starts with a clean ground (create resets the trail)',
  (scene.match(/this\.bloodTrail = \[\];/g) || []).length === 1 &&
  scene.includes('this.bloodTrailNextId = 1;'), '');
check('scene: all 5 animal spawn sites init the trail accumulator (rabbit spawn + trickle, deer herd-adult spawn — one site for create + trickle, fawn herd spawn + trickle — GĐ79)',
  (scene.match(/trailDist: 0,/g) || []).length === 5, (scene.match(/trailDist: 0,/g) || []).length);
check('scene: rabbit tick drops the trail while fleeing wounded + bleeds severe wounds out',
  (() => {
    const start = scene.indexOf('private updateRabbits(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const fn = scene.slice(start, end);
    return fn.includes("if (r.state === 'flee' && isWounded(r.hp, RABBIT_HP))") &&
      fn.includes('stepBloodTrail(') && fn.includes('bleedHp(r.hp, RABBIT_HP, dt * SURVIVAL.minPerRealSec)') &&
      fn.includes("this.killRabbit(r, 'bleed')");
  })(), '');
check('scene: deer tick drops the trail while fleeing wounded + bleeds severe wounds out',
  (() => {
    const start = scene.indexOf('private updateDeer(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const fn = scene.slice(start, end);
    return fn.includes("if (d.state === 'flee' && isWounded(d.hp, DEER_HP))") &&
      fn.includes('stepBloodTrail(') && fn.includes('bleedHp(d.hp, DEER_HP, dt * SURVIVAL.minPerRealSec)') &&
      fn.includes("this.killDeer(d, 'bleed')");
  })(), '');
check('scene: bleed-out kills do not run mid-iteration (collected first, killed after the loop)',
  scene.includes('const bledOut: Rabbit[] = [];') && scene.includes('const bledOut: Deer[] = [];') &&
  scene.includes('for (const r of bledOut) this.killRabbit(r, \'bleed\');') &&
  scene.includes('for (const d of bledOut) this.killDeer(d, \'bleed\');'), '');
check('scene: killRabbit / killDeer take the bleed cause + a trail-ending notice',
  scene.includes("private killRabbit(r: Rabbit, cause: 'melee' | 'shot' | 'runover' | 'bleed')") &&
  scene.includes("private killDeer(d: Deer, cause: 'melee' | 'shot' | 'runover' | 'bleed')") &&
  scene.includes('Thỏ mất máu mà chết — xác nằm cuối vệt máu') &&
  scene.includes('Hươu mất máu mà chết — xác nằm cuối vệt máu'), '');
check('scene: the trail sweep runs in updateZombies (all three update branches) and kills nothing there',
  (() => {
    const start = scene.indexOf('private updateZombies(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const uz = scene.slice(start, end);
    return uz.includes('sweepBloodTrail(this.bloodTrail, this.clockMin)') &&
      !uz.includes('killRabbit') && !uz.includes('killDeer');
  })(), '');
check('scene: drops are drawn on the ground after the blood decals (smaller, fading with age)',
  scene.includes('GĐ76: blood-trail drops from wounded animals') &&
  scene.includes('dropRadiusM(bd.heavy)') &&
  scene.includes('dropAlpha(bd.heavy, this.clockMin - bd.bornMin)'), '');
check('scene: the trail is imported from the pure module (no inline copy)',
  scene.includes("from '../bloodtrail';") && entrySrc.includes("export * from '../src/bloodtrail';"), '');

// --- save contract --------------------------------------------------------------
check('save: the trail is NOT serialized (save.ts has no bloodTrail / BloodDrop)',
  !saveSrc.includes('bloodTrail') && !saveSrc.includes('BloodDrop'), '');
check('save: the trail is NOT carried across a zone hop (zonetransfer.ts has no bloodTrail)',
  !zoneSrc.includes('bloodTrail') && !zoneSrc.includes('BloodDrop'), '');
check('save: old save loads — the trail is only ever reset or swept, never restored from a save',
  (scene.match(/this\.bloodTrail =/g) || []).length === 2 &&
  scene.includes('this.bloodTrail = [];') &&
  scene.includes('this.bloodTrail = sweepBloodTrail(this.bloodTrail, this.clockMin);') &&
  !scene.includes('save.bloodTrail'),
  (scene.match(/this\.bloodTrail =/g) || []).length);

console.log(`\n${total - fail}/${total} bloodtrail asserts passed`);
if (fail > 0) {
  console.log('BLOODTRAIL CHECKS FAILED');
  process.exit(1);
}
console.log('ALL BLOODTRAIL CHECKS PASSED');
