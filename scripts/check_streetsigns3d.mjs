// Biển tên đường Hà Nội 3D (loop8-streetsigns) — cột đỏ-trắng ở ngã
// rẽ, 2 biển xanh chữ trắng + logo Hà Nội, tên thật từ dữ liệu OSM.
// Pure-logic self-check (node, no browser): bundles
// src/renderer3d/streetsigns3d.ts with esbuild and asserts the plan
// against the real map JSONs + the canvas drawing with a stub ctx.
// Run: node scripts/check_streetsigns3d.mjs
// Fail-on-old: FAILS on master f6395bd (no streetsigns3d.ts at all).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-streetsigns3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-streetsigns3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (streetsigns3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  STREETSIGN_MAX_PER_ZONE, STREETSIGN_MIN_SPACING_M,
  STREETSIGN_ATLAS_FACE_W, STREETSIGN_ATLAS_FACE_H, STREETSIGN_ATLAS_COLS,
  streetSignAtlasLayout,
  planStreetSigns, buildStreetSigns, splitStreetName,
  drawStreetSignFace, drawPoleBands,
  distToSegment, pointInPoly, insideAnyWater,
} = m;
if (typeof planStreetSigns !== 'function' || typeof buildStreetSigns !== 'function') {
  console.log('FAIL: planStreetSigns/buildStreetSigns missing from src/renderer3d/streetsigns3d.ts (street signs not implemented)');
  process.exit(1);
}
assert(STREETSIGN_MAX_PER_ZONE === 96, `cap is 96/zone (got ${STREETSIGN_MAX_PER_ZONE})`);
assert(STREETSIGN_MIN_SPACING_M === 40, `min spacing is 40m (got ${STREETSIGN_MIN_SPACING_M})`);
// Đợt 34 signalatlas: 1 atlas/quận, mỗi tên 1 ô 512×128, 8 cột.
assert(STREETSIGN_ATLAS_FACE_W === 512 && STREETSIGN_ATLAS_FACE_H === 128, `atlas face is 512x128 (got ${STREETSIGN_ATLAS_FACE_W}x${STREETSIGN_ATLAS_FACE_H})`);
assert(STREETSIGN_ATLAS_COLS === 8, `atlas has 8 cols (got ${STREETSIGN_ATLAS_COLS})`);
{
  const lay = streetSignAtlasLayout(['Phố A', 'Đường B', 'Phố C']);
  assert(lay.cols === 8 && lay.rows === 1 && lay.rects.size === 3, 'atlas layout 3 tên -> 8x1, 3 rect');
  const rA = lay.rects.get('Phố A');
  // Tên sort alphabetically: 'Phố A' < 'Phố C' < 'Đường B' (UTF-16:
  // 'P' < 'Đ') nên 'Phố A' ở ô (0,0), 'Đường B' ở ô (2,0).
  assert(!!rA && rA.u0 < rA.u1 && rA.v0 < rA.v1, 'atlas rect Phố A trong [0,1]');
  assert(lay.rects.get('Đường B').u0 > lay.rects.get('Phố C').u0, 'atlas xếp theo tên đã sort');
}

// ---------- splitStreetName ----------
assert(JSON.stringify(splitStreetName('Phố Nguyễn Đình Thi')) === JSON.stringify({ prefix: 'PHỐ', rest: 'NGUYỄN ĐÌNH THI' }), 'split "Phố Nguyễn Đình Thi"');
assert(JSON.stringify(splitStreetName('Đường Thanh Niên')) === JSON.stringify({ prefix: 'ĐƯỜNG', rest: 'THANH NIÊN' }), 'split "Đường Thanh Niên"');
assert(JSON.stringify(splitStreetName('Ngõ 113 Phố Hoàng Cầu')) === JSON.stringify({ prefix: 'NGÕ', rest: '113 PHỐ HOÀNG CẦU' }), 'split ngõ name');
assert(splitStreetName('Đường Láng').rest === 'LÁNG', 'split short name');

