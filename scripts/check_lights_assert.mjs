// check_lights_assert.mjs — phần ASSERT của check_lights3d (tách ở đợt
// 3 tốc độ): mọi assert TRỪ phần bấm giờ plan live. Phần bấm giờ
// (planStreetDetails live + ngưỡng 5000ms) ở lại check_lights3d.mjs,
// chạy nối tiếp trong lane timing. File này chạy trong pool song song;
// plan đọc từ cache dùng chung (scripts/check-plan-cache.mjs) thay vì
// plan live — y hệt gọi live (JSON round-trip, đã đối chiếu).
// Determinism vẫn 2 lần live (rẻ).
// Mesh buildCity3D nhận plans cache bền (tầng 1), mesh vẫn build live.
// Vũng nước mưa đã bỏ hẳn (feat-norain) — không còn assert vũng nào.
// MAP-AGNOSTIC như file gốc: mọi ngưỡng suy từ dữ liệu map lúc chạy.
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getCachedPlan, getPlansForBuild } from './check-plan-cache.mjs';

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
if (typeof m.planCityDetails !== 'function' || typeof m.buildCity3D !== 'function' || typeof m.planStreetDetails !== 'function') {
  console.log('FAIL: planCityDetails/buildCity3D/planStreetDetails missing from src/renderer3d/cityMesh.ts (loop12-lights not implemented)');
  process.exit(1);
}
const { planCityDetails, planStreetDetails, buildCity3D } = m;
const { distToSegment } = m;

// Hằng số LAMP_* được pin ở check_lights3d.mjs (file bấm giờ) — file
// này chỉ dùng chúng trong các assert dưới, không pin lại (tránh đếm trùng).

// ---------- brute-force helpers over the raw map data ----------
const roadSegs = (map) => {
  const segs = [];
  for (const r of map.roads ?? []) {
    const pts = r.pts ?? r.poly ?? [];
    for (let i = 0; i + 1 < pts.length; i++) {
      segs.push({ x1: pts[i][0], z1: pts[i][1], x2: pts[i + 1][0], z2: pts[i + 1][1], w: r.w ?? 6 });
    }
  }
  return segs;
};
const nearestRoad = (segs, x, z) => {
  let best = Infinity; let pw = 6;
  for (const s of segs) {
    const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
    if (d < best) { best = d; pw = s.w; }
  }
  return { d: best, w: pw };
};

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- per-zone plan checks (plan từ cache dùng chung) ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 3 tốc độ: plan đọc từ cache (y hệt live) — phần bấm giờ live ở
  // lại check_lights3d.mjs.
  const street = getCachedPlan('street', zone);
  const segs = roadSegs(map);

  // Lamps: the glow source — every zone must have enough lamp posts,
  // and each lamp must sit near a road (it lights the street).
  // Placement (cityMesh.ts): offset halfW+0.7m from its own road's
  // centreline (halfW = max(0.9, w/2)) — so the check uses the
  // lamp's OWN stored width, not the nearest segment's: a footway
  // (w=2) can pass closer than the wide road the lamp belongs to.
  const lamps = street.props.filter((p) => p.kind === 'lamp');
  assert(lamps.length >= 10, `${zone}: only ${lamps.length} lamp posts (< 10 — nothing to light at night)`);
  for (const p of lamps) {
    const nr = nearestRoad(segs, p.x, p.z);
    const expected = Math.max(0.9, p.w / 2) + 0.7;
    assert(nr.d <= expected + 1.0, `${zone}: lamp at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) ${nr.d.toFixed(1)}m from nearest road (own road w=${p.w}, expected <= ${(expected + 1.0).toFixed(1)}m)`);
  }
  console.log(`ok: ${zone} assert lamps=${lamps.length}`);
}

// ---------- determinism: same street plan twice ----------
{
  const map = loadZone('hoang-cau');
  const a = planStreetDetails(map);
  const b = planStreetDetails(map);
  const lampsA = a.props.filter((p) => p.kind === 'lamp');
  const lampsB = b.props.filter((p) => p.kind === 'lamp');
  assert(lampsA.length === lampsB.length, 'planStreetDetails not deterministic (lamp counts differ)');
  const same = lampsA.every((p, i) => p.x === lampsB[i].x && p.z === lampsB[i].z);
  assert(same, 'planStreetDetails not deterministic (lamp positions differ)');
  console.log('ok: planStreetDetails deterministic');
}

