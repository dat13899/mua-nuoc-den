// check_streetlife3d.mjs — Đợt 16: đèn giao thông + cột/dây điện +
// sao/trăng ban đêm + NPC tuần tra quanh điểm hẹn (streetlife3d.ts +
// planStreetDetails/buildCity3D + world3d.ts + main3d.ts).
// Mục tiêu: phố có chiều sâu như phố Hà Nội thật, +2 draw call/quận
// (1 InstancedMesh bóng đèn + 1 LineSegments dây điện; cột/đầu đèn
// gộp vào mesh batched b2-streetprops có sẵn), vị trí deterministic,
// không chắn đường/cửa nhà.
// Đo trên master cd2a49aa (trước đợt này): 0 đèn giao thông, 0 cột/
// dây điện, 0 sao/trăng (trời đêm chỉ fog đậm + đèn đường), NPC
// chưa chiêu mộ đứng yên 1 chỗ. Bản này: đèn 19–24/quận, cột
// 712–900/quận, dây 331–436 nhịp/quận, sao 400 + trăng 1, NPC đi
// lại trong vòng 4m quanh điểm hẹn.
// MAP-AGNOSTIC ở mức có thể: pin sàn (không pin số tuyệt đối cap),
// hình học kiểm brute-force trên dữ liệu map lúc chạy.
// Fail-on-old: FAILS on master cd2a49aa (no trafficLights/powerPoles).
// Run: node scripts/check_streetlife3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { buildBuildingGrid, buildSegmentGrid, distToBuildingEdgeIndexed, inAnyBuildingIndexed, minSegClearanceIndexed, segmentsNear } from './check-spatial.mjs';
import { getCachedPlan } from './check-plan-cache.mjs';
import { getRunPlansForBuild } from './check-plan-cache-run.mjs';
import * as THREE from 'three';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
// Trần drawCallsEst theo quận (M3 + streetlife: trần cũ 21/22/21/26
// cộng 2 call mới — 1 InstancedMesh bóng đèn + 1 LineSegments dây
// điện; cột/đầu đèn gộp vào mesh batched có sẵn nên không thêm nữa).
const MESH_BOUNDS = { 'hoang-cau': 23, 'pho-co': 24, 'ga-hanoi': 23, 'bach-mai': 28 };
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-streetlife3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-streetlife3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planStreetDetails !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: planStreetDetails/buildCity3D missing from src/renderer3d/cityMesh.ts (streetlife not implemented)');
  process.exit(1);
}
const {
  planStreetDetails, planCityDetails, buildCity3D,
  connectPowerWires, isBigJunction, moonPosition, patrolTargetFor,
  pickTrafficLights, scoreJunctions, starPositions, trafficLightPhase,
  MOON_DIR, MOON_DIST, MOON_SIZE,
  NPC_PATROL_RADIUS, NPC_PATROL_SPEED, NPC_PATROL_WAIT_MAX, NPC_PATROL_WAIT_MIN,
  POWER_POLE_H, POWER_POLE_MAX, POWER_POLE_MIN_GAP, POWER_POLE_MIN_HALF_W,
  POWER_POLE_MIN_JUNCTION, POWER_POLE_OFFSET, POWER_POLE_SPACING,
  POWER_WIRE_MAX_SPAN, POWER_WIRE_SAG,
  STAR_COUNT, STAR_DOME_R, STAR_MIN_Y, STAR_SEED,
  TRAFFIC_CORNER_OFFSET, TRAFFIC_GREEN_MIN, TRAFFIC_LAMP_DIM, TRAFFIC_LAMP_LIT,
  TRAFFIC_LAMP_Y, TRAFFIC_LIGHT_CYCLE_MIN, TRAFFIC_LIGHT_MAX,
  TRAFFIC_MIN_HALF_W, TRAFFIC_MIN_MAX_HALF_W, TRAFFIC_MIN_WIDE_ROADS,
  TRAFFIC_POLE_H, TRAFFIC_RED_MIN, TRAFFIC_YELLOW_MIN,
} = m;
const { distToSegment } = m;
const { insideAnyWater, insideAnyBuilding } = m;

