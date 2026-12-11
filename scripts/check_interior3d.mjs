// check_interior3d.mjs — Đợt 16: đồ nhỏ trang trí trong nhà + mesh
// ván chắn cửa sổ + nội thất tầng trên random riêng (interior3d.ts
// + interiorprops3d.ts + generateInterior opts).
// Mục tiêu: vào nhà loot thấy nhà có chiều sâu (đồ nhỏ trên bàn/kệ),
// cửa sổ đã chắn ván hiện ván gỗ thật, tầng trên không còn là bản
// sao tầng trệt — KHÔNG động gameplay/loot, KHÔNG đổi save, +0 draw
// call mesh quận (đồ nhỏ + ván gộp chung, chỉ nhà đang vào / nhà
// gần bị chắn).
// Đo trên master cd2a49aa (trước đợt này): nội thất chỉ 11 loại đồ
// hộp chữ nhật, không đồ nhỏ nào; interior3d.ts:110 ghi rõ KHÔNG
// render mesh ván cửa sổ; tầng trên là bản sao y hệt tầng trệt.
// Fail-on-old: FAILS on master cd2a49aa (no planInteriorProps /
// no interiorSeedForFloor / no setCityWindows).
// Run: node scripts/check_interior3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { buildSegmentGrid, minSegDistIndexed } from './check-spatial.mjs';
import { getCachedPlan, getPlansForBuild } from './check-plan-cache.mjs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
// Trần drawCallsEst theo quận (M3, check_3d_city pin đúng số đo):
// interior phải +0 draw call mesh quận (đồ nhỏ chỉ ở nhà đang vào,
// ván gộp 1 mesh trong doorGroup). Trần đã +2/quận theo đợt 16
// streetlife (1 InstancedMesh bóng đèn + 1 LineSegments dây điện).
const MESH_BOUNDS = { 'hoang-cau': 23, 'pho-co': 24, 'ga-hanoi': 23, 'bach-mai': 28 };
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-interior3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-interior3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planInteriorProps !== 'function' || typeof m.planWindowPlanks !== 'function' || typeof m.interiorSeedForFloor !== 'function') {
  console.log('FAIL: planInteriorProps/planWindowPlanks/interiorSeedForFloor missing (interior not implemented)');
  process.exit(1);
}
const {
  generateInterior, computeDoor, interiorSeedForFloor,
  UPPER_FLOOR_SEED_STRIDE, UPPER_FLOOR_EMPTY_CHANCE, UPPER_FLOOR_SPARSE_SKIP,
  UPPER_FLOOR_STAIR_CLEAR, UPPER_FLOOR_STAIR_WALL_CLEAR,
  planInteriorProps, planWindowPlanks,
  INTERIOR_PROP_FLAT_TOP, INTERIOR_PROP_CHANCE, INTERIOR_PROP_MAX,
  INTERIOR_PROP_EDGE_INSET, INTERIOR_PROP_MIN_GAP, INTERIOR_PROP_BOOK_COLORS,
  INTERIOR_PROP_SURFACE_Y,
  WINDOW_PLANK_LEN_EXTRA, WINDOW_PLANK_H, WINDOW_PLANK_THICK, WINDOW_PLANK_OFFSET,
  stairwellFor3D, buildingFloorCount3D, planCityDetails, buildCity3D,
  distToSegment, mulberry32, isFurnitureBlocked, FURN_HEIGHT,
} = m;

