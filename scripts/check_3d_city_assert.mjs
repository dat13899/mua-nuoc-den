// check_3d_city_assert.mjs — phần ASSERT của check_3d_city (tách ở đợt 3
// tốc độ): mọi assert của check_3d_city TRỪ phần bấm giờ plan live.
// Phần bấm giờ (planCityDetails live + ngưỡng 3000ms) ở lại
// check_3d_city.mjs, chạy nối tiếp trong lane timing. File này chạy
// trong pool song song; plan đọc từ cache dùng chung
// (scripts/check-plan-cache.mjs) thay vì plan live — y hệt gọi live
// (JSON round-trip, đã đối chiếu), TRỪ một điểm: cache tách object nên
// litWindows không còn identity với windows; file này nối lại litWindows
// theo key (bIdx|x|y|z) trước khi assert winSet.has(w) để assert đó giữ
// nguyên ý nghĩa. Determinism ở đây là cache-vs-live (vừa kiểm
// determinism vừa kiểm cache đúng). Mesh buildCity3D nhận plans cache bền
// (tầng 1, check-plan-cache.mjs), mesh vẫn build live; riêng bản
// powerOut plan live như cũ (plan có power không qua cache).
// MAP-AGNOSTIC như file gốc: mọi ngưỡng suy từ dữ liệu map lúc chạy.
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getCachedPlan, getPlansForBuild } from './check-plan-cache.mjs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-3d-city-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-3d-city-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planCityDetails !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: planCityDetails/buildCity3D missing from src/renderer3d/cityMesh.ts (3D city beauty not implemented)');
  process.exit(1);
}
const { planCityDetails, buildCity3D, buildingColors3D, cityScatterTarget, LAMP_GLOW_VERTS, LIT_WINDOW_VERTS } = m;
const { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } = m;

