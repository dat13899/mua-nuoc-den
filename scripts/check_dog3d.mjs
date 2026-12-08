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
import { buildSync } from 'esbuild';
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
  wildDogCountForZone,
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
const indexHtml = readFileSync('index.html', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const sfx3d = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
check('main3d imports dog3d (DOG3D + tickDog3D + mergeDogSave)',
  main3d.includes("from './dog3d'") && main3d.includes('DOG3D') && main3d.includes('tickDog3D') && main3d.includes('mergeDogSave'),
  '');
check('main3d imports playBark from sfx3d', main3d.includes('playBark'), '');
check('sfx3d defines playBark', sfx3d.includes('export function playBark'), '');
{
  const npcIdx = main3d.indexOf('1) Recruit NPC');
  const dogIdx = main3d.indexOf('1b) loop10-dog');
  const bunkerIdx = main3d.indexOf('2) Explore 2026');
  check('[E] handler order: NPC (1) -> DOG (1b) -> bunker (2)',
    npcIdx > 0 && dogIdx > npcIdx && bunkerIdx > dogIdx, `${npcIdx}/${dogIdx}/${bunkerIdx}`);
}
// S4: handler + prompt share the registry — the dog entry (priority
// 15, between NPC 10 and bunker 20) owns both the [E] action and the
// prompt text; the old `if (tryDogInteract()) return;` / nearDog chain
// is gone, but the order and the text are unchanged.
const regPairs = [...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g)].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
check('registry: dog entry sits between NPC (10) and bunker (20)',
  pri('npc') === 10 && pri('dog') === 15 && pri('bunker') === 20, `npc/dog/bunker = ${pri('npc')}/${pri('dog')}/${pri('bunker')}`);
check('registry: dog entry act calls tryDogInteract',
  /id: 'dog', priority: 15, group: 'companion', radius: DOG3D\.interactReach/.test(main3d) && main3d.includes('act: () => { tryDogInteract(); }'), '');
check('registry: dog entry prompt renders tamed + wild (feed to tame)',
  main3d.includes('Cho') && main3d.includes('ăn Thịt tươi để thuần hóa') && /id: 'dog', priority: 15/.test(main3d), '');
check('main3d runHourlyTick ticks dog hunger (tickDogHunger3D)',
  main3d.includes('tickDogHunger3D(d)') && main3d.includes('bỏ đi vì đói'), '');
check('main3d saveGame serialises dogs', main3d.includes('dogs,'), '');
check('main3d loadZone merges dogs + tops up the zone (ensureDogsForZone)',
  main3d.includes('mergeDogSave(dogs, restore.dogs') && main3d.includes('ensureDogsForZone(fileSlug)'), '');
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
check('main3d animate steps dogs every frame (tickDogs)',
  main3d.includes('tickDogs(dt, elapsed);'), '');
check('main3d dog death returns the bag + toasts the loss',
  main3d.includes('đã chết — zombie cắn chết chó của bạn'), '');
check('index.html has the dog modal (modal-dog + feed/release + lists)',
  indexHtml.includes('id="modal-dog"') && indexHtml.includes('id="btn-dog-feed"')
  && indexHtml.includes('id="btn-dog-release"') && indexHtml.includes('id="dog-player-list"')
  && indexHtml.includes('id="dog-bag-list"'), '');
check('autotest3d lists the dog test', autotest3d.includes("'dog'"), '');
check('main3d autotest runner has dog: autotestDog',
  main3d.includes('dog: autotestDog,') && main3d.includes('async function autotestDog'), '');
check('main3d dog state lives in main3d, NOT in worldMgr (no worldMgr.dogs)',
  !main3d.includes('worldMgr.dogs') && main3d.includes('let dogs: DogState[] = [];'), '');

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('check_dog3d FAILED');
  process.exit(1);
}
console.log('check_dog3d PASSED');
