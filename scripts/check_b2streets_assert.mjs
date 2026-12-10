// check_b2streets_assert.mjs — phần ASSERT của check_b2streets3d (tách
// ở đợt 3 tốc độ): mọi assert TRỪ phần bấm giờ plan live. Phần bấm giờ
// (planStreetDetails live + ngưỡng 8000ms) ở lại check_b2streets3d.mjs,
// chạy nối tiếp trong lane timing. File này chạy trong pool song song;
// plan đọc từ cache dùng chung (scripts/check-plan-cache.mjs) thay vì
// plan live — y hệt gọi live (JSON round-trip, đã đối chiếu).
// Determinism ở đây là cache-vs-live (vừa kiểm determinism vừa kiểm
// cache đúng). Mesh buildCity3D nhận plans run-cache (tầng 1), mesh vẫn
// build live từ code hiện tại.
// MAP-AGNOSTIC như file gốc: mọi ngưỡng suy từ dữ liệu map lúc chạy.
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getCachedPlan } from './check-plan-cache.mjs';
import { getRunPlansForBuild } from './check-plan-cache-run.mjs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-b2streets3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-b2streets3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planStreetDetails !== 'function' || typeof m.planCityDetails !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: planStreetDetails/planCityDetails/buildCity3D missing from src/renderer3d/cityMesh.ts (B2 streets not implemented)');
  process.exit(1);
}
const { planStreetDetails, planCityDetails, buildCity3D, roadSurfaceY, ROAD_DROP, CURB_H, CURB_W, ROAD_Y, ROAD_Y_OLD, PHOENIX_RED } = m;
const { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } = m;