// ---------- pin hằng số (đổi số phải có chủ ý, không sửa lặng) ----------
assert(TRAFFIC_LIGHT_CYCLE_MIN === 45, `TRAFFIC_LIGHT_CYCLE_MIN must be 45 (got ${TRAFFIC_LIGHT_CYCLE_MIN})`);
assert(TRAFFIC_GREEN_MIN === 20, `TRAFFIC_GREEN_MIN must be 20 (got ${TRAFFIC_GREEN_MIN})`);
assert(TRAFFIC_YELLOW_MIN === 5, `TRAFFIC_YELLOW_MIN must be 5 (got ${TRAFFIC_YELLOW_MIN})`);
assert(TRAFFIC_RED_MIN === 20, `TRAFFIC_RED_MIN must be 20 (got ${TRAFFIC_RED_MIN})`);
assert(TRAFFIC_LIGHT_MAX === 24, `TRAFFIC_LIGHT_MAX must be 24 (got ${TRAFFIC_LIGHT_MAX})`);
assert(TRAFFIC_MIN_HALF_W === 3, `TRAFFIC_MIN_HALF_W must be 3 (got ${TRAFFIC_MIN_HALF_W})`);
assert(TRAFFIC_MIN_WIDE_ROADS === 2, `TRAFFIC_MIN_WIDE_ROADS must be 2 (got ${TRAFFIC_MIN_WIDE_ROADS})`);
assert(TRAFFIC_MIN_MAX_HALF_W === 4.5, `TRAFFIC_MIN_MAX_HALF_W must be 4.5 (got ${TRAFFIC_MIN_MAX_HALF_W})`);
assert(TRAFFIC_CORNER_OFFSET === 0.6, `TRAFFIC_CORNER_OFFSET must be 0.6 (got ${TRAFFIC_CORNER_OFFSET})`);
assert(TRAFFIC_POLE_H === 5.0, `TRAFFIC_POLE_H must be 5.0 (got ${TRAFFIC_POLE_H})`);
assert(TRAFFIC_LAMP_Y.red === 5.55 && TRAFFIC_LAMP_Y.yellow === 5.25 && TRAFFIC_LAMP_Y.green === 4.95,
  `TRAFFIC_LAMP_Y must be red 5.55 / yellow 5.25 / green 4.95 (got ${JSON.stringify(TRAFFIC_LAMP_Y)})`);
assert(TRAFFIC_LAMP_LIT.red === 0xff2a1a && TRAFFIC_LAMP_LIT.yellow === 0xffc21a && TRAFFIC_LAMP_LIT.green === 0x2aff5a,
  `TRAFFIC_LAMP_LIT must be red 0xff2a1a / yellow 0xffc21a / green 0x2aff5a (got ${JSON.stringify(TRAFFIC_LAMP_LIT)})`);
assert(POWER_POLE_SPACING === 30, `POWER_POLE_SPACING must be 30 (got ${POWER_POLE_SPACING})`);
assert(POWER_POLE_MAX === 900, `POWER_POLE_MAX must be 900 (got ${POWER_POLE_MAX})`);
assert(POWER_POLE_MIN_HALF_W === 2.5, `POWER_POLE_MIN_HALF_W must be 2.5 (got ${POWER_POLE_MIN_HALF_W})`);
assert(POWER_POLE_OFFSET === 1.0, `POWER_POLE_OFFSET must be 1.0 (got ${POWER_POLE_OFFSET})`);
assert(POWER_POLE_H === 7.0, `POWER_POLE_H must be 7.0 (got ${POWER_POLE_H})`);
assert(POWER_POLE_MIN_JUNCTION === 5, `POWER_POLE_MIN_JUNCTION must be 5 (got ${POWER_POLE_MIN_JUNCTION})`);
assert(POWER_POLE_MIN_GAP === 12, `POWER_POLE_MIN_GAP must be 12 (got ${POWER_POLE_MIN_GAP})`);
assert(POWER_WIRE_MAX_SPAN === 35, `POWER_WIRE_MAX_SPAN must be 35 (got ${POWER_WIRE_MAX_SPAN})`);
assert(POWER_WIRE_SAG === 0.5, `POWER_WIRE_SAG must be 0.5 (got ${POWER_WIRE_SAG})`);
assert(STAR_COUNT === 400, `STAR_COUNT must be 400 (got ${STAR_COUNT})`);
assert(STAR_DOME_R === 1100, `STAR_DOME_R must be 1100 (got ${STAR_DOME_R})`);
assert(STAR_MIN_Y === 165, `STAR_MIN_Y must be 165 (got ${STAR_MIN_Y})`);
assert(STAR_SEED === 2026, `STAR_SEED must be 2026 (got ${STAR_SEED})`);
assert(MOON_DIST === 1250, `MOON_DIST must be 1250 (got ${MOON_DIST})`);
assert(MOON_SIZE === 90, `MOON_SIZE must be 90 (got ${MOON_SIZE})`);
assert(NPC_PATROL_RADIUS === 4, `NPC_PATROL_RADIUS must be 4 (got ${NPC_PATROL_RADIUS})`);
assert(NPC_PATROL_SPEED === 1.2, `NPC_PATROL_SPEED must be 1.2 (got ${NPC_PATROL_SPEED})`);
assert(NPC_PATROL_WAIT_MIN === 2 && NPC_PATROL_WAIT_MAX === 6,
  `NPC_PATROL_WAIT must be 2..6 (got ${NPC_PATROL_WAIT_MIN}..${NPC_PATROL_WAIT_MAX})`);

