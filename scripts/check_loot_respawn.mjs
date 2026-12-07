import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ13 loot-respawn self-check (node, no browser): world containers
// refill 7 game-days after being looted (Project Zomboid-style).
//
// Zomboid refills a looted container after a configurable time
// (default ~30 days). Our days pass fast (1 game-day = 60 real
// minutes), so the interval here is 7 game-days, at 60% of a normal
// roll (respawned loot is sparser), and only when the player is far
// away (>60m), not in the same building, and the container is not
// open — the refill is invisible and fair. Player storage (built
// crates, car trunks) never refills: only world furniture containers
// are recorded.
//
// What is checked:
//   (1) the constants (7 days = 10080 game-minutes, 60%, 60m);
//   (2) the 7-day window — a container looted day 1 refills day 8,
//       not day 7; a re-loot re-starts the timer from the latest loot;
//   (3) no double-fill — an unlooted container does not refill again
//       in the next window; looting again re-arms it;
//   (4) the fairness rules — distance >60m (exactly 60 does not
//       count), not the player's current building, not the open
//       container;
//   (5) refill quantity — 60% of the normal roll, then the difficulty
//       loot multiplier; the refill re-rolls fresh (different times
//       give different loot) from the SAME table (police stations
//       keep the armoury table);
//   (6) save/load — the loot times round-trip; an old save without
//       the field still validates (migrates as "never looted"); a
//       malformed field is rejected;
//   (7) wiring — the sweep runs once per game-hour in all three
//       update branches (asleep / driving / walking), the take path
//       records only furniture containers, the sweep iterates only
//       the looted map, dismantling drops the record;
//   (8) a full 30-day simulation of the real pure functions:
//       first refill exactly day 8 09:00, no second refill while
//       unlooted, re-loot on day 16 re-arms day 23, and no refill
//       while the player sleeps in the same house.
//
// If the respawn exports are absent (pre-GĐ13 code), the check falls
// back to the OLD behaviour (containers never refill, full rolls) so
// it FAILS loudly on the new thresholds instead of crashing — that
// is the fail-on-old-code proof path.
// Run: node scripts/check_loot_respawn.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'loot-respawn-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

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
  LOOT_RESPAWN_DAYS, LOOT_RESPAWN_MIN, LOOT_REFILL_QTY, LOOT_REFILL_MIN_DIST,
  isRefillDue: _isRefillDue, canRefill: _canRefill, refillTargetCount: _refillTargetCount,
  refillSeed: _refillSeed, lootKey: _lootKey, parseLootKey: _parseLootKey,
  rollLoot, LOOT_TABLES, POLICE_LOOT, DIFFICULTY, validateSave, SAVE_VERSION,
  makeItem, mulberry32,
} = M;
// Pre-GĐ13 fallback: the OLD behaviour (no respawn at all, full rolls)
// so the asserts below fail on the new thresholds instead of crashing.
const isRefillDue = _isRefillDue ?? (() => false);
const canRefill = _canRefill ?? (() => false);
const refillTargetCount = _refillTargetCount ?? ((n) => n);
const refillSeed = _refillSeed ?? ((b) => b);
const lootKey = _lootKey ?? ((b, f) => `${b}:${f}`);
const parseLootKey =
  _parseLootKey ??
  ((k) => {
    const i = k.indexOf(':');
    if (i < 0) return null;
    return { bIdx: Number(k.slice(0, i)), furnId: k.slice(i + 1) };
  });

const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
const saveSrc = readFileSync('src/save.ts', 'utf8');

// clockMin helpers: day 1 starts at 09:00 = 540 game-minutes
const D1_0900 = 540;
const at = (day, hour = 9, min = 0) => D1_0900 + (day - 1) * 1440 + (hour - 9) * 60 + min;

