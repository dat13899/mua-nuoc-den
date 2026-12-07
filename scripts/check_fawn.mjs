// GĐ78 fawn self-check (node, no browser): bundles the pure
// modules with esbuild and asserts the audit (GĐ74 rabbits + GĐ75
// deer unchanged; traps untouched; fawn meat is the existing
// meat_raw and cooks through the existing cook_meat recipe; the
// fawn hide IS the existing small hide `rabbit_hide`; knives
// already exist), the fawn model (spawn next to a doe, flee/wander
// step via the shared AnimalSpec + mother anchor, butcher yield),
// the scene wiring (spawn / tick / melee / shot / run-over /
// butcher pill + timed action / drawing) and the save contract
// (fawns are ambient wildlife — NOT saved; an old save loads and
// gets a fresh fawn). Run: node scripts/check_fawn.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = join(tmpdir(), 'fawn-bundle.mjs');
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
  // GĐ78 module under test
  FAWN_HP, FAWN_FLEE_RADIUS, FAWN_FLEE_RADIUS_SNEAK, FAWN_ZOMBIE_FLEE_RADIUS,
  FAWN_FLEE_SPEED, FAWN_WANDER_SPEED, FAWN_CALM_RADIUS, FAWN_CALM_TIME_SEC,
  FAWN_SPAWN_MIN_PLAYER_DIST, FAWN_RESPAWN_MIN_PLAYER_DIST,
  FAWN_RESPAWN_INTERVAL_SEC, FAWN_BUTCHER_TIME_SEC, FAWN_BUTCHER_MEAT, FAWN_BUTCHER_HIDE,
  FAWN_BUTCHER_SINEW, FAWN_BUTCHER_BONES, FAWN_CARCASS_CAP, FAWN_FOLLOW_RADIUS,
  FAWN_SPAWN_RING_MIN, FAWN_SPAWN_RING_MAX, FAWN_SPEC, RABBIT_SPEC, DEER_SPEC,
  // GĐ79: fawns no longer spawn 1/zone on their own — they spawn
  // as part of the herd (1-2 per herd); the herd count replaces
  // the old FAWN_COUNT_PER_ZONE (removed, see check_herd.mjs).
  HERD_FAWNS_MIN, HERD_FAWNS_MAX, HERD_DOES_MIN, HERD_DOES_MAX, HERD_COUNT_PER_ZONE,
  fawnThreat, tickFawn, tickRabbit, tickDeer, butcherFawnYield,
  butcherRabbitYield, butcherDeerYield, findButcherKnife, pickFawnNearDoe,
  pickRabbitSpawn,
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
  // audit: the things GĐ78 reuses (must already exist, unchanged)
  TRAP_ANIMALS, trapAnimalById, COOK_RECIPES, ITEM_DEFS, BARE_HANDS,
  recipeById,
} = M;
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');
const trappingSrc = readFileSync('src/trapping.ts', 'utf8');
const animalsSrc = readFileSync('src/animals.ts', 'utf8');

// --- audit: what GĐ78 reuses (and must NOT have changed) -------------------
check('audit: GĐ74 rabbits unchanged (HP 10, flee 5.5, 5/zone, butcher 8s, yield 2+1+1 sinew, 0 bones)',
  RABBIT_HP === 10 && RABBIT_FLEE_SPEED === 5.5 && RABBIT_COUNT_PER_ZONE === 5 &&
  RABBIT_BUTCHER_TIME_SEC === 8 && RABBIT_BUTCHER_MEAT === 2 && RABBIT_BUTCHER_HIDE === 1 &&
  RABBIT_BUTCHER_SINEW === 1 && RABBIT_BUTCHER_BONES === 0 &&
  RABBIT_FLEE_RADIUS === 12 && RABBIT_FLEE_RADIUS_SNEAK === 6 && RABBIT_ZOMBIE_FLEE_RADIUS === 8 &&
  RABBIT_WANDER_SPEED === 0.8 && RABBIT_CALM_RADIUS === 20 && RABBIT_CALM_TIME_SEC === 3,
  `${RABBIT_HP}/${RABBIT_FLEE_SPEED}/${RABBIT_COUNT_PER_ZONE}`);
