// check_dsbicycle3d.mjs — đợt 48: xe đạp LÁI ĐƯỢC 4 HƯỚNG billboard
// kiểu Don't Starve (chung 1 hệ với xe con dscar3d.ts đợt 42 và xe
// máy dsmotorbike3d.ts đợt 43, theo mẫu zombie 4 hướng dsanimal3d.ts
// đợt 38). Xe đạp là loại xe cuối cùng trong vehicles3d.ts lên DS.
// - Art đã duyệt (user duyệt hết, xem
//   ~/workspace/pilot-previews/dsbicycle/REPORT.md): trước/sau vẽ
//   riêng, trái = lật ngang ảnh phải; thân base xám nhạt (median
//   min-channel 198) để tint instanceColor theo 5 màu xe đạp sẵn
//   có (BICYCLE_COLORS); whiteF / whiteVis / whiteT0 = 0 cả 4 file.
// - Billboard trụ như xe con (alphaTest 0.5, frustumCulled false, tint
//   đêm qua dsnight, KHÔNG sway), 4 InstancedMesh theo hướng, chọn
//   texture theo góc tới camera (dsBicycleDirFor, ngưỡng ±45°), blob
//   shadow ellipse dưới xe.
// - CHỈ thay render: xe đạp lái giữ nguyên group/vị trí/va chạm +
//   logic sim/save (xe đạp không có khói vì không có máy).
// Pure-logic self-check (node, no browser): cờ mặc định BẬT (đợt 48),
// hàm tạo tồn tại, texture được tham chiếu + file tồn tại, kích thước
// theo REPORT.md, autotest dsbicycle đăng ký.
// Run: node scripts/check_dsbicycle3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 5c434631
// (không có dsbicycle3d.ts, không có cờ ?dsbicycle).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const approx = (a, b) => Math.abs(a - b) < 0.005;