// --- (1) constants ---------------------------------------------------------
check('1 interval is 7 game-days', LOOT_RESPAWN_DAYS === 7, LOOT_RESPAWN_DAYS);
check('1 7 days = 10080 game-minutes', LOOT_RESPAWN_MIN === 7 * 1440, LOOT_RESPAWN_MIN);
check('1 refill is 60% of a normal roll', LOOT_REFILL_QTY === 0.6, LOOT_REFILL_QTY);
check('1 refill needs the player >60m away', LOOT_REFILL_MIN_DIST === 60, LOOT_REFILL_MIN_DIST);

// --- key format ------------------------------------------------------------
check('key lootKey(3, f2) is "3:f2"', lootKey(3, 'f2') === '3:f2', lootKey(3, 'f2'));
check('key parseLootKey round-trips', (() => {
  const p = parseLootKey(lootKey(12, 'f3'));
  return p !== null && p.bIdx === 12 && p.furnId === 'f3';
})(), '');
check('key parseLootKey rejects a key with no colon', parseLootKey('nofence') === null, '');
check('key parseLootKey rejects a non-numeric building', parseLootKey('x:f1') === null, '');
check('key parseLootKey rejects a negative building', parseLootKey('-1:f1') === null, '');
check('key parseLootKey rejects an empty furniture id', parseLootKey('3:') === null, '');

// --- (2) the 7-day window ----------------------------------------------------
const rec = (lootedAt, refilledAt = null, x = 100, y = 100) => ({ lootedAt, refilledAt, x, y });
check('2 looted day 1: not due day 7 08:59 (10079 min < 10080)', !isRefillDue(rec(D1_0900), at(7, 8, 59)), '');
check('2 looted day 1: not due day 8 08:59 (10079 min)', !isRefillDue(rec(D1_0900), at(8, 8, 59)), '');
check('2 looted day 1: due exactly day 8 09:00 (10080 min)', isRefillDue(rec(D1_0900), at(8)), '');
check('2 looted day 1: due day 9', isRefillDue(rec(D1_0900), at(9)), '');
check('2 looted day 1: due day 30 (long overdue still due)', isRefillDue(rec(D1_0900), at(30)), '');
check('2 re-loot day 5: not due day 8 (timer re-started)', !isRefillDue(rec(at(5)), at(8)), '');
check('2 re-loot day 5: due day 12 09:00', isRefillDue(rec(at(5)), at(12)), '');
check('2 re-loot day 2: not due day 8, due day 9', !isRefillDue(rec(at(2)), at(8)) && isRefillDue(rec(at(2)), at(9)), '');

// --- (3) no double-fill ------------------------------------------------------
check('3 refilled day 8: not due day 15 while unlooted', !isRefillDue(rec(D1_0900, at(8)), at(15)), '');
check('3 refilled day 8: not due day 30 while unlooted', !isRefillDue(rec(D1_0900, at(8)), at(30)), '');
check('3 re-looted day 16 after a day-8 refill: not due day 22', !isRefillDue(rec(at(16), at(8)), at(22)), '');
check('3 re-looted day 16 after a day-8 refill: due day 23 09:00', isRefillDue(rec(at(16), at(8)), at(23)), '');
check('3 a refill recorded BEFORE the last loot does not block (refilledAt < lootedAt)', isRefillDue(rec(at(16), at(8)), at(23)), '');

// --- (4) fairness: distance / building / open -------------------------------
const far = (px, py) => canRefill(rec(D1_0900), '3:f2', at(8), px, py, -1, null);
check('4 player on top of the container (0m): no refill', !far(100, 100), '');
check('4 player 59m away: no refill', !far(159, 100), '');
check('4 player exactly 60m away: no refill (must be >60m)', !far(160, 100), '');
check('4 player 61m away: refill', far(161, 100), '');
check('4 player 500m away: refill', far(600, 600), '');
check('4 same building as the container: no refill even 500m away', !canRefill(rec(D1_0900), '3:f2', at(8), 600, 600, 3, null), '');
check('4 a different building: refill', canRefill(rec(D1_0900), '3:f2', at(8), 600, 600, 4, null), '');
check('4 outside (building -1): refill', canRefill(rec(D1_0900), '3:f2', at(8), 600, 600, -1, null), '');
check('4 the open container: no refill even when due and far', !canRefill(rec(D1_0900), '3:f2', at(8), 600, 600, -1, '3:f2'), '');
check('4 a different open container: refill', canRefill(rec(D1_0900), '3:f2', at(8), 600, 600, -1, '3:f5'), '');
check('4 not due yet: no refill even when far away', !canRefill(rec(D1_0900), '3:f2', at(2), 600, 600, -1, null), '');

