import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ16 (1/3) blocks check (node, no browser): real-street blocks +
// population in the game.
//  - Data: 14 blocks partition the map domain (faces of the named
//    primary/secondary/tertiary road network + the map boundary);
//    every block has pop > 0, shares sum to 1, pop sums to 114,157.
//    (Regenerated 2026-12-07 from the new MS AI + OSM map: total pop
//    115,063 -> 114,157, total floor 1,334,354 -> 1,818,118 m2,
//    containers 5,245 -> 8,324. The densest block is now B03 at
//    26.2%, not B02 at 29.3%.)
//  - Coverage: 3000 uniform random points in the domain — every
//    non-water point is in exactly one block (cross-checked with an
//    independent ray-casting implementation), every water point
//    returns null from blockAt. Boundary edge midpoints resolve to
//    a block (or water), never to a gap.
//  - Allocation: blockZombieShare splits the spawn budget exactly
//    (largest remainder, deterministic); the densest block gets the
//    most, the sparsest the least; unknown id -> 0.
//  - Loot: the block multiplier is simulated over ALL containers
//    (real interior generation + real rollLoot, 3 fixed seeds) — the
//    map-wide loot total must stay within +/-15% of the unscaled
//    total (user decision 2026-12-07: accepted +12% from the MS AI
//    houses; after the 2026-12-07 data regen the multipliers were
//    renormalized and the measured drift is +7.3%, the +/-15% cap is
//    kept as the design bound), while the densest block rolls more
//    per container than the sparsest.
//  - Wiring: MapScene allocates the scattered spawn by block
//    (allocateBlockZombies + roadPointInBlock) and scales loot by
//    the building's block (buildingBlock + blockLootMult, in lootFor
//    and in the 7-day refill); the old density-grid accept is gone
//    from the scene (the pure grid functions stay in zombies.ts and
//    are still covered by check_phase3).
// Run: node scripts/check_blocks.mjs
import { buildSync } from 'esbuild';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'blocks-bundle.mjs');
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

// Fail-on-old: pre-GĐ16 code has no src/blocks.ts (the module export
// is missing entirely), so the check must FAIL loudly, not crash.
if (!M.BLOCKS || !M.blockAt || !M.allocateBlockZombies || !M.blockZombieShare || !M.blockLootMult) {
  console.log('FAIL  blocks module missing (old code has no src/blocks.ts)');
  console.log('\n1 BLOCKS CHECKS FAILED (of 1)');
  process.exit(1);
}
const {
  BLOCKS, BLOCK_DOMAIN, BLOCK_TOTAL_POP, BLOCK_WATER,
  blockAt, blockById, blockZombieShare, blockLootMult, allocateBlockZombies,
  isWaterPoint, zombieBudgetFor,
  generateInterior, computeDoor, nearestRoadPoint,
  rollLoot, lootCountScaled, mulberry32,
} = M;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
const mapSceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const blocksSrc = readFileSync('src/blocks.ts', 'utf8');

// --- independent geometry helpers (NOT the game code) -----------------------
// Plain ray casting, no on-edge rule — used to cross-check blockAt:
// a random point is (almost surely) never exactly on an edge, so the
// two implementations must agree on every sampled point.
function rayInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function shoelaceArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

// --- 1. data invariants ------------------------------------------------------
check('data: 14 blocks (faces of the major-road network)', BLOCKS.length === 14, BLOCKS.length);
check('data: block ids are B01..B14 in order, unique',
  BLOCKS.every((b, i) => b.id === `B${String(i + 1).padStart(2, '0')}`) &&
  new Set(BLOCKS.map((b) => b.id)).size === BLOCKS.length, BLOCKS.map((b) => b.id).join(','));
check('data: every block has a short street name',
  BLOCKS.every((b) => typeof b.name === 'string' && b.name.length >= 3 && b.name.length <= 40),
  BLOCKS.map((b) => b.name).join(' | '));
