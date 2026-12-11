// loop10-dog check (node, no browser): companion dogs for the 3D
// game — wild strays (2/zone) tamed by feeding raw_meat [E],
// following the player across zones, barking at zombies within
// 18 m (the bark pulls zombies within 30 m to the dog), carrying
// up to 4 kg in their own bag, HP 40, hunger −8/hour, walking away
// at hunger 0. Runtime test of the pure module
// src/renderer3d/dog3d.ts (bundled with esbuild, same pattern as
// check_animals3d.mjs) + static wiring asserts on
// src/renderer3d/main3d.ts / index.html / autotest3d.ts / sfx3d.ts
// (main3d touches document/THREE/WebGL at top level, so the DOM
// wiring itself is asserted statically; the in-game autotest `dog`
// covers the real behaviour).
//
// What it pins (numbers are NEW design, NOT vanilla — B42 has no
// tameable companion dog, so nothing here is "vanilla-correct"):
// - 2 wild dogs/zone; tame 30% 1st feed, +20%/feed (50/70/90%),
//   max 4 feeds/round — 4 failed feeds reset the counter;
// - bark: tamed only, zombie within 18 m, 20 s cooldown; wild dogs
//   flee zombies within 10 m instead of barking;
// - O2a: nearest-zombie lookup goes through zombieIndex
//   (queryRadius 18 m = barkRadius, the largest radius nearZ is
//   ever used for) with the full scan kept as fallback; index vs
//   scan must agree exactly (12 dogs x 250 zombies, seeded);
// - bag cap 4 kg (whole-stack or nothing); HP 40, zombie bite 10
//   dmg / 1.1 s (4 bites kill); hunger −8/hour, 0 = walks away
//   (wild again, hunger 50, keeps its bag);
// - feed restores +25 hunger (wild + tamed); release returns the
//   dog to wild with an empty bag + hunger 50;
// - follow speed 5.5 m/s, slot 2.6 m from the player;
// - save: plain `dogs` array in main3d (NOT worldMgr — clearAll()
//   would wipe it), merge dedup < 0.6 m, old saves spawn fresh;
// - [E] order: trader 0 → quest 0b → escape 0c → NPC 1 → DOG 1b →
//   bunker 2 (handler + prompt agree).
// Fail-on-old: FAILS on master 9a62ec7 (no dog3d.ts at all).
// Run: node scripts/check_dog3d.mjs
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

// --- bundle the pure module (fail-on-old: missing on master 9a62ec7) ---
const out = join(tmpdir(), 'check-dog3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-dog3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: dog3d module missing/unbundlable (old code has no companion dogs): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.tameChance3D !== 'function' || typeof M.tickDog3D !== 'function' || typeof M.feedDog3D !== 'function') {
  console.log('FAIL: dog3d exports missing (tameChance3D / tickDog3D / feedDog3D)');
  process.exit(1);
}
const {
  DOG3D, DOG_NAMES_3D,
  dogBagAdd3D, dogBagRemove3D, dogBagWeightKg3D, dogNameForId3D,
  dogsForZone, feedDog3D, feedTamedDog3D, mergeDogSave, newDog3D,
  releaseDog3D, tameChance3D, tickDog3D, tickDogHunger3D,
  wildDogCountForZone, createSpatialIndex, registerDogInteracts, tryDogInteract3D,
} = M;

const rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
const noBlock = () => false;
const noZombies = [];

// --- constants ------------------------------------------------------------
check('DOG3D.perZone is 2', DOG3D.perZone === 2, String(DOG3D.perZone));
check('DOG3D.tameBase 0.30 + bonus 0.20, maxFeeds 4, cap 0.90',
  approx(DOG3D.tameBase, 0.3) && approx(DOG3D.tameBonusPerFeed, 0.2) && DOG3D.maxFeeds === 4 && approx(DOG3D.tameChanceCap, 0.9),
  `${DOG3D.tameBase}/${DOG3D.tameBonusPerFeed}/${DOG3D.maxFeeds}/${DOG3D.tameChanceCap}`);
check('DOG3D.barkRadius 18 / barkPullRadius 30 / barkCooldownSec 20',
  DOG3D.barkRadius === 18 && DOG3D.barkPullRadius === 30 && DOG3D.barkCooldownSec === 20,
  `${DOG3D.barkRadius}/${DOG3D.barkPullRadius}/${DOG3D.barkCooldownSec}`);
