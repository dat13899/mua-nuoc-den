// Đợt 5 — chicken check (node, no browser): nuôi gà lấy trứng theo
// chuẩn Project Zomboid B42 (farm animals) — gà hoang (3/quận) thuần
// bằng Gạo [E], gà mái đã thuần cần chuồng mới đẻ trứng (90%/ngày,
// 1 trứng/ngày vào chuồng), chuồng chế [C] 6 Ván + 6 Đinh (Chế tạo
// 2), gà ăn Gạo từ máng + uống nước từ máng, chuồng bẩn thì gà bệnh,
// đói/khát 24h thì gà chết, trống + mái trong chuồng sinh sản 15%/
// ngày, gà cục tác khi zombie trong 20m (KÉO zombie trong 10m — nhỏ
// hơn chó sủa 30m), HP 10 (1 phát cắn là chết), gà già > 400 ngày
// ngừng đẻ (thịt lấy 2 Thịt gà). Runtime test of the pure module
// src/renderer3d/chicken3d.ts (bundled with esbuild, same pattern as
// check_cat3d.mjs) + static wiring asserts on
// src/renderer3d/main3d.ts / index.html / autotest3d.ts / sfx3d.ts /
// cooking3d.ts / trader3d.ts / market3d.ts (main3d touches
// document/THREE/WebGL at top level, so the DOM wiring itself is
// asserted statically; the in-game autotest `chicken` covers the
// real behaviour).
//
// What it pins (numbers are B42-inspired design, NOT vanilla — B42
// has no hand-tamed-by-rice chickens, so nothing here is
// "vanilla-correct"):
// - 3 wild chickens/zone; tame 40% 1st feed, +20%/feed (60/80/100%),
//   max 4 feeds/round — 4 failed feeds reset the counter;
// - tamed chickens do NOT travel across zones (they stay in their
//   zone/coop, unlike dogs/cats);
// - laying: adult hen (20–400 days), tamed, in a coop, hunger > 30,
//   thirst > 30, healthy, coop eggs < 6, 90%/day — egg goes into the
//   coop (collect with [E] / modal); loose hens never lay;
// - coop: feed 1 rice = 1 kg (cap 10), water 1 bottle = +50 (cap
//   100), cleanliness −1/hour per chicken; < 30 → 10%/hour sick;
//   sick: no lay, hunger ×1.5; cured after 12h clean (≥ 60) + fed
//   (> 50); starve 24h at hunger 0 or thirst 0 → dies;
// - breeding: rooster + hen in a coop with room → 15%/day hatches
//   1 chick (50/50 sex, adult at 20 days); coop capacity 6;
// - cluck: tamed only, zombie within 20 m, 120 s cooldown, 25% per
//   check — the cluck PULLS zombies within 10 m (unlike the cat meow,
//   which is a quiet warning);
// - O2a: nearest-zombie lookup goes through zombieIndex
//   (queryRadius 20 m = cluckRadius, the largest radius nearZ is
//   ever used for) with the full scan kept as fallback; index vs
//   scan must agree exactly (12 chickens x 250 zombies, seeded);
// - HP 10, zombie bite 10 dmg / 1.1 s (1 bite kills); hunger
//   −4/hour, thirst −5/hour; feed restores +30 hunger (wild +
//   tamed); release returns the chicken to wild with hunger 50;
// - follow speed 3.0 m/s (no coop), loose prowl orbit 4 m from the
//   player; coop wander radius 6 m; flee player 3 m / zombie 8 m;
// - butcher: adult 2 raw_meat, chick 1; craft coop 6 planks + 6
//   nails, Crafting 2, +40 XP;
// - save: plain `chickens` + `coops` arrays in main3d (NOT worldMgr
//   — clearAll() would wipe them), merge dedup < 0.6 m, old saves
//   spawn fresh;
// - [E] order: dog 15 → cat 16 → CHICKEN 17 → bunker 20;
//   rain-barrel 85 → CHICKEN-COOP 86 → fire-douse 87.
// Fail-on-old: FAILS on master 898a475 (no chicken3d.ts at all).
// Run: node scripts/check_chicken3d.mjs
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

// --- bundle the pure module (fail-on-old: missing on master 898a475) ---
const out = join(tmpdir(), 'check-chicken3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-chicken3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: chicken3d module missing/unbundlable (old code has no chickens): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.tameChance3D !== 'function' || typeof M.tickChicken3D !== 'function' || typeof M.feedChicken3D !== 'function') {
  console.log('FAIL: chicken3d exports missing (tameChance3D / tickChicken3D / feedChicken3D)');
  process.exit(1);
}
const {
  CHICKEN3D, CHICKEN_NAMES_3D,
  assignChickenToCoop3D, butcherChicken3D, canCraftChickenCoop, chickenCoopBlocker,
  chickenFeedFood, chickenNameForId3D, chickensForZone, cleanCoop3D, collectEggs3D,
  coopChickenCount, feedChicken3D, feedCoop3D, feedTamedChicken3D, mergeChickenSave,
  mergeCoopSave, newChicken3D, newCoop3D, registerChickenHourly, registerChickenInteracts,
  registerChickenSave, releaseChicken3D, tameChance3D, tickChicken3D, tickChickenHourly3D,
  tickCoopHourly3D, tryChickenInteract3D, tryCoopInteract3D, tryHatchChick3D,
  waterCoop3D, wildChickenCountForZone, createSpatialIndex,
  onHour, runHourlyCallbacks,
} = M;

const rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
const noBlock = () => false;
const noZombies = [];
const tickCtx = (over = {}) => ({
  px: 0, pz: 0, zombies: noZombies, isBlocked: noBlock,
  nowAbsMin: 1000, rand: () => 0.5, coopFor: () => null, toast: () => {},
  ...over,
});

// --- constants ------------------------------------------------------------
check('CHICKEN3D.perZone is 3', CHICKEN3D.perZone === 3, String(CHICKEN3D.perZone));
check('CHICKEN3D.tameBase 0.40 + bonus 0.20, maxFeeds 4, cap 1.00',
  approx(CHICKEN3D.tameBase, 0.4) && approx(CHICKEN3D.tameBonusPerFeed, 0.2) && CHICKEN3D.maxFeeds === 4 && approx(CHICKEN3D.tameChanceCap, 1.0),
  `${CHICKEN3D.tameBase}/${CHICKEN3D.tameBonusPerFeed}/${CHICKEN3D.maxFeeds}/${CHICKEN3D.tameChanceCap}`);
check('CHICKEN3D.cluckRadius 20 / cluckChance 0.25 / cluckCooldownSec 120 / cluckPullRadius 10',
  CHICKEN3D.cluckRadius === 20 && approx(CHICKEN3D.cluckChance, 0.25) && CHICKEN3D.cluckCooldownSec === 120 && CHICKEN3D.cluckPullRadius === 10,
  `${CHICKEN3D.cluckRadius}/${CHICKEN3D.cluckChance}/${CHICKEN3D.cluckCooldownSec}/${CHICKEN3D.cluckPullRadius}`);
check('CHICKEN3D.hpMax 10 / hungerPerHour 4 / thirstPerHour 5 / hungerFeedRestore 30',
  CHICKEN3D.hpMax === 10 && CHICKEN3D.hungerPerHour === 4 && CHICKEN3D.thirstPerHour === 5 && CHICKEN3D.hungerFeedRestore === 30,
  `${CHICKEN3D.hpMax}/${CHICKEN3D.hungerPerHour}/${CHICKEN3D.thirstPerHour}/${CHICKEN3D.hungerFeedRestore}`);
check('CHICKEN3D.interactReach 2.8 / prowlRadius 4 / coopRadius 6 / followSpeed 3.0 / wanderSpeed 1.0 / fleeSpeed 4.0',
  CHICKEN3D.interactReach === 2.8 && approx(CHICKEN3D.prowlRadius, 4) && CHICKEN3D.coopRadius === 6
  && CHICKEN3D.followSpeed === 3.0 && CHICKEN3D.wanderSpeed === 1.0 && CHICKEN3D.fleeSpeed === 4.0,
  `${CHICKEN3D.interactReach}/${CHICKEN3D.prowlRadius}/${CHICKEN3D.coopRadius}/${CHICKEN3D.followSpeed}/${CHICKEN3D.wanderSpeed}/${CHICKEN3D.fleeSpeed}`);
check('CHICKEN3D.stuckRescueDist 12 / stuckRescueSec 5 (chicken rescue when walled in)',
  CHICKEN3D.stuckRescueDist === 12 && CHICKEN3D.stuckRescueSec === 5,
  `${CHICKEN3D.stuckRescueDist}/${CHICKEN3D.stuckRescueSec}`);
check('CHICKEN3D.fleeRadius 8 / fleePlayerRadius 3 / zombieBiteDmg 10 / zombieBiteCd 1.1',
  CHICKEN3D.fleeRadius === 8 && CHICKEN3D.fleePlayerRadius === 3 && CHICKEN3D.zombieBiteDmg === 10 && approx(CHICKEN3D.zombieBiteCd, 1.1),
  `${CHICKEN3D.fleeRadius}/${CHICKEN3D.fleePlayerRadius}/${CHICKEN3D.zombieBiteDmg}/${CHICKEN3D.zombieBiteCd}`);
