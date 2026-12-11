// loop13-dogfetch check (node, no browser): the tamed dog fetches
// loot — Shift+[E] (or the dog-modal button) sends a tamed dog to
// the nearest unlooted outdoor source (corpse / supply drop within
// 30 m), it takes 1 light item that fits its 4 kg bag, runs back
// and hands it to the player (into the player's bag if it fits,
// else it stays in the dog's bag). While fetching the dog still
// barks, still gets hungry and can die / walk away; a half-finished
// fetch does NOT survive save/load (the dog returns to follow, the
// cooldown does). Runtime test of the pure module
// src/renderer3d/dog3d.ts (bundled with esbuild, same pattern as
// check_dog3d.mjs) + static wiring asserts on worldSim3d.ts /
// main3d.ts / index.html / 3d.html / autotest3d.ts.
//
// What it pins (numbers are NEW design, NOT vanilla — B42 has no
// tameable companion dog, so nothing here is "vanilla-correct"):
// - sources: corpse (not fully looted, not expired) + unopened
//   supply drop, OUTDOORS only (outside any building footprint —
//   the dog's isBlocked is the building footprint + water, so it
//   can never enter a house), same zone, within 30 m of the player,
//   nearest first;
// - pick: the LIGHTEST item of which 1 unit fits the dog's remaining
//   bag room; ties take the earlier stack; null when nothing fits;
// - gate: tamed + alive + not already fetching + hunger > 25 +
//   cooldown 1 game hour since the last send + player on the ground
//   floor (the dog never climbs stairs);
// - fetch: phase go (walk to the source, arrive < 3.5 m) -> take 1
//   item -> phase back (walk to the player, < 3.5 m) -> deliver;
//   30 s real-time timeout per fetch (both legs share one clock);
//   bark / bite / death still flow through tickDog3D while fetching;
// - delivery: player's bag if it fits, else the item stays in the
//   dog's bag ('bag' — the modal take path, never dropped on the
//   ground, never lost silently);
// - [E]: 'dog-fetch' priority 14, Shift+[E] only, group companion;
//   plain [E] still opens the dog modal (entry 'dog', priority 15)
//   — the ONLY way to feed the dog; the 'dog' prompt hints
//   "Shift+[E] sai đi lượm" when a fetch is possible;
// - save: `fetch` lives in RAM only (merge drops it, the save
//   fragment strips it); `fetchReadyAtAbsMin` survives save/load;
//   hunger-walk-away and release cancel an in-progress fetch.
// Fail-on-old: FAILS on master 8fdb5ee (no fetch in dog3d.ts).
// Run: node scripts/check_dogfetch3d.mjs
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

// --- bundle the pure module (fail-on-old: no fetch on master 8fdb5ee) ---
const out = join(tmpdir(), 'check-dogfetch3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-dogfetch3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: dog3d module missing/unbundlable (old code has no dog fetch): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.tickDogFetch3D !== 'function' || typeof M.tryFetchCommand3D !== 'function' || typeof M.pickFetchItem3D !== 'function') {
  console.log('FAIL: dog3d fetch exports missing (tickDogFetch3D / tryFetchCommand3D / pickFetchItem3D)');
  process.exit(1);
}
const {
  DOG3D,
  canFetch3D, cancelFetch3D, dogBagAdd3D, dogBagWeightKg3D, fetchBagRoomKg3D,
  fetchBlockReason3D, mergeDogSave, newDog3D, pickFetchItem3D, registerDogInteracts,
  releaseDog3D, startFetch3D, tickDogFetch3D, tickDogHunger3D, tryFetchCommand3D,
  clearInteracts, interactPrompt, resolveInteract,
} = M;

const rng = () => 0.5;
const noZombies = [];
const noBlock = () => false;

