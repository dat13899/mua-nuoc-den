// loop11-lootdupe check (node, no browser): a looted container must
// NOT roll fresh loot after a save/load — the dupe backlog item.
//
// Root causes found by a real-reload repro on the base build
// (Playwright, shared preview server + worktree bundle intercept):
//  1. Interior never re-activated after Continue from an indoor save.
//     loadZone's interiorMgr.reset() clears the live interior, and
//     animate() only rebuilds it when the containing building CHANGES
//     — but a save made indoors restores state.currentBuilding to that
//     very house, so on a fresh heap the player stands inside with
//     getActive() === null forever: no loot prompt, [E] does something
//     else, and the looted container looks reset (the loot book itself
//     survived — the container was just unreachable until the player
//     walked out and back in). Fix: loadZone re-activates the interior
//     for the player's position at the end of the load (outdoors = no-op).
//  2. The looted stamp lived only in memory until the 20s autosave /
//     tab-hide save: a reload or crash inside that window left the on-
//     disk save pre-loot, so the container re-rolled fresh (a real
//     dupe). Fix: saveGame(true) immediately after every take
//     (single take + take-all), following the existing save-after-action
//     pattern (generator refuel, supply-drop crate).
// The 7-day respawn rule is UNCHANGED (2D GĐ13: looted = took >= 1
// item, refill = same table at 60%, replaces leftovers, one refill
// per loot) — this check pins the constants too.
// Fail-on-old: FAILS on master ec6cb87 (no interior re-activation in
// loadZone, no saveGame after takes, autotest lootrespawn opens the
// container directly instead of via the real [E] path after a load).
// Run: node scripts/check_lootdupe3d.mjs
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

