// check_nightwindows3d.mjs — đợt 15: đèn cửa sổ sáng ban đêm kiểu
// Zomboid (nhà Hà Nội sáng đèn khi tối, tắt khi mất điện).
// - Mỗi cửa sổ sáng = ô sáng vàng ấm + quầng mờ tràn ra tường (đọc
//   được từ xa ở zoom chơi), gộp chung lit mesh duy nhất (0 draw call
//   mới, 12 đỉnh/cửa: ô 6 + quầng 6).
// - Tỉ lệ cửa sáng deterministic theo seed nhà (CITY_LIT_FRAC 0.35,
//   ~85% nhà có ≥1 cửa sáng, trung vị 3 cửa/nhà, một số nhà tối hẳn),
//   đa số vàng ấm (3 ấm + 1 trắng tuýp).
// - Nối lưới điện đã có (power3d): quận cắt điện thì cửa sổ tắt,
//   trừ nhà trong bán kính máy phát 22m (poweredBuildings).
// - Chỉ sáng ban đêm: opacity lit mesh theo setNightFactor (đêm 0.95,
//   hoàng hôn 0.45×0.95, ngày tắt hẳn).
// MAP-AGNOSTIC: mọi ngưỡng suy từ dữ liệu map lúc chạy — không hardcode
// số nhà / số cửa tuyệt đối — nên check sống được qua regen map.
// Fail-on-old: FAILS on master 94ef586 (CITY_LIT_FRAC 0.28, palette
// 2 trắng + 2 ấm, cửa sáng chỉ 6 đỉnh/không quầng).
// Run: node scripts/check_nightwindows3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getCachedPlan, getPlansForBuild } from './check-plan-cache.mjs';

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

const out = join(tmpdir(), 'check-nightwindows3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-nightwindows3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.planCityDetails !== 'function' || typeof m.buildCity3D !== 'function') {
  console.log('FAIL: planCityDetails/buildCity3D missing from src/renderer3d/cityMesh.ts');
  process.exit(1);
}
const { planCityDetails, planStreetDetails, buildCity3D, CITY_LIT_FRAC, CITY_LIT_FRAC_GROUND, CITY_LIT_FRAC_UPPER, LIT_COLORS_3D, LIT_WINDOW_VERTS, LIT_HALO_DIM, LAMP_GLOW_VERTS, hash01 } = m;

const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
// Đợt 3 tốc độ: phần dùng LIT_WINDOW_VERTS của 2 check lane tách sang
// file _assert (check_3d_city.mjs / check_lights3d.mjs giờ chỉ còn phần
// bấm giờ) — wiring assert dưới đọc file _assert, game vẫn kiểm y hệt
// (lit mesh verts = litWindows * LIT_WINDOW_VERTS + lamps * LAMP_GLOW).
const check3dCity = readFileSync('scripts/check_3d_city_assert.mjs', 'utf8');
const checkLights = readFileSync('scripts/check_lights_assert.mjs', 'utf8');
const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));

// Màu ấm theo đúng định nghĩa pin check_b1city3d (vàng đèn dây tóc).
const isWarm = (c) => c[0] >= 0.95 && c[1] < 0.85 && c[2] < 0.7;
const isWhiteTube = (c) => c[0] >= 0.9 && c[1] >= 0.9 && c[2] >= 0.9;

// Tỉ lệ màu ấm của plan — tính lại đúng công thức build: mỗi nhà đếm
// riêng (lCount reset theo nhà), màu = LIT_COLORS[floor(hash01(bIdx*57
// + lCount) * LIT_COLORS.length)].
const warmShare = (plan) => {
  const perB = new Map();
  let warm = 0;
  for (const w of plan.litWindows) {
    const c = perB.get(w.bIdx) ?? 0;
    perB.set(w.bIdx, c + 1);
    const col = LIT_COLORS_3D[Math.floor(hash01(w.bIdx * 57 + c) * LIT_COLORS_3D.length)];
    if (isWarm(col)) warm++;
  }
  return plan.litWindows.length ? warm / plan.litWindows.length : 0;
};