// --- 1. constants -----------------------------------------------------------
check('DOG3D fetch constants: radius 30 / cooldown 60 min / minHunger 25 / arrive+deliver 3.5 m / timeout 30 s',
  DOG3D.fetchRadius === 30 && DOG3D.fetchCooldownMin === 60 && DOG3D.fetchMinHunger === 25
  && DOG3D.fetchArriveDist === 3.5 && DOG3D.fetchDeliverDist === 3.5 && DOG3D.fetchTimeoutSec === 30,
  JSON.stringify({ r: DOG3D.fetchRadius, cd: DOG3D.fetchCooldownMin, h: DOG3D.fetchMinHunger, a: DOG3D.fetchArriveDist, d: DOG3D.fetchDeliverDist, t: DOG3D.fetchTimeoutSec }));

// --- 2. pickFetchItem3D ------------------------------------------------------
{
  const w = (id) => ({ water_bottle: 0.5, canned_food: 0.9, bandage: 0.1, hammer: 2.5 }[id] ?? 0.2);
  const loot = [
    { id: 'hammer', qty: 1 },
    { id: 'canned_food', qty: 2 },
    { id: 'water_bottle', qty: 1 },
    { id: 'bandage', qty: 3 },
  ];
  check('pickFetchItem3D: lightest item that fits (bandage 0.1 kg), not the first stack',
    pickFetchItem3D(loot, w, 4) === 'bandage', pickFetchItem3D(loot, w, 4) ?? 'null');
  check('pickFetchItem3D: room 0.6 kg -> bandage still (lightest that fits)',
    pickFetchItem3D(loot, w, 0.6) === 'bandage', pickFetchItem3D(loot, w, 0.6) ?? 'null');
  check('pickFetchItem3D: room 0.05 kg -> null (nothing fits)',
    pickFetchItem3D(loot, w, 0.05) === null, String(pickFetchItem3D(loot, w, 0.05)));
  check('pickFetchItem3D: empty loot -> null',
    pickFetchItem3D([], w, 4) === null, '');
  check('pickFetchItem3D: tie on weight takes the earlier stack',
    pickFetchItem3D([{ id: 'a', qty: 1 }, { id: 'b', qty: 1 }], () => 0.3, 4) === 'a', '');
  check('pickFetchItem3D: qty 0 stacks are skipped',
    pickFetchItem3D([{ id: 'a', qty: 0 }, { id: 'b', qty: 1 }], () => 0.3, 4) === 'b', '');
}

// --- 3. bag room + gate -------------------------------------------------------
{
  const d = newDog3D(1, 0, 0, 'hoang-cau', rng);
  d.tamed = true;
  check('fetchBagRoomKg3D: empty bag -> full 4 kg',
    Math.abs(fetchBagRoomKg3D(d, () => 0.2) - DOG3D.bagCapKg) < 1e-9, String(fetchBagRoomKg3D(d, () => 0.2)));
  dogBagAdd3D(d.bag, 'canned_food', 1, () => 0.9);
  check('fetchBagRoomKg3D: 0.9 kg used -> 3.1 kg left',
    Math.abs(fetchBagRoomKg3D(d, () => 0.9) - 3.1) < 1e-9, String(fetchBagRoomKg3D(d, () => 0.9)));
  check('fetchBagRoomKg3D: never negative (over-cap bag clamps to 0)',
    fetchBagRoomKg3D(d, () => 99) === 0, String(fetchBagRoomKg3D(d, () => 99)));
}
{
  const mk = (over = {}) => {
    const d = newDog3D(2, 0, 0, 'hoang-cau', rng);
    d.tamed = true;
    d.hunger = 100;
    Object.assign(d, over);
    return d;
  };
  check('fetchBlockReason3D: wild dog -> "chưa thuần"',
    fetchBlockReason3D({ ...mk(), tamed: false }, 0, 0) === 'chưa thuần', '');
  check('fetchBlockReason3D: happy tamed dog -> null (can fetch)',
    fetchBlockReason3D(mk(), 0, 0) === null && canFetch3D(mk(), 0, 0) === true, '');
  check('fetchBlockReason3D: already fetching -> "đang đi lượm"',
    fetchBlockReason3D(mk({ fetch: { phase: 'go', key: 'corpse:1', label: 'Xác', tx: 5, tz: 0, zone: 'hoang-cau', elapsed: 0 } }), 0, 0) === 'đang đi lượm', '');
  check('fetchBlockReason3D: hunger 25 -> "đói" (needs > 25)',
    fetchBlockReason3D(mk({ hunger: 25 }), 0, 0) === 'đói', '');
  check('fetchBlockReason3D: hunger 26 -> null',
    fetchBlockReason3D(mk({ hunger: 26 }), 0, 0) === null, '');
  check('fetchBlockReason3D: cooldown not ready -> "đang nghỉ"',
    fetchBlockReason3D(mk({ fetchReadyAtAbsMin: 500 }), 100, 0) === 'đang nghỉ', '');
  check('fetchBlockReason3D: cooldown exactly reached -> null',
    fetchBlockReason3D(mk({ fetchReadyAtAbsMin: 100 }), 100, 0) === null, '');
  check('fetchBlockReason3D: player upstairs -> "trên tầng"',
    fetchBlockReason3D(mk(), 0, 1) === 'trên tầng', '');
  check('fetchBlockReason3D: dead dog -> "chưa thuần" (not fetchable)',
    fetchBlockReason3D({ ...mk(), alive: false }, 0, 0) === 'chưa thuần', '');
}