// ---------- brute-force helpers over the raw map data ----------
const roadSegs = (map) => {
  const segs = [];
  for (const r of map.roads ?? []) {
    const pts = r.pts ?? r.poly ?? [];
    for (let i = 0; i + 1 < pts.length; i++) {
      segs.push({ x1: pts[i][0], z1: pts[i][1], x2: pts[i + 1][0], z2: pts[i + 1][1], w: r.w ?? 6, type: r.type });
    }
  }
  return segs;
};
const nearestRoad = (segs, x, z) => {
  let best = Infinity; let px = 0, pz = 0; let pw = 6;
  let bx1 = 0, bz1 = 0, bx2 = 0, bz2 = 0;
  for (const s of segs) {
    const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
    if (d < best) {
      best = d;
      const vx = s.x2 - s.x1, vz = s.z2 - s.z1;
      const t = Math.max(0, Math.min(1, ((x - s.x1) * vx + (z - s.z1) * vz) / (vx * vx + vz * vz || 1)));
      px = s.x1 + vx * t; pz = s.z1 + vz * t; pw = s.w;
      bx1 = s.x1; bz1 = s.z1; bx2 = s.x2; bz2 = s.z2;
    }
  }
  return { d: best, x: px, z: pz, w: pw, x1: bx1, z1: bz1, x2: bx2, z2: bz2 };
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
const sample = (arr, n, seed) => {
  const rng = mulberry32(seed);
  const idx = new Set();
  const out = [];
  if (arr.length <= n) return arr.slice();
  while (out.length < n) { const i = Math.floor(rng() * arr.length); if (!idx.has(i)) { idx.add(i); out.push(arr[i]); } }
  return out;
};
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
// Khoảng cách từ (x,z) tới mép của đa giác nước gần nhất (qua các cạnh).
const distToWaterEdge = (map, x, z) => {
  let best = Infinity;
  for (const w of map.water ?? []) {
    for (const e of edgesOf(w.poly)) {
      const d = distToSegment(x, z, e.x1, e.z1, e.x2, e.z2);
      if (d < best) best = d;
    }
  }
  return best;
};
const bigLakeArea = (map) => {
  let best = 0;
  for (const w of map.water ?? []) {
    const bb = polyBBox(stripClosed(w.poly));
    best = Math.max(best, (bb.maxX - bb.minX) * (bb.maxY - bb.minY));
  }
  return best;
};

// Hằng số B2 (ROAD_DROP/CURB_H/CURB_W/ROAD_Y/roadSurfaceY) được pin ở
// check_b2streets3d.mjs (file bấm giờ) — file này chỉ dùng chúng trong
// các assert dưới, không pin lại (tránh đếm trùng).

// ---------- per-zone plan checks (plan từ cache dùng chung) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 3 tốc độ: plan đọc từ cache (y hệt live) — phần bấm giờ live ở
  // lại check_b2streets3d.mjs.
  const plan = getCachedPlan('street', zone);
  const segs = roadSegs(map);
  const hasBigLake = bigLakeArea(map) >= 2000;

  // Ngã rẽ: phải tìm được (mọi quận đều có giao lộ), không trùng nhau.
  assert(plan.junctions.length >= 20, `${zone}: only ${plan.junctions.length} junctions found (< 20)`);
  for (const j of sample(plan.junctions, 30, 31)) {
    // Mỗi ngã rẽ phải thật sự là giao của >= 2 đường (brute-force:
    // 2 đầu mút đường khác nhau trong vòng 2m).
    const roadsNear = new Set();
    for (const r of map.roads ?? []) {
      for (const [x, z] of r.pts) {
        if (Math.hypot(x - j.x, z - j.z) < 2) roadsNear.add(r);
      }
    }
    assert(roadsNear.size >= 2, `${zone}: junction at (${j.x.toFixed(0)}, ${j.z.toFixed(0)}) touches only ${roadsNear.size} road(s)`);
  }

  // Bó vỉa: có mặt, cao đúng 17cm tính từ mặt đường đã hạ, nằm dọc mép đường.
  assert(plan.curbs.length >= 100, `${zone}: only ${plan.curbs.length} curb strips (< 100)`);
  for (const c of plan.curbs) {
    assert(Math.abs((c.topY - c.roadY) - CURB_H) < 1e-9, `${zone}: curb top ${c.topY} - road ${c.roadY} != CURB_H ${CURB_H}`);
    assert(c.roadY === roadSurfaceY('residential') || c.roadY === ROAD_Y.major || c.roadY === ROAD_Y.minor, `${zone}: curb roadY ${c.roadY} is not a depressed road level`);
  }
  for (const c of sample(plan.curbs, 100, 33)) {
    // Dải bó vỉa chạy dọc tim một đường: điểm giữa dải phải nằm trên
    // tim đường (đoạn gần điểm giữa nhất chính là đường của nó — phố
    // Hà Nội dày, "đường gần nhất" tính từ mép bó vỉa có thể là đường
    // song song khác nên phải neo vào đoạn của điểm giữa).
    const mx = (c.x1 + c.x2) / 2, mz = (c.z1 + c.z2) / 2;
    const nr = nearestRoad(segs, mx, mz);
    assert(nr.d < 0.6, `${zone}: curb midpoint at (${mx.toFixed(0)}, ${mz.toFixed(0)}) is ${nr.d.toFixed(2)}m off the nearest road centreline (curb must follow a road)`);
    // Mép trong của bó vỉa cách ĐOẠN ĐÓ đúng halfW, và halfW khớp bề
    // rộng của đoạn đó.
    const nx = -((c.z2 - c.z1) / (Math.hypot(c.x2 - c.x1, c.z2 - c.z1) || 1)) * c.side;
    const nz = ((c.x2 - c.x1) / (Math.hypot(c.x2 - c.x1, c.z2 - c.z1) || 1)) * c.side;
    const ex = mx + nx * c.halfW, ez = mz + nz * c.halfW;
    const dEdge = distToSegment(ex, ez, nr.x1, nr.z1, nr.x2, nr.z2);
    assert(Math.abs(dEdge - c.halfW) < 1.0, `${zone}: curb inner edge at (${ex.toFixed(0)}, ${ez.toFixed(0)}) is ${dEdge.toFixed(2)}m from its own road segment (halfW ${c.halfW})`);
    assert(Math.abs(nr.w / 2 - c.halfW) < 1.0, `${zone}: curb halfW ${c.halfW} vs its road half-width ${(nr.w / 2).toFixed(1)}`);
    // Bó vỉa phải thụt ở ngã rẽ: điểm giữa dải không nằm sát tâm ngã rẽ.
    let dj = Infinity;
    for (const j of plan.junctions) { const d = Math.hypot(j.x - mx, j.z - mz); if (d < dj) dj = d; }
    assert(dj >= 0.8, `${zone}: curb midpoint only ${dj.toFixed(2)}m from a junction centre (curb must gap at junctions)`);
  }

  // Vạch sang đường: có mặt, nằm trên đường, cách tâm ngã rẽ vừa phải.
  assert(plan.crosswalks.length >= 5, `${zone}: only ${plan.crosswalks.length} crosswalks (< 5)`);
  assert(plan.crosswalks.length <= 80, `${zone}: ${plan.crosswalks.length} crosswalks > cap 80`);
  for (const cw of sample(plan.crosswalks, 40, 35)) {
    const nr = nearestRoad(segs, cw.x, cw.z);
    assert(nr.d < nr.w / 2 + 1.5, `${zone}: crosswalk at (${cw.x.toFixed(0)}, ${cw.z.toFixed(0)}) is ${nr.d.toFixed(1)}m from the nearest road (half-width ${(nr.w / 2).toFixed(1)}m)`);
    // Bề rộng vạch theo đúng đường của nó (không so với "đường gần
    // nhất" — phố dày, đường song song hẹp hơn có thể gần hơn).
    assert(cw.w >= 1.8 && cw.w <= 16, `${zone}: crosswalk width ${cw.w} outside sane range [1.8, 16]`);
    assert(cw.roadY === ROAD_Y.major || cw.roadY === ROAD_Y.minor, `${zone}: crosswalk roadY ${cw.roadY} is not a depressed road level`);
    let dj = Infinity;
    for (const j of plan.junctions) { const d = Math.hypot(j.x - cw.x, j.z - cw.z); if (d < dj) dj = d; }
    assert(dj < 15, `${zone}: crosswalk at (${cw.x.toFixed(0)}, ${cw.z.toFixed(0)}) is ${dj.toFixed(1)}m from the nearest junction (must sit at an intersection)`);
  }

  // Lan can hồ: quận có hồ lớn phải có lan can; lan can nằm sát mép nước, trên bờ.
  if (hasBigLake) {
    assert(plan.railings.length >= 20, `${zone}: big lake present but only ${plan.railings.length} railing pieces (< 20)`);
  }
  for (const rl of sample(plan.railings, 40, 37)) {
    const mx = (rl.x1 + rl.x2) / 2, mz = (rl.z1 + rl.z2) / 2;
    assert(!m.insideAnyWater(map, mx, mz), `${zone}: railing midpoint (${mx.toFixed(0)}, ${mz.toFixed(0)}) is in the water (must stand on the bank)`);
    assert(distToWaterEdge(map, mx, mz) < 2.0, `${zone}: railing midpoint (${mx.toFixed(0)}, ${mz.toFixed(0)}) is ${distToWaterEdge(map, mx, mz).toFixed(1)}m from the water edge (must hug the shore)`);
    assert(rl.y1 === 0.55 && rl.y2 === 1.0, `${zone}: railing bars must be at y 0.55 / 1.0 (got ${rl.y1} / ${rl.y2})`);
  }

  // Đồ đường phố: đủ loại ở quận có hồ; vị trí nào cũng phải trên đất
  // (không trong nước/nhà), đèn phải sát đường, ghế phải gần hồ.
  const byKind = (k) => plan.props.filter((p) => p.kind === k);
  assert(byKind('lamp').length >= 10, `${zone}: only ${byKind('lamp').length} lamps (< 10)`);
  // Đợt 21 nightrain nâng LAMP_MAX_PER_ZONE 80 -> 1200 có chủ ý (đủ dày
  // để vũng sáng lọt khung phố) — cap theo số mới, không phải 80 cũ.
  assert(byKind('lamp').length <= 1200, `${zone}: ${byKind('lamp').length} lamps > cap 1200`);
  if (hasBigLake) {
    assert(byKind('bench').length >= 3, `${zone}: big lake present but only ${byKind('bench').length} benches (< 3)`);
    assert(byKind('bin').length >= 1, `${zone}: big lake present but no bins`);
  }
  assert(byKind('cabinet').length >= 1, `${zone}: no electrical cabinets`);
  // Cap tổng props 1500 (nâng từ 300 ở đợt 21 nightrain — có chủ ý:
  // đèn 80 -> 1200/quận, tổng ~1400/quận; tất cả vẫn gộp
  // 1 mesh batched b2-streetprops nên không tăng draw call).
  assert(plan.props.length <= 1500, `${zone}: ${plan.props.length} street props > cap 1500`);
  for (const p of sample(plan.props, 60, 39)) {
    assert(!m.insideAnyWater(map, p.x, p.z), `${zone}: ${p.kind} at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) is in the water`);
    assert(!m.insideAnyBuilding(map, p.x, p.z), `${zone}: ${p.kind} at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) is inside a building`);
    if (p.kind === 'lamp') {
      // Đèn lệch mép đường (halfW + 0.7)m — đường rộng nhất ~16m nên
      // cách tim đường tới 8.7m; chỉ cần gần MỘT đường nào đó (< 9.5m),
      // không so bề rộng "đường gần nhất" (phố dày, đường hẹp song
      // song có thể gần hơn đường của chính cây đèn).
      const nr = nearestRoad(segs, p.x, p.z);
      assert(nr.d < 9.5, `${zone}: lamp at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) is ${nr.d.toFixed(1)}m from the nearest road (must line the street)`);
    }
    if (p.kind === 'bench') {
      // Ghế ven hồ phải gần nước; ghế công viên thì nằm trong công viên
      // (tâm công viên có thể cách hồ hàng trăm mét — không bắt gần hồ).
      const inPark = (map.landuse ?? []).some((lu) => (lu.kind === 'park' || lu.kind === 'grass') && pointInPoly(p.x, p.z, lu.poly));
      assert(distToWaterEdge(map, p.x, p.z) < 12 || inPark, `${zone}: bench at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) is ${distToWaterEdge(map, p.x, p.z).toFixed(1)}m from water and not in a park (benches belong by the lake / in a park)`);
    }
  }

  // loop12-eyefix: bó vỉa KHÔNG được nằm trên mặt đường khác.
  // Kiểm mắt thấy dải bó vỉa nằm giữa ngã rẽ Phố Cổ: cắt theo ngã rẽ
  // chỉ chừa (halfW + 1.2)m nên đường cắt ngang rộng/chéo vẫn chồm
  // lên mép đường này (probe cũ: 512–1184 dải/quận). Plan nay rà
  // từng 0.25m ở cả hai mép dải (xem curbOnOtherRoad trong
  // cityMesh.ts) — check quét TOÀN BỘ dải (không sample): 5 điểm
  // dọc dải × 2 mép, đoạn cắt ngang phải lệch > 25° và điểm phải
  // nằm sâu trong hành lang của nó (dist < halfW − 0.3).
  {
    const cell = 16;
    const grid = new Map();
    const gk = (cx, cy) => (cx + 4096) * 8192 + (cy + 4096);
    for (const s of segs) {
      const loX = Math.floor(Math.min(s.x1, s.x2) / cell), hiX = Math.floor(Math.max(s.x1, s.x2) / cell);
      const loY = Math.floor(Math.min(s.z1, s.z2) / cell), hiY = Math.floor(Math.max(s.z1, s.z2) / cell);
      for (let gx = loX; gx <= hiX; gx++) for (let gy = loY; gy <= hiY; gy++) {
        const k = gk(gx, gy);
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(s);
      }
    }
    let crossing = 0; let first = null;
    for (const c of plan.curbs) {
      const len = Math.hypot(c.x2 - c.x1, c.z2 - c.z1);
      if (len < 0.5) continue;
      const ux = (c.x2 - c.x1) / len, uz = (c.z2 - c.z1) / len;
      const nx = -uz * c.side, nz = ux * c.side;
      let hit = false;
      outer: for (const t of [0.15, 0.35, 0.5, 0.65, 0.85]) {
        for (const off of [c.halfW + 0.05, c.halfW + 0.25]) {
          const px = c.x1 + ux * len * t + nx * off, pz = c.z1 + uz * len * t + nz * off;
          const cx = Math.floor(px / cell), cy = Math.floor(pz / cell);
          const seen = new Set();
          for (let gx = cx - 1; gx <= cx + 1 && !hit; gx++) for (let gy = cy - 1; gy <= cy + 1 && !hit; gy++) {
            for (const s of grid.get(gk(gx, gy)) ?? []) {
              if (seen.has(s)) continue;
              seen.add(s);
              if (distToSegment(px, pz, s.x1, s.z1, s.x2, s.z2) >= Math.max(0.9, s.w / 2) - 0.3) continue;
              const sl = Math.hypot(s.x2 - s.x1, s.z2 - s.z1) || 1;
              const dot = Math.abs(ux * (s.x2 - s.x1) / sl + uz * (s.z2 - s.z1) / sl);
              if (Math.acos(Math.min(1, dot)) * 180 / Math.PI > 25) { hit = true; break; }
            }
          }
          if (hit) break outer;
        }
      }
      if (hit) { crossing++; if (!first) first = c; }
    }
    assert(crossing === 0, `${zone}: ${crossing} curb strips lie on another road's surface (first: ${first ? `(${first.x1.toFixed(0)}, ${first.z1.toFixed(0)})–(${first.x2.toFixed(0)}, ${first.z2.toFixed(0)}) side ${first.side}` : '?'})`);
  }

  console.log(`ok: ${zone} assert junctions=${plan.junctions.length} curbs=${plan.curbs.length} crosswalks=${plan.crosswalks.length} railings=${plan.railings.length} props=${plan.props.length} (lamp=${byKind('lamp').length} bench=${byKind('bench').length} bin=${byKind('bin').length} cabinet=${byKind('cabinet').length} barrier=${byKind('barrier').length})`);
}

