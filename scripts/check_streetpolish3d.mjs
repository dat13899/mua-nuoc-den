// check_streetpolish3d.mjs — đợt 24 việc 1/4: polish mặt phố lớn
// (dải tầng trệt + bỏ nón sáng + biển theo loại nhà).
// - Trước: tường nhà cận cảnh ~90% trống (biển chỉ giải quyết
//   ~50% tầm trung, ~20% cận cảnh); nón sáng đèn để lại viền kim
//   cương mờ giữa vũng (đáy nón 4 cạnh vs đĩa 8 cạnh) dù đã dim
//   tới ~0,02–0,04 màu; biển theo hash nên bệnh viện treo được
//   "BIA HƠI".
// - Sau: dải tầng trệt (1 quad = 2 tris / nhà, màu tường × 0,58,
//   cao 0–2,9m, gộp vào mesh nhà, +0 draw call); đợt 26 bandall
//   mở rộng dải cho MỌI nhà (trước chỉ nhà có biển) — xem
//   check_bandall3d.mjs. Nón sáng bỏ hẳn
//   (chỉ còn đĩa vũng phẳng + quầng đầu đèn) → −4.800 tris/quận
//   (1.200 đèn × 4 tris); biển theo loại nhà (hospital → THUỐC
//   TÂY, school → TẠP HÓA, còn lại giữ hash). Đợt 25 signtypes
//   bỏ biển trên trường/chùa/cơ quan (shopKindForCat trả -1,
//   gate ở planCityDetails) — xem check_signtypes3d.mjs.
// - Ngân sách tris liên thông (dải 2 tris/nhà − nón 4 tris/đèn):
//   đợt 26 bandall: HC 411.499/450k, PC 914.925/1M, GH 523.708/550k,
//   BM 396.622/400k — cả 4 quận đều vừa trần, KHÔNG nâng trần.
// - Số test 129 (đánh lại từ 126 dự kiến; gộp cuối đợt 24
//   lệch — pin đuôi dùng membership, xem check_autotest3d.mjs).
// Pure-logic self-check (node, no browser): bundles
// src/renderer3d/cityMesh.ts + shopsigns3d.ts with esbuild and
// asserts the band constants + geometry + sign kinds against the
// real map JSONs + the 4-zone tris/draw-call budgets.
// Run: node scripts/check_streetpolish3d.mjs
// Fail-on-old: FAILS on master d346f6e9 (no CITY_BAND_* consts, no
// bands in shopFront, LAMP_GLOW_VERTS = 42, no shopKindForCat).
import { buildSyncCached } from './check-bundle-cache.mjs';
import { getPlansForBuild } from './check-plan-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-streetpolish3d-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-streetpolish3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (cityMesh.ts/shopsigns3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  CITY_BAND_H, CITY_BAND_DIM, CITY_BAND_OFF,
  LAMP_GLOW_VERTS, LAMP_POOL_RADIUS,
  planCityDetails, buildCity3D,
  SHOP_TYPES, shopKindFor, shopKindForCat,
} = m;
if (typeof shopKindForCat !== 'function' || typeof buildCity3D !== 'function') {
  console.log('FAIL: shopKindForCat/buildCity3D missing (streetpolish not implemented)');
  process.exit(1);
}

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const signSrc = readFileSync('src/renderer3d/shopsigns3d.ts', 'utf8');

// ---------- 1) Hằng số dải tầng trệt ----------
assert(CITY_BAND_H === 2.9, `CITY_BAND_H must be 2.9 (below awning 2.95m and sign 3.05m, got ${CITY_BAND_H})`);
assert(CITY_BAND_DIM === 0.58, `CITY_BAND_DIM must be 0.58 (wall x0.58 — 0.78 was only ~10% darker on screen vs the AO'd wall, eye-check 2026-12-11, got ${CITY_BAND_DIM})`);
assert(CITY_BAND_OFF === 0.01, `CITY_BAND_OFF must be 0.01 (after wall 0, before door/sign frame 0.02, got ${CITY_BAND_OFF})`);
assert(citySrc.includes('CITY_BAND_H'), 'cityMesh.ts must define CITY_BAND_H');

