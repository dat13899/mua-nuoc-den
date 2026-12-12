// check_shopsigns3d.mjs — Đợt 21 Hướng 2 "Phố có hồn": biển hiệu cửa
// hàng CÓ CHỮ (atlas canvas + 1 mesh gộp vào group biển tên đường,
// drawCallsEst +0) + mái hiên sọc + props mặt phố (xe máy / sạp /
// chậu / thùng vào mesh batched b2-streetprops) + cột điện mỏng lại.
// Pure-logic self-check (node, no browser): bundles
// src/renderer3d/shopsigns3d.ts + cityMesh.ts with esbuild and
// asserts the plan + text-mesh geometry against the real map JSONs
// + the canvas drawing with a stub ctx.
// Run: node scripts/check_shopsigns3d.mjs
// Fail-on-old: FAILS on master 85e492ea (no shopsigns3d.ts at all —
// biển chỉ là hình chữ nhật màu trơn, mái hiên 1 màu đặc).
import { buildSyncCached } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { getPlansForBuild } from './check-plan-cache.mjs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-shopsigns3d-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-shopsigns3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (shopsigns3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  SHOP_TYPES, SHOP_SIGN_FACE_W, SHOP_SIGN_FACE_H, SHOP_SIGN_ATLAS_SIZE,
  SHOP_SIGNLESS_CATS, SHOP_SIGNLESS_KIND,
  SHOP_MOTORBIKE_MAX, SHOP_STALL_MAX, SHOP_POT_MAX, SHOP_BIN_MAX,
  SHOP_MOTORBIKE_OFFSET, SHOP_STALL_OFFSET, SHOP_POT_OFFSET,
  MOTORBIKE_COLORS, STALL_CANOPY_COLORS,
  shopHash01, shopKindFor, shopKindForCat, shopSignTextColor,
  DS_BOARD_TEXT_COLOR,
  drawShopSignFace, buildShopSignTextMesh, planShopFrontProps,
  planCityDetails, buildCity3D, hash01, AWNING_COLORS, AWNING_STRIPES, SIGN_COLORS,
  pointInPoly, polyBBox, insideAnyWater,
} = m;
if (typeof shopKindFor !== 'function' || typeof planShopFrontProps !== 'function' || typeof buildShopSignTextMesh !== 'function') {
  console.log('FAIL: shopKindFor/planShopFrontProps/buildShopSignTextMesh missing from src/renderer3d/shopsigns3d.ts (shop signs not implemented)');
  process.exit(1);
}
if (typeof planCityDetails !== 'function' || typeof buildCity3D !== 'function') {
  console.log('FAIL: planCityDetails/buildCity3D missing from src/renderer3d/cityMesh.ts');
  process.exit(1);
}

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const signSrc = readFileSync('src/renderer3d/shopsigns3d.ts', 'utf8');

// ---------- 1) SHOP_TYPES: 8 loại, chữ + dòng phụ tiếng Việt ----------
assert(SHOP_TYPES.length === 8, `SHOP_TYPES must list 8 shop kinds (got ${SHOP_TYPES.length})`);
const EXPECTED_TEXTS = ['PHỞ', 'CÀ PHÊ', 'BÁNH MÌ', 'TẠP HÓA', 'THUỐC TÂY', 'CẮT TÓC', 'CƠM BÌNH DÂN', 'BIA HƠI'];
assert(JSON.stringify(SHOP_TYPES.map((t) => t.text)) === JSON.stringify(EXPECTED_TEXTS), `shop texts must be ${EXPECTED_TEXTS.join(' / ')} (got ${SHOP_TYPES.map((t) => t.text).join(' / ')})`);
assert(new Set(SHOP_TYPES.map((t) => t.key)).size === 8, 'shop keys must be unique');
for (const t of SHOP_TYPES) {
  assert(t.sub && t.sub.length > 0, `shop '${t.key}' must have a sub-line`);
}
assert(SHOP_SIGN_FACE_W === 1024 && SHOP_SIGN_FACE_H === 128, `sign face must be 1024x128 (got ${SHOP_SIGN_FACE_W}x${SHOP_SIGN_FACE_H})`);
assert(SHOP_SIGN_ATLAS_SIZE === 1024, `atlas must be 1024x1024 (got ${SHOP_SIGN_ATLAS_SIZE})`);
assert(SHOP_MOTORBIKE_MAX === 300, `motorbike cap is 300/zone (got ${SHOP_MOTORBIKE_MAX})`);
assert(SHOP_STALL_MAX === 120, `stall cap is 120/zone (got ${SHOP_STALL_MAX})`);
assert(SHOP_POT_MAX === 240, `pot cap is 240/zone (got ${SHOP_POT_MAX})`);
assert(SHOP_BIN_MAX === 60, `bin cap is 60/zone (got ${SHOP_BIN_MAX})`);
assert(SHOP_MOTORBIKE_OFFSET === 1.5, `motorbike offset is 1.5m (got ${SHOP_MOTORBIKE_OFFSET})`);
assert(SHOP_STALL_OFFSET === 2.4, `stall offset is 2.4m (got ${SHOP_STALL_OFFSET})`);
assert(SHOP_POT_OFFSET === 0.75, `pot offset is 0.75m (got ${SHOP_POT_OFFSET})`);

