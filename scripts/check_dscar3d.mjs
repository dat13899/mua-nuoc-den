// check_dscar3d.mjs — đợt 42: xe con 4 HƯỚNG billboard kiểu Don't
// Starve (xe lái được + xe đỗ chung 1 hệ, theo mẫu zombie 4 hướng
// dsanimal3d.ts đợt 38).
// - Art đã duyệt (user duyệt hết 21:14 2026-12-12, xem
//   ~/workspace/pilot-previews/dscar/REPORT.md): trước/sau/phải vẽ
//   riêng, trái = lật ngang ảnh phải; thân base trắng/xám nhạt
//   (median min-channel 198) để tint instanceColor theo 6 màu xe sẵn
//   có; whiteF / whiteVis / whiteT0 = 0 cả 4 file.
// - Billboard trụ như zombie (alphaTest 0.5, frustumCulled false, tint
//   đêm qua dsnight, KHÔNG sway), 4 InstancedMesh theo hướng, chọn
//   texture theo góc tới camera (dsCarDirFor, ngưỡng ±45°), blob
//   shadow ellipse dưới xe.
// - CHỈ thay render: xe lái giữ nguyên group/khói/vị trí/va chạm +
//   logic sim/save; xe đỗ giữ nguyên plan (loot cốp vẫn đọc
//   street.parkedCars); xe máy/xe đạp giữ mesh 3D cũ.
// Pure-logic self-check (node, no browser): cờ mặc định BẬT (đợt 42),
// hàm tạo tồn tại, texture được tham chiếu + file tồn tại, kích thước
// theo REPORT.md, autotest dscar đăng ký.
// Run: node scripts/check_dscar3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 19668e80
// (không có dscar3d.ts, không có cờ ?dscar).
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
const approx = (a, b) => Math.abs(a - b) < 0.005;