check('DOG3D.bagCapKg 4 / hpMax 40 / hungerPerHour 8 / hungerFeedRestore 25',
  DOG3D.bagCapKg === 4 && DOG3D.hpMax === 40 && DOG3D.hungerPerHour === 8 && DOG3D.hungerFeedRestore === 25,
  `${DOG3D.bagCapKg}/${DOG3D.hpMax}/${DOG3D.hungerPerHour}/${DOG3D.hungerFeedRestore}`);
check('DOG3D.interactReach 2.8 / followSpeed 5.5 / followOffset 2.6',
  DOG3D.interactReach === 2.8 && DOG3D.followSpeed === 5.5 && DOG3D.followOffset === 2.6,
  `${DOG3D.interactReach}/${DOG3D.followSpeed}/${DOG3D.followOffset}`);
check('DOG3D.stuckRescueDist 12 / stuckRescueSec 5 (dog rescue when walled in)',
  DOG3D.stuckRescueDist === 12 && DOG3D.stuckRescueSec === 5,
  `${DOG3D.stuckRescueDist}/${DOG3D.stuckRescueSec}`);
check('DOG3D.fleeRadius 10 / zombieBiteDmg 10 / zombieBiteCd 1.1',
  DOG3D.fleeRadius === 10 && DOG3D.zombieBiteDmg === 10 && approx(DOG3D.zombieBiteCd, 1.1),
  `${DOG3D.fleeRadius}/${DOG3D.zombieBiteDmg}/${DOG3D.zombieBiteCd}`);
check('DOG_NAMES_3D has 8 names', DOG_NAMES_3D.length === 8, String(DOG_NAMES_3D.length));
check('dogNameForId3D is stable + in the list',
  DOG_NAMES_3D.includes(dogNameForId3D(3)) && dogNameForId3D(3) === dogNameForId3D(3 + 8),
  dogNameForId3D(3));

// --- tame chance ------------------------------------------------------------
check('tameChance3D: 30/50/70/90% for feeds 1-4, capped at 90%',
  approx(tameChance3D(1), 0.3) && approx(tameChance3D(2), 0.5)
  && approx(tameChance3D(3), 0.7) && approx(tameChance3D(4), 0.9)
  && approx(tameChance3D(9), 0.9),
  `${tameChance3D(1)}/${tameChance3D(2)}/${tameChance3D(3)}/${tameChance3D(4)}`);

// --- feeding / taming ---------------------------------------------------------
{
  const d = newDog3D(1, 0, 0, 'hoang-cau', rng);
  check('newDog3D starts wild, hunger 100, hp 40, empty bag',
    d.tamed === false && d.hunger === 100 && d.hp === 40 && d.bag.length === 0 && d.alive === true,
    `${d.tamed}/${d.hunger}/${d.hp}`);
  // A roll of 0.0 always tames on the first feed.
  const r1 = feedDog3D(d, 0.0);
  check('feedDog3D roll 0.0 tames on 1st feed (chance 0.30)',
    r1.tamed === true && approx(r1.chance, 0.3) && d.tamed === true && d.feeds === 0,
    JSON.stringify(r1));
  check('feedDog3D on an already-tamed dog is a no-op tamed result',
    feedDog3D(d, 0.99).tamed === true, '');
}
{
  // Four failed feeds (roll 0.99) reset the counter.
  const d = newDog3D(2, 0, 0, 'hoang-cau', rng);
  d.hunger = 50;
  let last;
  for (let i = 0; i < 4; i++) last = feedDog3D(d, 0.99);
  check('feedDog3D 4 failed feeds -> reset (feeds back to 0, not tamed)',
    last.reset === true && d.tamed === false && d.feeds === 0,
    JSON.stringify(last));
  check('feeding restores +25 hunger per feed (50 -> 100 capped over 4 feeds)',
    d.hunger === 100, String(d.hunger));
}
{
  // A mid-round success keeps the right chance (roll 0.6 tames on
  // the 3rd feed at 70%, not on the 2nd at 50%).
  const d = newDog3D(3, 0, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.99);
  const r2 = feedDog3D(d, 0.6);
  check('feedDog3D roll 0.6 fails at 50% (2nd feed)',
    r2.tamed === false && approx(r2.chance, 0.5), JSON.stringify(r2));
  const r3 = feedDog3D(d, 0.6);
  check('feedDog3D roll 0.6 tames at 70% (3rd feed)',
    r3.tamed === true && approx(r3.chance, 0.7), JSON.stringify(r3));
}
{
  const d = newDog3D(4, 0, 0, 'hoang-cau', rng);
  check('feedTamedDog3D refuses a wild dog', feedTamedDog3D(d) === false, '');
  feedDog3D(d, 0.0);
  d.hunger = 40;
  check('feedTamedDog3D restores +25 hunger on a tamed dog',
    feedTamedDog3D(d) === true && d.hunger === 65, String(d.hunger));
  d.bag = [{ id: 'canned_food', qty: 2 }];
  check('releaseDog3D flips to wild, clears bag, hunger 50',
    releaseDog3D(d) === true && d.tamed === false && d.bag.length === 0 && d.hunger === DOG3D.hungerAfterLeaving,
    `${d.tamed}/${d.bag.length}/${d.hunger}`);
  check('releaseDog3D refuses a wild dog', releaseDog3D(d) === false, '');
}

