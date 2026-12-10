// check_b1city3d.mjs — PILLAR B1: Kiến trúc Hà Nội 2026 cho game 3D.
// Bảng màu F4map (tường giữ 95% màu gốc, mái giữ 85%), texture
// stucco/bê-tông procedural, ban công, mái hiên di động, biển hiệu
// tầng 1, parapet, mái dốc, tum cầu thang, bồn nước inox, khối HVAC,
// đèn tuýp trắng xen vàng, ACES tone mapping — tất cả batch vào
// bldBuilder/litBuilder, không thêm draw call (trần 21).
// MAP-AGNOSTIC: mọi ngưỡng suy từ dữ liệu map lúc chạy.
// Fail-on-old: FAILS on master 580b6ea (không có plan B1 nào).
// Run: node scripts/check_b1city3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { getCachedPlan } from './check-plan-cache.mjs';
import { getRunPlansForBuild } from './check-plan-cache-run.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-b1-city-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-b1-city-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const need = ['planCityDetails', 'buildCity3D', 'buildingColors3D', 'AWNING_COLORS', 'SIGN_COLORS', 'LIT_COLORS_3D', 'CITY_BALCONY_DEPTH', 'CITY_PARAPET_H', 'CITY_SLOPE_RISE'];
for (const n of need) {
  if (typeof m[n] === 'undefined') {
    console.log(`FAIL: ${n} missing from src/renderer3d/cityMesh.ts (B1 Hanoi architecture not implemented)`);
    process.exit(1);
  }
}
const { planCityDetails, buildCity3D, buildingColors3D, AWNING_COLORS, SIGN_COLORS, LIT_COLORS_3D, CITY_BALCONY_DEPTH, CITY_PARAPET_H, CITY_SLOPE_RISE } = m;
const { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } = m;

const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const stripClosed = (ring) => (ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring);
const edgesOf = (ring) => {
  const r = stripClosed(ring);
  const out = [];
  for (let i = 0; i < r.length; i++) {
    const [x1, z1] = r[i]; const [x2, z2] = r[(i + 1) % r.length];
    out.push({ x1, z1, x2, z2, len: Math.hypot(x2 - x1, z2 - z1), mx: (x1 + x2) / 2, mz: (z1 + z2) / 2 });
  }
  return out;
};
const signedArea = (ring) => {
  const r = stripClosed(ring);
  let a = 0;
  for (let i = 0; i < r.length; i++) { const [x1, z1] = r[i]; const [x2, z2] = r[(i + 1) % r.length]; a += x1 * z2 - x2 * z1; }
  return a;
};
const polyArea = (ring) => Math.abs(signedArea(ring)) / 2;
const sample = (arr, n, seed) => {
  const rng = mulberry32(seed);
  const idx = new Set();
  const out = [];
  if (arr.length <= n) return arr.slice();
  while (out.length < n) { const i = Math.floor(rng() * arr.length); if (!idx.has(i)) { idx.add(i); out.push(arr[i]); } }
  return out;
};
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const colKey = (c) => c.map((v) => v.toFixed(3)).join(',');

// ---------- 0) static wiring: palette mix, stucco texture, ACES ----------
// loop12-eyefix: số liệu đổi theo kiểm mắt — mái/tường cũ trộn
// quá nhiều trắng (mái giữ 45%, tường giữ 15%) nên nhà ra xám nhợt
// (#b8b8b6); nay mái giữ 85% màu gốc (trộn 15% về trắng), tường giữ
// 95% (trộn 5% về trắng). mix01(a, b, t) = a*t + b*(1−t) nên trọng
// số chính là phần màu gốc được giữ.
assert(citySrc.includes('0.95') && citySrc.includes('95%'), 'cityMesh.ts: wall mix must keep 95% of the palette colour (mix weight 0.95)');
assert(citySrc.includes('0.85') && citySrc.includes('85%'), 'cityMesh.ts: roof mix must keep 85% of the palette colour (mix weight 0.85)');
assert(citySrc.includes('createElement') && citySrc.includes('canvas'), 'cityMesh.ts: stucco texture must be a procedural canvas texture');
assert(citySrc.includes('RepeatWrapping'), 'cityMesh.ts: stucco texture must use RepeatWrapping');
assert(citySrc.includes("typeof document === 'undefined'"), 'cityMesh.ts: stucco texture must guard node (no document) so node checks keep working');
assert(citySrc.includes('map:') || citySrc.includes('map :'), 'cityMesh.ts: building material must carry the stucco texture as map');
assert(mainSrc.includes('ACESFilmicToneMapping'), 'main3d.ts: renderer must use THREE.ACESFilmicToneMapping (B1 ACES)');
assert(!mainSrc.includes('LinearToneMapping'), 'main3d.ts: LinearToneMapping must be gone (replaced by ACES)');
assert(/toneMappingExposure\s*=\s*1\.[0-9]+/.test(mainSrc), 'main3d.ts: ACES exposure must be set explicitly');

