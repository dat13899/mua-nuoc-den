// check_bandall3d.mjs — đợt 26 việc 2/4: mở rộng dải tầng trệt
// cho MỌI nhà (trước đây chỉ nhà có biển).
// - Trước (đợt 24 streetpolish + đợt 25 signtypes): dải đặt theo
//   biển (bands = signs, 1 quad = 2 tris / biển); nhà không biển
//   (45% nhà) tầng trệt trống trơn.
// - Sau: dải đặt theo cửa (bands = doors, 1 quad = 2 tris / nhà);
//   mọi nhà đều có đúng 1 cửa (badRing = 0 cả 4 quận) nên không có
//   trường hợp biên. Giữ ×0,58, cao 0–2,9m, gộp vào mesh nhà,
//   +0 draw call. +19.110 tris (9.555 nhà chưa có dải), vừa trần
//   cả 4 quận (BM chật nhất, còn ~3.378).
// - Số liệu đo thật từ map (planCityDetails, 2026-12-11):
//   nhà/cửa: HC 3044, PC 11079, GH 4019, BM 2658 (tổng 20.800);
//   biển nay: HC 1642, PC 6049, GH 2157, BM 1397;
//   tris sau mở rộng: HC 411.499/450k, PC 914.925/1M,
//   GH 523.708/550k, BM 396.622/400k.
// Pure-logic self-check (node, no browser): bundles
// src/renderer3d/cityMesh.ts with esbuild and asserts the band
// plan + geometry + the 4-zone tris/draw-call budgets against
// the real map JSONs.
// Run: node scripts/check_bandall3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master
// e5dd1a34 (không có CityBand/bands trong plan, bands = signs).
import { buildSyncCached } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-bandall3d-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-bandall3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (cityMesh.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  CITY_BAND_H, CITY_BAND_DIM, CITY_BAND_OFF,
  planCityDetails, buildCity3D,
} = m;
if (typeof planCityDetails !== 'function' || typeof buildCity3D !== 'function') {
  console.log('FAIL: planCityDetails/buildCity3D missing (bandall not implemented)');
  process.exit(1);
}

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');

// ---------- 1) Hằng số dải tầng trệt (giữ nguyên đợt 24) ----------
assert(CITY_BAND_H === 2.9, `CITY_BAND_H must be 2.9 (got ${CITY_BAND_H})`);
assert(CITY_BAND_DIM === 0.58, `CITY_BAND_DIM must be 0.58 (got ${CITY_BAND_DIM})`);
assert(CITY_BAND_OFF === 0.01, `CITY_BAND_OFF must be 0.01 (got ${CITY_BAND_OFF})`);

// ---------- 2) Wiring: plan có bands, build dùng bands ----------
assert(citySrc.includes('bands: CityBand[]'), 'CityDetails must carry bands: CityBand[]');
assert(citySrc.includes('bands.push({'), 'planCityDetails must push 1 band per door');
assert(citySrc.includes('details.bands.length'), 'shopFront.bands must read details.bands.length');
assert(citySrc.includes('details.bands[bandPtr]'), 'buildCity3D must draw bands from details.bands (bandPtr)');

// ---------- 3) Map thật: 1 dải / nhà + ngân sách tris/draw call ----------
const BOUNDS = {
  'hoang-cau': { houses: 3044, tris: 450000, drawCalls: 23 },
  'pho-co': { houses: 11079, tris: 1000000, drawCalls: 24 },
  'ga-hanoi': { houses: 4019, tris: 550000, drawCalls: 23 },
  'bach-mai': { houses: 2658, tris: 400000, drawCalls: 28 },
};
// Spot: nhà KHÔNG biển vẫn có dải — HC trường 562, BM trường 1488
// (trước đây TẠP HÓA, đợt 25 signtypes đã bỏ biển).
const SPOTS = [
  { zone: 'hoang-cau', bIdx: 562 },
  { zone: 'bach-mai', bIdx: 1488 },
];
const foundSpots = new Set();
for (const zone of Object.keys(BOUNDS)) {
  const map = loadZone(zone);
  const details = planCityDetails(map);
  const res = buildCity3D(map);
  const bound = BOUNDS[zone];
  // 3a) 1 dải / cửa: bands = doors, doors = số nhà (badRing = 0).
  assert(details.doors.length === bound.houses,
    `${zone}: doors ${details.doors.length} != expected houses ${bound.houses}`);
  assert(details.bands.length === details.doors.length,
    `${zone}: bands ${details.bands.length} != doors ${details.doors.length} (1 band/house)`);
  assert(res.shopFront.bands === details.doors.length,
    `${zone}: build shopFront.bands ${res.shopFront.bands} != doors ${details.doors.length}`);
  // 3b) Mỗi dải ứng đúng 1 cửa (cùng bIdx, không trùng), rộng dải
  // hợp lệ: 0 < w, bandW = min(edgeLen, max(w + 1, 3)) <= edgeLen.
  const doorIdx = new Set(details.doors.map((d) => d.bIdx));
  const seenBand = new Set();
  for (const b of details.bands) {
    assert(doorIdx.has(b.bIdx), `${zone}: band bIdx ${b.bIdx} has no door (1 band/door)`);
    assert(!seenBand.has(b.bIdx), `${zone}: duplicate band for bIdx ${b.bIdx}`);
    seenBand.add(b.bIdx);
    const bandW = Math.min(b.edgeLen, Math.max(b.w + 1.0, 3.0));
    assert(b.w > 0 && b.edgeLen > 0 && bandW > 0 && bandW <= b.edgeLen + 1e-9,
      `${zone}: band bIdx ${b.bIdx} has bad width (w=${b.w}, edgeLen=${b.edgeLen}, bandW=${bandW})`);
    for (const sp of SPOTS) {
      if (sp.zone === zone && b.bIdx === sp.bIdx) foundSpots.add(`${sp.zone}:${sp.bIdx}`);
    }
  }
  // 3c) Nhà không biển vẫn có dải — biển ít hơn dải (signs < bands).
  assert(res.shopFront.signs < res.shopFront.bands,
    `${zone}: signs ${res.shopFront.signs} must be < bands ${res.shopFront.bands} (signless houses have bands too)`);
  // 3d) Ngân sách tris + draw call (trần đã kín, không nâng).
  assert(res.stats.triangles < bound.tris,
    `${zone}: triangles ${res.stats.triangles} >= ceiling ${bound.tris}`);
  assert(res.stats.drawCallsEst <= bound.drawCalls,
    `${zone}: drawCallsEst ${res.stats.drawCallsEst} > ceiling ${bound.drawCalls}`);
  console.log(`ok: ${zone} houses=${details.doors.length} bands=${res.shopFront.bands} signs=${res.shopFront.signs} tris=${res.stats.triangles}/${bound.tris} drawCallsEst=${res.stats.drawCallsEst}/${bound.drawCalls}`);
}
for (const sp of SPOTS) {
  assert(foundSpots.has(`${sp.zone}:${sp.bIdx}`), `spot signless house ${sp.zone} bIdx ${sp.bIdx} must have a band`);
}

console.log(`\nbandall3d: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