// ---------- 2) Nón sáng đã bỏ ----------
assert(LAMP_GLOW_VERTS === 30, `LAMP_GLOW_VERTS must be 30 (pool 24 + head 6, cone removed, got ${LAMP_GLOW_VERTS})`);
assert(LAMP_POOL_RADIUS === 3.2, `LAMP_POOL_RADIUS must stay 3.2 (pool disc unchanged, got ${LAMP_POOL_RADIUS})`);
assert(!citySrc.includes('export const LAMP_GLOW_TOP') && !citySrc.includes('export const LAMP_GLOW_BASE'),
  'cityMesh.ts must not export LAMP_GLOW_TOP/LAMP_GLOW_BASE (cone constants removed)');
assert(!citySrc.includes('LAMP_GLOW_TOP[') && !citySrc.includes('LAMP_GLOW_BASE['),
  'cityMesh.ts must not use LAMP_GLOW_TOP/LAMP_GLOW_BASE (cone push removed)');
assert(!citySrc.includes('Nón sáng: 4 tam giác'), 'cityMesh.ts must not contain the cone push loop');

// ---------- 3) Biển theo loại nhà (unit) ----------
assert(shopKindForCat('hospital', 0) === 4, `hospital must map to THUỐC TÂY (kind 4, got ${shopKindForCat('hospital', 0)})`);
assert(shopKindForCat('hospital', 99991) === 4, 'hospital must map to THUỐC TÂY for any bIdx');
// Đợt 25 signtypes: trường/chùa/cơ quan không có biển (kind -1).
assert(shopKindForCat('school', 0) === -1, `school must map to -1 (no sign, got ${shopKindForCat('school', 0)})`);
assert(shopKindForCat('school', 99991) === -1, 'school must map to -1 for any bIdx');
assert(shopKindForCat('religious', 0) === -1, 'religious must map to -1 (no sign)');
assert(shopKindForCat('government', 0) === -1, 'government must map to -1 (no sign)');
assert(shopKindForCat('house', 5) === shopKindFor(5), 'house must keep the hash kind');
assert(shopKindForCat(undefined, 5) === shopKindFor(5), 'cat undefined must fall back to the hash kind');
assert(SHOP_TYPES[shopKindForCat('hospital', 0)].key === 'thuoc', 'hospital kind key must be thuoc');
assert(signSrc.includes("cat: string"), 'ShopSignInput must carry cat (shopsigns3d.ts)');

