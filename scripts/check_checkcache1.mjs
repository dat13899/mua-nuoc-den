// check_checkcache1.mjs — pin cơ chế Tầng 1 tốc độ check_all
// (run-scoped plan cache + buildCity3D nhận plans đã tính sẵn).
//
// 1. buildCity3D với plans run-cache cho cùng stats (triangles,
//    drawCallsEst) + windows/street/puddles/shopFront y hệt bản live
//    (plan lại từ đầu) — chứng minh dùng chung plans không đổi kết
//    quả build.
// 2. buildCity3D KHÔNG mutate plans của caller: trees.length của plan
//    city giữ nguyên sau khi build (trước đây build push thẳng vào
//    details.trees; giờ gộp vào mảng mới).
// 3. powerOut BYPASS plans: build có power opts + plans thường vẫn ra
//    bản blackout (lit mesh chỉ còn quầng đèn đường, 0 cửa sáng) —
//    chứng minh plans bị bỏ qua khi có power, plan tính live như cũ.
// 4. Run cache: khi chạy qua check_all (có CHECK_ALL_RUN_ID) thì 3 file
//    plan của quận phải tồn tại trong thư mục run sau khi đọc; khi chạy
//    lẻ (không env) vẫn trả plans đúng (live fallback, không ghi cache).
//
// Chỉ kiểm trên hoang-cau (quận chuẩn cho build check) để check này
// không quá chậm: live ~4s + injected ~1s + powerOut ~4s.
// Run: node scripts/check_checkcache1.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { getRunPlansForBuild, getCheckRunId } from './check-plan-cache-run.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-checkcache1-bundle.mjs');
buildSyncCached({ entryPoints: ['scripts/check-lights3d-entry.ts'], bundle: true, format: 'esm', outfile: out });
const m = await import(pathToFileURL(out).href);
const { buildCity3D, LAMP_GLOW_VERTS } = m;

const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));

// ---------- 1) injected plans == live build ----------
const live = buildCity3D(map);
const plans = getRunPlansForBuild('hoang-cau');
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

// ---------- 4) run cache file ----------
const runId = getCheckRunId();
if (runId) {
  for (const kind of ['city', 'street', 'puddles']) {
    assert(existsSync(join(tmpdir(), 'check-plan-cache-run', runId, `${kind}-hoang-cau.json`)),
      `run cache thiếu file ${kind}-hoang-cau.json (run ${runId})`);
  }
  console.log(`ok: run cache files tồn tại (run ${runId})`);
} else {
  console.log('ok: chạy lẻ (không CHECK_ALL_RUN_ID) — plans tính live, không ghi run cache');
}

// Dọn geometry (tránh giữ hàng trăm MB Float32Array).
for (const res of [live, shared, dark]) {
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

console.log(`\ncheck_checkcache1: ${checks} checks passed, ${failures} failed.`);
if (failures > 0) {
  console.log('SOME CHECKS FAILED');
  process.exit(1);
}
console.log('ALL CHECKS PASSED');