// ---------- brute-force helpers over the raw map data ----------
const roadSegs = (map) => {
  const segs = [];
  for (const r of map.roads ?? []) {
    const pts = r.pts ?? r.poly ?? [];
    for (let i = 0; i + 1 < pts.length; i++) {
      segs.push({ x1: pts[i][0], z1: pts[i][1], x2: pts[i + 1][0], z2: pts[i + 1][1], w: r.w ?? 6 });
    }
  }
  return segs;
};
const nearestRoad = (segs, x, z) => {
  let best = Infinity; let px = 0, pz = 0; let pw = 6;
  for (const s of segs) {
    const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
    if (d < best) {
      best = d;
      const vx = s.x2 - s.x1, vz = s.z2 - s.z1;
      const t = Math.max(0, Math.min(1, ((x - s.x1) * vx + (z - s.z1) * vz) / (vx * vx + vz * vz || 1)));
      px = s.x1 + vx * t; pz = s.z1 + vz * t; pw = s.w;
    }
  }
  return { d: best, x: px, z: pz, w: pw };
};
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
// Deterministic sample of `n` items from an array.
const sample = (arr, n, seed) => {
  const rng = mulberry32(seed);
  const idx = new Set();
  const out = [];
  if (arr.length <= n) return arr.slice();
  while (out.length < n) { const i = Math.floor(rng() * arr.length); if (!idx.has(i)) { idx.add(i); out.push(arr[i]); } }
  return out;
};

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- per-zone plan checks (plan từ cache dùng chung) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Indices into map.buildings (the plan's bIdx refers to these).
  const validIdx = map.buildings.map((b, i) => i).filter((i) => (map.buildings[i].poly?.length ?? 0) >= 3);
  const buildings = validIdx.map((i) => map.buildings[i]);
  // Đợt 3 tốc độ: plan đọc từ cache (y hệt live) — phần bấm giờ live ở
  // lại check_3d_city.mjs. Cache JSON round-trip tách object: nối lại
  // litWindows với windows theo key để assert identity bên dưới giữ
  // nguyên ý nghĩa (lit window phải là 1 window trong plan).
  const plan = getCachedPlan('city', zone);
  const winByKey = new Map(plan.windows.map((w) => [`${w.bIdx}|${w.x}|${w.y}|${w.z}`, w]));
  plan.litWindows = plan.litWindows.map((w) => winByKey.get(`${w.bIdx}|${w.x}|${w.y}|${w.z}`) ?? w);
  const segs = roadSegs(map);

  // Windows: coverage + density.
  const perB = new Map();
  const winList = new Map();
  for (const w of plan.windows) {
    perB.set(w.bIdx, (perB.get(w.bIdx) ?? 0) + 1);
    if (!winList.has(w.bIdx)) winList.set(w.bIdx, []);
    winList.get(w.bIdx).push(w);
  }
  const counts = [...perB.values()].sort((a, b) => a - b);
  const median = counts.length ? counts[Math.floor(counts.length / 2)] : 0;
  assert(perB.size / buildings.length >= 0.85, `${zone}: only ${perB.size}/${buildings.length} buildings have windows`);
  assert(median >= 4, `${zone}: median windows/building ${median} < 4`);
  assert(plan.windows.length / buildings.length >= 5, `${zone}: avg windows/building ${(plan.windows.length / buildings.length).toFixed(1)} < 5`);
  // Windowless buildings must be tiny sheds/kiosks, not real houses.
  const zeroWin = validIdx.filter((i) => !perB.has(i));
  for (const i of sample(zeroWin, 30, 42)) {
    const ring = map.buildings[i].poly;
    const maxEdge = Math.max(...edgesOf(ring).map((e) => e.len));
    assert(maxEdge < 5.5 || polyArea(ring) < 40, `${zone}: building ${i} has no windows but is not tiny (maxEdge ${maxEdge.toFixed(1)}m, area ${polyArea(ring).toFixed(0)}m2)`);
  }

  // Sampled windows: on a wall edge, inside the wall height, winding faces out.
  for (const w of sample(plan.windows, 200, 7)) {
    const b = map.buildings[w.bIdx];
    const ring = b.poly;
    const edges = edgesOf(ring);
    let dMin = Infinity; let alongOk = false;
    for (const e of edges) {
      const d = distToSegment(w.x, w.z, e.x1, e.z1, e.x2, e.z2);
      if (d < dMin) {
        dMin = d;
        const vx = e.x2 - e.x1, vz = e.z2 - e.z1;
        const t = ((w.x - e.x1) * vx + (w.z - e.z1) * vz) / (vx * vx + vz * vz || 1);
        alongOk = t > 0.02 && t < 0.98;
      }
    }
    assert(dMin < 0.15, `${zone}: window of building ${w.bIdx} is ${dMin.toFixed(2)}m off its nearest wall edge`);
    assert(alongOk, `${zone}: window of building ${w.bIdx} sits outside its wall edge`);
    const h = Math.max(3.0, Math.min(55.0, b.h));
    assert(w.y >= 1.2 && w.y + w.h / 2 <= h - 0.2, `${zone}: window of building ${w.bIdx} at y=${w.y.toFixed(1)} outside wall height ${h}`);
    // Winding: pushWallQuad uses wSign>0 -> (B,A,A,B) and wSign<0 -> (A,B,B,A);
    // the pushed triangle normal must point along the stored outward normal.
    const wSign = signedArea(ring) >= 0 ? 1 : -1;
    const uxv = [-w.uz, 0, w.ux]; // u x +Y
    const expected = wSign > 0 ? [-uxv[0], 0, -uxv[2]] : uxv;
    const dot = expected[0] * w.nx + expected[2] * w.nz;
    assert(dot > 0.9, `${zone}: window of building ${w.bIdx} has inward-facing winding (dot ${dot.toFixed(2)})`);
  }

  // Street-facing share + brute-force verification of a sample.
  const street = plan.windows.filter((w) => w.streetFacing);
  assert(street.length / Math.max(1, plan.windows.length) >= 0.4, `${zone}: street-facing window share ${(street.length / Math.max(1, plan.windows.length)).toFixed(2)} < 0.40`);
  // Đợt 33 backwin: nhà lấy đủ 16 cửa mà toàn mặt phố thì phải thật
  // sự không có ứng viên cạnh sau — quota phố 13 + dự trữ 3 cho sau
  // + spillover bảo đảm nhà bão hòa có ứng viên sau luôn được ≥1 cửa
  // sau. Ứng viên sau = cạnh dài ≥ 6,1m (floor((len-0,6)/5,5) ≥ 1),
  // không hướng phố theo cùng test brute-force như trên (điểm gần
  // nhất trên đường < 20m + dot > 0,25); tầng trệt luôn đủ cao
  // (yc 1,9 + 0,6 ≤ h - 0,3 với h ≥ 3,0) nên không cần kiểm tầng.
  // Đợt 35 backcand: nhà bão hòa (≥16 ứng viên phố) có cạnh sau ngắn
  // 2,2-6,1m cũng được 1 cửa giữa cạnh / tầng, nên nhà 16-cửa toàn
  // phố còn lại phải không có cả cạnh sau ngắn — tức mọi cạnh ≥ 2,2m
  // đều hướng phố (nhà bị đường bao quanh, không có mặt sau).
  const allStreet16 = [...winList.entries()].filter(([, ws]) => ws.length === 16 && ws.every((w) => w.streetFacing)).map(([i]) => i);
  for (const i of allStreet16) {
    const ring = map.buildings[i].poly;
    const wSign = signedArea(ring) >= 0 ? 1 : -1;
    let hasOtherCand = false;
    let hasShortBackEdge = false;
    for (const e of edgesOf(ring)) {
      if (e.len < 2.2) continue;
      const ux = (e.x2 - e.x1) / e.len, uz = (e.z2 - e.z1) / e.len;
      const nx = wSign * uz, nz = -wSign * ux;
      const nr = nearestRoad(segs, e.mx, e.mz);
      const sf = nr.d < 20 && ((nr.x - e.mx) * nx + (nr.z - e.mz) * nz) / (nr.d || 1) > 0.25;
      if (sf) continue;
      if (Math.floor((e.len - 0.6) / 5.5) >= 1) { hasOtherCand = true; break; }
      hasShortBackEdge = true;
    }
    assert(!hasOtherCand, `${zone}: building ${i} took 16 street-facing windows but has a back-edge window candidate`);
    assert(!hasShortBackEdge, `${zone}: building ${i} took 16 street-facing windows but has a short back edge (>=2.2m) that should have gotten a back window (dot 35 backcand)`);
  }
  // Đợt 33 backwin (cạnh cửa): nhà cao (h>=9,6m) có cửa trên cạnh cửa
  // thì phải có ≥1 cửa tầng >=1 trên cạnh đó — cạnh cửa xếp đầu trong
  // lớp phố (đủ ngân sách cho mọi tầng) nên mặt tiền chính không bao
  // giờ chỉ còn tầng trệt. Cạnh cửa = cạnh chứa door.mid (trung điểm
  // cạnh); cửa trên cạnh = cửa sổ cách cạnh < 0,15m và cùng pháp tuyến
  // (pháp tuyến loại cửa của cạnh kề ở góc nhà).
  for (const i of validIdx) {
    const b = map.buildings[i];
    const h = Math.max(3.0, Math.min(55.0, b.h));
    if (h < 9.6) continue;
    const d = plan.doors.find((dd) => dd.bIdx === i);
    if (!d) continue;
    const ring = b.poly;
    const wSign = signedArea(ring) >= 0 ? 1 : -1;
    let doorEdge = null; let bestD = Infinity;
    for (const e of edgesOf(ring)) {
      const dd = distToSegment(d.x, d.z, e.x1, e.z1, e.x2, e.z2);
      if (dd < bestD) { bestD = dd; doorEdge = e; }
    }
    if (!doorEdge || bestD > 0.01) continue;
    const ux = (doorEdge.x2 - doorEdge.x1) / doorEdge.len, uz = (doorEdge.z2 - doorEdge.z1) / doorEdge.len;
    const nx = wSign * uz, nz = -wSign * ux;
    const onEdge = (winList.get(i) ?? []).filter((w) => distToSegment(w.x, w.z, doorEdge.x1, doorEdge.z1, doorEdge.x2, doorEdge.z2) < 0.15 && Math.abs(w.nx - nx) < 0.01 && Math.abs(w.nz - nz) < 0.01);
    if (onEdge.length > 0) {
      assert(onEdge.some((w) => w.floor >= 1), `${zone}: building ${i} has windows on its door edge but none above ground floor`);
    }
  }
  for (const w of sample(street, 100, 11)) {
    // The street-facing label is per wall edge: test the edge midpoint
    // (the window itself can sit metres along the wall from it).
    const edges = edgesOf(map.buildings[w.bIdx].poly);
    let em = null; let ed = Infinity;
    for (const e of edges) { const d = distToSegment(w.x, w.z, e.x1, e.z1, e.x2, e.z2); if (d < ed) { ed = d; em = e; } }
    const nr = nearestRoad(segs, em.mx, em.mz);
    const dirDot = nr.d > 0 ? ((nr.x - em.mx) * w.nx + (nr.z - em.mz) * w.nz) / nr.d : 0;
    assert(nr.d < 20 && dirDot > 0.25, `${zone}: "street-facing" window of building ${w.bIdx} has no road in front of its edge (d ${nr.d.toFixed(1)}m, dot ${dirDot.toFixed(2)})`);
  }

  // Lit windows: sane fraction, subset of windows.
  const litFrac = plan.windows.length ? plan.litWindows.length / plan.windows.length : 0;
  assert(litFrac >= 0.15 && litFrac <= 0.4, `${zone}: lit window fraction ${litFrac.toFixed(2)} outside [0.15, 0.40]`);
  const winSet = new Set(plan.windows);
  assert(plan.litWindows.every((w) => winSet.has(w)), `${zone}: lit window not in windows list`);

  // Doors: exactly one per building, on the road-closest edge (the same
  // edge computeDoor picks for the hinged panel), within the wall.
  assert(plan.doors.length === buildings.length, `${zone}: ${plan.doors.length} static doors for ${buildings.length} buildings`);
  for (const i of sample(validIdx, 40, 13)) {
    const b = map.buildings[i];
    const edges = edgesOf(b.poly).filter((e) => e.len >= 0.05);
    let bestD = Infinity;
    for (const e of edges) {
      const d = nearestRoad(segs, e.mx, e.mz).d;
      if (d < bestD) bestD = d;
    }
    const d = plan.doors.find((dd) => dd.bIdx === i);
    assert(!!d, `${zone}: building ${i} has no static door`);
    if (d) {
      // The door's own edge must be (near-)the road-closest one; a 1m
      // tolerance covers near-ties between two edges of a corner house.
      assert(d.roadDist <= bestD + 1.0, `${zone}: static door of building ${i} is ${d.roadDist.toFixed(1)}m from a road, best edge is ${bestD.toFixed(1)}m`);
      assert(d.w <= 1.7 + 0.01 && d.w <= d.edgeLen * 0.85 + 0.01, `${zone}: door of building ${i} (${d.w.toFixed(2)}m) wider than 85% of its wall edge (${d.edgeLen.toFixed(1)}m)`);
      const h = Math.max(3.0, Math.min(55.0, b.h));
      assert(d.y - d.h / 2 >= -0.01 && d.y + d.h / 2 <= h + 0.01, `${zone}: door of building ${i} outside wall height ${h}`);
    }
  }

  // Trees: scatter hits its target, sampled trees avoid water/buildings/
  // roads and keep spacing; roof colours light, muted, varied.
  const target = cityScatterTarget(map);
  const scatter = plan.trees.filter((t) => t.source === 'scatter');
  const park = plan.trees.filter((t) => t.source === 'park');
  assert(scatter.length >= 0.9 * target && scatter.length <= target, `${zone}: scattered trees ${scatter.length} outside [${Math.floor(0.9 * target)}, ${target}]`);
  assert(park.length <= 450, `${zone}: park trees ${park.length} > 450`);
  for (const t of sample(scatter, 100, 17)) {
    assert(!m.insideAnyWater(map, t.x, t.z), `${zone}: scattered tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) in water`);
    assert(!m.insideAnyBuilding(map, t.x, t.z), `${zone}: scattered tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) inside a building`);
    const nr = nearestRoad(segs, t.x, t.z);
    assert(nr.d >= nr.w / 2 + 2.5, `${zone}: scattered tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) ${nr.d.toFixed(1)}m from a road (needs ${nr.w / 2 + 2.5}m)`);
    let near = Infinity;
    for (const o of plan.trees) { if (o !== t) { const d = Math.hypot(o.x - t.x, o.z - t.z); if (d < near) near = d; } }
    assert(near >= 6, `${zone}: scattered tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) only ${near.toFixed(1)}m from another tree`);
  }
  const roofCols = new Set();
  for (const i of sample(validIdx, 200, 19)) {
    const { roof } = buildingColors3D(map.buildings[i], i);
    roofCols.add(roof.map((c) => c.toFixed(2)).join(','));
    // loop12-eyefix: mái giữ 85% màu gốc nên kênh thấp nhất của ngói
    // đỏ chỉ ~0.34 — pin cũ (mọi kênh ≥ 0.5) ép mái về xám nhợt.
    // Mới: không đen (min ≥ 0.25), vẫn muted (spread ≤ 0.55).
    assert(Math.min(...roof) >= 0.25, `${zone}: roof of building ${i} too dark (${roof.map((c) => c.toFixed(2)).join(',')})`);
    assert(Math.max(...roof) - Math.min(...roof) <= 0.55, `${zone}: roof of building ${i} too saturated (${roof.map((c) => c.toFixed(2)).join(',')})`);
  }
  assert(roofCols.size >= 5, `${zone}: only ${roofCols.size} distinct roof colours in sample`);

  console.log(`ok: ${zone} assert windows=${plan.windows.length} doors=${plan.doors.length} trees=${plan.trees.length} (park=${park.length} scatter=${scatter.length} target=${target})`);
}