// ---------- 4) Map thật: dải + biển + ngân sách tris/draw call ----------
const BOUNDS = {
  'hoang-cau': { tris: 450000, drawCalls: 23 },
  'pho-co': { tris: 1000000, drawCalls: 24 },
  'ga-hanoi': { tris: 550000, drawCalls: 23 },
  'bach-mai': { tris: 400000, drawCalls: 28 },
};
// Spot-check biển theo loại nhà trên map thật (đo 2026-12-11):
// BM bệnh viện bIdx 173 ở (-136, 6) biển cũ CÀ PHÊ -> THUỐC TÂY.
// Spot trường cũ (HC 562, BM 1488 — trước đây TẠP HÓA) đã dời
// sang check_signtypes3d: 2 nhà đó giờ KHÔNG có biển.
const SPOTS = [
  { zone: 'bach-mai', bIdx: 173, cat: 'hospital', kind: 4 },
];
const foundSpots = new Set();
for (const zone of Object.keys(BOUNDS)) {
  const map = loadZone(zone);
  const plans = getPlansForBuild(zone);
  const details = plans.city;
  const res = buildCity3D(map, undefined, plans);
  const bound = BOUNDS[zone];
  // 4a) Đợt 26 bandall: 1 dải / nhà (1 / cửa), gộp vào mesh nhà.
  assert(res.shopFront.bands === details.doors.length,
    `${zone}: bands (${res.shopFront.bands}) must equal houses/doors (${details.doors.length})`);
  assert(res.shopFront.bands > 0, `${zone}: must have at least 1 band (got ${res.shopFront.bands})`);
  // 4b) Ngân sách tris + draw call (trần đã kín, không nâng).
  assert(res.stats.triangles < bound.tris,
    `${zone}: triangles ${res.stats.triangles} >= ceiling ${bound.tris}`);
  assert(res.stats.drawCallsEst <= bound.drawCalls,
    `${zone}: drawCallsEst ${res.stats.drawCallsEst} > ceiling ${bound.drawCalls}`);
  console.log(`ok: ${zone} signs=${res.shopFront.signs} bands=${res.shopFront.bands} tris=${res.stats.triangles}/${bound.tris} drawCallsEst=${res.stats.drawCallsEst}/${bound.drawCalls}`);
  // 4c) Biển theo loại nhà trên map thật: hospital -> thuoc;
  // KHÔNG bệnh viện nào treo BIA HƠI (kind 7); KHÔNG biển nào
  // trên trường/chùa/cơ quan (đợt 25 signtypes).
  let hospitalSeen = 0, signlessSeen = 0;
  for (const s of details.signs) {
    if (s.cat === 'hospital') {
      hospitalSeen++;
      assert(shopKindForCat(s.cat, s.bIdx) === 4,
        `${zone}: hospital sign bIdx ${s.bIdx} must be THUỐC TÂY (got kind ${shopKindForCat(s.cat, s.bIdx)})`);
      assert(shopKindForCat(s.cat, s.bIdx) !== 7, `${zone}: hospital sign bIdx ${s.bIdx} must not be BIA HƠI`);
    }
    if (s.cat === 'school' || s.cat === 'religious' || s.cat === 'government') signlessSeen++;
    for (const sp of SPOTS) {
      if (sp.zone === zone && s.bIdx === sp.bIdx) {
        assert(s.cat === sp.cat, `${zone}: spot sign ${sp.bIdx} cat must be ${sp.cat} (got ${s.cat})`);
        assert(shopKindForCat(s.cat, s.bIdx) === sp.kind,
          `${zone}: spot sign ${sp.bIdx} kind must be ${sp.kind} (got ${shopKindForCat(s.cat, s.bIdx)})`);
        foundSpots.add(`${sp.zone}:${sp.bIdx}`);
      }
    }
  }
  assert(signlessSeen === 0, `${zone}: ${signlessSeen} signs on school/religious/government (must be 0)`);
  console.log(`ok: ${zone} hospital signs=${hospitalSeen} signless signs=${signlessSeen} (all mapped by cat)`);
  // 4d) Đo geometry thật: dải tầng trệt có mặt trong mesh nhà.
  // Mesh nhà = mesh có nhiều đỉnh nhất trong group (tường + cửa +
  // dải, không tên riêng). Với 5 biển đầu của quận, 4 góc dải
  // (y=0 và y=2.9, offset 0.01, rộng = min(edgeLen, max(w+1, 3)))
  // phải có đỉnh trùng trong mesh — góc y=0/2.9 giữa tường không
  // trùng khung cửa (rộng 1,2m) hay khung biển (y ~2,55–3,55).
  let bldMesh = null;
  res.group.traverse((o) => {
    if (o.isMesh && o.geometry?.attributes?.position) {
      if (!bldMesh || o.geometry.attributes.position.count > bldMesh.geometry.attributes.position.count) bldMesh = o;
    }
  });
  assert(!!bldMesh, `${zone}: building mesh not found in group`);
  if (bldMesh) {
    const pos = bldMesh.geometry.attributes.position.array;
    const near = (x, y, z) => {
      for (let i = 0; i < pos.length / 3; i++) {
        if (Math.abs(pos[i * 3] - x) < 0.02 && Math.abs(pos[i * 3 + 1] - y) < 0.02 && Math.abs(pos[i * 3 + 2] - z) < 0.02) return true;
      }
      return false;
    };
    let bandProbes = 0, bandHits = 0;
    for (const s of details.signs.slice(0, 5)) {
      const bandW = Math.min(s.edgeLen, Math.max(s.w + 1.0, 3.0));
      for (const side of [-1, 1]) {
        const cx = s.x + s.ux * (side * bandW / 2) + s.nx * CITY_BAND_OFF;
        const cz = s.z + s.uz * (side * bandW / 2) + s.nz * CITY_BAND_OFF;
        bandProbes += 2;
        if (near(cx, 0, cz)) bandHits++;
        if (near(cx, CITY_BAND_H, cz)) bandHits++;
      }
    }
    assert(bandHits === bandProbes,
      `${zone}: band corners in building mesh ${bandHits}/${bandProbes} (5 first signs x 4 corners)`);
  }
}
for (const sp of SPOTS) {
  assert(foundSpots.has(`${sp.zone}:${sp.bIdx}`), `spot sign ${sp.zone} bIdx ${sp.bIdx} not found in map signs`);
}

console.log(failures === 0 ? `PASS check_streetpolish3d (${checks} checks)` : `FAIL check_streetpolish3d (${failures} failures / ${checks} checks)`);
process.exit(failures === 0 ? 0 : 1);