check('CHICKEN3D.adultAgeDays 20 / oldAgeDays 400 / layChance 0.9 / coopEggCap 6 / coopCapacity 6 / hatchChance 0.15',
  CHICKEN3D.adultAgeDays === 20 && CHICKEN3D.oldAgeDays === 400 && approx(CHICKEN3D.layChance, 0.9)
  && CHICKEN3D.coopEggCap === 6 && CHICKEN3D.coopCapacity === 6 && approx(CHICKEN3D.hatchChance, 0.15),
  `${CHICKEN3D.adultAgeDays}/${CHICKEN3D.oldAgeDays}/${CHICKEN3D.layChance}/${CHICKEN3D.coopEggCap}/${CHICKEN3D.coopCapacity}/${CHICKEN3D.hatchChance}`);
check('CHICKEN3D.feederCapKg 10 / feedKgPerRice 1 / waterPerBottle 50 / troughCap 100',
  CHICKEN3D.feederCapKg === 10 && CHICKEN3D.feedKgPerRice === 1 && CHICKEN3D.waterPerBottle === 50 && CHICKEN3D.troughCap === 100,
  `${CHICKEN3D.feederCapKg}/${CHICKEN3D.feedKgPerRice}/${CHICKEN3D.waterPerBottle}/${CHICKEN3D.troughCap}`);
check('CHICKEN3D.sickCleanliness 30 / sickChancePerHour 0.1 / cureHours 12 / starveDeathHours 24',
  CHICKEN3D.sickCleanliness === 30 && approx(CHICKEN3D.sickChancePerHour, 0.1) && CHICKEN3D.cureHours === 12 && CHICKEN3D.starveDeathHours === 24,
  `${CHICKEN3D.sickCleanliness}/${CHICKEN3D.sickChancePerHour}/${CHICKEN3D.cureHours}/${CHICKEN3D.starveDeathHours}`);
check('CHICKEN3D.craftPlanks 6 / craftNails 6 / minCrafting 2 / craftXp 40 / coopSpacing 3 / coopJoinRadius 8',
  CHICKEN3D.craftPlanks === 6 && CHICKEN3D.craftNails === 6 && CHICKEN3D.minCrafting === 2
  && CHICKEN3D.craftXp === 40 && CHICKEN3D.coopSpacing === 3 && CHICKEN3D.coopJoinRadius === 8,
  `${CHICKEN3D.craftPlanks}/${CHICKEN3D.craftNails}/${CHICKEN3D.minCrafting}/${CHICKEN3D.craftXp}/${CHICKEN3D.coopSpacing}/${CHICKEN3D.coopJoinRadius}`);
check('CHICKEN3D.butcherMeatAdult 2 / butcherMeatChick 1 / feedItemId rice',
  CHICKEN3D.butcherMeatAdult === 2 && CHICKEN3D.butcherMeatChick === 1 && CHICKEN3D.feedItemId === 'rice',
  `${CHICKEN3D.butcherMeatAdult}/${CHICKEN3D.butcherMeatChick}/${CHICKEN3D.feedItemId}`);
check('CHICKEN_NAMES_3D has 8 names', CHICKEN_NAMES_3D.length === 8, String(CHICKEN_NAMES_3D.length));
check('chickenNameForId3D is stable + in the list',
  CHICKEN_NAMES_3D.includes(chickenNameForId3D(3)) && chickenNameForId3D(3) === chickenNameForId3D(3 + 8),
  chickenNameForId3D(3));

// --- tame chance ------------------------------------------------------------
check('tameChance3D: 40/60/80/100% for feeds 1-4, capped at 100%',
  approx(tameChance3D(1), 0.4) && approx(tameChance3D(2), 0.6)
  && approx(tameChance3D(3), 0.8) && approx(tameChance3D(4), 1.0)
  && approx(tameChance3D(9), 1.0),
  `${tameChance3D(1)}/${tameChance3D(2)}/${tameChance3D(3)}/${tameChance3D(4)}`);

// --- feeding / taming ---------------------------------------------------------
{
  const c = newChicken3D(1, 0, 0, 'hoang-cau', rng);
  check('newChicken3D starts wild, hunger 100, thirst 100, hp 10, adult age',
    c.tamed === false && c.hunger === 100 && c.thirst === 100 && c.hp === 10 && c.alive === true
    && c.ageDays >= CHICKEN3D.adultAgeDays && c.coopId === null,
    `${c.tamed}/${c.hunger}/${c.thirst}/${c.hp}/${c.ageDays}`);
  // A roll of 0.0 always tames on the first feed.
  const r1 = feedChicken3D(c, 0.0);
  check('feedChicken3D roll 0.0 tames on 1st feed (chance 0.40)',
    r1.tamed === true && approx(r1.chance, 0.4) && c.tamed === true && c.feeds === 0,
    JSON.stringify(r1));
  check('feedChicken3D on an already-tamed chicken is a no-op tamed result',
    feedChicken3D(c, 0.99).tamed === true, '');
}
{
  // Feed 3 times with 0.99 (40/60/80% all fail), then the 4th feed
  // at 100% must tame even on 0.99. (The `reset` path in
  // feedChicken3D is unreachable through feeding — the 4th feed is
  // always 100% — it only exists so a stale save with feeds=4
  // cannot soft-lock the round.)
  const c = newChicken3D(2, 0, 0, 'hoang-cau', rng);
  c.hunger = 50;
  feedChicken3D(c, 0.99);
  feedChicken3D(c, 0.99);
  const r3 = feedChicken3D(c, 0.99);
  check('feedChicken3D roll 0.99 fails at 80% (3rd feed)',
    r3.tamed === false && approx(r3.chance, 0.8) && c.feeds === 3, JSON.stringify(r3));
  const r4 = feedChicken3D(c, 0.99);
  check('feedChicken3D 4th feed is 100% — tames even on roll 0.99',
    r4.tamed === true && approx(r4.chance, 1.0) && c.tamed === true, JSON.stringify(r4));
  check('feeding restores +30 hunger per feed (50 -> 100 capped over 4 feeds)',
    c.hunger === 100, String(c.hunger));
}
{
  // A mid-round success keeps the right chance (roll 0.7 tames on
  // the 3rd feed at 80%, not on the 2nd at 60%).
  const c = newChicken3D(3, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.99);
  const r2 = feedChicken3D(c, 0.7);
  check('feedChicken3D roll 0.7 fails at 60% (2nd feed)',
    r2.tamed === false && approx(r2.chance, 0.6), JSON.stringify(r2));
  const r3 = feedChicken3D(c, 0.7);
  check('feedChicken3D roll 0.7 tames at 80% (3rd feed)',
    r3.tamed === true && approx(r3.chance, 0.8), JSON.stringify(r3));
}
{
  const c = newChicken3D(4, 0, 0, 'hoang-cau', rng);
  check('feedTamedChicken3D refuses a wild chicken', feedTamedChicken3D(c) === false, '');
  feedChicken3D(c, 0.0);
  c.hunger = 40;
  check('feedTamedChicken3D restores +30 hunger on a tamed chicken',
    feedTamedChicken3D(c) === true && c.hunger === 70, String(c.hunger));
  check('releaseChicken3D flips to wild, hunger 50, coop cleared',
    releaseChicken3D(c) === true && c.tamed === false && c.hunger === CHICKEN3D.hungerAfterRelease && c.coopId === null,
    `${c.tamed}/${c.hunger}/${c.coopId}`);
  check('releaseChicken3D refuses a wild chicken', releaseChicken3D(c) === false, '');
  check('butcherChicken3D refuses a wild chicken (0 meat)',
    butcherChicken3D(c) === 0, '');
}
{
  // Butcher yields: adult 2 meat, chick 1.
  const adult = newChicken3D(5, 0, 0, 'hoang-cau', rng);
  feedChicken3D(adult, 0.0);
  adult.ageDays = 100;
  check('butcherChicken3D adult hen gives 2 raw_meat',
    butcherChicken3D(adult) === 2, '');
  const chick = newChicken3D(6, 0, 0, 'hoang-cau', rng);
  feedChicken3D(chick, 0.0);
  chick.ageDays = 5;
  check('butcherChicken3D chick gives 1 raw_meat',
    butcherChicken3D(chick) === 1, '');
}
{
  // Rice is the only feed; null when none held.
  const count = (inv) => (id) => inv[id] ?? 0;
  check('chickenFeedFood returns rice when held',
    chickenFeedFood(count({ rice: 2 })) === 'rice', '');
  check('chickenFeedFood returns null when no rice',
    chickenFeedFood(count({})) === null, '');
}

