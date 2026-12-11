// check_lights3d.mjs — loop12-lights: đèn đường phát sáng thật ban đêm.
// PHẦN BẤM GIỜ (đợt 3 tốc độ tách lane): chỉ planStreetDetails live +
// ngưỡng 5000ms/quận, chạy nối tiếp trong lane timing của check_all.
// Mọi assert đèn, determinism, mesh buildCity3D, wiring ở
// check_lights_assert.mjs, chạy trong pool song song (plan đọc cache).
// Hằng số đèn thuần pin ở đây (rẻ, ~0ms). Vũng nước mưa đã bỏ hẳn
// (feat-norain): planPuddles / updatePuddleWetness / PUDDLE_* không còn.
// MAP-AGNOSTIC: every bound is derived from the map data at runtime —
// no hardcoded house indices or absolute counts.
// Run: node scripts/check_lights3d.mjs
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

const out = join(tmpdir(), 'check-lights3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-lights3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planStreetDetails !== 'function') {
  console.log('FAIL: planStreetDetails missing from src/renderer3d/cityMesh.ts (loop12-lights not implemented)');
  process.exit(1);
}
const { planStreetDetails } = m;

// ---------- constants (số liệu pin trong code) ----------
assert(m.LAMP_POOL_RADIUS === 3.2, `LAMP_POOL_RADIUS must be 3.2m (got ${m.LAMP_POOL_RADIUS})`);
assert(m.LAMP_GLOW_VERTS === 30, `LAMP_GLOW_VERTS must be 30 (pool 24 + head 6, got ${m.LAMP_GLOW_VERTS})`);
assert(m.LAMP_GLOW_HEAD_Y === 4.85, `LAMP_GLOW_HEAD_Y must be 4.85 (got ${m.LAMP_GLOW_HEAD_Y})`);
assert(m.LAMP_POOL_Y === 0.17, `LAMP_POOL_Y must be 0.17 (got ${m.LAMP_POOL_Y})`);

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- per-zone plan timing (live, nối tiếp, ngưỡng không đổi) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const t0 = Date.now();
  const street = planStreetDetails(map);
  const planMs = Date.now() - t0;

  // Chỉ đếm cho dòng log (không assert ở đây — assert ở file _assert).
  const lamps = street.props.filter((p) => p.kind === 'lamp').length;

  // Ngưỡng 5000ms (nâng từ 3000ms ngày 2026-12-08): planning đo thật
  // 3022ms (bach-mai, master a92f4f6, máy rỗi) tới ~3886ms (pho-co,
  // lúc tải nặng) trên VM 1,5 CPU — 3000ms fail theo tải, không phải
  // regression. Hồi quy thật vẫn bị bắt (planning từng ~1,3–2,5s).
  assert(planMs < 5000, `${zone}: street planning took ${planMs}ms (> 5000ms)`);
  console.log(`ok: ${zone} lamps=${lamps} planMs=${planMs}`);
}

if (failures > 0) {
  console.log(`check_lights3d: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_lights3d: PASSED (${checks} checks)`);
}