// ---------- pin hằng số (đổi số phải có chủ ý, không sửa lặng) ----------
assert(UPPER_FLOOR_SEED_STRIDE === 1000003, `UPPER_FLOOR_SEED_STRIDE must be 1000003 (got ${UPPER_FLOOR_SEED_STRIDE})`);
assert(UPPER_FLOOR_EMPTY_CHANCE === 0.18, `UPPER_FLOOR_EMPTY_CHANCE must be 0.18 (got ${UPPER_FLOOR_EMPTY_CHANCE})`);
assert(UPPER_FLOOR_SPARSE_SKIP === 0.3, `UPPER_FLOOR_SPARSE_SKIP must be 0.3 (got ${UPPER_FLOOR_SPARSE_SKIP})`);
assert(UPPER_FLOOR_STAIR_CLEAR === 2.4, `UPPER_FLOOR_STAIR_CLEAR must be 2.4 (got ${UPPER_FLOOR_STAIR_CLEAR})`);
assert(UPPER_FLOOR_STAIR_WALL_CLEAR === 1.0, `UPPER_FLOOR_STAIR_WALL_CLEAR must be 1.0 (got ${UPPER_FLOOR_STAIR_WALL_CLEAR})`);
assert(INTERIOR_PROP_CHANCE === 0.65, `INTERIOR_PROP_CHANCE must be 0.65 (got ${INTERIOR_PROP_CHANCE})`);
assert(INTERIOR_PROP_MAX === 12, `INTERIOR_PROP_MAX must be 12 (got ${INTERIOR_PROP_MAX})`);
assert(INTERIOR_PROP_EDGE_INSET === 0.2, `INTERIOR_PROP_EDGE_INSET must be 0.2 (got ${INTERIOR_PROP_EDGE_INSET})`);
assert(INTERIOR_PROP_MIN_GAP === 0.25, `INTERIOR_PROP_MIN_GAP must be 0.25 (got ${INTERIOR_PROP_MIN_GAP})`);
assert(WINDOW_PLANK_LEN_EXTRA === 0.35, `WINDOW_PLANK_LEN_EXTRA must be 0.35 (got ${WINDOW_PLANK_LEN_EXTRA})`);
assert(WINDOW_PLANK_H === 0.22, `WINDOW_PLANK_H must be 0.22 (got ${WINDOW_PLANK_H})`);
assert(WINDOW_PLANK_THICK === 0.07, `WINDOW_PLANK_THICK must be 0.07 (got ${WINDOW_PLANK_THICK})`);
assert(WINDOW_PLANK_OFFSET === 0.07, `WINDOW_PLANK_OFFSET must be 0.07 (got ${WINDOW_PLANK_OFFSET})`);
assert(JSON.stringify([...INTERIOR_PROP_FLAT_TOP]) === JSON.stringify(['table', 'desk', 'shelf', 'counter', 'bed']),
  `INTERIOR_PROP_FLAT_TOP must be table/desk/shelf/counter/bed (got ${JSON.stringify(INTERIOR_PROP_FLAT_TOP)})`);
assert(JSON.stringify([...INTERIOR_PROP_BOOK_COLORS]) === JSON.stringify([0x8a3b2e, 0x2e4a6b, 0x4a6b3a, 0x6b5a2e]),
  'INTERIOR_PROP_BOOK_COLORS must be 4 muted colours');
// Mặt đồ kê phẳng phải khớp FURN_HEIGHT (đổi 1 bên phải đổi cả 2,
// không thì đồ nhỏ lơ lửng/chìm trong đồ kê).
for (const kind of INTERIOR_PROP_FLAT_TOP) {
  assert(INTERIOR_PROP_SURFACE_Y[kind] === FURN_HEIGHT[kind],
    `INTERIOR_PROP_SURFACE_Y[${kind}] ${INTERIOR_PROP_SURFACE_Y[kind]} != FURN_HEIGHT ${FURN_HEIGHT[kind]}`);
}
// Seed tầng: tầng 0 giữ seed gốc (bIdx + 1), tầng trên tách xa để
// không trùng seed tầng trệt của nhà khác (bIdx tối đa ~11k).
assert(interiorSeedForFloor(0, 0) === 1, `seed floor 0 must be bIdx+1 (got ${interiorSeedForFloor(0, 0)})`);
assert(interiorSeedForFloor(5, 1) === 6 + UPPER_FLOOR_SEED_STRIDE, `seed floor 1 wrong (got ${interiorSeedForFloor(5, 1)})`);
assert(interiorSeedForFloor(5, 2) === 6 + 2 * UPPER_FLOOR_SEED_STRIDE, `seed floor 2 wrong (got ${interiorSeedForFloor(5, 2)})`);