// ---------- unit thuần: pha đèn ----------
assert(trafficLightPhase(0) === 'green', 'phase(0) must be green');
assert(trafficLightPhase(19) === 'green', 'phase(19) must be green');
assert(trafficLightPhase(20) === 'yellow', 'phase(20) must be yellow');
assert(trafficLightPhase(24) === 'yellow', 'phase(24) must be yellow');
assert(trafficLightPhase(25) === 'red', 'phase(25) must be red');
assert(trafficLightPhase(44) === 'red', 'phase(44) must be red');
assert(trafficLightPhase(45) === 'green', 'phase(45) must wrap to green');
assert(trafficLightPhase(-1) === 'red', 'phase(-1) must wrap to red (44)');
assert(trafficLightPhase(90 + 22) === 'yellow', 'phase(112) must be yellow (112 % 45 = 22)');

// ---------- unit thuần: chấm ngã tư + góc cột ----------
// Ngã tư chữ thập tại (0,0): 2 đường w=6 cắt nhau (ngã tư lớn).
// Ngã tư PHẢI là đỉnh chung của 2 đường (như dữ liệu OSM thật —
// findJunctions chỉ nhận đỉnh đường) — đặt (0,0) giữa đoạn thì
// không đường nào "chạm" ngã tư cả.
{
  const roads = [
    { pts: [[-50, 0], [0, 0], [50, 0]], w: 6 },
    { pts: [[0, -50], [0, 0], [0, 50]], w: 6 },
  ];
  const scored = scoreJunctions([{ x: 0, z: 0 }], roads);
  assert(scored.length === 1 && scored[0].wideRoads === 2 && scored[0].maxHalfW === 3,
    `cross junction must score wideRoads=2 maxHalfW=3 (got ${JSON.stringify(scored[0])})`);
  assert(isBigJunction(scored[0]), 'cross junction (2 wide roads) must be big');
  const picked = pickTrafficLights([{ x: 0, z: 0 }], roads);
  assert(picked.length === 1, `cross junction must be picked (got ${picked.length})`);
  // Ngã ba đường hẹp (w=4, halfW=2) không phải ngã tư lớn.
  const narrow = scoreJunctions([{ x: 0, z: 0 }], [
    { pts: [[-50, 0], [0, 0], [50, 0]], w: 4 },
    { pts: [[0, -50], [0, 0], [0, 50]], w: 4 },
  ]);
  assert(!isBigJunction(narrow[0]), 'narrow cross (halfW=2) must NOT be big');
  assert(pickTrafficLights([{ x: 0, z: 0 }], [
    { pts: [[-50, 0], [0, 0], [50, 0]], w: 4 },
    { pts: [[0, -50], [0, 0], [0, 50]], w: 4 },
  ]).length === 0, 'narrow cross must pick 0 lights');
  // 1 đường rất rộng (w=10, halfW=5) gặp đường hẹp vẫn là ngã tư lớn.
  const wide1 = scoreJunctions([{ x: 0, z: 0 }], [
    { pts: [[-50, 0], [0, 0], [50, 0]], w: 10 },
    { pts: [[0, -50], [0, 0], [0, 50]], w: 4 },
  ]);
  assert(isBigJunction(wide1[0]), '1 very wide road (halfW=5) must be big');
  // Góc cột: ngã tư chữ thập cho 4 góc, mỗi góc cách tâm đủ xa để
  // ngoài cả 2 làn (d = (3+0.6)/sin(45°) + 0.3 ≈ 5.39m).
  const corners = m.trafficLightCorners({ x: 0, z: 0 }, roads, 1, 0);
  assert(corners.length === 4, `cross junction must give 4 corners (got ${corners.length})`);
  for (const c of corners) {
    const d = Math.hypot(c.x, c.z);
    assert(Math.abs(d - 5.39) < 0.05, `corner distance must be ~5.39m (got ${d.toFixed(2)})`);
    assert(Math.abs(Math.hypot(c.ux, c.uz) - 1) < 1e-9, 'corner facing must be unit');
  }
}

