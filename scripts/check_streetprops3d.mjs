// check_streetprops3d.mjs — Đợt 15: cây vỉa hè + xe đỗ + thùng rác
// đường phố (streetprops3d.ts + planStreetDetails/buildCity3D).
// Mục tiêu: đường phố có chiều sâu như phố Hà Nội thật, +0 draw call,
// vị trí deterministic, không chắn đường/cửa nhà/spawn.
// Đo trên master 94ef586 (trước đợt này): cây chỉ ở park/hồ/scatter
// (scatter tránh đường), thùng rác chỉ 4–10/quận ở hồ/công viên,
// 0 xe đỗ nào. Bản này: cây vỉa hè 900/quận (cap), xe đỗ 450/quận
// (cap), thùng rác ~150–160/quận (cap 150 thùng phố + 4–10 thùng cũ).
// Cap cũ (180/50/30) đã thử trước: lấy đều theo stride làm cây cách
// nhau ~200m, xe ~1km — đường vẫn trống nên phải tăng cap.
// MAP-AGNOSTIC ở mức có thể: pin sàn (không pin số tuyệt đối cap),
// hình học kiểm brute-force trên dữ liệu map lúc chạy.
// Fail-on-old: FAILS on master 94ef586 (no streetTrees/parkedCars).
// Run: node scripts/check_streetprops3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { buildBuildingGrid, buildSegmentGrid, distToBuildingEdgeIndexed, inAnyBuildingIndexed, minSegClearanceIndexed, segmentsNear } from './check-spatial.mjs';
import { getCachedPlan } from './check-plan-cache.mjs';
import { getRunPlansForBuild } from './check-plan-cache-run.mjs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
// Trần drawCallsEst theo quận (M3, check_3d_city pin đúng số đo +
// đợt 16 streetlife +2 call — 1 InstancedMesh bóng đèn giao thông +
// 1 LineSegments dây điện):
// streetprops phải +0 draw call (cây gộp 2 InstancedMesh có sẵn,
// xe đỗ gộp mesh batched b2-streetprops có sẵn).
const MESH_BOUNDS = { 'hoang-cau': 23, 'pho-co': 24, 'ga-hanoi': 23, 'bach-mai': 28 };
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-streetprops3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-streetprops3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planStreetDetails !== 'function' || typeof m.planCityDetails !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: planStreetDetails/planCityDetails/buildCity3D missing from src/renderer3d/cityMesh.ts (streetprops not implemented)');
  process.exit(1);
}
const {
  planStreetDetails, planCityDetails, buildCity3D, CANOPY_COLORS, CAR_COLORS,
  mergeStreetTrees, hexToRgb01,
  PARKED_CAR_COLORS, PARKED_CAR_DIMS, PARKED_CAR_MAX, PARKED_CAR_MIN_GAP,
  PARKED_CAR_MIN_HALF_W, PARKED_CAR_MIN_JUNCTION, PARKED_CAR_OFFSET, PARKED_CAR_SPACING,
  STREET_BIN_MAX, STREET_BIN_MIN_GAP, STREET_BIN_MIN_JUNCTION, STREET_BIN_OFFSET, STREET_BIN_SPACING,
  STREET_PROPS_SPAWN_CLEAR, STREET_TREE_CANOPY_COLORS, STREET_TREE_CLEARANCE,
  STREET_TREE_MAX, STREET_TREE_MIN_GAP, STREET_TREE_MIN_HALF_W, STREET_TREE_MIN_JUNCTION,
  STREET_TREE_OFFSET, STREET_TREE_SPACING,
} = m;
const { distToSegment } = m;
const { insideAnyWater, insideAnyBuilding } = m;