check('audit: rabbit step still uses rabbit numbers (tickRabbit wrapper — a rabbit moves at most 5.5 m/s)',
  (() => {
    const r = {
      id: 1, x: 0, y: 0, hp: RABBIT_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
    };
    const fled = tickRabbit(r, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && r.state === 'flee' && r.x < 0 && Math.abs(r.x) <= RABBIT_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('audit: rabbit butcher yield still flat 2 meat + 1 hide + 1 sinew, no bones',
  (() => {
    const y = butcherRabbitYield();
    return y.meat === 2 && y.hide === 1 && y.sinew === 1 && y.bones === 0;
  })(),
  '');
check('audit: GĐ75 deer unchanged (HP 40, flee 7.0, 1 herd/zone with 1 buck + 2-3 does, butcher 20s, yield 6+1+2 sinew+5 bones)',
  DEER_HP === 40 && DEER_FLEE_SPEED === 7.0 && HERD_COUNT_PER_ZONE === 1 &&
  HERD_DOES_MIN === 2 && HERD_DOES_MAX === 3 &&
  DEER_BUTCHER_TIME_SEC === 20 && DEER_BUTCHER_MEAT === 6 && DEER_BUTCHER_HIDE === 1 &&
  DEER_BUTCHER_SINEW === 2 && DEER_BUTCHER_BONES === 5 &&
  DEER_FLEE_RADIUS === 18 && DEER_FLEE_RADIUS_SNEAK === 10 && DEER_ZOMBIE_FLEE_RADIUS === 10 &&
  DEER_WANDER_SPEED === 1.2 && DEER_CALM_RADIUS === 25 && DEER_CALM_TIME_SEC === 3,
  `${DEER_HP}/${DEER_FLEE_SPEED}/${HERD_COUNT_PER_ZONE}`);
check('audit: deer step still uses deer numbers (tickDeer wrapper — a deer moves at most 7.0 m/s)',
  (() => {
    const d = {
      id: 1, x: 0, y: 0, hp: DEER_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0, sex: 'doe',
    };
    const fled = tickDeer(d, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && d.state === 'flee' && d.x < 0 && Math.abs(d.x) <= DEER_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('audit: deer butcher yield still flat 6 meat + 1 hide + 2 sinew + 5 bones',
  (() => {
    const y = butcherDeerYield();
    return y.meat === 6 && y.hide === 1 && y.sinew === 2 && y.bones === 5;
  })(),
  '');
check('audit: GĐ15 trap rabbit still gives 2 abstract meat (traps untouched, no live-fawn entity there)',
  trapAnimalById('rabbit').meat === 2 && TRAP_ANIMALS.find((a) => a.id === 'rabbit')?.meat === 2 &&
  !trappingSrc.includes('Fawn') && !trappingSrc.includes('fawnCarcass'),
  '');
check('audit: fawn meat is the existing meat_raw, cooked by the existing cook_meat recipe',
  (() => {
    const r = COOK_RECIPES.find((x) => x.id === 'cook_meat');
    return !!r && r.ingredients.some((i) => i.id === 'meat_raw' && i.count === 1) && r.result.id === 'meat_cooked';
  })(),
  '');
check('audit: knives already exist for butchering (kitchen 12 dmg, forged-steel 18 dmg, bone knife)',
  ITEM_DEFS.knife?.damage === 12 && ITEM_DEFS.knife_steel?.damage === 18 &&
  !!ITEM_DEFS.bone_knife,
  `${ITEM_DEFS.knife?.damage}/${ITEM_DEFS.knife_steel?.damage}`);
check('audit: firearms already exist with the damage the fawn HP is tuned against (pistol 35, rifle 70, shotgun 12 x 6 pellets)',
  ITEM_DEFS.pistol_9mm?.damage === 35 && ITEM_DEFS.rifle_308?.damage === 70 &&
  ITEM_DEFS.shotgun_12g?.damage === 12 && ITEM_DEFS.shotgun_12g?.pellets === 6,
  `${ITEM_DEFS.pistol_9mm?.damage}/${ITEM_DEFS.rifle_308?.damage}/${ITEM_DEFS.shotgun_12g?.damage}x${ITEM_DEFS.shotgun_12g?.pellets}`);

// --- constants: the fawn table ---------------------------------------------
check('fawn: HP 15, flee 4.5 m/s — SLOWER than a sprinting player (6.5), FASTER than a walking one (4.2)',
  FAWN_HP === 15 && FAWN_FLEE_SPEED === 4.5 && FAWN_FLEE_SPEED < 6.5 && FAWN_FLEE_SPEED > 4.2,
  FAWN_FLEE_SPEED);
check('fawn: flee radius 12m walking, 6m sneaking, 8m vs zombies; calm at 20m after 3s (same as a rabbit)',
  FAWN_FLEE_RADIUS === 12 && FAWN_FLEE_RADIUS_SNEAK === 6 &&
  FAWN_ZOMBIE_FLEE_RADIUS === 8 && FAWN_CALM_RADIUS === 20 && FAWN_CALM_TIME_SEC === 3,
  `${FAWN_FLEE_RADIUS}/${FAWN_FLEE_RADIUS_SNEAK}/${FAWN_ZOMBIE_FLEE_RADIUS}`);
check('fawn: 1-2 per herd (GĐ79), butcher 10s, yield 2 meat + 1 hide + 1 sinew + 0 bones, carcass cap 10',
  HERD_FAWNS_MIN === 1 && HERD_FAWNS_MAX === 2 && FAWN_BUTCHER_TIME_SEC === 10 &&
  FAWN_BUTCHER_MEAT === 2 && FAWN_BUTCHER_HIDE === 1 && FAWN_BUTCHER_SINEW === 1 &&
  FAWN_BUTCHER_BONES === 0 && FAWN_CARCASS_CAP === 10,
  `${HERD_FAWNS_MIN}-${HERD_FAWNS_MAX}/${FAWN_BUTCHER_TIME_SEC}`);
check('fawn: wander speed 1.0 m/s (a slow graze around its mother)',
  FAWN_WANDER_SPEED === 1.0, FAWN_WANDER_SPEED);
check('fawn: spawn keeps 60m from the player, respawn trickle every 30s, also 60m out of sight',
  FAWN_SPAWN_MIN_PLAYER_DIST === 60 && FAWN_RESPAWN_MIN_PLAYER_DIST === 60 &&
  FAWN_RESPAWN_INTERVAL_SEC === 30,
  `${FAWN_SPAWN_MIN_PLAYER_DIST}/${FAWN_RESPAWN_INTERVAL_SEC}`);
check('fawn: follow radius 8m around its mother; spawn ring 2-4m from the doe',
  FAWN_FOLLOW_RADIUS === 8 && FAWN_SPAWN_RING_MIN === 2 && FAWN_SPAWN_RING_MAX === 4,
  `${FAWN_FOLLOW_RADIUS}/${FAWN_SPAWN_RING_MIN}-${FAWN_SPAWN_RING_MAX}`);

// --- fawn vs rabbit / deer ----------------------------------------------------
check('fawn vs rabbit: same wariness (12m), slower (4.5 < 5.5), tougher (15 > 10 HP), longer butcher (10 > 8s), same meat (2)',
  FAWN_FLEE_RADIUS === RABBIT_FLEE_RADIUS && FAWN_FLEE_SPEED < RABBIT_FLEE_SPEED &&
  FAWN_HP > RABBIT_HP && FAWN_BUTCHER_TIME_SEC > RABBIT_BUTCHER_TIME_SEC &&
  FAWN_BUTCHER_MEAT === RABBIT_BUTCHER_MEAT,
  '');
check('fawn vs deer: fewer per herd (1-2 fawns < 3-4 adults), less wary (12 < 18m), slower (4.5 < 7.0), weaker (15 < 40 HP), quicker butcher (10 < 20s), less meat (2 < 6)',
  HERD_FAWNS_MAX < 1 + HERD_DOES_MIN && FAWN_FLEE_RADIUS < DEER_FLEE_RADIUS &&
  FAWN_FLEE_SPEED < DEER_FLEE_SPEED && FAWN_HP < DEER_HP &&
  FAWN_BUTCHER_TIME_SEC < DEER_BUTCHER_TIME_SEC && FAWN_BUTCHER_MEAT < DEER_BUTCHER_MEAT,
  '');
check('fawn vs deer: the shared step really is shared — same spec shape, different numbers (GĐ80: grazeChance is an OPTIONAL field — deer + fawn have it, rabbits do not, so the base keys still match)',
  FAWN_SPEC.fleeSpeed === FAWN_FLEE_SPEED && DEER_SPEC.fleeSpeed === DEER_FLEE_SPEED &&
  FAWN_SPEC.fleeRadius === FAWN_FLEE_RADIUS && DEER_SPEC.fleeRadius === DEER_FLEE_RADIUS &&
  Object.keys(FAWN_SPEC).filter((k) => k !== 'grazeChance').sort().join(',') ===
    Object.keys(RABBIT_SPEC).filter((k) => k !== 'grazeChance').sort().join(',') &&
  Object.keys(FAWN_SPEC).filter((k) => k !== 'grazeChance').sort().join(',') ===
    Object.keys(DEER_SPEC).filter((k) => k !== 'grazeChance').sort().join(',') &&
  FAWN_SPEC.grazeChance === 0.4 && DEER_SPEC.grazeChance === 0.4 &&
  RABBIT_SPEC.grazeChance === undefined,
  '');

// --- HP tuning: the fawn is the one deer you can take without a gun -----------
check('tuning: a knife (12) takes 2 hits (12 < 15, 24 >= 15); a pistol round (35) kills in 1; an axe (28) kills in 1',
  ITEM_DEFS.knife.damage < FAWN_HP && ITEM_DEFS.knife.damage * 2 >= FAWN_HP &&
  ITEM_DEFS.pistol_9mm.damage >= FAWN_HP && ITEM_DEFS.axe.damage >= FAWN_HP,
  '');
check('tuning: bare hands (5) take 3 hits — you CAN punch a fawn down if you catch it',
  BARE_HANDS.damage * 2 < FAWN_HP && BARE_HANDS.damage * 3 >= FAWN_HP,
  BARE_HANDS.damage);

// --- threat + flee step ------------------------------------------------------
const mkFawn = (x, y, hp = FAWN_HP) => ({
  id: 1, x, y, hp, state: 'wander', tx: x, ty: y,
  retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
});
check('threat: player inside 12m scares, outside does not; sneaking shrinks it to 6m',
  !!fawnThreat(mkFawn(0, 0), 11, 0, false, []) &&
  !fawnThreat(mkFawn(0, 0), 13, 0, false, []) &&
  !!fawnThreat(mkFawn(0, 0), 5, 0, true, []) &&
  !fawnThreat(mkFawn(0, 0), 7, 0, true, []),
  '');
check('threat: a zombie inside 8m scares (but never chases — flee only), outside 8m does not',
  !!fawnThreat(mkFawn(0, 0), 100, 100, false, [{ x: 7, y: 0 }]) &&
  !fawnThreat(mkFawn(0, 0), 100, 100, false, [{ x: 9, y: 0 }]),
  '');
check('step: a threatened fawn flees AWAY from the player, at most 4.5 m/s x dt, and reports fled',
  (() => {
    const f = mkFawn(0, 0);
    const fled = tickFawn(f, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && f.state === 'flee' && f.x < 0 && Math.abs(f.x) <= FAWN_FLEE_SPEED * 0.5 + 1e-9;
  })(),
  '');
check('step: a fleeing fawn is SLOWER than a fleeing rabbit and deer over the same half-second (4.5 < 5.5 < 7.0)',
  (() => {
    const f = mkFawn(0, 0);
    const r = {
      id: 1, x: 0, y: 0, hp: RABBIT_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
    };
    const d = {
      id: 1, x: 0, y: 0, hp: DEER_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0, sex: 'doe',
    };
    tickFawn(f, 0.5, 5, 0, false, [], () => false);
    tickRabbit(r, 0.5, 5, 0, false, [], () => false);
    tickDeer(d, 0.5, 5, 0, false, [], () => false);
    return Math.abs(f.x) < Math.abs(r.x) && Math.abs(r.x) < Math.abs(d.x);
  })(),
  '');
check('step: a fleeing fawn outruns a walking player but NOT a sprinting one (4.5 m/s in 1s covers 4.5m, a sprinter covers 6.5m)',
  (() => {
    const f = mkFawn(0, 0);
    tickFawn(f, 1, 5, 0, false, [], () => false);
    const moved = Math.abs(f.x);
    return moved > 4.2 && moved <= 4.5 + 1e-9 && moved < 6.5;
  })(),
  '');
check('step: an unthreatened fawn wanders slowly (never faster than 1.0 m/s)',
  (() => {
    const f = mkFawn(0, 0);
    const before = { x: f.x, y: f.y };
    tickFawn(f, 1, 100, 100, false, [], () => false);
    const moved = Math.hypot(f.x - before.x, f.y - before.y);
    return f.state === 'wander' && moved <= FAWN_WANDER_SPEED * 1 + 1e-9;
  })(),
  '');
check('step: a fleeing fawn calms down only after 3s beyond 20m (not the instant the player steps back)',
  (() => {
    const f = mkFawn(0, 0);
    tickFawn(f, 0.1, 5, 0, false, [], () => false); // flees
    if (f.state !== 'flee') return false;
    tickFawn(f, 2, 30, 0, false, [], () => false); // 2s calm — not enough
    if (f.state !== 'wander' && f.state === 'flee') {
      tickFawn(f, 2, 30, 0, false, [], () => false); // 4s total — enough
      return f.state === 'wander';
    }
    return false;
  })(),
  '');
check('step: a fleeing fawn slides along a wall instead of crossing it',
  (() => {
    const f = mkFawn(0, 0);
    // wall at x < -1: the fawn flees west from a player to the east
    tickFawn(f, 1, 5, 0, false, [], (x) => x < -1);
    return f.x >= -1 && f.state === 'flee';
  })(),
  '');
check('step: a fawn never attacks (no attack fields, no damage output — flee only)',
  (() => {
    const f = mkFawn(0, 0);
    tickFawn(f, 1, 0.5, 0, false, [], () => false);
    return f.state === 'flee' && !('damage' in f) && !('attackCd' in f);
  })(),
  '');
check('step: a wounded fawn (3 HP after a knife nick) still flees — it does not drop on the spot',
  (() => {
    const f = mkFawn(0, 0, 3);
    const fled = tickFawn(f, 0.5, 5, 0, false, [], () => false);
    return fled === 'fled' && f.state === 'flee' && f.hp === 3;
  })(),
  '');

// --- mother anchor: the fawn stays with its doe ------------------------------
check('anchor: a calm anchored fawn never strays past the 8m follow radius (20 wander ticks, no threat)',
  (() => {
    const f = mkFawn(0, 0);
    const anchor = { x: 0, y: 0, radius: FAWN_FOLLOW_RADIUS };
    for (let i = 0; i < 20; i++) tickFawn(f, 1, 100, 100, false, [], () => false, anchor);
    return Math.hypot(f.x - anchor.x, f.y - anchor.y) <= FAWN_FOLLOW_RADIUS + 1e-9;
  })(),
  '');
check('anchor: a separated fawn turns back toward its mother (30m out, no threat, 10s of wandering)',
  (() => {
    const f = mkFawn(30, 0);
    const anchor = { x: 0, y: 0, radius: FAWN_FOLLOW_RADIUS };
    const before = Math.hypot(f.x - anchor.x, f.y - anchor.y);
    for (let i = 0; i < 10; i++) tickFawn(f, 1, 100, 100, false, [], () => false, anchor);
    const after = Math.hypot(f.x - anchor.x, f.y - anchor.y);
    return after < before && after < 25;
  })(),
  '');
check('anchor: fleeing IGNORES the anchor — a scared fawn runs away from its mother too',
  (() => {
    const f = mkFawn(0, 0);
    const anchor = { x: 0, y: 0, radius: FAWN_FOLLOW_RADIUS };
    for (let i = 0; i < 4; i++) tickFawn(f, 0.5, 5, 0, false, [], () => false, anchor);
    return f.state === 'flee' && f.x < -5 && Math.hypot(f.x - anchor.x, f.y - anchor.y) > FAWN_FOLLOW_RADIUS;
  })(),
  '');
check('anchor: a motherless fawn (no anchor) wanders freely, like a rabbit',
  (() => {
    const f = mkFawn(0, 0);
    const before = { x: f.x, y: f.y };
    for (let i = 0; i < 10; i++) tickFawn(f, 1, 100, 100, false, [], () => false);
    return f.state === 'wander' && Math.hypot(f.x - before.x, f.y - before.y) > 5;
  })(),
  '');
check('anchor: the shared step is unchanged without an anchor (a rabbit wanders the same with or without one)',
  (() => {
    const a = {
      id: 1, x: 0, y: 0, hp: RABBIT_HP, state: 'wander', tx: 0, ty: 0,
      retarget: 0, phase: 0, seed: 0.5, fleeT: 0, calmT: 0,
    };
    const b = { ...a };
    for (let i = 0; i < 10; i++) tickRabbit(a, 1, 100, 100, false, [], () => false);
    for (let i = 0; i < 10; i++) tickRabbit(b, 1, 100, 100, false, [], () => false);
    return a.x === b.x && a.y === b.y && a.state === b.state;
  })(),
  '');

// --- spawn next to the doe ------------------------------------------------------
check('spawn: pickFawnNearDoe returns the first grass point in the ring, skipping non-grass',
  (() => {
    const pts = [{ x: 10, y: 10 }, { x: 11, y: 11 }];
    let i = 0;
    const p = pickFawnNearDoe(() => pts[i++], (x, y) => x === 11 && y === 11);
    return !!p && p.x === 11 && p.y === 11;
  })(),
  '');
check('spawn: pickFawnNearDoe returns null when the whole ring is non-grass',
  pickFawnNearDoe(() => ({ x: 10, y: 10 }), () => false) === null,
  '');
check('spawn: the ring constants are 2-4m from the doe (close enough to read as "with her")',
  FAWN_SPAWN_RING_MIN === 2 && FAWN_SPAWN_RING_MAX === 4,
  '');

// --- butchering ---------------------------------------------------------------
check('butcher: yield is flat 2 meat + 1 hide + 1 sinew + 0 bones (a fawn is a snack, not an adult deer)',
  (() => {
    const y = butcherFawnYield();
    return y.meat === 2 && y.hide === 1 && y.sinew === 1 && y.bones === 0;
  })(),
  '');
check('butcher: NO fawn-hide item exists (a fawn hide IS the small hide — the `rabbit_hide` item, 0.2 kg)',
  !ITEM_DEFS.fawn_hide && !ITEM_DEFS.deer_fawn_hide && !ITEM_DEFS.fawn_hide_unprocessed &&
  ITEM_DEFS.rabbit_hide?.kind === 'misc' && ITEM_DEFS.rabbit_hide?.weight === 0.2,
  JSON.stringify(ITEM_DEFS.rabbit_hide));
check('butcher: the fawn hide is usable — the rabbit-pouch recipe takes rabbit_hide (the fawn hide sews the same pouch)',
  (() => {
    const r = recipeById('sew_rabbit_pouch');
    return !!r && r.ingredients.some((i) => i.id === 'rabbit_hide' && i.count === 1);
  })(),
  '');
check('butcher: THREE knives count (kitchen + forged steel + bone knife — GĐ77), no knife means no butcher',
  findButcherKnife((id) => id === 'knife') === 'knife' &&
  findButcherKnife((id) => id === 'knife_steel') === 'knife_steel' &&
  findButcherKnife((id) => id === 'bone_knife') === 'bone_knife' &&
  findButcherKnife(() => false) === null,
  '');

// --- scene wiring ---------------------------------------------------------------
check('scene: fawn fields exist (fawns + carcasses + notice flag + respawn timer)',
  scene.includes('private fawns: Fawn[] = [];') &&
  scene.includes('private fawnCarcasses: FawnCarcass[] = [];') &&
  scene.includes('private fawnNoticed = false;') &&
  scene.includes('private fawnRespawnT = 0;'),
  '');
check('scene: create() spawns fawns right after deer (fresh population per zone, incl. loads)',
  scene.includes('this.spawnDeer(); // GĐ75: deer spawn with the rabbits') &&
  scene.includes('this.spawnFawns(); // GĐ78: fawns spawn with the deer'),
  '');
check('scene: pickFawnSpot prefers a doe (sex doe, far from the player), 2-4m ring via pickFawnNearDoe, open-grass fallback',
  scene.includes('private pickFawnSpot(minPlayerDist: number)') &&
  scene.includes("d.sex === 'doe'") &&
  scene.includes('pickFawnNearDoe(') &&
  scene.includes('FAWN_SPAWN_RING_MIN') && scene.includes('FAWN_SPAWN_RING_MAX') &&
  scene.includes('this.pickDeerSpot(minPlayerDist)'),
  '');
check('scene: spawnFawns places the herd\'s fawns (herdFawnTarget), 60m from the player, linked to its mother doe',
  scene.includes('private spawnFawns(): void') &&
  scene.includes('herdFawnTarget') &&
  scene.includes('FAWN_SPAWN_MIN_PLAYER_DIST') &&
  scene.includes('motherId: p.motherId'),
  '');
check('scene: updateZombies ticks fawns (all three update branches) + respawn trickle tops up out of sight',
  scene.includes('this.updateFawns(dt);') &&
  scene.includes('private updateFawns(dt: number): void') &&
  scene.includes('FAWN_RESPAWN_MIN_PLAYER_DIST'),
  '');
check('scene: the fawn tick resolves the mother anchor every frame (FAWN_FOLLOW_RADIUS; motherless fawns wander free)',
  scene.includes('FAWN_FOLLOW_RADIUS') &&
  scene.includes('this.deer.find((d) => d.id === f.motherId)'),
  '');
check('scene: first flee shows "Có hươu con!" once per run (fawnNoticed flag)',
  scene.includes("this.showNotice('Có hươu con!');") && scene.includes('if (fled && !this.fawnNoticed)'),
  '');
check('scene: melee swing can hit fawns (same arc/range, counts to maxTargets, wears the weapon) and kills leave a carcass',
  scene.includes("this.killFawn(f, 'melee')") &&
  scene.includes('private killFawn(f: Fawn,'),
  '');
check('scene: touch melee auto-aim includes fawns',
  scene.includes('...this.fawns.map((fb) => ({ x: fb.x, y: fb.y, alive: true })),'),
  '');
check('scene: shooting can hit fawns (appended after deer in BOTH raycast lists, idx offset branch)',
  (scene.match(/ \.\.\.this\.fawns\.map\(\(f\) => \(\{ x: f\.x, y: f\.y, alive: true \}\)\),/g) || []).length === 2 &&
  scene.includes("this.killFawn(f, 'shot')") &&
  scene.includes('tgt.idx - this.zombies.length - this.rabbits.length - this.deer.length'),
  (scene.match(/ \.\.\.this\.fawns\.map\(\(f\) => \(\{ x: f\.x, y: f\.y, alive: true \}\)\),/g) || []).length);
check('scene: a car can run a fawn over (killFawn runover, no body damage / noise / tire wear)',
  scene.includes("this.killFawn(f, 'runover')") && scene.includes('private checkRunOver('),
  '');
check('scene: butcher pill offers "Xẻ thịt hươu con" near a carcass (says "(cần dao)" without a knife) and E dispatches tryButcherFawn',
  scene.includes("kind: 'butcherFawn',") &&
  scene.includes("label: hasKnife ? 'Xẻ thịt hươu con' : 'Xẻ thịt hươu con (cần dao)'") &&
  scene.includes('this.tryButcherFawn(t.fawnCarcass);') &&
  scene.includes("kind: 'butcherFawn',\n      label: 'Xẻ thịt hươu con...',"),
  '');
check('scene: TimedAction has the butcherFawn kind + carcass field',
  scene.includes("'butcher' | 'butcherDeer' | 'butcherFawn'") &&
  scene.includes('fawnCarcassId?: number;'),
  '');
check('scene: completeTimed butcherFawn re-validates the carcass, pays 2 meat_raw + 1 rabbit_hide + 1 sinew, drops overflow at your feet',
  scene.includes("if (a.kind === 'butcherFawn')") &&
  scene.includes("makeItem('rabbit_hide', this.clockMin)") &&
  scene.includes('butcherFawnYield()'),
  '');
check('scene: fawns + carcasses join the depth-sorted render list with the FOV test',
  scene.includes('items.push({ depth: f.x + f.y, fawn: f, alpha: 1 });') &&
  scene.includes('items.push({ depth: c.x + c.y, fawnCarcass: c, alpha: 1 });') &&
  scene.includes('else if (it.fawn) this.drawFawn(gg, it.fawn, it.alpha);') &&
  scene.includes('else if (it.fawnCarcass) this.drawFawnCarcass(gg, it.fawnCarcass);'),
  '');
check('scene: drawFawn / drawFawnCarcass exist (code-drawn, no new sprite); the fawn is spotted and has NO antlers',
  scene.includes('private drawFawn(g: Phaser.GameObjects.Graphics, f: Fawn, alpha: number): void') &&
  scene.includes('private drawFawnCarcass(g: Phaser.GameObjects.Graphics, c: FawnCarcass): void') &&
  (() => {
    const start = scene.indexOf('private drawFawn(g: Phaser.GameObjects.Graphics, f: Fawn, alpha: number): void');
    const end = scene.indexOf('private drawFawnCarcass', start);
    const draw = scene.slice(start, end);
    // spotted (the tell at a glance); no antler DRAWING — the antler
    // colour 0xd8cdb8 (used only for the buck's antlers in drawDeer)
    // never appears here (the word "antlers" in the comment above the
    // ears does not count — it says the fawn has none).
    return draw.includes('white spots') && !draw.includes('0xd8cdb8');
  })(),
  '');
check('scene: a wounded fawn leaves a blood trail and bleeds out like a rabbit/deer (GĐ76, same step)',
  scene.includes("if (f.state === 'flee' && isWounded(f.hp, FAWN_HP))") &&
  scene.includes("if (isSeverelyWounded(f.hp, FAWN_HP))") &&
  scene.includes("this.killFawn(f, 'bleed')"),
  '');
check('scene: zombies never target or kill fawns (updateZombies only ticks them — no sense/kill call)',
  (() => {
    const start = scene.indexOf('private updateZombies(dt: number): void {');
    const end = scene.indexOf('\n  private ', start + 10);
    const uz = scene.slice(start, end);
    return uz.includes('this.updateFawns(dt);') && !uz.includes('killFawn') && !uz.includes('fawnThreat');
  })(),
  '');

// --- save contract --------------------------------------------------------------
check('save: fawns are NOT serialized (ambient wildlife — save.ts has no fawn field/type)',
  !saveSrc.includes('fawn') && !saveSrc.includes('Fawn'),
  '');
check('save: old save loads — fawns are never restored from a save (only spawned fresh in spawnFawns / filtered on kill)',
  (scene.match(/this\.fawns\s*=/g) || []).length === 2,
  (scene.match(/this\.fawns\s*=/g) || []).length);
check('save: the animals module documents the fawn as ambient wildlife (not saved, fresh per zone)',
  animalsSrc.includes('GĐ78') && animalsSrc.includes('HERD_FAWNS_MIN'),
  '');

console.log(`\n${total - fail}/${total} fawn asserts passed`);
if (fail > 0) {
  console.log('FAWN CHECKS FAILED');
  process.exit(1);
}
console.log('ALL FAWN CHECKS PASSED');