// ---------- 1) lit colours: white tube-lights alternating with warm ----------
{
  const hasWhiteTube = LIT_COLORS_3D.some((c) => c[0] >= 0.9 && c[1] >= 0.9 && c[2] >= 0.9);
  const hasWarm = LIT_COLORS_3D.some((c) => c[0] >= 0.95 && c[1] < 0.85 && c[2] < 0.7);
  assert(LIT_COLORS_3D.length >= 4, `LIT_COLORS_3D must list >= 4 colours (white tube + warm), got ${LIT_COLORS_3D.length}`);
  assert(hasWhiteTube, 'LIT_COLORS_3D must include a near-white tube-light colour (all channels >= 0.9)');
  assert(hasWarm, 'LIT_COLORS_3D must keep a warm yellow colour');
  assert(AWNING_COLORS.length >= 4, `AWNING_COLORS must list >= 4 colours (xanh/do/xanh la/vang), got ${AWNING_COLORS.length}`);
  assert(SIGN_COLORS.length >= 3, `SIGN_COLORS must list >= 3 colours, got ${SIGN_COLORS.length}`);
  assert(Math.abs(CITY_BALCONY_DEPTH - 0.9) < 0.01, `CITY_BALCONY_DEPTH must be 0.9m, got ${CITY_BALCONY_DEPTH}`);
  assert(CITY_PARAPET_H >= 0.3 && CITY_PARAPET_H <= 0.6, `CITY_PARAPET_H must be 0.3–0.6m, got ${CITY_PARAPET_H}`);
  assert(CITY_SLOPE_RISE >= 0.6 && CITY_SLOPE_RISE <= 1.2, `CITY_SLOPE_RISE must be 0.6–1.2m, got ${CITY_SLOPE_RISE}`);
}