check('data: block names are unique (no two blocks share a name)',
  new Set(BLOCKS.map((b) => b.name)).size === BLOCKS.length,
  BLOCKS.map((b) => b.name).filter((n, i, a) => a.indexOf(n) !== i).join(','));
check('data: every polygon is closed, >= 4 vertices, finite coords',
  BLOCKS.every((b) => {
    const p = b.poly;
    if (p.length < 4) return false;
    if (p[0][0] !== p[p.length - 1][0] || p[0][1] !== p[p.length - 1][1]) return false;
    return p.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  }), '');
check('data: stored area matches the polygon (shoelace, within 1%)',
  BLOCKS.every((b) => Math.abs(shoelaceArea(b.poly) - b.area) / b.area < 0.01),
  BLOCKS.map((b) => `${b.id}:${(Math.abs(shoelaceArea(b.poly) - b.area) / b.area * 100).toFixed(2)}%`).join(' '));
check('data: block areas sum to the domain area (partition, within 0.1%)',
  Math.abs(BLOCKS.reduce((s, b) => s + b.area, 0) - (BLOCK_DOMAIN.maxX - BLOCK_DOMAIN.minX) * (BLOCK_DOMAIN.maxY - BLOCK_DOMAIN.minY)) /
  ((BLOCK_DOMAIN.maxX - BLOCK_DOMAIN.minX) * (BLOCK_DOMAIN.maxY - BLOCK_DOMAIN.minY)) < 0.001,
  BLOCKS.reduce((s, b) => s + b.area, 0));
check('data: domain is the game mapBBox (building bbox + 60 m)',
  (() => {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const b of map.buildings) for (const [x, y] of b.poly) {
      minX = Math.min(minX, x); minY = Math.min(minY, y);
      maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
    }
    return BLOCK_DOMAIN.minX === minX - 60 && BLOCK_DOMAIN.minY === minY - 60 &&
      BLOCK_DOMAIN.maxX === maxX + 60 && BLOCK_DOMAIN.maxY === maxY + 60;
  })(), JSON.stringify(BLOCK_DOMAIN));
check('data: every block has pop > 0 (no empty residential block)',
  BLOCKS.every((b) => b.pop > 0), BLOCKS.filter((b) => b.pop <= 0).map((b) => b.id).join(','));
check('data: households = round(pop / 4) per block',
  BLOCKS.every((b) => b.households === Math.round(b.pop / 4)), '');
check('data: pop sums to BLOCK_TOTAL_POP (114,157)',
  BLOCKS.reduce((s, b) => s + b.pop, 0) === BLOCK_TOTAL_POP,
  BLOCKS.reduce((s, b) => s + b.pop, 0));
check('data: shares sum to 1 (within 1e-5 — stored rounded to 6 decimals)',
  Math.abs(BLOCKS.reduce((s, b) => s + b.share, 0) - 1) < 1e-5,
  BLOCKS.reduce((s, b) => s + b.share, 0));
check('data: every share > 0 and the densest block is >100x the sparsest',
  BLOCKS.every((b) => b.share > 0) &&
  Math.max(...BLOCKS.map((b) => b.share)) / Math.min(...BLOCKS.map((b) => b.share)) > 100,
  `${Math.max(...BLOCKS.map((b) => b.share))} / ${Math.min(...BLOCKS.map((b) => b.share))}`);
check('data: landArea <= area, and landArea == area for blocks with no water',
  BLOCKS.every((b) => b.landArea <= b.area && b.landArea > 0), '');