// --- coop helpers -----------------------------------------------------------
{
  const coop = newCoop3D(1, 0, 0, 'hoang-cau');
  check('newCoop3D starts clean, empty feeder/trough, 0 eggs',
    coop.feedKg === 0 && coop.water === 0 && coop.cleanliness === 100 && coop.eggs === 0,
    JSON.stringify(coop));
  check('feedCoop3D adds 1 kg per rice, capped at 10 kg',
    feedCoop3D(coop, 3) === 3 && coop.feedKg === 3 && feedCoop3D(coop, 20) === 7 && coop.feedKg === 10,
    String(coop.feedKg));
  check('waterCoop3D adds 50 per bottle, capped at 100',
    waterCoop3D(coop, 50) === 50 && coop.water === 50 && waterCoop3D(coop, 80) === 50 && coop.water === 100,
    String(coop.water));
  coop.cleanliness = 40;
  cleanCoop3D(coop);
  check('cleanCoop3D restores cleanliness to 100', coop.cleanliness === 100, String(coop.cleanliness));
  coop.eggs = 3;
  check('collectEggs3D takes all eggs and empties the coop',
    collectEggs3D(coop) === 3 && coop.eggs === 0, String(coop.eggs));
  check('collectEggs3D on an empty coop returns 0', collectEggs3D(coop) === 0, '');
}
{
  check('canCraftChickenCoop: 6 planks + 6 nails + Crafting 2 is ok',
    canCraftChickenCoop(6, 6, 2).ok === true, '');
  check('canCraftChickenCoop refuses < 6 planks',
    canCraftChickenCoop(5, 6, 2).ok === false && canCraftChickenCoop(5, 6, 2).reason.includes('6 Ván gỗ'), '');
  check('canCraftChickenCoop refuses < 6 nails',
    canCraftChickenCoop(6, 5, 2).ok === false && canCraftChickenCoop(6, 5, 2).reason.includes('6 Đinh'), '');
  check('canCraftChickenCoop refuses Crafting 1',
    canCraftChickenCoop(6, 6, 1).ok === false && canCraftChickenCoop(6, 6, 1).reason.includes('Chế tạo 2'), '');
  check('chickenCoopBlocker is empty when craftable, else the reason',
    chickenCoopBlocker(6, 6, 2) === '' && chickenCoopBlocker(6, 6, 1) !== '', '');
}
{
  // Auto-join: nearest coop in the same zone within 8 m with room.
  const coopA = newCoop3D(1, 5, 0, 'hoang-cau');
  const coopFar = newCoop3D(2, 50, 0, 'hoang-cau');
  const coopOtherZone = newCoop3D(3, 5, 0, 'pho-co');
  const c = newChicken3D(10, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const all = [c];
  check('assignChickenToCoop3D joins the nearest coop in range',
    assignChickenToCoop3D(c, [coopFar, coopOtherZone, coopA], all) === coopA && c.coopId === 1 && c.state === 'coop',
    `coopId=${c.coopId}`);
  const c2 = newChicken3D(11, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c2, 0.0);
  check('assignChickenToCoop3D ignores coops out of range / other zones',
    assignChickenToCoop3D(c2, [coopFar, coopOtherZone], [c2]) === null && c2.coopId === null,
    `coopId=${c2.coopId}`);
  // Full coop (6 chickens) refuses a 7th.
  const full = newCoop3D(4, 1, 0, 'hoang-cau');
  const flock = [];
  for (let i = 0; i < 6; i++) {
    const f = newChicken3D(20 + i, 1, 0, 'hoang-cau', rng);
    feedChicken3D(f, 0.0);
    f.coopId = 4;
    flock.push(f);
  }
  check('coopChickenCount counts the 6 chickens in the coop',
    coopChickenCount(flock, 4) === 6, String(coopChickenCount(flock, 4)));
  const c3 = newChicken3D(30, 1, 0, 'hoang-cau', rng);
  feedChicken3D(c3, 0.0);
  check('assignChickenToCoop3D refuses a full coop',
    assignChickenToCoop3D(c3, [full], [...flock, c3]) === null && c3.coopId === null, '');
  const wild = newChicken3D(31, 1, 0, 'hoang-cau', rng);
  check('assignChickenToCoop3D refuses a wild chicken',
    assignChickenToCoop3D(wild, [full], [wild]) === null, '');
}

// --- hourly: hunger / thirst / laying / sickness / ageing --------------------
const mkHen = (over = {}) => {
  const c = newChicken3D(100, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  c.sex = 'hen';
  c.ageDays = 100;
  c.ageLastDay = 10;
  c.lastLaidDay = 9;
  return Object.assign(c, over);
};
const mkCoop = (over = {}) => Object.assign(newCoop3D(1, 0, 0, 'hoang-cau'), { feedKg: 10, water: 100, cleanliness: 100, eggs: 0 }, over);
{
  // Fed + watered hen in a coop, rand 0.0: lays 1 egg, hunger stays
  // ~100 (eats when below 100), age advances on the day boundary.
  const c = mkHen({ coopId: 1 });
  const coop = mkCoop();
  const ev = tickChickenHourly3D(c, [coop], 10, () => 0.0);
  check('tickChickenHourly3D: fed hen in a coop lays 1 egg (rand 0.0 < 0.9)',
    ev.laid === true && coop.eggs === 1 && c.lastLaidDay === 10 && ev.died === false,
    JSON.stringify(ev));
  const ev2 = tickChickenHourly3D(c, [coop], 10, () => 0.0);
  check('tickChickenHourly3D: same hen lays at most 1 egg/day',
    ev2.laid === false && coop.eggs === 1, JSON.stringify(ev2));
  const ev3 = tickChickenHourly3D(c, [coop], 11, () => 0.99);
  check('tickChickenHourly3D: rand 0.99 >= 0.9 lays nothing (but ages a day)',
    ev3.laid === false && c.ageDays === 101, `laid=${ev3.laid} age=${c.ageDays}`);
}
{
  // No coop → no laying, even on rand 0.0.
  const c = mkHen({ coopId: null });
  const ev = tickChickenHourly3D(c, [], 10, () => 0.0);
  check('tickChickenHourly3D: loose hen (no coop) never lays',
    ev.laid === false, JSON.stringify(ev));
  // Rooster never lays.
  const r = mkHen({ coopId: 1, sex: 'rooster' });
  const coop = mkCoop();
  check('tickChickenHourly3D: rooster never lays',
    tickChickenHourly3D(r, [coop], 10, () => 0.0).laid === false && coop.eggs === 0, '');
  // Chick never lays.
  const chick = mkHen({ coopId: 1, ageDays: 5 });
  check('tickChickenHourly3D: chick (5 days) never lays',
    tickChickenHourly3D(chick, [mkCoop()], 10, () => 0.0).laid === false, '');
  // Old hen never lays.
  const old = mkHen({ coopId: 1, ageDays: 401 });
  check('tickChickenHourly3D: old hen (401 days) never lays',
    tickChickenHourly3D(old, [mkCoop()], 10, () => 0.0).laid === false, '');
  // Hungry hen (26) never lays: eats +8 from the feeder, then
  // decays −4 → 30, not > 30. At 27 it lays (27+8−4 = 31 > 30).
  const hungry = mkHen({ coopId: 1, hunger: 26 });
  check('tickChickenHourly3D: hen at hunger 26 never lays (26+8−4 = 30, needs > 30)',
    tickChickenHourly3D(hungry, [mkCoop()], 10, () => 0.0).laid === false, '');
  const fed = mkHen({ coopId: 1, hunger: 27 });
  check('tickChickenHourly3D: hen at hunger 27 lays (27+8−4 = 31 > 30, rand 0.0)',
    tickChickenHourly3D(fed, [mkCoop()], 10, () => 0.0).laid === true, '');
  // Sick hen never lays.
  const sick = mkHen({ coopId: 1, sick: true });
  check('tickChickenHourly3D: sick hen never lays',
    tickChickenHourly3D(sick, [mkCoop()], 10, () => 0.0).laid === false, '');
  // Full coop (6 eggs) never lays more.
  const full = mkHen({ coopId: 1 });
  const fullCoop = mkCoop({ eggs: 6 });
  check('tickChickenHourly3D: full coop (6 eggs) takes no more eggs',
    tickChickenHourly3D(full, [fullCoop], 10, () => 0.0).laid === false && fullCoop.eggs === 6, '');
}
{
  // Hunger/thirst decay: no coop → −4 hunger, −5 thirst per hour.
  const c = mkHen({ coopId: null, hunger: 100, thirst: 100 });
  const ev = tickChickenHourly3D(c, [], 10, () => 0.5);
  check('tickChickenHourly3D: loose hen loses 4 hunger + 5 thirst/hour',
    ev.died === false && c.hunger === 96 && c.thirst === 95, `${c.hunger}/${c.thirst}`);
  // Eating from the feeder: hunger 90 + feeder 10 kg → eats 0.05 kg,
  // +8 hunger, then −4 decay → 94.
  const fed = mkHen({ coopId: 1, hunger: 90, thirst: 100 });
  const coop = mkCoop({ feedKg: 10, water: 100 });
  tickChickenHourly3D(fed, [coop], 10, () => 0.5);
  check('tickChickenHourly3D: hen eats 0.05 kg from the feeder (+8 hunger, −4 decay → 94)',
    fed.hunger === 94 && approx(coop.feedKg, 9.95), `${fed.hunger}/${coop.feedKg}`);
  // Drinking from the trough: thirst 90 → drinks 2 water, +15,
  // then −5 decay → 95 (capped at 100 before the decay).
  const thirsty = mkHen({ coopId: 1, hunger: 100, thirst: 90 });
  const coop2 = mkCoop({ feedKg: 10, water: 100 });
  tickChickenHourly3D(thirsty, [coop2], 10, () => 0.5);
  check('tickChickenHourly3D: hen drinks 2 water from the trough (+15 thirst, −5 decay → 95)',
    thirsty.thirst === 95 && coop2.water === 98, `${thirsty.thirst}/${coop2.water}`);
  // Empty feeder/trough: no eating/drinking, plain decay.
  const starving = mkHen({ coopId: 1, hunger: 90, thirst: 90 });
  const empty = mkCoop({ feedKg: 0, water: 0 });
  tickChickenHourly3D(starving, [empty], 10, () => 0.5);
  check('tickChickenHourly3D: empty feeder/trough → plain decay (86/85)',
    starving.hunger === 86 && starving.thirst === 85, `${starving.hunger}/${starving.thirst}`);
  // Wild chickens never starve.
  const wild = newChicken3D(101, 0, 0, 'hoang-cau', rng);
  check('tickChickenHourly3D never starves a wild chicken',
    tickChickenHourly3D(wild, [], 10, () => 0.5).died === false && wild.hunger === 100, '');
}
{
  // Neglect: hunger 0 for 24h → dies (thirst 100 is topped up so
  // only hunger drives the counter).
  const c = mkHen({ coopId: null, hunger: 0, thirst: 100 });
  let diedAt = -1;
  for (let h = 1; h <= 25; h++) {
    // Keep thirst up so the counter is purely hunger-driven.
    c.thirst = 100;
    const ev = tickChickenHourly3D(c, [], 10, () => 0.5);
    if (ev.died) { diedAt = h; break; }
  }
  check('tickChickenHourly3D: hunger 0 for 24h kills the chicken',
    diedAt === 24 && c.alive === false, `diedAt=${diedAt}`);
  // Eating again resets the starve counter.
  const c2 = mkHen({ coopId: null, hunger: 0, thirst: 100 });
  for (let h = 0; h < 10; h++) tickChickenHourly3D(c2, [], 10, () => 0.5);
  check('tickChickenHourly3D: 10h at hunger 0 builds starveHours 10',
    c2.starveHours === 10 && c2.alive === true, String(c2.starveHours));
  c2.hunger = 50;
  tickChickenHourly3D(c2, [], 10, () => 0.5);
  check('tickChickenHourly3D: feeding again resets starveHours to 0',
    c2.starveHours === 0, String(c2.starveHours));
}
{
  // Sickness: dirty coop (cleanliness 20) + rand 0.05 < 0.1 → sick.
  const c = mkHen({ coopId: 1 });
  const dirty = mkCoop({ cleanliness: 20 });
  const ev = tickChickenHourly3D(c, [dirty], 10, () => 0.05);
  check('tickChickenHourly3D: dirty coop (20) + rand 0.05 → chicken gets sick',
    ev.gotSick === true && c.sick === true, JSON.stringify(ev));
  // Clean coop never makes a chicken sick, even on rand 0.0.
  const c2 = mkHen({ coopId: 1 });
  const clean = mkCoop({ cleanliness: 100 });
  check('tickChickenHourly3D: clean coop never makes a chicken sick',
    tickChickenHourly3D(c2, [clean], 10, () => 0.0).gotSick === false && c2.sick === false, '');
  // Recovery: sick hen, clean coop (≥ 60) + fed (> 50) for 12h → cured.
  const c3 = mkHen({ coopId: 1, sick: true, sickHours: 0, hunger: 100 });
  const clean2 = mkCoop({ cleanliness: 100, feedKg: 10, water: 100 });
  let curedAt = -1;
  for (let h = 1; h <= 13; h++) {
    const e = tickChickenHourly3D(c3, [clean2], 10, () => 0.5);
    if (e.cured) { curedAt = h; break; }
  }
  check('tickChickenHourly3D: sick hen recovers after 12h clean + fed',
    curedAt === 12 && c3.sick === false, `curedAt=${curedAt}`);
  // Dirty coop stalls recovery (sickHours resets).
  const c4 = mkHen({ coopId: 1, sick: true, sickHours: 11, hunger: 100 });
  const dirty2 = mkCoop({ cleanliness: 20 });
  tickChickenHourly3D(c4, [dirty2], 10, () => 0.5);
  check('tickChickenHourly3D: dirty coop resets the recovery counter',
    c4.sick === true && c4.sickHours === 0, `${c4.sick}/${c4.sickHours}`);
  // Sick chickens starve 1.5x faster: 100 hunger, sick, no coop → 94.
  const c5 = mkHen({ coopId: null, sick: true, hunger: 100 });
  tickChickenHourly3D(c5, [], 10, () => 0.5);
  check('tickChickenHourly3D: sick chicken loses 6 hunger/hour (4 x 1.5)',
    c5.hunger === 94, String(c5.hunger));
}
{
  // Coop dirt: 3 chickens in a coop → −3 cleanliness/hour.
  const coop = mkCoop({ cleanliness: 100 });
  const flock = [];
  for (let i = 0; i < 3; i++) {
    const f = mkHen({ coopId: 1 });
    flock.push(f);
  }
  tickCoopHourly3D(coop, flock);
  check('tickCoopHourly3D: 3 chickens soil the coop −3/hour (100 → 97)',
    coop.cleanliness === 97, String(coop.cleanliness));
  tickCoopHourly3D(coop, []);
  check('tickCoopHourly3D: empty coop stays clean',
    coop.cleanliness === 97, String(coop.cleanliness));
}
{
  // Breeding: rooster + hen in a coop, rand 0.0 → 1 chick hatches.
  const coop = newCoop3D(1, 0, 0, 'hoang-cau');
  const rooster = mkHen({ coopId: 1, sex: 'rooster' });
  const hen = mkHen({ coopId: 1, sex: 'hen' });
  const chick = tryHatchChick3D(coop, [rooster, hen], 10, 99, () => 0.0);
  check('tryHatchChick3D: rooster + hen + rand 0.0 hatches a chick (id 99, age 0, tamed, in coop)',
    chick !== null && chick.id === 99 && chick.ageDays === 0 && chick.tamed === true && chick.coopId === 1,
    chick ? JSON.stringify({ id: chick.id, age: chick.ageDays, tamed: chick.tamed, coop: chick.coopId }) : 'null');
  check('tryHatchChick3D: rand 0.99 >= 0.15 hatches nothing',
    tryHatchChick3D(coop, [rooster, hen], 10, 100, () => 0.99) === null, '');
  check('tryHatchChick3D: no rooster → no chick',
    tryHatchChick3D(coop, [hen], 10, 100, () => 0.0) === null, '');
  check('tryHatchChick3D: no hen → no chick',
    tryHatchChick3D(coop, [rooster], 10, 100, () => 0.0) === null, '');
  // Full coop (6 chickens) → no chick.
  const flock = [];
  for (let i = 0; i < 6; i++) flock.push(mkHen({ coopId: 1, sex: i === 0 ? 'rooster' : 'hen' }));
  check('tryHatchChick3D: full coop (6) hatches nothing',
    tryHatchChick3D(coop, flock, 10, 100, () => 0.0) === null, '');
}

// --- the step ---------------------------------------------------------------------
{
  // Tamed chicken without a coop follows: 20 m away, 1 s at 3.0 m/s
  // closes ~3 m toward the prowl slot (4 m orbit — the slot sits
  // within 4 m of the player, so the chicken ends ~17 m away).
  const c = newChicken3D(7, 20, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const before = Math.hypot(c.x - 0, c.z - 0);
  const ev = tickChicken3D(c, 1, tickCtx());
  const after = Math.hypot(c.x - 0, c.z - 0);
  check('tickChicken3D tamed chicken walks toward the player (20m -> ~17m in 1s)',
    ev.cluck === false && ev.died === false && after < before && Math.abs(after - 17) < 1.5,
    `${before.toFixed(1)} -> ${after.toFixed(1)}`);
  check('tickChicken3D tamed chicken without coop has state follow', c.state === 'follow', c.state);
}
{
  // Tamed chicken with a coop wanders around it (state coop, stays
  // within ~6 m after 5 s).
  const c = newChicken3D(8, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  c.coopId = 1;
  const coop = { x: 0, z: 0 };
  for (let i = 0; i < 5; i++) tickChicken3D(c, 1, tickCtx({ coopFor: () => coop }));
  check('tickChicken3D tamed chicken with a coop stays near it (state coop, < 7m)',
    c.state === 'coop' && Math.hypot(c.x - coop.x, c.z - coop.z) < 7,
    `${c.state} ${Math.hypot(c.x - coop.x, c.z - coop.z).toFixed(1)}m`);
}
{
  // Stuck rescue: tamed chicken walled in (blocked everywhere except
  // near the player) 20 m away makes no progress for 5 s, then
  // teleports to a walkable spot next to the player.
  const c = newChicken3D(11, 20, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const walledIn = (x, z) => Math.hypot(x, z) > 5;
  for (let i = 0; i < 5; i++) tickChicken3D(c, 1, tickCtx({ isBlocked: walledIn }));
  check('tickChicken3D stuck chicken does NOT teleport before 5s without progress',
    Math.hypot(c.x, c.z) > 19, `${Math.hypot(c.x, c.z).toFixed(1)}m`);
  tickChicken3D(c, 1, tickCtx({ isBlocked: walledIn }));
  check('tickChicken3D stuck chicken teleports next to the player after 5s without progress',
    Math.hypot(c.x, c.z) < 8, `${Math.hypot(c.x, c.z).toFixed(1)}m`);
}
{
  // Cluck: zombie at 10 m (inside 20 m) + rand 0.1 < 0.25 clucks once,
  // then cooldown. Rand 0.5 fails the roll (but still sets the cd).
  const c = newChicken3D(9, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const zb = [{ x: 10, z: 0, alive: true, scale: 1 }];
  const ev1 = tickChicken3D(c, 0.1, tickCtx({ zombies: zb, rand: () => 0.1 }));
  check('tickChicken3D tamed chicken clucks at a zombie 10m away (rand 0.1 < 0.25)',
    ev1.cluck === true && approx(c.cluckCd, CHICKEN3D.cluckCooldownSec), `cluck=${ev1.cluck} cd=${c.cluckCd}`);
  const ev2 = tickChicken3D(c, 0.1, tickCtx({ zombies: zb, rand: () => 0.1 }));
  check('tickChicken3D cluck cooldown blocks a 2nd cluck right away', ev2.cluck === false, '');
  const c2 = newChicken3D(12, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c2, 0.0);
  check('tickChicken3D rand 0.5 >= 0.25 does not cluck (but sets the 120s cooldown)',
    tickChicken3D(c2, 0.1, tickCtx({ zombies: zb, rand: () => 0.5 })).cluck === false && approx(c2.cluckCd, 120),
    `cd=${c2.cluckCd}`);
  const far = [{ x: 25, z: 0, alive: true, scale: 1 }];
  const c3 = newChicken3D(13, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c3, 0.0);
  check('tickChicken3D no cluck for a zombie 25m away (outside 20m)',
    tickChicken3D(c3, 0.1, tickCtx({ zombies: far, rand: () => 0.1 })).cluck === false, '');
  const wild = newChicken3D(14, 0, 0, 'hoang-cau', rng);
  const zbNear = [{ x: 5, z: 0, alive: true, scale: 1 }];
  const evW = tickChicken3D(wild, 0.1, tickCtx({ zombies: zbNear, rand: () => 0.1 }));
  check('tickChicken3D a WILD chicken never clucks (it flees instead)',
    evW.cluck === false && wild.state === 'flee', `${evW.cluck}/${wild.state}`);
  check('tickChicken3D dead zombies do not trigger a cluck',
    tickChicken3D(c3, 0.1, tickCtx({ zombies: [{ x: 5, z: 0, alive: false, scale: 1 }], rand: () => 0.1 })).cluck === false, '');
  const edge = newChicken3D(15, 0, 0, 'hoang-cau', rng);
  feedChicken3D(edge, 0.0);
  check('tickChicken3D zombie exactly at 20m still clucks (inclusive boundary)',
    tickChicken3D(edge, 0.1, tickCtx({ zombies: [{ x: 20, z: 0, alive: true, scale: 1 }], rand: () => 0.1 })).cluck === true, '');
}
{
  // Bite: zombie at 0.5 m deals 10 dmg / 1.1 s; 1 bite kills a 10 HP
  // chicken. The chicken is boxed in (isBlocked always true) so it
  // cannot walk out of bite range mid-test.
  const c = newChicken3D(16, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const zb = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  const ctx = tickCtx({ zombies: zb, isBlocked: () => true });
  c.hurtCd = 0;
  const ev = tickChicken3D(c, 0.1, ctx);
  check('tickChicken3D zombie bites kill a 10 HP chicken on the 1st bite (10 dmg)',
    ev.died === true && c.alive === false && c.hp === 0, `died=${ev.died} hp=${c.hp}`);
  check('tickChicken3D a dead chicken stops stepping', tickChicken3D(c, 1, ctx).died === false && tickChicken3D(c, 1, ctx).cluck === false, '');
}
{
  // Wild flee: player within 3 m → flee away from the player.
  const c = newChicken3D(17, 0, 0, 'hoang-cau', rng);
  tickChicken3D(c, 1, tickCtx({ px: 2, pz: 0 }));
  check('tickChicken3D wild chicken flees a player 2m away (state flee, moves away)',
    c.state === 'flee' && c.x < 0, `${c.state} x=${c.x.toFixed(1)}`);
  // Wild wander: no zombie nearby, player far → keeps wandering.
  const c2 = newChicken3D(18, 0, 0, 'hoang-cau', rng);
  const x0 = c2.x, z0 = c2.z;
  tickChicken3D(c2, 5, tickCtx({ px: 100, pz: 100 }));
  check('tickChicken3D wild chicken wanders when calm',
    c2.state === 'wander' && (Math.hypot(c2.x - x0, c2.z - z0) > 0.5), `${c2.state} moved=${Math.hypot(c2.x - x0, c2.z - z0).toFixed(1)}`);
}
// --- nearest zombie via index (O2a) ----------------------------------------
// Same cluck / flee / bite as the full scan, but only candidates in
// the chicken's cells are measured: 1-3 chickens x up to 250 zombies
// ~= 250-750 hypot per frame before, a handful of candidates after.
// The query radius is CHICKEN3D.cluckRadius (20 m) — the largest
// radius at which nearZ is ever used (cluck 20 / flee 8 / bite
// ~1.2 m), so a nearest zombie outside 20 m fails all three
// branches exactly as before, whether nearZ is set (scan) or null
// (index).
/** Live-only index from a zombies array (same rule as S3: only live zombies are inserted). */
function indexOfZombies(zs) {
  const idx = createSpatialIndex(25);
  zs.forEach((z, i) => { if (z.alive !== false) idx.insert(i, z.x, z.z); });
  return idx;
}
{
  const c = newChicken3D(30, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const zb = [{ x: 5, z: 0, alive: true, scale: 1 }];
  check('tickChicken3D+index: tamed chicken clucks at a zombie 5m away',
    tickChicken3D(c, 0.1, tickCtx({ zombies: zb, zombieIndex: indexOfZombies(zb), rand: () => 0.1 })).cluck === true, '');
  const edge = [{ x: 20, z: 0, alive: true, scale: 1 }];
  const cEdge = newChicken3D(31, 0, 0, 'hoang-cau', rng);
  feedChicken3D(cEdge, 0.0);
  check('tickChicken3D+index: zombie exactly at 20m still clucks (inclusive boundary)',
    tickChicken3D(cEdge, 0.1, tickCtx({ zombies: edge, zombieIndex: indexOfZombies(edge), rand: () => 0.1 })).cluck === true, '');
  const far = [{ x: 25, z: 0, alive: true, scale: 1 }];
  const cFar = newChicken3D(32, 0, 0, 'hoang-cau', rng);
  feedChicken3D(cFar, 0.0);
  check('tickChicken3D+index: no cluck for a zombie 25m away (outside the 20m query)',
    tickChicken3D(cFar, 0.1, tickCtx({ zombies: far, zombieIndex: indexOfZombies(far), rand: () => 0.1 })).cluck === false, '');
  const dead = [{ x: 3, z: 0, alive: false, scale: 1 }];
  const cDead = newChicken3D(33, 0, 0, 'hoang-cau', rng);
  feedChicken3D(cDead, 0.0);
  check('tickChicken3D+index: dead zombie at 3m does not trigger a cluck',
    tickChicken3D(cDead, 0.1, tickCtx({ zombies: dead, zombieIndex: indexOfZombies(dead), rand: () => 0.1 })).cluck === false, '');
  check('tickChicken3D+index: stale dead entry in the index does not cluck (alive guard)',
    (() => {
      const stale = createSpatialIndex(25);
      stale.insert(0, 3, 0);
      const cStale = newChicken3D(34, 0, 0, 'hoang-cau', rng);
      feedChicken3D(cStale, 0.0);
      return tickChicken3D(cStale, 0.1, tickCtx({ zombies: [{ x: 3, z: 0, alive: false, scale: 1 }], zombieIndex: stale, rand: () => 0.1 })).cluck === false;
    })(), '');
}
{
  // Wild chicken flees a 5 m zombie through the index path, but NOT a
  // 12 m one (inside the 20 m query, outside the 8 m flee radius).
  const wClose = newChicken3D(35, 0, 0, 'hoang-cau', rng);
  const zbClose = [{ x: 5, z: 0, alive: true, scale: 1 }];
  tickChicken3D(wClose, 0.1, tickCtx({ px: 100, pz: 100, zombies: zbClose, zombieIndex: indexOfZombies(zbClose) }));
  check('tickChicken3D+index: wild chicken flees a zombie 5m away', wClose.state === 'flee', wClose.state);
  const wMid = newChicken3D(36, 0, 0, 'hoang-cau', rng);
  const zbMid = [{ x: 12, z: 0, alive: true, scale: 1 }];
  tickChicken3D(wMid, 0.1, tickCtx({ px: 100, pz: 100, zombies: zbMid, zombieIndex: indexOfZombies(zbMid) }));
  check('tickChicken3D+index: wild chicken does NOT flee a zombie 12m away (outside flee 8m)', wMid.state === 'wander', wMid.state);
}
{
  // Bite through the index path: zombie at 0.5 m deals 10 dmg.
  const c = newChicken3D(37, 0, 0, 'hoang-cau', rng);
  feedChicken3D(c, 0.0);
  const zb = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  c.hurtCd = 0;
  const ev = tickChicken3D(c, 0.1, tickCtx({ zombies: zb, zombieIndex: indexOfZombies(zb), isBlocked: () => true }));
  check('tickChicken3D+index: zombie bite kills a 10 HP chicken (1 bite)',
    ev.died === true && c.hp === 0 && c.alive === false, `hp=${c.hp}`);
}
{
  // Randomised agreement: 12 chickens (tamed + wild) x 250 zombies
  // (seeded) — one tick through the index must match the full scan
  // exactly (events + full chicken snapshot).
  const rnd2 = (() => { let s = 777; return () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648; })();
  const bigZs = [];
  for (let i = 0; i < 250; i++) {
    bigZs.push({ x: (rnd2() * 2 - 1) * 200, z: (rnd2() * 2 - 1) * 200, alive: rnd2() > 0.1, scale: 1 });
  }
  const bigIdx = indexOfZombies(bigZs);
  const snap = (c) => JSON.stringify({ x: c.x, z: c.z, state: c.state, tx: c.tx, tz: c.tz, retarget: c.retarget, cluckCd: c.cluckCd, hurtCd: c.hurtCd, hp: c.hp, alive: c.alive, prowlAng: c.prowlAng, vx: c.vx, vz: c.vz });
  let agree = true;
  let firstBad = '';
  for (let i = 0; i < 12; i++) {
    const base = newChicken3D(40 + i, (rnd2() * 2 - 1) * 150, (rnd2() * 2 - 1) * 150, 'hoang-cau', rnd2);
    if (i % 2 === 0) feedChicken3D(base, 0.0);
    if (i % 3 === 0) { base.coopId = 1; base.state = 'coop'; }
    const a = JSON.parse(JSON.stringify(base));
    const b = JSON.parse(JSON.stringify(base));
    const coop = { x: 0, z: 0 };
    const ctxA = tickCtx({ zombies: bigZs, zombieIndex: bigIdx, coopFor: () => coop });
    const ctxB = tickCtx({ zombies: bigZs, coopFor: () => coop });
    const evA = tickChicken3D(a, 0.1, ctxA);
    const evB = tickChicken3D(b, 0.1, ctxB);
    if (JSON.stringify(evA) !== JSON.stringify(evB) || snap(a) !== snap(b)) {
      agree = false;
      firstBad = `chicken#${i} tamed=${base.tamed} ev ${JSON.stringify(evA)} vs ${JSON.stringify(evB)} snap ${snap(a)} vs ${snap(b)}`;
      break;
    }
  }
  check('tickChicken3D+index: agrees with the full scan for 12 chickens x 250 zombies (seeded)', agree, firstBad);
  // No index at all still works (fallback scan) — the ctx field is optional.
  const cNoIdx = newChicken3D(52, 0, 0, 'hoang-cau', rng);
  feedChicken3D(cNoIdx, 0.0);
  check('tickChicken3D without zombieIndex still clucks (fallback scan kept)',
    tickChicken3D(cNoIdx, 0.1, tickCtx({ zombies: [{ x: 5, z: 0, alive: true, scale: 1 }], rand: () => 0.1 })).cluck === true, '');
}

// --- store / save -------------------------------------------------------------------
{
  const a = newChicken3D(20, 10, 10, 'hoang-cau', rng);
  const b = newChicken3D(21, 30, 30, 'pho-co', rng);
  feedChicken3D(a, 0.0);
  const store = [a, b];
  check('chickensForZone filters by zone', chickensForZone(store, 'pho-co').length === 1 && chickensForZone(store, 'pho-co')[0].id === 21, '');
  check('wildChickenCountForZone counts only live wild chickens in the zone',
    wildChickenCountForZone(store, 'hoang-cau') === 0 && wildChickenCountForZone(store, 'pho-co') === 1, '');
  const merged = mergeChickenSave([], [
    { id: 30, x: 5, z: 5, zone: 'hoang-cau', tamed: true, hunger: 80, hp: 8, sex: 'hen', ageDays: 120 },
    { id: 31, x: 5.2, z: 5.1, zone: 'hoang-cau' },
    { id: 32, x: 99, z: 99, zone: 'hoang-cau', alive: false },
    { x: NaN, z: 1 },
    null,
  ], 'hoang-cau');
  check('mergeChickenSave keeps the valid chicken, drops dup <0.6m + dead + malformed',
    merged.length === 1 && merged[0].id === 30, `len=${merged.length}`);
  check('mergeChickenSave keeps the tamed hen state (hunger 80, hp 8, hen, 120 days, follow)',
    merged[0].tamed === true && merged[0].hunger === 80 && merged[0].hp === 8 && merged[0].sex === 'hen'
    && merged[0].ageDays === 120 && merged[0].state === 'follow',
    JSON.stringify(merged[0]));
  check('mergeChickenSave non-array returns the store unchanged',
    mergeChickenSave(store, undefined, 'hoang-cau') === store, '');
  const coops = mergeCoopSave([], [
    { id: 1, x: 5, z: 5, zone: 'hoang-cau', feedKg: 4, water: 60, cleanliness: 80, eggs: 2 },
    { id: 2, x: 5.2, z: 5.1, zone: 'hoang-cau' },
    { x: NaN, z: 1 },
    null,
  ], 'hoang-cau');
  check('mergeCoopSave keeps the valid coop, drops dup <0.6m + malformed',
    coops.length === 1 && coops[0].id === 1, `len=${coops.length}`);
  check('mergeCoopSave keeps the coop state (feed 4, water 60, clean 80, eggs 2)',
    coops[0].feedKg === 4 && coops[0].water === 60 && coops[0].cleanliness === 80 && coops[0].eggs === 2,
    JSON.stringify(coops[0]));
  check('mergeCoopSave clamps out-of-range values (feed 99 → 10, eggs 99 → 6)',
    (() => {
      const m = mergeCoopSave([], [{ id: 9, x: 1, z: 1, zone: 'hoang-cau', feedKg: 99, water: -5, cleanliness: 150, eggs: 99 }], 'hoang-cau');
      return m.length === 1 && m[0].feedKg === 10 && m[0].water === 0 && m[0].cleanliness === 100 && m[0].eggs === 6;
    })(), '');
  check('mergeCoopSave non-array returns the store unchanged',
    mergeCoopSave([], undefined, 'hoang-cau').length === 0, '');
}

// --- static wiring --------------------------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim3dSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: tickChickens sống ở đây
const chicken3dSrc = readFileSync('src/renderer3d/chicken3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const sfx3d = readFileSync('src/renderer3d/sfx3d.ts', 'utf8');
const cooking3dSrc = readFileSync('src/renderer3d/cooking3d.ts', 'utf8');
const trader3dSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
const market3dSrc = readFileSync('src/renderer3d/market3d.ts', 'utf8');
const barter3dSrc = readFileSync('src/renderer3d/barter3d.ts', 'utf8');
const dog3dSrc = readFileSync('src/renderer3d/dog3d.ts', 'utf8');
const cat3dSrc = readFileSync('src/renderer3d/cat3d.ts', 'utf8');
const world3dSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const rainbarrel3dSrc = readFileSync('src/renderer3d/rainbarrel3d.ts', 'utf8');
const fire3dSrc = readFileSync('src/renderer3d/fire3d.ts', 'utf8');
check('main3d imports chicken3d (CHICKEN3D + registerChickenSave); worldSim imports tickChicken3D (S10d)',
  main3d.includes("from './chicken3d'") && main3d.includes('CHICKEN3D') && main3d.includes('registerChickenSave')
  && worldSim3dSrc.includes('tickChicken3D'), '');
{
  const callAt = worldSim3dSrc.indexOf('tickChicken3D(c, dt, {');
  const callSlice = callAt >= 0 ? worldSim3dSrc.slice(callAt, callAt + 300) : '';
  check('O2a: worldSim tickChickens passes zombieIndex to tickChicken3D (S10d)',
    callSlice.includes('zombieIndex,'), callSlice.slice(0, 120));
}
check('O2a: chicken3d queries the zombie index (cluckRadius) + keeps the fallback scan',
  chicken3dSrc.includes('ctx.zombieIndex.queryRadius(chicken.x, chicken.z, CHICKEN3D.cluckRadius, nearScratch)')
  && chicken3dSrc.includes('zombieIndex?: SpatialIndex | null')
  && chicken3dSrc.includes("import type { SpatialIndex } from './spatial3d'"), '');
check('main3d imports playCluck from sfx3d', main3d.includes('playCluck'), '');
check('sfx3d defines playCluck', sfx3d.includes('export function playCluck'), '');
{
  // S6b: npc/dog/cat/chicken entries moved to their modules — order is
  // by boot registration in registerAllInteracts now, not by comment text.
  const regStart = main3d.indexOf('function registerAllInteracts');
  const regEnd = main3d.indexOf('registerAllInteracts();', regStart);
  const reg = regStart >= 0 && regEnd > regStart ? main3d.slice(regStart, regEnd) : '';
  const dogIdx = reg.indexOf('registerDogInteracts();');
  const catIdx = reg.indexOf('registerCatInteracts();');
  const chickenIdx = reg.indexOf('registerChickenInteracts();');
  const bunkerIdx = reg.indexOf('registerBunkerInteracts();');
  check('[E] handler order: DOG -> CAT -> CHICKEN -> bunker',
    dogIdx > 0 && catIdx > dogIdx && chickenIdx > catIdx && bunkerIdx > chickenIdx, `${dogIdx}/${catIdx}/${chickenIdx}/${bunkerIdx}`);
}
const regPairs = [
  ...main3d.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...chicken3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...cat3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...dog3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...barter3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...world3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...rainbarrel3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
  ...fire3dSrc.matchAll(/id: '([a-z-]+)', priority: (\d+)/g),
].map((m) => [m[1], Number(m[2])]);
const pri = (id) => regPairs.find(([i]) => i === id)?.[1] ?? -1;
check('registry: chicken entry sits between cat (16) and bunker (20)',
  pri('cat') === 16 && pri('chicken') === 17 && pri('bunker') === 20, `cat/chicken/bunker = ${pri('cat')}/${pri('chicken')}/${pri('bunker')}`);
check('registry: chicken-coop entry sits between rain-barrel (85) and fire-douse (87)',
  pri('rain-barrel') === 85 && pri('chicken-coop') === 86 && pri('fire-douse') === 87,
  `barrel/coop/douse = ${pri('rain-barrel')}/${pri('chicken-coop')}/${pri('fire-douse')}`);
check('registry: chicken entry act calls tryChickenInteract3D',
  /id: 'chicken', priority: 17, group: 'companion', radius: CHICKEN3D\.interactReach/.test(chicken3dSrc) && chicken3dSrc.includes('act: (_t, ctx) => { tryChickenInteract3D(ctx); }'), '');
check('registry: chicken-coop entry act calls tryCoopInteract3D',
  /id: 'chicken-coop', priority: 86, group: 'placed', radius: CHICKEN3D\.interactReach/.test(chicken3dSrc) && chicken3dSrc.includes('act: (_t, ctx) => { tryCoopInteract3D(ctx); }'), '');
check('registry: chicken entry prompt renders tamed + wild (feed rice to tame)',
  chicken3dSrc.includes('Gạo') && chicken3dSrc.includes('để thuần hóa') && /id: 'chicken', priority: 17/.test(chicken3dSrc), '');
check('S6b: chicken entries live in chicken3d.ts (registerChickenInteracts), called at boot in main3d.ts',
  chicken3dSrc.includes('export function registerChickenInteracts()') &&
  chicken3dSrc.includes("id: 'chicken', priority: 17") &&
  chicken3dSrc.includes("id: 'chicken-coop', priority: 86") &&
  main3d.includes('registerChickenInteracts();') &&
  !main3d.includes('function tryChickenInteract('), '');
// --- S6b: tryChickenInteract3D + tryCoopInteract3D with mock hosts -------------
// The moved [E] actions run in node against a fake world: inventory map,
// one wild chicken / one coop, toast sink. No browser, no main3d.
{
  const makeWorld = (over = {}) => {
    const inv = new Map([['rice', 3]]);
    const toasts = [];
    const state = { opened: null, xp: 0, chimed: 0 };
    const chicken = newChicken3D(1, 1, 0, 'hoang-cau', () => 0.5);
    const host = {
      nearestChicken: (_x, _z) => ('chicken' in over ? over.chicken : chicken),
      feed: (c, _food) => feedChicken3D(c, over.roll ?? 0.01),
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
      chicken: host,
    };
    return { inv, toasts, chicken, host, ctx, state };
  };
  // Wild chicken + rice + lucky roll (0.01 < 40%): tamed, rice spent, +25 XP.
  const w1 = makeWorld();
  check('S6b tryChickenInteract3D: feeds a wild chicken rice and tames it on a lucky roll',
    tryChickenInteract3D(w1.ctx) === true && w1.chicken.tamed === true &&
    (w1.inv.get('rice') ?? 0) === 2 && w1.state.xp === 25 && w1.state.chimed === 1 &&
    w1.toasts.some((m) => m.includes('Đã thuần hóa')), '');
  // Wild chicken + rice + unlucky roll (0.99): fed once, not tamed yet.
  const w2 = makeWorld({ roll: 0.99 });
  check('S6b tryChickenInteract3D: unlucky feed leaves the chicken wild (feeds 1)',
    tryChickenInteract3D(w2.ctx) === true && w2.chicken.tamed === false && w2.chicken.feeds === 1 &&
    w2.toasts.some((m) => m.includes('nhưng chưa theo')), '');
  // Wild chicken, no food: hint toast, nothing spent.
  const w3 = makeWorld();
  w3.inv.set('rice', 0);
  check('S6b tryChickenInteract3D: wild chicken without food -> hint toast, no feed',
    tryChickenInteract3D(w3.ctx) === true && w3.chicken.tamed === false && w3.chicken.feeds === 0 &&
    w3.toasts.some((m) => m.includes('cần Gạo')), '');
  // Tamed chicken: opens the chicken modal.
  const w4 = makeWorld();
  w4.chicken.tamed = true;
  check('S6b tryChickenInteract3D: tamed chicken opens the chicken modal',
    tryChickenInteract3D(w4.ctx) === true && w4.state.opened === w4.chicken, '');
  // No chicken near: nothing to do.
  const w5 = makeWorld({ chicken: null });
  check('S6b tryChickenInteract3D: no chicken near -> false',
    tryChickenInteract3D(w5.ctx) === false, '');
  // No host (entry without ctx.chicken): nothing to do.
  const w6 = makeWorld();
  check('S6b tryChickenInteract3D: no host -> false',
    tryChickenInteract3D({ ...w6.ctx, chicken: undefined }) === false, '');
}
{
  const makeCoopWorld = (over = {}) => {
    const inv = new Map([['chicken_coop', 1]]);
    const toasts = [];
    const state = { opened: null, placed: null };
    const coop = newCoop3D(1, 1, 0, 'hoang-cau');
    const host = {
      nearestCoop: (_x, _z) => ('coop' in over ? over.coop : coop),
      hasCoopItem: () => (inv.get('chicken_coop') ?? 0) > 0,
      placeCoop: (x, z) => {
        if ((inv.get('chicken_coop') ?? 0) <= 0) return null;
        inv.set('chicken_coop', 0);
        const placed = newCoop3D(2, x, z, 'hoang-cau');
        state.placed = placed;
        return placed;
      },
      openModal: (k) => { state.opened = k; },
      toast: (m) => { toasts.push(m); },
      persist: () => {},
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: (id) => inv.get(id) ?? 0,
      coop: host,
    };
    return { inv, toasts, coop, host, ctx, state };
  };
  // Near an existing coop: opens the coop modal.
  const w1 = makeCoopWorld();
  check('S6b tryCoopInteract3D: near a coop opens the coop modal',
    tryCoopInteract3D(w1.ctx) === true && w1.state.opened === w1.coop, '');
  // No coop near + holding a coop: places it, item spent.
  const w2 = makeCoopWorld({ coop: null });
  check('S6b tryCoopInteract3D: holding a coop places it ([E] with no coop near)',
    tryCoopInteract3D(w2.ctx) === true && w2.state.placed !== null && (w2.inv.get('chicken_coop') ?? 0) === 0 &&
    w2.toasts.some((m) => m.includes('Đã đặt chuồng gà')), '');
  // No coop near + no coop item: nothing to do.
  const w3 = makeCoopWorld({ coop: null });
  w3.inv.set('chicken_coop', 0);
  check('S6b tryCoopInteract3D: no coop near + no coop item -> false',
    tryCoopInteract3D(w3.ctx) === false, '');
  // No host (entry without ctx.coop): nothing to do.
  const w4 = makeCoopWorld();
  check('S6b tryCoopInteract3D: no host -> false',
    tryCoopInteract3D({ ...w4.ctx, coop: undefined }) === false, '');
}
// --- S7: registerChickenHourly runs through the real dispatcher -------------
{
  // Register once, then run the dispatcher with a mock ctx: the hen
  // must tick (hunger drops, age advances) without any other block
  // needing a host (each callback guards its own host).
  const chickens = [];
  const coops = [];
  const hen = mkHen({ coopId: 1, hunger: 100, thirst: 100, ageLastDay: 9 });
  chickens.push(hen);
  coops.push(mkCoop());
  const toasts = [];
  let saved = 0;
  registerChickenHourly();
  const ctx = {
    day: 10, hour: 7, prevAbsMin: 10 * 1440 + 6 * 60, nowAbsMin: 10 * 1440 + 7 * 60,
    zoneSlug: 'hoang-cau', px: 0, pz: 0,
    countItem: () => 0, removeItem: () => {}, itemName: () => undefined,
    toast: (m) => toasts.push(m), save: () => { saved++; },
    chicken: {
      chickens: () => chickens,
      coops: () => coops,
      addChicken: (c) => chickens.push(c),
      nextChickenId: () => 200,
      chickenDied: () => {},
    },
  };
  runHourlyCallbacks(ctx);
  check('S7 registerChickenHourly: dispatcher runs the chicken block (hunger 100 → 96, age 100 → 101)',
    hen.hunger === 96 && hen.ageDays === 101, `${hen.hunger}/${hen.ageDays}`);
  check('S7 registerChickenHourly: duplicate registration throws',
    (() => { let threw = false; try { registerChickenHourly(); } catch { threw = true; } return threw; })(), '');
}
check('S7 chicken hourly (registerChickenHourly) ticks hunger/laying/sickness (tickChickenHourly3D)',
  chicken3dSrc.includes('tickChickenHourly3D(c, h.coops(), day, Math.random)') && chicken3dSrc.includes('đẻ 1 quả trứng vào chuồng'), '');
check('S8 chicken save fragment registers id chickens + keys [chickens, coops] (main phase) in chicken3d',
  chicken3dSrc.includes("id: 'chickens', keys: ['chickens', 'coops'], phase: 'main'") && chicken3dSrc.includes('export function registerChickenSave()'), '');
check('main3d binds the chicken save host + registers it at boot',
  main3d.includes('chickens: chickenSaveHost') && main3d.includes('registerChickenSave();'), '');
check('main3d loadZone merges chickens + coops + tops up the zone (ensureChickensForZone)',
  chicken3dSrc.includes('mergeChickenSave(h.chickens(), data.chickens') && chicken3dSrc.includes('mergeCoopSave(h.coops(), data.coops')
  && main3d.includes('ensureChickensForZone(fileSlug)'), '');
check('main3d fresh start clears chickens + coops + meshes',
  main3d.includes('chickens = [];') && main3d.includes('coops = [];') && main3d.includes('refreshChickenMeshes();') && main3d.includes('refreshCoopMeshes();'), '');
check('main3d ALL_MODALS includes modalChicken + modalCoop',
  main3d.includes('modalCat, modalChicken, modalCoop'), '');
check('main3d defines modalChicken/modalCoop + openChickenModal/renderChickenModal + openCoopModal/renderCoopModal',
  main3d.includes("const modalChicken = document.getElementById('modal-chicken')!;")
  && main3d.includes("const modalCoop = document.getElementById('modal-coop')!;")
  && main3d.includes('function openChickenModal') && main3d.includes('function renderChickenModal')
  && main3d.includes('function openCoopModal') && main3d.includes('function renderCoopModal'), '');
check('main3d chicken modal wires feed / butcher / release; coop modal wires eggs / feed / water / clean',
  main3d.includes('btn-chicken-feed') && main3d.includes('btn-chicken-butcher') && main3d.includes('btn-chicken-release')
  && main3d.includes('btn-coop-eggs') && main3d.includes('btn-coop-feed') && main3d.includes('btn-coop-water') && main3d.includes('btn-coop-clean'), '');
check('main3d animate steps chickens every frame (worldSim.tickChickens, S10d)',
  main3d.includes('worldSim.tickChickens(dt, elapsed);'), '');
check('worldSim chicken death toasts the loss (S10d)',
  worldSim3dSrc.includes('đã chết — zombie cắn chết gà của bạn'), '');
{
  // Cluck PULLS zombies (unlike the cat meow, which is a quiet
  // warning): tickChickens must alert within cluckPullRadius.
  const tickStart = worldSim3dSrc.indexOf('tickChickens(dt: number, elapsed: number)');
  const tickEnd = worldSim3dSrc.indexOf('\n  }', tickStart);
  const tickSlice = tickStart >= 0 && tickEnd > tickStart ? worldSim3dSrc.slice(tickStart, tickEnd) : '';
  check('cluck pulls zombies: tickChickens calls sim.combat.alert with CHICKEN3D.cluckPullRadius',
    tickSlice.length > 0 && tickSlice.includes('sim.combat.alert(c.x, c.z, CHICKEN3D.cluckPullRadius)'),
    tickSlice.slice(0, 80));
}
check('index.html + 3d.html have the chicken + coop modals (all buttons)',
  indexHtml.includes('id="modal-chicken"') && indexHtml.includes('id="btn-chicken-feed"')
  && indexHtml.includes('id="btn-chicken-butcher"') && indexHtml.includes('id="btn-chicken-release"')
  && indexHtml.includes('id="modal-coop"') && indexHtml.includes('id="btn-coop-eggs"')
  && indexHtml.includes('id="btn-coop-feed"') && indexHtml.includes('id="btn-coop-water"')
  && indexHtml.includes('id="btn-coop-clean"')
  && html3d.includes('id="modal-chicken"') && html3d.includes('id="modal-coop"'), '');
check('autotest3d lists the chicken test', autotest3d.includes("'chicken'"), '');
check('autotest3d runner has chicken: autotestChicken (S11)',
  autotest3d.includes('chicken: () => this.autotestChicken()') && autotest3d.includes('async autotestChicken('), '');
check('main3d chicken state lives in main3d, NOT in worldMgr (no worldMgr.chickens/coops)',
  !main3d.includes('worldMgr.chickens') && !main3d.includes('worldMgr.coops')
  && main3d.includes('let chickens: ChickenState3D[] = [];') && main3d.includes('let coops: CoopState3D[] = [];'), '');
check('main3d ITEMS has egg + boiled_egg + live_chicken + chicken_coop',
  main3d.includes("egg: { id: 'egg'") && main3d.includes("boiled_egg: { id: 'boiled_egg'")
  && main3d.includes("live_chicken: { id: 'live_chicken'") && main3d.includes("chicken_coop: { id: 'chicken_coop'"), '');
check('main3d [C] craft modal lists the coop recipe (6 planks + 6 nails, Crafting 2)',
  main3d.includes("{ id: 'chicken_coop', name: '🛖 Chuồng gà', req: '6 Ván gỗ + 6 Đinh · Cần Chế tạo 2'"), '');
check('main3d [C] craft handler builds the coop (canCraftChickenCoop + 40 XP)',
  main3d.includes("id === 'chicken_coop' && canCraftChickenCoop") && main3d.includes("craftXp(CHICKEN3D.craftXp)"), '');
check('main3d useInventoryItem: egg eaten raw (+12) + live_chicken released as a tamed hen',
  main3d.includes("} else if (id === 'egg') {") && main3d.includes("if (id === 'live_chicken') {")
  && main3d.includes('newChicken3D(nextChickenId++, player.x + 1, player.z, state.zoneSlug, Math.random)'), '');
check('cooking3d: boiled_egg recipe (1 egg → boiled_egg, 10 min, +20 XP) + spoil days (egg 7, boiled_egg 3)',
  cooking3dSrc.includes("{ id: 'boiled_egg', name: '🥚 Trứng luộc', needs: ['egg'], makes: 'boiled_egg', minutes: 10, xp: 20 }")
  && cooking3dSrc.includes('egg: 7,') && cooking3dSrc.includes('boiled_egg: 3,'), '');
check('trader3d: live_chicken in stock rules (0–1/day) + value 40',
  trader3dSrc.includes('live_chicken: { min: 0, max: 1, step: 1 }') && trader3dSrc.includes('live_chicken: 40'), '');
check('market3d: egg (2–6) + live_chicken (0–1) in the weekly stock rules',
  market3dSrc.includes('egg: { min: 2, max: 6, step: 1 }') && market3dSrc.includes('live_chicken: { min: 0, max: 1, step: 1 }'), '');
check('barter3d: egg 6 + live_chicken 40 in the barter value table',
  barter3dSrc.includes('egg: 6,') && barter3dSrc.includes('live_chicken: 40,'), '');
check('main3d chicken meshes: makeChickenMesh + makeCoopMesh + refreshChickenMeshes + refreshCoopMeshes',
  main3d.includes('function makeChickenMesh()') && main3d.includes('function makeCoopMesh()')
  && main3d.includes('function refreshChickenMeshes()') && main3d.includes('function refreshCoopMeshes()'), '');
check('main3d Sim carries chickens/coops/chickenVersion/activeChicken/activeCoop',
  main3d.includes('get chickens() { return chickens; }') && main3d.includes('get coops() { return coops; }')
  && main3d.includes('get chickenVersion() { return chickenVersion; }')
  && main3d.includes('get activeChicken() { return activeChicken; }')
  && main3d.includes('get activeCoop() { return activeCoop; }'), '');

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('check_chicken3d FAILED');
  process.exit(1);
}
console.log('check_chicken3d PASSED');