// ---------- unit thuần: planInteriorProps ----------
{
  const furn = [
    { id: 'f0', kind: 'table', x: 0, y: 0, w: 1.5, h: 0.8, rot: 0 },
    { id: 'f1', kind: 'fridge', x: 3, y: 0, w: 0.8, h: 0.8, rot: 0 },
    { id: 'f2', kind: 'bed', x: 0, y: 3, w: 2.0, h: 1.0, rot: Math.PI / 2 },
    { id: 'f3', kind: 'tv', x: 3, y: 3, w: 1.2, h: 0.5, rot: 0 },
  ];
  const p1 = planInteriorProps(furn, 12345);
  const p2 = planInteriorProps(furn, 12345);
  assert(JSON.stringify(p1) === JSON.stringify(p2), 'planInteriorProps không deterministic (plan 2 lần khác nhau)');
  assert(p1.length <= INTERIOR_PROP_MAX, `planInteriorProps vượt cap ${INTERIOR_PROP_MAX} (got ${p1.length})`);
  // Chỉ đặt trên đồ kê phẳng (table/bed), không đặt trên tủ lạnh/TV.
  for (const p of p1) {
    assert(INTERIOR_PROP_FLAT_TOP.includes(p.onKind), `đồ nhỏ đặt trên ${p.onKind} (không phải mặt phẳng)`);
    assert(p.parts.length >= 1 && p.parts.length <= 3, `đồ nhỏ ${p.kind} có ${p.parts.length} part (mong đợi 1-3)`);
    for (const part of p.parts) {
      assert(part.dy >= 0 && part.dy < 0.4, `part ${p.kind} dy=${part.dy} (phải nằm trên mặt đồ kê, < 0,4m)`);
      assert(part.w > 0 && part.h > 0 && part.d > 0, `part ${p.kind} kích thước không dương`);
    }
  }
  // Sách xếp chồng: dy tăng đều 0,045m/quyển.
  const books = p1.find((p) => p.kind === 'books');
  if (books && books.parts.length > 1) {
    for (let i = 1; i < books.parts.length; i++) {
      assert(Math.abs((books.parts[i].dy - books.parts[i - 1].dy) - 0.045) < 1e-9,
        `sách chồng dy không đều 0,045m (${books.parts.map((x) => x.dy).join(',')})`);
    }
  }
  // Đồ kê xoay 90° (giường rot π/2): part vẫn nằm trong footprint.
  for (const p of p1.filter((x) => x.on === 'f2')) {
    const anchor = furn.find((f) => f.id === 'f2');
    for (const part of p.parts) {
      assert(isFurnitureBlocked(part.x, part.z, [anchor], -0.05),
        `đồ nhỏ trên giường xoay thò ra ngoài footprint (${part.x.toFixed(2)}, ${part.z.toFixed(2)})`);
    }
  }
  // Không có đồ kê phẳng -> không có đồ nhỏ.
  assert(planInteriorProps([{ id: 'f0', kind: 'fridge', x: 0, y: 0, w: 0.8, h: 0.8, rot: 0 }], 7).length === 0,
    'planInteriorProps phải rỗng khi không có đồ kê phẳng');
  // Seed khác -> plan khác (ít nhất 1 trong 20 seed khác layout).
  let diffSeeds = 0;
  for (let s = 1; s <= 20; s++) {
    if (JSON.stringify(planInteriorProps(furn, s)) !== JSON.stringify(planInteriorProps(furn, 12345))) diffSeeds++;
  }
  assert(diffSeeds >= 10, `planInteriorProps gần như không đổi theo seed (chỉ ${diffSeeds}/20 seed khác nhau)`);
}