// ---------- unit thuần: nối dây điện ----------
{
  const wires = connectPowerWires([
    { x: 0, z: 0, seg: 1 }, { x: 30, z: 0, seg: 1 }, { x: 60, z: 0, seg: 1 },
    { x: 0, z: 100, seg: 2 }, { x: 200, z: 100, seg: 2 },
  ]);
  assert(wires.length === 2, `must connect 2 in-segment spans (got ${wires.length})`);
  assert(wires[0].x1 === 0 && wires[0].x2 === 30, 'first wire must be 0->30');
  assert(wires[1].x1 === 30 && wires[1].x2 === 60, 'second wire must be 30->60');
  // Nhịp 200m (> 35m) không nối; cột khác đoạn không nối.
  assert(connectPowerWires([{ x: 0, z: 0, seg: 1 }, { x: 40, z: 0, seg: 1 }]).length === 0,
    '40m span must not connect (> 35m)');
  assert(connectPowerWires([{ x: 0, z: 0, seg: 1 }, { x: 30, z: 0, seg: 1 }]).length === 1,
    '30m span must connect');
}

// ---------- unit thuần: sao/trăng ----------
{
  const stars = starPositions();
  assert(stars.length === STAR_COUNT, `starPositions must return ${STAR_COUNT} stars (got ${stars.length})`);
  assert(JSON.stringify(stars) === JSON.stringify(starPositions()), 'starPositions must be deterministic');
  for (const s of stars) {
    assert(s.y >= STAR_MIN_Y, `star y=${s.y.toFixed(1)} below ${STAR_MIN_Y} (chìm sau nhà)`);
    const r = Math.hypot(s.x, s.y, s.z);
    assert(Math.abs(r - STAR_DOME_R) < 1.5, `star radius must be ${STAR_DOME_R} (got ${r.toFixed(1)})`);
  }
  const moon = moonPosition();
  const md = Math.hypot(moon.x, moon.y, moon.z);
  assert(Math.abs(md - MOON_DIST) < 1.5, `moon distance must be ${MOON_DIST} (got ${md.toFixed(1)})`);
  assert(moon.y > 0, 'moon must be above horizon');
  // MOON_DIR không cần đúng đơn vị (moonPosition chuẩn hóa lại) —
  // chỉ pin góc cao ~14°: camera game nhìn xuống nên trăng cao
  // (38° cũ) không bao giờ lọt khung hình.
  const moonLen = Math.hypot(MOON_DIR.x, MOON_DIR.y, MOON_DIR.z);
  assert(moonLen > 0.5, `MOON_DIR must be non-trivial (got |v|=${moonLen.toFixed(3)})`);
  const moonElevDeg = Math.asin(MOON_DIR.y / moonLen) * 180 / Math.PI;
  assert(moonElevDeg > 10 && moonElevDeg < 20, `moon elevation must be ~14° (got ${moonElevDeg.toFixed(1)}°)`);
}