// ---------- stub canvas ctx (records drawing calls) ----------
function stubCtx() {
  const calls = { fills: [], strokes: [], texts: [], arcs: 0 };
  return {
    calls,
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', textBaseline: '',
    fillRect(x, y, w, h) { calls.fills.push({ style: this.fillStyle, x, y, w, h }); },
    strokeRect(x, y, w, h) { calls.strokes.push({ style: this.strokeStyle, x, y, w, h }); },
    beginPath() {}, arc() { calls.arcs++; }, stroke() {},
    fillText(t) { calls.texts.push(String(t)); },
    measureText(t) { return { width: String(t).length * 14 }; },
  };
}

// Biển vẽ đúng mẫu Hà Nội: nền xanh, viền trắng, logo tròn, chữ trắng.
{
  const ctx = stubCtx();
  drawStreetSignFace(ctx, 'Phố Nguyễn Đình Thi', 1024, 256);
  assert(ctx.calls.fills.some((f) => f.style === '#0d4da1' && f.w === 1024 && f.h === 256), 'sign face: blue background fills the canvas');
  assert(ctx.calls.strokes.some((s) => s.style === '#ffffff'), 'sign face: white border stroke');
  assert(ctx.calls.arcs >= 1, 'sign face: round Hanoi logo (arc drawn)');
  assert(ctx.calls.texts.includes('PHỐ'), 'sign face: small "PHỐ" prefix drawn');
  assert(ctx.calls.texts.includes('NGUYỄN ĐÌNH THI'), 'sign face: big name drawn');
  assert(!ctx.calls.texts.some((t) => /Thanh Niên|Phạm Hùng/i.test(t)), 'sign face: no hardcoded sample name drawn');
}
// Cột vẽ đúng sọc đỏ-trắng xen kẽ (4 khoang, đỏ trên cùng).
{
  const ctx = stubCtx();
  drawPoleBands(ctx, 64, 256);
  const reds = ctx.calls.fills.filter((f) => f.style === '#d8232a').length;
  const whites = ctx.calls.fills.filter((f) => f.style === '#f5f5f5').length;
  assert(reds === 2 && whites === 2, `pole bands: 2 red + 2 white bands (got ${reds} red / ${whites} white)`);
  assert(ctx.calls.fills[0].style === '#d8232a', 'pole bands: red on top');
}

// ---------- per-zone plan checks over the real map data ----------
const ZONES = ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai'];
const roadSegs = (map) => {
  const segs = [];
  for (const r of map.roads ?? []) {
    const pts = r.pts ?? [];
    for (let i = 0; i + 1 < pts.length; i++) {
      segs.push({ x1: pts[i][0], z1: pts[i][1], x2: pts[i + 1][0], z2: pts[i + 1][1], w: r.w ?? 6, name: (r.name ?? '').trim(), type: r.type });
    }
  }
  return segs;
};
const nearestRoad = (segs, x, z) => {
  let best = Infinity, bw = 6;
  for (const s of segs) {
    const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
    if (d < best) { best = d; bw = s.w; }
  }
  return { d: best, halfW: bw / 2 };
};
// Hướng đường qua nút giao = trung bình các đoạn CÙNG TÊN nối vào
// nút (hướng ra khỏi nút) — cùng định nghĩa plan dùng.
const roadDirNear = (segs, name, jx, jz) => {
  let sx = 0, sz = 0, n = 0;
  for (const s of segs) {
    if (s.name !== name) continue;
    const d1 = Math.hypot(s.x1 - jx, s.z1 - jz);
    const d2 = Math.hypot(s.x2 - jx, s.z2 - jz);
    if (Math.min(d1, d2) > 1) continue;
    const len = Math.hypot(s.x2 - s.x1, s.z2 - s.z1) || 1;
    // Hướng ra khỏi nút, lật cho cùng chiều với đoạn đầu tiên
    // (đường thẳng qua nút có đoạn vào/ra ngược nhau, cộng thẳng
    // sẽ triệt tiêu — cùng cách plan tính).
    let vx = (d1 <= d2 ? s.x2 - s.x1 : s.x1 - s.x2) / len;
    let vz = (d1 <= d2 ? s.z2 - s.z1 : s.z1 - s.z2) / len;
    if (n > 0 && vx * sx + vz * sz < 0) { vx = -vx; vz = -vz; }
    sx += vx; sz += vz; n++;
  }
  const l = Math.hypot(sx, sz) || 1;
  return { dx: sx / l, dz: sz / l, d: n === 0 ? Infinity : 0 };
};

