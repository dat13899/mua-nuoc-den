// Spatial index 3D check (refactor S1): module thuần spatial3d.ts —
// insert/update/remove/clear/queryRadius/queryCell/forEachNear phải
// khớp brute force (quét toàn bộ điểm, Math.hypot) trên fixture cố
// định + stress xác định (LCG seed cố định, không Math.random).
// Pure-module tests via esbuild bundle, như check_clothing3d.mjs.
// Fail-on-old: FAILS on master f13f6cc (no spatial3d.ts).
// Run: node scripts/check_spatial3d.mjs
import { buildSync } from 'esbuild';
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

console.log(`\nspatial3d: ${total - fail}/${total} checks passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
