// check_computedoor3d.mjs — đợt 27 việc 1/4: sửa `computeDoor` lệch
// nhà lõm (test 137).
// - Trước: pháp tuyến cửa tính theo centroid ("points away from the
//   building centroid", interior.ts:73-87). Với nhà chữ L, centroid
//   có thể nằm ngoài nhà (417 nhà, 2,0%) và chĩa pháp tuyến vào
//   trong — cửa + biển + dải tầng trệt (đợt 26 bandall dùng door.nx)
//   bị đặt vào phía trong tường, nhìn từ phố là tường trống.
// - Sau: pháp tuyến theo signed-area winding (cùng convention với
//   wall builder ở cityMesh.ts:766+): outward = (wSign*uy, -wSign*ux).
//   Đo thật trên map: cửa sai hướng 59 nhà (HC 9, PC 26, GH 10,
//   BM 14) -> 0 nhà; số lượng cửa/biển/dải không đổi, +0 tris,
//   +0 draw call (chỉ đổi dấu pháp tuyến của 59 nhà).
// Pure-logic self-check (node, no browser): unit test trên polygon
// chữ L (cả 2 chiều winding) + đo toàn bộ cửa trên map thật 4 quận
// qua planCityDetails.
// Run: node scripts/check_computedoor3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master
// 0d728abf (59 cửa sai hướng + unit test chữ L đỏ).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-computedoor3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-computedoor3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (cityMesh.ts/interior.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { planCityDetails, computeDoor, pointInPoly, polyCentroid } = m;
if (typeof planCityDetails !== 'function' || typeof computeDoor !== 'function' || typeof pointInPoly !== 'function') {
  console.log('FAIL: planCityDetails/computeDoor/pointInPoly missing (computedoor not implemented)');
  process.exit(1);
}

const interiorSrc = readFileSync('src/interior.ts', 'utf8');
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- 1) Wiring: pháp tuyến theo signed-area, không centroid ----------
assert(interiorSrc.includes('wSign'), 'computeDoor must use signed-area winding (wSign)');
assert(!interiorSrc.includes('(mid.x - cx) * nx'), 'computeDoor must not flip the normal by centroid anymore');
assert(!interiorSrc.includes('points away from the building centroid'), 'DoorInfo comment must not claim centroid-based normal');

// ---------- 2) Unit: polygon chữ L (cả 2 chiều winding) + hình vuông ----------
// L: hình 10x10 thiếu góc trên-phải 6x6. Centroid trung bình đỉnh
// (4.67, 4.67) nằm NGOÀI nhà (vùng thiếu) — đúng trường hợp cũ sai.
// Cạnh lõm (10,4)->(4,4), mid (7,4): pháp tuyến ngoài phải là (0, +1)
// (lên trên, vào khoảng lõm), không phải (0, -1) (chĩa vào thân nhà).
const L_CCW = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
const L_CW = [...L_CCW].reverse();
const SQUARE = [[0, 0], [10, 0], [10, 10], [0, 10]];
const pickEdge74 = (x, y) => (x === 7 && y === 4 ? 0 : 100);
const pickEdge50 = (x, y) => (x === 5 && y === 0 ? 0 : 100);
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

for (const [name, poly] of [['L-CCW', L_CCW], ['L-CW', L_CW]]) {
  const c = polyCentroid(poly);
  assert(!pointInPoly(c.x, c.y, poly), `${name}: centroid (${c.x.toFixed(2)}, ${c.y.toFixed(2)}) must be OUTSIDE the L (test case validity)`);
  const door = computeDoor({ poly }, pickEdge74);
  assert(JSON.stringify(door.edge) === JSON.stringify([10, 4, 4, 4]) || JSON.stringify(door.edge) === JSON.stringify([4, 4, 10, 4]),
    `${name}: door edge must be the concave edge (got ${JSON.stringify(door.edge)})`);
  assert(approx(door.nx, 0) && approx(door.ny, 1),
    `${name}: door normal must be (0, +1) outward into the notch (got (${door.nx.toFixed(3)}, ${door.ny.toFixed(3)}))`);
  assert(!pointInPoly(door.mid.x + door.nx * 0.5, door.mid.y + door.ny * 0.5, poly),
    `${name}: mid + n*0.5 must be OUTSIDE the polygon`);
  assert(pointInPoly(door.mid.x - door.nx * 0.1, door.mid.y - door.ny * 0.1, poly),
    `${name}: mid - n*0.1 must be INSIDE the polygon`);
}
// Hình vuông (control): cả cũ lẫn mới đều đúng — không regression.
{
  const door = computeDoor({ poly: SQUARE }, pickEdge50);
  assert(approx(door.nx, 0) && approx(door.ny, -1),
    `square: door normal must stay (0, -1) (got (${door.nx.toFixed(3)}, ${door.ny.toFixed(3)}))`);
}