// ---------- pin hằng số (đổi số phải có chủ ý, không sửa lặng) ----------
assert(STREET_TREE_SPACING === 14, `STREET_TREE_SPACING must be 14 (got ${STREET_TREE_SPACING})`);
assert(STREET_TREE_MAX === 900, `STREET_TREE_MAX must be 900 (got ${STREET_TREE_MAX})`);
assert(STREET_TREE_MIN_HALF_W === 2.5, `STREET_TREE_MIN_HALF_W must be 2.5 (got ${STREET_TREE_MIN_HALF_W})`);
assert(STREET_TREE_OFFSET === 1.1, `STREET_TREE_OFFSET must be 1.1 (got ${STREET_TREE_OFFSET})`);
assert(STREET_TREE_CLEARANCE === 1.5, `STREET_TREE_CLEARANCE must be 1.5 (got ${STREET_TREE_CLEARANCE})`);
assert(STREET_TREE_MIN_JUNCTION === 6, `STREET_TREE_MIN_JUNCTION must be 6 (got ${STREET_TREE_MIN_JUNCTION})`);
assert(STREET_TREE_MIN_GAP === 10, `STREET_TREE_MIN_GAP must be 10 (got ${STREET_TREE_MIN_GAP})`);
assert(STREET_PROPS_SPAWN_CLEAR === 20, `STREET_PROPS_SPAWN_CLEAR must be 20 (got ${STREET_PROPS_SPAWN_CLEAR})`);
assert(PARKED_CAR_SPACING === 20, `PARKED_CAR_SPACING must be 20 (got ${PARKED_CAR_SPACING})`);
assert(PARKED_CAR_MAX === 450, `PARKED_CAR_MAX must be 450 (got ${PARKED_CAR_MAX})`);
assert(PARKED_CAR_MIN_HALF_W === 3, `PARKED_CAR_MIN_HALF_W must be 3 (got ${PARKED_CAR_MIN_HALF_W})`);
assert(PARKED_CAR_OFFSET === 1.15, `PARKED_CAR_OFFSET must be 1.15 (got ${PARKED_CAR_OFFSET})`);
assert(PARKED_CAR_MIN_JUNCTION === 10, `PARKED_CAR_MIN_JUNCTION must be 10 (got ${PARKED_CAR_MIN_JUNCTION})`);
assert(PARKED_CAR_MIN_GAP === 12, `PARKED_CAR_MIN_GAP must be 12 (got ${PARKED_CAR_MIN_GAP})`);
assert(STREET_BIN_SPACING === 40, `STREET_BIN_SPACING must be 40 (got ${STREET_BIN_SPACING})`);
assert(STREET_BIN_MAX === 150, `STREET_BIN_MAX must be 150 (got ${STREET_BIN_MAX})`);
assert(STREET_BIN_OFFSET === 0.9, `STREET_BIN_OFFSET must be 0.9 (got ${STREET_BIN_OFFSET})`);
assert(STREET_BIN_MIN_JUNCTION === 5, `STREET_BIN_MIN_JUNCTION must be 5 (got ${STREET_BIN_MIN_JUNCTION})`);
assert(STREET_BIN_MIN_GAP === 8, `STREET_BIN_MIN_GAP must be 8 (got ${STREET_BIN_MIN_GAP})`);
// Bảng màu xe đỗ phải Y HỆT xe lái được (vehicles3d.ts CAR_COLORS);
// bảng màu tán cây vỉa hè phải Y HỆT cây hiện có (cityMesh.ts
// CANOPY_COLORS) — không dùng phượng đỏ cho cây phố.
assert(JSON.stringify([...PARKED_CAR_COLORS]) === JSON.stringify([...CAR_COLORS]),
  `PARKED_CAR_COLORS ${JSON.stringify(PARKED_CAR_COLORS)} must equal CAR_COLORS ${JSON.stringify(CAR_COLORS)}`);
assert(JSON.stringify([...STREET_TREE_CANOPY_COLORS]) === JSON.stringify([...CANOPY_COLORS]),
  `STREET_TREE_CANOPY_COLORS must equal CANOPY_COLORS`);