// --- bundle the pure module ----------------------------------------------
const out = join(tmpdir(), 'lootdupe3d-bundle.mjs');
buildSyncCached({
  entryPoints: ['scripts/check-3d-loot-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);
const {
  LOOT_RESPAWN_DAYS_3D, LOOT_REFILL_SCALE, openContainerLoot,
  stampContainerLooted, parseLootedDays, parseContainerLoot,
} = M;
const KEY = 'hoang-cau:12:3';

// --- the respawn rule is unchanged ----------------------------------------
check('luật hồi không đổi: 7 ngày (2D GĐ13)', LOOT_RESPAWN_DAYS_3D === 7, LOOT_RESPAWN_DAYS_3D);
check('luật hồi không đổi: refill 60%', LOOT_REFILL_SCALE === 0.6, LOOT_REFILL_SCALE);

// --- pure cycle: loot all -> save JSON -> load -> still empty, +7d refill -
{
  const contents = new Map();
  const days = new Map();
  const rnd = mulberry32(20261208);
  const first = openContainerLoot(contents, days, KEY, 'fridge', false, 1, rnd);
  check('cycle: first open -> fresh, non-empty',
    first.outcome === 'fresh' && first.items.length > 0, `${first.outcome}/${first.items.length}`);
  first.items.splice(0, first.items.length);
  stampContainerLooted(days, KEY, 1);
  // Serialise exactly like saveGame does (looted day + leftovers).
  const saved = JSON.parse(JSON.stringify({
    lootedContainers: [...days.entries()],
    containerLoot: [...contents.entries()],
  }));
  const c2 = parseContainerLoot(saved.containerLoot);
  const d2 = parseLootedDays(saved.lootedContainers);
  const afterLoad = openContainerLoot(c2, d2, KEY, 'fridge', false, 1, rnd);
  check('cycle: looted day 1, save/load, re-open day 1 -> waiting, no re-roll (no dupe)',
    afterLoad.outcome === 'waiting' && afterLoad.items.length === 0,
    `${afterLoad.outcome}/${afterLoad.items.length}`);
  const plus7 = openContainerLoot(c2, d2, KEY, 'fridge', false, 8, rnd);
  check('cycle: +7 days (day 8) -> refill, non-empty',
    plus7.outcome === 'refill' && plus7.items.length > 0,
    `${plus7.outcome}/${plus7.items.length}`);
}

// --- wiring in the live game ----------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotestLootRespawn + autotestGoContainer sống ở đây
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};
const loadZone = sliceBetween(main3d, 'async function loadZone', 'function calcTraitPts');
// UI đợt 1: lấy 1 món / lấy tất cả tách thành hàm chung (dùng chung cho
// modal loot [E] và pane phải [I]) — stamp + save sống trong hàm chung.
const takeOne = sliceBetween(main3d, 'function takeLootItemFrom', 'function takeAllLootFrom');
const takeAll = sliceBetween(main3d, 'function takeAllLootFrom', 'function storeItemIntoContainer');
const lootTest = sliceBetween(autotest3d, 'async autotestLootRespawn', 'async autotestTrader');
const goContainer = sliceBetween(autotest3d, 'async autotestGoContainer', 'private traderDiagString');
const saveGameFn = sliceBetween(main3d, 'function saveGame', 'function readSave');

check('wiring: loadZone re-activates the interior for the player position at the end of the load',
  loadZone.includes('findContainingBuilding(map, player.x, player.z') &&
  // Đợt 23 interiorloot: setActiveBuilding thêm arg zone thứ 4
  // (key đồ đã lấy cần zone) — ý nghĩa kích hoạt lại không đổi.
  loadZone.includes('interiorMgr.setActiveBuilding(map, inB0, 0, state.zoneSlug)') &&
  loadZone.includes('state.currentBuilding = inB0'), '');
check('wiring: loadZone re-activation only fires when the player is inside a house',
  loadZone.includes('if (inB0 >= 0)'), '');
// The save must sit inside the take handler itself (between the stamp
// and completeTut) — a saveGame anywhere later in the file (e.g. the
// barter trade below) does not make the take durable.
const takeOneStampAt = takeOne.indexOf('stampContainerLooted(lootedContainers, target.key, state.day)');
const takeOneTakeEnd = takeOne.indexOf('completeTut(1)', takeOneStampAt);
check('wiring: single take saves immediately after stamping the loot day',
  takeOneStampAt >= 0 && takeOneTakeEnd > takeOneStampAt &&
  takeOne.slice(takeOneStampAt, takeOneTakeEnd).includes('saveGame(true)'), '');
check('wiring: take-all saves immediately after stamping the loot day',
  takeAll.includes('stampContainerLooted(lootedContainers, target.key, state.day)') &&
  takeAll.includes('saveGame(true)'), '');
check('wiring: saveGame still blocks while a zone is loading (zoneLoading guard kept, not bypassed)',
  saveGameFn.includes('zoneLoading'), '');
check('wiring: autotest lootrespawn covers save -> load -> real [E] reopen',
  lootTest.includes('saveGame(true)') &&
  lootTest.includes('readSave()') &&
  lootTest.includes('loadZone(') &&
  lootTest.includes('tryInteractE()') &&
  lootTest.includes("modalLoot.style.display !== 'flex'"), '');
check('wiring: autotest lootrespawn still checks +6d empty and +7d refilled',
  lootTest.includes('debugSetDay(day0 + 6)') && lootTest.includes('debugSetDay(day0 + 7)'), '');
check('wiring: autotestGoContainer only accepts a standing spot INSIDE the house polygon',
  goContainer.includes('findContainingBuilding(this.sim.currentMap, spot.x, spot.z') &&
  goContainer.includes('!== act.bIdx'), '');
check('wiring: [E] handler still opens containers through openLootModal with a zone-qualified key',
  // PILLAR A4: key giờ qua containerKeyForFloor (tầng trệt ra đúng
  // key cũ `${zone}:${bIdx}:${fIdx}`, tầng trên thêm `:fN`).
  // S4: the openLootModal call lives in the container entry's act
  // (registerAllInteracts), not inline in tryInteractE.
  // S6a: the entry lives in loot3d.ts (registerContainerInteracts);
  // its act opens via the host, and main3d binds the host's
  // containerKey -> containerKeyForFloor + openContainer -> openLootModal.
  (() => {
    const loot3d = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
    const act = loot3d.includes('host.openContainer(host.containerKey(furn.bIdx, furn.fIdx), furn.label, furn.lootKind, furn.bIdx, furn.fIdx)');
    const key = main3d.includes('containerKey: (bIdx, fIdx) => containerKeyForFloor(state.zoneSlug, bIdx, fIdx, playerFloor)');
    const open = main3d.includes('openContainer: (key, label, lootKind, bIdx, fIdx) => openLootModal(key, label, lootKind, bIdx, fIdx)');
    return act && key && open;
  })(), '');

console.log(fail === 0 ? `ALL OK (${total} checks)` : `${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