// ---------- mesh-level: buildCity3D consumes the plan ----------
{
  const map = loadZone('hoang-cau');
  const plan = getCachedPlan('city', 'hoang-cau');
  const street = getCachedPlan('street', 'hoang-cau');
  const lamps = street.props.filter((p) => p.kind === 'lamp').length;
  const res = buildCity3D(map, undefined, getPlansForBuild('hoang-cau'));
  // HARD BUDGET: loop12-lights must add ZERO draw calls (base is 21).
  assert(res.stats.drawCallsEst === 23, `hoang-cau drawCallsEst ${res.stats.drawCallsEst} !== 23 (loop12-lights must add 0 draw calls; đợt 16 streetlife +2: bóng đèn + dây điện)`);
  // Trần tris HC 450k (đợt 21: đo thật 410335 sau shopsigns + nightrain; xem check_3d_city_assert).
  assert(res.stats.triangles < 450000, `hoang-cau triangles ${res.stats.triangles} >= 450000`);

  // Lit mesh: lit windows + lamp glow in ONE transparent Basic mesh.
  let litMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.name === 'lit-windows') litMesh = o;
  });
  assert(!!litMesh, 'hoang-cau: no lit mesh found');
  if (litMesh) {
    const expectVerts = plan.litWindows.length * m.LIT_WINDOW_VERTS + lamps * m.LAMP_GLOW_VERTS;
    assert(litMesh.geometry.attributes.position.count === expectVerts,
      `hoang-cau: lit mesh has ${litMesh.geometry.attributes.position.count} vertices, expected ${expectVerts} (windows ${plan.litWindows.length * m.LIT_WINDOW_VERTS} + lamps ${lamps * m.LAMP_GLOW_VERTS})`);
    // Lamp glow vertices sit at the lamp heads (y ~4.85) and on the
    // ground below them (y ~0.15-0.17): the mesh must span both.
    const pos = litMesh.geometry.attributes.position.array;
    let maxY = -Infinity; let nearGround = 0; let nearHead = 0;
    for (let i = 1; i < pos.length; i += 3) {
      if (pos[i] > maxY) maxY = pos[i];
      if (pos[i] >= 0.14 && pos[i] <= 0.18) nearGround++;
      if (pos[i] >= 4.8 && pos[i] <= 4.9) nearHead++;
    }
    assert(maxY >= 4.8, `hoang-cau: lit mesh tops out at y=${maxY.toFixed(2)} (lamp head glow missing)`);
    assert(nearGround >= lamps * 6, `hoang-cau: only ${nearGround} lit verts near ground (lamp pools missing, need >= ${lamps * 6})`);
    assert(nearHead >= lamps, `hoang-cau: only ${nearHead} lit verts at lamp-head height (need >= ${lamps})`);
    res.setNightFactor(1);
    assert(litMesh.visible && litMesh.material.opacity >= 0.9, `hoang-cau: lit mesh not visible at night (visible=${litMesh.visible}, opacity=${litMesh.material.opacity})`);
    res.setNightFactor(0.45);
    assert(litMesh.visible && Math.abs(litMesh.material.opacity - 0.45 * 0.95) < 0.01, `hoang-cau: sunset opacity ${litMesh.material.opacity} should be 0.45*0.95 (glow dims with the night)`);
    res.setNightFactor(0);
    assert(!litMesh.visible, 'hoang-cau: lit mesh still visible during the day (lamps must be off)');
  }
  console.log(`ok: hoang-cau mesh tris=${res.stats.triangles} drawCallsEst=${res.stats.drawCallsEst} lamps=${lamps}`);
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- wiring tĩnh trên main3d.ts / autotest / check_all ----------
{
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const at = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotestLights sống ở đây
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(at.includes('async autotestLights('), 'autotest3d.ts must define autotestLights (S11)');
  assert(at.includes('lights: () => this.autotestLights()'), 'tests record must register lights (S11)');
  assert(at.includes("applySkyLighting('night')"), 'autotestLights must check the lamps at night');
  assert(checkAll.includes('check_lights3d.mjs'), 'check_all.mjs must register check_lights3d.mjs');
  assert(checkAll.includes('check_lights_assert.mjs'), 'check_all.mjs must register check_lights_assert.mjs');
  assert(checkAll.indexOf('check_lights_assert.mjs') > checkAll.indexOf('check_lights3d.mjs'),
    'check_all.mjs must register check_lights_assert.mjs right after check_lights3d.mjs');
}

if (failures > 0) {
  console.log(`check_lights_assert: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_lights_assert: PASSED (${checks} checks)`);
}