// ---------- 2) per-zone plan checks ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const validIdx = map.buildings.map((b, i) => i).filter((i) => (map.buildings[i].poly?.length ?? 0) >= 3);
  const buildings = validIdx.map((i) => map.buildings[i]);
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung (check-plan-cache.mjs)
  // — y hệt gọi live; call determinism bên dưới vẫn gọi live như cũ.
  const plan = getCachedPlan('city', zone);
  const n = buildings.length;

  // Plan must carry every B1 list.
  for (const k of ['balconies', 'awnings', 'signs', 'parapets', 'slopedRoofs', 'roofBoxes']) {
    assert(Array.isArray(plan[k]), `${zone}: plan.${k} missing (not an array)`);
  }
  const { balconies, awnings, signs, parapets, slopedRoofs, roofBoxes } = plan;

  // Coverage: details must be common, not token.
  assert(balconies.length >= 0.03 * n, `${zone}: balconies ${balconies.length} < 3% of ${n} buildings`);
  assert(awnings.length >= 0.03 * n, `${zone}: awnings ${awnings.length} < 3% of ${n} buildings`);
  assert(signs.length >= 0.05 * n, `${zone}: signs ${signs.length} < 5% of ${n} buildings`);
  assert(parapets.length >= 0.2 * n, `${zone}: parapets ${parapets.length} < 20% of ${n} buildings`);
  assert(slopedRoofs.length >= 0.02 * n, `${zone}: sloped roofs ${slopedRoofs.length} < 2% of ${n} buildings`);
  assert(roofBoxes.length >= 0.05 * n, `${zone}: roof boxes ${roofBoxes.length} < 5% of ${n} buildings`);
  // At most one balcony / awning / sign per building (budget control).
  const perB = (arr) => { const s = new Set(arr.map((d) => d.bIdx)); return s.size === arr.length; };
  assert(perB(balconies), `${zone}: a building has >1 balcony`);
  assert(perB(awnings), `${zone}: a building has >1 awning`);
  assert(perB(signs), `${zone}: a building has >1 shop sign`);

  // Sampled balconies: on a wall edge, inside wall height, upper floor.
  for (const bc of sample(balconies, 60, 23)) {
    const b = map.buildings[bc.bIdx];
    const edges = edgesOf(b.poly);
    let dMin = Infinity;
    for (const e of edges) { const d = distToSegment(bc.x, bc.z, e.x1, e.z1, e.x2, e.z2); if (d < dMin) dMin = d; }
    assert(dMin < 0.15, `${zone}: balcony of building ${bc.bIdx} is ${dMin.toFixed(2)}m off its wall edge`);
    const h = Math.max(3.0, Math.min(55.0, b.h));
    assert(bc.y >= 3.5 && bc.y <= h - 0.5, `${zone}: balcony of building ${bc.bIdx} at y=${bc.y.toFixed(1)} outside wall height ${h}`);
    assert(bc.floor >= 1, `${zone}: balcony of building ${bc.bIdx} on ground floor (floor ${bc.floor})`);
    assert(Math.abs(bc.depth - CITY_BALCONY_DEPTH) < 0.01, `${zone}: balcony depth ${bc.depth} != ${CITY_BALCONY_DEPTH}`);
    assert(bc.w >= 1.2 && bc.w <= 2.6, `${zone}: balcony width ${bc.w.toFixed(2)}m outside [1.2, 2.6]`);
  }

  // Sampled awnings: on a wall edge, ground floor, colour from palette.
  const awnSet = new Set(AWNING_COLORS.map(colKey));
  for (const aw of sample(awnings, 60, 29)) {
    const b = map.buildings[aw.bIdx];
    const edges = edgesOf(b.poly);
    let dMin = Infinity;
    for (const e of edges) { const d = distToSegment(aw.x, aw.z, e.x1, e.z1, e.x2, e.z2); if (d < dMin) dMin = d; }
    assert(dMin < 0.15, `${zone}: awning of building ${aw.bIdx} is ${dMin.toFixed(2)}m off its wall edge`);
    assert(aw.y >= 2.6 && aw.y <= 3.4, `${zone}: awning of building ${aw.bIdx} at y=${aw.y.toFixed(2)} (must sit just above ground-floor door/window)`);
    assert(awnSet.has(colKey(aw.color)), `${zone}: awning colour ${colKey(aw.color)} not in AWNING_COLORS`);
    assert(aw.w >= 1.2 && aw.w <= 2.8, `${zone}: awning width ${aw.w.toFixed(2)}m outside [1.2, 2.8]`);
  }

  // Sampled signs: near the door, ground floor, colour from palette.
  const signSet = new Set(SIGN_COLORS.map(colKey));
  for (const sg of sample(signs, 60, 31)) {
    const d = plan.doors.find((dd) => dd.bIdx === sg.bIdx);
    assert(!!d, `${zone}: sign of building ${sg.bIdx} has no door to sit above`);
    if (d) {
      const dd = Math.hypot(sg.x - d.x, sg.z - d.z);
      assert(dd < 1.6, `${zone}: sign of building ${sg.bIdx} is ${dd.toFixed(2)}m from its door (must sit above it)`);
    }
    assert(sg.y >= 2.7 && sg.y <= 3.6, `${zone}: sign of building ${sg.bIdx} at y=${sg.y.toFixed(2)} (must be ground-floor level)`);
    assert(signSet.has(colKey(sg.color)), `${zone}: sign colour ${colKey(sg.color)} not in SIGN_COLORS`);
    assert(sg.w >= 1.0 && sg.w <= 4.0 && sg.h >= 0.5 && sg.h <= 1.0, `${zone}: sign size ${sg.w.toFixed(2)}x${sg.h.toFixed(2)}m outside range`);
  }

  // Parapets: low flat-roof houses only, never on a sloped roof.
  const slopedSet = new Set(slopedRoofs);
  for (const i of sample(parapets, 60, 37)) {
    const b = map.buildings[i];
    const h = Math.max(3.0, Math.min(55.0, b.h));
    assert(h <= 12.5, `${zone}: parapet on building ${i} of height ${h}m (> 12.5m)`);
    assert(!slopedSet.has(i), `${zone}: parapet + sloped roof on the same building ${i}`);
    assert(polyArea(b.poly) >= 20, `${zone}: parapet on tiny building ${i} (area ${polyArea(b.poly).toFixed(0)}m2 < 20)`);
  }

  // Sloped roofs: rectangular low houses only.
  for (const i of sample(slopedRoofs, 60, 41)) {
    const b = map.buildings[i];
    const h = Math.max(3.0, Math.min(55.0, b.h));
    assert(stripClosed(b.poly).length === 4, `${zone}: sloped roof on non-rectangular building ${i} (${stripClosed(b.poly).length} vertices)`);
    assert(h <= 10.5, `${zone}: sloped roof on building ${i} of height ${h}m (> 10.5m)`);
  }

  // Roof boxes: on the roof, inside the footprint, sane size, known kind.
  const kinds = new Set(['tum', 'tank', 'hvac']);
  for (const rb of sample(roofBoxes, 80, 43)) {
    const b = map.buildings[rb.bIdx];
    const h = Math.max(3.0, Math.min(55.0, b.h));
    assert(kinds.has(rb.kind), `${zone}: roof box kind '${rb.kind}' unknown`);
    assert(Math.abs(rb.y - h) < 0.01, `${zone}: roof box of building ${rb.bIdx} at y=${rb.y.toFixed(2)}, roof is ${h}`);
    assert(h >= 5.5, `${zone}: roof box on low building ${rb.bIdx} (h=${h}m)`);
    assert(rb.w >= 0.5 && rb.w <= 2.2 && rb.d >= 0.4 && rb.d <= 2.2 && rb.h >= 0.4 && rb.h <= 1.8,
      `${zone}: roof box ${rb.kind} of building ${rb.bIdx} has odd size ${rb.w}x${rb.d}x${rb.h}m`);
    // Centre inside the footprint (0.6m tolerance covers boxes nudged
    // to the longest-edge midpoint on concave footprints).
    let inside = pointInPoly(rb.x, rb.z, b.poly);
    if (!inside) {
      const edges = edgesOf(b.poly);
      let dMin = Infinity;
      for (const e of edges) { const d = distToSegment(rb.x, rb.z, e.x1, e.z1, e.x2, e.z2); if (d < dMin) dMin = d; }
      inside = dMin <= 0.6;
    }
    assert(inside, `${zone}: roof box ${rb.kind} of building ${rb.bIdx} sits outside its footprint`);
    if (rb.kind === 'tank') {
      assert(rb.color[0] >= 0.7 && rb.color[1] >= 0.7 && rb.color[2] >= 0.7, `${zone}: water tank of building ${rb.bIdx} is not inox-silver (${colKey(rb.color)})`);
    }
  }
  const tankShare = roofBoxes.filter((rb) => rb.kind === 'tank').length;
  const tumShare = roofBoxes.filter((rb) => rb.kind === 'tum').length;
  const hvacShare = roofBoxes.filter((rb) => rb.kind === 'hvac').length;
  assert(tankShare >= 0.1 * roofBoxes.length, `${zone}: only ${tankShare}/${roofBoxes.length} roof boxes are water tanks`);
  assert(tumShare >= 0.1 * roofBoxes.length, `${zone}: only ${tumShare}/${roofBoxes.length} roof boxes are stairwell tums`);
  assert(hvacShare >= 0.1 * roofBoxes.length, `${zone}: only ${hvacShare}/${roofBoxes.length} roof boxes are HVAC`);

  // Palette (loop12-eyefix): walls keep 95% of the warm palette /
  // roofs keep 85% — the district must read warm, not grey-white.
  // The old pins (walls near-white ≥ 0.8/channel, roofs ≥ 0.55)
  // encoded the washed-out look the eye-check rejected (facades
  // sampled #b8b8b6, R≈G≈B). New pins: walls light (max ≥ 0.6) and
  // warm on average (mean R−B ≥ 0.08); roofs never saturated
  // (spread ≤ 0.5, unchanged) but coloured on average (mean spread
  // ≥ 0.12) and never black (min channel ≥ 0.25).
  let wallWarmSum = 0; let roofSpreadSum = 0; let nSamp = 0;
  for (const i of sample(validIdx, 120, 47)) {
    const { wall, roof } = buildingColors3D(map.buildings[i], i);
    assert(Math.max(...wall) >= 0.6, `${zone}: wall of building ${i} too dark (${wall.map((c) => c.toFixed(2)).join(',')})`);
    assert(Math.min(...roof) >= 0.25, `${zone}: roof of building ${i} too dark (${roof.map((c) => c.toFixed(2)).join(',')})`);
    assert(Math.max(...roof) - Math.min(...roof) <= 0.5, `${zone}: roof of building ${i} too saturated (${roof.map((c) => c.toFixed(2)).join(',')})`);
    wallWarmSum += wall[0] - wall[2];
    roofSpreadSum += Math.max(...roof) - Math.min(...roof);
    nSamp++;
  }
  assert(wallWarmSum / nSamp >= 0.08, `${zone}: walls average R-B ${(wallWarmSum / nSamp).toFixed(3)} (< 0.08) — district reads grey, not warm`);
  assert(roofSpreadSum / nSamp >= 0.12, `${zone}: roofs average spread ${(roofSpreadSum / nSamp).toFixed(3)} (< 0.12) — roofs read grey, not terracotta/brown`);

  console.log(`ok: ${zone} balconies=${balconies.length} awnings=${awnings.length} signs=${signs.length} parapets=${parapets.length} sloped=${slopedRoofs.length} roofBoxes=${roofBoxes.length} (tank=${tankShare} tum=${tumShare} hvac=${hvacShare})`);
}

