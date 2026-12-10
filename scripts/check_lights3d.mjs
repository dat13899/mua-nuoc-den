// check_lights3d.mjs — loop12-lights: đèn đường phát sáng thật ban đêm
// (nón sáng + vệt sáng mặt đường + quầng đầu đèn, batch vào lit mesh,
// 0 draw call mới, chỉ sáng ban đêm) + vũng nước mưa (gộp vào mesh nước
// đầu tiên, shader nước clone với uWet/aPuddle, đầy sau 90 phút mưa,
// khô sau 6 giờ tạnh, chỉ visual — không trơn/trượt).
// MAP-AGNOSTIC: every bound is derived from the map data at runtime —
// no hardcoded house indices or absolute counts.
// Fail-on-old: FAILS on master 5990a20 (no planPuddles /
// updatePuddleWetness / setPuddleWetness / autotestLights).
// Run: node scripts/check_lights3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getCachedPlan } from './check-plan-cache.mjs';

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
if (typeof m.planPuddles !== 'function' || typeof m.updatePuddleWetness !== 'function' || typeof m.buildCity3D !== 'function' || typeof m.planStreetDetails !== 'function') {
  console.log('FAIL: planPuddles/updatePuddleWetness/buildCity3D/planStreetDetails missing from src/renderer3d/cityMesh.ts (loop12-lights not implemented)');
  process.exit(1);
}
const { planCityDetails, planStreetDetails, planPuddles, updatePuddleWetness, buildCity3D } = m;
const { distToSegment } = m;

// ---------- constants (số liệu pin trong code) ----------
assert(m.LAMP_POOL_RADIUS === 2.2, `LAMP_POOL_RADIUS must be 2.2m (got ${m.LAMP_POOL_RADIUS})`);
assert(m.LAMP_GLOW_VERTS === 42, `LAMP_GLOW_VERTS must be 42 (cone 12 + pool 24 + head 6, got ${m.LAMP_GLOW_VERTS})`);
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
const sample = (arr, n, seed) => {
  const rng = m.mulberry32(seed);
  const idx = new Set();
  const out = [];
  if (arr.length <= n) return arr.slice();
  while (out.length < n) { const i = Math.floor(rng() * arr.length); if (!idx.has(i)) { idx.add(i); out.push(arr[i]); } }
  return out;
};

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- per-zone plan checks ----------
for (const zone of ZONES) {
  const map = loadZone(zone);
  const t0 = Date.now();
  const street = planStreetDetails(map);
  const puddles = planPuddles(map);
  const planMs = Date.now() - t0;
  const segs = roadSegs(map);

  // Lamps: the glow source — every zone must have enough lamp posts.
  const lamps = street.props.filter((p) => p.kind === 'lamp').length;
  assert(lamps >= 10, `${zone}: only ${lamps} lamp posts (< 10 — nothing to light at night)`);

  // Puddles: sane count, on/near a road or its sidewalk, never in
  // water or inside a building, spaced apart, sane radii/heights.
  assert(puddles.length >= 8 && puddles.length <= 24, `${zone}: ${puddles.length} puddles outside [8, 24]`);
  for (const p of puddles) {
    assert(!m.insideAnyWater(map, p.x, p.z), `${zone}: puddle at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) in water`);
    assert(!m.insideAnyBuilding(map, p.x, p.z), `${zone}: puddle at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) inside a building`);
    const nr = nearestRoad(segs, p.x, p.z);
    assert(nr.d <= nr.w / 2 + 2.5, `${zone}: puddle at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}) ${nr.d.toFixed(1)}m from its road (needs <= ${nr.w / 2 + 2.5}m)`);
    assert(p.rx >= 0.9 && p.rx <= 2.4, `${zone}: puddle rx ${p.rx.toFixed(2)} outside [0.9, 2.4]`);
    assert(p.rz >= 0.7 && p.rz <= 1.6, `${zone}: puddle rz ${p.rz.toFixed(2)} outside [0.7, 1.6]`);
    assert(p.y >= 0.04 && p.y <= 0.18, `${zone}: puddle y ${p.y.toFixed(2)} outside [0.04, 0.18]`);
  }
  for (let i = 0; i < puddles.length; i++) {
    for (let j = i + 1; j < puddles.length; j++) {
      assert(Math.hypot(puddles[i].x - puddles[j].x, puddles[i].z - puddles[j].z) >= 24.9,
        `${zone}: puddles ${i} and ${j} only ${Math.hypot(puddles[i].x - puddles[j].x, puddles[i].z - puddles[j].z).toFixed(1)}m apart (< 25m)`);
    }
  }
  // Ngưỡng 5000ms (nâng từ 3000ms ngày 2026-12-08): planning đo thật
  // 3022ms (bach-mai, master a92f4f6, máy rỗi) tới ~3886ms (pho-co,
  // lúc tải nặng) trên VM 1,5 CPU — 3000ms fail theo tải, không phải
  // regression. Hồi quy thật vẫn bị bắt (planning từng ~1,3–2,5s).
  assert(planMs < 5000, `${zone}: street+puddle planning took ${planMs}ms (> 5000ms)`);
  console.log(`ok: ${zone} lamps=${lamps} puddles=${puddles.length} (onRoad=${puddles.filter((p) => p.onRoad).length}) planMs=${planMs}`);
}