// --- 4. start / cancel ---------------------------------------------------------
{
  const d = newDog3D(3, 0, 0, 'hoang-cau', rng);
  d.tamed = true;
  const src = { key: 'corpse:7', label: 'Xác zombie', x: 10, z: 0, zone: 'hoang-cau', d: 10 };
  startFetch3D(d, src, 1000);
  check('startFetch3D: fetch phase go + source + cooldown now+60',
    d.fetch?.phase === 'go' && d.fetch?.key === 'corpse:7' && d.fetch?.tx === 10 && d.fetch?.tz === 0
    && d.fetch?.zone === 'hoang-cau' && d.fetchReadyAtAbsMin === 1060,
    JSON.stringify(d.fetch));
  check('startFetch3D: dog can no longer fetch while fetching',
    canFetch3D(d, 1000, 0) === false && fetchBlockReason3D(d, 1000, 0) === 'đang đi lượm', '');
  cancelFetch3D(d);
  check('cancelFetch3D: clears fetch but keeps the cooldown',
    d.fetch === undefined && d.fetchReadyAtAbsMin === 1060, String(d.fetchReadyAtAbsMin));
  cancelFetch3D(d);
  check('cancelFetch3D: no-op on a dog not fetching', d.fetch === undefined, '');
}

// --- 5. tickDogFetch3D state machine -------------------------------------------
{
  const mkFetchCtx = (over = {}) => ({
    px: 0, pz: 0,
    zombies: noZombies,
    isBlocked: noBlock,
    takeFromSource: (dd, key) => 'water_bottle',
    deliverToPlayer: (dd, itemId) => 'player',
    toast: () => {},
    itemName: (id) => id,
    ...over,
  });
  // go: dog walks to the source (10 m away), takes 1 item, phase back.
  const d = newDog3D(4, 0, 0, 'hoang-cau', rng);
  d.tamed = true;
  startFetch3D(d, { key: 'corpse:7', label: 'Xác zombie', x: 10, z: 0, zone: 'hoang-cau', d: 10 }, 0);
  let took = 0;
  let ev;
  for (let i = 0; i < 200 && d.fetch?.phase === 'go'; i++) {
    ev = tickDogFetch3D(d, 0.1, mkFetchCtx({ takeFromSource: (dd, key) => { took++; return 'water_bottle'; } }));
  }
  check('tickDogFetch3D go: dog reaches the source and takes 1 item, phase -> back',
    d.fetch?.phase === 'back' && d.fetch?.itemId === 'water_bottle' && took === 1,
    `phase=${d.fetch?.phase} item=${d.fetch?.itemId} took=${took}`);
  check('tickDogFetch3D go: not finished yet (fetchEnded false while walking back)',
    ev?.fetchEnded === false, String(ev?.fetchEnded));
  // back: dog walks back to the player, delivers, fetch ends.
  let delivered = 0;
  for (let i = 0; i < 200 && d.fetch; i++) {
    ev = tickDogFetch3D(d, 0.1, mkFetchCtx({ deliverToPlayer: (dd, id) => { delivered++; return 'player'; } }));
  }
  check('tickDogFetch3D back: dog returns and delivers, fetch ends',
    d.fetch === undefined && delivered === 1 && ev?.fetchEnded === true,
    `fetch=${String(d.fetch)} delivered=${delivered} ended=${String(ev?.fetchEnded)}`);
  // back with a full player bag: item stays in the dog bag ('bag').
  const d2 = newDog3D(5, 0, 0, 'hoang-cau', rng);
  d2.tamed = true;
  startFetch3D(d2, { key: 'supplydrop:3', label: 'Thùng tiếp tế', x: 6, z: 0, zone: 'hoang-cau', d: 6 }, 0);
  for (let i = 0; i < 200 && d2.fetch?.phase === 'go'; i++) tickDogFetch3D(d2, 0.1, mkFetchCtx());
  let bagResult = '';
  for (let i = 0; i < 200 && d2.fetch; i++) {
    ev = tickDogFetch3D(d2, 0.1, mkFetchCtx({ deliverToPlayer: (dd, id) => { bagResult = 'bag'; return 'bag'; } }));
  }
  check('tickDogFetch3D back: player bag full -> deliver returns "bag", fetch still ends',
    d2.fetch === undefined && bagResult === 'bag' && ev?.fetchEnded === true, bagResult);
  // take returns null (source emptied meanwhile): fetch ends, no item.
  const d3 = newDog3D(6, 0, 0, 'hoang-cau', rng);
  d3.tamed = true;
  startFetch3D(d3, { key: 'corpse:9', label: 'Xác zombie', x: 6, z: 0, zone: 'hoang-cau', d: 6 }, 0);
  let endedNull = false;
  for (let i = 0; i < 200 && d3.fetch; i++) {
    ev = tickDogFetch3D(d3, 0.1, mkFetchCtx({ takeFromSource: () => null }));
    if (ev.fetchEnded) endedNull = true;
  }
  check('tickDogFetch3D go: take null (source gone) -> fetch ends without an item',
    d3.fetch === undefined && endedNull === true, String(endedNull));
  // timeout: 30 s of walking with the source unreachable (blocked
  // everywhere) ends the fetch.
  const d4 = newDog3D(7, 0, 0, 'hoang-cau', rng);
  d4.tamed = true;
  startFetch3D(d4, { key: 'corpse:11', label: 'Xác zombie', x: 50, z: 0, zone: 'hoang-cau', d: 50 }, 0);
  let timedOut = false;
  for (let i = 0; i < 400 && d4.fetch; i++) {
    ev = tickDogFetch3D(d4, 0.1, mkFetchCtx({ isBlocked: () => true }));
    if (ev.fetchEnded) timedOut = true;
  }
  check('tickDogFetch3D: 30 s timeout ends the fetch (blocked source)',
    d4.fetch === undefined && timedOut === true && (d4.fetch ?? null) === null, String(timedOut));
  // death mid-fetch: fetch ends, died flows through.
  const d5 = newDog3D(8, 0, 0, 'hoang-cau', rng);
  d5.tamed = true;
  startFetch3D(d5, { key: 'corpse:13', label: 'Xác zombie', x: 6, z: 0, zone: 'hoang-cau', d: 6 }, 0);
  d5.alive = false;
  const ev5 = tickDogFetch3D(d5, 0.1, mkFetchCtx());
  check('tickDogFetch3D: dog dies mid-fetch -> died + fetchEnded, fetch cleared',
    ev5.died === true && ev5.fetchEnded === true && d5.fetch === undefined, JSON.stringify(ev5));
  // bark still works while fetching (tamed dog, zombie 10 m away).
  const d6 = newDog3D(9, 0, 0, 'hoang-cau', rng);
  d6.tamed = true;
  startFetch3D(d6, { key: 'corpse:15', label: 'Xác zombie', x: 6, z: 0, zone: 'hoang-cau', d: 6 }, 0);
  const zombie = { x: 10, z: 0, alive: true, hp: 100, state: 'walk' };
  const ev6 = tickDogFetch3D(d6, 0.1, mkFetchCtx({ zombies: [zombie] }));
  check('tickDogFetch3D: bark passes through while fetching (zombie 10 m)',
    ev6.bark === true && d6.fetch?.phase === 'go', `bark=${String(ev6.bark)} phase=${d6.fetch?.phase}`);
  // no fetch at all: tickDogFetch3D is a no-op.
  const d7 = newDog3D(10, 0, 0, 'hoang-cau', rng);
  d7.tamed = true;
  const ev7 = tickDogFetch3D(d7, 0.1, mkFetchCtx());
  check('tickDogFetch3D: dog not fetching -> no-op, fetchEnded false',
    ev7.fetchEnded === false && ev7.bark === false && ev7.died === false, JSON.stringify(ev7));
}