// --- (5) refill quantity + fresh rolls ----------------------------------------
check('5 10 rolled -> 6 on Normal (60%)', refillTargetCount(10, DIFFICULTY.normal.lootMult) === 6, refillTargetCount(10, 1));
check('5 3 rolled -> 2 on Normal (round 1.8)', refillTargetCount(3, DIFFICULTY.normal.lootMult) === 2, refillTargetCount(3, 1));
check('5 1 rolled -> 1 on Normal (never 0 when something rolled)', refillTargetCount(1, DIFFICULTY.normal.lootMult) === 1, refillTargetCount(1, 1));
check('5 0 rolled -> 0 (empty stays empty)', refillTargetCount(0, DIFFICULTY.normal.lootMult) === 0, refillTargetCount(0, 1));
check('5 5 rolled -> 3 on Normal', refillTargetCount(5, DIFFICULTY.normal.lootMult) === 3, refillTargetCount(5, 1));
check('5 10 rolled -> 9 on Easy (60% then x1.5)', refillTargetCount(10, DIFFICULTY.easy.lootMult) === 9, refillTargetCount(10, 1.5));
check('5 10 rolled -> 4 on Hard (60% then x0.7)', refillTargetCount(10, DIFFICULTY.hard.lootMult) === 4, refillTargetCount(10, 0.7));
check('5 4 rolled -> 1 on Hard (60% = 2, then x0.7 = 1)', refillTargetCount(4, DIFFICULTY.hard.lootMult) === 1, refillTargetCount(4, 0.7));
check('5 refillSeed is deterministic', refillSeed(12345, at(8)) === refillSeed(12345, at(8)), '');
check('5 refillSeed changes with the refill time', refillSeed(12345, at(8)) !== refillSeed(12345, at(8, 0, 1)), '');
check('5 refillSeed changes with the container', refillSeed(12345, at(8)) !== refillSeed(54321, at(8)), '');
// The refill roll is a REAL roll from the same table, re-rolled fresh.
check('5 a refill roll only holds entries of its own table (fridge)', (() => {
  for (let s = 0; s < 50; s++) {
    const items = rollLoot('fridge', mulberry32(refillSeed(777, at(8) + s * 61)), at(8));
    const ok = LOOT_TABLES.fridge.entries.map((e) => e.id);
    if (!items.every((it) => ok.includes(it.defId))) return false;
  }
  return true;
})(), '');
check('5 refill rolls at different times differ (fresh re-roll, not the first roll again)', (() => {
  const sets = new Set();
  for (let s = 0; s < 20; s++) {
    const items = rollLoot('fridge', mulberry32(refillSeed(777, at(8) + s * 61)), at(8));
    sets.add(items.map((it) => it.defId).sort().join(','));
  }
  return sets.size >= 5;
})(), '');
check('5 the police override still rolls the armoury table on refill', (() => {
  for (let s = 0; s < 20; s++) {
    const items = rollLoot('desk', mulberry32(refillSeed(999, at(8) + s * 37)), at(8), POLICE_LOOT);
    const ok = POLICE_LOOT.entries.map((e) => e.id);
    if (!items.every((it) => ok.includes(it.defId))) return false;
  }
  return true;
})(), '');

