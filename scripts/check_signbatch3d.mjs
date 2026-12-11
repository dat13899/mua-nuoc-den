// check_signbatch3d.mjs — đợt 29 việc 1/4: batch plate biển tên đường
// theo tên (test 140) + đợt 32 signsplit: chia mỗi batch theo ô 250m.
// - Trước batch: mỗi biển 2 mặt = 4 Mesh rời/cột (48 cột -> 192 Mesh/quận,
//   193 renderable kể cả cột) — mỗi Mesh là 1 real draw call khi
//   vào frustum, drawCallsEst không bắt được (group biển chỉ là 1
//   child của group thành phố).
// - Sau batch theo tên: 1 InstancedMesh/tên đường (52-63 tên/quận),
//   renderable còn 1 cột + 52-63 plate + 1 shop-sign-text = 53-64/quận
//   — nhưng boundingSphere mỗi mesh phủ cả quận nên không bao giờ bị
//   frustum-cull, live call ở góc chơi thường gần như không giảm.
// - Sau signsplit: 1 InstancedMesh/(tên, ô 250m) (111-163/quận),
//   renderable worst-case 1 + 111-163 + 1 = 113-165/quận (vẫn dưới
//   193 trước batch), mỗi mesh chỉ phủ 1 ô nên ngoài frustum được
//   cull; instance/texture không đổi.
// Runtime check (node, no browser): bundle streetsigns3d qua esbuild,
// verify instance matrix của từng mặt biển khớp plan (tọa độ/yaw/
// scale), đếm renderable + instance, tính tiết kiệm thật trên map,
// verify mọi instance trong 1 mesh cùng 1 ô + boundingSphere mesh
// gọn trong ô (bán kính < 200m — nửa đường chéo ô 250m ≈ 177m).
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master d08c33e3
// (plate là 1 InstancedMesh/tên, chưa chia theo ô).
// Run: node scripts/check_signbatch3d.mjs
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
  else { fail++; console.log(`FAIL  ${name} (got ${got})`); }
};
const approx = (a, b, eps = 1e-5) => Math.abs(a - b) < eps;
const normYaw = (y) => {
  let v = y % (Math.PI * 2);
  if (v > Math.PI) v -= Math.PI * 2;
  if (v < -Math.PI) v += Math.PI * 2;
  return v;
};
const yawEq = (a, b) => approx(normYaw(a - b), 0, 1e-5);