// --- the bag ------------------------------------------------------------------
{
  const w = (id) => (id === 'raw_meat' ? 0.5 : id === 'canned_food' ? 0.4 : 0.2);
  const bag = [];
  check('dogBagWeightKg3D sums weights', approx(dogBagWeightKg3D([{ id: 'raw_meat', qty: 2 }], w), 1.0), '');
  let ok = true;
  for (let i = 0; i < 8; i++) ok = ok && dogBagAdd3D(bag, 'raw_meat', 1, w);
  check('dogBagAdd3D fits 8x raw_meat (8 x 0.5 = 4.0 kg cap)',
    ok && approx(dogBagWeightKg3D(bag, w), 4.0), String(dogBagWeightKg3D(bag, w)));
  check('dogBagAdd3D refuses the 9th raw_meat (over 4 kg)',
    dogBagAdd3D(bag, 'raw_meat', 1, w) === false && bag.length === 1 && bag[0].qty === 8,
    JSON.stringify(bag));
  check('dogBagAdd3D refuses a whole stack that would exceed the cap',
    dogBagAdd3D([], 'canned_food', 11, w) === false, '');
  check('dogBagRemove3D removes 3 of 8', dogBagRemove3D(bag, 'raw_meat', 3) === 3 && bag[0].qty === 5, JSON.stringify(bag));
  check('dogBagRemove3D removes only what exists', dogBagRemove3D(bag, 'raw_meat', 99) === 5 && bag.length === 0, JSON.stringify(bag));
  check('dogBagRemove3D returns 0 for a missing item', dogBagRemove3D(bag, 'canned_food', 1) === 0, '');
}