// ---------- 2) shopHash01 = hash01 của cityMesh (không import vòng) ----------
for (const i of [0, 1, 7, 42, 1234, 99991]) {
  assert(Math.abs(shopHash01(i) - hash01(i)) < 1e-12, `shopHash01(${i}) must equal cityMesh hash01 (${shopHash01(i)} vs ${hash01(i)})`);
}
// ---------- 3) shopKindFor: deterministic, trong [0,8), phân bố đều ----------
assert(shopKindFor(5) === shopKindFor(5), 'shopKindFor must be deterministic');
const kindCount = new Array(8).fill(0);
for (let b = 0; b < 3000; b++) {
  const k = shopKindFor(b);
  assert(k >= 0 && k < 8, `shopKindFor(${b}) = ${k} outside [0,8)`);
  kindCount[k]++;
}
for (let k = 0; k < 8; k++) {
  assert(kindCount[k] >= 240 && kindCount[k] <= 540, `kind ${SHOP_TYPES[k].key} share ${kindCount[k]}/3000 outside [8%, 18%] (must be ~1/8)`);
}
// ---------- 3b) shopKindForCat (đợt 24 streetpolish, đợt 25 signtypes):
// biển theo loại nhà ----------
// Bệnh viện -> THUỐC TÂY (kind 4); trường/chùa/cơ quan -> -1
// (không biển — đợt 25 signtypes); còn lại + cat undefined giữ
// hash như cũ (không xáo trộn).
assert(typeof shopKindForCat === 'function', 'shopKindForCat must exist (one function for text mesh + props planning)');
assert(JSON.stringify(SHOP_SIGNLESS_CATS) === JSON.stringify(['school', 'religious', 'government']),
  `SHOP_SIGNLESS_CATS must be [school, religious, government] (got ${JSON.stringify(SHOP_SIGNLESS_CATS)})`);
assert(SHOP_SIGNLESS_KIND === -1, `SHOP_SIGNLESS_KIND must be -1 (got ${SHOP_SIGNLESS_KIND})`);
assert(shopKindForCat('hospital', 0) === 4, `hospital must map to THUỐC TÂY (kind 4, got ${shopKindForCat('hospital', 0)})`);
assert(shopKindForCat('hospital', 1234) === 4, 'hospital must map to THUỐC TÂY for any bIdx');
for (const cat of ['school', 'religious', 'government']) {
  assert(shopKindForCat(cat, 0) === -1, `${cat} must map to -1 (no sign, got ${shopKindForCat(cat, 0)})`);
  assert(shopKindForCat(cat, 1234) === -1, `${cat} must map to -1 for any bIdx`);
}
for (const cat of ['house', 'apartments', 'commercial', 'industrial']) {
  assert(shopKindForCat(cat, 5) === shopKindFor(5), `${cat} must keep the hash kind (got ${shopKindForCat(cat, 5)} vs hash ${shopKindFor(5)})`);
}
assert(shopKindForCat(undefined, 5) === shopKindFor(5), 'cat undefined must fall back to the hash kind');
assert(SHOP_TYPES[shopKindForCat('hospital', 0)].key === 'thuoc', 'hospital kind key must be thuoc');
// ---------- 4) shopSignTextColor: nền tối -> trắng, nền sáng -> đỏ sẫm ----------
assert(JSON.stringify(shopSignTextColor([0.78, 0.16, 0.12])) === JSON.stringify([1, 1, 1]), 'red backing -> white text');
assert(JSON.stringify(shopSignTextColor([0.12, 0.32, 0.62])) === JSON.stringify([1, 1, 1]), 'blue backing -> white text');
assert(JSON.stringify(shopSignTextColor([0.92, 0.72, 0.10])) === JSON.stringify([0.3, 0.1, 0.08]), 'yellow backing -> dark-red text');
assert(JSON.stringify(shopSignTextColor([0.94, 0.93, 0.88])) === JSON.stringify([0.3, 0.1, 0.08]), 'white backing -> dark-red text');

