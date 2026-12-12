// check_dsmotorbike3d.mjs — đợt 43: xe máy LÁI ĐƯỢC 4 HƯỚNG billboard
// kiểu Don't Starve (chung 1 hệ với xe con dscar3d.ts đợt 42, theo
// mẫu zombie 4 hướng dsanimal3d.ts đợt 38). Xe máy đỗ trang trí KHÔNG
// vào hệ này (bake trong cityMesh.ts, đợt khác).
// - Art đã duyệt (user duyệt hết 06:17 2026-12-13, xem
//   ~/workspace/pilot-previews/dsmotorbike/REPORT.md): trước/sau/phải
//   vẽ riêng, trái = lật ngang ảnh phải; thân base trắng/xám nhạt
//   (median min-channel 198) để tint instanceColor theo 5 màu xe máy
//   sẵn có; whiteF / whiteVis / whiteT0 = 0 cả 4 file.
// - Billboard trụ như xe con (alphaTest 0.5, frustumCulled false, tint
//   đêm qua dsnight, KHÔNG sway), 4 InstancedMesh theo hướng, chọn
//   texture theo góc tới camera (dsMotorbikeDirFor, ngưỡng ±45°), blob
//   shadow ellipse dưới xe.
// - CHỈ thay render: xe máy lái giữ nguyên group/khói/vị trí/va chạm +
//   logic sim/save; xe đạp giữ mesh 3D cũ.
// Pure-logic self-check (node, no browser): cờ mặc định BẬT (đợt 43),
// hàm tạo tồn tại, texture được tham chiếu + file tồn tại, kích thước
// theo REPORT.md, autotest dsmotorbike đăng ký.
// Run: node scripts/check_dsmotorbike3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master a9c50265
// (không có dsmotorbike3d.ts, không có cờ ?dsmotorbike).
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