// ---------- unit thuần: planWindowPlanks ----------
{
  const wins = [
    { x: 0, y: 1.9, z: 10, nx: 0, nz: 1, ux: 1, uz: 0, w: 0.95, h: 1.25, floor: 0, streetFacing: true },
    { x: 3, y: 1.9, z: 10, nx: 0, nz: 1, ux: 1, uz: 0, w: 0.95, h: 1.25, floor: 0, streetFacing: true },
    { x: 6, y: 4.9, z: 10, nx: 0, nz: 1, ux: 1, uz: 0, w: 0.95, h: 1.25, floor: 1, streetFacing: true },
  ];
  const fb = { x: 0, y: 1.9, z: 10, rotY: 0 };
  const p1 = planWindowPlanks(wins, 1, fb);
  assert(p1.length === 1, `1 ván phải plan đúng 1 ván (got ${p1.length})`);
  assert(Math.abs(p1[0].x - 0) < 1e-9 && Math.abs(p1[0].z - (10 + WINDOW_PLANK_OFFSET)) < 1e-9,
    `ván 1 phải che cửa sổ đầu tiên, nhô khỏi tường ${WINDOW_PLANK_OFFSET}m (got ${p1[0].x}, ${p1[0].z})`);
  assert(p1[0].tilt === 0 && Math.abs(p1[0].len - (0.95 + WINDOW_PLANK_LEN_EXTRA)) < 1e-9,
    `ván 1 phải ngang, dài hơn cửa sổ ${WINDOW_PLANK_LEN_EXTRA}m (got tilt ${p1[0].tilt}, len ${p1[0].len})`);
  const p2 = planWindowPlanks(wins, 2, fb);
  assert(p2.length === 2, `2 ván phải plan đúng 2 ván (got ${p2.length})`);
  assert(Math.abs(p2[1].x - 3) < 1e-9, `ván 2 phải che cửa sổ thứ 2 (got x=${p2[1].x})`);
  // Chỉ 1 cửa sổ tầng trệt: ván 2 chéo trên cùng cửa sổ.
  const p2one = planWindowPlanks(wins.slice(0, 1), 2, fb);
  assert(p2one.length === 2 && p2one[0].tilt === 0 && p2one[1].tilt === 0.5,
    `1 cửa sổ + 2 ván: ván 1 ngang, ván 2 chéo 0,5 (got ${p2one.map((x) => x.tilt).join(',')})`);
  assert(Math.abs(p2one[0].y - (1.9 + 0.28)) < 1e-9 && Math.abs(p2one[1].y - (1.9 - 0.12)) < 1e-9,
    '1 cửa sổ + 2 ván: ván 1 cao hơn 0,28m, ván 2 thấp hơn 0,12m');
  // Cửa sổ tầng trên không được chắn (chỉ floor 0).
  const pUp = planWindowPlanks(wins.slice(2), 1, fb);
  assert(pUp.length === 1 && Math.abs(pUp[0].x - fb.x) < 1e-9, 'không có cửa sổ tầng trệt thì ván lên tường mặt tiền (fallback)');
  // 0 ván -> 0 plan; >2 ván kẹp về 2 (max windowBarricades).
  assert(planWindowPlanks(wins, 0, fb).length === 0, '0 ván phải plan 0 ván');
  assert(planWindowPlanks(wins, 5, fb).length === 2, '5 ván phải kẹp về 2 ván (max)');
  // rotY theo hướng tường: tường dọc X (ux=1,uz=0) -> rotY 0.
  assert(Math.abs(p1[0].rotY - 0) < 1e-9, `rotY tường dọc X phải là 0 (got ${p1[0].rotY})`);
}

// ---------- wiring: autotest interior là test thứ 96 ----------
{
  const at = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
  const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
  assert(at.includes("'interior'") && at.includes('autotestInterior'),
    "autotest3d.ts phải có test 'interior' (autotestInterior)");
  assert(checkAutotest.includes("'interior'"),
    'check_autotest3d phải liệt kê interior');
}

// ---------- wiring tĩnh: interior3d / cityMesh / main3d ----------
{
  const interiorSrc = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
  const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
  const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(interiorSrc.includes('getInterior(map: GameMap, bIdx: number, floor = 0)'),
    'interior3d: getInterior phải nhận floor (nội thất tầng riêng)');
  assert(interiorSrc.includes('setActiveBuilding(map: GameMap, bIdx: number | null, floor = 0, zone?: string)'),
    'interior3d: setActiveBuilding phải nhận floor (+ zone đợt 23 cho key đồ đã lấy)');
  assert(interiorSrc.includes('setCityWindows(windows: readonly CityWindow[])'),
    'interior3d: thiếu setCityWindows (cửa sổ plan cho ván chắn)');
  assert(interiorSrc.includes("'interior-props'") && interiorSrc.includes('buildColoredPartsMesh'),
    'interior3d: thiếu mesh gộp đồ nhỏ (interior-props / buildColoredPartsMesh)');
  assert(interiorSrc.includes("'window-planks'") && interiorSrc.includes('planWindowPlanks'),
    'interior3d: thiếu mesh gộp ván cửa sổ (window-planks / planWindowPlanks)');
  assert(interiorSrc.includes('windowPlankMesh()'),
    'interior3d: thiếu windowPlankMesh() (test hook cho autotest)');
  assert(!interiorSrc.includes('KHÔNG render mesh riêng vì chưa có mesh cửa sổ'),
    'interior3d: comment cũ "KHÔNG render mesh ván cửa sổ" chưa xóa');
  assert(citySrc.includes('windows: CityWindow[]') && citySrc.includes('windows: details.windows'),
    'cityMesh: buildCity3D phải expose windows trong City3DBuildResult');
  assert(mainSrc.includes('interiorMgr.setCityWindows(cityResult.windows)'),
    'main3d: loadZone phải nối setCityWindows(cityResult.windows)');
  assert(checkAll.includes('check_interior3d.mjs'), 'check_all.mjs chưa đăng ký check_interior3d.mjs');
}