// --- (6) save / load ----------------------------------------------------------
// A realistic mid-run save (same shape as check_e2e's sampleSave).
function sampleSave() {
  return {
    version: SAVE_VERSION,
    savedAt: Date.now(),
    difficulty: 'normal',
    run: {
      runSeed: 12345,
      clockMin: 9 * 60 + 137, // Day 1, 11:17
      kills: 5,
      player: { x: 100, y: 200, facing: 1, health: 80, hunger: 60, thirst: 40, fatigue: 30, bodyTemp: 37, wetness: 0, panic: 0, sneaking: false },
      character: { occupationId: 'firefighter', traitIds: ['strong'], shirtColor: 0x3a3a44, accentColor: 0xa83838 },
      skills: { strength: { level: 3, xp: 45 }, fitness: { level: 2, xp: 0 } },
      inventory: {
        items: [makeItem('katana'), makeItem('canned_food'), makeItem('water')],
        wornBackpack: -1,
        wornOuter: -1,
        equippedWeapon: 0,
        baseCapacity: 15,
      },
      medical: { wounds: [], nextWoundId: 1, pain: 0, painkillerUntilMin: 0, antibioticsUntilMin: 0, knox: null, foodPoisonUntilMin: 0 },
      zombies: [{ x: 110, y: 210, hp: 50, maxHp: 50, type: 'shambler', walk: 1, chase: 2.2, horde: 0, state: 'wander', targetX: 0, targetY: 0, retarget: 0, attackCd: 0, stuck: 0, stuckX: 0, stuckY: 0, stuckT: 0, phase: 0, shirt: 0, pants: 0, seed: 1, deathT: 0, carHitCd: 0, faceX: 0, faceY: 0, losT: 0, los: false, lastSeenX: 0, lastSeenY: 0, loseT: 0, invX: 0, invY: 0, invT: 0 }],
      hordes: [{ cx: 500, cy: 500, tx: 500, ty: 500, retarget: 0, radius: 10 }],
      pickups: [{ x: 105, y: 205, defId: 'canned_food', taken: false }],
      groundItems: [{ x: 106, y: 206, item: makeItem('water') }],
      containerLoot: [['3:f2', [makeItem('bandage')]]],
      containerLooted: [['3:f2', { lootedAt: 540, refilledAt: null, x: 100, y: 200 }]],
      doorOpen: [['3', true]],
      interiors: [],
      barricades: [['3', { planks: 2, plankHp: 30, doorHp: 80 }]],
      built: [{ x: 120, y: 210, kind: 'wall', loot: [] }],
      plots: [['130,220', { x: 130, y: 220, crop: 'cabbage', progress: 0.3, water: 40, dryDays: 0, dead: false }]],
      generators: [{ x: 140, y: 230, fuel: 5, on: true }],
      cars: [{ x: 150, y: 240, angle: 0.5, speed: 0, type: 'sedan', engine: 80, body: 90, fuel: 20, locked: false, keyKind: 'ignition', hasKey: true, hotwired: false, started: false, lights: false, flatTires: 0, trunk: [makeItem('gasoline')], lowWarned: false, color: 0x808080 }],
      driving: -1,
      fuelPumps: [{ x: 150, y: 240, poiIdx: 2, supply: 400 }],
      radioOn: true,
      radioMin: 3,
      lastForecastDay: 1,
      helicopter: { nextEventMin: 6 * 1440 + 600, nextEventIndex: 0, warned: false, flight: null },
    },
  };
}
check('6 a save with containerLooted validates', validateSave(sampleSave()) !== null, '');
check('6 loot times survive a JSON round-trip', (() => {
  const back = validateSave(JSON.parse(JSON.stringify(sampleSave())));
  if (!back) return false;
  const e = back.run.containerLooted?.[0];
  return e?.[0] === '3:f2' && e?.[1].lootedAt === 540 && e?.[1].refilledAt === null && e?.[1].x === 100;
})(), '');
check('6 an old save WITHOUT containerLooted still validates (migrates as never looted)', (() => {
  const old = sampleSave();
  delete old.run.containerLooted;
  return validateSave(old) !== null;
})(), '');
check('6 a save with a string refilledAt is rejected', (() => {
  const bad = sampleSave();
  bad.run.containerLooted = [['3:f2', { lootedAt: 540, refilledAt: 'soon', x: 100, y: 200 }]];
  return validateSave(bad) === null;
})(), '');
check('6 a save with a string lootedAt is rejected', (() => {
  const bad = sampleSave();
  bad.run.containerLooted = [['3:f2', { lootedAt: 'day 1', refilledAt: null, x: 100, y: 200 }]];
  return validateSave(bad) === null;
})(), '');
check('6 a save with containerLooted as an object (not pairs) is rejected', (() => {
  const bad = sampleSave();
  bad.run.containerLooted = { '3:f2': { lootedAt: 540, refilledAt: null, x: 100, y: 200 } };
  return validateSave(bad) === null;
})(), '');
check('6 a save with a string x is rejected', (() => {
  const bad = sampleSave();
  bad.run.containerLooted = [['3:f2', { lootedAt: 540, refilledAt: null, x: 'far', y: 200 }]];
  return validateSave(bad) === null;
})(), '');
check('6 a save with a non-pair entry is rejected', (() => {
  const bad = sampleSave();
  bad.run.containerLooted = [['3:f2']];
  return validateSave(bad) === null;
})(), '');