// ---------- determinism: same plan twice ----------
{
  const map = loadZone('hoang-cau');
  const a = planPuddles(map);
  const b = planPuddles(map);
  assert(a.length === b.length, 'planPuddles not deterministic (counts differ)');
  const same = a.every((p, i) => p.x === b[i].x && p.z === b[i].z && p.y === b[i].y && p.rx === b[i].rx && p.rz === b[i].rz);
  assert(same, 'planPuddles not deterministic (positions differ)');
  console.log('ok: planPuddles deterministic');
}

// ---------- mesh-level: buildCity3D consumes the plan ----------
{
  const map = loadZone('hoang-cau');
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung; phần bấm giờ bên
  // trên và call determinism vẫn gọi live như cũ. buildCity3D bên
  // dưới vẫn gọi live như cũ.
  const plan = getCachedPlan('city', 'hoang-cau');
  const street = getCachedPlan('street', 'hoang-cau');
  const puddles = getCachedPlan('puddles', 'hoang-cau');
  const lamps = street.props.filter((p) => p.kind === 'lamp').length;
  const res = buildCity3D(map);
  // HARD BUDGET: loop12-lights must add ZERO draw calls (base is 21).
  assert(res.stats.drawCallsEst === 23, `hoang-cau drawCallsEst ${res.stats.drawCallsEst} !== 23 (loop12-lights must add 0 draw calls; đợt 16 streetlife +2: bóng đèn + dây điện)`);
  assert(res.stats.triangles < 400000, `hoang-cau triangles ${res.stats.triangles} >= 400000`);
  assert(Array.isArray(res.puddles) && res.puddles.length === puddles.length, 'buildCity3D must expose the puddle plan as res.puddles');
  assert(typeof res.setPuddleWetness === 'function' && typeof res.getPuddleWetness === 'function', 'buildCity3D must expose setPuddleWetness/getPuddleWetness');

  // Lit mesh: lit windows + lamp glow in ONE transparent Basic mesh.
  let litMesh = null;
  let puddleMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.material && o.material.isMeshBasicMaterial && o.material.transparent) litMesh = o;
    if (o.isMesh && o.name === 'lights-puddlewater') puddleMesh = o;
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

  // Puddle mesh: merged into the first water mesh, water-shader clone
  // (uWet + aPuddle), lake part untouched.
  assert(!!puddleMesh, 'hoang-cau: no lights-puddlewater mesh found (puddles must merge into the first water mesh)');
  if (puddleMesh) {
    const mat = puddleMesh.material;
    assert(mat && mat.isShaderMaterial, 'hoang-cau: puddle mesh material must be the water ShaderMaterial clone');
    assert(mat.uniforms && mat.uniforms.uWet, 'hoang-cau: puddle material must have a uWet uniform');
    assert(mat.uniforms.uTime && mat.uniforms.uNight, 'hoang-cau: puddle material must share uTime/uNight with the lake shader');
    assert(mat.transparent === true, 'hoang-cau: puddle material must be transparent (puddles fade with uWet)');
    const aPud = puddleMesh.geometry.getAttribute('aPuddle');
    assert(!!aPud, 'hoang-cau: puddle mesh must have an aPuddle attribute');
    if (aPud) {
      const arr = aPud.array;
      let ones = 0; let zeros = 0;
      for (let i = 0; i < arr.length; i++) { if (arr[i] === 1) ones++; else if (arr[i] === 0) zeros++; }
      assert(ones === puddles.length * m.PUDDLE_FAN_SEGS * 3, `hoang-cau: aPuddle=1 count ${ones}, expected ${puddles.length * m.PUDDLE_FAN_SEGS * 3} (10-seg fan = 30 verts/puddle)`);
      assert(zeros > 0, 'hoang-cau: puddle mesh has no lake vertices left (aPuddle=0) — the lake must stay');
    }
    // Wetness drives alpha + size: full wet = full radius, half wet =
    // 0.35+0.65*0.5 = 0.675x radius (measured over all puddle verts).
    const puddleSpread = () => {
      const posA = puddleMesh.geometry.attributes.position.array;
      const pudA = puddleMesh.geometry.getAttribute('aPuddle').array;
      // Max horizontal distance of any puddle vertex from its own
      // puddle centre (puddles are >= 25m apart, rx <= 2.4m, so no
      // cross-contamination between puddles).
      let maxD = 0;
      for (const p of puddles) {
        for (let i = 0; i < pudA.length; i++) {
          if (pudA[i] !== 1) continue;
          const dx = posA[i * 3] - p.x, dz = posA[i * 3 + 2] - p.z;
          const d = Math.hypot(dx, dz);
          if (d < p.rx + 0.01 && d > maxD) maxD = d;
        }
      }
      return maxD;
    };
    res.setPuddleWetness(1);
    assert(mat.uniforms.uWet.value === 1, `setPuddleWetness(1) must set uWet=1 (got ${mat.uniforms.uWet.value})`);
    assert(res.getPuddleWetness() === 1, 'getPuddleWetness must be 1 after setPuddleWetness(1)');
    const full = puddleSpread();
    assert(full > 2.0, `full-wet puddle spread ${full.toFixed(2)}m too small (max rx is 2.4m)`);
    res.setPuddleWetness(0.5);
    assert(mat.uniforms.uWet.value === 0.5, `setPuddleWetness(0.5) must set uWet=0.5 (got ${mat.uniforms.uWet.value})`);
    const half = puddleSpread();
    const ratio = half / full;
    assert(ratio > 0.6 && ratio < 0.75, `half-wet spread ratio ${ratio.toFixed(2)} outside [0.60, 0.75] (expect 0.675)`);
    res.setPuddleWetness(0);
    assert(mat.uniforms.uWet.value === 0, `setPuddleWetness(0) must set uWet=0 (got ${mat.uniforms.uWet.value})`);
    assert(res.getPuddleWetness() === 0, 'getPuddleWetness must be 0 after setPuddleWetness(0)');
  }
  console.log(`ok: hoang-cau mesh tris=${res.stats.triangles} drawCallsEst=${res.stats.drawCallsEst} lamps=${lamps} puddles=${puddles.length}`);
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- wiring tĩnh trên main3d.ts / autotest / check_all ----------
{
  const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
  const at = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotestLights sống ở đây
  const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
  assert(at.includes('planPuddles'), 'autotestLights must use the real planPuddles (S11)');
  assert(main.includes('updatePuddleWetness'), 'main3d must use updatePuddleWetness in the game tick');
  assert(main.includes('cityResult.setPuddleWetness(puddleWet)'), 'loadZone must re-apply the puddle wetness to the rebuilt city');
  assert(main.includes('let puddleWet = 0'), 'main3d must track the global puddle wetness');
  assert(at.includes('async autotestLights('), 'autotest3d.ts must define autotestLights (S11)');
  assert(at.includes('lights: () => this.autotestLights()'), 'tests record must register lights (S11)');
  assert(at.includes('lights-puddlewater'), 'autotestLights must find the puddle mesh by name');
  assert(at.includes("applySkyLighting('night')"), 'autotestLights must check the lamps at night');
  assert(checkAll.includes('check_lights3d.mjs'), 'check_all.mjs must register check_lights3d.mjs');
}

if (failures > 0) {
  console.log(`check_lights3d: FAILED (${failures} failures, ${checks} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_lights3d: PASSED (${checks} checks)`);
}
