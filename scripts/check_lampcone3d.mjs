// check_lampcone3d.mjs — đợt 22 việc 2/4: sửa nón sáng đèn đường ban
// đêm nhìn như KIM TỰ THÁP TRẮNG ĐẶC (audit đợt 22 §2).
// - Trước: nón 4 tam giác từ đầu đèn (y=4,85m) xuống đáy r=3,2m,
//   litMat blending thường + opacity 0,95 trên nền đêm → gần như
//   đục hoàn toàn, màu kem sáng → đọc thành vật thể đặc (ảnh
//   nightrain 04: chóp trắng lơ lửng giữa đường). Đĩa vũng phẳng
//   (quạt 8 tris y=0,17) cùng bán kính với đáy nón nên bị nón che
//   hết khi nhìn từ trên xuống — mặt đường dưới đèn không đọc ra
//   "vũng sáng".
// - Sau: litMat additive + depthWrite false (ánh sáng cộng lên nền
//   đêm, không phải vật thể); nón GẦN TẮT qua vertex color (đỉnh
//   0.04, đáy 0.02 — 0.38 rồi 0.13 vẫn trắng tinh do 4 mặt nón
//   DoubleSide + đĩa vũng cộng dồn vượt 1.0); đĩa vũng phẳng r=3.2m
//   (= đáy nón; đã thử 4.5m → UFO bát giác), tâm ấm 0.85 + rìa 0
//   để fade mềm vào đêm; quầng đầu đèn giữ sáng (tách hằng số riêng).
// - +0 draw call, +0 tris: cùng 42 đỉnh/cột đèn (nón 12 + quạt 24
//   + quầng 6), chỉ đổi màu đỉnh + màu quạt + blending.
// - Lit mesh dùng chung cho cửa sổ sáng — đổi blending ảnh hưởng
//   cả cửa sổ (additive trên tường tối vẫn đọc tốt, ban ngày
//   opacity = 0 nên không ảnh hưởng); autotest lampcone kiểm mắt
//   đêm đối chiếu lại.
// - Số test 122 (sau nightrain 118 + tutcombat 119 + trunkloot 120
//   + wildcull 121); merge agent đã đánh lại từ 120 dự kiến.
// Fail-on-old: FAILS on master 67d4a6cf (blending thường, nón đỉnh
// 1,0, quạt vũng r=3,2m = đáy nón).
// Run: node scripts/check_lampcone3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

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

const out = join(tmpdir(), 'check-lampcone3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-lampcone3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planCityDetails !== 'function' || typeof m.planStreetDetails !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: planCityDetails/planStreetDetails/buildCity3D missing from src/renderer3d/cityMesh.ts');
  process.exit(1);
}
const { planCityDetails, planStreetDetails, buildCity3D } = m;

const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// ---------- 0. Tĩnh: hằng số + material ------------------------------------
check('LAMP_POOL_RADIUS = 3.2m (đáy nón giữ nguyên)', m.LAMP_POOL_RADIUS === 3.2, String(m.LAMP_POOL_RADIUS));
check('LAMP_POOL_DISC_RADIUS = 3.2m (bằng đáy nón; 4.5m đọc thành UFO bát giác)', m.LAMP_POOL_DISC_RADIUS === 3.2, String(m.LAMP_POOL_DISC_RADIUS));
check('đĩa vũng bằng đáy nón (không UFO)', m.LAMP_POOL_DISC_RADIUS === m.LAMP_POOL_RADIUS, `${m.LAMP_POOL_DISC_RADIUS} vs ${m.LAMP_POOL_RADIUS}`);
check('đĩa vũng: LAMP_POOL_CENTER ấm vừa, đỏ trong [0.7, 0.95) (1.0 trắng chói — đo ảnh (222,219,210))',
  m.LAMP_POOL_CENTER[0] >= 0.7 && m.LAMP_POOL_CENTER[0] < 0.95, JSON.stringify(m.LAMP_POOL_CENTER));
check('đĩa vũng: LAMP_POOL_EDGE mọi kênh < 0.05 — fade hẳn vào đêm, không biên cứng',
  m.LAMP_POOL_EDGE.every((c) => c < 0.05), JSON.stringify(m.LAMP_POOL_EDGE));
check('LAMP_GLOW_VERTS = 42 (không thêm đỉnh: nón 12 + quạt 24 + quầng 6)', m.LAMP_GLOW_VERTS === 42, String(m.LAMP_GLOW_VERTS));
check('nón GẦN TẮT: LAMP_GLOW_TOP mọi kênh < 0.06 (0.38 rồi 0.13 vẫn trắng tinh do 4 mặt nón + đĩa vũng cộng dồn)',
  m.LAMP_GLOW_TOP.every((c) => c < 0.06), JSON.stringify(m.LAMP_GLOW_TOP));