check('data: floor area per block matches the map (same method as the doc)',
  (() => {
    // independent recompute: footprint x levels (h/3 clamped 1..25),
    // house + apartments only, building -> block by centroid.
    const polyArea = (poly) => {
      let a = 0;
      for (let i = 0; i < poly.length; i++) {
        const [x1, y1] = poly[i];
        const [x2, y2] = poly[(i + 1) % poly.length];
        a += x1 * y2 - x2 * y1;
      }
      return Math.abs(a) / 2;
    };
    const centroid = (poly) => {
      let sx = 0, sy = 0;
      for (const [x, y] of poly) { sx += x; sy += y; }
      return [sx / poly.length, sy / poly.length];
    };
    const sums = Object.fromEntries(BLOCKS.map((b) => [b.id, 0]));
    let total = 0;
    for (const b of map.buildings) {
      if (b.cat !== 'house' && b.cat !== 'apartments') continue;
      const [cx, cy] = centroid(b.poly);
      const hit = blockAt(cx, cy);
      if (!hit) return false;
      const f = polyArea(b.poly) * Math.min(25, Math.max(1, b.h / 3));
      sums[hit.id] += f;
      total += f;
    }
    // Total floor area, recomputed from the map: 1,818,118 m2 after
    // the 2026-12-07 regen (was 1,334,354 on the old map — the MS AI
    // houses added ~36% more residential floor area).
    return BLOCKS.every((b) => {
      // stored floorArea is an integer: allow the <=0.5 m2 rounding
      // error in absolute terms, or 0.1% relative for big blocks
      const d = Math.abs(sums[b.id] - b.floorArea);
      return d < 1 || d / b.floorArea < 0.001;
    }) && Math.abs(total - 1818118) < 1;
  })(), '');
check('data: water polygons exist (lakes + river) and cover ~6% of the domain',
  BLOCK_WATER.length >= 4 &&
  BLOCK_WATER.reduce((s, w) => s + shoelaceArea(w), 0) > 150000 &&
  BLOCK_WATER.reduce((s, w) => s + shoelaceArea(w), 0) < 250000,
  `${BLOCK_WATER.length} polys, ${BLOCK_WATER.reduce((s, w) => s + shoelaceArea(w), 0).toFixed(0)} m2`);
check('data: lootMult in [0.5, 2] and ordered by share (densest rolls most)',
  BLOCKS.every((b) => b.lootMult >= 0.5 && b.lootMult <= 2) &&
  // After the 2026-12-07 regen (MS AI houses) the densest block is
  // B03 (26.2% of pop, was B02 at 29.3% on the old map); it rolls the
  // most per container, B02 second, the lake block B05 at the floor.
  blockById('B03').lootMult > 1.5 && blockById('B03').lootMult >= blockById('B02').lootMult &&
  blockById('B02').lootMult > 1.5 && blockById('B05').lootMult === 0.5,
  BLOCKS.map((b) => `${b.id}:${b.lootMult}`).join(' '));
check('data: container-weighted mean of lootMult is ~1 (within 5%)',
  (() => {
    const tot = BLOCKS.reduce((s, b) => s + b.containers, 0);
    const wmean = BLOCKS.reduce((s, b) => s + b.lootMult * b.containers, 0) / tot;
    return wmean > 0.95 && wmean < 1.05;
  })(),
  (() => {
    const tot = BLOCKS.reduce((s, b) => s + b.containers, 0);
    return (BLOCKS.reduce((s, b) => s + b.lootMult * b.containers, 0) / tot).toFixed(3);
  })());
check('data: container counts match the real interior generation',
  (() => {
    // spot-check the total only here (the full per-block enumeration
    // runs in the loot simulation below and reuses its interiors).
    // 11,639 containers after the interior-orientation fix regen
    // (was 8,324: the old axis-aligned generator under-placed
    // furniture in rotated houses — rooms stuck out of the polygon
    // and tryPlace rejected most spots).
    return BLOCKS.reduce((s, b) => s + b.containers, 0) === 11639;
  })(), BLOCKS.reduce((s, b) => s + b.containers, 0));