// ---------- 3) determinism ----------
{
  const map = loadZone('hoang-cau');
  const a = planCityDetails(map);
  const b = planCityDetails(map);
  assert(a.balconies.length === b.balconies.length && a.roofBoxes.length === b.roofBoxes.length && a.slopedRoofs.length === b.slopedRoofs.length,
    'planCityDetails not deterministic (B1 counts differ)');
  const same = a.balconies.slice(0, 100).every((x, i) => x.x === b.balconies[i].x && x.y === b.balconies[i].y && x.z === b.balconies[i].z);
  assert(same, 'planCityDetails not deterministic (balcony positions differ)');
  console.log('ok: planCityDetails deterministic (B1)');
}

// ---------- 4) mesh-level: details batch into the building mesh ----------
{
  const map = loadZone('hoang-cau');
  // Tầng 1: buildCity3D nhận plans run-cache (check-plan-cache-run.mjs);
  // mesh vẫn build live từ code hiện tại.
  const plan = getCachedPlan('city', 'hoang-cau');
  const res = buildCity3D(map, undefined, getRunPlansForBuild('hoang-cau'));
  assert(res.stats.drawCallsEst <= 23, `hoang-cau drawCallsEst ${res.stats.drawCallsEst} > 23 (B1 must not add draw calls; đợt 16 streetlife +2: bóng đèn + dây điện)`);
  // Trần tris HC 450k (đợt 21: đo thật 410335 sau shopsigns + nightrain; xem check_3d_city_assert).
  assert(res.stats.triangles < 450000, `hoang-cau triangles ${res.stats.triangles} >= 450000`);
  assert(res.stats.triangles > 210000, `hoang-cau triangles ${res.stats.triangles} <= 210000 (B1 details missing from the mesh?)`);
  let bldMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshLambertMaterial) {
      if (!bldMesh || o.geometry.attributes.position.count > bldMesh.geometry.attributes.position.count) bldMesh = o;
    }
  });
  assert(!!bldMesh, 'hoang-cau: no building mesh found');
  if (bldMesh) {
    // Stucco: the building geometry carries UVs for the canvas texture
    // (in node the texture itself is null — document guard — but the
    // UV attribute must already exist so the browser path just works).
    assert(!!bldMesh.geometry.attributes.uv, 'hoang-cau: building mesh has no uv attribute (stucco texture cannot map)');
    assert(bldMesh.geometry.attributes.uv.count === bldMesh.geometry.attributes.position.count,
      'hoang-cau: uv count != position count on the building mesh');
    assert(bldMesh.material.map == null, 'hoang-cau: building material map must be null in node (document guard)');
    // Cutaway still collapses the B1 details together with the walls:
    // pick a building that has a balcony and verify its vertices move.
    const withBalcony = plan.balconies.length ? plan.balconies[0].bIdx : 0;
    const before = Float32Array.from(bldMesh.geometry.attributes.position.array);
    res.setCutawayBuilding(withBalcony);
    const collapsed = bldMesh.geometry.attributes.position.array;
    let moved = 0;
    for (let i = 0; i < collapsed.length; i += 3) if (collapsed[i + 1] === -2 && before[i + 1] !== -2) moved++;
    assert(moved > 0, `hoang-cau: setCutawayBuilding(${withBalcony}) moved no vertices (B1 details outside cutaway ranges?)`);
    res.setCutawayBuilding(null);
    const after = bldMesh.geometry.attributes.position.array;
    let restored = true;
    for (let i = 0; i < after.length; i++) if (after[i] !== before[i]) { restored = false; break; }
    assert(restored, 'hoang-cau: setCutawayBuilding(null) did not restore vertices');
  }
  console.log(`ok: hoang-cau mesh tris=${res.stats.triangles} drawCallsEst=${res.stats.drawCallsEst}`);
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

if (failures > 0) {
  console.log(`check_b1city3d: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_b1city3d: PASSED (${checks} checks)`);
}
