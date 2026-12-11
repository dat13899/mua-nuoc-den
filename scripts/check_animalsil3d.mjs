// check_animalsil3d.mjs — đợt 28 việc 4/4: thú hoang silhouette
// (test 139).
// - Trước: mỗi loài đúng 1 BoxGeometry đơn màu (thỏ 0,45×0,36×0,6;
//   hươu 0,68×1,05×1,45; nai con 0,45×0,6×0,85; xác 0,6×0,3×1,0) —
//   vật thể thô nhất còn lại trong game.
// - Sau: mỗi loài 1 merged geometry từ nhiều hộp (thân + đầu + 4 chân
//   + tai/sừng/đuôi), vẫn 1 material + 1 InstancedMesh/loài, +0 draw
//   call. Pivot ở tâm thân, bounding box ≈ hộp cũ (đáy hộp = đáy cũ,
//   chân chạm đất đúng như trước) nên pose ngủ (roll π/2) / gặm cỏ
//   (pitch 0,45) áp qua instance matrix vẫn đúng, không chìm/nổi.
//   Tris: 468 → 3.336 (+2.868, toàn scene, ngoài trần quận).
// Runtime check (node, no browser): bundle buildAnimalGeometry qua
// esbuild rồi đo vertex/bounding-box thật trên geometry.
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master b4929a53
// (không có buildAnimalGeometry — thú vẫn là BoxGeometry đơn).
// Run: node scripts/check_animalsil3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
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
const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

const out = join(tmpdir(), 'check-animalsil3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-animalsil3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: animalsil module missing/unbundlable (old code has no buildAnimalGeometry): ${e.message}`);
  process.exit(1);
}
const M = await import(pathToFileURL(out).href);
if (typeof M.buildAnimalGeometry !== 'function' || !M.ANIMAL_SILHOUETTE_PARTS) {
  console.log('FAIL: buildAnimalGeometry / ANIMAL_SILHOUETTE_PARTS missing (animalsil not implemented)');
  process.exit(1);
}
const { buildAnimalGeometry, ANIMAL_SILHOUETTE_PARTS } = M;

// --- 1. Số part mỗi loài (thân+đầu+4 chân+tai/sừng/đuôi) -------------
check('thỏ: 8 part (thân+đầu+2 tai+4 chân)', ANIMAL_SILHOUETTE_PARTS.rabbit.length === 8, String(ANIMAL_SILHOUETTE_PARTS.rabbit.length));
check('hươu: 9 part (thân+đầu+4 chân+2 sừng+đuôi)', ANIMAL_SILHOUETTE_PARTS.deer.length === 9, String(ANIMAL_SILHOUETTE_PARTS.deer.length));
check('nai con: 8 part (thân+đầu+2 tai+4 chân)', ANIMAL_SILHOUETTE_PARTS.fawn.length === 8, String(ANIMAL_SILHOUETTE_PARTS.fawn.length));
check('xác: 6 part (thân+đầu+4 chân xòe)', ANIMAL_SILHOUETTE_PARTS.carcass.length === 6, String(ANIMAL_SILHOUETTE_PARTS.carcass.length));