assert(!STREET_TREE_CANOPY_COLORS.includes(0xc23b2a), 'cây vỉa hè không được dùng PHOENIX_RED (chỉ cây ven hồ)');
// Kích thước xe đỗ phải Y HỆT buildCarMesh (vehicles3d.ts) + group y
// 0.14: thân 1.9×4.1, cabin 1.68×2.0 lệch sau 0.15, nóc 1.62×1.88,
// bánh r0.34 ở ±0.95/±1.25, đèn pha trước +2.06.
assert(PARKED_CAR_DIMS.bodyW === 1.9 && PARKED_CAR_DIMS.bodyL === 4.1, `body dims must be 1.9x4.1 (got ${PARKED_CAR_DIMS.bodyW}x${PARKED_CAR_DIMS.bodyL})`);
assert(PARKED_CAR_DIMS.cabinW === 1.68 && PARKED_CAR_DIMS.cabinL === 2.0 && PARKED_CAR_DIMS.cabinBack === 0.15, 'cabin dims must be 1.68x2.0 back 0.15');
assert(PARKED_CAR_DIMS.roofW === 1.62 && PARKED_CAR_DIMS.roofL === 1.88, 'roof dims must be 1.62x1.88');
assert(PARKED_CAR_DIMS.wheelAcross === 0.95 && PARKED_CAR_DIMS.wheelAlong === 1.25, 'wheel offsets must be 0.95/1.25');
assert(PARKED_CAR_DIMS.headlightAlong === 2.06 && PARKED_CAR_DIMS.headlightAcross === 0.62, 'headlight offsets must be 2.06/0.62');
// hexToRgb01: spot-check màu xe xanh dương đầu bảng.
{
  const [r, g, b] = hexToRgb01(0x3b6ea5);
  assert(Math.abs(r - 59 / 255) < 1e-9 && Math.abs(g - 110 / 255) < 1e-9 && Math.abs(b - 165 / 255) < 1e-9,
    `hexToRgb01(0x3b6ea5) must be [0.231, 0.431, 0.647] (got [${r}, ${g}, ${b}])`);
}
// mergeStreetTrees (unit, không cần map): cây mới < 6m từ cây cũ bị
// loại, >= 6m được giữ, 2 cây mới đè nhau chỉ giữ cây đầu.
{
  const kept = mergeStreetTrees([{ x: 0, z: 0 }], [{ x: 3, z: 0 }, { x: 10, z: 0 }, { x: 11, z: 0 }]);
  assert(kept.length === 1 && kept[0].x === 10, `mergeStreetTrees must keep only the 10m tree (kept ${JSON.stringify(kept)})`);
  const kept2 = mergeStreetTrees([], [{ x: 0, z: 0 }, { x: 6, z: 0 }]);
  assert(kept2.length === 2, `mergeStreetTrees must keep trees exactly 6m apart (kept ${kept2.length})`);
}

// ---------- wiring: autotest streetprops là test thứ 93 ----------
// (parent đánh lại số lúc gộp nếu việc khác gộp trước — khi đó sửa
// ordinal ở đây + pin tổng trong check_autotest3d theo thứ tự gộp.)
{
  const at = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
  assert(at.includes("'streetprops'") && at.includes('autotestStreetprops'),
    "autotest3d.ts phải có test 'streetprops' (autotestStreetprops)");
  assert(checkAutotest.includes("'streetprops'"),
    'check_autotest3d phải liệt kê streetprops');
}

// ---------- helpers hình học ----------
// Khoảng cách tới mép nhà / điểm trong nhà / khoảng trống đường dùng
// lưới đều (check-spatial.mjs) — kết quả Y HỆT brute-force (grid chỉ
// lọc ứng viên, phép đo giữ nguyên); bản brute-force cũ chiếm ~2/3
// thời gian check (75s) vì quét mọi cạnh nhà/đoạn đường cho mỗi điểm.
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const roadSegs = (map) => {
  const segs = [];
  for (const r of map.roads ?? []) {
    for (let i = 0; i + 1 < (r.pts ?? []).length; i++) {
      segs.push({ x1: r.pts[i][0], z1: r.pts[i][1], x2: r.pts[i + 1][0], z2: r.pts[i + 1][1], w: r.w ?? 6 });
    }
  }
  return segs;
};