// --- (7) wiring ---------------------------------------------------------------
check('7 MapScene imports the loot-respawn module', scene.includes("from '../lootRespawn'"), '');
check('7 the sweep is called in all 3 update branches (asleep / driving / walking)', (scene.match(/this\.tickLootRespawn\(\);/g) || []).length === 3, (scene.match(/this\.tickLootRespawn\(\);/g) || []).length);
check('7 the sleeping branch runs the sweep (sleeping counts toward the 7 days)', (() => {
  const i = scene.indexOf('flies while asleep too');
  return i > 0 && scene.slice(i, i + 250).includes('this.tickLootRespawn()');
})(), '');
check('7 the driving branch runs the sweep', (() => {
  const i = scene.indexOf('flies while driving too');
  return i > 0 && scene.slice(i, i + 250).includes('this.tickLootRespawn()');
})(), '');
check('7 taking an item records the loot — both take paths (single + take-all), guarded by openContainer', (() => {
  // definition + transferSelected + transferAll (fix-interact-loot B6:
  // "Lấy tất cả" is a second take path, so it records the loot too)
  const calls = (scene.match(/markContainerLooted\(/g) || []).length;
  return calls === 3 && scene.includes('if (this.openContainer) this.markContainerLooted(');
})(), `markContainerLooted( occurrences: ${(scene.match(/markContainerLooted\(/g) || []).length}`);
check('7 the take-all path also records the loot (only when it actually took something)', (() => {
  const i = scene.indexOf('private transferAll');
  const body = scene.slice(i, i + 1500);
  return body.includes('if (taken > 0 && this.openContainer)') && body.includes('markContainerLooted');
})(), '');
check('7 the take hook sits in the take-from-container branch (not the store branch)', (() => {
  const i = scene.indexOf('private transferSelected');
  const body = scene.slice(i, i + 2000);
  const take = body.indexOf("contItems.splice(this.selIndex, 1)");
  const mark = body.indexOf('markContainerLooted');
  return take > 0 && mark > take && mark < body.indexOf('Đã cất:');
})(), '');
check('7 create() resets the looted map + the sweep watermark', (() => {
  const i = scene.indexOf('create(): void {');
  const body = scene.slice(i, i + 9000);
  return body.includes('this.containerLooted = new Map();') && body.includes('this.lastLootRespawnHour = -1;');
})(), '');
check('7 collectSaveData serialises the looted map', scene.includes('containerLooted: [...this.containerLooted.entries()]'), '');
check('7 applySaveData restores it, missing field -> empty map (old-save migration)', scene.includes('r.containerLooted ?? []'), '');
check('7 save.ts declares the optional containerLooted field', saveSrc.includes('containerLooted?: [string, LootedContainer][]'), '');
check('7 dismantling a container drops its loot record', (() => {
  const i = scene.indexOf("} else if (a.kind === 'dismantle' && a.bIdx !== undefined && a.furnId) {");
  return i > 0 && scene.slice(i, i + 1500).includes('this.containerLooted.delete(');
})(), '');
check('7 the sweep iterates ONLY the looted map (never crates / trunks)', (() => {
  const i = scene.indexOf('private tickLootRespawn');
  const body = scene.slice(i, i + 1200);
  return body.includes('for (const [key, rec] of this.containerLooted)') && !body.includes('built') && !body.includes('trunk');
})(), '');
check('7 the refill uses the same table + police override', (() => {
  const i = scene.indexOf('private refillContainer');
  const body = scene.slice(i, i + 2500);
  return body.includes('POLICE_LOOT') && body.includes('rollLoot(type, rng, this.clockMin, override)');
})(), '');
check('7 the refill REPLACES the old contents and stamps the refill time', (() => {
  const i = scene.indexOf('private refillContainer');
  const body = scene.slice(i, i + 2500);
  return body.includes('this.containerLoot.set(key, items);') && body.includes('rec.refilledAt = this.clockMin;');
})(), '');
check('7 an empty refill does NOT consume the slot (returns before the stamp)', (() => {
  const i = scene.indexOf('private refillContainer');
  const body = scene.slice(i, i + 2500);
  const emptyReturn = body.indexOf('if (items.length === 0) return;');
  const stamp = body.indexOf('rec.refilledAt = this.clockMin;');
  return emptyReturn > 0 && stamp > emptyReturn;
})(), '');

// --- (8) full 30-day simulation (the real pure functions) --------------------
check('8 30-day walk: first refill is exactly day 8 09:00, never before', (() => {
  let r = rec(D1_0900);
  let firstDue = -1;
  for (let t = D1_0900; t <= at(30); t += 60) {
    if (canRefill(r, '3:f2', t, 1000, 1000, -1, null)) {
      firstDue = t;
      break;
    }
  }
  return firstDue === at(8);
})(), '');
check('8 30-day walk: no second refill while unlooted (day 8 -> day 30)', (() => {
  let r = rec(D1_0900, at(8));
  for (let t = at(8) + 60; t <= at(30); t += 60) {
    if (canRefill(r, '3:f2', t, 1000, 1000, -1, null)) return false;
  }
  return true;
})(), '');
check('8 re-loot day 16 re-arms the refill for exactly day 23 09:00', (() => {
  let r = rec(at(16), at(8));
  let firstDue = -1;
  for (let t = at(16); t <= at(30); t += 60) {
    if (canRefill(r, '3:f2', t, 1000, 1000, -1, null)) {
      firstDue = t;
      break;
    }
  }
  return firstDue === at(23);
})(), '');
check('8 sleeping 7 days in the same house: no refill while the player is inside', (() => {
  // the player loots a container in building 3, then sleeps there
  let r = rec(D1_0900, null, 100, 100);
  for (let t = D1_0900; t <= at(15); t += 60) {
    // player inside building 3, ~7m from the container
    if (canRefill(r, '3:f2', t, 105, 105, 3, null)) return false;
  }
  return true;
})(), '');
check('8 ...but the moment the player leaves the house, the due container refills', (() => {
  let r = rec(D1_0900, null, 100, 100);
  return canRefill(r, '3:f2', at(15), 1000, 1000, -1, null);
})(), '');
check('8 an open container does not refill even 7 days later', (() => {
  let r = rec(D1_0900, null, 100, 100);
  return !canRefill(r, '3:f2', at(20), 1000, 1000, -1, '3:f2');
})(), '');

console.log(fail === 0 ? `\nALL LOOT RESPAWN CHECKS PASSED (${total} asserts)` : `\n${fail}/${total} LOOT RESPAWN CHECKS FAILED`);
process.exit(fail === 0 ? 0 : 1);