// ---------- unit thuần: mục tiêu tuần tra NPC ----------
{
  const t0 = patrolTargetFor(0, 0);
  assert(JSON.stringify(t0) === JSON.stringify(patrolTargetFor(0, 0)), 'patrolTargetFor must be deterministic');
  for (let i = 0; i < 3; i++) {
    for (let s = 0; s < 20; s++) {
      const t = patrolTargetFor(i, s);
      assert(Math.hypot(t.dx, t.dz) <= NPC_PATROL_RADIUS + 1e-9,
        `patrol target npc=${i} step=${s} outside radius ${NPC_PATROL_RADIUS} (got ${Math.hypot(t.dx, t.dz).toFixed(2)})`);
      assert(t.waitSec >= NPC_PATROL_WAIT_MIN && t.waitSec <= NPC_PATROL_WAIT_MAX,
        `patrol wait npc=${i} step=${s} outside [2, 6] (got ${t.waitSec.toFixed(2)})`);
    }
  }
  const targets = new Set(Array.from({ length: 20 }, (_, s) => JSON.stringify(patrolTargetFor(1, s))));
  assert(targets.size === 20, 'patrol targets must vary across steps (all 20 identical?)');
}

// ---------- wiring: main3d sao/trăng + pha đèn + NPC tuần tra ----------
{
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  assert(main.includes('night-stars') && main.includes('night-moon'),
    'main3d.ts must build night-stars Points + night-moon mesh');
  assert(main.includes('starPositions()') && main.includes('moonPosition()'),
    'main3d.ts must use starPositions/moonPosition from streetlife3d');
  assert(main.includes('trafficLightPhase(state.gameMinutes)'),
    'main3d.ts animate must update traffic phase from gameMinutes');
  assert(main.includes('skyNightGroup.position.set(cam.targetX, 0, cam.targetZ)'),
    'main3d.ts must keep the night-sky group on the camera target');
  assert(main.includes('starMat.opacity') && main.includes('moonMat.opacity'),
    'applySkyLighting must drive star/moon opacity');
  const world = readFileSync('src/renderer3d/world3d.ts', 'utf8');
  assert(world.includes('patrolTargetFor') && world.includes('NPC_PATROL_SPEED'),
    'world3d.ts must patrol unrecruited NPCs via patrolTargetFor');
  assert(world.includes('homeX') && world.includes('patrolTx'),
    'AllyNPC3D must carry home + patrol target fields');
  const city = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
  assert(city.includes('setTrafficPhase') && city.includes("'traffic-lamps'") && city.includes("'power-wires'"),
    'cityMesh.ts must expose setTrafficPhase + traffic-lamps InstancedMesh + power-wires LineSegments');
}

// ---------- wiring: autotest streetlife là test thứ 97 ----------
{
  const at = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
  assert(at.includes("'streetlife'") && at.includes('autotestStreetlife'),
    "autotest3d.ts phải có test 'streetlife' (autotestStreetlife)");
  assert(checkAutotest.includes("'streetlife'"),
    'check_autotest3d phải liệt kê streetlife');
  // Hook tickWorldFrame: autotest lái tuần tra NPC bằng giây game
  // (không đợi frame render — dt clamp 0.05s/frame làm lấy mẫu
  // theo frame/time thật FAIL oan dưới SwiftShader chậm).
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  assert(main.includes('tickWorldFrame') && main.includes('worldSim.tickFrame(dt, clock.elapsedTime)'),
    'main3d.ts phải có test hook tickWorldFrame -> worldSim.tickFrame');
  assert(at.includes('tickWorldFrame(0.5)') && at.includes('tickWorldFrame(dt: number)'),
    "autotest3d.ts phải dùng tickWorldFrame(0.5) để lái NPC + khai báo hook trong AutotestHost");
}

// ---------- brute-force helpers ----------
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
// Tra cứu hình học bằng lưới đều (check-spatial.mjs) — kết quả Y HỆT
// brute-force cũ (grid chỉ lọc ứng viên, phép đo giữ nguyên); bản
// brute-force quét mọi cạnh nhà/đoạn đường cho mỗi đèn/cột nên check
// này tốn 74s, phần lớn là tính toán lặp thừa của check.

