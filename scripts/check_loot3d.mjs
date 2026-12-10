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
import { buildSegmentGrid, buildBuildingGrid, inAnyBuildingIndexed, segmentsNear, minSegDistIndexed, pointInPoly } from './check-spatial.mjs';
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
// Đợt 2 tốc độ: N 200000 → 20000. Seed cố định nên kết quả lặp lại
// y hệt; với N = 20000, mọi assert Monte Carlo vẫn giữ biên an toàn
// ≥ 12σ: hạt rau thơm ~2,4% (biên dưới 1,0% cách ~12,9σ),
// bánh phở/bún ~15% (biên 10%/20% cách ~19,8σ), bánh mì ~12%
// (biên 7%/18% cách ~21,8σ); các assert "luôn có đồ ăn" ở tủ bếp
// là bảo đảm CẤU TRÚC trong code (rollContainerLoot luôn push
// canned_food/water_bottle đầu tiên cho fridge/cupboard,
// src/renderer3d/loot3d.ts:124-127) nên đúng với mọi N ≥ 1.
const N = 20000;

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
    // Đợt 2 tốc độ: 1 lượt duyệt duy nhất thay cho 8 lần .some() —
    // cùng vị ngữ, y hệt kết quả, tiết kiệm ~7 lần duyệt mảng.
    let onlyClothLoot = loot.length === 1 && loot[0].id === 'cloth' && loot[0].qty === 1;
    let hasFoodDrink = false;
    let hasPistol = false;
    let hasShotgun = false;
    let hasRiceNoodles = false;
    let hasRiceVermicelli = false;
    let hasBread = false;
    let hasSeedHerbs = false;
    for (const s of loot) {
      if (s.id === 'canned_food' || s.id === 'water_bottle') hasFoodDrink = true;
      else if (s.id === 'pistol') hasPistol = true;
      else if (s.id === 'shotgun') hasShotgun = true;
      else if (s.id === 'rice_noodles') hasRiceNoodles = true;
      else if (s.id === 'rice_vermicelli') hasRiceVermicelli = true;
      else if (s.id === 'bread') hasBread = true;
      else if (s.id === 'seed_herbs') hasSeedHerbs = true;
    }
    if (onlyClothLoot) onlyCloth++;
    if (!hasFoodDrink) noFoodDrink++;
    if (hasPistol) pistol++;
    if (hasShotgun) shotgun++;
    if (hasRiceNoodles) riceNoodles++;
    if (hasRiceVermicelli) riceVermicelli++;
    if (hasBread) bread++;
    if (hasSeedHerbs) seedHerbs++;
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
// Đợt 2 tốc độ: nearestRoadDist qua lưới đều thay cho brute-force
// nearestRoadPoint — sweep 34,3s → 2,3s. Kết quả Y HỆT bản
// brute-force, đã chứng minh trên đúng tập truy vấn của sweep:
// 14.422 midpoint cạnh nhà, 0 lệch (maxDiff = 0), full sweep cho
// output y hệt (houses/noContainer/noFoodDrink/totalContainers/
// kindCounts). Cách làm: lưới đoạn đường cho điểm gần nhất hình học
// (minSegDistIndexed) + điểm đạt min ĐẦU TIÊN theo thứ tự đường
// (y hệt `<` nghiêm ngặt của brute-force) + kiểm đi được qua lưới
// nhà/nước; nếu điểm gần nhất nằm trong nhà/nước thì fallback sang
// điểm đường lấy mẫu mỗi 25m gần nhất mà đi được (y hệt fallback
// trong src/zombies.ts nearestRoadPoint, ~3% truy vấn rơi vào nhánh
// này). Không đổi computeDoor, không đổi assert/ngưỡng — chỉ thay
// oracle khoảng cách; mọi bất nhất nội bộ đều fallback về brute-force.
const roadSegments = [];
for (const r of map.roads) {
  for (let s = 0; s < r.pts.length - 1; s++) {
    roadSegments.push({ x1: r.pts[s][0], z1: r.pts[s][1], x2: r.pts[s + 1][0], z2: r.pts[s + 1][1] });
  }
}
const roadSegGrid = buildSegmentGrid(roadSegments, 50);
const roadBldGrid = buildBuildingGrid(map.buildings, 50);
const roadInsideWater = (x, y) => {
  for (const w of (map.water ?? [])) {
    if (pointInPoly(x, y, w.poly)) {
      if (w.holes && w.holes.some((h) => pointInPoly(x, y, h))) continue;
      return true;
    }
  }
  return false;
};
const roadWalkable = (x, y) => !inAnyBuildingIndexed(roadBldGrid, map.buildings, x, y) && !roadInsideWater(x, y);
// Điểm đường lấy mẫu mỗi 25m — y hệt fallback trong nearestRoadPoint.
const roadSampled = [];
for (const r of map.roads) {
  for (let s = 0; s < r.pts.length - 1; s++) {
    const [sx1, sy1] = r.pts[s];
    const [sx2, sy2] = r.pts[s + 1];
    const len = Math.hypot(sx2 - sx1, sy2 - sy1);
    const steps = Math.max(1, Math.floor(len / 25));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      roadSampled.push({ x: sx1 + (sx2 - sx1) * t, y: sy1 + (sy2 - sy1) * t });
    }
  }
}
const roadWalkPoints = roadSampled.filter((p) => roadWalkable(p.x, p.y));
const roadPtCellKey = (cx, cz) => `${cx},${cz}`;
const buildRoadPointGrid = (points, cell) => {
  const cells = new Map();
  let minCx = Infinity, maxCx = -Infinity, minCz = Infinity, maxCz = -Infinity;
  for (let pi = 0; pi < points.length; pi++) {
    const cx = Math.floor(points[pi].x / cell), cz = Math.floor(points[pi].y / cell);
    if (cx < minCx) minCx = cx;
    if (cx > maxCx) maxCx = cx;
    if (cz < minCz) minCz = cz;
    if (cz > maxCz) maxCz = cz;
    const k = roadPtCellKey(cx, cz);
    const arr = cells.get(k);
    if (arr) arr.push(pi);
    else cells.set(k, [pi]);
  }
  if (points.length === 0) { minCx = 0; maxCx = -1; minCz = 0; maxCz = -1; }
  return { cell, cells, minCx, maxCx, minCz, maxCz };
};
const roadNearestInGrid = (grid, points, x, y) => {
  const { cell } = grid;
  const cx = Math.floor(x / cell), cz = Math.floor(y / cell);
  const maxRing = Math.max(
    Math.abs(cx - grid.minCx), Math.abs(cx - grid.maxCx),
    Math.abs(cz - grid.minCz), Math.abs(cz - grid.maxCz),
  );
  let best = Infinity;
  for (let k = 0; k <= maxRing; k++) {
    for (let dx = -k; dx <= k; dx++) {
      for (let dz = -k; dz <= k; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== k) continue;
        const arr = grid.cells.get(roadPtCellKey(cx + dx, cz + dz));
        if (!arr) continue;
        for (const pi of arr) {
          const d = Math.hypot(points[pi].x - x, points[pi].y - y);
          if (d < best) best = d;
        }
      }
    }
    if (best <= k * cell) break;
  }
  return best;
};
const roadWalkGrid = buildRoadPointGrid(roadWalkPoints, 25);
const roadAllGrid = buildRoadPointGrid(roadSampled, 25);
const roadClosestOnSeg = (x, y, s) => {
  const dx = s.x2 - s.x1, dy = s.z2 - s.z1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.z1) * dy) / len2));
  return { x: s.x1 + t * dx, y: s.z1 + t * dy };
};
const nearestRoadDist = (x, y) => {
  const dGeo = minSegDistIndexed(roadSegGrid, roadSegments, x, y);
  if (!Number.isFinite(dGeo)) {
    const p = nearestRoadPoint(map, x, y);
    return Math.hypot(p.x - x, p.y - y);
  }
  const cands = segmentsNear(roadSegGrid, x, y, dGeo).sort((a, b) => a - b);
  let best = { d: Infinity, x, y };
  for (const si of cands) {
    const p = roadClosestOnSeg(x, y, roadSegments[si]);
    const d = Math.hypot(x - p.x, y - p.y);
    if (d < best.d) best = { d, x: p.x, y: p.y };
  }
  // Bất nhất nội bộ (không tìm thấy điểm đạt dGeo) -> brute-force.
  if (best.d !== dGeo) {
    const p = nearestRoadPoint(map, x, y);
    return Math.hypot(p.x - x, p.y - y);
  }
  if (roadWalkable(best.x, best.y)) return best.d;
  const dWalk = roadNearestInGrid(roadWalkGrid, roadWalkPoints, x, y);
  if (Number.isFinite(dWalk)) return dWalk;
  const dAll = roadNearestInGrid(roadAllGrid, roadSampled, x, y);
  return Number.isFinite(dAll) ? dAll : 0;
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
    // Đợt 2 tốc độ: N2 20000 → 10000. Seed cố định nên kết quả lặp
    // lại y hệt; với N2 = 10000 mọi band vẫn giữ ≥ 10σ (band hẹp
    // nhất: loot chung ~7% với biên 3%/12% cách ~10σ).
    const N2 = 10000;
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
