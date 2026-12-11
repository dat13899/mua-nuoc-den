// Đợt 3 — cat check (node, no browser): stray cats tameable as a
// second companion (parallel to dogs) — wild strays (2/zone) tamed
// by feeding fish (preferred) / raw_meat [E], prowling loosely
// around the player, meowing at zombies within 15 m (a QUIET
// warning — the meow does NOT pull zombies, unlike the dog bark),
// catching a mouse/bird every 1–3 game hours (60% brings home
// 1 raw_meat), climbing upstairs with the player (unlike dogs,
// which wait at the foot of the stairs), HP 20, hunger −6/hour,
// walking away at hunger 0. Runtime test of the pure module
// src/renderer3d/cat3d.ts (bundled with esbuild, same pattern as
// check_dog3d.mjs) + static wiring asserts on
// src/renderer3d/main3d.ts / index.html / autotest3d.ts / sfx3d.ts
// (main3d touches document/THREE/WebGL at top level, so the DOM
// wiring itself is asserted statically; the in-game autotest `cat`
// covers the real behaviour).
//
// What it pins (numbers are NEW design, NOT vanilla — B42 has no
// tameable companion cat, so nothing here is "vanilla-correct"):
// - 2 wild cats/zone; tame 30% 1st feed, +20%/feed (50/70/90%),
//   max 4 feeds/round — 4 failed feeds reset the counter;
// - meow: tamed only, zombie within 15 m, 30 s cooldown; wild cats
//   flee zombies within 8 m instead of meowing; meow NEVER pulls
//   zombies (no alertZombies / emitNoise in the cat path);
// - O2a: nearest-zombie lookup goes through zombieIndex
//   (queryRadius 15 m = meowRadius, the largest radius nearZ is
//   ever used for) with the full scan kept as fallback; index vs
//   scan must agree exactly (12 cats x 250 zombies, seeded);
// - catch: tamed only, first tamed tick schedules the next attempt
//   1–3 game hours out; on the attempt 60% brings home 1 raw_meat
//   (full bag: the cat eats it, toast says so);
// - HP 20, zombie bite 10 dmg / 1.1 s (2 bites kill); hunger
//   −6/hour, 0 = walks away (wild again, hunger 50);
// - feed restores +25 hunger (wild + tamed); release returns the
//   cat to wild with hunger 50;
// - follow speed 5.0 m/s, loose prowl orbit 3.2 m from the player
//   (angle drifts — the cat does NOT stick to one slot like a dog);
// - save: plain `cats` array in main3d (NOT worldMgr — clearAll()
//   would wipe it), merge dedup < 0.6 m, old saves spawn fresh;
// - [E] order: trader 0 → quest 0b → escape 0c → NPC 1 → DOG 1b →
//   CAT 1c → bunker 2 (handler + prompt agree).
// Fail-on-old: FAILS on master 13ecfb8 (no cat3d.ts at all).
// Run: node scripts/check_cat3d.mjs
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

// --- bundle the pure module (fail-on-old: missing on master 13ecfb8) ---
const out = join(tmpdir(), 'check-cat3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-cat3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: cat3d module missing/unbundlable (old code has no companion cats): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.tameChance3D !== 'function' || typeof M.tickCat3D !== 'function' || typeof M.feedCat3D !== 'function') {
  console.log('FAIL: cat3d exports missing (tameChance3D / tickCat3D / feedCat3D)');
  process.exit(1);
}
const {
  CAT3D, CAT_NAMES_3D,
  catFeedFood, catNameForId3D, catsForZone, feedCat3D, feedTamedCat3D, mergeCatSave, newCat3D,
  registerCatHourly, registerCatInteracts, registerCatSave, releaseCat3D, tameChance3D, tickCat3D, tickCatHunger3D,
  tryCatInteract3D, wildCatCountForZone, createSpatialIndex,
} = M;

const rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
const noBlock = () => false;
const noZombies = [];
const tickCtx = (over = {}) => ({
  px: 0, pz: 0, zombies: noZombies, isBlocked: noBlock,
  nowAbsMin: 1000, rand: () => 0.5, deliverCatch: () => 'player', toast: () => {},
  ...over,
});

// --- constants ------------------------------------------------------------
check('CAT3D.perZone is 2', CAT3D.perZone === 2, String(CAT3D.perZone));
check('CAT3D.tameBase 0.30 + bonus 0.20, maxFeeds 4, cap 0.90',
  approx(CAT3D.tameBase, 0.3) && approx(CAT3D.tameBonusPerFeed, 0.2) && CAT3D.maxFeeds === 4 && approx(CAT3D.tameChanceCap, 0.9),
  `${CAT3D.tameBase}/${CAT3D.tameBonusPerFeed}/${CAT3D.maxFeeds}/${CAT3D.tameChanceCap}`);
check('CAT3D.meowRadius 15 / meowCooldownSec 30 (quiet warning, no pull)',
  CAT3D.meowRadius === 15 && CAT3D.meowCooldownSec === 30,
  `${CAT3D.meowRadius}/${CAT3D.meowCooldownSec}`);