// ---------- 0. Tĩnh: hằng số + palette + quầng ---------------------------
check('CITY_LIT_FRAC trong [0.30, 0.40] (đủ sáng mà tiết chế)', CITY_LIT_FRAC >= 0.30 && CITY_LIT_FRAC <= 0.40, String(CITY_LIT_FRAC));
check('CITY_LIT_FRAC_GROUND = 0.43 (tầng trệt sáng nhiều hơn — chỉ tầng trệt đọc được từ góc phố, port từ nightrain)', CITY_LIT_FRAC_GROUND === 0.43, String(CITY_LIT_FRAC_GROUND));
check('CITY_LIT_FRAC_UPPER = 0.23 (tầng trên thấp hơn)', CITY_LIT_FRAC_UPPER === 0.23, String(CITY_LIT_FRAC_UPPER));
check('LIT_WINDOW_VERTS = 12 (ô sáng 6 + quầng 6)', LIT_WINDOW_VERTS === 12, String(LIT_WINDOW_VERTS));
check('LIT_HALO_DIM trong (0.3, 0.6) (quầng mờ hơn ô sáng)', LIT_HALO_DIM > 0.3 && LIT_HALO_DIM < 0.6, String(LIT_HALO_DIM));
check('palette >= 4 màu', LIT_COLORS_3D.length >= 4, String(LIT_COLORS_3D.length));
check('palette có trắng tuýp (đèn huỳnh quang)', LIT_COLORS_3D.some(isWhiteTube), JSON.stringify(LIT_COLORS_3D));
check('palette đa số vàng ấm (>= 3 màu ấm)', LIT_COLORS_3D.filter(isWarm).length >= 3, JSON.stringify(LIT_COLORS_3D));
check('build: quầng rộng hơn ô sáng 0.75m', citySrc.includes('win.w + 0.75') && citySrc.includes('win.h + 0.75'), 'không thấy w/h + 0.75');
check('build: quầng nằm sau ô sáng (offset 0.06 < 0.07)', citySrc.includes(', 0.06, [warm[0] * LIT_HALO_DIM') && citySrc.includes(', 0.07, warm)'), 'không thấy offset 0.06/0.07');
check('build: ô sáng hơi lớn hơn kính (w + 0.14)', citySrc.includes('win.w + 0.14') && citySrc.includes('win.h + 0.14'), 'không thấy w/h + 0.14');

// ---------- 1. Plan thuần: tỉ lệ + phủ + ấm + deterministic --------------
for (const zone of ZONES) {
  const map = loadZone(zone);
  // Đợt 2 tốc độ: plan đọc từ cache dùng chung (check-plan-cache.mjs)
  // — y hệt gọi live; call determinism (plan2) bên dưới vẫn live.
  const plan = getCachedPlan('city', zone);
  const frac = plan.windows.length ? plan.litWindows.length / plan.windows.length : 0;
  check(`${zone}: tỉ lệ cửa sáng trong [0.30, 0.40]`, frac >= 0.30 && frac <= 0.40, frac.toFixed(3));
  const withWin = new Set(plan.windows.map((w) => w.bIdx));
  const withLit = new Set(plan.litWindows.map((w) => w.bIdx));
  const coverage = withWin.size ? withLit.size / withWin.size : 0;
  check(`${zone}: phủ nhà sáng trong [0.6, 0.97] (đa số sáng, vẫn có nhà tối hẳn)`, coverage >= 0.6 && coverage <= 0.97, coverage.toFixed(3));
  const ws = warmShare(plan);
  check(`${zone}: tỉ lệ cửa vàng ấm trong [0.6, 0.9] (đa số ấm)`, ws >= 0.6 && ws <= 0.9, ws.toFixed(3));
  // Bias đợt 21 (port từ nightrain §1): tầng trệt sáng nhiều hơn tầng
  // trên +0.1 — chỉ tầng trệt đọc được từ góc phố.
  const gWin = plan.windows.filter((w) => w.floor === 0);
  const uWin = plan.windows.filter((w) => w.floor > 0);
  const gLit = plan.litWindows.filter((w) => w.floor === 0).length;
  const uLit = plan.litWindows.filter((w) => w.floor > 0).length;
  const gFrac = gWin.length ? gLit / gWin.length : 0;
  const uFrac = uWin.length ? uLit / uWin.length : 0;
  check(`${zone}: tầng trệt sáng (${gFrac.toFixed(2)}) nhiều hơn tầng trên (${uFrac.toFixed(2)})`, gFrac > uFrac + 0.1, `${gFrac.toFixed(2)} vs ${uFrac.toFixed(2)}`);
  const plan2 = planCityDetails(map);
  check(`${zone}: plan deterministic (load lại y hệt)`,
    plan2.litWindows.length === plan.litWindows.length
    && JSON.stringify(plan2.litWindows.slice(0, 10)) === JSON.stringify(plan.litWindows.slice(0, 10)),
    `lần 1 ${plan.litWindows.length} vs lần 2 ${plan2.litWindows.length}`);
}

