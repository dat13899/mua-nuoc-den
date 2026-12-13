// check_dstruck3d.mjs — xe tải ĐỖ trang trí 4 HƯỚNG billboard kiểu
// Don't Starve (hệ riêng dstruck3d.ts, cờ riêng ?dstruck=0, CHỈ xe đỗ
// — xe tải lái được tách đợt sau).
// - Art đã duyệt (user duyệt hết 10:12 2026-12-13,
//   ~/workspace/pilot-previews/dstruck/REPORT.md): trước/sau/phải vẽ
//   riêng, trái = lật ngang ảnh phải; thân base trắng/xám nhạt
//   (median min-channel 198) để tint instanceColor theo bảng màu XE
//   ĐỖ (PARKED_TRUCK_COLORS — y hệt PARKED_CAR_COLORS).
// - Billboard trụ như xe con đỗ (alphaTest 0.5, frustumCulled false,
//   tint đêm qua dsnight, KHÔNG sway), 4 InstancedMesh theo hướng +
//   1 blob riêng (xe to 6,5×2,3m nên CÓ blob — khác xe máy đỗ đợt 44
//   không blob), chọn texture theo góc tới camera (dsTruckDirFor,
//   ngưỡng ±45°), slot = index trong street.parkedTrucks, cap
//   PARKED_TRUCK_MAX = 80/quận.
// - Xe tải KHÔNG tồn tại trong game 3D (vehicles3d.ts chỉ có car |
//   motorbike | bicycle) nên KHÔNG có mesh 3D cũ để về: `?dstruck=0`
//   nghĩa là xe tải đỗ BIẾN MẤT HẲN (không fallback, không bake hộp
//   3D — cũng không thêm draw call cho group thành phố, cap
//   CITY_DRAW_CALLS_CAP 26 không đổi). Xe đỗ mặc định không loot
//   (như xe máy đỗ).
// Pure-logic self-check (node, no browser).
// Run: node scripts/check_dstruck3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master b3919cfa
// (không có dstruck, không có plan parkedTrucks).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-dstruck3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dstruck3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dstruck3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DSTRUCK_ENABLED, DS_TRUCK_SIZE, dsTruckDirFor, PARKED_TRUCK_COLORS, PARKED_TRUCK_DIMS, PARKED_TRUCK_MAX } = m;