// ---------- cây ven hồ + phượng đỏ (qua planCityDetails) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung; call determinism
  // bên dưới vẫn gọi live như cũ.
  const plan = getCachedPlan('city', zone);
  const lake = plan.trees.filter((t) => t.source === 'lake');
  const hasBigLake = bigLakeArea(map) >= 3000;
  if (hasBigLake) {
    assert(lake.length >= 5, `${zone}: big lake present but only ${lake.length} lakeside trees (< 5)`);
    assert(lake.length <= 120, `${zone}: ${lake.length} lakeside trees > cap 120`);
    const red = lake.filter((t) => t.color === PHOENIX_RED).length;
    const frac = lake.length ? red / lake.length : 0;
    assert(frac >= 0.3 && frac <= 0.7, `${zone}: phoenix share among lakeside trees ${frac.toFixed(2)} outside [0.30, 0.70]`);
  }
  for (const t of sample(lake, 40, 41)) {
    assert(!m.insideAnyWater(map, t.x, t.z), `${zone}: lakeside tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) is in the water`);
    assert(!m.insideAnyBuilding(map, t.x, t.z), `${zone}: lakeside tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) is inside a building`);
    assert(distToWaterEdge(map, t.x, t.z) < 6, `${zone}: lakeside tree at (${t.x.toFixed(0)}, ${t.z.toFixed(0)}) is ${distToWaterEdge(map, t.x, t.z).toFixed(1)}m from the water edge (must line the shore)`);
  }
  console.log(`ok: ${zone} lakeside trees=${lake.length} (phoenix=${lake.filter((t) => t.color === PHOENIX_RED).length})`);
}