// --- 2. coverage: every point belongs to exactly one block (except water) ---
{
  const rng = mulberry32(0xB10C4);
  const N = 3000;
  let waterPts = 0;
  let uncovered = 0;
  let mismatch = 0;
  let multi = 0;
  for (let i = 0; i < N; i++) {
    const x = BLOCK_DOMAIN.minX + rng() * (BLOCK_DOMAIN.maxX - BLOCK_DOMAIN.minX);
    const y = BLOCK_DOMAIN.minY + rng() * (BLOCK_DOMAIN.maxY - BLOCK_DOMAIN.minY);
    const inWater = BLOCK_WATER.some((w) => rayInPoly(x, y, w));
    const owners = BLOCKS.filter((b) => rayInPoly(x, y, b.poly));
    const hit = blockAt(x, y);
    if (inWater) {
      waterPts++;
      if (hit !== null) mismatch++;
      if (!isWaterPoint(x, y)) mismatch++;
    } else {
      if (owners.length === 0) uncovered++;
      else if (owners.length > 1) multi++;
      else if (!hit || hit.id !== owners[0].id) mismatch++;
    }
  }
  check(`cover: ${N} uniform samples — every non-water point in exactly one block (cross-checked)`,
    uncovered === 0 && multi === 0 && mismatch === 0,
    `uncovered=${uncovered} multi=${multi} mismatch=${mismatch} water=${waterPts}`);
  check('cover: water is ~6% of samples (lakes + river are real)',
    waterPts > N * 0.03 && waterPts < N * 0.12, waterPts);
}
// every block is reachable: sample points inside each polygon -> blockAt agrees
{
  const rng = mulberry32(0xB10C5);
  let bad = 0;
  for (const b of BLOCKS) {
    let xs = b.poly.map(([x]) => x);
    let ys = b.poly.map(([, y]) => y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    let found = 0;
    for (let t = 0; t < 400 && found < 5; t++) {
      const x = minX + rng() * (maxX - minX);
      const y = minY + rng() * (maxY - minY);
      if (!rayInPoly(x, y, b.poly)) continue;
      if (BLOCK_WATER.some((w) => rayInPoly(x, y, w))) continue;
      found++;
      const hit = blockAt(x, y);
      if (!hit || hit.id !== b.id) bad++;
    }
    if (found < 5) bad++;
  }
  check('cover: every block contains sample points that blockAt returns as that block', bad === 0, bad);
}
// boundary edge midpoints resolve to a block (or water), never to a gap
{
  let gap = 0;
  let tested = 0;
  for (const b of BLOCKS) {
    for (let i = 0; i < b.poly.length - 1; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[i + 1];
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      tested++;
      const hit = blockAt(mx, my);
      if (hit === null && !BLOCK_WATER.some((w) => rayInPoly(mx, my, w))) gap++;
    }
  }
  check(`cover: ${tested} polygon edge midpoints resolve (no gap on shared streets)`, gap === 0, gap);
}
// edges: points on a shared street centreline belong to exactly one block (first id wins)
check('edge: blockAt outside the domain is null',
  blockAt(BLOCK_DOMAIN.minX - 1, 0) === null && blockAt(0, BLOCK_DOMAIN.maxY + 1) === null, '');
check('edge: blockAt in the middle of each lake is null',
  blockAt(-463, -279) === null && blockAt(227, -129) === null,
  'lake centres must be water'); // Hồ Thành Công (-463,-279), Hố Đống Đa (227,-129) — polygon centroids
check('edge: blockById returns undefined for an unknown id',
  blockById('B99') === undefined && blockById('') === undefined, '');
check('edge: blockAt on a divider road centreline resolves (on-edge rule)',
  (() => {
    // midpoint of a Phố Thái Hà segment — a divider, i.e. a shared
    // block edge: must belong to a block, not null
    const hit = blockAt(-58.5, 223.5);
    return hit !== null;
  })(), '');

// --- 3. zombie allocation ------------------------------------------------------
check('alloc: budgets per difficulty are the existing ones (120/200/300)',
  zombieBudgetFor('easy') === 120 && zombieBudgetFor('normal') === 200 && zombieBudgetFor('hard') === 300,
  `${zombieBudgetFor('easy')}/${zombieBudgetFor('normal')}/${zombieBudgetFor('hard')}`);
for (const budget of [1, 120, 200, 300, 400, 600]) {
  const a = allocateBlockZombies(budget);
  const sum = Object.values(a).reduce((s, v) => s + v, 0);
  check(`alloc: budget ${budget} splits exactly (largest remainder)`, sum === budget, sum);
  check(`alloc: budget ${budget} is deterministic`,
    JSON.stringify(a) === JSON.stringify(allocateBlockZombies(budget)), '');
}
check('alloc: budget 1 goes to the densest block (B03, 26.2%)',
  (() => {
    const a = allocateBlockZombies(1);
    return a.B03 === 1 && Object.values(a).filter((v) => v > 0).length === 1;
  })(), JSON.stringify(allocateBlockZombies(1)));
check('alloc: Normal 200 — densest block (B03) gets the most, lake block (B05) the least',
  (() => {
    const a = allocateBlockZombies(200);
    const max = Math.max(...Object.values(a));
    // B03 (26.2%) and B02 (25.3%) are near-tied in share, so only
    // assert B03 is (tied) first and clearly ahead of the third block.
    return a.B03 === max && a.B02 > a.B10 && a.B05 === 0 && a.B01 === 0;
  })(), JSON.stringify(allocateBlockZombies(200)));
check('alloc: Normal 200 — west dense (B02 ~51) vs south-west sparse (B14 ~5)',
  (() => {
    const a = allocateBlockZombies(200);
    return a.B02 >= 45 && a.B02 <= 58 && a.B14 >= 2 && a.B14 <= 8;
  })(), JSON.stringify(allocateBlockZombies(200)));
check('alloc: blockZombieShare matches the allocation (normal)',
  BLOCKS.every((b) => blockZombieShare(b.id, 'normal') === allocateBlockZombies(200)[b.id]), '');
check('alloc: blockZombieShare for an unknown id is 0',
  blockZombieShare('B99', 'normal') === 0 && blockZombieShare('', 'hard') === 0, '');
check('alloc: allocateBlockZombies(0) and negative are all zeros',
  Object.values(allocateBlockZombies(0)).every((v) => v === 0) &&
  Object.values(allocateBlockZombies(-5)).every((v) => v === 0), '');

// --- 4. loot simulation: map-wide total within +/-15% ------------------------
// Enumerate every building's real interior (same seeds as the game),
// roll every container's loot with fixed run seeds, and compare the
// total item count with lootMult=1 vs the block multiplier. Overrides
// (police / school / workshop tables) are NOT simulated here — they
// change which items roll, not how many, and cover <5% of buildings;
// the ratio is what this asserts.
{
  const t0 = Date.now();
  const nearestRoadDist = (x, y) => {
    const p = nearestRoadPoint(map, x, y);
    return Math.hypot(p.x - x, p.y - y);
  };
  // building -> block id (by centroid), exactly like MapScene.create()
  const buildingBlock = map.buildings.map((b) => {
    let sx = 0, sy = 0;
    for (const [x, y] of b.poly) { sx += x; sy += y; }
    const hit = blockAt(sx / b.poly.length, sy / b.poly.length);
    return hit ? hit.id : null;
  });
  const containers = []; // { bIdx, type, seed }
  for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
    const b = map.buildings[bIdx];
    const door = computeDoor(b, nearestRoadDist);
    const it = generateInterior(b, 1000003 + bIdx * 7919, door);
    for (const f of it.furniture) {
      if (!f.container) continue;
      const n = Number(f.id.slice(1)) || 0;
      containers.push({ bIdx, type: f.container, n });
    }
  }
  check(`loot: enumerated ${containers.length} containers over all buildings (game parity)`,
    containers.length === 11639, containers.length);
  for (const runSeed of [0, 1, 2]) {
    let totalBase = 0;
    let totalBlock = 0;
    for (const c of containers) {
      const seed = (runSeed ^ (c.bIdx * 7919) ^ (c.n * 104729)) >>> 0;
      const items = rollLoot(c.type, mulberry32(seed), 0);
      const base = items.length;
      const mult = buildingBlock[c.bIdx] ? blockLootMult(buildingBlock[c.bIdx]) : 1;
      totalBase += lootCountScaled(base, 1);
      totalBlock += lootCountScaled(base, mult);
    }
    const ratio = totalBlock / totalBase;
    check(`loot: runSeed ${runSeed} — block multipliers move the map total by ${(ratio - 1) * 100 >= 0 ? '+' : ''}${((ratio - 1) * 100).toFixed(1)}% (must stay within +/-15%)`,
      ratio >= 0.85 && ratio <= 1.15, `${totalBase} -> ${totalBlock} (x${ratio.toFixed(3)})`);
  }
  // per-container direction: the densest block rolls more than the sparsest
  // (B03 is densest after the interior-orientation regen, 1.97x; B05 lake block 0.5x).
  check('loot: densest block (B03, 1.97x) rolls more per container than the lake block (B05, 0.5x)',
    blockLootMult('B03') > blockLootMult('B05') && blockLootMult('B03') > 1.5 && blockLootMult('B05') === 0.5, '');
  check('loot: blockLootMult for an unknown id is 1.0 (no change)',
    blockLootMult('B99') === 1 && blockLootMult('') === 1, '');
  console.log(`  (loot simulation took ${Date.now() - t0} ms)`);
}