// ---------- 2. Build: lit mesh duy nhất, đủ đỉnh, quầng đúng hình học ----
{
  const map = loadZone('hoang-cau');
  // Tầng 1: buildCity3D nhận plans cache bền (check-plan-cache.mjs);
  // mesh vẫn build live (bản powerOut plan live như cũ).
  const plan = getCachedPlan('city', 'hoang-cau');
  const res = buildCity3D(map, undefined, getPlansForBuild('hoang-cau'));
  let litMesh = null;
  let litMeshCount = 0;
  res.group.traverse((o) => {
    if (o.isMesh && o.name === 'lit-windows') { litMesh = o; litMeshCount++; }
  });
  check('build: chỉ 1 lit mesh trong suốt (quầng gộp chung, 0 draw call mới)', litMeshCount === 1, String(litMeshCount));
  // Đợt 2 tốc độ: số đèn từ cache dùng chung (y hệt gọi live).
  const lamps = getCachedPlan('street', 'hoang-cau').props.filter((p) => p.kind === 'lamp').length;
  const expectVerts = plan.litWindows.length * LIT_WINDOW_VERTS + lamps * LAMP_GLOW_VERTS;
  check('build: lit mesh đủ đỉnh (cửa 12 + đèn 30)',
    !!litMesh && litMesh.geometry.attributes.position.count === expectVerts,
    litMesh ? `${litMesh.geometry.attributes.position.count} vs ${expectVerts}` : 'không có lit mesh');
  // Spot-check hình học: 4 góc quầng + 4 góc ô sáng của cửa đầu tiên
  // phải có mặt trong mesh (đúng công thức pushWallQuad, sai số < 1cm
  // — so số trực tiếp, không round chuỗi vì Float32 có thể lệch qua
  // ngưỡng .xx5 của toFixed(2)).
  if (litMesh) {
    const pos = litMesh.geometry.attributes.position.array;
    const cornerHit = (cx, cy, cz) => {
      for (let i = 0; i < pos.length; i += 3) {
        if (Math.abs(pos[i] - cx) < 0.01 && Math.abs(pos[i + 1] - cy) < 0.01 && Math.abs(pos[i + 2] - cz) < 0.01) return true;
      }
      return false;
    };
    const corners = (w, ww, hh, off) => {
      const hw = ww / 2, hh2 = hh / 2;
      const ax = w.x - w.ux * hw + w.nx * off, az = w.z - w.uz * hw + w.nz * off;
      const bx = w.x + w.ux * hw + w.nx * off, bz = w.z + w.uz * hw + w.nz * off;
      return [[ax, w.y - hh2, az], [bx, w.y - hh2, bz], [ax, w.y + hh2, az], [bx, w.y + hh2, bz]];
    };
    const w0 = plan.litWindows[0];
    const haloOk = corners(w0, w0.w + 0.75, w0.h + 0.75, 0.06).every(([x, y, z]) => cornerHit(x, y, z));
    const paneOk = corners(w0, w0.w + 0.14, w0.h + 0.14, 0.07).every(([x, y, z]) => cornerHit(x, y, z));
    check('build: quầng cửa đầu tiên đúng 4 góc (w+0.75, offset 0.06)', haloOk, 'thiếu góc quầng');
    check('build: ô sáng cửa đầu tiên đúng 4 góc (w+0.14, offset 0.07)', paneOk, 'thiếu góc ô sáng');
    res.setNightFactor(1);
    check('build: đêm lit mesh hiện, opacity >= 0.9', litMesh.visible && litMesh.material.opacity >= 0.9, `visible=${litMesh.visible} opacity=${litMesh.material.opacity}`);
    res.setNightFactor(0);
    check('build: ngày lit mesh tắt hẳn', !litMesh.visible, `visible=${litMesh.visible}`);
  }
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- 3. Lưới điện: cắt điện tắt cửa, máy phát sáng lại ------------
{
  const map = loadZone('hoang-cau');
  // Đợt 2 tốc độ: plan không-điện đọc từ cache dùng chung; các biến
  // thể powerOut bên dưới vẫn gọi live như cũ.
  const plan = getCachedPlan('city', 'hoang-cau');
  const dark = planCityDetails(map, { powerOut: true });
  check('blackout plan: 0 cửa sáng', dark.litWindows.length === 0, String(dark.litWindows.length));
  const bIdx = plan.litWindows[0].bIdx;
  const lit = planCityDetails(map, { powerOut: true, poweredBuildings: new Set([bIdx]) });
  check('blackout + máy phát: chỉ nhà được cấp điện giữ cửa sáng',
    lit.litWindows.length > 0 && lit.litWindows.every((w) => w.bIdx === bIdx),
    `${lit.litWindows.length} cửa`);
  const res = buildCity3D(map, { powerOut: true });
  let litMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.name === 'lit-windows') litMesh = o;
  });
  // Đợt 2 tốc độ: số đèn từ cache dùng chung (y hệt gọi live).
  const lamps = getCachedPlan('street', 'hoang-cau').props.filter((p) => p.kind === 'lamp').length;
  check('blackout build: lit mesh chỉ còn quầng đèn đường',
    !!litMesh && litMesh.geometry.attributes.position.count === lamps * LAMP_GLOW_VERTS,
    litMesh ? String(litMesh.geometry.attributes.position.count) : 'không có lit mesh');
  res.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
}

// ---------- 4. Wiring: check cũ cập nhật + autotest + check_all ----------
check('wiring: check_3d_city_assert dùng LIT_WINDOW_VERTS (không còn *6)',
  check3dCity.includes('LIT_WINDOW_VERTS') && !check3dCity.includes('litWindows.length * 6'), '');
check('wiring: check_lights_assert dùng LIT_WINDOW_VERTS (không còn *6)',
  checkLights.includes('LIT_WINDOW_VERTS') && !checkLights.includes('litWindows.length * 6'), '');
check('wiring: check_autotest3d liệt kê nightwindows (nightwindows là test thứ 92)',
  autoSrc.includes("'nightwindows'"), '');
check('wiring: autotest nightwindows tồn tại + đăng ký dispatch',
  autoSrc.includes('async autotestNightwindows()') && autoSrc.includes('nightwindows: () => this.autotestNightwindows()'), '');
check('wiring: check_all đăng ký check_nightwindows3d', checkAll.includes('check_nightwindows3d.mjs'), '');

if (fail > 0) {
  console.log(`check_nightwindows3d: FAILED (${fail} failures, ${total - fail} checks passed)`);
  process.exit(1);
} else {
  console.log(`check_nightwindows3d: PASSED (${total} checks)`);
}
