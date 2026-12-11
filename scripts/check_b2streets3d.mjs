// check_b2streets3d.mjs — PILLAR B2: đường phố / bờ hồ 3D.
// PHẦN BẤM GIỜ (đợt 3 tốc độ tách lane): chỉ planStreetDetails live +
// ngưỡng 8000ms/quận, chạy nối tiếp trong lane timing của check_all.
// Mọi assert (ngã rẽ/bó vỉa/vạch/lan can/props, cây ven hồ,
// determinism, mesh buildCity3D) ở check_b2streets_assert.mjs, chạy
// trong pool song song (plan đọc cache). Hằng số B2 pin ở đây (rẻ, ~0ms).
// MAP-AGNOSTIC: mọi ngưỡng suy từ dữ liệu map lúc chạy (số ngã rẽ,
// chu vi hồ, độ dài đường) — không hardcode số nhà/điểm tuyệt đối —
// nên check sống được qua lần regen map.
// Fail-on-old: FAILS on master 580b6ea (no planStreetDetails / ROAD_DROP).
// Run: node scripts/check_b2streets3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-b2streets3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-b2streets3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planStreetDetails !== 'function') {
  console.log('FAIL: planStreetDetails missing from src/renderer3d/cityMesh.ts (B2 streets not implemented)');
  process.exit(1);
}
const { planStreetDetails, roadSurfaceY, ROAD_DROP, CURB_H, CURB_W, ROAD_Y, ROAD_Y_OLD } = m;

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- hằng số B2 (pin đúng số liệu plan) ----------
assert(ROAD_DROP === 0.045, `ROAD_DROP must be 0.045 (got ${ROAD_DROP})`);
assert(CURB_H === 0.17, `CURB_H must be 0.17 (got ${CURB_H})`);
assert(CURB_W === 0.3, `CURB_W must be 0.3 (got ${CURB_W})`);
// So sánh float với epsilon (0.1 - 0.045 !== 0.055 đúng từng bit).
const approx = (a, b) => Math.abs(a - b) < 1e-9;
assert(approx(ROAD_Y.major, ROAD_Y_OLD.major - ROAD_DROP), `ROAD_Y.major ${ROAD_Y.major} must be old ${ROAD_Y_OLD.major} - ${ROAD_DROP}`);
assert(approx(ROAD_Y.minor, ROAD_Y_OLD.minor - ROAD_DROP), `ROAD_Y.minor ${ROAD_Y.minor} must be old ${ROAD_Y_OLD.minor} - ${ROAD_DROP}`);
assert(approx(ROAD_Y.path, ROAD_Y_OLD.path - ROAD_DROP), `ROAD_Y.path ${ROAD_Y.path} must be old ${ROAD_Y_OLD.path} - ${ROAD_DROP}`);
assert(roadSurfaceY('primary') === ROAD_Y.major, "roadSurfaceY('primary') must be ROAD_Y.major");
assert(roadSurfaceY('secondary') === ROAD_Y.major, "roadSurfaceY('secondary') must be ROAD_Y.major");
assert(roadSurfaceY('residential') === ROAD_Y.minor, "roadSurfaceY('residential') must be ROAD_Y.minor");
assert(roadSurfaceY('footway') === ROAD_Y.path, "roadSurfaceY('footway') must be ROAD_Y.path");
assert(roadSurfaceY('unknown-type') === ROAD_Y.minor, 'unknown road type must fall back to ROAD_Y.minor');

// ---------- per-zone plan timing (live, nối tiếp, ngưỡng không đổi) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const t0 = Date.now();
  const plan = planStreetDetails(map);
  const planMs = Date.now() - t0;

  // Chỉ đếm cho dòng log (không assert ở đây — assert ở file _assert).
  const byKind = (k) => plan.props.filter((p) => p.kind === k);

  // Perf: plan một quận phải nhanh. loop12-eyefix: ngân sách 5000 →
  // 8000ms — bước rà cắt bó vỉa (từng 0.25m, 2 mép) thêm việc có
  // chặn trên theo tổng độ dài đường, và planMs dao động ±2x theo
  // tải VM chia sẻ (đo 2904–6277ms cùng code qua các lần chạy).
  assert(planMs < 8000, `${zone}: planStreetDetails took ${planMs}ms (> 8000ms)`);

  console.log(`ok: ${zone} junctions=${plan.junctions.length} curbs=${plan.curbs.length} crosswalks=${plan.crosswalks.length} railings=${plan.railings.length} props=${plan.props.length} (lamp=${byKind('lamp').length} bench=${byKind('bench').length} bin=${byKind('bin').length} cabinet=${byKind('cabinet').length} barrier=${byKind('barrier').length}) planMs=${planMs}`);
}

if (failures > 0) {
  console.log(`check_b2streets3d: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_b2streets3d: PASSED (${checks} checks)`);
}
