// Đợt 21 warmhanoi — "Hà Nội ấm": bảng màu + ánh sáng (chỉ sửa hằng số).
// Palette tường nhà vàng Hà Nội làm chủ đạo (3/8 ô 0xc8a848 + vàng đậm
// 0xd9a521 + vàng đất 0xb89a4a + olive cửa chớp 0x93a45c), mái thêm 2
// ngói đỏ terracotta (0xb04028, 0xa83824); nắng ngày ngả vàng, hemi
// bớt chói, ACES exposure 1.15 → 1.08; vỉa hè #f4f2eb → #ddd5ba;
// bệnh viện trắng xanh → trắng ấm. Không thêm mesh, không đổi logic.
// Fail-on-old: FAILS on master 85e492ea (palette be/kem 7/8 + nắng trắng
// 0xfffdf8 + exposure 1.15 + vỉa hè gần trắng + bệnh viện R 0.94).
// Số test: warmhanoi là test thứ 115 (sau safezone 113 + toastfix 114);
// chỉ check_autotest3d.mjs giữ pin danh sách đầy đủ + thứ tự, ở đây
// chỉ pin có mặt (membership).
// Run: node scripts/check_warmhanoi3d.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getRunPlansForBuild } from './check-plan-cache-run.mjs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else { fail++; console.log(`FAIL  ${name} (got ${got})`); }
};

const renderSrc = readFileSync('src/render.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// --- 1. Palette tường/mái mới trong render.ts -------------------------------
const houseWalls = section(renderSrc, "house: [0xc8a848", "apartments:");
const houseRoofs = section(renderSrc, 'house: [0xa85a40', 'apartments:');
const countHex = (s, hex) => (s.match(new RegExp(hex, 'g')) || []).length;
check('palette: tường nhà có 3× vàng Hà Nội 0xc8a848 (cũ 1×)',
  countHex(houseWalls, '0xc8a848') === 3, `${countHex(houseWalls, '0xc8a848')}×`);
check('palette: tường nhà thêm vàng đậm 0xd9a521 + vàng đất 0xb89a4a + olive cửa chớp 0x93a45c',
  houseWalls.includes('0xd9a521') && houseWalls.includes('0xb89a4a') && houseWalls.includes('0x93a45c'), '');
check('palette: mái nhà thêm 2 ngói đỏ terracotta 0xb04028 + 0xa83824',
  houseRoofs.includes('0xb04028') && houseRoofs.includes('0xa83824'), '');
check('palette: mọi kênh màu tường/mái mới vẫn ≤ 0xe0 (luật GĐ10 giữ nguyên, không nới)',
  (() => {
    const palettes = section(renderSrc, 'const ROOF_PALETTES', 'export function roofColorFor');
    let bad = null;
    for (const m of palettes.matchAll(/0x([0-9a-f]{6})/gi)) {
      const v = parseInt(m[1], 16);
      if (((v >> 16) & 0xff) > 0xe0 || ((v >> 8) & 0xff) > 0xe0 || (v & 0xff) > 0xe0) { bad = m[0]; break; }
    }
    return bad === null;
  })(), '');

// --- 2. Số đo thật qua buildingColors3D (bundle như eyefix12) --------------
const out = join(tmpdir(), 'check-warmhanoi-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-b1-city-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.buildingColors3D !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: buildingColors3D/buildCity3D missing from src/renderer3d/cityMesh.ts');
  process.exit(1);
}
{
  const map = loadZone('hoang-cau');
  let houseN = 0; let warmN = 0; let redN = 0;
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    if (b.cat === 'hospital' || b.h >= 20) continue;
    const { wall, roof } = m.buildingColors3D(b, i);
    houseN++;
    if (wall[0] - wall[2] >= 0.30) warmN++;
    if (roof[0] > 0.65 && roof[0] - roof[1] > 0.3 && roof[2] < 0.35) redN++;
  }
  check(`màu thật Hoàng Cầu: tường vàng ấm ${warmN}/${houseN} ≥ 60% (palette cũ ~25%)`,
    warmN / houseN >= 0.6, `${Math.round((warmN / houseN) * 100)}%`);
  check(`màu thật Hoàng Cầu: mái ngói đỏ ${redN}/${houseN} ≥ 15% (cũ 0%)`,
    redN / houseN >= 0.15, `${Math.round((redN / houseN) * 100)}%`);
}
{
  const map = loadZone('bach-mai');
  let hospN = 0; let warmHospN = 0;
  for (let i = 0; i < map.buildings.length; i++) {
    if (map.buildings[i].cat !== 'hospital') continue;
    const { wall } = m.buildingColors3D(map.buildings[i], i);
    hospN++;
    if (wall[0] < 0.9) warmHospN++;
  }
  check(`màu thật Bạch Mai: bệnh viện trắng ấm ${warmHospN}/${hospN} (cũ R 0.94)`,
    hospN > 0 && warmHospN === hospN, `${warmHospN}/${hospN}`);
}
// --- 3. Ánh sáng ngày + exposure trong main3d.ts ----------------------------
check('ánh sáng: nắng ngày ngả vàng 0xffe9b8 (khai sinh + applySkyLighting day)',
  mainSrc.includes('new THREE.DirectionalLight(0xffe9b8, 1.38)')
  && mainSrc.includes('sunLight.color.setHex(0xffe9b8); sunLight.intensity = 1.38;'), '');