for (const zone of ZONES) {
  const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
  const roadNames = new Set((map.roads ?? []).map((r) => (r.name ?? '').trim()).filter(Boolean));
  const segs = roadSegs(map);
  // Node chung của ≥2 đường có tên (làm tròn 0,1m — cùng cách plan làm).
  const nodeNames = new Map();
  for (const r of map.roads ?? []) {
    const name = (r.name ?? '').trim();
    if (!name) continue;
    for (const [x, y] of r.pts ?? []) {
      const k = `${Math.round(x * 10)},${Math.round(y * 10)}`;
      const s = nodeNames.get(k) ?? new Set();
      s.add(name);
      nodeNames.set(k, s);
    }
  }
  const nodeList = [...nodeNames.entries()].map(([k, names]) => {
    const [x, z] = k.split(',').map((v) => Number(v) / 10);
    return { x, z, names };
  });

  const signs = planStreetSigns(map);
  assert(signs.length > 0, `${zone}: at least 1 sign planned (got 0)`);
  assert(signs.length <= STREETSIGN_MAX_PER_ZONE, `${zone}: ${signs.length} signs <= cap ${STREETSIGN_MAX_PER_ZONE}`);
  assert(signs.length >= 20, `${zone}: ${signs.length} signs >= 20 (major junctions should be plentiful)`);

  // Deterministic: plan lại phải giống hệt.
  const again = planStreetSigns(map);
  assert(JSON.stringify(signs) === JSON.stringify(again), `${zone}: plan is deterministic`);

  const distinctNames = new Set();
  for (const s of signs) {
    assert(s.plates.length === 2, `${zone}: sign at (${s.x.toFixed(1)}, ${s.z.toFixed(1)}) has exactly 2 plates`);
    const [pA, pB] = s.plates;
    assert(pA.name !== pB.name, `${zone}: the 2 plates name different roads (${pA.name} vs ${pB.name})`);
    for (const p of s.plates) {
      distinctNames.add(p.name);
      assert(roadNames.has(p.name), `${zone}: plate name "${p.name}" exists in the map road data (no invented names)`);
      assert(p.prefix === splitStreetName(p.name).prefix && p.rest === splitStreetName(p.name).rest,
        `${zone}: plate prefix/rest match splitStreetName for "${p.name}"`);
      // Biển quay đúng hướng đường nó chỉ: trục dài // hướng đoạn đường gần nút giao nhất.
      const rd = roadDirNear(segs, p.name, s.junctionX, s.junctionZ);
      assert(rd.d < 30, `${zone}: road "${p.name}" passes near junction (${rd.d.toFixed(1)}m)`);
      const parallel = Math.abs(p.dirX * rd.dx + p.dirZ * rd.dz);
      assert(parallel > 0.86, `${zone}: plate "${p.name}" parallel to its road (cos=${parallel.toFixed(2)})`);
      assert(Math.abs(Math.hypot(p.dirX, p.dirZ) - 1) < 0.01, `${zone}: plate dir is unit for "${p.name}"`);
    }
    // Cột đứng đúng nút giao 2 đường có tên (cả 2 tên biển đều gặp nhau tại 1 node gần cột).
    const j = nodeList.find((n) => n.names.has(pA.name) && n.names.has(pB.name)
      && Math.hypot(n.x - s.junctionX, n.z - s.junctionZ) < 1
      && Math.hypot(n.x - s.x, n.z - s.z) < 12);
    assert(Boolean(j), `${zone}: pole for "${pA.name}" + "${pB.name}" stands at their real junction`);
    // Cột ở mép đường, không chắn lòng đường / nhà / nước.
    const nr = nearestRoad(segs, s.x, s.z);
    assert(nr.d >= nr.halfW + 0.5, `${zone}: pole ${nr.d.toFixed(1)}m from road centreline (half-width ${nr.halfW.toFixed(1)}m + 0.5m)`);
    assert(!map.buildings.some((b) => pointInPoly(s.x, s.z, b.poly)), `${zone}: pole not inside a building`);
    assert(!insideAnyWater(map, s.x, s.z), `${zone}: pole not in water`);
    // Biển trên cao ngang tầm mắt, biển trên là đường lớn hơn (plate[0] trước).
    assert(pA.y > pB.y && pA.y >= 2.5 && pB.y >= 1.9, `${zone}: plates stacked at readable heights (${pA.y}m / ${pB.y}m)`);
  }
  // Cột cách nhau đủ xa (rải đều).
  for (let i = 0; i < signs.length; i++) {
    for (let k = i + 1; k < signs.length; k++) {
      assert(Math.hypot(signs[i].x - signs[k].x, signs[i].z - signs[k].z) >= STREETSIGN_MIN_SPACING_M - 0.01,
        `${zone}: signs ${i} and ${k} are < ${STREETSIGN_MIN_SPACING_M}m apart`);
    }
  }

  // Build: 1 atlas/quận (mỗi tên 1 ô), 1 cột / biển, 2 mặt / biển.
  // Đợt 29 signbatch: plate batch theo tên — 1 InstancedMesh/tên
  // (không còn Mesh rời), plateCount đếm instance, group chỉ còn
  // 1 cột + N plate InstancedMesh (xem check_signbatch3d.mjs để
  // verify matrix từng instance).
  // Đợt 32 signsplit: mỗi (tên, ô 250m) là 1 InstancedMesh riêng
  // (boundingSphere chỉ phủ 1 ô → frustum culling lại có tác dụng).
  // Đợt 34 signalatlas THAY THẾ signsplit: 1 atlas + 1 InstancedMesh
  // cho mọi plate (chi tiết + verify UV/matrix xem check_signbatch3d.mjs).
  const built = buildStreetSigns(map);
  assert(built.signs.length === signs.length, `${zone}: build returns the same ${signs.length} signs as the plan`);
  assert(built.poleCount === signs.length, `${zone}: 1 shared pole mesh per sign (${built.poleCount})`);
  assert(built.plateCount === signs.length * 4, `${zone}: 2 plates x 2 faces per sign (${built.plateCount} instances)`);
  assert(built.plateMeshCount === 1, `${zone}: plateMeshCount == 1 (1 atlas InstancedMesh) (${built.plateMeshCount})`);
  assert(built.group.children.length === 2, `${zone}: group has poles + 1 atlas plate InstancedMesh (${built.group.children.length} children)`);
  assert(built.textureNames.length === distinctNames.size,
    `${zone}: textureNames == ${distinctNames.size} distinct names in the atlas (${built.textureNames.length})`);
  assert(new Set(built.textureNames).size === built.textureNames.length, `${zone}: no duplicate sign names in atlas`);
  for (const n of built.textureNames) assert(distinctNames.has(n), `${zone}: atlas name "${n}" belongs to a planned sign`);
  assert(built.atlasCols === 8 && built.atlasRows === Math.ceil(distinctNames.size / 8),
    `${zone}: atlas ${built.atlasCols}x${built.atlasRows} for ${distinctNames.size} names`);
  // Group chứa đúng các biển đã plan (vị trí cột khớp).
  const poleMesh = built.group.children[0];
  assert(poleMesh && poleMesh.isInstancedMesh && poleMesh.count === signs.length, `${zone}: poles are one InstancedMesh`);
  built.dispose();
  console.log(` OK  ${zone}: ${signs.length} signs, ${distinctNames.size} distinct names`);
}

// ---------- wiring: cityMesh builds them, loadZone disposes, check_all runs this ----------
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
assert(citySrc.includes('buildStreetSigns'), 'cityMesh.ts calls buildStreetSigns (signs rebuild every loadZone)');
assert(citySrc.includes('streetSigns'), 'cityMesh.ts exposes streetSigns on the build result');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
assert(mainSrc.includes('disposeStreetSigns'), 'main3d.ts disposes sign textures when a zone is unloaded');
const checkAllSrc = readFileSync('scripts/check_all.mjs', 'utf8');
assert(checkAllSrc.includes('check_streetsigns3d.mjs'), 'check_all.mjs runs check_streetsigns3d.mjs');
// Chỉ trang trí: không thêm bước [E], không thêm field save.
assert(!readFileSync('src/renderer3d/streetsigns3d.ts', 'utf8').includes('saveGame'), 'streetsigns3d.ts adds no save fields');

console.log(`\n${checks - failures}/${checks} street-sign checks passed`);
if (failures > 0) { console.log(`${failures} FAILURES`); process.exit(1); }
console.log('ALL STREET-SIGN CHECKS PASSED');
