// check_signbatch3d.mjs — đợt 29 việc 1/4: batch plate biển tên đường
// theo tên (test 140).
// - Trước: mỗi biển 2 mặt = 4 Mesh rời/cột (48 cột -> 192 Mesh/quận,
//   193 renderable kể cả cột) — mỗi Mesh là 1 real draw call khi
//   vào frustum, drawCallsEst không bắt được (group biển chỉ là 1
//   child của group thành phố).
// - Sau: 1 InstancedMesh/tên đường (52-63 tên/quận), mỗi mặt biển =
//   1 instance (vị trí + yaw + scale y hệt Mesh cũ) — renderable
//   còn 1 cột + 52-63 plate + 1 shop-sign-text = 53-64/quận,
//   tiết kiệm ~129-140 real draw call/quận, +0 tris.
// Runtime check (node, no browser): bundle streetsigns3d qua esbuild,
// verify instance matrix của từng mặt biển khớp plan (tọa độ/yaw/
// scale), đếm renderable + instance, tính tiết kiệm thật trên map.
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 23ee5cfd
// (plate là Mesh rời, không có InstancedMesh theo tên).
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
const { planStreetSigns, buildStreetSigns } = m;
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

  const built = buildStreetSigns(map);
  check(`${zone}: group biển tên 'street-signs'`, built.group.name === 'street-signs', built.group.name);
  // Build trực tiếp (không qua cityMesh) nên group chỉ có cột + plate,
  // chưa có mesh 'shop-sign-text' (cityMesh mới add sau).
  check(`${zone}: group có 1 cột + N plate InstancedMesh (không Mesh rời)`,
    built.group.children.length === 1 + distinct.size
    && built.group.children.every((c) => c.isInstancedMesh),
    `${built.group.children.length} children, ${distinct.size} tên`);
  const poleMesh = built.group.children[0];
  check(`${zone}: cột là 1 InstancedMesh count == số cột`,
    poleMesh && poleMesh.isInstancedMesh && poleMesh.count === signs.length,
    poleMesh ? `count=${poleMesh.count}` : 'không có children[0]');
  const plateMeshes = built.group.children.slice(1);
  check(`${zone}: ${distinct.size} plate InstancedMesh (1/tên)`,
    plateMeshes.length === distinct.size, `${plateMeshes.length}`);
  let plateInstances = 0;
  for (const pm of plateMeshes) plateInstances += pm.count;
  check(`${zone}: tổng instance plate == signs*4 (${signs.length * 4})`,
    plateInstances === signs.length * 4, `${plateInstances}`);
  check(`${zone}: plateCount (instance) == signs*4`,
    built.plateCount === signs.length * 4, `${built.plateCount}`);
  // Mỗi plate InstancedMesh dùng 1 material riêng (theo tên) + chung 1 geometry.
  check(`${zone}: mỗi tên 1 material riêng (không dùng chung material)`,
    new Set(plateMeshes.map((pm) => pm.material)).size === distinct.size,
    `${new Set(plateMeshes.map((pm) => pm.material)).size} material`);
  check(`${zone}: mọi plate InstancedMesh chung 1 PlaneGeometry`,
    new Set(plateMeshes.map((pm) => pm.geometry)).size === 1,
    `${new Set(plateMeshes.map((pm) => pm.geometry)).size} geometry`);
  // Tiết kiệm thật: renderable trước 1 + 4*signs, sau 1 + distinct.
  const saved = signs.length * 4 - distinct.size;
  check(`${zone}: tiết kiệm ${saved} renderable/quận (>= 120)`, saved >= 120, `${saved}`);
  // Instance matrix từng mặt biển khớp plan (tọa độ/yaw/scale y hệt
  // Mesh cũ: offset ±0,012 theo pháp tuyến, yaw hoặc yaw+π, scale w/h).
  const expected = new Map();
  for (const s of signs) {
    for (const p of s.plates) {
      const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
      for (const side of [1, -1]) {
        const list = expected.get(p.name) ?? [];
        list.push({
          x: s.x + nx * 0.012 * side, y: p.y, z: s.z + nz * 0.012 * side,
          yaw: side === 1 ? p.yaw : p.yaw + Math.PI, w: p.w, h: p.h,
        });
        expected.set(p.name, list);
      }
    }
  }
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
    // Tìm tên của mesh này: khớp tập instance với tập expected của 1 tên.
    let matchedName = '';
    for (const [name, list] of expected) {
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
      if (okAll) { matchedName = name; break; }
    }
    if (!matchedName) { matrixBad = `plate InstancedMesh count=${pm.count} không khớp matrix của tên nào`; break; }
  }
  check(`${zone}: instance matrix mọi plate khớp plan (vị trí/yaw/scale)`, matrixBad === '', matrixBad);
  built.dispose();
  console.log(` OK  ${zone}: ${signs.length} cột, ${distinct.size} tên, tiết kiệm ${saved} renderable`);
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
check('autotest signbatch: đếm plate InstancedMesh theo tên + instance == signs*4',
  autoSrc.includes('async autotestSignbatch') && autoSrc.includes('plateMeshes !== s.names') && autoSrc.includes('plateInstances !== s.signs * 4'), 'no batch asserts');
const readme = readFileSync('README.md', 'utf8');
check('README: có mục batch plate biển tên đường', readme.includes('signbatch') && readme.includes('check_signbatch3d.mjs'), 'README not updated');

console.log(`\nsignbatch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
console.log('ALL SIGNBATCH CHECKS PASSED');