// --- 6. tryFetchCommand3D (mock host) -------------------------------------------
{
  const makeWorld = (over = {}) => {
    const toasts = [];
    const dog = newDog3D(20, 1, 0, 'hoang-cau', rng);
    dog.tamed = true;
    dog.hunger = 100;
    const srcs = over.srcs ?? [{ key: 'corpse:1', label: 'Xác zombie', x: 8, z: 0, zone: 'hoang-cau', d: 8 }];
    const host = {
      nearestDog: (_x, _z) => ('dog' in over ? over.dog : dog),
      feed: () => ({ ok: true }),
      itemWeight: over.itemWeight ?? (() => 0.2),
      openModal: () => {},
      removeItem: () => true,
      addXp: () => {},
      chime: () => {},
      toast: (m) => { toasts.push(m); },
      persist: () => {},
      nowAbsMin: () => over.nowAbsMin ?? 0,
      fetchSources: (_x, _z, _r) => srcs,
      startFetch: (dd, src) => { startFetch3D(dd, src, over.nowAbsMin ?? 0); },
    };
    const ctx = {
      px: 0, pz: 0, floor: over.floor ?? 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: true,
      countItem: () => 0,
      dog: host,
    };
    return { toasts, dog, host, ctx, srcs };
  };
  const w1 = makeWorld();
  check('tryFetchCommand3D: happy path sends the dog, toasts "chạy đi lượm"',
    tryFetchCommand3D(w1.ctx) === true && w1.dog.fetch?.phase === 'go'
    && w1.toasts.some((m) => m.includes('chạy đi lượm')), w1.toasts.join(' | '));
  const w2 = makeWorld({ dog: null });
  check('tryFetchCommand3D: no dog near -> false, no toast',
    tryFetchCommand3D(w2.ctx) === false && w2.toasts.length === 0, '');
  const w3 = makeWorld();
  w3.dog.tamed = false;
  check('tryFetchCommand3D: wild dog -> true + "chưa thuần" toast, no fetch',
    tryFetchCommand3D(w3.ctx) === true && w3.dog.fetch === undefined
    && w3.toasts.some((m) => m.includes('chưa thuần')), w3.toasts.join(' | '));
  const w4 = makeWorld();
  w4.dog.hunger = 10;
  check('tryFetchCommand3D: hungry dog (10) -> true + "đói" toast, no fetch',
    tryFetchCommand3D(w4.ctx) === true && w4.dog.fetch === undefined
    && w4.toasts.some((m) => m.includes('đói')), w4.toasts.join(' | '));
  const w5 = makeWorld({ nowAbsMin: 100 });
  w5.dog.fetchReadyAtAbsMin = 500;
  check('tryFetchCommand3D: on cooldown -> true + "nghỉ" toast, no fetch',
    tryFetchCommand3D(w5.ctx) === true && w5.dog.fetch === undefined
    && w5.toasts.some((m) => m.includes('nghỉ')), w5.toasts.join(' | '));
  const w6 = makeWorld({ srcs: [] });
  check('tryFetchCommand3D: no sources near -> true + "Không có xác zombie hay thùng tiếp tế" toast',
    tryFetchCommand3D(w6.ctx) === true && w6.dog.fetch === undefined
    && w6.toasts.some((m) => m.includes('Không có xác zombie hay thùng tiếp tế')), w6.toasts.join(' | '));
  // Túi đầy đúng 4 kg: 1 búa (2,5) + 1 đồ hộp (1,5). dogBagAdd3D
  // chặn cả lô khi quá tải nên không nhét 2 búa (5 kg) được — phải
  // xếp vừa khít cap như người chơi thật.
  const w7 = makeWorld({ itemWeight: (id) => (id === 'hammer' ? 2.5 : id === 'canned_food' ? 1.5 : 0.2) });
  dogBagAdd3D(w7.dog.bag, 'hammer', 1, () => 2.5);
  dogBagAdd3D(w7.dog.bag, 'canned_food', 1, () => 1.5);
  check('tryFetchCommand3D: dog bag full (5 kg > 4) -> true + "Túi của" + "đã đầy" toast',
    tryFetchCommand3D(w7.ctx) === true && w7.dog.fetch === undefined
    && w7.toasts.some((m) => m.includes('Túi của') && m.includes('đã đầy')), w7.toasts.join(' | '));
  const w8 = makeWorld({ floor: 1 });
  check('tryFetchCommand3D: player upstairs -> true + "cầu thang" toast, no fetch',
    tryFetchCommand3D(w8.ctx) === true && w8.dog.fetch === undefined
    && w8.toasts.some((m) => m.includes('cầu thang')), w8.toasts.join(' | '));
}