// ---------- 4b) DS_BOARD_TEXT_COLOR (đợt 38 dspolish): chữ kem ấm trên tấm gỗ DS ----------
// Tấm gỗ nâu sẫm (mean RGB đo từ dswall-sign.png 91,85,73, lum ~0,092):
// chữ đỏ sẫm [0.3,0.1,0.08] chỉ ~1,35:1, kem ấm [1,0.95,0.85] ~6,7:1.
assert(JSON.stringify(DS_BOARD_TEXT_COLOR) === JSON.stringify([1, 0.95, 0.85]), `DS_BOARD_TEXT_COLOR must be warm cream [1, 0.95, 0.85] (got ${JSON.stringify(DS_BOARD_TEXT_COLOR)})`);

// ---------- 5) drawShopSignFace với stub ctx (như streetsigns) ----------
function stubCtx() {
  const calls = { texts: [] };
  return {
    calls,
    fillStyle: '', font: '', textAlign: '', textBaseline: '',
    fillText(t) { calls.texts.push(String(t)); },
    measureText(t) { return { width: String(t).length * 14 }; },
  };
}
for (let k = 0; k < 8; k++) {
  const ctx = stubCtx();
  drawShopSignFace(ctx, k, 1024, 128);
  assert(ctx.calls.texts.includes(SHOP_TYPES[k].text), `face ${k} must draw main text '${SHOP_TYPES[k].text}' (got ${ctx.calls.texts.join(', ')})`);
  assert(ctx.calls.texts.includes(SHOP_TYPES[k].sub), `face ${k} must draw sub-line '${SHOP_TYPES[k].sub}'`);
}
// Chữ dài nhất phải co lại vừa biển hẹp (CƠM BÌNH DÂN ở W=200).
{
  const ctx = stubCtx();
  let fontSize = 0;
  const probe = {
    ...stubCtx(),
    set font(v) { const n = parseInt(String(v).replace(/[^0-9]/g, ''), 10); if (!Number.isNaN(n)) fontSize = n; },
    get font() { return `bold ${fontSize}px Arial`; },
  };
  drawShopSignFace(probe, 6, 200, 128);
  assert(probe.calls.texts.includes('CƠM BÌNH DÂN'), 'long text must still be drawn on a narrow sign');
}

// ---------- 6) plan + text mesh trên map thật (Hoàng Cầu) ----------
const map = loadZone('hoang-cau');
const n = map.buildings.length;
const city = planCityDetails(map);
assert(city.signs.length >= 0.05 * n, `hoang-cau signs ${city.signs.length} < 5% of ${n} buildings (plan must not shrink)`);
assert(city.awnings.length >= 0.03 * n, `hoang-cau awnings ${city.awnings.length} < 3% of ${n} buildings (plan must not shrink)`);

