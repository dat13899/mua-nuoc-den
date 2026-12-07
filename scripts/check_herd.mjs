// GĐ79 deer herd self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits unchanged
// and still solitary; GĐ75 deer + GĐ78 fawn numbers unchanged; traps
// untouched), the herd model (1 herd per zone: 1 buck + 2-3 does +
// 1-2 fawns around one meadow; herd anchor; herd alarm), the
// arrived-calm fix in the shared step, the scene wiring (herd
// spawn / anchor / alarm / trickle — incl. the extinct-herd
// restart that must NOT wipe carcasses) and the save contract (the
// herd is ambient wildlife — NOT saved; an old save loads and gets
// a fresh herd). Run: node scripts/check_herd.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'herd-bundle.mjs');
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
  // GĐ79 module under test
  HERD_COUNT_PER_ZONE, HERD_DOES_MIN, HERD_DOES_MAX, HERD_FAWNS_MIN, HERD_FAWNS_MAX,
  HERD_RADIUS, HERD_ALARM_RADIUS, HERD_SPAWN_RING_MIN, HERD_SPAWN_RING_MAX,
  pickHerdComposition, herdSize, herdAlarmThreat,
  deerThreat, fawnThreat, tickDeer, tickFawn, tickRabbit,
  DEER_SPEC, FAWN_SPEC, RABBIT_SPEC,
  // GĐ74/75/78 (must be unchanged)
  RABBIT_HP, RABBIT_FLEE_RADIUS, RABBIT_FLEE_RADIUS_SNEAK, RABBIT_ZOMBIE_FLEE_RADIUS,
  RABBIT_FLEE_SPEED, RABBIT_WANDER_SPEED, RABBIT_CALM_RADIUS, RABBIT_CALM_TIME_SEC,
  RABBIT_COUNT_PER_ZONE, RABBIT_BUTCHER_TIME_SEC, RABBIT_BUTCHER_MEAT, RABBIT_BUTCHER_HIDE,
  RABBIT_BUTCHER_SINEW, RABBIT_BUTCHER_BONES,
  DEER_HP, DEER_FLEE_RADIUS, DEER_FLEE_RADIUS_SNEAK, DEER_ZOMBIE_FLEE_RADIUS,
  DEER_FLEE_SPEED, DEER_WANDER_SPEED, DEER_CALM_RADIUS, DEER_CALM_TIME_SEC,
  DEER_BUTCHER_TIME_SEC, DEER_BUTCHER_MEAT, DEER_BUTCHER_HIDE,
  DEER_BUTCHER_SINEW, DEER_BUTCHER_BONES, DEER_CARCASS_CAP, DEER_OPEN_GRASS_RADIUS,
  FAWN_HP, FAWN_FLEE_RADIUS, FAWN_FLEE_RADIUS_SNEAK, FAWN_ZOMBIE_FLEE_RADIUS,
  FAWN_FLEE_SPEED, FAWN_WANDER_SPEED, FAWN_CALM_RADIUS, FAWN_CALM_TIME_SEC,
  FAWN_BUTCHER_TIME_SEC, FAWN_BUTCHER_MEAT, FAWN_BUTCHER_HIDE,
  FAWN_BUTCHER_SINEW, FAWN_BUTCHER_BONES, FAWN_CARCASS_CAP,
  FAWN_FOLLOW_RADIUS, FAWN_SPAWN_RING_MIN, FAWN_SPAWN_RING_MAX,
  butcherDeerYield, butcherFawnYield, butcherRabbitYield,
  // audit: the things GĐ79 reuses (must already exist, unchanged)
  TRAP_ANIMALS, trapAnimalById,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const trappingSrc = readFileSync('src/trapping.ts', 'utf8');
const animalsSrc = readFileSync('src/animals.ts', 'utf8');