// ---------- determinism: cache-vs-live ----------
// Đợt 3 tốc độ: call đầu đọc cache, call sau live — vừa kiểm
// determinism vừa kiểm cache đúng (fail ầm ĩ nếu lệch).
{
  const map = loadZone('hoang-cau');
  const a = getCachedPlan('street', 'hoang-cau');
  const b = planStreetDetails(map);
  assert(a.curbs.length === b.curbs.length && a.crosswalks.length === b.crosswalks.length && a.railings.length === b.railings.length && a.props.length === b.props.length, 'planStreetDetails not deterministic (counts differ)');
  const same = a.curbs.slice(0, 100).every((c, i) => c.x1 === b.curbs[i].x1 && c.z1 === b.curbs[i].z1 && c.topY === b.curbs[i].topY);
  assert(same, 'planStreetDetails not deterministic (curb positions differ)');
  console.log('ok: planStreetDetails deterministic');
}

// ---------- mesh-level: buildCity3D consumes the plan ----------
{
  const map = loadZone('hoang-cau');
  const res = buildCity3D(map, undefined, getRunPlansForBuild('hoang-cau'));
  const plan = res.street;
  assert(!!plan && plan.curbs.length > 0, 'buildCity3D must return the B2 street plan (res.street)');
  assert(res.stats.drawCallsEst <= 23, `hoang-cau drawCallsEst ${res.stats.drawCallsEst} > 23 (B2 adds at most 1; đợt 16 streetlife +2: bóng đèn + dây điện)`);
  // Trần tris HC 450k (đợt 21: đo thật 410335 sau shopsigns + nightrain; xem check_3d_city_assert).
  assert(res.stats.triangles < 450000, `hoang-cau triangles ${res.stats.triangles} >= 450000`);
  let roadMesh = null; let curbMesh = null; let streetMesh = null; let groundMesh = null;
  res.group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'b2-road') roadMesh = o;
    if (o.name === 'b2-curb') curbMesh = o;
    if (o.name === 'b2-streetprops') streetMesh = o;
    if (o.name === 'b2-ground') groundMesh = o;
  });
  assert(!!roadMesh, 'hoang-cau: no road mesh (name b2-road) found');
  if (roadMesh) {
    // Lòng đường đã thụt: đỉnh mặt đường tối đa 0.115 (đường lớn cũ 0.16
    // phải biến mất), và phải có đỉnh đúng 0.115 ± 0.005.
    const pos = roadMesh.geometry.attributes.position.array;
    let maxY = -Infinity; let hasMajor = false;
    for (let i = 1; i < pos.length; i += 3) {
      if (pos[i] > maxY) maxY = pos[i];
      if (Math.abs(pos[i] - ROAD_Y.major) < 0.005) hasMajor = true;
    }
    assert(maxY <= ROAD_Y.major + 0.005, `hoang-cau: road mesh max y ${maxY.toFixed(3)} > depressed major level ${ROAD_Y.major}`);
    assert(hasMajor, `hoang-cau: road mesh has no vertex at depressed major level ${ROAD_Y.major}`);
    // Texture nhựa đường: UV attribute phải có (node không có document
    // nên map null, nhưng UV vẫn được build để browser dùng).
    assert(!!roadMesh.geometry.attributes.uv, 'hoang-cau: road mesh has no uv attribute (asphalt texture needs UVs)');
  }
  assert(!!curbMesh, 'hoang-cau: no curb mesh (name b2-curb) found');
  if (curbMesh) {
    // Bó vỉa cao 17cm có mặt trong scene: phải có đỉnh ở topY của
    // đường thường (0.085 + 0.17 = 0.255) trở lên.
    const pos = curbMesh.geometry.attributes.position.array;
    let maxY = -Infinity;
    for (let i = 1; i < pos.length; i += 3) if (pos[i] > maxY) maxY = pos[i];
    assert(maxY >= ROAD_Y.minor + CURB_H - 0.005, `hoang-cau: curb mesh max y ${maxY.toFixed(3)} < minor curb top ${ROAD_Y.minor + CURB_H}`);
  }
  assert(!!streetMesh, 'hoang-cau: no street-props mesh (name b2-streetprops) found');
  if (streetMesh) {
    assert(streetMesh.geometry.attributes.position.count > 0, 'hoang-cau: street-props mesh is empty (railing / lamps / benches missing?)');
  }
  assert(!!groundMesh, 'hoang-cau: no ground mesh (name b2-ground) found');
  console.log(`ok: hoang-cau mesh tris=${res.stats.triangles} drawCallsEst=${res.stats.drawCallsEst}`);
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- wiring: check_all đăng ký file này ngay sau check_b2streets3d ----------
{
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(checkAll.includes('check_b2streets_assert.mjs'), 'check_all.mjs chưa đăng ký check_b2streets_assert.mjs');
  assert(checkAll.indexOf('check_b2streets_assert.mjs') > checkAll.indexOf('check_b2streets3d.mjs'),
    'check_all.mjs phải đăng ký check_b2streets_assert.mjs ngay sau check_b2streets3d.mjs');
}

if (failures > 0) {
  console.log(`check_b2streets_assert: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_b2streets_assert: PASSED (${checks} checks)`);
}
