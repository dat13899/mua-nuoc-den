// check_3d_city.mjs — 3D city beauty: PHẦN BẤM GIỜ của planCityDetails
// (đợt 3 tốc độ tách lane): chỉ plan live + ngưỡng 3000ms/quận, chạy
// nối tiếp trong lane timing của check_all. Mọi assert (cửa sổ/cửa/
// cây/mái, determinism, mesh buildCity3D, power) ở
// check_3d_city_assert.mjs, chạy trong pool song song (plan đọc cache).
// MAP-AGNOSTIC: mọi ngưỡng suy từ dữ liệu map lúc chạy.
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

const out = join(tmpdir(), 'check-3d-city-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-3d-city-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planCityDetails !== 'function') {
  console.log('FAIL: planCityDetails missing from src/renderer3d/cityMesh.ts (3D city beauty not implemented)');
  process.exit(1);
}
const { planCityDetails, cityScatterTarget } = m;

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- per-zone plan timing (live, nối tiếp, ngưỡng không đổi) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const t0 = Date.now();
  const plan = planCityDetails(map);
  const planMs = Date.now() - t0;

  // Chỉ đếm cho dòng log (không assert ở đây — assert ở file _assert).
  const target = cityScatterTarget(map);
  const scatter = plan.trees.filter((t) => t.source === 'scatter');
  const park = plan.trees.filter((t) => t.source === 'park');

  // Perf: planning one zone must stay interactive-ish.
  assert(planMs < 3000, `${zone}: planCityDetails took ${planMs}ms (> 3000ms)`);

  console.log(`ok: ${zone} windows=${plan.windows.length} doors=${plan.doors.length} trees=${plan.trees.length} (park=${park.length} scatter=${scatter.length} target=${target}) planMs=${planMs}`);
}

if (failures > 0) {
  console.log(`check_3d_city: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_3d_city: PASSED (${checks} checks)`);
}