const out = join(tmpdir(), 'check-dsmotorbike3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dsmotorbike3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dsmotorbike3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DSMOTORBIKE_ENABLED, DS_MOTORBIKE_SIZE, dsMotorbikeDirFor } = m;

const dsmotorbikeSrc = readFileSync('src/renderer3d/dsmotorbike3d.ts', 'utf8');
const vehiclesSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH BẬT (opt-out ?dsmotorbike=0) ----------
// Trong node (không có window) cờ false; ở trình duyệt bật trừ khi URL
// có ?dsmotorbike=0 — như xe con/thú/zombie DS (mặc định bật).
assert(DSMOTORBIKE_ENABLED === false, 'DSMOTORBIKE_ENABLED must be false in node (no window; browser default is ON unless ?dsmotorbike=0)');
assert(dsmotorbikeSrc.includes("get('dsmotorbike') !== '0'"), "motorbike flag must read exactly get('dsmotorbike') !== '0' (opt-out, default ON)");

// ---------- 2) Hàm tạo billboard tồn tại ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(dsmotorbikeSrc.includes('export function createDsMotorbikeMeshes'), 'createDsMotorbikeMeshes must exist in dsmotorbike3d.ts');
assert(dsmotorbikeSrc.includes('export function setDsMotorbikeInstance'), 'setDsMotorbikeInstance must exist in dsmotorbike3d.ts');
assert(dsmotorbikeSrc.includes('export function hideDsMotorbikeInstance'), 'hideDsMotorbikeInstance must exist in dsmotorbike3d.ts');
assert(dsmotorbikeSrc.includes('export function createDsMotorbikeBlobMesh'), 'createDsMotorbikeBlobMesh must exist in dsmotorbike3d.ts');
assert(dsmotorbikeSrc.includes('export function setDsMotorbikeBlobInstance'), 'setDsMotorbikeBlobInstance must exist in dsmotorbike3d.ts');
assert(dsmotorbikeSrc.includes('export function hideDsMotorbikeBlobInstance'), 'hideDsMotorbikeBlobInstance must exist in dsmotorbike3d.ts');
assert(dsmotorbikeSrc.includes('alphaTest: 0.5'), 'billboard material must use alphaTest 0.5 (no transparent sorting bugs, like dstree/dsanimal/dscar)');
assert(dsmotorbikeSrc.includes('frustumCulled = false'), 'billboard mesh must disable frustum culling (InstancedMesh boundingSphere cache bug, like dstree/dsanimal/dscar)');
assert(dsmotorbikeSrc.includes('patchDsNightShader'), 'billboard material must use the dsnight patch (bikes must darken at night like trees/animals/cars)');
assert(!dsmotorbikeSrc.includes('uTime'), 'bike billboard must NOT sway (no uTime uniform — bikes do not sway like trees/animals)');
assert(dsmotorbikeSrc.includes("customProgramCacheKey = () => 'dsmotorbike-billboard-v1'"), 'bike billboard must have its own program cache key (dsmotorbike-billboard-v1)');
// Prefix mesh riêng — autotest dscar đếm theo prefix 'dscar-' nên
// billboard xe máy KHÔNG được dùng chung prefix đó.
assert(dsmotorbikeSrc.includes('dsmotorbike-'), 'billboard mesh names must use the dsmotorbike- prefix (separate from dscar-)');

// ---------- 3) Texture được tham chiếu + file tồn tại ----------
// 4 hướng đã duyệt (trái = lật ngang ảnh phải, xem REPORT.md).
for (const f of ['dsmotorbike-front.png', 'dsmotorbike-rear.png', 'dsmotorbike-right.png', 'dsmotorbike-left.png']) {
  assert(dsmotorbikeSrc.includes(f), `dsmotorbike3d.ts must reference texture ${f}`);
  assert(existsSync(`public/textures/${f}`), `texture file public/textures/${f} must exist`);
}

// ---------- 4) Kích thước plane theo REPORT.md ----------
// Trước 0,69×1,27 / sau 0,69×1,24 / profile 1,91×1,28.
assert(approx(DS_MOTORBIKE_SIZE.front.w, 0.69) && approx(DS_MOTORBIKE_SIZE.front.h, 1.27), `front plane must be 0.69x1.27m (got ${DS_MOTORBIKE_SIZE.front.w}x${DS_MOTORBIKE_SIZE.front.h})`);
assert(approx(DS_MOTORBIKE_SIZE.back.w, 0.69) && approx(DS_MOTORBIKE_SIZE.back.h, 1.24), `back plane must be 0.69x1.24m (got ${DS_MOTORBIKE_SIZE.back.w}x${DS_MOTORBIKE_SIZE.back.h})`);
assert(approx(DS_MOTORBIKE_SIZE.left.w, 1.91) && approx(DS_MOTORBIKE_SIZE.left.h, 1.28), `left plane must be 1.91x1.28m (got ${DS_MOTORBIKE_SIZE.left.w}x${DS_MOTORBIKE_SIZE.left.h})`);
assert(approx(DS_MOTORBIKE_SIZE.right.w, 1.91) && approx(DS_MOTORBIKE_SIZE.right.h, 1.28), `right plane must be 1.91x1.28m (got ${DS_MOTORBIKE_SIZE.right.w}x${DS_MOTORBIKE_SIZE.right.h})`);

// ---------- 5) Chọn hướng theo góc tới camera (pure, ngưỡng ±45°) ----------
// Xe yaw 0 đầu hướng +Z; camera ở +Z → trước, −Z → sau, +X → trái,
// −X → phải (y hệt zombie 4 hướng dsZombieDirFor).
assert(typeof dsMotorbikeDirFor === 'function', 'dsMotorbikeDirFor must exist in dsmotorbike3d.ts');
assert(dsMotorbikeDirFor(0, 0, 0, 0, 1) === 'front', 'camera trước đầu xe (yaw 0, cam +Z) phải cho front');
assert(dsMotorbikeDirFor(0, 0, 0, 0, -1) === 'back', 'camera sau đuôi xe (yaw 0, cam −Z) phải cho back');
assert(dsMotorbikeDirFor(0, 0, 0, 1, 0) === 'left', 'camera bên trái xe (yaw 0, cam +X) phải cho left');
assert(dsMotorbikeDirFor(0, 0, 0, -1, 0) === 'right', 'camera bên phải xe (yaw 0, cam −X) phải cho right');
assert(dsMotorbikeDirFor(Math.PI / 2, 0, 0, 1, 0) === 'front', 'xe quay đông (yaw π/2), camera ở đông phải cho front');

// ---------- 6) Wiring: xe máy lái được (vehicles3d + main3d) ----------
// Xe máy cờ bật thì KHÔNG build khung/yên/tay lái/bánh 3D (group trống,
// chỉ còn khói + position/rotation); xe đạp giữ mesh 3D cũ; màu thân
// lưu v.colorHex để billboard tint (không đổi bảng màu BIKE_COLORS).
assert(vehiclesSrc.includes('DSMOTORBIKE_ENABLED'), 'vehicles3d.ts must gate the 3D motorbike body on DSMOTORBIKE_ENABLED');
assert(vehiclesSrc.includes("(DSMOTORBIKE_ENABLED ? new THREE.Group() : buildMotorbikeMesh(col))"), 'vehicles3d.ts must skip buildMotorbikeMesh when DSMOTORBIKE_ENABLED');
// main3d: 1 bộ mesh xe máy lái được 'dsmotorbike-*' + blob riêng +
// refresh mỗi frame.
assert(mainSrc.includes('DSMOTORBIKE_ENABLED'), 'main3d.ts must gate the motorbike billboards on DSMOTORBIKE_ENABLED');
assert(mainSrc.includes('createDsMotorbikeMeshes'), 'main3d.ts must create the motorbike billboard meshes via createDsMotorbikeMeshes');
assert(mainSrc.includes('refreshDsMotorbikes'), 'main3d.ts must refresh the drivable-motorbike billboards every frame via refreshDsMotorbikes');
assert(mainSrc.includes("'dsmotorbike'"), "main3d.ts must create the motorbike mesh set with prefix 'dsmotorbike'");
assert(mainSrc.includes('dsMotorbikeDirFor'), 'main3d.ts must pick the motorbike texture by camera angle via dsMotorbikeDirFor');
assert(mainSrc.includes('createDsMotorbikeBlobMesh'), 'main3d.ts must create the DS motorbike blob-shadow mesh via createDsMotorbikeBlobMesh');
assert(mainSrc.includes('0.35, 0.95'), 'main3d.ts must size the motorbike blob 0.35x0.95m (bike 0.69m wide x 1.91m long)');

// ---------- 7) Autotest dsmotorbike đăng ký ----------
// (đăng ký tên trong AUTOTEST_NAMES + EXPECTED_AUTOTESTS do
// check_autotest3d.mjs pin; ở đây chỉ pin hàm test tồn tại.)
assert(autotestSrc.includes('autotestDsmotorbike'), 'autotest3d.ts must define autotestDsmotorbike');
assert(autotestSrc.includes('dsmotorbike: () => this.autotestDsmotorbike()'), 'autotest registry must map dsmotorbike to autotestDsmotorbike');
assert(autotestSrc.includes('dsmotorbike-front'), 'autotest must count the front motorbike billboards (dsmotorbike-front)');
assert(autotestSrc.includes('DSMOTORBIKE_ENABLED'), 'autotest3d.ts must branch on DSMOTORBIKE_ENABLED (opt-out ?dsmotorbike=0 keeps the 3D bikes)');

// ---------- 8) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dsmotorbike3d.mjs'), 'check_all.mjs must register check_dsmotorbike3d.mjs');

console.log(`dsmotorbike checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