// --- audit: what GĐ79 reuses (and must NOT have changed) -------------------
check('audit: GĐ74 rabbits unchanged (HP 10, flee 5.5, 5/zone, butcher 8s, yield 2+1+1 sinew, 0 bones)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_COUNT_PER_ZONE === 5 &&
  RABBIT_BUTCHER_TIME_SEC === 8 && RABBIT_BUTCHER_MEAT === 2 && RABBIT_BUTCHER_HIDE === 1 &&
  RABBIT_BUTCHER_SINEW === 1 && RABBIT_BUTCHER_BONES === 0 &&
  RABBIT_FLEE_RADIUS === 12 && RABBIT_FLEE_RADIUS_SNEAK === 6 && RABBIT_ZOMBIE_FLEE_RADIUS === 8 &&
  RABBIT_WANDER_SPEED === 0.8 && RABBIT_CALM_RADIUS === 20 && RABBIT_CALM_TIME_SEC === 3,
  `${RABBIT_HP}/${RABBIT_FLEE_SPEED}/${RABBIT_COUNT_PER_ZONE}`);
check('audit: GĐ75 deer unchanged (HP 40, flee 7.0, radii 18/10/10, wander 1.2, calm 25m/3s, butcher 20s, yield 6+1+2+5)',
  DEER_HP === 40 && DEER_FLEE_SPEED === 7.0 &&
  DEER_FLEE_RADIUS === 18 && DEER_FLEE_RADIUS_SNEAK === 10 && DEER_ZOMBIE_FLEE_RADIUS === 10 &&
  DEER_WANDER_SPEED === 1.2 && DEER_CALM_RADIUS === 25 && DEER_CALM_TIME_SEC === 3 &&
  DEER_BUTCHER_TIME_SEC === 20 && DEER_BUTCHER_MEAT === 6 && DEER_BUTCHER_HIDE === 1 &&
  DEER_BUTCHER_SINEW === 2 && DEER_BUTCHER_BONES === 5 && DEER_CARCASS_CAP === 10 &&
  DEER_OPEN_GRASS_RADIUS === 8,
  `${DEER_HP}/${DEER_FLEE_SPEED}`);
check('audit: GĐ78 fawns unchanged (HP 15, flee 4.5, radii 12/6/8, wander 1.0, calm 20m/3s, butcher 10s, yield 2+1+1+0, follow 8m, ring 2-4m)',
  FAWN_HP === 15 && FAWN_FLEE_SPEED === 4.5 &&
  FAWN_FLEE_RADIUS === 12 && FAWN_FLEE_RADIUS_SNEAK === 6 && FAWN_ZOMBIE_FLEE_RADIUS === 8 &&
  FAWN_WANDER_SPEED === 1.0 && FAWN_CALM_RADIUS === 20 && FAWN_CALM_TIME_SEC === 3 &&
  FAWN_BUTCHER_TIME_SEC === 10 && FAWN_BUTCHER_MEAT === 2 && FAWN_BUTCHER_HIDE === 1 &&
  FAWN_BUTCHER_SINEW === 1 && FAWN_BUTCHER_BONES === 0 && FAWN_CARCASS_CAP === 10 &&
  FAWN_FOLLOW_RADIUS === 8 && FAWN_SPAWN_RING_MIN === 2 && FAWN_SPAWN_RING_MAX === 4,
  `${FAWN_HP}/${FAWN_FLEE_SPEED}`);
check('audit: the old scattered counts are gone (no DEER_COUNT_PER_ZONE / FAWN_COUNT_PER_ZONE — the herd composition replaces them)',
  M.DEER_COUNT_PER_ZONE === undefined && M.FAWN_COUNT_PER_ZONE === undefined,
  `${M.DEER_COUNT_PER_ZONE}/${M.FAWN_COUNT_PER_ZONE}`);
check('audit: GĐ15 traps untouched (trap rabbit still 2 abstract meat, no live-deer/fawn entity there)',
  trapAnimalById('rabbit').meat === 2 && TRAP_ANIMALS.find((a) => a.id === 'rabbit')?.meat === 2 &&
  !trappingSrc.includes('Deer') && !trappingSrc.includes('Fawn') && !trappingSrc.includes('herd'),
  '');
