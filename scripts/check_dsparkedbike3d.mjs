// check_dsparkedbike3d.mjs — xe máy ĐỖ trang trí 4 HƯỚNG billboard
// kiểu Don't Starve (dùng lại art + hệ dsmotorbike3d.ts đợt 43, KHÔNG
// file mới, KHÔNG art mới, KHÔNG động xe máy lái được).
// - Art đã duyệt đợt 43 (~/workspace/pilot-previews/dsmotorbike/
//   REPORT.md): trước/sau/phải vẽ riêng, trái = lật ngang ảnh phải;
//   thân base trắng/xám nhạt (median min-channel 198) để tint
//   instanceColor theo bảng màu XE ĐỖ (MOTORBIKE_COLORS của
//   shopsigns3d.ts — KHÁC BIKE_COLORS của xe lái được, giữ nguyên).
// - Billboard trụ như xe lái (alphaTest 0.5, frustumCulled false, tint
//   đêm qua dsnight, KHÔNG sway), 4 InstancedMesh theo hướng, chọn
//   texture theo góc tới camera (dsMotorbikeDirFor, ngưỡng ±45°),
//   slot = index trong shopFront.motorbikes, cap SHOP_MOTORBIKE_MAX
//   = 300/quận. KHÔNG blob shadow riêng (+4 draw call đúng, không
//   +5 — xe đỗ bake cũ cũng không có blob, plane gốc đã chạm đất).
// - Cờ chung ?dsmotorbike=0 (DSMOTORBIKE_ENABLED): cờ tắt thì
//   cityMesh.ts bake lại xe đỗ 3D cũ như trước, main3d không tạo
//   billboard đỗ. Giữ nguyên vị trí/số lượng/màu xe đỗ (cùng
//   shopFront.motorbikes, cùng tọa độ/yaw/màu), không tương tác.
// Pure-logic self-check (node, no browser).
// Run: node scripts/check_dsparkedbike3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master aeb11d39
// (không có dsparkedbike, xe đỗ vẫn bake trong cityMesh.ts).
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

const out = join(tmpdir(), 'check-dsparkedbike3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dsparkedbike3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dsmotorbike3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DSMOTORBIKE_ENABLED, DS_MOTORBIKE_SIZE, dsMotorbikeDirFor } = m;

const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Dùng lại hệ xe máy lái được (không file mới) ----------
assert(DSMOTORBIKE_ENABLED === false, 'DSMOTORBIKE_ENABLED must be false in node (no window; browser default is ON unless ?dsmotorbike=0)');
assert(dsMotorbikeDirFor(0, 0, 0, 0, 1) === 'front', 'dsMotorbikeDirFor(0, 0, 0, 0, 1) must be front (camera +Z sees the front)');
assert(DS_MOTORBIKE_SIZE.right.w === 1.91 && DS_MOTORBIKE_SIZE.right.h === 1.28, 'parked-bike profile plane must be 1.91x1.28m (same art as drivable bikes)');
assert(DS_MOTORBIKE_SIZE.front.w === 0.69 && DS_MOTORBIKE_SIZE.front.h === 1.27, 'parked-bike front plane must be 0.69x1.27m (same art as drivable bikes)');
for (const f of ['dsmotorbike-front.png', 'dsmotorbike-rear.png', 'dsmotorbike-right.png', 'dsmotorbike-left.png']) {
  assert(existsSync(`public/textures/${f}`), `texture file public/textures/${f} must exist (art đợt 43, không vẽ mới)`);
}

// ---------- 2) main3d: 1 bộ mesh đỗ 'dsparkedbike-*' + refresh ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(mainSrc.includes("createDsMotorbikeMeshes(SHOP_MOTORBIKE_MAX, 'dsparkedbike')"), "main3d.ts must create the parked-bike billboards via createDsMotorbikeMeshes(SHOP_MOTORBIKE_MAX, 'dsparkedbike')");
assert(mainSrc.includes('refreshDsParkedBikes'), 'main3d.ts must refresh the parked-bike billboards via refreshDsParkedBikes');
assert(mainSrc.includes('refreshDsParkedBikes(true)'), 'main3d.ts must write all parked-bike billboards once on zone load (refreshDsParkedBikes(true))');
assert(mainSrc.includes('refreshDsParkedBikes(false)'), 'main3d.ts must refresh near parked-bike billboards every frame (refreshDsParkedBikes(false))');
assert(mainSrc.includes('shopFrontProps.motorbikes'), 'main3d.ts must read parked bikes from cityResult.shopFrontProps.motorbikes (same plan, same positions/count/colors)');
assert(mainSrc.includes('bk.color'), 'main3d.ts must tint parked bikes with bk.color (bảng màu xe đỗ MOTORBIKE_COLORS, không đổi sang BIKE_COLORS)');
assert(mainSrc.includes('dsMotorbikeDirFor(yaw, bk.x, bk.z, cam.x, cam.z)'), 'main3d.ts must pick the parked-bike texture by camera angle via dsMotorbikeDirFor');
assert(!mainSrc.includes('dsparkedbike-blob'), 'parked bikes must NOT have a blob-shadow mesh (+4 draw calls total, not +5 — baked bikes had no blob either)');

// ---------- 3) cityMesh: cờ bật thì KHÔNG bake xe đỗ 3D nữa ----------
assert(citySrc.includes('DSMOTORBIKE_ENABLED'), 'cityMesh.ts must gate the baked parked motorbikes on DSMOTORBIKE_ENABLED (like DSCAR_ENABLED for parked cars)');
assert(citySrc.includes('if (!DSMOTORBIKE_ENABLED) for (const bk of shopFront.motorbikes)'), 'cityMesh.ts must skip baking parked motorbikes when the DS flag is on (billboard replaces them, no double draw)');

// ---------- 4) Autotest dsparkedbike đăng ký ----------
assert(autotestSrc.includes('autotestDsparkedbike'), 'autotest3d.ts must define autotestDsparkedbike');
assert(autotestSrc.includes('dsparkedbike: () => this.autotestDsparkedbike()'), 'autotest registry must map dsparkedbike to autotestDsparkedbike');
assert(autotestSrc.includes('dsparkedbike-front'), 'autotest must count the front parked-bike billboards (dsparkedbike-front)');
assert(autotestSrc.includes("'dsparkedbike'"), "AUTOTEST_NAMES must list 'dsparkedbike'");

// ---------- 5) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dsparkedbike3d.mjs'), 'check_all.mjs must register check_dsparkedbike3d.mjs');

console.log(`dsparkedbike checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