// --- 2. Geometry đo thật: vertex + bounding box ------------------------
// Hộp cũ (để đối chiếu): thỏ 0,45×0,36×0,6 / hươu 0,68×1,05×1,45 /
// nai 0,45×0,6×0,85 / xác 0,6×0,3×1,0. Đáy hộp mới phải bằng đáy cũ
// (chân chạm đất), x/z trong hộp cũ, đỉnh chỉ được nhô hơn hộp cũ
// tối đa 0,15 (tai thỏ/nai, sừng hươu — đặc điểm nhận dạng loài).
const bboxOf = (geo) => {
  const pos = geo.attributes.position;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  return { minX, minY, minZ, maxX, maxY, maxZ, count: pos.count };
};
const OLD = {
  rabbit: { hx: 0.225, hy: 0.18, hz: 0.30 },
  deer: { hx: 0.34, hy: 0.525, hz: 0.725 },
  fawn: { hx: 0.225, hy: 0.30, hz: 0.425 },
  carcass: { hx: 0.30, hy: 0.15, hz: 0.50 },
};
const EXPECT_VERTS = { rabbit: 8 * 36, deer: 9 * 36, fawn: 8 * 36, carcass: 6 * 36 };
const boxes = {};
for (const kind of ['rabbit', 'deer', 'fawn', 'carcass']) {
  const geo = buildAnimalGeometry(kind);
  const b = bboxOf(geo);
  boxes[kind] = b;
  const o = OLD[kind];
  check(`${kind}: merged geometry ${EXPECT_VERTS[kind]} vertex (non-indexed, ${ANIMAL_SILHOUETTE_PARTS[kind].length} hộp × 36)`,
    b.count === EXPECT_VERTS[kind], String(b.count));
  check(`${kind}: đáy hộp = đáy hộp cũ (${-o.hy}) — chân chạm đất đúng như trước`,
    approx(b.minY, -o.hy, 0.01), String(b.minY.toFixed(3)));
  check(`${kind}: x trong hộp cũ (±${o.hx})`,
    b.minX >= -o.hx - 0.01 && b.maxX <= o.hx + 0.01, `[${b.minX.toFixed(2)}, ${b.maxX.toFixed(2)}]`);
  check(`${kind}: z trong hộp cũ (±${o.hz})`,
    b.minZ >= -o.hz - 0.01 && b.maxZ <= o.hz + 0.01, `[${b.minZ.toFixed(2)}, ${b.maxZ.toFixed(2)}]`);
  check(`${kind}: đỉnh nhô hơn hộp cũ tối đa 0,15 (tai/sừng)`,
    b.maxY <= o.hy + 0.15, String(b.maxY.toFixed(3)));
  check(`${kind}: pivot ở tâm thân — bbox đối xứng x (đầu +Z, không lệch ngang)`,
    approx(b.minX + b.maxX, 0, 0.02), `${b.minX.toFixed(2)}..${b.maxX.toFixed(2)}`);
}
// Tổng tris: thỏ 9×96 + hươu 6×108 + nai 4×96 + xác 20×72 = 3.336
// (cũ 39 hộp × 12 = 468) — tăng +2.868, ngoài trần quận.
const totalTris = 9 * (boxes.rabbit.count / 3) + 6 * (boxes.deer.count / 3)
  + 4 * (boxes.fawn.count / 3) + 20 * (boxes.carcass.count / 3);
check('tổng tris silhouette 4 loài = 3.336 (cũ 468, +2.868, ngoài trần quận)',
  totalTris === 3336, String(totalTris));
// Sừng hươu ngả sau (đặc điểm nhận dạng theo mẫu): tiltX -0,30 cả 2 sừng.
const deerAntlers = ANIMAL_SILHOUETTE_PARTS.deer.filter((p) => p.tiltX !== undefined);
check('hươu: đúng 2 sừng ngả sau (tiltX -0,30)',
  deerAntlers.length === 2 && deerAntlers.every((p) => approx(p.tiltX, -0.30)), JSON.stringify(deerAntlers.map((p) => p.tiltX)));

// --- 3. Wiring: vẫn 4 InstancedMesh, cùng slot/màu/culling ------------
const worldSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const countOcc = (src, sub) => (src.split(sub).length - 1);
check('thú: 4 loài dùng buildAnimalGeometry (rabbit/deer/fawn/carcass)',
  worldSrc.includes("buildAnimalGeometry('rabbit')") && worldSrc.includes("buildAnimalGeometry('deer')")
  && worldSrc.includes("buildAnimalGeometry('fawn')") && worldSrc.includes("buildAnimalGeometry('carcass')"), '');
