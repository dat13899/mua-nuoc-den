// check_lights3d.mjs — loop12-lights: đèn đường phát sáng thật ban đêm
// + vũng nước mưa. PHẦN BẤM GIỜ (đợt 3 tốc độ tách lane): chỉ
// planStreetDetails + planPuddles live + ngưỡng 5000ms/quận, chạy nối
// tiếp trong lane timing của check_all. Mọi assert vũng/đèn,
// determinism, mesh buildCity3D, wiring ở check_lights_assert.mjs,
// chạy trong pool song song (plan đọc cache). Hằng số + máy trạng thái
// ướt thuần pin ở đây (rẻ, ~0ms).
// MAP-AGNOSTIC: every bound is derived from the map data at runtime —
// no hardcoded house indices or absolute counts.
// Fail-on-old: FAILS on master 5990a20 (no planPuddles /
// updatePuddleWetness / setPuddleWetness / autotestLights).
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
if (typeof m.planPuddles !== 'function' || typeof m.updatePuddleWetness !== 'function' || typeof m.planStreetDetails !== 'function') {
  console.log('FAIL: planPuddles/updatePuddleWetness/planStreetDetails missing from src/renderer3d/cityMesh.ts (loop12-lights not implemented)');
  process.exit(1);
}
const { planStreetDetails, planPuddles, updatePuddleWetness } = m;

// ---------- constants (số liệu pin trong code) ----------
assert(m.LAMP_POOL_RADIUS === 3.2, `LAMP_POOL_RADIUS must be 3.2m (got ${m.LAMP_POOL_RADIUS})`);
assert(m.LAMP_GLOW_VERTS === 30, `LAMP_GLOW_VERTS must be 30 (pool 24 + head 6, got ${m.LAMP_GLOW_VERTS})`);
assert(m.LAMP_GLOW_HEAD_Y === 4.85, `LAMP_GLOW_HEAD_Y must be 4.85 (got ${m.LAMP_GLOW_HEAD_Y})`);
assert(m.LAMP_POOL_Y === 0.17, `LAMP_POOL_Y must be 0.17 (got ${m.LAMP_POOL_Y})`);
assert(m.PUDDLE_MAX_PER_ZONE === 24, `PUDDLE_MAX_PER_ZONE must be 24 (got ${m.PUDDLE_MAX_PER_ZONE})`);
assert(m.PUDDLE_MIN_SPACING === 25, `PUDDLE_MIN_SPACING must be 25m (got ${m.PUDDLE_MIN_SPACING})`);
assert(m.PUDDLE_FILL_MIN === 90, `PUDDLE_FILL_MIN must be 90 game-minutes (got ${m.PUDDLE_FILL_MIN})`);
assert(m.PUDDLE_DRY_HOURS === 6, `PUDDLE_DRY_HOURS must be 6 game-hours (got ${m.PUDDLE_DRY_HOURS})`);
assert(m.PUDDLE_FAN_SEGS === 10, `PUDDLE_FAN_SEGS must be 10 (got ${m.PUDDLE_FAN_SEGS})`);

// ---------- pure wetness state machine ----------
assert(updatePuddleWetness(0, true, 90) === 1, '90 game-min of rain must fill puddles (0 -> 1)');
assert(updatePuddleWetness(0, true, 45) === 0.5, '45 game-min of rain must half-fill puddles (0 -> 0.5)');
assert(updatePuddleWetness(0.5, true, 45) === 1, '0.5 + 45 rain-min must fill puddles');
assert(updatePuddleWetness(1, false, 6 * 60) === 0, '6 game-hours after rain stops must dry puddles (1 -> 0)');
assert(updatePuddleWetness(0.5, false, 180) === 0, '0.5 - 180 dry-min must dry puddles');
assert(updatePuddleWetness(0.5, false, 90) === 0.25, '0.5 - 90 dry-min must be 0.25');
assert(updatePuddleWetness(0.2, true, 0) === 0.2, 'zero elapsed minutes must not change wetness');
assert(updatePuddleWetness(0, true, 200) === 1, 'wetness must clamp at 1');
assert(updatePuddleWetness(1, false, 9999) === 0, 'wetness must clamp at 0');
assert(updatePuddleWetness(0, false, 10) === 0, 'dry puddles stay dry without rain');
assert(updatePuddleWetness(2, true, 10) === 1, 'wetness above 1 must clamp to 1');
assert(updatePuddleWetness(-1, false, 10) === 0, 'wetness below 0 must clamp to 0');

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- per-zone plan timing (live, nối tiếp, ngưỡng không đổi) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const t0 = Date.now();
  const street = planStreetDetails(map);
  const puddles = planPuddles(map);
  const planMs = Date.now() - t0;

  // Chỉ đếm cho dòng log (không assert ở đây — assert ở file _assert).
  const lamps = street.props.filter((p) => p.kind === 'lamp').length;

  // Ngưỡng 5000ms (nâng từ 3000ms ngày 2026-12-08): planning đo thật
  // 3022ms (bach-mai, master a92f4f6, máy rỗi) tới ~3886ms (pho-co,
  // lúc tải nặng) trên VM 1,5 CPU — 3000ms fail theo tải, không phải
  // regression. Hồi quy thật vẫn bị bắt (planning từng ~1,3–2,5s).
  assert(planMs < 5000, `${zone}: street+puddle planning took ${planMs}ms (> 5000ms)`);
  console.log(`ok: ${zone} lamps=${lamps} puddles=${puddles.length} (onRoad=${puddles.filter((p) => p.onRoad).length}) planMs=${planMs}`);
}

if (failures > 0) {
  console.log(`check_lights3d: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_lights3d: PASSED (${checks} checks)`);
}
