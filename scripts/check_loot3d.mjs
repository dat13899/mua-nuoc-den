// 3D container loot check (node, no browser): Monte Carlo on the
// real rollContainerLoot (pure module, bundled via check-3d-loot-entry.ts)
// plus a house-level sweep on the real Hoang Cau map with the game's
// own interior seed (bIdx + 1).
//
// What it pins (thresholds measured from the fixed table, lucky=0):
//  - a first-open container never *feels* empty: at most 1% of
//    containers hold exactly 1x cloth and nothing else (was 5.25%,
//    and 22.5% held nothing to eat or drink);
//  - kitchen containers (fridge/cupboard) ALWAYS hold food/drink;
//  - guns stay rare: pistol <= 12% / shotgun <= 6% per container
//    (was 20% / 10% — a pistol in ~59% of 4-container houses);
//  - nearly every house has containers, and a fully-looted house
//    almost always yields food/drink;
//  - "take all" only completes tutorial step 2 when something was
//    actually taken (pressing it on an empty container is not looting).
// Fail-on-old: FAILS on the old generic table (no per-kind minimum,
// pistol 20%, shotgun 10%). Run: node scripts/check_loot3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const out = join(tmpdir(), 'loot3d-bundle.mjs');
buildSyncCached({
  entryPoints: ['scripts/check-3d-loot-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(pathToFileURL(out).href);
const { rollContainerLoot, generateInterior, computeDoor, nearestRoadPoint } = M;

// Fail-on-old guard: on code before the loot extraction the roll lives
// inside main3d.ts (not a pure module), so the bundle has no
// rollContainerLoot — report FAIL instead of crashing on the call.
if (typeof rollContainerLoot !== 'function') {
  console.log('FAIL  loot3d: rollContainerLoot is not exported (old code keeps the roll inside main3d.ts)');
  process.exit(1);
}

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');

let fail = 0;
const check = (name, cond, got = '') => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const pct = (x) => `${(x * 100).toFixed(2)}%`;

// Deterministic RNG so the Monte Carlo is stable run to run.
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

const isFoodDrink = (st) => st.id === 'canned_food' || st.id === 'water_bottle';
const KINDS = ['fridge', 'cupboard', 'wardrobe', 'shelf', 'desk', 'counter', 'trunk'];
const N = 200000;

function measure(kind, seed) {
  const rnd = mulberry32(seed);
  let onlyCloth = 0;
  let noFoodDrink = 0;
  let pistol = 0;
  let shotgun = 0;
  // feat-hanoifood: tỉ lệ nguyên liệu món Hà Nội trong tủ bếp +
  // hạt rau thơm trong gói hạt giống.
  let riceNoodles = 0;
  let riceVermicelli = 0;
  let bread = 0;
  let seedHerbs = 0;
  for (let i = 0; i < N; i++) {
    const loot = rollContainerLoot(kind, false, rnd);
    if (loot.length === 1 && loot[0].id === 'cloth' && loot[0].qty === 1) onlyCloth++;
    if (!loot.some(isFoodDrink)) noFoodDrink++;
    if (loot.some((s) => s.id === 'pistol')) pistol++;
    if (loot.some((s) => s.id === 'shotgun')) shotgun++;
    if (loot.some((s) => s.id === 'rice_noodles')) riceNoodles++;
    if (loot.some((s) => s.id === 'rice_vermicelli')) riceVermicelli++;
    if (loot.some((s) => s.id === 'bread')) bread++;
    if (loot.some((s) => s.id === 'seed_herbs')) seedHerbs++;
  }
  return {
    onlyCloth: onlyCloth / N,
    noFoodDrink: noFoodDrink / N,
    pistol: pistol / N,
    shotgun: shotgun / N,
    riceNoodles: riceNoodles / N,
    riceVermicelli: riceVermicelli / N,
    bread: bread / N,
    seedHerbs: seedHerbs / N,
  };
}

// --- per-kind Monte Carlo ---
const measured = {};
for (let k = 0; k < KINDS.length; k++) {
  measured[KINDS[k]] = measure(KINDS[k], 1234 + k * 7919);
  const m = measured[KINDS[k]];
  console.log(
    `  ${KINDS[k]}: onlyCloth=${pct(m.onlyCloth)} noFoodDrink=${pct(m.noFoodDrink)} pistol=${pct(m.pistol)} shotgun=${pct(m.shotgun)}`,
  );
}
// Kitchen containers always hold food/drink (deterministic guarantee).
for (const kind of ['fridge', 'cupboard']) {
  check(`${kind}: always holds food/drink (onlyCloth=${pct(measured[kind].onlyCloth)} noFoodDrink=${pct(measured[kind].noFoodDrink)})`, measured[kind].onlyCloth === 0 && measured[kind].noFoodDrink === 0, `${pct(measured[kind].onlyCloth)}/${pct(measured[kind].noFoodDrink)}`);
}
// feat-hanoifood: tủ bếp là nguồn bánh phở/bún/bánh mì — tỉ lệ kỳ
// vọng (ngày 1, mùa lạnh, mDry=1): bánh phở/bún 15%, bánh mì 12%.
// Hạt rau thơm: gói hạt 12% × 1/5 loại = 2,4%/tủ (mọi loại tủ).
for (const kind of ['fridge', 'cupboard']) {
  const m = measured[kind];
  check(`${kind}: rice_noodles ~15% (got ${pct(m.riceNoodles)})`, m.riceNoodles > 0.10 && m.riceNoodles < 0.20, pct(m.riceNoodles));
  check(`${kind}: rice_vermicelli ~15% (got ${pct(m.riceVermicelli)})`, m.riceVermicelli > 0.10 && m.riceVermicelli < 0.20, pct(m.riceVermicelli));
  check(`${kind}: bread ~12% (got ${pct(m.bread)})`, m.bread > 0.07 && m.bread < 0.18, pct(m.bread));
}
for (const kind of KINDS) {
  check(`${kind}: seed_herbs ~2.4% of seed rolls (got ${pct(measured[kind].seedHerbs)})`, measured[kind].seedHerbs > 0.01 && measured[kind].seedHerbs < 0.05, pct(measured[kind].seedHerbs));
}
// Other kinds: "feels empty" is rare, food/drink usually present.
for (const kind of ['wardrobe', 'shelf', 'desk', 'counter']) {
  check(`${kind}: only-1x-cloth <= 2% (got ${pct(measured[kind].onlyCloth)})`, measured[kind].onlyCloth <= 0.02, pct(measured[kind].onlyCloth));
  check(`${kind}: no food/drink <= 20% (got ${pct(measured[kind].noFoodDrink)})`, measured[kind].noFoodDrink <= 0.2, pct(measured[kind].noFoodDrink));
}
// Guns stay rare on every kind (anti loot-shower ceiling).
for (const kind of KINDS) {
  check(`${kind}: pistol <= 12% (got ${pct(measured[kind].pistol)})`, measured[kind].pistol <= 0.12, pct(measured[kind].pistol));
  check(`${kind}: shotgun <= 6% (got ${pct(measured[kind].shotgun)})`, measured[kind].shotgun <= 0.06, pct(measured[kind].shotgun));
}

// --- house-level sweep on the real map (game seed bIdx + 1) ---
const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const nearestRoadDist = (x, y) => {
  const p = nearestRoadPoint(map, x, y);
  return Math.hypot(p.x - x, p.y - y);
};
const sweepRnd = mulberry32(20261207);
let houses = 0;
let housesNoContainer = 0;
let housesNoFoodDrink = 0;
let totalContainers = 0;
const kindCounts = {};
for (let bi = 0; bi < map.buildings.length; bi++) {
  const b = map.buildings[bi];
  if (!b.poly || b.poly.length < 4) continue;
  houses++;
  const door = computeDoor(b, nearestRoadDist);
  const it = generateInterior(b, bi + 1, door);
  const containers = (it.furniture ?? []).filter((f) => f.container);
  totalContainers += containers.length;
  for (const f of containers) kindCounts[f.container] = (kindCounts[f.container] ?? 0) + 1;
  if (containers.length === 0) {
    housesNoContainer++;
    continue;
  }
  let houseHasFoodDrink = false;
  for (const f of containers) {
    if (rollContainerLoot(f.container, false, sweepRnd).some(isFoodDrink)) {
      houseHasFoodDrink = true;
      break;
    }
  }
  if (!houseHasFoodDrink) housesNoFoodDrink++;
}
console.log(`  house sweep: ${houses} houses, ${totalContainers} containers, kinds=${JSON.stringify(kindCounts)}`);
check('map: containers exist in volume (sanity — catches a wrong container field)', totalContainers > 10000, totalContainers);
check(`houses with 0 containers <= 0.5% (got ${pct(housesNoContainer / houses)})`, housesNoContainer / houses <= 0.005, pct(housesNoContainer / houses));
check(`fully-looted house with no food/drink <= 0.3% (got ${pct(housesNoFoodDrink / houses)})`, housesNoFoodDrink / houses <= 0.003, pct(housesNoFoodDrink / houses));

// --- overall "feels empty" / "no food-drink", weighted by the real
// container mix on this map ---
let wOnlyCloth = 0;
let wNoFoodDrink = 0;
for (const [kind, n] of Object.entries(kindCounts)) {
  const m = measured[kind] ?? { onlyCloth: 0, noFoodDrink: 0 };
  wOnlyCloth += (n / totalContainers) * m.onlyCloth;
  wNoFoodDrink += (n / totalContainers) * m.noFoodDrink;
}
check(`overall: only-1x-cloth <= 1% (got ${pct(wOnlyCloth)})`, wOnlyCloth <= 0.01, pct(wOnlyCloth));
check(`overall: no food/drink <= 10% (got ${pct(wNoFoodDrink)})`, wNoFoodDrink <= 0.1, pct(wNoFoodDrink));

// --- "take all" only completes tutorial step 2 on a real take ---
// UI đợt 1: nút "Lấy tất cả" gọi hàm chung takeAllLootFrom (cả modal
// loot [E] lẫn pane phải [I]) — guard sống trong hàm chung, không còn
// ở handler btn-loot-all nữa.
const lootAllStart = main3d.indexOf('function takeAllLootFrom');
const lootAllEnd = main3d.indexOf('function storeItemIntoContainer', lootAllStart);
const lootAll = lootAllStart > 0 && lootAllEnd > lootAllStart ? main3d.slice(lootAllStart, lootAllEnd) : '';
check('loot-all: tutorial step 2 completes only when something was taken', lootAll.includes('if (took > 0) completeTut(1);'), 'took-guard missing');

// --- S6a: container [E] entry lives in loot3d.ts ---------------------------
// Same mock-host pattern as S5 in check_forage3d.mjs.
const loot3dSrc = readFileSync('src/renderer3d/loot3d.ts', 'utf8');
check('S6a: registerContainerInteracts lives in loot3d.ts, called at boot in main3d',
  typeof M.tryContainerInteract3D === 'function' && typeof M.registerContainerInteracts === 'function' &&
  loot3dSrc.includes("id: 'container', priority: 40") && main3d.includes('registerContainerInteracts();'), '');
{
  const makeContainerWorld = (over = {}) => {
    const state = {
      furn: { bIdx: 3, fIdx: 1, label: 'Tủ lạnh', lootKind: 'fridge', d: 1.2 },
      leftovers: 0, lootState: { state: 'fresh', daysLeft: 0 }, opened: null, ...over,
    };
    const host = {
      nearestContainer: () => state.furn,
      containerKey: (b, f) => `hoang-cau:${b}:${f}`,
      containerLeftovers: () => state.leftovers,
      containerLootState: () => state.lootState,
      openContainer: (key, label, lootKind, b, f) => { state.opened = { key, label, lootKind, b, f }; },
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 8, gameMinutes: 540, nowMs: 100000,
      fishing: null, shiftHeld: false, countItem: () => 0, container: host,
    };
    return { state, host, ctx };
  };
  const w = makeContainerWorld();
  check('S6a container: [E] opens the loot modal with the container key',
    M.tryContainerInteract3D(w.ctx) === true && w.state.opened?.key === 'hoang-cau:3:1' && w.state.opened?.label === 'Tủ lạnh' && w.state.opened?.lootKind === 'fridge', JSON.stringify(w.state.opened));
  const wn = makeContainerWorld({ furn: null });
  check('S6a container: no container in reach -> false', M.tryContainerInteract3D(wn.ctx) === false && wn.state.opened === null, '');
  check('S6a container: no host -> false', M.tryContainerInteract3D({ px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 0, nowMs: 0, fishing: null, shiftHeld: false, countItem: () => 0 }) === false, '');
}

// --- feat-carparts: phụ tùng xe trong loot ---------------------------------
// Gara/xưởng (industrial): kệ roll phụ tùng 50%; cửa hàng phụ tùng
// (commercial): 25%; cốp xe hỏng: lốp/ắc-quy/bugi/má phanh/bóng
// đèn; loot chung: bugi 4% + bóng đèn 3%.
{
  const CAR_PART_IDS = ['car_tire', 'car_battery', 'spark_plug', 'brake_pads', 'headlight_bulb', 'gas_tank'];
  const hasPart = (loot) => loot.some((s) => CAR_PART_IDS.includes(s.id));
  const measureCat = (kind, cat, seed) => {
    const rnd = mulberry32(seed);
    let parts = 0;
    const N2 = 20000;
    for (let i = 0; i < N2; i++) {
      if (hasPart(rollContainerLoot(kind, false, rnd, 1, 1, true, cat))) parts++;
    }
    return parts / N2;
  };
  const ind = measureCat('shelf', 'industrial', 11);
  check('loot: kệ gara (industrial) roll phụ tùng ~50%', ind > 0.45 && ind < 0.60, ind);
  const com = measureCat('shelf', 'commercial', 12);
  check('loot: kệ cửa hàng (commercial) roll phụ tùng ~25%', com > 0.20 && com < 0.35, com);
  const def = measureCat('shelf', '', 13);
  check('loot: kệ nhà dân không roll phụ tùng theo chủ đề (chỉ loot chung ~7%)', def > 0.03 && def < 0.12, def);
  const trk = measureCat('trunk', '', 14);
  check('loot: cốp xe hỏng roll phụ tùng ~45%', trk > 0.35 && trk < 0.60, trk);
  const fri = measureCat('fridge', '', 15);
  check('loot: tủ lạnh chỉ có bugi/bóng đèn lác đác từ loot chung (~7%)', fri > 0.03 && fri < 0.12, fri);
}

console.log(fail === 0 ? 'ALL OK' : `${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