// ---------- per-zone plan + mesh checks ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung (check-plan-cache.mjs)
  // — y hệt gọi live; call determinism (street2, chỉ pho-co từ đợt 3)
  // và buildCity3D bên dưới nhận plans run-cache (tầng 1), mesh vẫn
  // build live từ code hiện tại.
  const street = getCachedPlan('street', zone);
  // 1) Số lượng: đèn 19–24/quận, cột 712–900/quận, dây 331–436
  // nhịp/quận (đo trên map hiện tại) — pin sàn có biên độ cho lần
  // regen map sau.
  assert(street.trafficLights.length >= 10, `${zone}: chỉ có ${street.trafficLights.length} đèn giao thông (< 10)`);
  assert(street.trafficLights.length <= TRAFFIC_LIGHT_MAX, `${zone}: đèn giao thông ${street.trafficLights.length} vượt cap ${TRAFFIC_LIGHT_MAX}`);
  assert(street.powerPoles.length >= 500, `${zone}: chỉ có ${street.powerPoles.length} cột điện (< 500)`);
  assert(street.powerPoles.length <= POWER_POLE_MAX, `${zone}: cột điện ${street.powerPoles.length} vượt cap ${POWER_POLE_MAX}`);
  assert(street.powerWires.length >= 200, `${zone}: chỉ có ${street.powerWires.length} nhịp dây (< 200)`);
  // 2) Deterministic: plan 2 lần y hệt.
  // Đợt 3 tốc độ: chỉ kiểm trên pho-co (quận lớn nhất: 11079 nhà, nhiều
  // đường/ngã rẽ nhất — bao phủ nhiều nhánh plan nhất); planStreetDetails
  // là hàm thuần của dữ liệu map nên determinism không phụ thuộc quận,
  // và hoang-cau đã được check_b2streets3d kiểm determinism riêng.
  // Kiểm đủ 4 quận tốn ~3s/quận live plan mà không thêm thông tin.
  if (zone === 'pho-co') {
    const street2 = planStreetDetails(map);
    assert(JSON.stringify(street.trafficLights) === JSON.stringify(street2.trafficLights), `${zone}: đèn giao thông không deterministic (plan 2 lần khác nhau)`);
    assert(JSON.stringify(street.powerPoles) === JSON.stringify(street2.powerPoles), `${zone}: cột điện không deterministic (plan 2 lần khác nhau)`);
    assert(JSON.stringify(street.powerWires) === JSON.stringify(street2.powerWires), `${zone}: dây điện không deterministic (plan 2 lần khác nhau)`);
  }
  const segs = roadSegs(map);
  const bGrid = buildBuildingGrid(map.buildings);
  const sGrid = buildSegmentGrid(segs);
  const segMaxW = segs.reduce((a, s) => Math.max(a, s.w), 0);
  const bigJunctions = scoreJunctions(street.junctions, map.roads ?? []).filter(isBigJunction);
  // 3) Đèn giao thông: ở góc ngã tư lớn (cách ngã tư lớn ≤ 30m),
  // không trong nhà/nước, cách tường ≥ 0.9m, ngoài mọi làn đường
  // ≥ 0.2m, hướng mặt đơn vị.
  for (const t of street.trafficLights) {
    assert(!insideAnyWater(map, t.x, t.z), `${zone}: đèn giao thông (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) nằm trong nước`);
    assert(!inAnyBuildingIndexed(bGrid, map.buildings, t.x, t.z), `${zone}: đèn giao thông (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) nằm trong nhà`);
    const dEdge = distToBuildingEdgeIndexed(bGrid, map.buildings, t.x, t.z);
    assert(dEdge >= 0.9, `${zone}: đèn giao thông (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) cách tường ${dEdge.toFixed(2)}m (< 0.9m)`);
    const minClear = minSegClearanceIndexed(sGrid, segs, t.x, t.z, segMaxW);
    assert(minClear >= 0.2, `${zone}: đèn giao thông (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) chỉ cách mép đường ${minClear.toFixed(2)}m (< 0.2m — mọc trong làn xe)`);
    let minJ = Infinity;
    for (const j of bigJunctions) {
      const d = Math.hypot(t.x - j.x, t.z - j.z);
      if (d < minJ) minJ = d;
    }
    assert(minJ <= 30, `${zone}: đèn giao thông (${t.x.toFixed(1)}, ${t.z.toFixed(1)}) cách ngã tư lớn gần nhất ${minJ.toFixed(1)}m (> 30m — không phải đèn ngã tư)`);
    assert(Math.abs(Math.hypot(t.ux, t.uz) - 1) < 0.01, `${zone}: đèn giao thông hướng mặt không đơn vị (${t.ux}, ${t.uz})`);
  }
  // Đèn không đè nhau: cách nhau ≥ 5m (2 ngã tư kề không chung cột).
  for (let i = 0; i < street.trafficLights.length; i++) {
    for (let j = i + 1; j < street.trafficLights.length; j++) {
      const a = street.trafficLights[i], b = street.trafficLights[j];
      if (Math.abs(a.x - b.x) > 5 || Math.abs(a.z - b.z) > 5) continue;
      assert(Math.hypot(a.x - b.x, a.z - b.z) >= 5, `${zone}: 2 đèn giao thông cách nhau < 5m`);
    }
  }
  // 4) Cột điện: trên đất (không trong nước/nhà), cách tường ≥ 0.9m,
  // ngoài mọi làn đường ≥ 0.2m, sát lề (cách tim đoạn đường chính
  // đúng halfW + 1.0m ± 0.6m), cách nhau ≥ 11m.
  for (const p of street.powerPoles) {
    assert(!insideAnyWater(map, p.x, p.z), `${zone}: cột điện (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) nằm trong nước`);
    assert(!inAnyBuildingIndexed(bGrid, map.buildings, p.x, p.z), `${zone}: cột điện (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) nằm trong nhà`);
    const dEdge = distToBuildingEdgeIndexed(bGrid, map.buildings, p.x, p.z);
    assert(dEdge >= 0.9, `${zone}: cột điện (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) cách tường ${dEdge.toFixed(2)}m (< 0.9m)`);
    const minClear = minSegClearanceIndexed(sGrid, segs, p.x, p.z, segMaxW);
    assert(minClear >= 0.2, `${zone}: cột điện (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) chỉ cách mép đường ${minClear.toFixed(2)}m (< 0.2m — mọc trong làn xe)`);
    let okRoad = false;
    // Ứng viên: đoạn có thể thỏa |d - (w/2 + OFFSET)| <= 0.6 thì
    // d <= segMaxW/2 + OFFSET + 0.6 (segmentsNear trả superset).
    for (const si of segmentsNear(sGrid, p.x, p.z, segMaxW / 2 + POWER_POLE_OFFSET + 0.6)) {
      const s = segs[si];
      const d = distToSegment(p.x, p.z, s.x1, s.z1, s.x2, s.z2);
      if (Math.abs(d - (s.w / 2 + POWER_POLE_OFFSET)) > 0.6) continue;
      okRoad = true; break;
    }
    assert(okRoad, `${zone}: cột điện (${p.x.toFixed(1)}, ${p.z.toFixed(1)}) không sát lề đoạn đường nào (halfW + 1.0m)`);
  }
  for (let i = 0; i < street.powerPoles.length; i++) {
    for (let j = i + 1; j < street.powerPoles.length; j++) {
      const a = street.powerPoles[i], b = street.powerPoles[j];
      if (Math.abs(a.x - b.x) > 11 || Math.abs(a.z - b.z) > 11) continue;
      assert(Math.hypot(a.x - b.x, a.z - b.z) >= 11, `${zone}: 2 cột điện cách nhau < 11m`);
    }
  }
  // 5) Dây điện: 2 đầu đều trùng 1 cột (≤ 0.6m), nhịp ≤ 35m.
  for (const w of street.powerWires) {
    const span = Math.hypot(w.x2 - w.x1, w.z2 - w.z1);
    assert(span <= POWER_WIRE_MAX_SPAN + 0.5, `${zone}: nhịp dây ${span.toFixed(1)}m (> ${POWER_WIRE_MAX_SPAN}m)`);
    let near1 = false, near2 = false;
    for (const p of street.powerPoles) {
      if (Math.hypot(p.x - w.x1, p.z - w.z1) <= 0.6) near1 = true;
      if (Math.hypot(p.x - w.x2, p.z - w.z2) <= 0.6) near2 = true;
      if (near1 && near2) break;
    }
    assert(near1 && near2, `${zone}: nhịp dây (${w.x1.toFixed(1)}, ${w.z1.toFixed(1)}) -> (${w.x2.toFixed(1)}, ${w.z2.toFixed(1)}) không nối 2 cột`);
  }
  // 6) Build mesh: drawCallsEst đúng trần mới (+2), có InstancedMesh
  // bóng đèn (3 bóng/đèn) + LineSegments dây (6 đỉnh/nhịp), và
  // setTrafficPhase đổi màu bóng thật.
  const res = buildCity3D(map, undefined, getRunPlansForBuild(zone));
  assert(res.stats.drawCallsEst <= MESH_BOUNDS[zone], `${zone}: drawCallsEst ${res.stats.drawCallsEst} > trần ${MESH_BOUNDS[zone]} (streetlife chỉ +2 call)`);
  let lampMesh = null;
  let wireMesh = null;
  res.group.traverse((o) => {
    if (o.name === 'traffic-lamps') lampMesh = o;
    if (o.name === 'power-wires') wireMesh = o;
  });
  assert(lampMesh !== null, `${zone}: thiếu InstancedMesh traffic-lamps trong scene`);
  assert(lampMesh.count === street.trafficLights.length * 3,
    `${zone}: traffic-lamps có ${lampMesh.count} instance, mong đợi ${street.trafficLights.length * 3} (3 bóng/đèn)`);
  assert(wireMesh !== null, `${zone}: thiếu LineSegments power-wires trong scene`);
  assert(wireMesh.geometry.getAttribute('position').count === street.powerWires.length * 6,
    `${zone}: power-wires có ${wireMesh.geometry.getAttribute('position').count} đỉnh, mong đợi ${street.powerWires.length * 6} (3 đoạn/nhịp)`);
  // setTrafficPhase('red'): bóng đỏ (instance 0 của đèn đầu) sáng đỏ,
  // bóng vàng/xanh mờ; setTrafficPhase('green') thì ngược lại.
  // getColorAt + getHex round-trip đúng màu 8-bit (setHex lưu linear,
  // getHex chuyển ngược về sRGB).
  const col = new THREE.Color();
  res.setTrafficPhase('red');
  lampMesh.getColorAt(0, col);
  assert(col.getHex() === TRAFFIC_LAMP_LIT.red, `${zone}: phase red mà bóng đỏ instance 0 = 0x${col.getHex().toString(16)} (mong đợi 0x${TRAFFIC_LAMP_LIT.red.toString(16)})`);
  lampMesh.getColorAt(2, col);
  assert(col.getHex() === TRAFFIC_LAMP_DIM.green, `${zone}: phase red mà bóng xanh instance 2 = 0x${col.getHex().toString(16)} (mong đợi mờ 0x${TRAFFIC_LAMP_DIM.green.toString(16)})`);
  res.setTrafficPhase('green');
  lampMesh.getColorAt(2, col);
  assert(col.getHex() === TRAFFIC_LAMP_LIT.green, `${zone}: phase green mà bóng xanh instance 2 = 0x${col.getHex().toString(16)} (mong đợi 0x${TRAFFIC_LAMP_LIT.green.toString(16)})`);
  lampMesh.getColorAt(0, col);
  assert(col.getHex() === TRAFFIC_LAMP_DIM.red, `${zone}: phase green mà bóng đỏ instance 0 = 0x${col.getHex().toString(16)} (mong đợi mờ 0x${TRAFFIC_LAMP_DIM.red.toString(16)})`);
  console.log(`ok: ${zone} đèn ${street.trafficLights.length} cột ${street.powerPoles.length} dây ${street.powerWires.length} drawCalls ${res.stats.drawCallsEst}/${MESH_BOUNDS[zone]} tris=${res.stats.triangles}`);
}

console.log(`\n${checks} checks passed, ${failures} failed.`);
if (failures > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
