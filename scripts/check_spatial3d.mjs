// Spatial index 3D check (refactor S1): module thuần spatial3d.ts —
// insert/update/remove/clear/queryRadius/queryCell/forEachNear phải
// khớp brute force (quét toàn bộ điểm, Math.hypot) trên fixture cố
// định + stress xác định (LCG seed cố định, không Math.random).
// S2 thêm: createBuildingIndex (nhà là diện tích) đối chiếu khớp hoàn
// toàn (cả thứ tự) với bldGrid cũ + assert main3d.ts đã nối sang
// buildingIndex.
// Pure-module tests via esbuild bundle, như check_clothing3d.mjs.
// Fail-on-old: FAILS on master f13f6cc (no spatial3d.ts).
// Run: node scripts/check_spatial3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
const sorted = (arr) => [...arr].sort((a, b) => a - b);
const sameSet = (a, b) => {
  const sa = sorted(a);
  const sb = sorted(b);
  return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
};

const src = readFileSync('src/renderer3d/spatial3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần — không three, không DOM -------------------------
check('spatial3d: no three import', !/from\s+['"]three['"]/.test(src) && !src.includes("require('three')"), 'imports three');
check('spatial3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('spatial3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('spatial3d: exports createSpatialIndex + SpatialIndex', src.includes('export function createSpatialIndex') && src.includes('export interface SpatialIndex'), 'missing export');

// --- Bundle + import ---------------------------------------------------------
let S;
{
  const out = join(tmpdir(), 'spatial3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['src/renderer3d/spatial3d.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  spatial3d: bundle failed: ${e.message}`);
    process.exit(1);
  }
  S = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('spatial3d: bundle exports createSpatialIndex', typeof S.createSpatialIndex === 'function');

// --- 1. cellSize -------------------------------------------------------------
check('spatial3d: cellSize 0 throws', (() => { try { S.createSpatialIndex(0); return false; } catch { return true; } })());
check('spatial3d: cellSize -5 throws', (() => { try { S.createSpatialIndex(-5); return false; } catch { return true; } })());
check('spatial3d: cellSize NaN throws', (() => { try { S.createSpatialIndex(NaN); return false; } catch { return true; } })());
const idx = S.createSpatialIndex(25);
check('spatial3d: cellSize exposed', idx.cellSize === 25, String(idx.cellSize));

// --- 2. Fixture cố định + ground truth --------------------------------------
// Ground truth: map id -> {x, z}; mọi mutation trên index đều phản
// chiếu vào đây, brute force đọc từ đây — không hardcode kết quả.
const truth = new Map();
const put = (id, x, z) => { truth.set(id, { x, z }); idx.insert(id, x, z); };
const move = (id, x, z) => { truth.set(id, { x, z }); idx.update(id, x, z); };
const del = (id) => { truth.delete(id); idx.remove(id); };
const bruteRadius = (x, z, r) => {
  const res = [];
  for (const [id, p] of truth) if (Math.hypot(p.x - x, p.z - z) <= r) res.push(id);
  return res;
};
const expectRadius = (label, x, z, r) => {
  const got = idx.queryRadius(x, z, r);
  const want = bruteRadius(x, z, r);
  check(`radius ${label} (${x},${z},r=${r}) matches brute force`, sameSet(got, want), `got [${sorted(got)}] want [${sorted(want)}]`);
};

// Điểm biên ô (25 đúng biên), tọa độ âm, điểm xa — các bẫy Math.floor.
put(1, 0, 0);
put(2, 24.9, 0);
put(3, 25, 0); // đúng biên -> ô (1,0), không phải (0,0)
put(4, -0.1, -0.1); // ô (-1,-1)
put(5, -25, -25); // đúng biên âm -> ô (-1,-1)
put(6, 100, 100);
put(7, 130, 100);
put(8, -200, 50);
put(9, 50, -75);
put(10, 12, 12);
put(11, 0, 25); // ô (0,1)
put(12, 500, 500);

expectRadius('origin r=20', 0, 0, 20);
expectRadius('origin r=0', 0, 0, 0);
expectRadius('boundary point r=0.1', 25, 0, 0.1);
expectRadius('negative boundary r=0', -25, -25, 0);
expectRadius('mid r=30', 100, 100, 30);
expectRadius('origin r=130 (helicopter noise)', 0, 0, 130);
expectRadius('far point r=1', 500, 500, 1);
expectRadius('empty area', 1000, 1000, 10);
expectRadius('negative area r=50', -200, 50, 50);

// --- 3. queryCell -------------------------------------------------------------
check('cell (0,0) has ids 1,2,10', sameSet(idx.queryCell(0, 0), [1, 2, 10]), `[${idx.queryCell(0, 0)}]`);
check('cell (25,0) has only id 3 (boundary -> next cell)', sameSet(idx.queryCell(25, 0), [3]), `[${idx.queryCell(25, 0)}]`);
check('cell (0,25) has only id 11', sameSet(idx.queryCell(0, 25), [11]), `[${idx.queryCell(0, 25)}]`);
check('cell (-1,-1) has ids 4,5', sameSet(idx.queryCell(-1, -1), [4, 5]), `[${idx.queryCell(-1, -1)}]`);
check('cell empty returns []', idx.queryCell(1000, 1000).length === 0);
{
  const c = idx.queryCell(0, 0);
  c.push(9999); // sửa mảng trả về không được động vào index
  check('queryCell returns a copy (mutating it is harmless)', sameSet(idx.queryCell(0, 0), [1, 2, 10]), `[${idx.queryCell(0, 0)}]`);
}

// --- 4. update ----------------------------------------------------------------
move(2, 1, 1); // cùng ô (0,0): no-op hash, nhưng tọa độ phải đổi
check('update same cell: id 2 stays in cell (0,0)', idx.queryCell(0, 0).includes(2));
expectRadius('after same-cell update (0,0,r=2)', 0, 0, 2);
move(3, 200, 200); // sang ô khác hẳn
check('update across cells: id 3 leaves cell (1,0)', !idx.queryCell(25, 0).includes(3));
check('update across cells: id 3 lands in cell (200,200)', idx.queryCell(200, 200).includes(3));
expectRadius('after cross-cell update (200,200,r=5)', 200, 200, 5);
move(99, 7, 7); // update id chưa có = insert
check('update unknown id inserts it', idx.queryCell(7, 7).includes(99));
expectRadius('after update-insert (0,0,r=10)', 0, 0, 10);

// --- 5. insert lại id đã có ---------------------------------------------------
put(1, 300, 300); // dời id 1, không được trùng lặp trong kết quả
{
  const got = idx.queryRadius(0, 0, 1000);
  check('re-insert moves id (no duplicate in results)', got.filter((v) => v === 1).length === 1 && !idx.queryCell(0, 0).includes(1), `count=${got.filter((v) => v === 1).length}`);
}
expectRadius('after re-insert (300,300,r=5)', 300, 300, 5);

// --- 6. remove -----------------------------------------------------------------
del(7);
check('remove: id 7 gone from radius', !idx.queryRadius(100, 100, 30).includes(7));
check('remove: id 7 gone from its cell', !idx.queryCell(130, 100).includes(7));
expectRadius('after remove (100,100,r=30)', 100, 100, 30);
{
  let threw = false;
  try { idx.remove(12345); } catch { threw = true; }
  check('remove unknown id is a no-op (no throw)', !threw);
}

// --- 7. queryRadius với out tái dùng ------------------------------------------
{
  const out = [];
  const r1 = idx.queryRadius(0, 0, 130, out);
  check('queryRadius(out) returns the same array', r1 === out);
  check('queryRadius(out) contents match brute force', sameSet(out, bruteRadius(0, 0, 130)), `[${sorted(out)}]`);
  idx.queryRadius(500, 500, 1, out); // gọi lại với out cũ: không còn dư
  check('queryRadius(out) reuse overwrites (no leftovers)', sameSet(out, [12]), `[${out}]`);
}

// --- 7b. queryCell với out tái dùng (Q16) --------------------------------------
// Không out → vẫn mảng mới (mục 3 đã pin); có out → trả chính out, nội
// dung đúng, gọi lại ghi đè không còn dư. Fixture lúc này: ô (0,0) có
// {2, 10, 99} (id 1 đã dời sang (300,300) ở mục 5, id 3 sang (200,200)).
{
  const out = [];
  const c1 = idx.queryCell(0, 0, out);
  check('queryCell(out) returns the same array', c1 === out);
  check('queryCell(out) contents match the cell', sameSet(out, [2, 10, 99]), `[${sorted(out)}]`);
  idx.queryCell(200, 200, out); // gọi lại với out cũ: không còn dư
  check('queryCell(out) reuse overwrites (no leftovers)', sameSet(out, [3]), `[${sorted(out)}]`);
  const a = idx.queryRadius(0, 0, 130);
  const b = idx.queryRadius(0, 0, 130);
  check('queryRadius without out returns a fresh array each call', a !== b && sameSet(a, b));
}

// --- 8. forEachNear --------------------------------------------------------------
{
  const seen = [];
  idx.forEachNear(0, 0, 130, (id) => { seen.push(id); return true; });
  check('forEachNear visits exactly the radius set', sameSet(seen, bruteRadius(0, 0, 130)), `[${sorted(seen)}]`);
  let calls = 0;
  idx.forEachNear(0, 0, 130, () => { calls++; return calls < 2; });
  check('forEachNear stops early when fn returns false', calls === 2, `calls=${calls}`);
  let negCalls = 0;
  idx.forEachNear(0, 0, -1, () => { negCalls++; return true; });
  check('forEachNear with r<0 calls fn 0 times', negCalls === 0);
  check('queryRadius with r<0 returns []', idx.queryRadius(0, 0, -1).length === 0);
  // Q16: gọi lồng forEachNear trong fn (depth guard) — lần ngoài vẫn
  // duyệt đủ tập, lần trong cũng đủ tập, không phá copy của nhau.
  {
    const outerSeen = [];
    const innerSeen = [];
    let nested = false;
    idx.forEachNear(0, 0, 130, (id) => {
      outerSeen.push(id);
      if (!nested) {
        nested = true;
        idx.forEachNear(0, 0, 130, (inner) => { innerSeen.push(inner); return true; });
      }
      return true;
    });
    check('forEachNear nested call: outer still visits the full set', sameSet(outerSeen, bruteRadius(0, 0, 130)), `[${sorted(outerSeen)}]`);
    check('forEachNear nested call: inner visits the full set', sameSet(innerSeen, bruteRadius(0, 0, 130)), `[${sorted(innerSeen)}]`);
  }
}

// --- 9. Stress xác định (LCG seed cố định) --------------------------------------
{
  const idx2 = S.createSpatialIndex(25);
  const truth2 = new Map();
  let s = 123456789;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let id = 100; id < 300; id++) {
    const x = rnd() * 1000 - 500;
    const z = rnd() * 1000 - 500;
    truth2.set(id, { x, z });
    idx2.insert(id, x, z);
  }
  // 30 lần update + 20 lần remove, toàn bộ từ LCG (deterministic).
  for (let i = 0; i < 30; i++) {
    const id = 100 + Math.floor(rnd() * 200);
    const x = rnd() * 1000 - 500;
    const z = rnd() * 1000 - 500;
    truth2.set(id, { x, z });
    idx2.update(id, x, z);
  }
  for (let i = 0; i < 20; i++) {
    const id = 100 + Math.floor(rnd() * 200);
    truth2.delete(id);
    idx2.remove(id);
  }
  const brute2 = (x, z, r) => {
    const res = [];
    for (const [id, p] of truth2) if (Math.hypot(p.x - x, p.z - z) <= r) res.push(id);
    return res;
  };
  let stressFail = 0;
  for (let q = 0; q < 12; q++) {
    const x = rnd() * 1000 - 500;
    const z = rnd() * 1000 - 500;
    const r = [5, 20, 28, 60, 130][q % 5];
    const got = idx2.queryRadius(x, z, r);
    const want = brute2(x, z, r);
    if (!sameSet(got, want)) {
      stressFail++;
      console.log(`FAIL  stress query ${q} (${x.toFixed(1)},${z.toFixed(1)},r=${r}): got [${sorted(got)}] want [${sorted(want)}]`);
    }
  }
  check('stress: 12 queryRadius after 200 inserts + 30 updates + 20 removes match brute force', stressFail === 0, `${stressFail} mismatches`);
  {
    const seen = [];
    idx2.forEachNear(0, 0, 60, (id) => { seen.push(id); return true; });
    check('stress: forEachNear (0,0,r=60) matches brute force', sameSet(seen, brute2(0, 0, 60)), `[${sorted(seen)}]`);
  }
}

// --- 10. clear ------------------------------------------------------------------
idx.clear();
check('clear: queryRadius empty', idx.queryRadius(0, 0, 1000).length === 0);
check('clear: queryCell empty', idx.queryCell(0, 0).length === 0);
{
  let calls = 0;
  idx.forEachNear(0, 0, 1000, () => { calls++; return true; });
  check('clear: forEachNear visits nothing', calls === 0);
}

// --- 11. Building index (refactor S2) ---------------------------------------
// Nhà là DIỆN TÍCH: mỗi nhà vào MỌI ô bbox chạm tới (như bldGrid cũ).
// Đối chiếu KHỚP HOÀN TOÀN (cả thứ tự) với bản port trực tiếp code cũ
// buildSpatialGrid / nearbyBuildingIds / hitBuildingFast — không chỉ
// cùng tập hợp, vì caller duyệt theo thứ tự đó (isPlayerBlocked...).
check('building: exports createBuildingIndex + BuildingIndex', src.includes('export function createBuildingIndex') && src.includes('export interface BuildingIndex'), 'missing export');
check('building: bundle exports createBuildingIndex', typeof S.createBuildingIndex === 'function');
check('building: cellSize 0 throws', (() => { try { S.createBuildingIndex(0, []); return false; } catch { return true; } })());

// Fixture: nhà nhỏ trong 1 ô; nhà vắt 4 ô; nhà đúng biên ô; nhà tọa độ âm;
// nhà KHỔNG LỒ vắt 14 ô (tâm ở ô (0,2) nhưng phủ tới ô (-3,1) — index
// điểm theo tâm sẽ MẤT nhà này khi query ở mép xa, đây là case quyết
// định vì sao nhà cần index diện tích riêng).
const bboxes = [
  { minX: 2, minY: 3, maxX: 10, maxY: 12 },       // 0: gọn trong ô (0,0)
  { minX: 20, minY: 20, maxX: 30, maxY: 30 },    // 1: vắt 4 ô quanh (25,25)
  { minX: 25, minY: 0, maxX: 50, maxY: 25 },     // 2: đúng biên ô 25/50
  { minX: -30, minY: -30, maxX: -26, maxY: -26 }, // 3: tọa độ âm, ô (-2,-2)
  { minX: -60, minY: 40, maxX: 90, maxY: 60 },   // 4: khổng lồ, 14 ô
  { minX: 5, minY: 5, maxX: 5, maxY: 5 },        // 5: suy biến 1 điểm, ô (0,0)
];
const bIdx = S.createBuildingIndex(25, bboxes);
check('building: cellSize exposed', bIdx.cellSize === 25, String(bIdx.cellSize));

// --- Bản port trực tiếp code cũ (bldGrid) làm ground truth ---
const oldGrid = new Map();
for (let i = 0; i < bboxes.length; i++) {
  const bb = bboxes[i];
  for (let gx = Math.floor(bb.minX / 25); gx <= Math.floor(bb.maxX / 25); gx++) {
    for (let gy = Math.floor(bb.minY / 25); gy <= Math.floor(bb.maxY / 25); gy++) {
      const k = `${gx},${gy}`;
      let list = oldGrid.get(k);
      if (!list) { list = []; oldGrid.set(k, list); }
      list.push(i);
    }
  }
}
const oldNearby = (x, z, r = 1) => {
  const gx0 = Math.floor(x / 25);
  const gy0 = Math.floor(z / 25);
  const out = new Set();
  for (let gx = gx0 - r; gx <= gx0 + r; gx++) {
    for (let gy = gy0 - r; gy <= gy0 + r; gy++) {
      const list = oldGrid.get(`${gx},${gy}`);
      if (list) for (const id of list) out.add(id);
    }
  }
  return [...out];
};
const oldCell = (x, z) => oldGrid.get(`${Math.floor(x / 25)},${Math.floor(z / 25)}`) ?? [];
const sameOrder = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

// Case quyết định: nhà khổng lồ phải trúng ở mép xa, dù tâm ở ô khác.
check('building: huge house found at far edge cell (-3,1)', bIdx.queryCell(-55, 45).includes(4), `[${bIdx.queryCell(-55, 45)}]`);
check('building: huge house found at far edge cell (3,2)', bIdx.queryCell(85, 55).includes(4), `[${bIdx.queryCell(85, 55)}]`);
check('building: boundary house in cell (1,0) and (2,1)', bIdx.queryCell(25, 0).includes(2) && bIdx.queryCell(50, 25).includes(2), '');
check('building: negative-coord house in cell (-2,-2)', sameOrder(bIdx.queryCell(-27, -27), [3]), `[${bIdx.queryCell(-27, -27)}]`);

// Đối chiếu toàn bộ lưới điểm probe × r: thứ tự + nội dung phải khớp hẳn.
{
  let cellFail = 0;
  let nearbyFail = 0;
  for (let x = -70; x <= 100; x += 7) {
    for (let z = -40; z <= 70; z += 7) {
      if (!sameOrder(bIdx.queryCell(x, z), oldCell(x, z))) {
        cellFail++;
        if (cellFail <= 3) console.log(`FAIL  building cell (${x},${z}): got [${bIdx.queryCell(x, z)}] want [${oldCell(x, z)}]`);
      }
      for (const r of [0, 1, 2]) {
        if (!sameOrder(bIdx.queryNearby(x, z, r), oldNearby(x, z, r))) {
          nearbyFail++;
          if (nearbyFail <= 3) console.log(`FAIL  building nearby (${x},${z},r=${r}): got [${bIdx.queryNearby(x, z, r)}] want [${oldNearby(x, z, r)}]`);
        }
      }
    }
  }
  check('building: queryCell matches old bldGrid on probe grid (order + content)', cellFail === 0, `${cellFail} mismatches`);
  check('building: queryNearby matches old nearbyBuildingIds on probe grid x r=0,1,2', nearbyFail === 0, `${nearbyFail} mismatches`);
}
{
  const c = bIdx.queryCell(0, 0);
  c.push(9999);
  check('building: queryCell returns a copy', sameOrder(bIdx.queryCell(0, 0), oldCell(0, 0)), `[${bIdx.queryCell(0, 0)}]`);
}
// --- Q16: queryCell / queryNearby với out tái dùng ---------------------------
// Không out → vẫn mảng mới (đã pin ở trên); có out → trả chính out,
// nội dung + thứ tự khớp bản cũ, gọi lại ghi đè không còn dư.
{
  const out = [];
  const c1 = bIdx.queryCell(0, 0, out);
  check('building: queryCell(out) returns the same array', c1 === out);
  check('building: queryCell(out) contents match (order + content)', sameOrder(out, oldCell(0, 0)), `[${out}]`);
  bIdx.queryCell(-27, -27, out);
  check('building: queryCell(out) reuse overwrites (no leftovers)', sameOrder(out, [3]), `[${out}]`);
  const n1 = bIdx.queryNearby(0, 0, 1, out);
  check('building: queryNearby(out) returns the same array', n1 === out);
  check('building: queryNearby(out) contents match old (order + content)', sameOrder(out, oldNearby(0, 0, 1)), `[${out}]`);
  bIdx.queryNearby(85, 55, 0, out);
  check('building: queryNearby(out) reuse overwrites (no leftovers)', sameOrder(out, oldNearby(85, 55, 0)), `[${out}]`);
}
{
  const empty = S.createBuildingIndex(25, []);
  check('building: empty index queryCell []', empty.queryCell(0, 0).length === 0);
  check('building: empty index queryNearby []', empty.queryNearby(0, 0, 2).length === 0);
}

// --- 12. main3d.ts đã nối sang buildingIndex (S2) ---------------------------
{
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  check('main3d: imports createBuildingIndex from spatial3d', main.includes("from './spatial3d'") && main.includes('createBuildingIndex'), 'no import');
  check('main3d: buildingIndex declared', main.includes('let buildingIndex'), 'no buildingIndex');
  check('main3d: buildSpatialGrid delegates to createBuildingIndex', main.includes('createBuildingIndex(BLD_CELL,'), 'not delegated');
  check('main3d: no bldGrid code left (only comments may mention it)', !/\bbldGrid\s*=/.test(main) && !/bldGrid\.get/.test(main), 'bldGrid code remains');
}

// --- 13. Q16: call site nóng truyền scratch (không alloc mỗi frame) -----------
{
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const worldSim = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: callback NPC bắn sống ở đây
  const ai = readFileSync('src/renderer3d/zombieAi3d.ts', 'utf8');
  check('Q16: nearbyBuildingIds passes scratch to queryNearby', main.includes('queryNearby(x, z, r, nearbyScratch)'), 'no nearbyScratch');
  check('Q16: hitBuildingFast passes scratch to queryCell', main.includes('queryCell(x, z, buildingCellScratch)'), 'no buildingCellScratch');
  check('Q16: nearestLiveZombieWithin passes scratch to queryRadius', main.includes('queryRadius(player.x, player.z, radius, nearestZombieScratch)'), 'no nearestZombieScratch');
  check('Q16: fire loop passes scratch to queryRadius', main.includes('queryRadius(f.x, f.z, f.radius, fireQueryScratch)'), 'no fireQueryScratch');
  check('Q16: NPC callback passes scratch to queryRadius (S10d: callback trong worldSim)', worldSim.includes('queryRadius(nx, nz, maxD, npcQueryScratch)'), 'no npcQueryScratch');
  check('Q16: emitNoise passes scratch to queryRadius', ai.includes('queryRadius(x, z, radius, this.emitScratch)'), 'no emitScratch');
}

console.log(`\nspatial3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