// 6a) Text mesh: 1 quad / biển, UV đúng mặt atlas của loại đó,
//     màu chữ chỉ trắng hoặc đỏ sẫm, normal = pháp tuyến tường.
{
  const { mesh, quads } = buildShopSignTextMesh(city.signs);
  assert(quads === city.signs.length, `text quads ${quads} must equal signs ${city.signs.length}`);
  assert(mesh.name === 'shop-sign-text', `text mesh must be named 'shop-sign-text' (got '${mesh.name}')`);
  const pos = mesh.geometry.getAttribute('position');
  const col = mesh.geometry.getAttribute('color');
  const uv = mesh.geometry.getAttribute('uv');
  const nor = mesh.geometry.getAttribute('normal');
  assert(pos.count === city.signs.length * 6, `text mesh must have ${city.signs.length * 6} verts (got ${pos.count})`);
  assert(col.count === pos.count && uv.count === pos.count && nor.count === pos.count, 'position/color/uv/normal counts must match');
  const seenKinds = new Set();
  for (let i = 0; i < city.signs.length; i++) {
    const s = city.signs[i];
    const kind = shopKindForCat(s.cat, s.bIdx);
    seenKinds.add(kind);
    // 6 verts / quad: UV u trong [0,1], v trong đúng dải mặt atlas.
    const vLo = 1 - (kind + 1) / 8, vHi = 1 - kind / 8;
    for (let v = 0; v < 6; v++) {
      const u = uv.getX(i * 6 + v), vv = uv.getY(i * 6 + v);
      assert(u === 0 || u === 1, `sign ${i} vert ${v}: u must be 0 or 1 (got ${u})`);
      assert(vv >= vLo - 1e-9 && vv <= vHi + 1e-9, `sign ${i} vert ${v}: v=${vv} outside atlas band [${vLo}, ${vHi}] of kind ${kind}`);
      // Màu chữ: chỉ trắng [1,1,1] hoặc đỏ sẫm [0.3,0.1,0.08].
      // (so với 1e-6: color attribute là Float32 nên 0.3 lưu thành
      // 0.3000000119 — so chính xác 1e-9 là sai.)
      const r = col.getX(i * 6 + v), g = col.getY(i * 6 + v), b = col.getZ(i * 6 + v);
      const isWhite = r === 1 && g === 1 && b === 1;
      const isDark = Math.abs(r - 0.3) < 1e-6 && Math.abs(g - 0.1) < 1e-6 && Math.abs(b - 0.08) < 1e-6;
      assert(isWhite || isDark, `sign ${i} vert ${v}: text color (${r},${g},${b}) must be white or dark-red`);
      // Normal = pháp tuyến tường (không phải (0,0,0)).
      assert(Math.abs(nor.getX(i * 6 + v) - s.nx) < 1e-6 && Math.abs(nor.getZ(i * 6 + v) - s.nz) < 1e-6, `sign ${i} normal must match wall normal`);
    }
    // Màu chữ phải khớp nền biển của chính biển đó.
    const want = shopSignTextColor(s.color);
    assert(Math.abs(col.getX(i * 6) - want[0]) < 1e-6 && Math.abs(col.getY(i * 6) - want[1]) < 1e-6, `sign ${i}: text color must match its backing color`);
  }
  assert(seenKinds.size === 8, `all 8 shop kinds must appear in hoang-cau signs (got ${seenKinds.size})`);
  // Material: transparent + depthWrite false (phần trong suốt không
  // nuốt tường phía sau), DoubleSide (chữ không bị lật theo winding).
  const mat = mesh.material;
  assert(mat.transparent === true, 'text material must be transparent');
  assert(mat.depthWrite === false, 'text material must not write depth');
  assert(mat.side === 2, 'text material must be DoubleSide');
  assert(mat.vertexColors === true, 'text material must use vertexColors (tint per sign)');
}

// 6c) Biển trên tấm gỗ DS (đợt 38 dspolish): dsBoard=true -> chữ kem
//     ấm cho MỌI biển, kể cả nền vàng/trắng vốn là chữ đỏ sẫm —
//     nền thật lúc đó là gỗ nâu (lum ~0,092), đỏ sẫm chỉ ~1,35:1.
{
  const sample = city.signs.filter((s) => shopSignTextColor(s.color)[0] === 0.3).slice(0, 20);
  assert(sample.length > 0, 'need dark-red-text signs in hoang-cau to pin the DS board override');
  const { mesh, quads } = buildShopSignTextMesh(sample.map((s) => ({ ...s, dsBoard: true })));
  assert(quads === sample.length, `dsBoard text quads ${quads} must equal sample ${sample.length}`);
  const col = mesh.geometry.getAttribute('color');
  for (let v = 0; v < col.count; v++) {
    assert(Math.abs(col.getX(v) - 1) < 1e-6 && Math.abs(col.getY(v) - 0.95) < 1e-6 && Math.abs(col.getZ(v) - 0.85) < 1e-6,
      `dsBoard sign vert ${v}: text color (${col.getX(v)},${col.getY(v)},${col.getZ(v)}) must be cream DS_BOARD_TEXT_COLOR`);
  }
}