// --- 7. [E] resolve: Shift+[E] wins, plain [E] stays the modal ------------------
{
  clearInteracts();
  registerDogInteracts();
  const dog = newDog3D(30, 1, 0, 'hoang-cau', rng);
  dog.tamed = true;
  dog.hunger = 100;
  const src = { key: 'corpse:1', label: 'Xác zombie', x: 8, z: 0, zone: 'hoang-cau', d: 8 };
  const host = {
    nearestDog: () => dog,
    feed: () => ({ ok: true }),
    itemWeight: () => 0.2,
    openModal: () => {},
    removeItem: () => true,
    addXp: () => {},
    chime: () => {},
    toast: () => {},
    persist: () => {},
    nowAbsMin: () => 0,
    fetchSources: () => [src],
    startFetch: (dd, s) => { startFetch3D(dd, s, 0); },
  };
  const baseCtx = {
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
    fishing: null, shiftHeld: false,
    countItem: () => 0,
    dog: host,
  };
  const rShift = resolveInteract({ ...baseCtx, shiftHeld: true });
  check('resolve Shift+[E]: dog-fetch (priority 14) wins when a fetch is possible',
    rShift?.entry.id === 'dog-fetch', rShift?.entry.id ?? 'null');
  const pShift = interactPrompt({ ...baseCtx, shiftHeld: true });
  check('resolve Shift+[E]: prompt names the dog + the source',
    pShift.includes('Sai') && pShift.includes(dog.name) && pShift.includes('Xác zombie'), pShift);
  const rPlain = resolveInteract({ ...baseCtx, shiftHeld: false });
  check('resolve plain [E]: dog (priority 15) wins — the modal path is untouched',
    rPlain?.entry.id === 'dog', rPlain?.entry.id ?? 'null');
  const pPlain = interactPrompt({ ...baseCtx, shiftHeld: false });
  check('resolve plain [E]: dog prompt hints "Shift+[E] sai đi lượm" when fetchable',
    pPlain.includes('Shift+[E] sai đi lượm'), pPlain);
  // No sources near: Shift+[E] falls through to the plain dog entry.
  const hostNoSrc = { ...host, fetchSources: () => [] };
  const rNoSrc = resolveInteract({ ...baseCtx, shiftHeld: true, dog: hostNoSrc });
  check('resolve Shift+[E] with no sources: falls back to dog (modal), no fetch entry',
    rNoSrc?.entry.id === 'dog', rNoSrc?.entry.id ?? 'null');
  // Dog already fetching: Shift+[E] falls back to dog too.
  dog.fetch = { phase: 'go', key: 'corpse:1', label: 'Xác zombie', tx: 8, tz: 0, zone: 'hoang-cau', elapsed: 0 };
  const rBusy = resolveInteract({ ...baseCtx, shiftHeld: true });
  check('resolve Shift+[E] while fetching: falls back to dog (modal)',
    rBusy?.entry.id === 'dog', rBusy?.entry.id ?? 'null');
  clearInteracts();
}