const out = join(tmpdir(), 'check-signbatch3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-streetsigns3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { planStreetSigns, buildStreetSigns, signCellKey } = m;
if (typeof planStreetSigns !== 'function' || typeof buildStreetSigns !== 'function') {
  console.log('FAIL: planStreetSigns/buildStreetSigns missing from streetsigns3d.ts');
  process.exit(1);
}

const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
for (const zone of ZONES) {
  const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
  const signs = planStreetSigns(map);
  const distinct = new Set();
  for (const s of signs) for (const p of s.plates) distinct.add(p.name);
  // Mặt biển kỳ vọng, gom theo (tên, ô 250m) — khóa mesh sau chia.
  const expected = new Map();
  for (const s of signs) {
    for (const p of s.plates) {
      const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
      for (const side of [1, -1]) {
        const fx = s.x + nx * 0.012 * side, fz = s.z + nz * 0.012 * side;
        const key = `${p.name}\n${signCellKey(fx, fz)}`;
        const list = expected.get(key) ?? [];
        list.push({
          x: fx, y: p.y, z: fz,
          yaw: side === 1 ? p.yaw : p.yaw + Math.PI, w: p.w, h: p.h,
        });
        expected.set(key, list);
      }
    }
  }
  const meshCount = expected.size;

  const built = buildStreetSigns(map);
  check(`${zone}: group biển tên 'street-signs'`, built.group.name === 'street-signs', built.group.name);
  check(`${zone}: plateMeshCount == số cặp (tên, ô 250m)`,
    built.plateMeshCount === meshCount, `${built.plateMeshCount} vs ${meshCount}`);
  // Build trực tiếp (không qua cityMesh) nên group chỉ có cột + plate,
  // chưa có mesh 'shop-sign-text' (cityMesh mới add sau).
  check(`${zone}: group có 1 cột + N plate InstancedMesh (không Mesh rời)`,
    built.group.children.length === 1 + meshCount
    && built.group.children.every((c) => c.isInstancedMesh),
    `${built.group.children.length} children, ${meshCount} mesh (tên, ô)`);
  const poleMesh = built.group.children[0];
  check(`${zone}: cột là 1 InstancedMesh count == số cột`,
    poleMesh && poleMesh.isInstancedMesh && poleMesh.count === signs.length,
    poleMesh ? `count=${poleMesh.count}` : 'không có children[0]');
  const plateMeshes = built.group.children.slice(1);
  check(`${zone}: ${meshCount} plate InstancedMesh (1/(tên, ô 250m))`,
    plateMeshes.length === meshCount, `${plateMeshes.length}`);
  let plateInstances = 0;
  for (const pm of plateMeshes) plateInstances += pm.count;
  check(`${zone}: tổng instance plate == signs*4 (${signs.length * 4})`,
    plateInstances === signs.length * 4, `${plateInstances}`);
  check(`${zone}: plateCount (instance) == signs*4`,
    built.plateCount === signs.length * 4, `${built.plateCount}`);
  // Mỗi tên 1 material riêng (dùng chung cho mọi mesh cùng tên trong
  // các ô khác nhau); mỗi mesh dùng đúng material của tên mình.
  check(`${zone}: mỗi tên 1 material riêng (mesh cùng tên share material)`,
    new Set(plateMeshes.map((pm) => pm.material)).size === distinct.size,
    `${new Set(plateMeshes.map((pm) => pm.material)).size} material, ${distinct.size} tên`);
  check(`${zone}: mọi plate InstancedMesh chung 1 PlaneGeometry`,
    new Set(plateMeshes.map((pm) => pm.geometry)).size === 1,
    `${new Set(plateMeshes.map((pm) => pm.geometry)).size} geometry`);
  // Tiết kiệm thật vs trước batch: renderable trước 1 + 4*signs, sau
  // 1 + số mesh (tên, ô) — vẫn ≥ 120/quận dù mesh tăng so với batch tên.
  const saved = signs.length * 4 - meshCount;
  check(`${zone}: tiết kiệm ${saved} renderable/quận (>= 120)`, saved >= 120, `${saved}`);
  // Mọi instance trong 1 mesh cùng 1 ô 250m (điều kiện để culling
  // theo ô có tác dụng) + boundingSphere mesh gọn trong ô.
  let cellBad = '';
  let sphereBad = '';
  for (const pm of plateMeshes) {
    const arr = pm.instanceMatrix.array;
    const cells = new Set();
    for (let i = 0; i < pm.count; i++) {
      cells.add(signCellKey(arr[i * 16 + 12], arr[i * 16 + 14]));
    }
    if (cells.size !== 1) { cellBad = `mesh count=${pm.count} trải ${cells.size} ô`; break; }
    if (typeof pm.computeBoundingSphere === 'function') pm.computeBoundingSphere();
    const r = pm.boundingSphere ? pm.boundingSphere.radius : NaN;
    if (!(r < 200)) { sphereBad = `mesh count=${pm.count} boundingSphere r=${r}`; break; }
  }
  check(`${zone}: mọi instance trong 1 plate mesh cùng 1 ô 250m`, cellBad === '', cellBad);
  check(`${zone}: boundingSphere mỗi plate mesh < 200m (gọn trong 1 ô)`, sphereBad === '', sphereBad);
  // Instance matrix từng mặt biển khớp plan (tọa độ/yaw/scale y hệt
  // Mesh cũ: offset ±0,012 theo pháp tuyến, yaw hoặc yaw+π, scale w/h).
  let matrixBad = '';
  for (const pm of plateMeshes) {
    const arr = pm.instanceMatrix.array;
    const got = [];
    for (let i = 0; i < pm.count; i++) {
      const e = arr.subarray(i * 16, i * 16 + 16);
      got.push({
        x: e[12], y: e[13], z: e[14],
        yaw: Math.atan2(-e[2], e[0]),
        w: Math.hypot(e[0], e[2]), h: e[5],
      });
    }
    // Tìm (tên, ô) của mesh này: khớp tập instance với tập expected
    // của đúng 1 bucket (cùng số lượng + cùng tọa độ/yaw/scale).
    let matchedKey = '';
    for (const [key, list] of expected) {
      if (list.length !== got.length) continue;
      const used = new Array(list.length).fill(false);
      let okAll = true;
      for (const g of got) {
        let found = false;
        for (let k = 0; k < list.length; k++) {
          if (used[k]) continue;
          const t = list[k];
          // Tọa độ so với 1e-3 (1mm): instanceMatrix là Float32Array
          // nên tọa độ ~±1000m sai số làm tròn tới ~3e-5 (đo thật);
          // yaw/w/h so với 1e-5 (sai số ~1e-7, đo thật).
          if (approx(g.x, t.x, 1e-3) && approx(g.y, t.y, 1e-3) && approx(g.z, t.z, 1e-3)
            && yawEq(g.yaw, t.yaw) && approx(g.w, t.w) && approx(g.h, t.h)) {
            used[k] = true; found = true; break;
          }
        }
        if (!found) { okAll = false; break; }
      }
      if (okAll) { matchedKey = key; break; }
    }
    if (!matchedKey) { matrixBad = `plate InstancedMesh count=${pm.count} không khớp matrix của (tên, ô) nào`; break; }
  }
  check(`${zone}: instance matrix mọi plate khớp plan (vị trí/yaw/scale)`, matrixBad === '', matrixBad);
  built.dispose();
  console.log(` OK  ${zone}: ${signs.length} cột, ${distinct.size} tên, ${meshCount} mesh (tên, ô), tiết kiệm ${saved} renderable`);
}

// --- Wiring: check_all + autotest + README --------------------------------
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
check('check_all đăng ký check_signbatch3d.mjs', checkAll.includes('check_signbatch3d.mjs'), 'not registered');
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checksCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
check('check_autotest3d liệt kê signbatch (test 140)', checkAutotest.includes("'signbatch'"), 'not listed');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
check("autotest signbatch: AUTOTEST_NAMES có signbatch (membership, không pin thứ tự đuôi)",
  autoSrc.includes("  'signbatch',"), 'not in AUTOTEST_NAMES');
check('autotest signbatch: dispatch có signbatch',
  autoSrc.includes('signbatch: () => this.autotestSignbatch()'), 'no dispatch');
check('autotest signbatch: đo renderer.info.render.calls thật (không tin drawCallsEst)',
  autoSrc.includes('async autotestSignbatch') && autoSrc.includes('renderer.info.render.calls'), 'no live-calls read');
check('autotest signbatch: đếm plate InstancedMesh theo (tên, ô 250m) + instance == signs*4',
  autoSrc.includes('async autotestSignbatch') && autoSrc.includes('plateMeshes !== s.plateMeshesExpected') && autoSrc.includes('plateInstances !== s.signs * 4'), 'no batch asserts');
const readme = readFileSync('README.md', 'utf8');
check('README: có mục batch plate biển tên đường', readme.includes('signbatch') && readme.includes('check_signbatch3d.mjs'), 'README not updated');

console.log(`\nsignbatch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
console.log('ALL SIGNBATCH CHECKS PASSED');
