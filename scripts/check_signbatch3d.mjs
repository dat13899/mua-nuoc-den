// check_signbatch3d.mjs — đợt 29 việc 1/4: batch plate biển tên đường
// theo tên (test 140) + đợt 32 signsplit: chia mỗi batch theo ô 250m
// + đợt 34 signalatlas: THAY THẾ signsplit bằng 1 atlas + 1 InstancedMesh.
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
// - Sau signalatlas (đợt 34): mọi tên vẽ vào 1 canvas atlas duy nhất
//   (1 ô 512×128/tên, 8 cột) + 1 InstancedMesh cho mọi mặt biển, UV
//   từng instance trỏ vào ô của tên mình (aAtlasUV + onBeforeCompile).
//   Group biển còn 1 cột + 1 plate + 1 shop-sign-text = 3 renderable/
//   quận, 1 texture atlas/quận thay vì 83–127 texture rời. Plate luôn
//   vẽ (boundingSphere phủ cả quận) nhưng chỉ là 1 call cho ≤384
//   instance × 2 tri.
// Runtime check (node, no browser): bundle streetsigns3d qua esbuild,
// verify instance matrix của từng mặt biển khớp plan (tọa độ/yaw/
// scale), verify aAtlasUV từng instance khớp ô atlas của tên mình,
// verify bố cục atlas (8 cột, rect không chồng nhau, trong [0,1],
// canvas ≤ 8192), đếm renderable + instance, tính tiết kiệm thật.
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master db3cec1d
// (plate là 111–163 InstancedMesh/(tên, ô), 1 texture/tên, không có
// aAtlasUV).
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
const { planStreetSigns, buildStreetSigns, streetSignAtlasLayout, STREETSIGN_ATLAS_FACE_W, STREETSIGN_ATLAS_FACE_H, STREETSIGN_ATLAS_COLS } = m;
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
  // Mặt biển kỳ vọng theo đúng thứ tự build (signs -> plates -> 2 mặt):
  // tọa độ/yaw/scale + tên (để đối chiếu ô atlas từng instance).
  const expectedFaces = [];
  for (const s of signs) {
    for (const p of s.plates) {
      const nx = Math.sin(p.yaw), nz = Math.cos(p.yaw);
      for (const side of [1, -1]) {
        expectedFaces.push({
          name: p.name,
          x: s.x + nx * 0.012 * side, y: p.y, z: s.z + nz * 0.012 * side,
          yaw: side === 1 ? p.yaw : p.yaw + Math.PI, w: p.w, h: p.h,
        });
      }
    }
  }

  // --- Bố cục atlas (pure, tính được ở node) ---
  const layout = streetSignAtlasLayout([...distinct]);
  check(`${zone}: atlas 8 cột`, layout.cols === STREETSIGN_ATLAS_COLS, `${layout.cols}`);
  check(`${zone}: atlas ${Math.ceil(distinct.size / 8)} hàng cho ${distinct.size} tên`,
    layout.rows === Math.ceil(distinct.size / 8), `${layout.rows}`);
  const canvasW = layout.cols * STREETSIGN_ATLAS_FACE_W;
  const canvasH = layout.rows * STREETSIGN_ATLAS_FACE_H;
  check(`${zone}: canvas atlas ${canvasW}x${canvasH} (mỗi chiều <= 8192)`,
    canvasW <= 8192 && canvasH <= 8192, `${canvasW}x${canvasH}`);
  let rectBad = '';
  {
    const seen = [];
    for (const [name, r] of layout.rects) {
      if (!(r.u0 >= 0 && r.u1 <= 1 && r.v0 >= 0 && r.v1 <= 1 && r.u0 < r.u1 && r.v0 < r.v1)) {
        rectBad = `rect "${name}" ngoài [0,1]: ${JSON.stringify(r)}`; break;
      }
      for (const o of seen) {
        if (r.u0 < o.u1 && o.u0 < r.u1 && r.v0 < o.v1 && o.v0 < r.v1) {
          rectBad = `rect "${name}" chồng rect khác`; break;
        }
      }
      if (rectBad) break;
      seen.push(r);
    }
  }
  check(`${zone}: mọi rect atlas trong [0,1] + không chồng nhau`, rectBad === '', rectBad);

  const built = buildStreetSigns(map);
  check(`${zone}: group biển tên 'street-signs'`, built.group.name === 'street-signs', built.group.name);
  check(`${zone}: plateMeshCount == 1 (1 InstancedMesh atlas cho mọi plate)`,
    built.plateMeshCount === 1, `${built.plateMeshCount}`);
  check(`${zone}: atlasCols/atlasRows khớp bố cục (${layout.cols}x${layout.rows})`,
    built.atlasCols === layout.cols && built.atlasRows === layout.rows,
    `${built.atlasCols}x${built.atlasRows}`);
  // Build trực tiếp (không qua cityMesh) nên group chỉ có cột + plate,
  // chưa có mesh 'shop-sign-text' (cityMesh mới add sau).
  check(`${zone}: group có đúng 2 child: 1 cột + 1 plate atlas (không Mesh rời)`,
    built.group.children.length === 2
    && built.group.children.every((c) => c.isInstancedMesh),
    `${built.group.children.length} children`);
  const poleMesh = built.group.children[0];
  check(`${zone}: cột là 1 InstancedMesh count == số cột`,
    poleMesh && poleMesh.isInstancedMesh && poleMesh.count === signs.length,
    poleMesh ? `count=${poleMesh.count}` : 'không có children[0]');
  const plateMesh = built.group.children[1];
  check(`${zone}: plate là 1 InstancedMesh duy nhất`,
    plateMesh && plateMesh.isInstancedMesh, plateMesh ? 'không phải InstancedMesh' : 'không có children[1]');
  check(`${zone}: tổng instance plate == signs*4 (${signs.length * 4})`,
    plateMesh && plateMesh.count === signs.length * 4, plateMesh ? `${plateMesh.count}` : 'không có plate');
  check(`${zone}: plateCount (instance) == signs*4`,
    built.plateCount === signs.length * 4, `${built.plateCount}`);
  // 1 texture atlas/quận: textureNames vẫn là tập tên khác nhau
  // (không còn 1 texture/tên — chỉ 1 atlas chứa mọi tên).
  check(`${zone}: textureNames == tập tên khác nhau (${distinct.size} tên, không trùng)`,
    built.textureNames.length === distinct.size
    && new Set(built.textureNames).size === distinct.size
    && built.textureNames.every((n) => distinct.has(n)),
    `${built.textureNames.length} tên`);
  // Tiết kiệm thật vs trước batch: renderable trước 1 + 4*signs, sau
  // 1 cột + 1 plate + 1 shop-sign-text = 3 (tính cả shop-sign-text
  // cityMesh add sau) — vẫn ≥ 120/quận.
  const saved = signs.length * 4 + 1 - 3;
  check(`${zone}: tiết kiệm ${saved} renderable/quận (>= 120)`, saved >= 120, `${saved}`);
  // aAtlasUV: 1 attribute instanced vec4 / instance, rect khớp ô
  // atlas của tên mặt biển đó.
  const uvAttr = plateMesh && plateMesh.geometry.getAttribute('aAtlasUV');
  check(`${zone}: plate geometry có attribute instanced aAtlasUV (vec4, count == instance)`,
    !!uvAttr && uvAttr.isInstancedBufferAttribute && uvAttr.itemSize === 4 && uvAttr.count === signs.length * 4,
    uvAttr ? `itemSize=${uvAttr.itemSize} count=${uvAttr.count}` : 'không có aAtlasUV');
  let uvBad = '';
  if (uvAttr) {
    const arr = uvAttr.array;
    for (let i = 0; i < expectedFaces.length; i++) {
      const r = layout.rects.get(expectedFaces[i].name);
      if (!r || !approx(arr[i * 4], r.u0, 1e-6) || !approx(arr[i * 4 + 1], r.v0, 1e-6)
        || !approx(arr[i * 4 + 2], r.u1, 1e-6) || !approx(arr[i * 4 + 3], r.v1, 1e-6)) {
        uvBad = `instance ${i} ("${expectedFaces[i].name}") UV [${arr[i * 4]}, ${arr[i * 4 + 1]}, ${arr[i * 4 + 2]}, ${arr[i * 4 + 3]}] != rect ${JSON.stringify(r)}`;
        break;
      }
    }
  }
  check(`${zone}: aAtlasUV mọi instance khớp ô atlas của tên mình`, uvBad === '', uvBad);
  // Instance matrix từng mặt biển khớp plan theo đúng thứ tự build
  // (tọa độ/yaw/scale y hệt Mesh cũ: offset ±0,012 theo pháp tuyến,
  // yaw hoặc yaw+π, scale w/h).
  let matrixBad = '';
  if (plateMesh) {
    const arr = plateMesh.instanceMatrix.array;
    for (let i = 0; i < expectedFaces.length; i++) {
      const e = arr.subarray(i * 16, i * 16 + 16);
      const t = expectedFaces[i];
      const yaw = Math.atan2(-e[2], e[0]);
      const w = Math.hypot(e[0], e[2]), h = e[5];
      if (!(approx(e[12], t.x, 1e-3) && approx(e[13], t.y, 1e-3) && approx(e[14], t.z, 1e-3)
        && yawEq(yaw, t.yaw) && approx(w, t.w) && approx(h, t.h))) {
        matrixBad = `instance ${i} ("${t.name}") matrix lệch plan`;
        break;
      }
    }
  }
  check(`${zone}: instance matrix mọi plate khớp plan (vị trí/yaw/scale)`, matrixBad === '', matrixBad);
  // Material plate dùng map atlas (ở node không có document nên map
  // null — chỉ pin có đúng 1 material plate duy nhất, không còn
  // 1 material/tên).
  check(`${zone}: plate dùng đúng 1 material duy nhất (không còn 1 material/tên)`,
    !!plateMesh && !!plateMesh.material && !Array.isArray(plateMesh.material), 'material lạ');
  built.dispose();
  console.log(` OK  ${zone}: ${signs.length} cột, ${distinct.size} tên, atlas ${layout.cols}x${layout.rows} (${canvasW}x${canvasH}), 1 plate mesh, tiết kiệm ${saved} renderable`);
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
check('autotest signbatch: 1 plate InstancedMesh atlas + instance == signs*4',
  autoSrc.includes('async autotestSignbatch') && autoSrc.includes('plateMeshes !== 1') && autoSrc.includes('plateInstances !== s.signs * 4'), 'no atlas asserts');
const readme = readFileSync('README.md', 'utf8');
check('README: có mục batch plate biển tên đường', readme.includes('signbatch') && readme.includes('check_signbatch3d.mjs'), 'README not updated');

console.log(`\nsignbatch3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
console.log('ALL SIGNBATCH CHECKS PASSED');