// --- 8. save: fetch drops, cooldown survives -----------------------------------
{
  const merged = mergeDogSave([], [
    {
      id: 40, x: 5, z: 5, zone: 'hoang-cau', tamed: true, hunger: 80, hp: 25,
      fetch: { phase: 'go', key: 'corpse:1', label: 'Xác', tx: 8, tz: 0, zone: 'hoang-cau', elapsed: 3 },
      fetchReadyAtAbsMin: 1234,
    },
  ], 'hoang-cau', () => true);
  check('mergeDogSave: drops an in-progress fetch (no kẹt state after load)',
    merged.length === 1 && merged[0].fetch === undefined, JSON.stringify(merged[0].fetch));
  check('mergeDogSave: keeps fetchReadyAtAbsMin (cooldown survives load)',
    merged.length === 1 && merged[0].fetchReadyAtAbsMin === 1234, String(merged[0].fetchReadyAtAbsMin));
  const mergedBad = mergeDogSave([], [
    { id: 41, x: 5, z: 5, zone: 'hoang-cau', tamed: true, fetchReadyAtAbsMin: -5 },
    { id: 42, x: 6, z: 6, zone: 'hoang-cau', tamed: true, fetchReadyAtAbsMin: 'soon' },
  ], 'hoang-cau', () => true);
  check('mergeDogSave: invalid fetchReadyAtAbsMin (negative / non-number) -> 0',
    mergedBad.length === 2 && mergedBad[0].fetchReadyAtAbsMin === 0 && mergedBad[1].fetchReadyAtAbsMin === 0,
    JSON.stringify(mergedBad.map((d) => d.fetchReadyAtAbsMin)));
  const d = newDog3D(43, 0, 0, 'hoang-cau', rng);
  d.tamed = true;
  startFetch3D(d, { key: 'corpse:1', label: 'Xác', x: 5, z: 0, zone: 'hoang-cau', d: 5 }, 0);
  releaseDog3D(d);
  check('releaseDog3D: cancels an in-progress fetch',
    d.fetch === undefined && d.tamed === false, '');
  const d2 = newDog3D(44, 0, 0, 'hoang-cau', rng);
  d2.tamed = true;
  startFetch3D(d2, { key: 'corpse:1', label: 'Xác', x: 5, z: 0, zone: 'hoang-cau', d: 5 }, 0);
  d2.hunger = 8; // one hourly tick (-8) hits 0 -> walks away
  const left = tickDogHunger3D(d2);
  check('tickDogHunger3D: walking away from hunger cancels the fetch',
    left === 'left' && d2.fetch === undefined && d2.tamed === false, String(left));
}