// 6b) Props mặt phố: deterministic, đúng cap, không trong nhà/nước,
//     xe máy đúng màu bảng, sạp chỉ trước quán ăn/tạp hóa.
{
  const p1 = planShopFrontProps(city.signs, map);
  const p2 = planShopFrontProps(city.signs, map);
  assert(JSON.stringify(p1) === JSON.stringify(p2), 'shop-front props must be deterministic (plan 2 times identical)');
  assert(p1.motorbikes.length <= SHOP_MOTORBIKE_MAX, `motorbikes ${p1.motorbikes.length} > cap ${SHOP_MOTORBIKE_MAX}`);
  assert(p1.stalls.length <= SHOP_STALL_MAX, `stalls ${p1.stalls.length} > cap ${SHOP_STALL_MAX}`);
  assert(p1.pots.length <= SHOP_POT_MAX, `pots ${p1.pots.length} > cap ${SHOP_POT_MAX}`);
  assert(p1.bins.length <= SHOP_BIN_MAX, `bins ${p1.bins.length} > cap ${SHOP_BIN_MAX}`);
  assert(p1.motorbikes.length >= 100, `motorbikes ${p1.motorbikes.length} < 100 (street must read as parked-up)`);
  assert(p1.stalls.length >= 30, `stalls ${p1.stalls.length} < 30`);
  assert(p1.pots.length >= 60, `pots ${p1.pots.length} < 60`);
  const signByB = new Map(city.signs.map((s) => [s.bIdx, s]));
  const bboxes = (map.buildings ?? []).map((b) => ({ bb: polyBBox(b.poly), poly: b.poly }));
  const insideBuilding = (x, z) => {
    for (const { bb, poly } of bboxes) {
      if (x < bb.minX || x > bb.maxX || z < bb.minY || z > bb.maxY) continue;
      if (pointInPoly(x, z, poly)) return true;
    }
    return false;
  };
  const allProps = [
    ...p1.motorbikes, ...p1.stalls, ...p1.pots, ...p1.bins,
  ];
  for (const pr of allProps) {
    assert(!insideBuilding(pr.x, pr.z), `prop of building ${pr.bIdx} at (${pr.x.toFixed(1)}, ${pr.z.toFixed(1)}) is inside a building`);
    assert(!insideAnyWater(map, pr.x, pr.z), `prop of building ${pr.bIdx} at (${pr.x.toFixed(1)}, ${pr.z.toFixed(1)}) is in water`);
    const s = signByB.get(pr.bIdx);
    assert(!!s, `prop references unknown building ${pr.bIdx}`);
    if (s) {
      const d = Math.hypot(pr.x - s.x, pr.z - s.z);
      // Xe thứ 2 trong hàng đỗ dọc tường cách biển tới 4.9m — vẫn
      // là "trước cửa hàng" (hàng xe máy xếp dọc vỉa hè).
      assert(d <= 5.5, `prop of building ${pr.bIdx} is ${d.toFixed(2)}m from its shop sign (must stay at the shop front, <= 5.5m)`);
    }
  }
  for (const bk of p1.motorbikes) {
    assert(MOTORBIKE_COLORS.includes(bk.color), `motorbike color 0x${bk.color.toString(16)} not in MOTORBIKE_COLORS`);
    assert(Math.abs(Math.hypot(bk.ux, bk.uz) - 1) < 1e-9, 'motorbike direction must be a unit vector');
  }
  const stallCanopySet = new Set(STALL_CANOPY_COLORS.map((c) => c.join(',')));
  for (const st of p1.stalls) {
    const s = signByB.get(st.bIdx);
    const kind = shopKindForCat(s?.cat, st.bIdx);
    const foodKind = kind === 0 || kind === 2 || kind === 3 || kind === 6;
    assert(foodKind, `stall of building ${st.bIdx} (kind ${SHOP_TYPES[kind].key}) must be in front of a food shop`);
    assert(stallCanopySet.has(st.canopy.join(',')), `stall canopy color ${st.canopy} not in STALL_CANOPY_COLORS`);
    assert(!!s, `stall references unknown building ${st.bIdx}`);
  }
  console.log(`ok: hoang-cau signs=${city.signs.length} motorbikes=${p1.motorbikes.length} stalls=${p1.stalls.length} pots=${p1.pots.length} bins=${p1.bins.length}`);
}