// ---------- determinism: cache-vs-live ----------
// Đợt 3 tốc độ: call đầu đọc cache, call sau live — vừa kiểm
// determinism vừa kiểm cache đúng (fail ầm ĩ nếu lệch).
{
  const map = loadZone('hoang-cau');
  const a = getCachedPlan('city', 'hoang-cau');
  const b = planCityDetails(map);
  assert(a.windows.length === b.windows.length && a.trees.length === b.trees.length, 'planCityDetails not deterministic (counts differ)');
  const same = a.windows.slice(0, 200).every((w, i) => w.x === b.windows[i].x && w.y === b.windows[i].y && w.z === b.windows[i].z && w.lit === b.windows[i].lit);
  assert(same, 'planCityDetails not deterministic (window positions differ)');
  console.log('ok: planCityDetails deterministic');
}

// ---------- mesh-level: buildCity3D consumes the plan ----------
// M3: mesh stats (tris + drawCallsEst) cho cả 4 quận. Số đo 2026-12-09
// trên map hiện tại (deterministic — cùng map cho cùng số):
//   hoang-cau: 271133 tris / 21 calls | pho-co: 689119 / 22
//   ga-hanoi:  374740 tris / 21 calls | bach-mai: 261732 / 26
// drawCallsEst = số child của group — khác nhau theo quận vì mỗi vùng
// nước thêm 1 ShaderMaterial mesh (HC 6 nước → 6, PC/GH 7, BM 12).
// Trần tris ≈ số đo ×1.5 làm tròn; trần drawCalls pin đúng số đo —
// thêm mesh mới phải nâng trần có chủ ý, không tự nâng.
// Đợt 21 nâng trần HC 400k -> 450k (đo thật 2026-12-10: 410335):
// shopsigns +~29k (biển/mái hiên/props) + nightrain +~24k (1200 cột
// đèn/quận thay cho 80) — tăng có chủ ý của 2 tính năng đã duyệt,
// drawCalls giữ nguyên 23 (không thêm call).
// Đợt 16 streetlife: +2 call/quận (1 InstancedMesh bóng đèn giao
// thông + 1 LineSegments dây điện) → trần 23/24/23/28.
const MESH_BOUNDS = {
  'hoang-cau': { tris: 450000, drawCalls: 23 },
  'pho-co': { tris: 1000000, drawCalls: 24 },
  'ga-hanoi': { tris: 550000, drawCalls: 23 },
  'bach-mai': { tris: 400000, drawCalls: 28 },
};
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 3 tốc độ: plan đọc từ cache (y hệt live) thay vì plan live —
  // phần bấm giờ live ở lại check_3d_city.mjs; street plan cho đèn
  // cũng đọc cache (đợt 2 đo ~3s/quận live).
  const plan = getCachedPlan('city', zone);
  const res = buildCity3D(map, undefined, getPlansForBuild(zone));
  const bound = MESH_BOUNDS[zone];
  assert(res.stats.drawCallsEst <= bound.drawCalls, `${zone} drawCallsEst ${res.stats.drawCallsEst} > ${bound.drawCalls}`);
  assert(res.stats.triangles < bound.tris, `${zone} triangles ${res.stats.triangles} >= ${bound.tris}`);
  // Lit mesh: one transparent MeshBasicMaterial mesh, vertex count exactly
  // litWindows * 6 (one non-indexed quad per lit window) + lamp glow
  // (loop12-lights: LAMP_GLOW_VERTS per lamp post, batched into the
  // same mesh — 0 draw calls added).
  let litMesh = null; let bldMesh = null;
  res.group.traverse((o) => {
    // Tìm theo tên: biển hiệu cửa hàng 'shop-sign-text' cũng là
    // MeshBasicMaterial transparent, tìm theo chất liệu sẽ nhầm.
    if (o.isMesh && o.name === 'lit-windows') litMesh = o;
    if (o.isMesh && o.material && o.material.isMeshLambertMaterial) {
      if (!bldMesh || o.geometry.attributes.position.count > bldMesh.geometry.attributes.position.count) bldMesh = o;
    }
  });
  assert(!!litMesh, `${zone}: no lit-window mesh found`);
  if (litMesh) {
    const lamps = getCachedPlan('street', zone).props.filter((p) => p.kind === 'lamp').length;
    const expectLitVerts = plan.litWindows.length * LIT_WINDOW_VERTS + lamps * LAMP_GLOW_VERTS;
    assert(litMesh.geometry.attributes.position.count === expectLitVerts,
      `${zone}: lit mesh has ${litMesh.geometry.attributes.position.count} vertices, expected ${expectLitVerts} (windows ${plan.litWindows.length * LIT_WINDOW_VERTS} + lamps ${lamps * LAMP_GLOW_VERTS})`);
    res.setNightFactor(1);
    assert(litMesh.visible && litMesh.material.opacity >= 0.9, `${zone}: lit mesh not visible at night (visible=${litMesh.visible}, opacity=${litMesh.material.opacity})`);
    res.setNightFactor(0);
    assert(!litMesh.visible, `${zone}: lit mesh still visible during the day`);
  }
  // Windows are inside the building mesh (smoke: it is much bigger than the
  // pre-beauty baseline of ~84k triangles = ~250k vertices).
  assert(!!bldMesh, `${zone}: no building mesh found`);
  if (bldMesh) {
    assert(bldMesh.geometry.attributes.position.count > 400000,
      `${zone}: building mesh has ${bldMesh.geometry.attributes.position.count} vertices (windows missing?)`);
    // Cutaway collapses the window quads together with the walls, and
    // restores them.
    const withWin = [...perBOf(plan)].find((bIdx) => (plan.windows.filter((w) => w.bIdx === bIdx).length >= 4));
    const bIdx = withWin ?? 0;
    const before = Float32Array.from(bldMesh.geometry.attributes.position.array);
    res.setCutawayBuilding(bIdx);
    const collapsed = bldMesh.geometry.attributes.position.array;
    let moved = 0;
    for (let i = 0; i < collapsed.length; i += 3) if (collapsed[i + 1] === -2 && before[i + 1] !== -2) moved++;
    assert(moved > 0, `${zone}: setCutawayBuilding(${bIdx}) moved no vertices to y=-2`);
    res.setCutawayBuilding(null);
    const after = bldMesh.geometry.attributes.position.array;
    let restored = true;
    for (let i = 0; i < after.length; i++) if (after[i] !== before[i]) { restored = false; break; }
    assert(restored, `${zone}: setCutawayBuilding(null) did not restore vertices`);
  }
  console.log(`ok: ${zone} mesh tris=${res.stats.triangles} drawCallsEst=${res.stats.drawCallsEst}`);
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}
// ---------- power grid: blackout build has dark windows ----------
// Lưới điện (power3d): quận đã cắt thì cửa sổ các nhà không có điện
// không sáng — planCityDetails/buildCity3D nhận opts powerOut +
// poweredBuildings; mặc định (không opts) giữ hành vi cũ.
{
  const map = loadZone('hoang-cau');
  const dark = planCityDetails(map, { powerOut: true });
  assert(dark.litWindows.length === 0, `blackout plan must have 0 lit windows, got ${dark.litWindows.length}`);
  const plan = planCityDetails(map);
  assert(plan.litWindows.length > 0, 'baseline plan must have lit windows');
  // Một nhà được máy phát cấp điện thì chỉ nhà đó giữ cửa sổ sáng.
  const bIdx = plan.litWindows[0].bIdx;
  const lit = planCityDetails(map, { powerOut: true, poweredBuildings: new Set([bIdx]) });
  assert(lit.litWindows.length > 0 && lit.litWindows.every((w) => w.bIdx === bIdx),
    `blackout + generator must light only building ${bIdx}, got ${lit.litWindows.length} windows`);
  const res = buildCity3D(map, { powerOut: true });
  // Lit mesh chỉ còn quầng đèn đường (0 cửa sổ sáng).
  let litMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.name === 'lit-windows') litMesh = o;
  });
  const lamps = getCachedPlan('street', 'hoang-cau').props.filter((p) => p.kind === 'lamp').length;
  assert(!!litMesh && litMesh.geometry.attributes.position.count === lamps * LAMP_GLOW_VERTS,
    `blackout build lit mesh must be lamps only (${lamps * LAMP_GLOW_VERTS} verts), got ${litMesh ? litMesh.geometry.attributes.position.count : 'none'}`);
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}
function perBOf(plan) {
  const s = new Set(plan.windows.map((w) => w.bIdx));
  return [...s];
}

// ---------- wiring: check_all đăng ký file này ngay sau check_3d_city ----------
{
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(checkAll.includes('check_3d_city_assert.mjs'), 'check_all.mjs chưa đăng ký check_3d_city_assert.mjs');
  assert(checkAll.indexOf('check_3d_city_assert.mjs') > checkAll.indexOf('check_3d_city.mjs'),
    'check_all.mjs phải đăng ký check_3d_city_assert.mjs ngay sau check_3d_city.mjs');
}

if (failures > 0) {
  console.log(`check_3d_city_assert: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_3d_city_assert: PASSED (${checks} checks)`);
}