check('audit: deer + fawn butcher yields still flat (deer 6+1+2+5, fawn 2+1+1+0, rabbit 2+1+1+0)',
  (() => {
    const d = butcherDeerYield();
    const f = butcherFawnYield();
    const r = butcherRabbitYield();
    return d.meat === 6 && d.hide === 1 && d.sinew === 2 && d.bones === 5 &&
      f.meat === 2 && f.hide === 1 && f.sinew === 1 && f.bones === 0 &&
      r.meat === 2 && r.hide === 1 && r.sinew === 1 && r.bones === 0;
  })(),
  '');

// --- constants: the herd table ---------------------------------------------
check('herd: 1 herd per zone, 1 buck + 2-3 does + 1-2 fawns (B42: "2-5 does plus at most 1 buck and the fawns", low end)',
  HERD_COUNT_PER_ZONE === 1 && HERD_DOES_MIN === 2 && HERD_DOES_MAX === 3 &&
  HERD_FAWNS_MIN === 1 && HERD_FAWNS_MAX === 2,
  `${HERD_COUNT_PER_ZONE}/${HERD_DOES_MIN}-${HERD_DOES_MAX}/${HERD_FAWNS_MIN}-${HERD_FAWNS_MAX}`);
check('herd: wander radius 15m around the meadow, alarm radius 25m, spawn ring 2-8m from the centre',
  HERD_RADIUS === 15 && HERD_ALARM_RADIUS === 25 &&
  HERD_SPAWN_RING_MIN === 2 && HERD_SPAWN_RING_MAX === 8,
  `${HERD_RADIUS}/${HERD_ALARM_RADIUS}/${HERD_SPAWN_RING_MIN}-${HERD_SPAWN_RING_MAX}`);
check('herd: does stay inside the published B42 range (2-5) and bucks stay at most 1',
  HERD_DOES_MIN >= 2 && HERD_DOES_MAX <= 5 && HERD_DOES_MIN <= HERD_DOES_MAX,
  '');

// --- composition -------------------------------------------------------------
check('composition: rand 0 gives the smallest herd (1 buck + 2 does + 1 fawn = 4)',
  (() => {
    const c = pickHerdComposition(() => 0);
    return c.bucks === 1 && c.does === 2 && c.fawns === 1 && herdSize(c) === 4;
  })(),
  '');
check('composition: rand ~1 gives the largest herd (1 buck + 3 does + 2 fawns = 6)',
  (() => {
    const c = pickHerdComposition(() => 0.99);
    return c.bucks === 1 && c.does === 3 && c.fawns === 2 && herdSize(c) === 6;
  })(),
  '');
check('composition: sweeping the random input never breaks the shape (always 1 buck, 2-3 does, 1-2 fawns, 4-6 total)',
  (() => {
    for (let i = 0; i < 20; i++) {
      const c = pickHerdComposition(() => i / 20);
      if (c.bucks !== 1 || c.does < 2 || c.does > 3 || c.fawns < 1 || c.fawns > 2) return false;
      if (herdSize(c) < 4 || herdSize(c) > 6) return false;
      if (herdSize(c) !== c.bucks + c.does + c.fawns) return false;
    }
    return true;
  })(),
  '');

// --- alarm model ---------------------------------------------------------------
check('alarm: no alarms means no alarm threat',
  herdAlarmThreat([], 0, 0) === null, '');
check('alarm: an alarmed herd-mate 10m away shares its threat (the animal flees the SAME position)',
  (() => {
    const t = herdAlarmThreat([{ x: 10, y: 0, tx: 100, ty: 100 }], 0, 0);
    return !!t && t.x === 100 && t.y === 100;
  })(),
  '');
check('alarm: the alarm only reaches 25m (24m in, 25m exactly out — same boundary rule as the flee radii)',
  herdAlarmThreat([{ x: 10, y: 0, tx: 100, ty: 100 }], 34, 0) !== null &&
  herdAlarmThreat([{ x: 10, y: 0, tx: 100, ty: 100 }], 35, 0) === null,
  '');
check('alarm: the NEAREST alarmed herd-mate wins (its threat is the one to flee)',
  (() => {
    const t = herdAlarmThreat([
      { x: 10, y: 0, tx: 100, ty: 100 },
      { x: 5, y: 0, tx: 200, ty: 200 },
    ], 0, 0);
    return !!t && t.x === 200 && t.y === 200;
  })(),
  '');