check('ánh sáng: hemi ngày vẫn màu ấm pin cũ, cường độ 0.92 → 0.80 bớt chói',
  mainSrc.includes('hemiLight.color.setHex(0xfff3e2); hemiLight.groundColor.setHex(0x9a8d76); hemiLight.intensity = 0.80;'), '');
check('ánh sáng: ACES exposure 1.15 → 1.08 (pin eyefix12 đã đổi theo)',
  /toneMappingExposure = 1\.08;/.test(mainSrc), '');
// --- 4. Bệnh viện + vỉa hè trong cityMesh.ts ---------------------------------
check('bệnh viện: override trắng ấm [0.87, 0.90, 0.86] (cũ [0.94, 0.98, 0.96])',
  citySrc.includes('wall: [0.87, 0.90, 0.86]') && citySrc.includes('roof: [0.84, 0.88, 0.86]'), '');
check('bệnh viện: tháp cao vẫn giữ palette trắng F4map riêng (không đổi)',
  citySrc.includes('wall: [0.88, 0.96, 0.97]') && citySrc.includes('roof: [0.92, 0.97, 0.98]'), '');
check('vỉa hè: nền gạch #ddd5ba ấm (cũ #f4f2eb), không còn #f4f2eb trong cityMesh',
  citySrc.includes("ctx.fillStyle = '#ddd5ba'") && citySrc.includes('0xddd5ba') && !citySrc.includes('f4f2eb'), '');
// --- 5. Draw call +0 (không thêm mesh) ---------------------------------------
{
  const hc = m.buildCity3D(loadZone('hoang-cau'), undefined, getRunPlansForBuild('hoang-cau'));
  check('draw call: Hoàng Cầu vẫn 23 (không thêm mesh)',
    hc.stats.drawCallsEst === 23, `${hc.stats.drawCallsEst}`);
  const bm = m.buildCity3D(loadZone('bach-mai'), undefined, getRunPlansForBuild('bach-mai'));
  check('draw call: Bạch Mai vẫn 28 (không thêm mesh)',
    bm.stats.drawCallsEst === 28, `${bm.stats.drawCallsEst}`);
}
// --- 6. Autotest warmhanoi (membership, không pin thứ tự đuôi) --------------
check('autotest: có test warmhanoi (NAMES + dispatch + method)',
  autoSrc.includes("'warmhanoi'") && autoSrc.includes('warmhanoi: () => this.autotestWarmhanoi()')
  && autoSrc.includes('async autotestWarmhanoi()'), '');
check('autotest: EXPECTED_AUTOTESTS có warmhanoi (check_autotest3d giữ pin danh sách đầy đủ)',
  checkAutotest.includes("'warmhanoi'"), '');
check('autotest: check này đăng ký trong check_all.mjs',
  checkAll.includes("'check_warmhanoi3d.mjs'"), '');

console.log(`check_warmhanoi3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