// --- 9. static wiring ------------------------------------------------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const worldSim3dSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8');
const dog3dSrc = readFileSync('src/renderer3d/dog3d.ts', 'utf8');
const indexHtml = readFileSync('index.html', 'utf8');
const html3d = readFileSync('3d.html', 'utf8');
const autotest3d = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
check('worldSim tickDogs drives the fetch (tickDogFetch3D) when dog.fetch is set',
  worldSim3dSrc.includes('tickDogFetch3D') && worldSim3dSrc.includes('d.fetch') && worldSim3dSrc.includes('cancelFetch3D'), '');
check('worldSim tickDogs cancels the fetch upstairs / on zone change (toast + cancelFetch3D)',
  worldSim3dSrc.includes('không leo cầu thang được — hủy lượm') && worldSim3dSrc.includes('đổi quận giữa chừng — hủy lượm'), '');
check('worldSim host has fetchTake + deliverFetch (fetchTake/deliverFetch on the host)',
  worldSim3dSrc.includes('fetchTake(d: DogState, key: string)') && worldSim3dSrc.includes("deliverFetch(d: DogState, itemId: string): 'player' | 'bag'"), '');
check('worldSim saves right after a fetch ends (fetchEnded -> dogVersion++ + saveGame)',
  worldSim3dSrc.includes('fetchEnded') && worldSim3dSrc.includes('if (fetchEnded)'), '');
