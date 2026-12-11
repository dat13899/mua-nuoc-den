// check_nightrain3d.mjs — đợt 21 Hướng 3 "Đêm + mưa đọc được":
// vũng sáng đèn + cửa sổ sáng + đường ướt khi mưa.
// - Đèn/vũng phân bố ĐỀU khắp quận (stride trên toàn bộ ứng viên —
//   bản cũ dừng ngay khi đủ cap nên dồn theo thứ tự JSON của roads:
//   probe đo thật spawn Hoàng Cầu cách đèn gần nhất 449m, vũng 542m).
// - Vũng đèn to hơn (r 2.2 -> 3.2m), cửa tầng trệt sáng nhiều hơn
//   (0.43 vs 0.23 tầng trên — chỉ tầng trệt đọc được từ góc phố).
// - Mưa dày/đậm hơn (hạt 0.04x1.3 -> 0.09x1.9m, 750 -> 1200 hạt,
//   gom ±47.5 -> ±35m, mờ 0.48 -> 0.62) + SỬA BUG mưa không render:
//   boundingSphere của InstancedMesh mưa chỉ tính 1 lần rồi cache —
//   lần đầu hiện mà ma trận instance còn 0 thì sphere = r≈2m tại
//   gốc tọa độ, ra khỏi khung nhìn là cả 1200 hạt bị cull hết
//   (probe đo thật: renderer.info BẬT mưa = TẮT mưa, ảnh 0 vệt).
//   Fix: rainMesh.frustumCulled = false (đám mây bám camera nên
//   culling vô nghĩa) — +0 draw call (chỉ vẽ đúng 1 call khi mưa).
// - Đường ướt tối màu theo độ ướt (setRainFactor: nhựa -45%,
//   nền/vỉa -28%), không thêm mesh/draw call.
// - Tán cây ban đêm có emissive nhẹ, không thành blob đen.
// MAP-AGNOSTIC: mọi ngưỡng phủ suy từ dữ liệu map lúc chạy (trừ điểm
// spawn Hoàng Cầu (-46,-23) — điểm chụp ảnh chẩn đoán 04/05, game
// data ổn định); không hardcode số nhà / số cửa tuyệt đối.
// Fail-on-old: FAILS on master 85e492ea (đèn/vũng dồn JSON-order,
// vũng r=2.2m, cửa sáng đều 0.35 mọi tầng, mưa mỏng, không có
// setRainFactor, tán cây không emissive).
// Run: node scripts/check_nightrain3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { getCachedPlan, getPlansForBuild } from './check-plan-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const out = join(tmpdir(), 'check-nightrain3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-nightrain3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planCityDetails !== 'function' || typeof m.planStreetDetails !== 'function' || typeof m.planPuddles !== 'function') {
  console.log('FAIL: planCityDetails/planStreetDetails/planPuddles missing from src/renderer3d/cityMesh.ts');
  process.exit(1);
}
const { planCityDetails, planStreetDetails, planPuddles, buildCity3D } = m;