// ---------- 7) buildCity3D: +0 draw call, tris trong trần ----------
// Trần M3 (check_3d_city_assert): hoang-cau tris < 450000, calls <= 23.
{
  const res = buildCity3D(map, undefined, getPlansForBuild('hoang-cau'));
  assert(res.stats.drawCallsEst <= 23, `hoang-cau drawCallsEst ${res.stats.drawCallsEst} > 23 (shopsigns must add 0 draw calls)`);
  // Trần tris HC 450k (đợt 21: đo thật 410335 sau shopsigns + nightrain; xem check_3d_city_assert).
  assert(res.stats.triangles < 450000, `hoang-cau triangles ${res.stats.triangles} >= 450000`);
  assert(res.shopFront.signs === city.signs.length, `build shopFront.signs ${res.shopFront.signs} must equal plan signs ${city.signs.length}`);
  assert(res.shopFront.textQuads === city.signs.length, `build textQuads ${res.shopFront.textQuads} must equal signs ${city.signs.length}`);
  assert(res.shopFront.motorbikes > 0 && res.shopFront.stalls > 0 && res.shopFront.pots > 0, 'build must expose shop-front prop counts');
  // Mesh chữ biển KHÔNG phải child trực tiếp của group thành phố
  // (nó nằm trong group biển tên đường sẵn có -> drawCallsEst +0).
  let textMesh = null;
  let textParent = null;
  res.group.traverse((o) => {
    if (o.name === 'shop-sign-text') { textMesh = o; textParent = o.parent; }
  });
  assert(!!textMesh, "buildCity3D must add a 'shop-sign-text' mesh to the scene");
  assert(textParent !== null && textParent !== res.group, "'shop-sign-text' must NOT be a direct child of the city group (must live inside the street-signs group, +0 drawCallsEst)");
  let streetMesh = null;
  res.group.traverse((o) => { if (o.name === 'b2-streetprops') streetMesh = o; });
  assert(!!streetMesh, "buildCity3D must keep the 'b2-streetprops' batched mesh");
  const streetVerts = streetMesh.geometry.getAttribute('position').count;
  assert(streetVerts > 0, 'streetprops mesh must not be empty (motorbikes/stalls/pots live here)');
  console.log(`ok: hoang-cau mesh tris=${res.stats.triangles} drawCallsEst=${res.stats.drawCallsEst} shopFront=${JSON.stringify(res.shopFront)}`);
}

// ---------- 8) Source wiring: mái hiên sọc + cột điện mỏng ----------
// Mái hiên: chia AWNING_STRIPES dải trong cityMesh (cùng mesh nhà).
assert(AWNING_STRIPES === 5, `AWNING_STRIPES must be 5 (got ${AWNING_STRIPES})`);
assert(citySrc.includes('for (let s = 0; s < AWNING_STRIPES; s++)'), 'cityMesh must loop AWNING_STRIPES strips for the awning sheet');
assert(citySrc.includes('stripeCol'), 'cityMesh must color awning stripes alternately');
assert(citySrc.includes('buildShopSignTextMesh(details.signs.map('), 'cityMesh must build the shop-sign text mesh from plan signs (mapped: DS signs use the board-only text rect, đợt 37)');
assert(citySrc.includes('dsBoard: true'), 'cityMesh must mark DS-wall signs dsBoard:true so the text uses the cream board color (đợt 38)');
assert(citySrc.includes('streetSignsBuilt.group.add(shopSignText.mesh)'), 'cityMesh must add the text mesh to the street-signs group (+0 drawCallsEst)');
assert(citySrc.includes('planShopFrontProps(details.signs, map)'), 'cityMesh must plan shop-front props from plan signs');
// Cột điện: thân 0.14 (cũ 0.24 nhìn như phiến gỗ đổ ở cận cảnh).
assert(citySrc.includes('pushPropBox(p.x, p.z, p.ux, p.uz, 0.14, 0.14, 0, POWER_POLE_H'), 'power pole shaft must be 0.14x0.14 (was 0.24, read as a wooden plank up close)');
assert(!citySrc.includes('pushPropBox(p.x, p.z, p.ux, p.uz, 0.24, 0.24, 0, POWER_POLE_H'), 'old 0.24 power pole shaft must be gone');
assert(signSrc.includes("mesh.name = 'shop-sign-text'"), "shopsigns3d must name the text mesh 'shop-sign-text'");

console.log(`shopsigns3d: ${checks} checks, ${failures} failures`);
process.exit(failures === 0 ? 0 : 1);