const out = join(tmpdir(), 'check-dsbicycle3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dsbicycle3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dsbicycle3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DSBICYCLE_ENABLED, DS_BICYCLE_SIZE, dsBicycleDirFor } = m;

const dsbicycleSrc = readFileSync('src/renderer3d/dsbicycle3d.ts', 'utf8');
const vehiclesSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH BẬT (opt-out ?dsbicycle=0) ----------
// Trong node (không có window) cờ false; ở trình duyệt bật trừ khi URL
// có ?dsbicycle=0 — như xe con/thú/zombie DS (mặc định bật).
assert(DSBICYCLE_ENABLED === false, 'DSBICYCLE_ENABLED must be false in node (no window; browser default is ON unless ?dsbicycle=0)');
assert(dsbicycleSrc.includes("get('dsbicycle') !== '0'"), "bicycle flag must read exactly get('dsbicycle') !== '0' (opt-out, default ON)");

// ---------- 2) Hàm tạo billboard tồn tại ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(dsbicycleSrc.includes('export function createDsBicycleMeshes'), 'createDsBicycleMeshes must exist in dsbicycle3d.ts');
assert(dsbicycleSrc.includes('export function setDsBicycleInstance'), 'setDsBicycleInstance must exist in dsbicycle3d.ts');
assert(dsbicycleSrc.includes('export function hideDsBicycleInstance'), 'hideDsBicycleInstance must exist in dsbicycle3d.ts');
assert(dsbicycleSrc.includes('export function createDsBicycleBlobMesh'), 'createDsBicycleBlobMesh must exist in dsbicycle3d.ts');
assert(dsbicycleSrc.includes('export function setDsBicycleBlobInstance'), 'setDsBicycleBlobInstance must exist in dsbicycle3d.ts');
assert(dsbicycleSrc.includes('export function hideDsBicycleBlobInstance'), 'hideDsBicycleBlobInstance must exist in dsbicycle3d.ts');
assert(dsbicycleSrc.includes('alphaTest: 0.5'), 'billboard material must use alphaTest 0.5 (no transparent sorting bugs, like dstree/dsanimal/dscar)');
assert(dsbicycleSrc.includes('frustumCulled = false'), 'billboard mesh must disable frustum culling (InstancedMesh boundingSphere cache bug, like dstree/dsanimal/dscar)');
assert(dsbicycleSrc.includes('patchDsNightShader'), 'billboard material must use the dsnight patch (bikes must darken at night like trees/animals/cars)');
assert(!dsbicycleSrc.includes('uTime'), 'bike billboard must NOT sway (no uTime uniform — bikes do not sway like trees/animals)');
assert(dsbicycleSrc.includes("customProgramCacheKey = () => 'dsbicycle-billboard-v1'"), 'bike billboard must have its own program cache key (dsbicycle-billboard-v1)');
// Prefix mesh riêng — autotest dscar đếm theo prefix 'dscar-' nên
// billboard xe đạp KHÔNG được dùng chung prefix đó.
assert(dsbicycleSrc.includes('dsbicycle-'), 'billboard mesh names must use the dsbicycle- prefix (separate from dscar-)');

// ---------- 3) Texture được tham chiếu + file tồn tại ----------
// 4 hướng đã duyệt (trái = lật ngang ảnh phải, xem REPORT.md).
for (const f of ['dsbicycle-front.png', 'dsbicycle-rear.png', 'dsbicycle-right.png', 'dsbicycle-left.png']) {
  assert(dsbicycleSrc.includes(f), `dsbicycle3d.ts must reference texture ${f}`);
  assert(existsSync(`public/textures/${f}`), `texture file public/textures/${f} must exist`);
}

// ---------- 3b) Nền sạch: whiteF / whiteVis / whiteT0 = 0/0/0 cả 4 file ----------
// Đo thật bằng scripts/ds-texture-process.py --measure (node không
// có PNG decoder nên spawn python đo, parse 3 cột whiteF/whiteVis/
// whiteT0). Đã đo 2026-12-13: 0/0/0 cả 4 file (xem REPORT.md).
//
// NGOẠI LỆ ĐÃ DUYỆT (KHÔNG assert 0, KHÔNG sửa art):
// - 4 px xám đục kề trong suốt ở mép trên tay lái profile phải
//   (min 185–198, alpha 202–213, x 373–405, y 68–73): là màu base
//   khung 198 ở đúng mép silhouette ống thép sáng, không phải quầng
//   trắng (quầng trắng phải min > 200). Không tối đi vì sẽ thành 4
//   chấm đen lạ trên mép ống. Xe máy đạt 0 vì mọi mép silhouette
//   của nó đều có nét mực đen bao; ở đây ống tay lái vẽ sáng, mép
//   ngoài không có nét đen.
// - Plane trước/sau rộng hơn thật 4–12% (trước 0,58m thay vì 0,52m;
//   sau 0,54m) — giữ cao thật 0,92m, xem REPORT.md (phương án hẹp
//   hơn thì tay lái thấp hơn mesh 8–9%, không khuyến nghị).
for (const f of ['dsbicycle-front.png', 'dsbicycle-rear.png', 'dsbicycle-right.png', 'dsbicycle-left.png']) {
  const r = spawnSync('python3', ['scripts/ds-texture-process.py', '--measure', `public/textures/${f}`], { encoding: 'utf8' });
  const line = (r.stdout ?? '').split('\n').find((l) => l.includes(f)) ?? '';
  const cols = line.trim().split(/\s+/);
  // Cột: file fringe whiteF whiteVis trAdj whiteT0.
  const whiteF = Number(cols[2]), whiteVis = Number(cols[3]), whiteT0 = Number(cols[5]);
  assert(r.status === 0 && cols.length >= 6 && whiteF === 0 && whiteVis === 0 && whiteT0 === 0,
    `${f} must measure whiteF/whiteVis/whiteT0 = 0/0/0 (got ${whiteF}/${whiteVis}/${whiteT0}; raw: ${line.trim() || r.stderr?.slice(0, 120)})`);
}

// ---------- 4) Kích thước plane theo REPORT.md ----------
// Trước 0,59×0,92 / sau 0,55×0,92 / profile 1,78×0,99.
assert(approx(DS_BICYCLE_SIZE.front.w, 0.59) && approx(DS_BICYCLE_SIZE.front.h, 0.92), `front plane must be 0.59x0.92m (got ${DS_BICYCLE_SIZE.front.w}x${DS_BICYCLE_SIZE.front.h})`);
assert(approx(DS_BICYCLE_SIZE.back.w, 0.55) && approx(DS_BICYCLE_SIZE.back.h, 0.92), `back plane must be 0.55x0.92m (got ${DS_BICYCLE_SIZE.back.w}x${DS_BICYCLE_SIZE.back.h})`);
assert(approx(DS_BICYCLE_SIZE.left.w, 1.78) && approx(DS_BICYCLE_SIZE.left.h, 0.99), `left plane must be 1.78x0.99m (got ${DS_BICYCLE_SIZE.left.w}x${DS_BICYCLE_SIZE.left.h})`);
assert(approx(DS_BICYCLE_SIZE.right.w, 1.78) && approx(DS_BICYCLE_SIZE.right.h, 0.99), `right plane must be 1.78x0.99m (got ${DS_BICYCLE_SIZE.right.w}x${DS_BICYCLE_SIZE.right.h})`);

// ---------- 5) Chọn hướng theo góc tới camera (pure, ngưỡng ±45°) ----------
// Xe yaw 0 đầu hướng +Z; camera ở +Z → trước, −Z → sau, +X → trái,
// −X → phải (y hệt zombie 4 hướng dsZombieDirFor).
assert(typeof dsBicycleDirFor === 'function', 'dsBicycleDirFor must exist in dsbicycle3d.ts');
assert(dsBicycleDirFor(0, 0, 0, 0, 1) === 'front', 'camera trước đầu xe (yaw 0, cam +Z) phải cho front');
assert(dsBicycleDirFor(0, 0, 0, 0, -1) === 'back', 'camera sau đuôi xe (yaw 0, cam −Z) phải cho back');
assert(dsBicycleDirFor(0, 0, 0, 1, 0) === 'left', 'camera bên trái xe (yaw 0, cam +X) phải cho left');
assert(dsBicycleDirFor(0, 0, 0, -1, 0) === 'right', 'camera bên phải xe (yaw 0, cam −X) phải cho right');
assert(dsBicycleDirFor(Math.PI / 2, 0, 0, 1, 0) === 'front', 'xe quay đông (yaw π/2), camera ở đông phải cho front');

// ---------- 6) Wiring: xe đạp lái được (vehicles3d + main3d) ----------
// Xe đạp cờ bật thì KHÔNG build khung/yên/tay lái/bánh/giỏ 3D (group
// trống, chỉ còn position/rotation); màu thân lưu v.colorHex để
// billboard tint (không đổi bảng màu BICYCLE_COLORS).
assert(vehiclesSrc.includes('DSBICYCLE_ENABLED'), 'vehicles3d.ts must gate the 3D bicycle body on DSBICYCLE_ENABLED');
assert(vehiclesSrc.includes("(DSBICYCLE_ENABLED ? new THREE.Group() : buildBicycleMesh(col))"), 'vehicles3d.ts must skip buildBicycleMesh when DSBICYCLE_ENABLED');
// main3d: 1 bộ mesh xe đạp lái được 'dsbicycle-*' + blob riêng +
// refresh mỗi frame.
assert(mainSrc.includes('DS_BICYCLE_MAX = 40'), 'main3d.ts must set DS_BICYCLE_MAX = 40 (covers all 35 vehicle slots, like DS_TRUCK_MAX = 40)');
assert(mainSrc.includes('DSBICYCLE_ENABLED'), 'main3d.ts must gate the bicycle billboards on DSBICYCLE_ENABLED');
assert(mainSrc.includes('createDsBicycleMeshes'), 'main3d.ts must create the bicycle billboard meshes via createDsBicycleMeshes');
assert(mainSrc.includes('refreshDsBicycles'), 'main3d.ts must refresh the drivable-bicycle billboards every frame via refreshDsBicycles');
assert(mainSrc.includes("'dsbicycle'"), "main3d.ts must create the bicycle mesh set with prefix 'dsbicycle'");
assert(mainSrc.includes('dsBicycleDirFor'), 'main3d.ts must pick the bicycle texture by camera angle via dsBicycleDirFor');
assert(mainSrc.includes('createDsBicycleBlobMesh'), 'main3d.ts must create the DS bicycle blob-shadow mesh via createDsBicycleBlobMesh');
assert(mainSrc.includes('0.30, 0.89'), 'main3d.ts must size the bicycle blob 0.30x0.89m (bike 0.59m wide x 1.78m long)');

// ---------- 7) Autotest dsbicycle đăng ký ----------
// (đăng ký tên trong AUTOTEST_NAMES + EXPECTED_AUTOTESTS do
// check_autotest3d.mjs pin; ở đây chỉ pin hàm test tồn tại.)
assert(autotestSrc.includes('autotestDsbicycle'), 'autotest3d.ts must define autotestDsbicycle');
assert(autotestSrc.includes('dsbicycle: () => this.autotestDsbicycle()'), 'autotest registry must map dsbicycle to autotestDsbicycle');
assert(autotestSrc.includes('dsbicycle-front'), 'autotest must count the front bicycle billboards (dsbicycle-front)');
assert(autotestSrc.includes('DSBICYCLE_ENABLED'), 'autotest3d.ts must branch on DSBICYCLE_ENABLED (opt-out ?dsbicycle=0 keeps the 3D bikes)');

// ---------- 8) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dsbicycle3d.mjs'), 'check_all.mjs must register check_dsbicycle3d.mjs');

console.log(`dsbicycle checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