const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const weatherSrc = readFileSync('src/renderer3d/weather3d.ts', 'utf8');
const debugSrc = readFileSync('src/renderer3d/debug3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- 0. Tĩnh: hằng số + wiring --------------------------------------
check('LAMP_POOL_RADIUS = 3.2m (vũng đèn đọc được ở góc phố)', m.LAMP_POOL_RADIUS === 3.2, String(m.LAMP_POOL_RADIUS));
check('LAMP_MAX_PER_ZONE = 1200 (đủ dày để vũng sáng lọt khung phố)', m.LAMP_MAX_PER_ZONE === 1200, String(m.LAMP_MAX_PER_ZONE));
check('CITY_LIT_FRAC = 0.35 (tỉ lệ chung giữ nguyên)', m.CITY_LIT_FRAC === 0.35, String(m.CITY_LIT_FRAC));
check('CITY_LIT_FRAC_GROUND = 0.43 (tầng trệt sáng nhiều hơn)', m.CITY_LIT_FRAC_GROUND === 0.43, String(m.CITY_LIT_FRAC_GROUND));
check('CITY_LIT_FRAC_UPPER = 0.23 (tầng trên thấp hơn)', m.CITY_LIT_FRAC_UPPER === 0.23, String(m.CITY_LIT_FRAC_UPPER));
check('cityMesh có setRainFactor (interface + impl + return)',
  citySrc.includes('setRainFactor: (f: number) => void') && citySrc.includes('const setRainFactor = (f: number): void') && citySrc.includes('setRainFactor,'),
  'thiếu setRainFactor');
check('main3d gọi setRainFactor ở loadZone + tick ướt (2 chỗ)',
  (mainSrc.match(/setRainFactor\(/g) || []).length >= 2, String((mainSrc.match(/setRainFactor\(/g) || []).length));
check('debug tua giờ cũng tối màu đường (advanceClockNatural -> setRainFactor)',
  debugSrc.includes('setRainFactor(w)'), 'advanceClockNatural chỉ setPuddleWetness, nhựa không tối sau tua giờ');
check('mưa: RAIN_COUNT_3D = 1200 hạt', weatherSrc.includes('RAIN_COUNT_3D = 1200'), 'không thấy RAIN_COUNT_3D = 1200');
check('mưa: hạt 0.09 x 1.9m', weatherSrc.includes('RAIN_DROP_W_3D = 0.09') && weatherSrc.includes('RAIN_DROP_H_3D = 1.9'), 'không thấy kích thước hạt mới');
check('mưa: gom hẹp ±35m quanh camera', weatherSrc.includes('RAIN_SPREAD_3D = 35'), 'không thấy RAIN_SPREAD_3D = 35');
check('mưa: mờ 0.62 (bão 0.85)', weatherSrc.includes('RAIN_OPACITY_3D = 0.62') && weatherSrc.includes('RAIN_OPACITY_STORM_3D = 0.85'), 'không thấy opacity mới');
check('mưa: không cull mesh mưa (frustumCulled = false — sphere cache từ ma trận 0 làm cả mesh bị cull)', weatherSrc.includes('rainMesh.frustumCulled = false'), 'không thấy rainMesh.frustumCulled = false');
check('cây: tán có emissive nhẹ ban đêm', citySrc.includes('emissive: 0x0e1c0b'), 'không thấy canopy emissive');

// ---------- 1. Phân bố đèn/vũng đều khắp quận ------------------------------
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
const roadSamples = (map) => {
  const samples = [];
  for (const r of map.roads ?? []) {
    if (r.type === 'footway' || r.type === 'path' || r.type === 'steps' || r.type === 'cycleway') continue;
    let acc = 75;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      acc += len;
      while (acc >= 150) {
        acc -= 150;
        const t = Math.min(1, Math.max(0, (len - acc) / len));
        samples.push([ax + (bx - ax) * t, az + (bz - az) * t]);
      }
    }
  }
  return samples;
};
const nearest = (pts, x, z) => {
  let d = Infinity;
  for (const p of pts) {
    const dd = Math.hypot(p.x - x, p.z - z);
    if (dd < d) d = dd;
  }
  return d;
};
for (const zone of ZONES) {
  const map = loadZone(zone);
  const street = getCachedPlan('street', zone);
  const lamps = street.props.filter((p) => p.kind === 'lamp');
  const puddles = planPuddles(map);
  check(`${zone}: đủ 1200 cột đèn`, lamps.length === 1200, String(lamps.length));
  check(`${zone}: đủ 24 vũng nước`, puddles.length === 24, String(puddles.length));
  const samples = roadSamples(map);
  const lampPts = lamps.map((p) => ({ x: p.x + p.ux * 1.3, z: p.z + p.uz * 1.3 }));
  const dl = samples.map(([x, z]) => nearest(lampPts, x, z));
  const dp = samples.map(([x, z]) => nearest(puddles, x, z));
  // Ngưỡng từ số đo thật sau fix (cũ: đèn p50 179-290m / p90 407-1330m;
  // vũng p50 208-321m / p90 503-1367m — đều FAIL ngưỡng này).
  check(`${zone}: đèn phủ đường p50 < 150m`, pct(dl, 0.5) < 150, `${pct(dl, 0.5).toFixed(0)}m`);
  check(`${zone}: đèn phủ đường p90 < 300m`, pct(dl, 0.9) < 300, `${pct(dl, 0.9).toFixed(0)}m`);
  check(`${zone}: vũng phủ đường p50 < 230m`, pct(dp, 0.5) < 230, `${pct(dp, 0.5).toFixed(0)}m`);
  check(`${zone}: vũng phủ đường p90 < 750m`, pct(dp, 0.9) < 750, `${pct(dp, 0.9).toFixed(0)}m`);
  // Tỉ lệ cửa sáng tầng trệt cao hơn tầng trên (bias đợt 21).
  const plan = getCachedPlan('city', zone);
  const gWin = plan.windows.filter((w) => w.floor === 0);
  const uWin = plan.windows.filter((w) => w.floor > 0);
  const gLit = plan.litWindows.filter((w) => w.floor === 0).length;
  const uLit = plan.litWindows.filter((w) => w.floor > 0).length;
  const gFrac = gWin.length ? gLit / gWin.length : 0;
  const uFrac = uWin.length ? uLit / uWin.length : 0;
  check(`${zone}: tầng trệt sáng (${gFrac.toFixed(2)}) nhiều hơn tầng trên (${uFrac.toFixed(2)})`, gFrac > uFrac + 0.1, `${gFrac.toFixed(2)} vs ${uFrac.toFixed(2)}`);
  const frac = plan.windows.length ? plan.litWindows.length / plan.windows.length : 0;
  check(`${zone}: tỉ lệ cửa sáng chung trong [0.30, 0.40]`, frac >= 0.30 && frac <= 0.40, frac.toFixed(3));
}
// Điểm chụp ảnh chẩn đoán 04/05 (spawn Hoàng Cầu): cũ đèn 449m/vũng 542m.
{
  const map = loadZone('hoang-cau');
  const street = getCachedPlan('street', 'hoang-cau');
  const lamps = street.props.filter((p) => p.kind === 'lamp');
  const puddles = planPuddles(map);
  const dl = nearest(lamps.map((p) => ({ x: p.x + p.ux * 1.3, z: p.z + p.uz * 1.3 })), -46, -23);
  const dp = nearest(puddles, -46, -23);
  check('spawn Hoàng Cầu: đèn gần nhất < 60m (cũ 449m)', dl < 60, `${dl.toFixed(0)}m`);
  check('spawn Hoàng Cầu: vũng gần nhất < 450m (cũ 542m)', dp < 450, `${dp.toFixed(0)}m`);
}

// ---------- 2. Build: setRainFactor tối màu đường thật ----------------------
{
  const map = loadZone('hoang-cau');
  const res = buildCity3D(map, undefined, getPlansForBuild('hoang-cau'));
  let roadMat = null;
  let groundMat = null;
  res.group.traverse((o) => {
    const mesh = o;
    if (mesh.isMesh && mesh.name === 'b2-road') roadMat = mesh.material;
    if (mesh.isMesh && mesh.name === 'b2-ground') groundMat = mesh.material;
  });
  check('build: có setRainFactor', typeof res.setRainFactor === 'function', typeof res.setRainFactor);
  if (roadMat && groundMat) {
    const dryRoad = roadMat.color.clone();
    const dryGround = groundMat.color.clone();
    res.setRainFactor(1);
    const wetRoad = roadMat.color.r / dryRoad.r;
    const wetGround = groundMat.color.r / dryGround.r;
    check('build: mưa ướt làm nhựa tối rõ (tỉ lệ ướt/khô < 0.65)', wetRoad < 0.65, wetRoad.toFixed(2));
    check('build: mưa ướt làm nền tối vừa (tỉ lệ ướt/khô trong 0.6–0.85)', wetGround > 0.6 && wetGround < 0.85, wetGround.toFixed(2));
    res.setRainFactor(0);
    check('build: tạnh khô trả lại màu gốc', Math.abs(roadMat.color.r - dryRoad.r) < 0.01 && Math.abs(groundMat.color.r - dryGround.r) < 0.01,
      `${roadMat.color.r.toFixed(2)} vs ${dryRoad.r.toFixed(2)}`);
  } else {
    check('build: tìm thấy mesh đường + nền', false, `road=${!!roadMat} ground=${!!groundMat}`);
  }
  // Lit mesh: số đỉnh không đổi (vũng to hơn nhưng vẫn 8 tris/vũng).
  // Tìm theo tên: biển hiệu cửa hàng 'shop-sign-text' cũng là
  // MeshBasicMaterial transparent, tìm theo chất liệu sẽ nhầm sang
  // mesh chữ (HC: 10038 đỉnh thay vì 178848) — cùng bẫy shopsigns
  // đã sửa ở 5 chỗ khác (check_3d_city_assert...).
  const plan = getCachedPlan('city', 'hoang-cau');
  const street = getCachedPlan('street', 'hoang-cau');
  const lamps = street.props.filter((p) => p.kind === 'lamp').length;
  let litMesh = null;
  res.group.traverse((o) => {
    const mesh = o;
    if (mesh.isMesh && mesh.name === 'lit-windows') litMesh = mesh;
  });
  const expectVerts = plan.litWindows.length * m.LIT_WINDOW_VERTS + lamps * m.LAMP_GLOW_VERTS;
  check(`build: lit mesh đủ đỉnh (cửa 12 + đèn ${m.LAMP_GLOW_VERTS}, vũng to không thêm đỉnh)`,
    !!litMesh && litMesh.geometry.attributes.position.count === expectVerts,
    litMesh ? `${litMesh.geometry.attributes.position.count} vs ${expectVerts}` : 'không có lit mesh');
  check('build: drawCallsEst <= 23 (không thêm draw call)', res.stats.drawCallsEst <= 23, String(res.stats.drawCallsEst));
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- 3. Wiring: check_all + autotest ---------------------------------
check('wiring: check_all đăng ký check_nightrain3d', checkAll.includes('check_nightrain3d.mjs'), '');
check('wiring: check_autotest3d liệt kê nightrain', checkAutotest.includes("'nightrain'"), '');
check('wiring: autotest nightrain tồn tại + đăng ký dispatch',
  autoSrc.includes('async autotestNightrain()') && autoSrc.includes('nightrain: () => this.autotestNightrain()'), '');

if (fail > 0) {
  console.log(`check_nightrain3d: FAILED (${fail} failures, ${total - fail} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_nightrain3d: PASSED (${total} checks)`);
}