const out = join(tmpdir(), 'check-dscar3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dscar3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dscar3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DSCAR_ENABLED, DS_CAR_SIZE, dsCarDirFor } = m;

const dscarSrc = readFileSync('src/renderer3d/dscar3d.ts', 'utf8');
const vehiclesSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH BẬT (opt-out ?dscar=0) ----------
// Trong node (không có window) cờ false; ở trình duyệt bật trừ khi URL
// có ?dscar=0 — như thú/zombie DS (mặc định bật từ đợt 41).
assert(DSCAR_ENABLED === false, 'DSCAR_ENABLED must be false in node (no window; browser default is ON unless ?dscar=0)');
assert(dscarSrc.includes("get('dscar') !== '0'"), "dscar flag must read exactly get('dscar') !== '0' (opt-out, default ON)");

// ---------- 2) Hàm tạo billboard tồn tại ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(dscarSrc.includes('export function createDsCarMeshes'), 'createDsCarMeshes must exist in dscar3d.ts');
assert(dscarSrc.includes('export function setDsCarInstance'), 'setDsCarInstance must exist in dscar3d.ts');
assert(dscarSrc.includes('export function hideDsCarInstance'), 'hideDsCarInstance must exist in dscar3d.ts');
assert(dscarSrc.includes('export function createDsCarBlobMesh'), 'createDsCarBlobMesh must exist in dscar3d.ts');
assert(dscarSrc.includes('export function setDsCarBlobInstance'), 'setDsCarBlobInstance must exist in dscar3d.ts');
assert(dscarSrc.includes('export function hideDsCarBlobInstance'), 'hideDsCarBlobInstance must exist in dscar3d.ts');
assert(dscarSrc.includes('alphaTest: 0.5'), 'billboard material must use alphaTest 0.5 (no transparent sorting bugs, like dstree/dsanimal)');
assert(dscarSrc.includes('frustumCulled = false'), 'billboard mesh must disable frustum culling (InstancedMesh boundingSphere cache bug, like dstree/dsanimal)');
assert(dscarSrc.includes('patchDsNightShader'), 'billboard material must use the dsnight patch (cars must darken at night like trees/animals)');
assert(!dscarSrc.includes('uTime'), 'car billboard must NOT sway (no uTime uniform — cars do not sway like trees/animals)');
assert(dscarSrc.includes("customProgramCacheKey = () => 'dscar-billboard-v1'"), 'car billboard must have its own program cache key (dscar-billboard-v1)');

// ---------- 3) Texture được tham chiếu + file tồn tại ----------
// 4 hướng đã duyệt (trái = lật ngang ảnh phải, xem REPORT.md).
for (const f of ['dscar-front.png', 'dscar-rear.png', 'dscar-right.png', 'dscar-left.png']) {
  assert(dscarSrc.includes(f), `dscar3d.ts must reference texture ${f}`);
  assert(existsSync(`public/textures/${f}`), `texture file public/textures/${f} must exist`);
}

// ---------- 4) Kích thước plane theo REPORT.md ----------
// Trước 1,90×1,66 / sau 1,90×1,59 / profile 4,10×1,69 (cả ăng-ten).
assert(approx(DS_CAR_SIZE.front.w, 1.9) && approx(DS_CAR_SIZE.front.h, 1.66), `front plane must be 1.90x1.66m (got ${DS_CAR_SIZE.front.w}x${DS_CAR_SIZE.front.h})`);
assert(approx(DS_CAR_SIZE.back.w, 1.9) && approx(DS_CAR_SIZE.back.h, 1.59), `back plane must be 1.90x1.59m (got ${DS_CAR_SIZE.back.w}x${DS_CAR_SIZE.back.h})`);
assert(approx(DS_CAR_SIZE.left.w, 4.1) && approx(DS_CAR_SIZE.left.h, 1.69), `left plane must be 4.10x1.69m (got ${DS_CAR_SIZE.left.w}x${DS_CAR_SIZE.left.h})`);
assert(approx(DS_CAR_SIZE.right.w, 4.1) && approx(DS_CAR_SIZE.right.h, 1.69), `right plane must be 4.10x1.69m (got ${DS_CAR_SIZE.right.w}x${DS_CAR_SIZE.right.h})`);

// ---------- 5) Chọn hướng theo góc tới camera (pure, ngưỡng ±45°) ----------
// Xe yaw 0 đầu hướng +Z; camera ở +Z → trước, −Z → sau, +X → trái,
// −X → phải (y hệt zombie 4 hướng dsZombieDirFor).
assert(typeof dsCarDirFor === 'function', 'dsCarDirFor must exist in dscar3d.ts');
assert(dsCarDirFor(0, 0, 0, 0, 1) === 'front', 'camera trước đầu xe (yaw 0, cam +Z) phải cho front');
assert(dsCarDirFor(0, 0, 0, 0, -1) === 'back', 'camera sau đuôi xe (yaw 0, cam −Z) phải cho back');
assert(dsCarDirFor(0, 0, 0, 1, 0) === 'left', 'camera bên trái xe (yaw 0, cam +X) phải cho left');
assert(dsCarDirFor(0, 0, 0, -1, 0) === 'right', 'camera bên phải xe (yaw 0, cam −X) phải cho right');
assert(dsCarDirFor(Math.PI / 2, 0, 0, 1, 0) === 'front', 'xe quay đông (yaw π/2), camera ở đông phải cho front');

// ---------- 6) Wiring: xe lái được (vehicles3d + main3d) ----------
// Xe con cờ bật thì KHÔNG build thân 3D (group trống, chỉ còn khói +
// position/rotation); xe máy/xe đạp giữ mesh 3D cũ; màu thân lưu
// v.colorHex để billboard tint (không đổi bảng màu CAR_COLORS).
assert(vehiclesSrc.includes('DSCAR_ENABLED'), 'vehicles3d.ts must gate the 3D car body on DSCAR_ENABLED');
assert(vehiclesSrc.includes("kind === 'car' && !DSCAR_ENABLED ? buildCarMesh(col)"), 'vehicles3d.ts must skip buildCarMesh for cars when DSCAR_ENABLED');
assert(vehiclesSrc.includes('colorHex'), 'vehicles3d.ts must store the body color (colorHex) for the DS billboard tint');
assert(vehiclesSrc.includes('colorHex: col'), 'vehicles3d.ts must set colorHex from the spawn color (CAR_COLORS / BIKE_COLORS / BICYCLE_COLORS)');
// main3d: 2 bộ mesh (xe lái 'dscar-*' + xe đỗ 'dscar-parked-*') + blob
// riêng + refresh mỗi frame / khi đổi quận.
assert(mainSrc.includes('DSCAR_ENABLED'), 'main3d.ts must gate the car billboards on DSCAR_ENABLED');
assert(mainSrc.includes('createDsCarMeshes'), 'main3d.ts must create the car billboard meshes via createDsCarMeshes');
assert(mainSrc.includes('refreshDsCars'), 'main3d.ts must refresh the drivable-car billboards every frame via refreshDsCars');
assert(mainSrc.includes('refreshDsParkedCars'), 'main3d.ts must refresh the parked-car billboards via refreshDsParkedCars');
assert(mainSrc.includes("'dscar-parked'"), "main3d.ts must create a separate 'dscar-parked' mesh set for parked cars");
assert(mainSrc.includes('dsCarDirFor'), 'main3d.ts must pick the car texture by camera angle via dsCarDirFor');
assert(mainSrc.includes('createDsCarBlobMesh'), 'main3d.ts must create the DS car blob-shadow meshes via createDsCarBlobMesh');

// ---------- 7) Wiring: xe đỗ (cityMesh) ----------
// Cờ bật thì xe đỗ KHÔNG nướng vào mesh batched nữa (vẽ billboard);
// cờ tắt thì giữ hộp 3D cũ; plan street.parkedCars không đổi.
assert(citySrc.includes('DSCAR_ENABLED'), 'cityMesh.ts must gate the baked parked cars on DSCAR_ENABLED');
assert(citySrc.includes('if (!DSCAR_ENABLED) for (const c of street.parkedCars)'), 'cityMesh.ts must skip the baked parked-car loop when DSCAR_ENABLED');

// ---------- 8) Autotest dscar đăng ký ----------
// (đăng ký tên trong AUTOTEST_NAMES + EXPECTED_AUTOTESTS do
// check_autotest3d.mjs pin; ở đây chỉ pin hàm test tồn tại.)
assert(autotestSrc.includes('autotestDscar'), 'autotest3d.ts must define autotestDscar');
assert(autotestSrc.includes('dscar: () => this.autotestDscar()'), 'autotest registry must map dscar to autotestDscar');
assert(autotestSrc.includes('dscar-front'), 'autotest must count the front car billboards (dscar-front)');
assert(autotestSrc.includes('dscar-parked'), 'autotest must count the parked-car billboards (dscar-parked)');
assert(autotestSrc.includes('DSCAR_ENABLED'), 'autotest3d.ts must branch on DSCAR_ENABLED (opt-out ?dscar=0 keeps the 3D cars)');

// ---------- 9) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dscar3d.mjs'), 'check_all.mjs must register check_dscar3d.mjs');

console.log(`dscar checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