// --- hourly hunger --------------------------------------------------------------
{
  const d = newDog3D(5, 0, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  check('tickDogHunger3D: -8/hour, no leave while fed',
    tickDogHunger3D(d) === null && d.hunger === 92, String(d.hunger));
  let leftAt = -1;
  for (let h = 2; h <= 20; h++) if (tickDogHunger3D(d) === 'left') { leftAt = h; break; }
  check('tickDogHunger3D: hunger 100 walks away at hour 13 (100 - 8*13 < 0)',
    leftAt === 13 && d.tamed === false && d.hunger === DOG3D.hungerAfterLeaving,
    `leftAt=${leftAt} tamed=${d.tamed} hunger=${d.hunger}`);
  const wild = newDog3D(6, 0, 0, 'hoang-cau', rng);
  check('tickDogHunger3D never starves a wild dog',
    tickDogHunger3D(wild) === null && wild.hunger === 100, '');
}

// --- the step ---------------------------------------------------------------------
{
  // Tamed dog follows: 20 m away, 1 s at 5.5 m/s closes ~5.5 m.
  const d = newDog3D(7, 20, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  const before = Math.hypot(d.x - 0, d.z - 0);
  const ev = tickDog3D(d, 1, { px: 0, pz: 0, zombies: noZombies, isBlocked: noBlock });
  const after = Math.hypot(d.x - 0, d.z - 0);
  check('tickDog3D tamed dog walks toward the player (20m -> ~14.5m in 1s)',
    ev.bark === false && ev.died === false && after < before && Math.abs(after - 14.5) < 1.5,
    `${before.toFixed(1)} -> ${after.toFixed(1)}`);
  check('tickDog3D tamed dog state is follow', d.state === 'follow', d.state);
}
{
  // Stuck rescue: tamed dog walled in (blocked everywhere except
  // near the player) 20 m away makes no progress for 5 s, then
  // teleports to a walkable spot next to the player instead of
  // staying lost in a U-shaped building pocket forever.
  const d = newDog3D(11, 20, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  const walledIn = (x, z) => Math.hypot(x, z) > 5;
  for (let i = 0; i < 5; i++) tickDog3D(d, 1, { px: 0, pz: 0, zombies: noZombies, isBlocked: walledIn });
  check('tickDog3D stuck dog does NOT teleport before 5s without progress',
    Math.hypot(d.x, d.z) > 19, `${Math.hypot(d.x, d.z).toFixed(1)}m`);
  tickDog3D(d, 1, { px: 0, pz: 0, zombies: noZombies, isBlocked: walledIn });
  check('tickDog3D stuck dog teleports next to the player after 5s without progress',
    Math.hypot(d.x, d.z) < 8, `${Math.hypot(d.x, d.z).toFixed(1)}m`);
}
{
  // Bark: zombie at 10 m (inside 18 m) barks once, then cooldown.
  const d = newDog3D(8, 0, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  const zb = [{ x: 10, z: 0, alive: true, scale: 1 }];
  const ev1 = tickDog3D(d, 0.1, { px: 0, pz: 0, zombies: zb, isBlocked: noBlock });
  check('tickDog3D tamed dog barks at a zombie 10m away',
    ev1.bark === true && approx(d.barkCd, DOG3D.barkCooldownSec), `bark=${ev1.bark} cd=${d.barkCd}`);
  const ev2 = tickDog3D(d, 0.1, { px: 0, pz: 0, zombies: zb, isBlocked: noBlock });
  check('tickDog3D bark cooldown blocks a 2nd bark right away', ev2.bark === false, '');
  const far = [{ x: 25, z: 0, alive: true, scale: 1 }];
  const d2 = newDog3D(9, 0, 0, 'hoang-cau', rng);
  feedDog3D(d2, 0.0);
  check('tickDog3D no bark for a zombie 25m away (outside 18m)',
    tickDog3D(d2, 0.1, { px: 0, pz: 0, zombies: far, isBlocked: noBlock }).bark === false, '');
  const wild = newDog3D(10, 0, 0, 'hoang-cau', rng);
  const evW = tickDog3D(wild, 0.1, { px: 0, pz: 0, zombies: zb, isBlocked: noBlock });
  check('tickDog3D a WILD dog never barks (it flees instead)',
    evW.bark === false && wild.state === 'flee', `${evW.bark}/${wild.state}`);
  check('tickDog3D dead zombies do not trigger a bark',
    tickDog3D(d2, 0.1, { px: 0, pz: 0, zombies: [{ x: 5, z: 0, alive: false, scale: 1 }], isBlocked: noBlock }).bark === false, '');
}
{
  // Bite: zombie at 0.5 m deals 10 dmg / 1.1 s; 4 bites kill. The
  // dog is boxed in (isBlocked always true) so it cannot walk out
  // of bite range mid-test — the follow slot would otherwise pull
  // a tamed dog away from the zombie after the 1st bite.
  const d = newDog3D(11, 0, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  const zb = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  const ctx = { px: 0, pz: 0, zombies: zb, isBlocked: () => true };
  let diedAt = -1;
  for (let bite = 1; bite <= 5; bite++) {
    d.hurtCd = 0;
    const ev = tickDog3D(d, 0.1, ctx);
    if (ev.died) { diedAt = bite; break; }
  }
  check('tickDog3D zombie bites kill a 40 HP dog on the 4th bite (10 dmg each)',
    diedAt === 4 && d.alive === false && d.hp === 0, `diedAt=${diedAt} hp=${d.hp}`);
  check('tickDog3D a dead dog stops stepping', tickDog3D(d, 1, ctx).died === false && tickDog3D(d, 1, ctx).bark === false, '');
}
// --- nearest zombie via index (O2a) ----------------------------------------
// Same bark / flee / bite as the full scan, but only candidates in
// the dog's cells are measured: 1-3 dogs x up to 250 zombies ~=
// 250-750 hypot per frame before, a handful of candidates after.
// The query radius is DOG3D.barkRadius (18 m) — the largest radius
// at which nearZ is ever used (bark 18 / flee 10 / bite ~1.2 m),
// so a nearest zombie outside 18 m fails all three branches
// exactly as before, whether nearZ is set (scan) or null (index).
/** Live-only index from a zombies array (same rule as S3: only live zombies are inserted). */
function indexOfZombies(zs) {
  const idx = createSpatialIndex(25);
  zs.forEach((z, i) => { if (z.alive !== false) idx.insert(i, z.x, z.z); });
  return idx;
}
{
  // Tamed dog barks at a 5 m zombie through the index path, and the
  // boundary zombie at exactly 18 m still barks (query returns <=,
  // bark uses <= — the inclusive boundary is preserved).
  const d = newDog3D(30, 0, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  const zb = [{ x: 5, z: 0, alive: true, scale: 1 }];
  check('tickDog3D+index: tamed dog barks at a zombie 5m away',
    tickDog3D(d, 0.1, { px: 0, pz: 0, zombies: zb, zombieIndex: indexOfZombies(zb), isBlocked: noBlock }).bark === true, '');
  const edge = [{ x: 18, z: 0, alive: true, scale: 1 }];
  const dEdge = newDog3D(31, 0, 0, 'hoang-cau', rng);
  feedDog3D(dEdge, 0.0);
  check('tickDog3D+index: zombie exactly at 18m still barks (inclusive boundary)',
    tickDog3D(dEdge, 0.1, { px: 0, pz: 0, zombies: edge, zombieIndex: indexOfZombies(edge), isBlocked: noBlock }).bark === true, '');
  const far = [{ x: 25, z: 0, alive: true, scale: 1 }];
  const dFar = newDog3D(32, 0, 0, 'hoang-cau', rng);
  feedDog3D(dFar, 0.0);
  check('tickDog3D+index: no bark for a zombie 25m away (outside the 18m query)',
    tickDog3D(dFar, 0.1, { px: 0, pz: 0, zombies: far, zombieIndex: indexOfZombies(far), isBlocked: noBlock }).bark === false, '');
  const dead = [{ x: 3, z: 0, alive: false, scale: 1 }];
  const dDead = newDog3D(33, 0, 0, 'hoang-cau', rng);
  feedDog3D(dDead, 0.0);
  check('tickDog3D+index: dead zombie at 3m does not trigger a bark',
    tickDog3D(dDead, 0.1, { px: 0, pz: 0, zombies: dead, zombieIndex: indexOfZombies(dead), isBlocked: noBlock }).bark === false, '');
  check('tickDog3D+index: stale dead entry in the index does not bark (alive guard)',
    (() => {
      const stale = createSpatialIndex(25);
      stale.insert(0, 3, 0);
      const dStale = newDog3D(34, 0, 0, 'hoang-cau', rng);
      feedDog3D(dStale, 0.0);
      return tickDog3D(dStale, 0.1, { px: 0, pz: 0, zombies: [{ x: 3, z: 0, alive: false, scale: 1 }], zombieIndex: stale, isBlocked: noBlock }).bark === false;
    })(), '');
}
{
  // Wild dog flees a 5 m zombie through the index path, but NOT a
  // 15 m one (inside the 18 m query, outside the 10 m flee radius).
  const wClose = newDog3D(35, 0, 0, 'hoang-cau', rng);
  const zbClose = [{ x: 5, z: 0, alive: true, scale: 1 }];
  tickDog3D(wClose, 0.1, { px: 100, pz: 100, zombies: zbClose, zombieIndex: indexOfZombies(zbClose), isBlocked: noBlock });
  check('tickDog3D+index: wild dog flees a zombie 5m away', wClose.state === 'flee', wClose.state);
  const wMid = newDog3D(36, 0, 0, 'hoang-cau', rng);
  const zbMid = [{ x: 15, z: 0, alive: true, scale: 1 }];
  tickDog3D(wMid, 0.1, { px: 100, pz: 100, zombies: zbMid, zombieIndex: indexOfZombies(zbMid), isBlocked: noBlock });
  check('tickDog3D+index: wild dog does NOT flee a zombie 15m away (outside flee 10m)', wMid.state === 'wander', wMid.state);
}
{
  // Bite through the index path: zombie at 0.5 m deals 10 dmg.
  const d = newDog3D(37, 0, 0, 'hoang-cau', rng);
  feedDog3D(d, 0.0);
  const zb = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  d.hurtCd = 0;
  const ev = tickDog3D(d, 0.1, { px: 0, pz: 0, zombies: zb, zombieIndex: indexOfZombies(zb), isBlocked: () => true });
  check('tickDog3D+index: zombie bite deals 10 dmg (40 -> 30 HP)',
    ev.died === false && d.hp === 30 && d.alive === true, `hp=${d.hp}`);
}
{
  // Randomised agreement: 12 dogs (tamed + wild) x 250 zombies
  // (seeded) — one tick through the index must match the full scan
  // exactly (events + full dog snapshot: pos / state / cds / hp).
  const rnd2 = (() => { let s = 777; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  const bigZs = [];
  for (let i = 0; i < 250; i++) {
    bigZs.push({ x: (rnd2() * 2 - 1) * 200, z: (rnd2() * 2 - 1) * 200, alive: rnd2() > 0.1, scale: 1 });
  }
  const bigIdx = indexOfZombies(bigZs);
  const snap = (d) => JSON.stringify({ x: d.x, z: d.z, state: d.state, barkCd: d.barkCd, hurtCd: d.hurtCd, hp: d.hp, alive: d.alive });
  let agree = true;
  let firstBad = '';
  for (let i = 0; i < 12; i++) {
    const base = newDog3D(40 + i, (rnd2() * 2 - 1) * 150, (rnd2() * 2 - 1) * 150, 'hoang-cau', rnd2);
    if (i % 2 === 0) feedDog3D(base, 0.0);
    const a = JSON.parse(JSON.stringify(base));
    const b = JSON.parse(JSON.stringify(base));
    const evA = tickDog3D(a, 0.1, { px: 0, pz: 0, zombies: bigZs, zombieIndex: bigIdx, isBlocked: noBlock });
    const evB = tickDog3D(b, 0.1, { px: 0, pz: 0, zombies: bigZs, isBlocked: noBlock });
    if (JSON.stringify(evA) !== JSON.stringify(evB) || snap(a) !== snap(b)) {
      agree = false;
      firstBad = `dog#${i} tamed=${base.tamed} ev ${JSON.stringify(evA)} vs ${JSON.stringify(evB)} snap ${snap(a)} vs ${snap(b)}`;
      break;
    }
  }
  check('tickDog3D+index: agrees with the full scan for 12 dogs x 250 zombies (seeded)', agree, firstBad);
  // No index at all still works (fallback scan) — the ctx field is optional.
  const dNoIdx = newDog3D(52, 0, 0, 'hoang-cau', rng);
  feedDog3D(dNoIdx, 0.0);
  check('tickDog3D without zombieIndex still barks (fallback scan kept)',
    tickDog3D(dNoIdx, 0.1, { px: 0, pz: 0, zombies: [{ x: 5, z: 0, alive: true, scale: 1 }], isBlocked: noBlock }).bark === true, '');
}

{
  // Wild wander: no zombie nearby, the dog keeps wandering (moves).
  const d = newDog3D(12, 0, 0, 'hoang-cau', rng);
  const x0 = d.x, z0 = d.z;
  tickDog3D(d, 5, { px: 100, pz: 100, zombies: noZombies, isBlocked: noBlock });
  check('tickDog3D wild dog wanders when calm',
    d.state === 'wander' && (Math.hypot(d.x - x0, d.z - z0) > 0.5), `${d.state} moved=${Math.hypot(d.x - x0, d.z - z0).toFixed(1)}`);
}

// --- store / save -------------------------------------------------------------------
{
  const a = newDog3D(20, 10, 10, 'hoang-cau', rng);
  const b = newDog3D(21, 30, 30, 'pho-co', rng);
  feedDog3D(a, 0.0);
  const store = [a, b];
  check('dogsForZone filters by zone', dogsForZone(store, 'pho-co').length === 1 && dogsForZone(store, 'pho-co')[0].id === 21, '');
  check('wildDogCountForZone counts only live wild dogs in the zone',
    wildDogCountForZone(store, 'hoang-cau') === 0 && wildDogCountForZone(store, 'pho-co') === 1, '');
  const merged = mergeDogSave([], [
    { id: 30, x: 5, z: 5, zone: 'hoang-cau', tamed: true, hunger: 80, hp: 25, bag: [{ id: 'canned_food', qty: 1 }, { id: 'no_such_item', qty: 1 }] },
    { id: 31, x: 5.2, z: 5.1, zone: 'hoang-cau' },
    { id: 32, x: 99, z: 99, zone: 'hoang-cau', alive: false },
    { x: NaN, z: 1 },
    null,
  ], 'hoang-cau', (id) => id === 'canned_food');
  check('mergeDogSave keeps the valid dog, drops dup <0.6m + dead + malformed',
    merged.length === 1 && merged[0].id === 30, `len=${merged.length}`);
  check('mergeDogSave keeps the tamed dog bag (known items only)',
    merged[0].tamed === true && merged[0].bag.length === 1 && merged[0].bag[0].id === 'canned_food'
    && merged[0].hunger === 80 && merged[0].hp === 25,
    JSON.stringify(merged[0].bag));
  check('mergeDogSave non-array returns the store unchanged',
    mergeDogSave(store, undefined, 'hoang-cau') === store, '');
}

// --- static wiring --------------------------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim3dSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: tickDogs sống ở đây
const dog3dSrc = readFileSync('src/renderer3d/dog3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const sfx3d = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
check('main3d imports dog3d (DOG3D + registerDogSave); worldSim imports tickDog3D (S10d)',
  main3d.includes("from './dog3d'") && main3d.includes('DOG3D') && main3d.includes('registerDogSave')
  && worldSim3dSrc.includes('tickDog3D'), '');
// O2a: tickDogs passes the S3 zombie index into tickDog3D, and
// dog3d queries it (radius = barkRadius) with the old full scan
// kept as the fallback when no index is given.
{
  const callAt = worldSim3dSrc.indexOf('tickDog3D(d, dt, {');
  const callSlice = callAt >= 0 ? worldSim3dSrc.slice(callAt, callAt + 300) : '';
  check('O2a: worldSim tickDogs passes zombieIndex to tickDog3D (S10d)',
    callSlice.includes('zombieIndex,'), callSlice.slice(0, 120));
}
check('O2a: dog3d queries the zombie index (barkRadius) + keeps the fallback scan',
  dog3dSrc.includes('ctx.zombieIndex.queryRadius(dog.x, dog.z, DOG3D.barkRadius, nearScratch)')
  && dog3dSrc.includes('zombieIndex?: SpatialIndex | null')
  && dog3dSrc.includes("import type { SpatialIndex } from './spatial3d'"), '');
check('main3d imports playBark from sfx3d', main3d.includes('playBark'), '');
check('sfx3d defines playBark', sfx3d.includes('export function playBark'), '');
{
  // S6b: npc/dog entries moved to their modules — order is by boot
  // registration in registerAllInteracts now, not by comment text.
  // S6c1: the bunker entry moved to world3d.ts too.
  const regStart = main3d.indexOf('function registerAllInteracts');
  const regEnd = main3d.indexOf('registerAllInteracts();', regStart);
  const reg = regStart >= 0 && regEnd > regStart ? main3d.slice(regStart, regEnd) : '';
  const npcIdx = reg.indexOf('registerNpcInteracts();');
  const dogIdx = reg.indexOf('registerDogInteracts();');
  const bunkerIdx = reg.indexOf('registerBunkerInteracts();');
  check('[E] handler order: NPC (1) -> DOG (1b) -> bunker (2)',
    npcIdx > 0 && dogIdx > npcIdx && bunkerIdx > dogIdx, `${npcIdx}/${dogIdx}/${bunkerIdx}`);
}
// S4: handler + prompt share the registry — the dog entry (priority
// 15, between NPC 10 and bunker 20) owns both the [E] action and the
// prompt text; the old `if (tryDogInteract()) return;` / nearDog chain
// is gone, but the order and the text are unchanged.
// S6b: the npc entry lives in barter3d.ts, the dog entry in dog3d.ts
// (dog3dSrc is already read above, line 413) — merge both tables
// like check_prompt3d.mjs does.
// S6c1: the bunker entry lives in world3d.ts — merge it too.
const barter3dSrc = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const world3dSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const regPairs = [
  ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...dog3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...world3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
check('registry: dog entry sits between NPC (10) and bunker (20)',
  pri('npc') === 10 && pri('dog') === 15 && pri('bunker') === 20, `npc/dog/bunker = ${pri('npc')}/${pri('dog')}/${pri('bunker')}`);
check('registry: dog entry act calls tryDogInteract3D',
  /id: 'dog', priority: 15, group: 'companion', radius: DOG3D\.interactReach/.test(dog3dSrc) && dog3dSrc.includes('act: (_t, ctx) => { tryDogInteract3D(ctx); }'), '');
check('registry: dog entry prompt renders tamed + wild (feed to tame)',
  dog3dSrc.includes('ăn Thịt tươi để thuần hóa') && /id: 'dog', priority: 15/.test(dog3dSrc), '');
check('S6b: dog entry lives in dog3d.ts (registerDogInteracts), called at boot in main3d.ts',
  dog3dSrc.includes('export function registerDogInteracts()') &&
  dog3dSrc.includes("id: 'dog', priority: 15") &&
  main3d.includes('registerDogInteracts();') &&
  !main3d.includes('function tryDogInteract('), '');
// --- S6b: tryDogInteract3D with a mock host ---------------------------------
// The moved [E] action runs in node against a fake world: inventory map,
// one wild dog, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const inv = new Map([['raw_meat', 1]]);
    const toasts = [];
    const state = { opened: null, xp: 0, chimed: 0 };
    const dog = newDog3D(1, 1, 0, 'hoang-cau', () => 0.5);
    const host = {
      nearestDog: (_x, _z) => ('dog' in over ? over.dog : dog),
      feed: (d) => feedDog3D(d, over.roll ?? 0.01),
      itemWeight: () => 0.2,
      openModal: (d) => { state.opened = d; },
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
      dog: host,
    };
    return { inv, toasts, dog, host, ctx, state };
  };
  // Wild dog + meat + lucky roll (0.01 < 30%): tamed, meat spent, +25 XP.
  const w1 = makeWorld();
  check('S6b tryDogInteract3D: feeds a wild dog and tames it on a lucky roll',
    tryDogInteract3D(w1.ctx) === true && w1.dog.tamed === true &&
    (w1.inv.get('raw_meat') ?? 0) === 0 && w1.state.xp === 25 && w1.state.chimed === 1 &&
    w1.toasts.some((m) => m.includes('Đã thuần hóa')), '');
  // Wild dog + meat + unlucky roll (0.99): fed once, not tamed yet.
  const w2 = makeWorld({ roll: 0.99 });
  check('S6b tryDogInteract3D: unlucky feed leaves the dog wild (feeds 1)',
    tryDogInteract3D(w2.ctx) === true && w2.dog.tamed === false && w2.dog.feeds === 1 &&
    w2.toasts.some((m) => m.includes('ăn thịt nhưng chưa theo')), '');
  // Wild dog, no meat: hint toast, nothing spent.
  const w3 = makeWorld();
  w3.inv.set('raw_meat', 0);
  check('S6b tryDogInteract3D: wild dog without meat -> hint toast, no feed',
    tryDogInteract3D(w3.ctx) === true && w3.dog.tamed === false && w3.dog.feeds === 0 &&
    w3.toasts.some((m) => m.includes('cần Thịt tươi để thuần hóa')), '');
  // Tamed dog: opens the dog modal.
  const w4 = makeWorld();
  w4.dog.tamed = true;
  check('S6b tryDogInteract3D: tamed dog opens the dog modal',
    tryDogInteract3D(w4.ctx) === true && w4.state.opened === w4.dog, '');
  // No dog near: nothing to do.
  const w5 = makeWorld({ dog: null });
  check('S6b tryDogInteract3D: no dog near -> false',
    tryDogInteract3D(w5.ctx) === false, '');
  // No host (entry without ctx.dog): nothing to do.
  const w6 = makeWorld();
  check('S6b tryDogInteract3D: no host -> false',
    tryDogInteract3D({ ...w6.ctx, dog: undefined }) === false, '');
}
check('S7 dog hourly (registerDogHourly) ticks dog hunger (tickDogHunger3D)',
  dog3dSrc.includes('tickDogHunger3D(d)') && dog3dSrc.includes('bỏ đi vì đói'), '');
check('main3d saveGame serialises dogs', main3d.includes('dogs,'), '');
check('main3d loadZone merges dogs + tops up the zone (ensureDogsForZone)',
  dog3dSrc.includes('mergeDogSave(h.dogs(), data.dogs') && main3d.includes('ensureDogsForZone(fileSlug)'), '');
check('main3d fresh start clears dogs + meshes',
  main3d.includes('dogs = [];') && main3d.includes('refreshDogMeshes();'), '');
check('main3d ALL_MODALS includes modalDog',
  main3d.includes('modalDog, modalSleep') || main3d.includes('modalTrader, modalDog'), '');
check('main3d defines modalDog + openDogModal + renderDogModal',
  main3d.includes("const modalDog = document.getElementById('modal-dog')!;")
  && main3d.includes('function openDogModal') && main3d.includes('function renderDogModal'), '');
check('main3d dog modal wires feed / release / give / take',
  main3d.includes("btn-dog-feed") && main3d.includes("btn-dog-release")
  && main3d.includes('data-dog-give') && main3d.includes('data-dog-take'), '');
check('main3d animate steps dogs every frame (worldSim.tickDogs, S10d)',
  main3d.includes('worldSim.tickDogs(dt, elapsed);'), '');
check('worldSim dog death returns the bag + toasts the loss (S10d)',
  worldSim3dSrc.includes('đã chết — zombie cắn chết chó của bạn'), '');
check('index.html has the dog modal (modal-dog + feed/release + lists)',
  indexHtml.includes('id="modal-dog"') && indexHtml.includes('id="btn-dog-feed"')
  && indexHtml.includes('id="btn-dog-release"') && indexHtml.includes('id="dog-player-list"')
  && indexHtml.includes('id="dog-bag-list"'), '');
check('autotest3d lists the dog test', autotest3d.includes("'dog'"), '');
check('autotest3d runner has dog: autotestDog (S11)',
  autotest3d.includes('dog: () => this.autotestDog()') && autotest3d.includes('async autotestDog('), '');
check('main3d dog state lives in main3d, NOT in worldMgr (no worldMgr.dogs)',
  !main3d.includes('worldMgr.dogs') && main3d.includes('let dogs: DogState[] = [];'), '');

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('check_dog3d FAILED');
  process.exit(1);
}
console.log('check_dog3d PASSED');
