// check_checkcache2.mjs — pin cơ chế Tầng 2 tốc độ check_all
// (plan cache BỀN qua lần chạy + buildCity3D nhận plans đã tính sẵn).
//
// 1. buildCity3D với plans từ cache bền cho cùng stats (triangles,
//    drawCallsEst) + windows/street/puddles/shopFront y hệt bản live
//    (plan lại từ đầu) — chứng minh dùng chung plans không đổi kết
//    quả build.
// 2. buildCity3D KHÔNG mutate plans của caller: trees.length của plan
//    city giữ nguyên sau khi build (trước đây build push thẳng vào
//    details.trees; giờ gộp vào mảng mới).
// 3. powerOut BYPASS plans: build có power opts + plans thường vẫn ra
//    bản blackout (lit mesh chỉ còn quầng đèn đường, 0 cửa sáng) —
//    chứng minh plans bị bỏ qua khi có power, plan tính live như cũ.
// 4. Cache BỀN qua lần chạy: sau khi đọc plans, 3 file plan của
//    hoang-cau phải tồn tại trong thư mục cache bền
//    (~/.cache/mua-nuoc-den-check/plan-cache/<key>/); đọc lần 2 trả
//    nội dung y hệt (hit path, không tính lại).
// 5. Miss -> rebuild đúng: xóa 1 file plan khỏi cache bền, đọc lại
//    phải ra nội dung y hệt cũ + file tồn tại trở lại (self-healing).
//    (Xóa file cache chung là an toàn: check khác đọc trúng lúc thiếu
//    file sẽ đi đường miss và tính lại — chỉ chậm hơn, không sai.)
//
// Key nhạy với map + code builder được kiểm bằng negative test ngoài
// (scratch worktree: đổi cityMesh.ts / đổi map -> key đổi -> miss —
// xem báo cáo tầng 2); trong check này không chạm file tracked.
//
// Chỉ kiểm trên hoang-cau (quận chuẩn cho build check) để check này
// không quá chậm: live ~4,6s + injected ~1,2s + powerOut ~4,6s +
// rebuild 1 file ~2,6s.
// Run: node scripts/check_checkcache2.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { getCachedPlan, getPlansForBuild, getPlanCacheKey } from './check-plan-cache.mjs';
import { getCheckCacheRoot } from './check-cache-dir.mjs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-checkcache2-bundle.mjs');
buildSyncCached({ entryPoints: ['scripts/check-lights3d-entry.ts'], bundle: true, format: 'esm', outfile: out });
const m = await import(pathToFileURL(out).href);
const { buildCity3D, LAMP_GLOW_VERTS } = m;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

// ---------- 1) injected plans == live build ----------
const live = buildCity3D(map);
const plans = getPlansForBuild('hoang-cau');
const treesBefore = plans.city.trees.length;
const shared = buildCity3D(map, undefined, plans);
assert(shared.stats.triangles === live.stats.triangles,
  `injected build triangles ${shared.stats.triangles} != live ${live.stats.triangles}`);
assert(shared.stats.drawCallsEst === live.stats.drawCallsEst,
  `injected build drawCallsEst ${shared.stats.drawCallsEst} != live ${live.stats.drawCallsEst}`);
assert(shared.windows.length === live.windows.length,
  `injected build windows ${shared.windows.length} != live ${live.windows.length}`);
assert(shared.street.curbs.length === live.street.curbs.length,
  `injected build curbs ${shared.street.curbs.length} != live ${live.street.curbs.length}`);
assert(shared.puddles.length === live.puddles.length,
  `injected build puddles ${shared.puddles.length} != live ${live.puddles.length}`);
assert(JSON.stringify(shared.shopFront) === JSON.stringify(live.shopFront),
  `injected build shopFront ${JSON.stringify(shared.shopFront)} != live ${JSON.stringify(live.shopFront)}`);
console.log(`ok: injected == live (tris=${live.stats.triangles} calls=${live.stats.drawCallsEst} windows=${live.windows.length})`);

// ---------- 2) build không mutate plans của caller ----------
assert(plans.city.trees.length === treesBefore,
  `buildCity3D mutate plans.city.trees: ${treesBefore} -> ${plans.city.trees.length}`);
assert(shared.trees.length === live.trees.length,
  `injected build trees ${shared.trees.length} != live ${live.trees.length}`);
console.log(`ok: plans không bị mutate (city trees=${treesBefore}, build trees=${shared.trees.length})`);

// ---------- 3) powerOut bypass plans ----------
const dark = buildCity3D(map, { powerOut: true }, plans);
const lamps = plans.street.props.filter((p) => p.kind === 'lamp').length;
let litMesh = null;
dark.group.traverse((o) => { if (o.isMesh && o.name === 'lit-windows') litMesh = o; });
assert(!!litMesh, 'powerOut build: no lit-windows mesh found');
if (litMesh) {
  assert(litMesh.geometry.attributes.position.count === lamps * LAMP_GLOW_VERTS,
    `powerOut + injected plans: lit mesh ${litMesh.geometry.attributes.position.count} verts != lamps-only ${lamps * LAMP_GLOW_VERTS} (plans phải bị bỏ qua khi có power)`);
}
console.log(`ok: powerOut bypass plans (lit mesh lamps-only ${lamps * LAMP_GLOW_VERTS} verts)`);

// ---------- 4) cache bền: file tồn tại + đọc lần 2 y hệt ----------
const root = getCheckCacheRoot();
if (process.env.CHECK_CACHE_DIR) {
  assert(root === process.env.CHECK_CACHE_DIR, `cache root ${root} != CHECK_CACHE_DIR ${process.env.CHECK_CACHE_DIR}`);
} else {
  try {
    assert(root.startsWith(homedir()),
      `cache root phải bền (dưới $HOME), không phải /tmp — đang là ${root}`);
  } catch (e) {
    if (e.message.startsWith('cache root')) throw e;
    console.log('ok: bỏ qua assert vị trí root (không đọc được homedir)');
  }
}
const key = getPlanCacheKey();
const cacheDir = join(root, 'plan-cache', key);
for (const kind of ['city', 'street', 'puddles']) {
  assert(existsSync(join(cacheDir, `${kind}-hoang-cau.json`)),
    `cache bền thiếu file ${kind}-hoang-cau.json (key ${key}, dir ${cacheDir})`);
}
const plans2 = getPlansForBuild('hoang-cau');
assert(JSON.stringify(plans2) === JSON.stringify(plans),
  'đọc plans lần 2 khác lần 1 (hit path phải trả y hệt)');
console.log(`ok: cache bền hit (root=${root}, key=${key})`);

// ---------- 5) miss -> rebuild đúng ----------
const streetFile = join(cacheDir, 'street-hoang-cau.json');
const streetBefore = JSON.stringify(getCachedPlan('street', 'hoang-cau'));
rmSync(streetFile, { force: true });
assert(!existsSync(streetFile), 'không xóa được file cache để test miss');
const streetAfter = getCachedPlan('street', 'hoang-cau');
assert(JSON.stringify(streetAfter) === streetBefore,
  'rebuild sau khi xóa file cho nội dung khác trước (cache miss phải tính lại đúng)');
assert(existsSync(streetFile), 'file cache không tồn tại trở lại sau rebuild');
console.log('ok: miss -> rebuild đúng (xóa file street-hoang-cau, đọc lại y hệt)');

// Dọn geometry (tránh giữ hàng trăm MB Float32Array).
for (const res of [live, shared, dark]) {
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

console.log(`\ncheck_checkcache2: ${checks} checks passed, ${failures} failed.`);
if (failures > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