// ---------- 3) Map thật 4 quận: mọi cửa đều hướng ra ngoài ----------
const BOUNDS = {
  'hoang-cau': { houses: 3044, signs: 1642 },
  'pho-co': { houses: 11079, signs: 6049 },
  'ga-hanoi': { houses: 4019, signs: 2157 },
  'bach-mai': { houses: 2658, signs: 1397 },
};
// Spot: 2 nhà showcase (cửa sai hướng trên master, đã đo bằng script):
// HC 179 (nhà, cạnh 29,3m, cửa (760.0, -668.1)) và HC 693 (thương mại,
// cạnh 7,4m, cửa (-364.4, -106.1)).
const SPOTS = [
  { zone: 'hoang-cau', bIdx: 179, nx: 0.96, ny: 0.27 },
  { zone: 'hoang-cau', bIdx: 693, nx: 0.24, ny: 0.97 },
];
const foundSpots = new Set();
for (const zone of Object.keys(BOUNDS)) {
  const map = loadZone(zone);
  const details = planCityDetails(map);
  const bound = BOUNDS[zone];
  // 3a) Số lượng không đổi: 1 cửa/nhà, 1 dải/cửa, biển không đổi
  // (fix chỉ đổi dấu pháp tuyến, không đổi cạnh được chọn).
  assert(details.doors.length === bound.houses,
    `${zone}: doors ${details.doors.length} != expected houses ${bound.houses}`);
  assert(details.bands.length === details.doors.length,
    `${zone}: bands ${details.bands.length} != doors ${details.doors.length} (1 band/door)`);
  assert(details.signs.length === bound.signs,
    `${zone}: signs ${details.signs.length} != expected ${bound.signs} (fix must not change sign count)`);
  // 3b) Mọi cửa: pháp tuyến đơn vị, vuông góc cạnh, hướng ra ngoài.
  let maxNormErr = 0;
  let maxDotErr = 0;
  let wrong = 0;
  let firstWrong = null;
  for (const d of details.doors) {
    const poly = map.buildings[d.bIdx].poly;
    maxNormErr = Math.max(maxNormErr, Math.abs(Math.hypot(d.nx, d.nz) - 1));
    maxDotErr = Math.max(maxDotErr, Math.abs(d.nx * d.ux + d.nz * d.uz));
    const outOk = !pointInPoly(d.x + d.nx * 0.5, d.z + d.nz * 0.5, poly);
    const inOk = pointInPoly(d.x - d.nx * 0.1, d.z - d.nz * 0.1, poly);
    if (!outOk || !inOk) {
      wrong++;
      if (!firstWrong) firstWrong = { bIdx: d.bIdx, outOk, inOk };
    }
    for (const sp of SPOTS) {
      if (sp.zone === zone && d.bIdx === sp.bIdx) {
        foundSpots.add(`${sp.zone}:${sp.bIdx}`);
        assert(approx(d.nx, sp.nx, 0.01) && approx(d.nz, sp.ny, 0.01),
          `${zone} bIdx ${sp.bIdx}: door normal must be ~(${sp.nx}, ${sp.ny}) after fix (got (${d.nx.toFixed(2)}, ${d.nz.toFixed(2)}))`);
      }
    }
  }
  assert(maxNormErr < 1e-9, `${zone}: door normals must be unit (max err ${maxNormErr})`);
  assert(maxDotErr < 1e-9, `${zone}: door normals must be perpendicular to edge (max dot ${maxDotErr})`);
  assert(wrong === 0,
    `${zone}: ${wrong} doors point inward (first: ${firstWrong ? `bIdx ${firstWrong.bIdx} outOk=${firstWrong.outOk} inOk=${firstWrong.inOk}` : 'none'}) — must be 0`);
  console.log(`ok: ${zone} doors=${details.doors.length} bands=${details.bands.length} signs=${details.signs.length} wrongDoors=${wrong}`);
}
for (const sp of SPOTS) {
  assert(foundSpots.has(`${sp.zone}:${sp.bIdx}`), `spot house ${sp.zone} bIdx ${sp.bIdx} must exist with a door`);
}

console.log(`\ncomputedoor3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