// --- alarm + anchor in the shared step ----------------------------------------
const mkDeer = (x, y, sex = 'doe') => ({
  id: 1, x, y, hp: DEER_HP, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0, sex,
});
const mkFawn = (x, y) => ({
  id: 1, x, y, hp: FAWN_HP, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
});
check('step: a deer 20m from the player (outside its own 18m flee radius) flees on a herd-mate alarm 10m away',
  (() => {
    const d = mkDeer(0, 0);
    const fled = tickDeer(d, 0.5, 20, 0, false, [], () => false, undefined,
      [{ x: 10, y: 0, tx: 20, ty: 0 }]);
    return fled === 'fled' && d.state === 'flee' && d.x < 0 && Math.abs(d.x) <= DEER_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('step: the same deer does NOT flee without the alarm (20m is outside its own radius — the alarm is what scared it)',
  (() => {
    const d = mkDeer(0, 0);
    const fled = tickDeer(d, 0.5, 20, 0, false, [], () => false);
    return fled === null && d.state === 'wander';
  })(),
  '');
check('step: an alarm from a herd-mate 40m away does NOT scare it (beyond the 25m alarm radius)',
  (() => {
    const d = mkDeer(0, 0);
    const fled = tickDeer(d, 0.5, 20, 0, false, [], () => false, undefined,
      [{ x: 40, y: 0, tx: 20, ty: 0 }]);
    return fled === null && d.state === 'wander';
  })(),
  '');
check('step: a fawn 15m from the player (outside its own 12m radius) bolts on its mother\'s alarm',
  (() => {
    const f = mkFawn(0, 0);
    const fled = tickFawn(f, 0.5, 15, 0, false, [], () => false, undefined,
      [{ x: 5, y: 0, tx: 15, ty: 0 }]);
    return fled === 'fled' && f.state === 'flee' && f.x < 0 && Math.abs(f.x) <= FAWN_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('step: a buck flees like a doe (no attack — a buck next to the player runs, it does not charge)',
  (() => {
    const d = mkDeer(0, 0, 'buck');
    const fled = tickDeer(d, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && d.state === 'flee' && !('damage' in d) && !('attackCd' in d);
  })(),
  '');
check('step: a calm deer far from the meadow wanders back toward it (anchor — 100m out, 1s, moves west)',
  (() => {
    const d = mkDeer(100, 0);
    tickDeer(d, 1, 1000, 1000, false, [], () => false, { x: 0, y: 0, radius: HERD_RADIUS });
    return d.state === 'wander' && d.x < 100 && d.x >= 100 - DEER_WANDER_SPEED * 1 - 1e-9;
  })(),
  '');
check('step: a calm deer stays on the meadow (10s of wandering never takes it past the 15m herd radius)',
  (() => {
    const d = mkDeer(5, 0);
    for (let i = 0; i < 10; i++) {
      tickDeer(d, 1, 1000, 1000, false, [], () => false, { x: 0, y: 0, radius: HERD_RADIUS });
    }
    return Math.hypot(d.x, d.y) <= HERD_RADIUS + 1e-9;
  })(),
  '');
check('step: a fleeing deer ignores the anchor (it runs AWAY from the threat, not back to the meadow)',
  (() => {
    const d = mkDeer(0, 0);
    const fled = tickDeer(d, 0.5, 5, 0, false, [], () => false, { x: 0, y: 0, radius: HERD_RADIUS });
    return fled === 'fled' && d.state === 'flee' && d.x < 0;
  })(),
  '');

// --- arrived-calm fix (GĐ79) ---------------------------------------------------
check('step: a fleeing deer that already ran to its target calms after 3s even inside the 25m calm radius (GĐ79 fix)',
  (() => {
    const d = mkDeer(0, 0);
    tickDeer(d, 0.1, 5, 0, false, [], () => false); // flees (player 5m)
    if (d.state !== 'flee') return false;
    // player steps back to 20m (inside the 25m calm radius, outside the 18m flee radius)
    tickDeer(d, 0.1, 20, 0, false, [], () => false);
    tickDeer(d, 0.5, 20, 0, false, [], () => false); // runs to its target, arrives
    if (d.state !== 'flee') return false; // not calm yet — under 3s
    if (Math.hypot(d.tx - d.x, d.ty - d.y) >= 0.3) return false; // must have arrived for the fix to apply
    tickDeer(d, 3, 20, 0, false, [], () => false); // 3s standing at the target
    return d.state === 'wander';
  })(),
  '');
check('step: the old calm rule still holds beyond 25m (2s not enough, 4s enough — same as check_deer)',
  (() => {
    const d = mkDeer(0, 0);
    tickDeer(d, 0.1, 5, 0, false, [], () => false); // flees
    if (d.state !== 'flee') return false;
    tickDeer(d, 2, 30, 0, false, [], () => false); // 2s calm — not enough
    if (d.state !== 'wander' && d.state === 'flee') {
      tickDeer(d, 2, 30, 0, false, [], () => false); // 4s total — enough
      return d.state === 'wander';
    }
    return false;
  })(),
  '');

// --- scene wiring ---------------------------------------------------------------
check('scene: herd fields exist (centre + adult target + fawn target)',
  scene.includes('private herdCenter: { x: number; y: number } | null = null;') &&
  scene.includes('private herdAdultTarget = 0;') &&
  scene.includes('private herdFawnTarget = 0;'),
  '');
check('scene: spawnDeer starts a herd (startHerd — composition roll + 1 buck + does around the meadow)',
  scene.includes('private startHerd(): void') &&
  scene.includes('pickHerdComposition(() => Math.random())') &&
  scene.includes("this.spawnHerdAdult('buck');") &&
  scene.includes('this.herdAdultTarget = comp.bucks + comp.does;') &&
  scene.includes('this.herdFawnTarget = comp.fawns;'),
  '');
check('scene: exactly ONE buck is spawned per herd start (spawnHerdAdult(\'buck\') appears once — the trickle only replaces a lost buck)',
  (scene.match(/this\.spawnHerdAdult\('buck'\)/g) || []).length === 1 &&
  scene.includes("const needBuck = !this.deer.some((x) => x.sex === 'buck');"),
  (scene.match(/this\.spawnHerdAdult\('buck'\)/g) || []).length);
check('scene: herd adults spawn in a 2-8m ring around the centre, on grass (spawnHerdAdult)',
  scene.includes('private spawnHerdAdult(sex:') &&
  scene.includes('HERD_SPAWN_RING_MIN') && scene.includes('HERD_SPAWN_RING_MAX') &&
  scene.includes('if (!this.isGrassSpot(x, y)) continue;'),
  '');
check('scene: the herd meadow is an open-grass deer spot 60m from the player (pickDeerSpot, same as before)',
  scene.includes('const meadow = this.pickDeerSpot(DEER_SPAWN_MIN_PLAYER_DIST);') &&
  scene.includes('if (!meadow) return;'),
  '');
check('scene: collectHerdAlarms shares the threat of every fleeing deer/fawn (deerThreat + fawnThreat)',
  scene.includes('private collectHerdAlarms(): HerdAlarm[]') &&
  scene.includes('const t = deerThreat(d, this.player.x, this.player.y, this.sneaking, this.zombies);') &&
  scene.includes('const t = fawnThreat(f, this.player.x, this.player.y, this.sneaking, this.zombies);'),
  '');
check('scene: updateDeer ticks with the herd anchor + the alarm (one frame of lag — collected before the loop)',
  (() => {
    const start = scene.indexOf('private updateDeer(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const fn = scene.slice(start, end);
    return fn.includes('const alarms = this.collectHerdAlarms();') &&
      fn.includes('radius: HERD_RADIUS') &&
      fn.includes('herdAnchor,') && fn.includes('alarms,');
  })(),
  '');
check('scene: updateFawns ticks with a FRESH alarm (collected after updateDeer ran — a fawn bolts with its mother)',
  (() => {
    const start = scene.indexOf('private updateFawns(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const fn = scene.slice(start, end);
    return fn.includes('const alarms = this.collectHerdAlarms();') &&
      fn.includes('anchor,') && fn.includes('alarms,');
  })(),
  '');
check('scene: rabbits get NO herd treatment (spawnRabbits still scatters 5/zone, updateRabbits passes no anchor/alarm)',
  (() => {
    const s0 = scene.indexOf('private spawnRabbits(): void {');
    const s1 = scene.indexOf('\n  private ', s0 + 10);
    const spawn = scene.slice(s0, s1);
    const u0 = scene.indexOf('private updateRabbits(dt: number): void {');
    const u1 = scene.indexOf('\n  private ', u0 + 10);
    const upd = scene.slice(u0, u1);
    return spawn.includes('RABBIT_COUNT_PER_ZONE') && !spawn.includes('herd') &&
      !upd.includes('alarms') && !upd.includes('collectHerdAlarms') && !upd.includes('anchor');
  })(),
  '');
check('scene: the extinct-herd restart does NOT wipe carcasses (startHerd / spawnHerdFawns touch no carcass list)',
  (() => {
    const s0 = scene.indexOf('private startHerd(): void {');
    const s1 = scene.indexOf('\n  private ', s0 + 10);
    const h = scene.slice(s0, s1);
    const f0 = scene.indexOf('private spawnHerdFawns(): void {');
    const f1 = scene.indexOf('\n  private ', f0 + 10);
    const f = scene.slice(f0, f1);
    return !h.includes('Carcass') && !f.includes('Carcass') &&
      scene.includes('if (this.deer.length === 0 && this.fawns.length === 0)') &&
      scene.includes('this.startHerd();') && scene.includes('this.spawnHerdFawns();');
  })(),
  '');
check('scene: the adult trickle tops the herd back up near the meadow (buck if lost, else doe, out of sight)',
  scene.includes('} else if (this.deer.length < this.herdAdultTarget && this.herdCenter) {') &&
  scene.includes("this.spawnHerdAdult(needBuck ? 'buck' : 'doe', DEER_RESPAWN_MIN_PLAYER_DIST);"),
  '');
check('scene: the fawn trickle tops the herd\'s fawns back up (herdFawnTarget, next to a doe when the herd has one)',
  scene.includes('if (this.fawns.length < this.herdFawnTarget)') &&
  scene.includes('private spawnHerdFawns(): void') &&
  scene.includes('for (let i = 0; i < this.herdFawnTarget; i++)'),
  '');
check('scene: fawns still link to a doe of the herd (pickFawnSpot + motherId, unchanged from GĐ78)',
  scene.includes('private pickFawnSpot(minPlayerDist: number)') &&
  scene.includes('motherId: p.motherId') &&
  scene.includes('this.deer.find((d) => d.id === f.motherId)'),
  '');
check('scene: deer + fawns are still ticked from updateZombies (all three update branches)',
  scene.includes('this.updateDeer(dt);') && scene.includes('this.updateFawns(dt);'),
  '');

// --- save contract --------------------------------------------------------------
check('save: the herd is NOT serialized (ambient wildlife — save.ts has no herd field/type)',
  !saveSrc.includes('herd') && !saveSrc.includes('Herd'),
  '');
check('save: old save loads — deer/fawns are never restored from a save (only spawned fresh / filtered on kill)',
  (scene.match(/this\.deer\s*=/g) || []).length === 2 &&
  (scene.match(/this\.fawns\s*=/g) || []).length === 2,
  `${(scene.match(/this\.deer\s*=/g) || []).length}/${(scene.match(/this\.fawns\s*=/g) || []).length}`);
check('save: the animals module documents the herd as ambient wildlife (not saved, fresh per zone)',
  animalsSrc.includes('GĐ79') && animalsSrc.includes('HERD_COUNT_PER_ZONE') &&
  animalsSrc.includes('NOT saved'),
  '');

console.log(`\n${total - fail}/${total} herd asserts passed`);
if (fail > 0) {
  console.log('HERD CHECKS FAILED');
  process.exit(1);
}
console.log('ALL HERD CHECKS PASSED');