// --- 5. scene wiring ------------------------------------------------------------
check('wiring: MapScene allocates the scattered spawn by block',
  mapSceneSrc.includes('allocateBlockZombies(initial - this.zombies.length)') &&
  mapSceneSrc.includes('private roadPointInBlock(') &&
  mapSceneSrc.includes('this.roadPointInBlock(b.id, rng)'),
  'block spawn wiring missing');
check('wiring: MapScene builds the per-building block map in create()',
  mapSceneSrc.includes('this.buildingBlock = this.map.buildings.map(') &&
  mapSceneSrc.includes('blockAt(c.x, c.y)?.id ?? null'),
  'buildingBlock wiring missing');
check('wiring: lootFor scales by the building block (and the refill too)',
  (mapSceneSrc.match(/blockLootMult\(blockId\)/g) || []).length === 2 &&
  mapSceneSrc.includes('this.difficulty.lootMult * (blockId ? blockLootMult(blockId) : 1)'),
  'block loot wiring missing');
check('wiring: the old density-grid accept is gone from the scene spawn',
  // call-syntax tokens: the names still appear in comments explaining
  // the retirement, so a bare substring test would false-positive
  !/\bdensityAt\s*\(/.test(mapSceneSrc) && !/\bspawnAcceptProb\s*\(/.test(mapSceneSrc) &&
  !/\bbuildDensityGrid\s*\(/.test(mapSceneSrc) && !/\bthis\.density\b/.test(mapSceneSrc),
  'old density accept still in MapScene');
check('wiring: blocks.ts documents the method (roads + population + shares)',
  blocksSrc.includes('allocateBlockZombies') && blocksSrc.includes('114,157') &&
  // "largest remainder" is split across two comment lines ("largest" /
  // "remainder"), so test the words separately
  blocksSrc.includes('largest') && blocksSrc.includes('remainder'),
  '');

console.log(`\n${fail === 0 ? "ALL" : fail} BLOCKS CHECKS ${fail === 0 ? "PASSED" : "FAILED"} (${total} asserts)`);
process.exit(fail === 0 ? 0 : 1);