check('CAT3D.hpMax 20 / hungerPerHour 6 / hungerFeedRestore 25',
  CAT3D.hpMax === 20 && CAT3D.hungerPerHour === 6 && CAT3D.hungerFeedRestore === 25,
  `${CAT3D.hpMax}/${CAT3D.hungerPerHour}/${CAT3D.hungerFeedRestore}`);
check('CAT3D.interactReach 2.8 / prowlRadius 3.2 / followSpeed 5.0 / wanderSpeed 1.5 / fleeSpeed 6.5',
  CAT3D.interactReach === 2.8 && approx(CAT3D.prowlRadius, 3.2) && CAT3D.followSpeed === 5.0
  && CAT3D.wanderSpeed === 1.5 && CAT3D.fleeSpeed === 6.5,
  `${CAT3D.interactReach}/${CAT3D.prowlRadius}/${CAT3D.followSpeed}/${CAT3D.wanderSpeed}/${CAT3D.fleeSpeed}`);
check('CAT3D.stuckRescueDist 12 / stuckRescueSec 5 (cat rescue when walled in)',
  CAT3D.stuckRescueDist === 12 && CAT3D.stuckRescueSec === 5,
  `${CAT3D.stuckRescueDist}/${CAT3D.stuckRescueSec}`);
check('CAT3D.fleeRadius 8 / zombieBiteDmg 10 / zombieBiteCd 1.1',
  CAT3D.fleeRadius === 8 && CAT3D.zombieBiteDmg === 10 && approx(CAT3D.zombieBiteCd, 1.1),
  `${CAT3D.fleeRadius}/${CAT3D.zombieBiteDmg}/${CAT3D.zombieBiteCd}`);
check('CAT3D.catchMinGapMin 60 / catchMaxGapMin 180 / catchChance 0.6 / catchItemId raw_meat',
  CAT3D.catchMinGapMin === 60 && CAT3D.catchMaxGapMin === 180 && approx(CAT3D.catchChance, 0.6)
  && CAT3D.catchItemId === 'raw_meat',
  `${CAT3D.catchMinGapMin}/${CAT3D.catchMaxGapMin}/${CAT3D.catchChance}/${CAT3D.catchItemId}`);
check('CAT_NAMES_3D has 8 names', CAT_NAMES_3D.length === 8, String(CAT_NAMES_3D.length));
check('catNameForId3D is stable + in the list',
  CAT_NAMES_3D.includes(catNameForId3D(3)) && catNameForId3D(3) === catNameForId3D(3 + 8),
  catNameForId3D(3));

// --- tame chance ------------------------------------------------------------
check('tameChance3D: 30/50/70/90% for feeds 1-4, capped at 90%',
  approx(tameChance3D(1), 0.3) && approx(tameChance3D(2), 0.5)
  && approx(tameChance3D(3), 0.7) && approx(tameChance3D(4), 0.9)
  && approx(tameChance3D(9), 0.9),
  `${tameChance3D(1)}/${tameChance3D(2)}/${tameChance3D(3)}/${tameChance3D(4)}`);

// --- feeding / taming ---------------------------------------------------------
{
  const c = newCat3D(1, 0, 0, 'hoang-cau', rng);
  check('newCat3D starts wild, hunger 100, hp 20, no bag field',
    c.tamed === false && c.hunger === 100 && c.hp === 20 && c.alive === true && !('bag' in c),
    `${c.tamed}/${c.hunger}/${c.hp}`);
  // A roll of 0.0 always tames on the first feed.
  const r1 = feedCat3D(c, 0.0);
  check('feedCat3D roll 0.0 tames on 1st feed (chance 0.30)',
    r1.tamed === true && approx(r1.chance, 0.3) && c.tamed === true && c.feeds === 0,
    JSON.stringify(r1));
  check('feedCat3D on an already-tamed cat is a no-op tamed result',
    feedCat3D(c, 0.99).tamed === true, '');
}
{
  // Four failed feeds (roll 0.99) reset the counter.
  const c = newCat3D(2, 0, 0, 'hoang-cau', rng);
  c.hunger = 50;
  let last;
  for (let i = 0; i < 4; i++) last = feedCat3D(c, 0.99);
  check('feedCat3D 4 failed feeds -> reset (feeds back to 0, not tamed)',
    last.reset === true && c.tamed === false && c.feeds === 0,
    JSON.stringify(last));
  check('feeding restores +25 hunger per feed (50 -> 100 capped over 4 feeds)',
    c.hunger === 100, String(c.hunger));
}
{
  // A mid-round success keeps the right chance (roll 0.6 tames on
  // the 3rd feed at 70%, not on the 2nd at 50%).
  const c = newCat3D(3, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.99);
  const r2 = feedCat3D(c, 0.6);
  check('feedCat3D roll 0.6 fails at 50% (2nd feed)',
    r2.tamed === false && approx(r2.chance, 0.5), JSON.stringify(r2));
  const r3 = feedCat3D(c, 0.6);
  check('feedCat3D roll 0.6 tames at 70% (3rd feed)',
    r3.tamed === true && approx(r3.chance, 0.7), JSON.stringify(r3));
}
{
  const c = newCat3D(4, 0, 0, 'hoang-cau', rng);
  check('feedTamedCat3D refuses a wild cat', feedTamedCat3D(c) === false, '');
  feedCat3D(c, 0.0);
  c.hunger = 40;
  check('feedTamedCat3D restores +25 hunger on a tamed cat',
    feedTamedCat3D(c) === true && c.hunger === 65, String(c.hunger));
  check('releaseCat3D flips to wild, hunger 50',
    releaseCat3D(c) === true && c.tamed === false && c.hunger === CAT3D.hungerAfterLeaving,
    `${c.tamed}/${c.hunger}`);
  check('releaseCat3D refuses a wild cat', releaseCat3D(c) === false, '');
}
{
  // Fish is preferred, raw_meat is the fallback, null when neither.
  const count = (inv) => (id) => inv[id] ?? 0;
  check('catFeedFood prefers fish when both are held',
    catFeedFood(count({ fish: 2, raw_meat: 1 })) === 'fish', '');
  check('catFeedFood falls back to raw_meat when no fish',
    catFeedFood(count({ fish: 0, raw_meat: 1 })) === 'raw_meat', '');
  check('catFeedFood returns null when neither food is held',
    catFeedFood(count({})) === null, '');
}