check('nón GẦN TẮT: LAMP_GLOW_BASE mọi kênh < 0.03',
  m.LAMP_GLOW_BASE.every((c) => c < 0.03), JSON.stringify(m.LAMP_GLOW_BASE));
check('quầng đầu đèn giữ sáng: LAMP_HEAD_GLOW kênh đỏ >= 0.9',
  Array.isArray(m.LAMP_HEAD_GLOW) && m.LAMP_HEAD_GLOW[0] >= 0.9, JSON.stringify(m.LAMP_HEAD_GLOW));
check('litMat additive (không còn là vật thể đặc)',
  citySrc.includes('blending: THREE.AdditiveBlending'), 'không thấy blending: THREE.AdditiveBlending trong litMat');
check('litMat không ghi depth (ánh sáng cộng, không che vật sau)',
  citySrc.includes('depthWrite: false'), 'không thấy depthWrite: false trong litMat');

// ---------- 1. Build: đo thật trên geometry Hoàng Cầu -----------------------
{
  const map = loadZone('hoang-cau');
  const res = buildCity3D(map);
  let litMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.name === 'lit-windows') litMesh = o;
  });
  check('build: tìm thấy lit mesh theo tên (không tìm theo chất liệu — bẫy shopsigns)',
    !!litMesh, litMesh ? '' : 'không có lit-windows');
  if (litMesh) {
    const mat = litMesh.material;
    check('build: lit material additive', mat.blending === m.AdditiveBlending, String(mat.blending));
    check('build: lit material depthWrite false', mat.depthWrite === false, String(mat.depthWrite));
    // Số đỉnh không đổi (đĩa rộng hơn nhưng vẫn 8 tris/quạt).
    const plan = planCityDetails(map);
    const street = planStreetDetails(map);
    const lamps = street.props.filter((p) => p.kind === 'lamp');
    const expectVerts = plan.litWindows.length * m.LIT_WINDOW_VERTS + lamps.length * m.LAMP_GLOW_VERTS;
    check('build: lit mesh đủ đỉnh (cửa 12 + đèn 42, đĩa rộng không thêm đỉnh)',
      litMesh.geometry.attributes.position.count === expectVerts,
      `${litMesh.geometry.attributes.position.count} vs ${expectVerts}`);
    check('build: drawCallsEst <= 23 (không thêm draw call)', res.stats.drawCallsEst <= 23, String(res.stats.drawCallsEst));
    // Đo thật trên geometry: 3 đèn gần spawn nhất — đỉnh nón dim,
    // đĩa vũng rộng hơn đáy nón.
    const pos = litMesh.geometry.attributes.position.array;
    const col = litMesh.geometry.attributes.color.array;
    const heads = lamps
      .map((p) => ({ x: p.x + p.ux * 1.3, z: p.z + p.uz * 1.3 }))
      .map((h) => ({ ...h, d: Math.hypot(h.x - -46, h.z - -23) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3);
    let apexOk = 0, apexTotal = 0, poolMax = 0, poolFound = false;
    for (let i = 0; i < pos.length / 3; i++) {
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      for (const h of heads) {
        const dx = x - h.x, dz = z - h.z;
        const dd = Math.hypot(dx, dz);
        if (y > 4.84 && y < 4.86 && dd < 0.3) {
          apexTotal++;
          if (col[i * 3] < 0.06) apexOk++;
        }
        if (y > 0.16 && y < 0.18 && dd < 6) {
          poolFound = true;
          if (dd > poolMax) poolMax = dd;
        }
      }
    }
    check('đo geometry: đỉnh nón 3 đèn gần spawn đều GẦN TẮT (màu đỏ < 0.06)',
      apexTotal >= 3 && apexOk === apexTotal, `${apexOk}/${apexTotal} đỉnh gần tắt`);
    check('đo geometry: đĩa vũng bằng đáy nón (max r trong 3.0–3.4m)',
      poolFound && poolMax > 3.0 && poolMax < 3.4, poolFound ? poolMax.toFixed(2) : 'không thấy đỉnh quạt y=0.17');
  }
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- 2. Wiring: check_all + autotest ---------------------------------
check('wiring: check_all đăng ký check_lampcone3d', checkAll.includes('check_lampcone3d.mjs'), '');
check('wiring: check_autotest3d liệt kê lampcone (membership)', checkAutotest.includes("'lampcone'"), '');
check('wiring: autotest lampcone tồn tại + đăng ký dispatch',
  autoSrc.includes('async autotestLampcone()') && autoSrc.includes('lampcone: () => this.autotestLampcone()'), '');

if (fail > 0) {
  console.log(`check_lampcone3d: FAILED (${fail} failures, ${total - fail} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_lampcone3d: PASSED (${total} checks)`);
}