// ---------- helpers hình học ----------
// nearRoad: khoảng cách tới tim đường gần nhất. Bản cũ quét brute-force
// mọi đoạn đường cho MỖI nhà (tới 11.079 nhà ở Phố Cổ) — nay dùng lưới
// đều (check-spatial.mjs), kết quả Y HỆT (grid chỉ lọc ứng viên).
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const nearRoadFn = (map) => {
  const segs = [];
  for (const r of map.roads ?? []) {
    const pts = r.pts ?? [];
    for (let j = 0; j + 1 < pts.length; j++) {
      segs.push({ x1: pts[j][0], z1: pts[j][1], x2: pts[j + 1][0], z2: pts[j + 1][1], w: 0 });
    }
  }
  const grid = buildSegmentGrid(segs);
  return (x, y) => minSegDistIndexed(grid, segs, x, y);
};
// Local frame của nhà (y hệt generateInterior): góc cạnh dài nhất,
// tâm centroid — để kiểm keep-out cầu thang đúng khung cục bộ.
const localFrame = (b) => {
  let bestLen = -1, bestAng = 0;
  for (let i = 0; i < b.poly.length; i++) {
    const [x1, y1] = b.poly[i];
    const [x2, y2] = b.poly[(i + 1) % b.poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len > bestLen) { bestLen = len; bestAng = Math.atan2(y2 - y1, x2 - x1); }
  }
  let t = (bestAng + Math.PI / 4) % (Math.PI / 2);
  if (t < 0) t += Math.PI / 2;
  const theta = t - Math.PI / 4;
  let cx = 0, cy = 0;
  for (const [x, y] of b.poly) { cx += x; cy += y; }
  cx /= b.poly.length; cy /= b.poly.length;
  const ct = Math.cos(theta), st = Math.sin(theta);
  const toLocal = (x, y) => {
    const dx = x - cx, dy = y - cy;
    return [dx * ct + dy * st, -dx * st + dy * ct];
  };
  return { theta, toLocal };
};
const rectsOverlap = (a, b) => (
  Math.abs(a.x - b.x) * 2 < a.w + b.w && Math.abs(a.y - b.y) * 2 < a.h + b.h
);