check('main3d dogHost has nowAbsMin + fetchSources + startFetch',
  main3d.includes('nowAbsMin: () => nowAbsMin()') && main3d.includes('fetchSources: (x, z, radius) => fetchSourcesNear(x, z, radius)')
  && main3d.includes('startFetch: (d, src) => { startFetch3D(d, src, nowAbsMin()); dogVersion++; }'), '');
check('main3d defines fetchSourcesNear (corpse + supply drop, outdoor only, same zone, sorted near-first)',
  main3d.includes('function fetchSourcesNear') && main3d.includes('hitBuildingFast(currentMap, c.x, c.z)')
  && main3d.includes("key: `corpse:${c.id}`") && main3d.includes("key: `supplydrop:${c.id}`")
  && main3d.includes('out.sort((a, b) => a.d - b.d)'), '');
check('main3d fetchTakeFromSource: bag-first then subtract from the source + clears the loot cache + cleans up empty sources',
  main3d.includes('function fetchTakeFromSource') && main3d.includes('dogBagAdd3D(d.bag, itemId, 1, weightOf)')
  && main3d.includes('containerLootCache.delete(key)') && main3d.includes('refreshCorpseVisuals()')
  && main3d.includes('openSupplyDrop(crate)'), '');
check('main3d deliverFetchToPlayer: into the player bag when it fits, else stays in the dog bag',
  main3d.includes('function deliverFetchToPlayer') && main3d.includes("return 'player'") && main3d.includes("return 'bag'"), '');
check('main3d worldSimHost wires fetchTake + deliverFetch',
  main3d.includes('fetchTake: (d, key) => fetchTakeFromSource(d, key)')
  && main3d.includes('deliverFetch: (d, itemId) => deliverFetchToPlayer(d, itemId)'), '');
check('main3d dog modal has the fetch button + wires it (btn-dog-fetch, tryFetchCommand3D, closes the modal)',
  main3d.includes("btn-dog-fetch") && main3d.includes('tryFetchCommand3D(buildInteractCtx())')
  && main3d.includes("if (t.id === 'btn-dog-fetch')"), '');
check('main3d fetch button is null-guarded (stale cached index.html without the button must not crash the modal)',
  main3d.includes("document.getElementById('btn-dog-fetch') as HTMLButtonElement | null")
  && main3d.includes('if (fetchBtn) {'), '');
check('index.html + 3d.html both have the fetch button (identical files)',
  indexHtml.includes('id="btn-dog-fetch"') && html3d.includes('id="btn-dog-fetch"') && indexHtml === html3d, '');
check('dog3d registers dog-fetch at priority 14 (Shift only) + dog at 15, both group companion',
  /id: 'dog-fetch', priority: 14, group: 'companion/.test(dog3dSrc)
  && dog3dSrc.includes('if (!host || !ctx.shiftHeld) return null')
  && /id: 'dog', priority: 15, group: 'companion/.test(dog3dSrc), '');
check('dog3d save fragment strips fetch (fetch: undefined) — load never resumes a fetch',
  dog3dSrc.includes('fetch: undefined }))'), '');
check('autotestDog covers the fetch leg (test corpse + Shift key + tryInteractE + water_bottle +1)',
  autotest3d.includes('fetch') && autotest3d.includes("'ShiftLeft'")
  && autotest3d.includes("countItem('water_bottle')"), '');

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) {
  console.log('check_dogfetch3d FAILED');
  process.exit(1);
}
console.log('check_dogfetch3d PASSED');