// --- hourly hunger --------------------------------------------------------------
{
  const c = newCat3D(5, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  check('tickCatHunger3D: -6/hour, no leave while fed',
    tickCatHunger3D(c) === null && c.hunger === 94, String(c.hunger));
  let leftAt = -1;
  for (let h = 2; h <= 20; h++) if (tickCatHunger3D(c) === 'left') { leftAt = h; break; }
  check('tickCatHunger3D: hunger 100 walks away at hour 17 (100 - 6*17 < 0)',
    leftAt === 17 && c.tamed === false && c.hunger === CAT3D.hungerAfterLeaving,
    `leftAt=${leftAt} tamed=${c.tamed} hunger=${c.hunger}`);
  const wild = newCat3D(6, 0, 0, 'hoang-cau', rng);
  check('tickCatHunger3D never starves a wild cat',
    tickCatHunger3D(wild) === null && wild.hunger === 100, '');
}

// --- the step ---------------------------------------------------------------------
{
  // Tamed cat follows: 20 m away, 1 s at 5.0 m/s closes ~5 m toward
  // the prowl slot (3.2 m orbit — the slot sits within 3.2 m of the
  // player, so the cat ends ~15 m from the player).
  const c = newCat3D(7, 20, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  const before = Math.hypot(c.x - 0, c.z - 0);
  const ev = tickCat3D(c, 1, tickCtx());
  const after = Math.hypot(c.x - 0, c.z - 0);
  check('tickCat3D tamed cat walks toward the player (20m -> ~15m in 1s)',
    ev.meow === false && ev.died === false && after < before && Math.abs(after - 15) < 1.5,
    `${before.toFixed(1)} -> ${after.toFixed(1)}`);
  check('tickCat3D tamed cat state is follow', c.state === 'follow', c.state);
}
{
  // Stuck rescue: tamed cat walled in (blocked everywhere except
  // near the player) 20 m away makes no progress for 5 s, then
  // teleports to a walkable spot next to the player instead of
  // staying lost in a U-shaped building pocket forever.
  const c = newCat3D(11, 20, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  const walledIn = (x, z) => Math.hypot(x, z) > 5;
  for (let i = 0; i < 5; i++) tickCat3D(c, 1, tickCtx({ isBlocked: walledIn }));
  check('tickCat3D stuck cat does NOT teleport before 5s without progress',
    Math.hypot(c.x, c.z) > 19, `${Math.hypot(c.x, c.z).toFixed(1)}m`);
  tickCat3D(c, 1, tickCtx({ isBlocked: walledIn }));
  check('tickCat3D stuck cat teleports next to the player after 5s without progress',
    Math.hypot(c.x, c.z) < 8, `${Math.hypot(c.x, c.z).toFixed(1)}m`);
}
{
  // Meow: zombie at 10 m (inside 15 m) meows once, then cooldown.
  const c = newCat3D(8, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  const zb = [{ x: 10, z: 0, alive: true, scale: 1 }];
  const ev1 = tickCat3D(c, 0.1, tickCtx({ zombies: zb }));
  check('tickCat3D tamed cat meows at a zombie 10m away',
    ev1.meow === true && approx(c.meowCd, CAT3D.meowCooldownSec), `meow=${ev1.meow} cd=${c.meowCd}`);
  const ev2 = tickCat3D(c, 0.1, tickCtx({ zombies: zb }));
  check('tickCat3D meow cooldown blocks a 2nd meow right away', ev2.meow === false, '');
  const far = [{ x: 25, z: 0, alive: true, scale: 1 }];
  const c2 = newCat3D(9, 0, 0, 'hoang-cau', rng);
  feedCat3D(c2, 0.0);
  check('tickCat3D no meow for a zombie 25m away (outside 15m)',
    tickCat3D(c2, 0.1, tickCtx({ zombies: far })).meow === false, '');
  const wild = newCat3D(10, 0, 0, 'hoang-cau', rng);
  const zbNear = [{ x: 5, z: 0, alive: true, scale: 1 }];
  const evW = tickCat3D(wild, 0.1, tickCtx({ zombies: zbNear }));
  check('tickCat3D a WILD cat never meows (it flees instead)',
    evW.meow === false && wild.state === 'flee', `${evW.meow}/${wild.state}`);
  check('tickCat3D dead zombies do not trigger a meow',
    tickCat3D(c2, 0.1, tickCtx({ zombies: [{ x: 5, z: 0, alive: false, scale: 1 }] })).meow === false, '');
  const edge = newCat3D(13, 0, 0, 'hoang-cau', rng);
  feedCat3D(edge, 0.0);
  check('tickCat3D zombie exactly at 15m still meows (inclusive boundary)',
    tickCat3D(edge, 0.1, tickCtx({ zombies: [{ x: 15, z: 0, alive: true, scale: 1 }] })).meow === true, '');
}
{
  // Bite: zombie at 0.5 m deals 10 dmg / 1.1 s; 2 bites kill a 20 HP
  // cat. The cat is boxed in (isBlocked always true) so it cannot
  // walk out of bite range mid-test.
  const c = newCat3D(11, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  const zb = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  const ctx = tickCtx({ zombies: zb, isBlocked: () => true });
  let diedAt = -1;
  for (let bite = 1; bite <= 3; bite++) {
    c.hurtCd = 0;
    const ev = tickCat3D(c, 0.1, ctx);
    if (ev.died) { diedAt = bite; break; }
  }
  check('tickCat3D zombie bites kill a 20 HP cat on the 2nd bite (10 dmg each)',
    diedAt === 2 && c.alive === false && c.hp === 0, `diedAt=${diedAt} hp=${c.hp}`);
  check('tickCat3D a dead cat stops stepping', tickCat3D(c, 1, ctx).died === false && tickCat3D(c, 1, ctx).meow === false, '');
}
{
  // Catch: first tamed tick schedules the next attempt 1–3 game
  // hours out; on the attempt, 60% brings home 1 raw_meat.
  const toasts = [];
  const c = newCat3D(14, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  tickCat3D(c, 0.1, tickCtx({ nowAbsMin: 1000, rand: () => 0.5, toast: (m) => toasts.push(m) }));
  check('tickCat3D first tamed tick schedules the catch 1-3h out (1000 + 60 + 60 = 1120)',
    c.catchAtAbsMin === 1120, String(c.catchAtAbsMin));
  let delivered = 0;
  const ev = tickCat3D(c, 0.1, tickCtx({
    nowAbsMin: 1120, rand: () => 0.5,
    deliverCatch: () => { delivered++; return 'player'; },
    toast: (m) => toasts.push(m),
  }));
  check('tickCat3D catch attempt at the scheduled minute succeeds on rand 0.5 < 0.6',
    ev.caught === true && delivered === 1 && c.catchAtAbsMin > 1120,
    `caught=${ev.caught} delivered=${delivered} next=${c.catchAtAbsMin}`);
  check('tickCat3D successful catch toasts the player',
    toasts.some((m) => m.includes('bắt được chuột') && m.includes('Thịt tươi')), JSON.stringify(toasts));
  // A failed roll (0.9) reschedules without a catch.
  const c2 = newCat3D(15, 0, 0, 'hoang-cau', rng);
  feedCat3D(c2, 0.0);
  c2.catchAtAbsMin = 2000;
  const ev2 = tickCat3D(c2, 0.1, tickCtx({ nowAbsMin: 2000, rand: () => 0.9, toast: (m) => toasts.push(m) }));
  check('tickCat3D catch attempt fails on rand 0.9 >= 0.6 (rescheduled, no catch)',
    ev2.caught === false && c2.catchAtAbsMin > 2000, `caught=${ev2.caught} next=${c2.catchAtAbsMin}`);
  // Full bag: the cat eats it, the toast says so, caught is still true.
  const c3 = newCat3D(16, 0, 0, 'hoang-cau', rng);
  feedCat3D(c3, 0.0);
  c3.catchAtAbsMin = 3000;
  const ev3 = tickCat3D(c3, 0.1, tickCtx({
    nowAbsMin: 3000, rand: () => 0.5,
    deliverCatch: () => 'full',
    toast: (m) => toasts.push(m),
  }));
  check('tickCat3D full bag: cat eats the catch itself (caught still true)',
    ev3.caught === true && toasts.some((m) => m.includes('tự ăn luôn')), JSON.stringify(toasts));
  // Wild cats never catch.
  const wild = newCat3D(17, 0, 0, 'hoang-cau', rng);
  const evW = tickCat3D(wild, 0.1, tickCtx({ nowAbsMin: 5000 }));
  check('tickCat3D a WILD cat never catches (no schedule either)',
    evW.caught === false && wild.catchAtAbsMin === 0, `caught=${evW.caught} next=${wild.catchAtAbsMin}`);
}
// --- nearest zombie via index (O2a) ----------------------------------------
// Same meow / flee / bite as the full scan, but only candidates in
// the cat's cells are measured: 1-3 cats x up to 250 zombies ~=
// 250-750 hypot per frame before, a handful of candidates after.
// The query radius is CAT3D.meowRadius (15 m) — the largest radius
// at which nearZ is ever used (meow 15 / flee 8 / bite ~1.2 m),
// so a nearest zombie outside 15 m fails all three branches
// exactly as before, whether nearZ is set (scan) or null (index).
/** Live-only index from a zombies array (same rule as S3: only live zombies are inserted). */
function indexOfZombies(zs) {
  const idx = createSpatialIndex(25);
  zs.forEach((z, i) => { if (z.alive !== false) idx.insert(i, z.x, z.z); });
  return idx;
}
{
  // Tamed cat meows at a 5 m zombie through the index path, and the
  // boundary zombie at exactly 15 m still meows (query returns <=,
  // meow uses <= — the inclusive boundary is preserved).
  const c = newCat3D(30, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  const zb = [{ x: 5, z: 0, alive: true, scale: 1 }];
  check('tickCat3D+index: tamed cat meows at a zombie 5m away',
    tickCat3D(c, 0.1, tickCtx({ zombies: zb, zombieIndex: indexOfZombies(zb) })).meow === true, '');
  const edge = [{ x: 15, z: 0, alive: true, scale: 1 }];
  const cEdge = newCat3D(31, 0, 0, 'hoang-cau', rng);
  feedCat3D(cEdge, 0.0);
  check('tickCat3D+index: zombie exactly at 15m still meows (inclusive boundary)',
    tickCat3D(cEdge, 0.1, tickCtx({ zombies: edge, zombieIndex: indexOfZombies(edge) })).meow === true, '');
  const far = [{ x: 25, z: 0, alive: true, scale: 1 }];
  const cFar = newCat3D(32, 0, 0, 'hoang-cau', rng);
  feedCat3D(cFar, 0.0);
  check('tickCat3D+index: no meow for a zombie 25m away (outside the 15m query)',
    tickCat3D(cFar, 0.1, tickCtx({ zombies: far, zombieIndex: indexOfZombies(far) })).meow === false, '');
  const dead = [{ x: 3, z: 0, alive: false, scale: 1 }];
  const cDead = newCat3D(33, 0, 0, 'hoang-cau', rng);
  feedCat3D(cDead, 0.0);
  check('tickCat3D+index: dead zombie at 3m does not trigger a meow',
    tickCat3D(cDead, 0.1, tickCtx({ zombies: dead, zombieIndex: indexOfZombies(dead) })).meow === false, '');
  check('tickCat3D+index: stale dead entry in the index does not meow (alive guard)',
    (() => {
      const stale = createSpatialIndex(25);
      stale.insert(0, 3, 0);
      const cStale = newCat3D(34, 0, 0, 'hoang-cau', rng);
      feedCat3D(cStale, 0.0);
      return tickCat3D(cStale, 0.1, tickCtx({ zombies: [{ x: 3, z: 0, alive: false, scale: 1 }], zombieIndex: stale })).meow === false;
    })(), '');
}
{
  // Wild cat flees a 5 m zombie through the index path, but NOT a
  // 12 m one (inside the 15 m query, outside the 8 m flee radius).
  const wClose = newCat3D(35, 0, 0, 'hoang-cau', rng);
  const zbClose = [{ x: 5, z: 0, alive: true, scale: 1 }];
  tickCat3D(wClose, 0.1, tickCtx({ px: 100, pz: 100, zombies: zbClose, zombieIndex: indexOfZombies(zbClose) }));
  check('tickCat3D+index: wild cat flees a zombie 5m away', wClose.state === 'flee', wClose.state);
  const wMid = newCat3D(36, 0, 0, 'hoang-cau', rng);
  const zbMid = [{ x: 12, z: 0, alive: true, scale: 1 }];
  tickCat3D(wMid, 0.1, tickCtx({ px: 100, pz: 100, zombies: zbMid, zombieIndex: indexOfZombies(zbMid) }));
  check('tickCat3D+index: wild cat does NOT flee a zombie 12m away (outside flee 8m)', wMid.state === 'wander', wMid.state);
}
{
  // Bite through the index path: zombie at 0.5 m deals 10 dmg.
  const c = newCat3D(37, 0, 0, 'hoang-cau', rng);
  feedCat3D(c, 0.0);
  const zb = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  c.hurtCd = 0;
  const ev = tickCat3D(c, 0.1, tickCtx({ zombies: zb, zombieIndex: indexOfZombies(zb), isBlocked: () => true }));
  check('tickCat3D+index: zombie bite deals 10 dmg (20 -> 10 HP)',
    ev.died === false && c.hp === 10 && c.alive === true, `hp=${c.hp}`);
}
{
  // Randomised agreement: 12 cats (tamed + wild) x 250 zombies
  // (seeded) — one tick through the index must match the full scan
  // exactly (events + full cat snapshot: pos / state / cds / hp /
  // catch schedule / prowl angle).
  const rnd2 = (() => { let s = 777; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  const bigZs = [];
  for (let i = 0; i < 250; i++) {
    bigZs.push({ x: (rnd2() * 2 - 1) * 200, z: (rnd2() * 2 - 1) * 200, alive: rnd2() > 0.1, scale: 1 });
  }
  const bigIdx = indexOfZombies(bigZs);
  const snap = (c) => JSON.stringify({ x: c.x, z: c.z, state: c.state, meowCd: c.meowCd, hurtCd: c.hurtCd, hp: c.hp, alive: c.alive, catchAtAbsMin: c.catchAtAbsMin, prowlAng: c.prowlAng });
  let agree = true;
  let firstBad = '';
  for (let i = 0; i < 12; i++) {
    const base = newCat3D(40 + i, (rnd2() * 2 - 1) * 150, (rnd2() * 2 - 1) * 150, 'hoang-cau', rnd2);
    if (i % 2 === 0) feedCat3D(base, 0.0);
    const a = JSON.parse(JSON.stringify(base));
    const b = JSON.parse(JSON.stringify(base));
    const ctxA = tickCtx({ zombies: bigZs, zombieIndex: bigIdx });
    const ctxB = tickCtx({ zombies: bigZs });
    const evA = tickCat3D(a, 0.1, ctxA);
    const evB = tickCat3D(b, 0.1, ctxB);
    if (JSON.stringify(evA) !== JSON.stringify(evB) || snap(a) !== snap(b)) {
      agree = false;
      firstBad = `cat#${i} tamed=${base.tamed} ev ${JSON.stringify(evA)} vs ${JSON.stringify(evB)} snap ${snap(a)} vs ${snap(b)}`;
      break;
    }
  }
  check('tickCat3D+index: agrees with the full scan for 12 cats x 250 zombies (seeded)', agree, firstBad);
  // No index at all still works (fallback scan) — the ctx field is optional.
  const cNoIdx = newCat3D(52, 0, 0, 'hoang-cau', rng);
  feedCat3D(cNoIdx, 0.0);
  check('tickCat3D without zombieIndex still meows (fallback scan kept)',
    tickCat3D(cNoIdx, 0.1, tickCtx({ zombies: [{ x: 5, z: 0, alive: true, scale: 1 }] })).meow === true, '');
}

{
  // Wild wander: no zombie nearby, the cat keeps wandering (moves).
  const c = newCat3D(12, 0, 0, 'hoang-cau', rng);
  const x0 = c.x, z0 = c.z;
  tickCat3D(c, 5, tickCtx({ px: 100, pz: 100 }));
  check('tickCat3D wild cat wanders when calm',
    c.state === 'wander' && (Math.hypot(c.x - x0, c.z - z0) > 0.5), `${c.state} moved=${Math.hypot(c.x - x0, c.z - z0).toFixed(1)}`);
}

// --- store / save -------------------------------------------------------------------
{
  const a = newCat3D(20, 10, 10, 'hoang-cau', rng);
  const b = newCat3D(21, 30, 30, 'pho-co', rng);
  feedCat3D(a, 0.0);
  const store = [a, b];
  check('catsForZone filters by zone', catsForZone(store, 'pho-co').length === 1 && catsForZone(store, 'pho-co')[0].id === 21, '');
  check('wildCatCountForZone counts only live wild cats in the zone',
    wildCatCountForZone(store, 'hoang-cau') === 0 && wildCatCountForZone(store, 'pho-co') === 1, '');
  const merged = mergeCatSave([], [
    { id: 30, x: 5, z: 5, zone: 'hoang-cau', tamed: true, hunger: 80, hp: 15 },
    { id: 31, x: 5.2, z: 5.1, zone: 'hoang-cau' },
    { id: 32, x: 99, z: 99, zone: 'hoang-cau', alive: false },
    { x: NaN, z: 1 },
    null,
  ], 'hoang-cau');
  check('mergeCatSave keeps the valid cat, drops dup <0.6m + dead + malformed',
    merged.length === 1 && merged[0].id === 30, `len=${merged.length}`);
  check('mergeCatSave keeps the tamed cat state (hunger 80, hp 15, follow)',
    merged[0].tamed === true && merged[0].hunger === 80 && merged[0].hp === 15 && merged[0].state === 'follow',
    JSON.stringify(merged[0]));
  check('mergeCatSave non-array returns the store unchanged',
    mergeCatSave(store, undefined, 'hoang-cau') === store, '');
}

// --- static wiring --------------------------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim3dSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: tickCats sống ở đây
const cat3dSrc = readFileSync('src/renderer3d/cat3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const sfx3d = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
check('main3d imports cat3d (CAT3D + registerCatSave); worldSim imports tickCat3D (S10d)',
  main3d.includes("from './cat3d'") && main3d.includes('CAT3D') && main3d.includes('registerCatSave')
  && worldSim3dSrc.includes('tickCat3D'), '');
{
  const callAt = worldSim3dSrc.indexOf('tickCat3D(c, dt, {');
  const callSlice = callAt >= 0 ? worldSim3dSrc.slice(callAt, callAt + 300) : '';
  check('O2a: worldSim tickCats passes zombieIndex to tickCat3D (S10d)',
    callSlice.includes('zombieIndex,'), callSlice.slice(0, 120));
}
check('O2a: cat3d queries the zombie index (meowRadius) + keeps the fallback scan',
  cat3dSrc.includes('ctx.zombieIndex.queryRadius(cat.x, cat.z, CAT3D.meowRadius, nearScratch)')
  && cat3dSrc.includes('zombieIndex?: SpatialIndex | null')
  && cat3dSrc.includes("import type { SpatialIndex } from './spatial3d'"), '');
check('main3d imports playMeow from sfx3d', main3d.includes('playMeow'), '');
check('sfx3d defines playMeow', sfx3d.includes('export function playMeow'), '');
{
  // S6b: npc/dog/cat entries moved to their modules — order is by boot
  // registration in registerAllInteracts now, not by comment text.
  const regStart = main3d.indexOf('function registerAllInteracts');
  const regEnd = main3d.indexOf('registerAllInteracts();', regStart);
  const reg = regStart >= 0 && regEnd > regStart ? main3d.slice(regStart, regEnd) : '';
  const dogIdx = reg.indexOf('registerDogInteracts();');
  const catIdx = reg.indexOf('registerCatInteracts();');
  const bunkerIdx = reg.indexOf('registerBunkerInteracts();');
  check('[E] handler order: DOG (1b) -> CAT (1c) -> bunker (2)',
    dogIdx > 0 && catIdx > dogIdx && bunkerIdx > catIdx, `${dogIdx}/${catIdx}/${bunkerIdx}`);
}
const barter3dSrc = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const world3dSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const dog3dSrc = readFileSync('src/renderer3d/dog3d.ts', 'utf8');
const regPairs = [
  ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...cat3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...dog3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...world3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
check('registry: cat entry sits between dog (15) and bunker (20)',
  pri('dog') === 15 && pri('cat') === 16 && pri('bunker') === 20, `dog/cat/bunker = ${pri('dog')}/${pri('cat')}/${pri('bunker')}`);
check('registry: cat entry act calls tryCatInteract3D',
  /id: 'cat', priority: 16, group: 'companion', radius: CAT3D\.interactReach/.test(cat3dSrc) && cat3dSrc.includes('act: (_t, ctx) => { tryCatInteract3D(ctx); }'), '');
check('registry: cat entry prompt renders tamed + wild (feed fish to tame)',
  cat3dSrc.includes('Cá tươi') && cat3dSrc.includes('để thuần hóa') && /id: 'cat', priority: 16/.test(cat3dSrc), '');
check('S6b: cat entry lives in cat3d.ts (registerCatInteracts), called at boot in main3d.ts',
  cat3dSrc.includes('export function registerCatInteracts()') &&
  cat3dSrc.includes("id: 'cat', priority: 16") &&
  main3d.includes('registerCatInteracts();') &&
  !main3d.includes('function tryCatInteract('), '');
// --- S6b: tryCatInteract3D with a mock host ---------------------------------
// The moved [E] action runs in node against a fake world: inventory map,
// one wild cat, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const inv = new Map([['fish', 1]]);
    const toasts = [];
    const state = { opened: null, xp: 0, chimed: 0 };
    const cat = newCat3D(1, 1, 0, 'hoang-cau', () => 0.5);
    const host = {
      nearestCat: (_x, _z) => ('cat' in over ? over.cat : cat),
      feed: (c, _food) => feedCat3D(c, over.roll ?? 0.01),
      openModal: (c) => { state.opened = c; },
      removeItem: (id, qty) => { const n = inv.get(id) ?? 0; if (n < qty) return false; inv.set(id, n - qty); return true; },
      addXp: (n) => { state.xp += n; },
      chime: () => { state.chimed++; },
      toast: (m) => { toasts.push(m); },
      persist: () => {},
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      cat: host,
    };
    return { inv, toasts, cat, host, ctx, state };
  };
  // Wild cat + fish + lucky roll (0.01 < 30%): tamed, fish spent, +25 XP.
  const w1 = makeWorld();
  check('S6b tryCatInteract3D: feeds a wild cat fish and tames it on a lucky roll',
    tryCatInteract3D(w1.ctx) === true && w1.cat.tamed === true &&
    (w1.inv.get('fish') ?? 0) === 0 && w1.state.xp === 25 && w1.state.chimed === 1 &&
    w1.toasts.some((m) => m.includes('Đã thuần hóa')), '');
  // Wild cat + fish + unlucky roll (0.99): fed once, not tamed yet.
  const w2 = makeWorld({ roll: 0.99 });
  check('S6b tryCatInteract3D: unlucky feed leaves the cat wild (feeds 1)',
    tryCatInteract3D(w2.ctx) === true && w2.cat.tamed === false && w2.cat.feeds === 1 &&
    w2.toasts.some((m) => m.includes('nhưng chưa theo')), '');
  // Wild cat, no food: hint toast, nothing spent.
  const w3 = makeWorld();
  w3.inv.set('fish', 0);
  check('S6b tryCatInteract3D: wild cat without food -> hint toast, no feed',
    tryCatInteract3D(w3.ctx) === true && w3.cat.tamed === false && w3.cat.feeds === 0 &&
    w3.toasts.some((m) => m.includes('cần Cá tươi')), '');
  // Tamed cat: opens the cat modal.
  const w4 = makeWorld();
  w4.cat.tamed = true;
  check('S6b tryCatInteract3D: tamed cat opens the cat modal',
    tryCatInteract3D(w4.ctx) === true && w4.state.opened === w4.cat, '');
  // No cat near: nothing to do.
  const w5 = makeWorld({ cat: null });
  check('S6b tryCatInteract3D: no cat near -> false',
    tryCatInteract3D(w5.ctx) === false, '');
  // No host (entry without ctx.cat): nothing to do.
  const w6 = makeWorld();
  check('S6b tryCatInteract3D: no host -> false',
    tryCatInteract3D({ ...w6.ctx, cat: undefined }) === false, '');
}
check('S7 cat hourly (registerCatHourly) ticks cat hunger (tickCatHunger3D)',
  cat3dSrc.includes('tickCatHunger3D(c)') && cat3dSrc.includes('bỏ đi vì đói'), '');
check('S8 cat save fragment registers id cats (main phase) in cat3d',
  cat3dSrc.includes("id: 'cats', keys: ['cats'], phase: 'main'") && cat3dSrc.includes('export function registerCatSave()'), '');
check('main3d binds the cat save host + registers it at boot',
  main3d.includes('cats: catSaveHost') && main3d.includes('registerCatSave();'), '');
check('main3d loadZone merges cats + tops up the zone (ensureCatsForZone)',
  cat3dSrc.includes('mergeCatSave(h.cats(), data.cats') && main3d.includes('ensureCatsForZone(fileSlug)'), '');
check('main3d fresh start clears cats + meshes',
  main3d.includes('cats = [];') && main3d.includes('refreshCatMeshes();'), '');
check('main3d ALL_MODALS includes modalCat',
  main3d.includes('modalDog, modalCat'), '');
check('main3d defines modalCat + openCatModal + renderCatModal',
  main3d.includes("const modalCat = document.getElementById('modal-cat')!;")
  && main3d.includes('function openCatModal') && main3d.includes('function renderCatModal'), '');
check('main3d cat modal wires feed / release',
  main3d.includes('btn-cat-feed') && main3d.includes('btn-cat-release'), '');
check('main3d animate steps cats every frame (worldSim.tickCats, S10d)',
  main3d.includes('worldSim.tickCats(dt, elapsed);'), '');
check('worldSim cat death toasts the loss (S10d)',
  worldSim3dSrc.includes('đã chết — zombie cắn chết mèo của bạn'), '');
{
  // Meow is a QUIET warning: the cat path must never alert zombies
  // (unlike the dog bark, which calls combat.alertZombies / emitNoise).
  const tickStart = worldSim3dSrc.indexOf('tickCats(dt: number, elapsed: number)');
  const tickEnd = worldSim3dSrc.indexOf('\n  }', tickStart);
  const tickSlice = tickStart >= 0 && tickEnd > tickStart ? worldSim3dSrc.slice(tickStart, tickEnd) : '';
  check('meow never pulls zombies: tickCats has no alertZombies / emitNoise',
    tickSlice.length > 0 && !tickSlice.includes('alertZombies') && !tickSlice.includes('emitNoise'), tickSlice.slice(0, 80));
}
check('worldSim delivers the cat catch to the player (deliverCatch host)',
  worldSim3dSrc.includes('deliverCatch') && main3d.includes('deliverCatCatch'), '');
check('index.html has the cat modal (modal-cat + feed/release)',
  indexHtml.includes('id="modal-cat"') && indexHtml.includes('id="btn-cat-feed"')
  && indexHtml.includes('id="btn-cat-release"') && indexHtml.includes('id="cat-title"'), '');
check('autotest3d lists the cat test', autotest3d.includes("'cat'"), '');
check('autotest3d runner has cat: autotestCat (S11)',
  autotest3d.includes('cat: () => this.autotestCat()') && autotest3d.includes('async autotestCat('), '');
check('main3d cat state lives in main3d, NOT in worldMgr (no worldMgr.cats)',
  !main3d.includes('worldMgr.cats') && main3d.includes('let cats: CatState[] = [];'), '');

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('check_cat3d FAILED');
  process.exit(1);
}
console.log('check_cat3d PASSED');
