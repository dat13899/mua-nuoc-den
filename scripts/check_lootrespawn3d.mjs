// loop5-lootrespawn check (node, no browser): 3D loot respawn after
// 7 game-days + the dupe fix. Runtime test of the pure state machine
// in src/renderer3d/loot3d.ts (bundled via check-3d-loot-entry.ts) — the
// check drives the REAL open/take/save/load functions through the
// full cycle — plus static wiring asserts on main3d.ts /
// interior3d.ts / README.md (main3d touches document/THREE/WebGL at
// top level, so the DOM wiring itself is asserted statically; the
// eye-check after deploy covers the real behaviour).
//
// What it pins (numbers mirror 2D src/lootRespawn.ts GĐ13):
// - 7 game-days, "looted" = took >= 1 item (merely opening never
//   starts the timer); refill = same table at 60% (probabilities
//   scaled, choices not — a refilled fridge still ALWAYS holds
//   food/drink); refill REPLACES leftovers; one refill per loot (an
//   unlooted refill is never double-filled); every take re-starts
//   the 7-day timer from that take.
// - the dupe: a looted container re-opened after a save/load (or a
//   portal trip) inside 7 days rolls NOTHING new — the old code
//   rolled fresh loot whenever the cache missed, and the cache was
//   wiped on every load/zone change while searchedFurn was never
//   read by the loot logic.
// Fail-on-old: FAILS on master b9c6aed (no openContainerLoot /
// containerLootStatus / rollContainerLootRefill in loot3d.ts).
// Run: node scripts/check_lootrespawn3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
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