check('thú: không còn BoxGeometry đơn cho thú (hộp nâu đã thay bằng silhouette)',
  !worldSrc.includes('new THREE.BoxGeometry(0.45, 0.36, 0.6)')
  && !worldSrc.includes('new THREE.BoxGeometry(0.68, 1.05, 1.45)')
  && !worldSrc.includes('new THREE.BoxGeometry(0.45, 0.6, 0.85)')
  && !worldSrc.includes('new THREE.BoxGeometry(0.6, 0.3, 1.0)'), '');
check('thú: world3d.ts vẫn đúng 4 InstancedMesh (thỏ/hươu/nai/xác), không thêm mesh',
  countOcc(worldSrc, 'new THREE.InstancedMesh') === 4, String(countOcc(worldSrc, 'new THREE.InstancedMesh')));
check('thú: slot giữ nguyên thỏ 9 / hươu 6 / nai 4 / xác 20',
  worldSrc.includes('MAX_RABBITS = 9') && worldSrc.includes('MAX_DEER = 6')
  && worldSrc.includes('MAX_FAWNS = 4') && worldSrc.includes('MAX_CARCASSES = 20'), '');
check('thú: đúng 4 dòng frustumCulled = false trong world3d.ts (giữ như wildcull)',
  countOcc(worldSrc, 'frustumCulled = false') === 4, String(countOcc(worldSrc, 'frustumCulled = false')));
check('thú: màu giữ nguyên thỏ 0xb89c78 / hươu 0x9c6b3c / nai 0xb0824f / xác 0x6b2d1e',
  worldSrc.includes('color: 0xb89c78') && worldSrc.includes('color: 0x9c6b3c')
  && worldSrc.includes('color: 0xb0824f') && worldSrc.includes('color: 0x6b2d1e'), '');
check('thú: LivingWorld3D expose animalMeshes getter (thỏ/hươu/nai/xác) cho autotest',
  worldSrc.includes('get animalMeshes()')
  && worldSrc.includes('rabbit: this.rabbitMesh, deer: this.deerMesh, fawn: this.fawnMesh, carcass: this.carcassMesh'), '');

// --- 4. Autotest animalsil (test thứ 139) -------------------------------
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
check('autotest: có test animalsil (NAMES + dispatch + method)',
  autoSrc.includes("'animalsil',") && autoSrc.includes('animalsil: () => this.autotestAnimalsil()')
  && autoSrc.includes('async autotestAnimalsil()'), '');
const animalsilMethod = autoSrc.slice(autoSrc.indexOf('async autotestAnimalsil()'));
check('autotest: test pin geometry silhouette (vertex count + bbox đáy) thay vì hộp đơn',
  animalsilMethod.includes('attributes.position.count') && animalsilMethod.includes('frustumCulled'), '');
check('autotest: test verify tư thế gặm cỏ (pitch 0,45) + ngủ (roll π/2) bằng matrix thật',
  animalsilMethod.includes('graze') && animalsilMethod.includes('sleep')
  && animalsilMethod.includes('π/2'), '');
check('autotest: test giữ khung kiểm mắt 60s như wildcull (showcase + marker cho driver chụp)',
  animalsilMethod.includes('while (Date.now() - t0 < 60000)') && animalsilMethod.includes('autotestSleep(300)')
  && animalsilMethod.includes('showcase đang chạy'), '');
check('wiring: check_autotest3d liệt kê animalsil (test thứ 139)',
  checkAutotest.includes("'animalsil'"), '');

// --- 5. Đăng ký check_all + README ---------------------------------------
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
check('check_all: đăng ký check_animalsil3d.mjs',
  checkAll.includes('check_animalsil3d.mjs'), '');
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checksCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);
const readme = readFileSync('README.md', 'utf8');
check('README: có mục thú hoang silhouette',
  readme.includes('animalsil') && readme.includes('check_animalsil3d.mjs'), 'README not updated');

console.log(`\nanimalsil3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