// ---------- per-zone plan + mesh checks ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung (check-plan-cache.mjs)
  // — y hệt gọi live (JSON round-trip, đã đối chiếu); call determinism
  // (street2, chỉ pho-co từ đợt 3) và buildCity3D bên dưới nhận plans
  // run-cache (tầng 1), mesh vẫn build live từ code hiện tại.
  const street = getCachedPlan('street', zone);
  const city = getCachedPlan('city', zone);
  // 1) Số lượng: cây vỉa hè + xe đỗ đều chạm cap trên dữ liệu hiện
  // tại (180/50); pin sàn có biên độ cho lần regen map sau.
  assert(street.streetTrees.length >= 500, `${zone}: chỉ có ${street.streetTrees.length} cây vỉa hè (< 500)`);
  assert(street.streetTrees.length <= STREET_TREE_MAX, `${zone}: cây vỉa hè ${street.streetTrees.length} vượt cap ${STREET_TREE_MAX}`);
  assert(street.parkedCars.length >= 200, `${zone}: chỉ có ${street.parkedCars.length} xe đỗ (< 200)`);
  assert(street.parkedCars.length <= PARKED_CAR_MAX, `${zone}: xe đỗ ${street.parkedCars.length} vượt cap ${PARKED_CAR_MAX}`);
  const bins = street.props.filter((p) => p.kind === 'bin').length;
  assert(bins >= 100, `${zone}: chỉ có ${bins} thùng rác (< 100; master cũ 4–10, đợt này +150 thùng phố)`);
  // 2) Deterministic: plan 2 lần y hệt (seed theo dữ liệu, không random).
  // Đợt 3 tốc độ: chỉ kiểm trên pho-co (quận lớn nhất: 11079 nhà, nhiều
  // đường/ngã rẽ nhất — bao phủ nhiều nhánh plan nhất); planStreetDetails
  // là hàm thuần của dữ liệu map nên determinism không phụ thuộc quận,
  // và hoang-cau đã được check_b2streets3d kiểm determinism riêng.
  // Kiểm đủ 4 quận tốn ~3s/quận live plan mà không thêm thông tin.
  if (zone === 'pho-co') {
    const street2 = planStreetDetails(map);
    assert(JSON.stringify(street.streetTrees) === JSON.stringify(street2.streetTrees), `${zone}: cây vỉa hè không deterministic (plan 2 lần khác nhau)`);
    assert(JSON.stringify(street.parkedCars) === JSON.stringify(street2.parkedCars), `${zone}: xe đỗ không deterministic (plan 2 lần khác nhau)`);
    assert(JSON.stringify(street.props) === JSON.stringify(street2.props), `${zone}: props không deterministic (plan 2 lần khác nhau)`);
  }
  // Tâm nhà (mean các đỉnh nhà — cùng cách tính spawn-clear của
  // scatter): props mới chừa 20m quanh đó.
  let ccx = 0, ccz = 0, cn = 0;
  for (const b of map.buildings) for (const [px, py] of b.poly) { ccx += px; ccz += py; cn++; }
  ccx /= cn; ccz /= cn;
  const segs = roadSegs(map);
  // Lưới đều cho các tra cứu hình học trong vòng lặp dưới (kết quả
  // y hệt brute-force, xem check-spatial.mjs). segMaxW dùng để tính
  // bán kính ứng viên cho minSegClearance/segmentsNear.
  const bGrid = buildBuildingGrid(map.buildings);
  const sGrid = buildSegmentGrid(segs);
  const segMaxW = segs.reduce((a, s) => Math.max(a, s.w), 0);
  // 3) Cây vỉa hè: không trong nhà/nước, cách tường >= 1.4m (planner
  // giữ 1.5m, chừa 0.1m sai số mẫu), cách ngã rẽ >= 6m, cách nhau
  // >= 10m, ngoài mọi làn đường >= 0.4m, không chắn spawn.
  for (const t of street.streetTrees) {
    assert(t.source === 'street', `${zone}: cây vỉa hè source phải là 'street' (got ${t.source})`);
    assert(!insideAnyWater(map, t.x, t.z), `${zone}: cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) nằm trong nước`);
    assert(!inAnyBuildingIndexed(bGrid, map.buildings, t.x, t.z), `${zone}: cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) nằm trong nhà`);
    const dEdge = distToBuildingEdgeIndexed(bGrid, map.buildings, t.x, t.z);
    assert(dEdge >= 1.4, `${zone}: cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) cách tường ${dEdge.toFixed(2)}m (< 1.4m — chắn cửa nhà)`);
    assert(Math.hypot(t.x - ccx, t.z - ccz) >= 20, `${zone}: cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) trong vòng 20m quanh tâm nhà (chắn spawn)`);
    const minClear = minSegClearanceIndexed(sGrid, segs, t.x, t.z, segMaxW);
    assert(minClear >= 0.4, `${zone}: cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) chỉ cách mép đường ${minClear.toFixed(2)}m (< 0.4m — mọc trong làn xe)`);
    let minJ = Infinity;
    for (const j of street.junctions) {
      const d = Math.hypot(t.x - j.x, t.z - j.z);
      if (d < minJ) minJ = d;
    }
    assert(minJ >= 6, `${zone}: cây vỉa hè (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) cách ngã rẽ ${minJ.toFixed(1)}m (< 6m)`);
  }
  for (let i = 0; i < street.streetTrees.length; i++) {
    for (let j = i + 1; j < street.streetTrees.length; j++) {
      const a = street.streetTrees[i], b = street.streetTrees[j];
      if (Math.abs(a.x - b.x) > 10 || Math.abs(a.z - b.z) > 10) continue;
      assert(Math.hypot(a.x - b.x, a.z - b.z) >= 10, `${zone}: 2 cây vỉa hè cách nhau < 10m (${a.x.toFixed(1)},${a.z.toFixed(1)}) vs (${b.x.toFixed(1)},${b.z.toFixed(1)})`);
    }
  }
  // 4) Xe đỗ: sát lề (tâm cách tim đường halfW - 1.15m, hướng song
  // song đường), không giữa đường, cách ngã rẽ >= 10m, cách nhau
  // >= 12m, màu trong bảng xe lái được, không chắn spawn.
  for (const c of street.parkedCars) {
    assert(Math.abs(Math.abs(c.lat) - (c.halfW - PARKED_CAR_OFFSET)) < 0.01, `${zone}: xe đỗ (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) lat=${c.lat} halfW=${c.halfW} — không sát lề`);
    assert(c.halfW >= PARKED_CAR_MIN_HALF_W, `${zone}: xe đỗ trên đường hẹp halfW=${c.halfW} (< 3)`);
    assert(PARKED_CAR_COLORS.includes(c.color), `${zone}: xe đỗ màu 0x${c.color.toString(16)} không trong bảng CAR_COLORS`);
    assert(Math.abs(Math.hypot(c.ux, c.uz) - 1) < 0.01, `${zone}: xe đỗ hướng không đơn vị (${c.ux}, ${c.uz})`);
    assert(Math.hypot(c.x - ccx, c.z - ccz) >= 20, `${zone}: xe đỗ (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) trong vòng 20m quanh tâm nhà (chắn spawn)`);
    let minJ = Infinity;
    for (const j of street.junctions) {
      const d = Math.hypot(c.x - j.x, c.z - j.z);
      if (d < minJ) minJ = d;
    }
    assert(minJ >= 10, `${zone}: xe đỗ (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) cách ngã rẽ ${minJ.toFixed(1)}m (< 10m)`);
    // Có 1 đoạn đường mà xe song song (<= 12 độ) và tâm xe cách tim
    // đoạn đó đúng halfW - 1.15m (+-0.6m).
    let okRoad = false;
    // Ứng viên: đoạn có thể thỏa |d - (w/2 - OFFSET)| <= 0.6 thì
    // d <= segMaxW/2 - OFFSET + 0.6 (segmentsNear trả superset).
    for (const si of segmentsNear(sGrid, c.x, c.z, segMaxW / 2 - PARKED_CAR_OFFSET + 0.6)) {
      const s = segs[si];
      const d = distToSegment(c.x, c.z, s.x1, s.z1, s.x2, s.z2);
      if (Math.abs(d - (s.w / 2 - PARKED_CAR_OFFSET)) > 0.6) continue;
      const sl = Math.hypot(s.x2 - s.x1, s.z2 - s.z1) || 1;
      const dot = Math.abs(((s.x2 - s.x1) / sl) * c.ux + ((s.z2 - s.z1) / sl) * c.uz);
      if (dot > Math.cos((12 * Math.PI) / 180)) { okRoad = true; break; }
    }
    assert(okRoad, `${zone}: xe đỗ (${c.x.toFixed(1)}, ${c.z.toFixed(1)}) không song song/sát lề đoạn đường nào`);
  }
  for (let i = 0; i < street.parkedCars.length; i++) {
    for (let j = i + 1; j < street.parkedCars.length; j++) {
      const a = street.parkedCars[i], b = street.parkedCars[j];
      if (Math.abs(a.x - b.x) > 12 || Math.abs(a.z - b.z) > 12) continue;
      assert(Math.hypot(a.x - b.x, a.z - b.z) >= 12, `${zone}: 2 xe đỗ cách nhau < 12m`);
    }
  }
  // 5) Thùng rác: trên đất (không trong nước/nhà).
  for (const p of street.props.filter((pp) => pp.kind === 'bin')) {
    assert(!insideAnyWater(map, p.x, p.z), `${zone}: thùng rác (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) nằm trong nước`);
    assert(!inAnyBuildingIndexed(bGrid, map.buildings, p.x, p.z), `${zone}: thùng rác (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) nằm trong nhà`);
  }
  // 6) Gộp cây vào build: số cây tăng đúng phần cây vỉa hè được giữ
  // (>= 500), drawCallsEst không tăng so với trần M3 (+0 draw call).
  const res = buildCity3D(map, undefined, getRunPlansForBuild(zone));
  const streetKept = res.trees.filter((t) => t.source === 'street').length;
  assert(streetKept >= 500, `${zone}: buildCity3D chỉ giữ ${streetKept} cây vỉa hè (< 500 — merge làm mất cây)`);
  assert(res.trees.length === city.trees.length + streetKept, `${zone}: buildCity3D trees ${res.trees.length} != city ${city.trees.length} + street ${streetKept}`);
  assert(res.stats.drawCallsEst <= MESH_BOUNDS[zone], `${zone}: drawCallsEst ${res.stats.drawCallsEst} > trần ${MESH_BOUNDS[zone]} (streetprops phải +0 draw call)`);
  let streetMesh = null;
  const treeMeshes = [];
  res.group.traverse((o) => {
    if (o.name === 'b2-streetprops') streetMesh = o;
    if (o.isInstancedMesh && o.count === res.trees.length) treeMeshes.push(o);
  });
  assert(streetMesh !== null, `${zone}: thiếu mesh b2-streetprops trong scene`);
  assert(streetMesh.geometry.getAttribute('position').count > 0, `${zone}: mesh b2-streetprops rỗng (thiếu xe đỗ/lan can/đèn)`);
  assert(treeMeshes.length === 2, `${zone}: phải có đúng 2 InstancedMesh cây (thân + tán) với instanceCount = trees.length (got ${treeMeshes.length})`);
  console.log(`ok: ${zone} cây phố ${street.streetTrees.length} (giữ ${streetKept}) xe đỗ ${street.parkedCars.length} thùng ${bins} drawCalls ${res.stats.drawCallsEst}/${MESH_BOUNDS[zone]} tris=${res.stats.triangles}`);
}

console.log(`\n${checks} checks passed, ${failures} failed.`);
if (failures > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