// --- bundle the pure module (fail-on-old: no respawn API on b9c6aed) ---
const out = join(tmpdir(), 'lootrespawn3d-bundle.mjs');
buildSyncCached({
  entryPoints: ['scripts/check-3d-loot-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);
if (
  typeof M.openContainerLoot !== 'function' ||
  typeof M.containerLootStatus !== 'function' ||
  typeof M.rollContainerLootRefill !== 'function' ||
  typeof M.stampContainerLooted !== 'function' ||
  typeof M.parseLootedDays !== 'function' ||
  typeof M.parseContainerLoot !== 'function'
) {
  console.log('FAIL  lootrespawn3d: loot3d.ts has no respawn API (openContainerLoot / containerLootStatus / rollContainerLootRefill / stampContainerLooted / parseLootedDays / parseContainerLoot) — old code has no loot respawn');
  process.exit(1);
}
const {
  LOOT_RESPAWN_DAYS_3D, LOOT_REFILL_SCALE, containerLootStatus,
  openContainerLoot, rollContainerLoot, rollContainerLootRefill,
  stampContainerLooted, parseLootedDays, parseContainerLoot,
} = M;

const isFoodDrink = (st) => st.id === 'canned_food' || st.id === 'water_bottle';
const KEY = 'hoang-cau:12:3';
const OTHER_ZONE_KEY = 'pho-co:12:3';

// --- constants (mirror 2D lootRespawn.ts) ----------------------------------
check('LOOT_RESPAWN_DAYS_3D === 7 (2D GĐ13)', LOOT_RESPAWN_DAYS_3D === 7, LOOT_RESPAWN_DAYS_3D);
check('LOOT_REFILL_SCALE === 0.6 (2D GĐ13)', LOOT_REFILL_SCALE === 0.6, LOOT_REFILL_SCALE);

// --- status boundaries ------------------------------------------------------
check('status: never looted -> fresh',
  containerLootStatus(null, 1).state === 'fresh', '');
check('status: looted day 1, today 1 -> waiting, 7 days left',
  containerLootStatus(1, 1).state === 'waiting' && containerLootStatus(1, 1).daysLeft === 7,
  JSON.stringify(containerLootStatus(1, 1)));
check('status: looted day 1, today 2 -> waiting, 6 days left',
  containerLootStatus(1, 2).daysLeft === 6, '');
check('status: looted day 1, today 7 (+6d) -> still waiting, 1 day left',
  containerLootStatus(1, 7).state === 'waiting' && containerLootStatus(1, 7).daysLeft === 1,
  JSON.stringify(containerLootStatus(1, 7)));
check('status: looted day 1, today 8 (+7d) -> due',
  containerLootStatus(1, 8).state === 'due' && containerLootStatus(1, 8).daysLeft === 0, '');
check('status: looted day 1, today 20 -> due',
  containerLootStatus(1, 20).state === 'due', '');
check('status: today before the loot day (debug day set back) -> waiting, daysLeft clamped <= 7',
  containerLootStatus(10, 5).state === 'waiting' && containerLootStatus(10, 5).daysLeft <= 7,
  JSON.stringify(containerLootStatus(10, 5)));

// --- full cycle: open / take / save / load / +6d / +7d ----------------------
{
  const contents = new Map();
  const days = new Map();
  const rnd = mulberry32(4242);
  // Day 1: first open rolls fresh loot; a fridge always has food/drink.
  const first = openContainerLoot(contents, days, KEY, 'fridge', false, 1, rnd);
  check('cycle: first open day 1 -> fresh, non-empty, fridge has food/drink',
    first.outcome === 'fresh' && first.items.length > 0 && first.items.some(isFoodDrink),
    `${first.outcome}/${first.items.length}`);
  // Merely opening does NOT start the timer: close and re-open.
  const reopen = openContainerLoot(contents, days, KEY, 'fridge', false, 1, rnd);
  check('cycle: re-open without taking -> leftovers, same roll, no timer',
    reopen.outcome === 'leftovers' && reopen.items === first.items && !days.has(KEY),
    `${reopen.outcome}/timer=${days.has(KEY)}`);
  // Take ONE item: the timer starts; the rest stays as leftovers.
  const leftovers = reopen.items;
  leftovers.splice(0, 1);
  stampContainerLooted(days, KEY, 1);
  const afterTake = openContainerLoot(contents, days, KEY, 'fridge', false, 1, rnd);
  check('cycle: after taking 1 item -> leftovers (no re-roll)',
    afterTake.outcome === 'leftovers' && afterTake.items === leftovers,
    `${afterTake.outcome}`);
  // Take everything, then SAVE + LOAD (the dupe scenario): the
  // serialised book round-trips through JSON exactly like saveGame.
  afterTake.items.splice(0, afterTake.items.length);
  stampContainerLooted(days, KEY, 1);
  const saved = JSON.parse(JSON.stringify({
    lootedContainers: [...days.entries()],
    containerLoot: [...contents.entries()],
  }));
  const contents2 = parseContainerLoot(saved.containerLoot);
  const days2 = parseLootedDays(saved.lootedContainers);
  const afterLoad = openContainerLoot(contents2, days2, KEY, 'fridge', false, 1, rnd);
  check('cycle: looted day 1, save/load, re-open day 1 -> waiting (NO dupe re-roll)',
    afterLoad.outcome === 'waiting' && afterLoad.items.length === 0 && afterLoad.daysLeft === 7,
    `${afterLoad.outcome}/${afterLoad.items.length}/${afterLoad.daysLeft}`);
  const plus6 = openContainerLoot(contents2, days2, KEY, 'fridge', false, 7, rnd);
  check('cycle: +6 days (day 7) -> still waiting, 1 day left',
    plus6.outcome === 'waiting' && plus6.daysLeft === 1,
    `${plus6.outcome}/${plus6.daysLeft}`);
  const plus7 = openContainerLoot(contents2, days2, KEY, 'fridge', false, 8, rnd);
  check('cycle: +7 days (day 8) -> refill, non-empty, fridge still has food/drink',
    plus7.outcome === 'refill' && plus7.items.length > 0 && plus7.items.some(isFoodDrink),
    `${plus7.outcome}/${plus7.items.length}`);
  // The refill is held until looted: day 20 without taking -> same roll.
  const held = openContainerLoot(contents2, days2, KEY, 'fridge', false, 20, rnd);
  check('cycle: unlooted refill on day 20 -> leftovers, same roll (no double-fill)',
    held.outcome === 'leftovers' && held.items === plus7.items,
    `${held.outcome}`);
  // Take from the refill on day 20: timer restarts from day 20.
  held.items.splice(0, held.items.length);
  stampContainerLooted(days2, KEY, 20);
  const afterRefillLoot = openContainerLoot(contents2, days2, KEY, 'fridge', false, 26, rnd);
  check('cycle: refill looted day 20, day 26 (+6d) -> still waiting',
    afterRefillLoot.outcome === 'waiting' && afterRefillLoot.daysLeft === 1,
    `${afterRefillLoot.outcome}/${afterRefillLoot.daysLeft}`);
  const afterRefillDue = openContainerLoot(contents2, days2, KEY, 'fridge', false, 27, rnd);
  check('cycle: refill looted day 20, day 27 (+7d) -> refill again',
    afterRefillDue.outcome === 'refill' && afterRefillDue.items.length > 0,
    `${afterRefillDue.outcome}`);
  // Zones are independent: the same bIdx:fIdx in another zone is fresh.
  const otherZone = openContainerLoot(contents2, days2, OTHER_ZONE_KEY, 'fridge', false, 27, rnd);
  check('cycle: same bIdx:fIdx in another zone -> fresh (per-zone keys)',
    otherZone.outcome === 'fresh' && otherZone.items.length > 0,
    `${otherZone.outcome}`);
}

// --- half-looted container survives a load (no re-roll, no loss) ------------
{
  const contents = new Map();
  const days = new Map();
  const rnd = mulberry32(777);
  const first = openContainerLoot(contents, days, KEY, 'wardrobe', false, 3, rnd);
  const kept = first.items.length - 1;
  first.items.splice(0, 1);
  stampContainerLooted(days, KEY, 3);
  const saved = JSON.parse(JSON.stringify({
    lootedContainers: [...days.entries()],
    containerLoot: [...contents.entries()],
  }));
  const c2 = parseContainerLoot(saved.containerLoot);
  const d2 = parseLootedDays(saved.lootedContainers);
  const after = openContainerLoot(c2, d2, KEY, 'wardrobe', false, 3, rnd);
  check('half-looted: save/load keeps the exact leftovers (no re-roll, no loss)',
    after.outcome === 'leftovers' && after.items.length === kept,
    `${after.outcome}/${after.items.length} vs kept ${kept}`);
}

// --- refill replaces leftovers once due (2D GĐ13) ---------------------------
{
  const contents = new Map();
  const days = new Map();
  const rnd = mulberry32(888);
  const first = openContainerLoot(contents, days, KEY, 'shelf', false, 1, rnd);
  first.items.splice(0, 1);
  stampContainerLooted(days, KEY, 1);
  const due = openContainerLoot(contents, days, KEY, 'shelf', false, 8, rnd);
  check('refill replaces leftovers: day 8 open -> refill, not the old roll',
    due.outcome === 'refill' && due.items !== first.items && due.items.length > 0,
    `${due.outcome}`);
}

// --- refill Monte Carlo: same table at 60%, fridge still fed -----------------
{
  const N = 20000;
  const isFood = isFoodDrink;
  let freshStacks = 0;
  let refillStacks = 0;
  let refillNoFood = 0;
  let refillPistol = 0;
  let refillShotgun = 0;
  const rndF = mulberry32(9101);
  const rndR = mulberry32(9102);
  for (let i = 0; i < N; i++) {
    freshStacks += rollContainerLoot('fridge', false, rndF).length;
    const ref = rollContainerLootRefill('fridge', false, rndR);
    refillStacks += ref.length;
    if (!ref.some(isFood)) refillNoFood++;
    if (ref.some((s) => s.id === 'pistol')) refillPistol++;
    if (ref.some((s) => s.id === 'shotgun')) refillShotgun++;
  }
  const ratio = refillStacks / freshStacks;
  console.log(`  fridge Monte Carlo: fresh mean ${(freshStacks / N).toFixed(2)} stacks, refill mean ${(refillStacks / N).toFixed(2)} stacks (ratio ${ratio.toFixed(2)})`);
  check(`refill size ~60% of fresh (ratio ${ratio.toFixed(2)} in [0.45, 0.75])`,
    ratio >= 0.45 && ratio <= 0.75, ratio.toFixed(2));
  check(`refilled fridge ALWAYS holds food/drink (noFoodDrink=${refillNoFood}/${N})`,
    refillNoFood === 0, `${refillNoFood}`);
  check(`refill pistol <= 8% (got ${(100 * refillPistol / N).toFixed(2)}%)`,
    refillPistol / N <= 0.08, `${(100 * refillPistol / N).toFixed(2)}%`);
  check(`refill shotgun <= 5% (got ${(100 * refillShotgun / N).toFixed(2)}%)`,
    refillShotgun / N <= 0.05, `${(100 * refillShotgun / N).toFixed(2)}%`);
  // Refill is a genuinely different roll, not a copy of the first one:
  // same seeded rng, first vs refill share < 90% of stack ids.
  const r1 = mulberry32(31337);
  const r2 = mulberry32(31337);
  let same = 0;
  const M2 = 5000;
  for (let i = 0; i < M2; i++) {
    const a = rollContainerLoot('counter', false, r1).map((s) => s.id).sort().join();
    const b = rollContainerLootRefill('counter', false, r2).map((s) => s.id).sort().join();
    if (a === b) same++;
  }
  check(`refill re-rolls (identical-roll share ${(100 * same / M2).toFixed(1)}% < 90%)`,
    same / M2 < 0.9, `${(100 * same / M2).toFixed(1)}%`);
}

// --- save parsing: junk dropped, old saves load empty ------------------------
{
  check('parseLootedDays: drops junk, keeps valid pairs',
    (() => {
      const m = parseLootedDays([['hoang-cau:1:2', 5], ['bad', 'x'], [123, 4], ['a:1:1', NaN], ['x:0:0', 3.9]]);
      return m.size === 2 && m.get('hoang-cau:1:2') === 5 && m.get('x:0:0') === 3;
    })(), '');
  check('parseLootedDays: undefined (old save) -> empty',
    parseLootedDays(undefined).size === 0, '');
  check('parseContainerLoot: drops empty/bad stacks, keeps valid ones',
    (() => {
      const m = parseContainerLoot([
        ['hoang-cau:1:2', [{ id: 'rice', qty: 2 }, { id: '', qty: 1 }, { id: 'nails', qty: 0 }, { qty: 1 }]],
        [123, [{ id: 'rice', qty: 1 }]],
        ['empty:0:0', []],
      ]);
      return m.size === 1 && m.get('hoang-cau:1:2').length === 1 && m.get('hoang-cau:1:2')[0].id === 'rice';
    })(), '');
  check('parseContainerLoot: undefined (old save) -> empty',
    parseContainerLoot(undefined).size === 0, '');
}

// --- wiring in the live game ---------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotestLootRespawn sống ở đây
const interior3d = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
const loot3dSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

check('wiring: main3d imports the respawn API from loot3d',
  main3d.includes("openContainerLoot") && main3d.includes("stampContainerLooted") &&
  main3d.includes("registerLootSave") && main3d.includes("containerLootStatus") &&
  loot3dSrc.includes("parseLootedDays(data.lootedContainers)") && loot3dSrc.includes("parseContainerLoot(data.containerLoot)"), '');
check('wiring: openLootModal decides through openContainerLoot (not cache presence)',
  sliceBetween(main3d, 'function openLootModal', 'function renderLootModal').includes('openContainerLoot(containerLootCache, lootedContainers'), '');
// UI đợt 1: lấy 1 món / lấy tất cả tách thành hàm chung takeLootItemFrom
// / takeAllLootFrom (dùng chung cho modal loot [E] và pane phải [I]) —
// stamp sống trong hàm chung, target.key là key của tủ đang mở.
check('wiring: single take stamps the loot day',
  sliceBetween(main3d, 'function takeLootItemFrom', 'function takeAllLootFrom').includes('stampContainerLooted(lootedContainers, target.key, state.day)'), '');
check('wiring: take-all stamps the loot day when something was taken',
  sliceBetween(main3d, 'function takeAllLootFrom', 'function storeItemIntoContainer').includes('stampContainerLooted(lootedContainers, target.key, state.day)'), '');
check('wiring: saveGame writes lootedContainers + containerLoot (no version bump)',
  loot3dSrc.includes('lootedContainers: [...h.lootedDays().entries()]') &&
  loot3dSrc.includes('containerLoot: [...h.lootCache().entries()]') &&
  main3d.includes('v: 5,'), '');
check('wiring: load restores the loot book through the parsers',
  loot3dSrc.includes('parseLootedDays(data.lootedContainers)') &&
  loot3dSrc.includes('parseContainerLoot(data.containerLoot)'), '');
check('wiring: loadZone does NOT wipe the loot book (the dupe was the wipe)',
  !sliceBetween(main3d, 'async function loadZone', 'function calcTraitPts').includes('containerLootCache.clear()'), '');
check('wiring: fresh character clears the loot book',
  sliceBetween(main3d, 'function startNewCharacterRun', '// Menu buttons').includes('containerLootCache.clear()') &&
  sliceBetween(main3d, 'function startNewCharacterRun', '// Menu buttons').includes('lootedContainers.clear()'), '');
check('wiring: loadZone rebuilds the grey searched marks from the book',
  main3d.includes('syncSearchedFurnVisual();') &&
  sliceBetween(main3d, 'function syncSearchedFurnVisual', '// --- Zone Loading').includes("interiorMgr.searchedFurn.add(key.slice(sep + 1))"), '');
check('wiring: empty modal shows the refill countdown',
  sliceBetween(main3d, 'function renderLootModal', 'function renderHealthModal').includes('loot sẽ hồi sau'), '');
check('wiring: interact prompt shows the refill countdown for a waiting container',
  // S6a: the container prompt lives in loot3d.ts (registerContainerInteracts).
  readFileSync('src/renderer3d/loot3d.ts', 'utf8').includes('loot hồi sau ${st.daysLeft} ngày'), '');
check('wiring: interior3d can un-grey a refilled container',
  interior3d.includes('markFurnitureUnsearched(bIdx: number, fIdx: number)'), '');
check('wiring: README no longer claims 3D has no loot respawn',
  !readme.includes('Không hồi loot sau 7 ngày như 2D') && readme.includes('Loot hồi sau 7 ngày'), '');
// Test lootrespawn dọn túi trước khi lục: túi khởi đầu 3D nặng
// 5,0 kg nên roll tủ nặng có thể vượt trần 12 kg và "Lấy tất cả"
// chừa lại đồ — save giữ roll thừa thì assert "tủ đã lục hết"
// flake theo roll. Dọn túi là setup test, không đổi luật nặng túi.
check('wiring: autotestLootRespawn empties the bag first so take-all really takes all',
  sliceBetween(autotest3d, 'async autotestLootRespawn', 'tryInteractE();').includes('inv.clear();'), '');

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