const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const streetSrc = readFileSync('src/renderer3d/streetprops3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ + kích thước + art ----------
assert(DSTRUCK_ENABLED === false, 'DSTRUCK_ENABLED must be false in node (no window; browser default is ON unless ?dstruck=0)');
assert(dsTruckDirFor(0, 0, 0, 0, 1) === 'front', 'dsTruckDirFor(0, 0, 0, 0, 1) must be front (camera +Z sees the front)');
assert(DS_TRUCK_SIZE.right.w === 6.5 && DS_TRUCK_SIZE.right.h === 2.98, 'parked-truck profile plane must be 6.5x2.98m (REPORT.md: giữ aspect art K250 + khớp chiều dài code 6.5m)');
assert(DS_TRUCK_SIZE.front.w === 2.3 && DS_TRUCK_SIZE.front.h === 2.55, 'parked-truck front plane must be 2.3x2.55m (REPORT.md)');
assert(DS_TRUCK_SIZE.back.w === 1.96 && DS_TRUCK_SIZE.back.h === 2.55, 'parked-truck back plane must be 1.96x2.55m (REPORT.md)');
for (const f of ['dstruck-front.png', 'dstruck-rear.png', 'dstruck-right.png', 'dstruck-left.png']) {
  assert(existsSync(`public/textures/${f}`), `texture file public/textures/${f} must exist (art đã duyệt đợt 45, không vẽ mới)`);
}
assert(PARKED_TRUCK_MAX === 80, 'PARKED_TRUCK_MAX must be 80/quận (xe tải đỗ hiếm hơn xe con cap 450)');
assert(PARKED_TRUCK_DIMS.bodyL === 6.5 && PARKED_TRUCK_DIMS.bodyW === 2.3, 'PARKED_TRUCK_DIMS must be 6.5x2.3m (CAR_TYPES.truck)');
assert(PARKED_TRUCK_COLORS.length === 6, 'PARKED_TRUCK_COLORS must list 6 colors (y hệt PARKED_CAR_COLORS)');

// ---------- 2) main3d: 1 bộ mesh đỗ 'dstruck-parked-*' + blob + refresh ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(mainSrc.includes("createDsTruckMeshes(PARKED_TRUCK_MAX, 'dstruck-parked')"), "main3d.ts must create the parked-truck billboards via createDsTruckMeshes(PARKED_TRUCK_MAX, 'dstruck-parked')");
assert(mainSrc.includes("createDsTruckBlobMesh(PARKED_TRUCK_MAX, 'dstruck-parked-blob')"), "main3d.ts must create the parked-truck blob via createDsTruckBlobMesh(PARKED_TRUCK_MAX, 'dstruck-parked-blob')");
assert(mainSrc.includes('refreshDsParkedTrucks'), 'main3d.ts must refresh the parked-truck billboards via refreshDsParkedTrucks');
assert(mainSrc.includes('refreshDsParkedTrucks(true)'), 'main3d.ts must write all parked-truck billboards once on zone load (refreshDsParkedTrucks(true))');
assert(mainSrc.includes('refreshDsParkedTrucks(false)'), 'main3d.ts must refresh near parked-truck billboards every frame (refreshDsParkedTrucks(false))');
assert(mainSrc.includes('street.parkedTrucks'), 'main3d.ts must read parked trucks from cityResult.street.parkedTrucks (plan riêng, không nhét vào parkedCars)');
assert(mainSrc.includes('tk.color'), 'main3d.ts must tint parked trucks with tk.color (bảng màu xe đỗ PARKED_TRUCK_COLORS)');
assert(mainSrc.includes('dsTruckDirFor(yaw, tk.x, tk.z, cam.x, cam.z)'), 'main3d.ts must pick the parked-truck texture by camera angle via dsTruckDirFor');
assert(mainSrc.includes('setDsTruckBlobInstance(dsParkedTruckBlobMesh, i, tk.x, tk.z, yaw, 1.25, 3.3)'), 'main3d.ts must write the parked-truck blob ellipse 1.25x3.3m (xe 2.3m rộng x 6.5m dài)');

// ---------- 3) cityMesh: plan riêng parkedTrucks, KHÔNG bake hộp 3D ----------
// (xe tải không có mesh 3D cũ nên không có vòng bake fallback nào)
assert(citySrc.includes('parkedTrucks: ParkedCar[]'), 'cityMesh.ts StreetDetails must expose parkedTrucks (plan riêng, dùng chung struct ParkedCar)');
assert(citySrc.includes('parkedTrucks, trafficLights'), 'planStreetDetails must return parkedTrucks');
assert(!citySrc.includes('for (const tk of street.parkedTrucks)'), 'cityMesh.ts must NOT bake parked trucks as 3D boxes (no 3D fallback exists; ?dstruck=0 means trucks vanish)');
assert(streetSrc.includes('PARKED_TRUCK_SPACING = 100'), 'streetprops3d.ts must space parked trucks 100m apart (hiếm hơn xe con 20m)');

// ---------- 4) Autotest dstruck đăng ký ----------
assert(autotestSrc.includes('autotestDstruck'), 'autotest3d.ts must define autotestDstruck');
assert(autotestSrc.includes('dstruck: () => this.autotestDstruck()'), 'autotest registry must map dstruck to autotestDstruck');
assert(autotestSrc.includes('dstruck-parked-front'), 'autotest must count the front parked-truck billboards (dstruck-parked-front)');
assert(autotestSrc.includes("'dstruck'"), "AUTOTEST_NAMES must list 'dstruck'");

// ---------- 5) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dstruck3d.mjs'), 'check_all.mjs must register check_dstruck3d.mjs');

console.log(`dstruck checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