// ---------- per-zone checks ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const nearRoad = nearRoadFn(map);
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung (check-plan-cache.mjs)
  // — y hệt gọi live; buildCity3D bên dưới nhận plans cache bền (tầng 1),
  // mesh vẫn build live từ code hiện tại.
  const city = getCachedPlan('city', zone);
  let totProps = 0, housesWithProps = 0, maxProps = 0;
  let totF0 = 0, totF1 = 0, multi = 0, empty1 = 0, diffLayout = 0;
  let stairHits = 0, wallHits = 0;
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    const door = computeDoor(b, nearRoad);
    // Tầng trệt: gọi 3 đối số cũ phải y hệt gọi opts {floor: 0}
    // (tầng trệt không đổi layout — loot key/save cũ không đổi).
    const it0a = generateInterior(b, i + 1, door);
    const it0b = generateInterior(b, interiorSeedForFloor(i, 0), door, { floor: 0 });
    assert(JSON.stringify(it0a) === JSON.stringify(it0b),
      `${zone}: nhà ${i} — generateInterior 3-arg khác opts floor 0 (tầng trệt phải y hệt cũ)`);
    const props = planInteriorProps(it0a.furniture, interiorSeedForFloor(i, 0));
    totProps += props.length;
    if (props.length > 0) housesWithProps++;
    if (props.length > maxProps) maxProps = props.length;
    totF0 += it0a.furniture.length;
    // Mọi part đồ nhỏ phải nằm trong footprint đồ kê anchor.
    for (const p of props) {
      const anchor = it0a.furniture.find((f) => f.id === p.on);
      assert(anchor !== undefined, `${zone}: nhà ${i} — đồ nhỏ đặt trên đồ kê không tồn tại (${p.on})`);
      assert(INTERIOR_PROP_FLAT_TOP.includes(p.onKind),
        `${zone}: nhà ${i} — đồ nhỏ đặt trên ${p.onKind} (không phải mặt phẳng)`);
      for (const part of p.parts) {
        assert(isFurnitureBlocked(part.x, part.z, [anchor], -0.05),
          `${zone}: nhà ${i} — đồ nhỏ ${p.kind} thò ra ngoài đồ kê ${anchor.kind} (${part.x.toFixed(2)}, ${part.z.toFixed(2)})`);
      }
    }
    // Tầng trên (nhà đa tầng có cầu thang): layout riêng, thưa/trống,
    // tránh cầu thang (đồ + tường ngăn).
    if (buildingFloorCount3D(b) < 2) continue;
    const stair = stairwellFor3D(b, i, door);
    if (!stair) continue;
    multi++;
    const it1 = generateInterior(b, interiorSeedForFloor(i, 1), door, {
      floor: 1, stairKeepOut: { x: stair.x, y: stair.y, w: UPPER_FLOOR_STAIR_CLEAR, h: UPPER_FLOOR_STAIR_CLEAR },
    });
    totF1 += it1.furniture.length;
    if (it1.furniture.length === 0) empty1++;
    if (JSON.stringify(it1.furniture) !== JSON.stringify(it0a.furniture)) diffLayout++;
    // Keep-out cầu thang (khung cục bộ của nhà): không đồ nào đè
    // lên vùng 2,4×2,4 quanh tâm cầu thang; không tường ngăn nào cắt
    // qua trong 1,0m quanh tâm cầu thang.
    const { toLocal } = localFrame(b);
    const [skx, sky] = toLocal(stair.x, stair.y);
    const keepOut = { x: skx, y: sky, w: UPPER_FLOOR_STAIR_CLEAR, h: UPPER_FLOOR_STAIR_CLEAR };
    for (const f of it1.furniture) {
      const [lx, ly] = toLocal(f.x, f.y);
      if (rectsOverlap({ x: lx, y: ly, w: f.w, h: f.h }, keepOut)) {
        stairHits++;
        assert(false, `${zone}: nhà ${i} — đồ tầng trên (${f.kind} ${f.id}) đè lên vùng cầu thang`);
      }
    }
    for (const [x1, y1, x2, y2] of it1.walls) {
      const [wx1, wy1] = toLocal(x1, y1);
      const [wx2, wy2] = toLocal(x2, y2);
      if (distToSegment(skx, sky, wx1, wy1, wx2, wy2) < UPPER_FLOOR_STAIR_WALL_CLEAR) {
        wallHits++;
        assert(false, `${zone}: nhà ${i} — tường ngăn tầng trên cắt qua vùng cầu thang`);
      }
    }
  }
  const avgProps = totProps / map.buildings.length;
  const withProps = housesWithProps / map.buildings.length;
  assert(avgProps >= 1.5, `${zone}: đồ nhỏ TB chỉ ${avgProps.toFixed(2)}/nhà (< 1,5 — nhà vẫn trống)`);
  assert(withProps >= 0.6, `${zone}: chỉ ${(100 * withProps).toFixed(1)}% nhà có đồ nhỏ (< 60%)`);
  assert(maxProps <= INTERIOR_PROP_MAX, `${zone}: đồ nhỏ tối đa ${maxProps} vượt cap ${INTERIOR_PROP_MAX}`);
  assert(multi > 0, `${zone}: không có nhà đa tầng nào có cầu thang để kiểm tầng trên`);
  assert(diffLayout / multi >= 0.95, `${zone}: chỉ ${diffLayout}/${multi} nhà đa tầng có layout tầng trên khác trệt (< 95%)`);
  assert(totF1 / multi < totF0 / map.buildings.length,
    `${zone}: tầng trên không thưa hơn trệt (TB tầng 1 ${(totF1 / multi).toFixed(2)} vs trệt ${(totF0 / map.buildings.length).toFixed(2)})`);
  const emptyFrac = empty1 / multi;
  assert(emptyFrac >= 0.1 && emptyFrac <= 0.3,
    `${zone}: tầng trống ${(100 * emptyFrac).toFixed(1)}% (mong đợi 10-30% quanh 18%)`);
  assert(stairHits === 0, `${zone}: ${stairHits} đồ tầng trên đè cầu thang`);
  assert(wallHits === 0, `${zone}: ${wallHits} tường ngăn tầng trên cắt cầu thang`);
  // Ván chắn cửa sổ: plan trên cửa sổ thật của planCityDetails —
  // ván 1 che đúng cửa sổ tầng trệt đầu tiên (mặt phố trước).
  const winsByB = new Map();
  for (const w of city.windows) {
    if (w.floor !== 0) continue;
    if (!winsByB.has(w.bIdx)) winsByB.set(w.bIdx, []);
    winsByB.get(w.bIdx).push(w);
  }
  let plankChecked = 0;
  for (const [bIdx, wins] of winsByB) {
    if (plankChecked >= 50) break;
    const sorted = wins.slice().sort((a, c) => (a.streetFacing === c.streetFacing ? 0 : a.streetFacing ? -1 : 1));
    const fb = { x: 0, y: 1.9, z: 0, rotY: 0 };
    const p1 = planWindowPlanks(wins, 1, fb);
    assert(p1.length === 1, `${zone}: nhà ${bIdx} — 1 ván phải plan 1 ván`);
    const w0 = sorted[0];
    assert(Math.abs(p1[0].x - (w0.x + w0.nx * WINDOW_PLANK_OFFSET)) < 1e-9
      && Math.abs(p1[0].z - (w0.z + w0.nz * WINDOW_PLANK_OFFSET)) < 1e-9
      && Math.abs(p1[0].y - w0.y) < 1e-9,
      `${zone}: nhà ${bIdx} — ván 1 không che đúng cửa sổ tầng trệt đầu tiên`);
    assert(Math.abs(p1[0].len - (w0.w + WINDOW_PLANK_LEN_EXTRA)) < 1e-9,
      `${zone}: nhà ${bIdx} — ván 1 dài ${p1[0].len} (mong đợi cửa sổ + ${WINDOW_PLANK_LEN_EXTRA}m)`);
    const p2 = planWindowPlanks(wins, 2, fb);
    assert(p2.length === 2, `${zone}: nhà ${bIdx} — 2 ván phải plan 2 ván`);
    plankChecked++;
  }
  assert(plankChecked >= 50, `${zone}: chỉ kiểm được ${plankChecked} nhà có cửa sổ tầng trệt (< 50)`);
  // buildCity3D: expose windows y hệt plan + drawCallsEst không tăng.
  const res = buildCity3D(map, undefined, getPlansForBuild(zone));
  assert(Array.isArray(res.windows) && res.windows.length === city.windows.length,
    `${zone}: buildCity3D windows ${res.windows?.length} != plan ${city.windows.length}`);
  assert(res.stats.drawCallsEst <= MESH_BOUNDS[zone],
    `${zone}: drawCallsEst ${res.stats.drawCallsEst} > trần ${MESH_BOUNDS[zone]} (interior phải +0 draw call mesh quận)`);
  console.log(`ok: ${zone} nhà=${map.buildings.length} props TB=${avgProps.toFixed(2)} có-props=${(100 * withProps).toFixed(1)}% max=${maxProps} | tầng1 TB=${(totF1 / multi).toFixed(2)} trống=${(100 * emptyFrac).toFixed(1)}% khác-layout=${diffLayout}/${multi} | ván kiểm ${plankChecked} nhà drawCalls ${res.stats.drawCallsEst}/${MESH_BOUNDS[zone]}`);
}

console.log(`\n${checks} checks passed, ${failures} failed.`);
if (failures > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
