// check_signtypes3d.mjs — đợt 25 việc 4/4: bỏ biển hiệu trên
// trường/chùa/cơ quan (biển sai loại nhà).
// - Trước: trường treo "TẠP HÓA" (105 biển), chùa/cơ quan treo
//   biển ngẫu nhiên theo hash (75 biển — có thể "BIA HƠI" trên
//   chùa, "CẮT TÓC" trên cơ quan).
// - Sau: school/religious/government không có biển
//   (shopKindForCat trả -1, gate ở planCityDetails); bệnh viện
//   giữ THUỐC TÂY (70 biển); còn lại giữ hash. Đợt 26 bandall:
//   dải tầng trệt giờ là 1/nhà (bands = doors), không còn
//   bands = signs nên dải không giảm cùng số biển nữa.
// - Số liệu đo thật từ map (planCityDetails, 2026-12-11):
//   biển trước/sau: HC 1673→1642, PC 6098→6049, GH 2196→2157,
//   BM 1458→1397 (bỏ 180: trường 105, tôn giáo 32, cơ quan 43);
//   bệnh viện: HC 0, PC 18, GH 21, BM 31 (giữ nguyên).
// Pure-logic self-check (node, no browser): bundles
// src/renderer3d/cityMesh.ts + shopsigns3d.ts with esbuild and
// asserts the signless rule against the real map JSONs + the 4-zone
// tris/draw-call budgets.
// Run: node scripts/check_signtypes3d.mjs
// Fail-on-old: FAILS on master 99adb202 (180 biển sai loại còn đó,
// tổng biển mỗi quận đều cao hơn số pin).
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

const out = join(tmpdir(), 'check-signtypes3d-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-signtypes3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (cityMesh.ts/shopsigns3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  planCityDetails, buildCity3D,
  SHOP_TYPES, SHOP_SIGNLESS_CATS, SHOP_SIGNLESS_KIND,
  shopKindFor, shopKindForCat,
} = m;
if (typeof shopKindForCat !== 'function' || typeof buildCity3D !== 'function') {
  console.log('FAIL: shopKindForCat/buildCity3D missing (signtypes not implemented)');
  process.exit(1);
}

const loadZone = (zone) => JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');

// ---------- 1) Quy tắc không biển: unit ----------
assert(JSON.stringify(SHOP_SIGNLESS_CATS) === JSON.stringify(['school', 'religious', 'government']),
  `SHOP_SIGNLESS_CATS must be [school, religious, government] (got ${JSON.stringify(SHOP_SIGNLESS_CATS)})`);
assert(SHOP_SIGNLESS_KIND === -1, `SHOP_SIGNLESS_KIND must be -1 (got ${SHOP_SIGNLESS_KIND})`);
for (const cat of ['school', 'religious', 'government']) {
  assert(shopKindForCat(cat, 0) === -1, `${cat} must map to -1 (no sign, got ${shopKindForCat(cat, 0)})`);
  assert(shopKindForCat(cat, 1234) === -1, `${cat} must map to -1 for any bIdx`);
}
assert(shopKindForCat('hospital', 0) === 4, `hospital must map to THUỐC TÂY (kind 4, got ${shopKindForCat('hospital', 0)})`);
assert(shopKindForCat('hospital', 99991) === 4, 'hospital must map to THUỐC TÂY for any bIdx');
for (const cat of ['house', 'apartments', 'commercial', 'industrial']) {
  assert(shopKindForCat(cat, 5) === shopKindFor(5), `${cat} must keep the hash kind (got ${shopKindForCat(cat, 5)} vs hash ${shopKindFor(5)})`);
}
assert(shopKindForCat(undefined, 5) === shopKindFor(5), 'cat undefined must fall back to the hash kind');
assert(SHOP_TYPES[shopKindForCat('hospital', 0)].key === 'thuoc', 'hospital kind key must be thuoc');
// Gate đặt biển phải đọc shopKindForCat (không phải list cat riêng
// rẽ nhánh ở cityMesh — 1 nguồn sự thật duy nhất).
assert(citySrc.includes('shopKindForCat(b.cat, bIdx) >= 0'), 'cityMesh.ts must gate sign placement on shopKindForCat(b.cat, bIdx) >= 0');
assert(citySrc.includes("shopKindForCat,\n} from './shopsigns3d'"), 'cityMesh.ts must import shopKindForCat from shopsigns3d');

// ---------- 2) Map thật: 0 biển sai loại + tổng biển + ngân sách ----------
const BOUNDS = {
  'hoang-cau': { signs: 1642, hospital: 0, tris: 450000, drawCalls: 23 },
  'pho-co': { signs: 6049, hospital: 18, tris: 1000000, drawCalls: 24 },
  'ga-hanoi': { signs: 2157, hospital: 21, tris: 550000, drawCalls: 23 },
  'bach-mai': { signs: 1397, hospital: 31, tris: 400000, drawCalls: 28 },
};
// Spot: BM bệnh viện 173 vẫn có biển THUỐC TÂY; HC trường 562 và
// BM trường 1488 giờ KHÔNG có biển (trước đây TẠP HÓA).
const SPOTS = [
  { zone: 'hoang-cau', bIdx: 562, present: false },
  { zone: 'bach-mai', bIdx: 173, present: true, cat: 'hospital', kind: 4 },
  { zone: 'bach-mai', bIdx: 1488, present: false },
];
const foundSpots = new Set();
for (const zone of Object.keys(BOUNDS)) {
  const map = loadZone(zone);
  const plans = getPlansForBuild(zone);
  const details = plans.city;
  const res = buildCity3D(map, undefined, plans);
  const bound = BOUNDS[zone];
  // 2a) Tổng biển đúng số đã đếm (bỏ đúng 180 biển sai loại).
  assert(details.signs.length === bound.signs,
    `${zone}: signs ${details.signs.length} != expected ${bound.signs} (180 wrong-type signs must be gone)`);
  assert(res.shopFront.signs === details.signs.length,
    `${zone}: build shopFront.signs ${res.shopFront.signs} must equal plan signs ${details.signs.length}`);
  // 2b) 0 biển trên trường/chùa/cơ quan; bệnh viện đủ số + toàn THUỐC TÂY.
  let signlessSeen = 0, hospitalSeen = 0;
  for (const s of details.signs) {
    if (s.cat === 'school' || s.cat === 'religious' || s.cat === 'government') signlessSeen++;
    if (s.cat === 'hospital') {
      hospitalSeen++;
      assert(shopKindForCat(s.cat, s.bIdx) === 4,
        `${zone}: hospital sign bIdx ${s.bIdx} must be THUỐC TÂY (got kind ${shopKindForCat(s.cat, s.bIdx)})`);
      assert(shopKindForCat(s.cat, s.bIdx) !== 7, `${zone}: hospital sign bIdx ${s.bIdx} must not be BIA HƠI`);
    }
    for (const sp of SPOTS) {
      if (sp.zone === zone && s.bIdx === sp.bIdx) {
        if (sp.present) {
          foundSpots.add(`${sp.zone}:${sp.bIdx}:present`);
          assert(s.cat === sp.cat, `${zone}: spot sign ${sp.bIdx} cat must be ${sp.cat} (got ${s.cat})`);
          assert(shopKindForCat(s.cat, s.bIdx) === sp.kind,
            `${zone}: spot sign ${sp.bIdx} kind must be ${sp.kind} (got ${shopKindForCat(s.cat, s.bIdx)})`);
        } else {
          fail(`${zone}: spot building ${sp.bIdx} must NOT have a sign (school without sign)`);
        }
      }
    }
  }
  assert(signlessSeen === 0, `${zone}: ${signlessSeen} signs on school/religious/government (must be 0)`);
  assert(hospitalSeen === bound.hospital, `${zone}: hospital signs ${hospitalSeen} != expected ${bound.hospital}`);
  // 2c) Đợt 26 bandall: dải tầng trệt 1/nhà (1/cửa) — không còn
  // 1/biển; bands = doors, không giảm cùng số biển nữa + ngân sách.
  assert(res.shopFront.bands === details.doors.length,
    `${zone}: bands (${res.shopFront.bands}) must equal houses/doors (${details.doors.length})`);
  assert(res.stats.triangles < bound.tris,
    `${zone}: triangles ${res.stats.triangles} >= ceiling ${bound.tris}`);
  assert(res.stats.drawCallsEst <= bound.drawCalls,
    `${zone}: drawCallsEst ${res.stats.drawCallsEst} > ceiling ${bound.drawCalls}`);
  console.log(`ok: ${zone} signs=${details.signs.length} hospital=${hospitalSeen} signless=${signlessSeen} bands=${res.shopFront.bands} tris=${res.stats.triangles}/${bound.tris} drawCallsEst=${res.stats.drawCallsEst}/${bound.drawCalls}`);
}
for (const sp of SPOTS) {
  if (sp.present) {
    assert(foundSpots.has(`${sp.zone}:${sp.bIdx}:present`), `spot sign ${sp.zone} bIdx ${sp.bIdx} not found in map signs`);
  }
  // Spot absent: không cần assert thêm — vòng lặp trên đã fail()
  // ngay khi gặp biển của nhà đó, nên im lặng tới đây là đã vắng.
}

// ---------- 3) Wiring: check + autotest ----------
const sliceBetween = (src, from, to) => {
  const i = src.indexOf(from);
  const j = src.indexOf(to, i + from.length);
  return i < 0 || j < 0 ? '' : src.slice(i + from.length, j);
};
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checksBlock = sliceBetween(checkAll, 'const CHECKS = [', '];');
const checksCount = (checksBlock.match(/'check_[^']+\.mjs'/g) || []).length;
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
assert(checkAll.includes('check_signtypes3d.mjs'), 'check_all.mjs must register check_signtypes3d.mjs');
assert(headerCount === checksCount && checksCount > 0, `check_all.mjs header must equal CHECKS entries (header=${headerCount} checks=${checksCount})`);
assert(checkAutotest.includes("'signtypes'"), "check_autotest3d must list 'signtypes'");
assert(autoSrc.includes("  'signtypes',"), "AUTOTEST_NAMES must include 'signtypes'");
assert(autoSrc.includes('signtypes: () => this.autotestSigntypes()'), 'dispatch must include signtypes');
assert(autoSrc.includes('async autotestSigntypes()'), 'autotestSigntypes() must exist');

console.log(failures === 0 ? `PASS check_signtypes3d (${checks} checks)` : `FAIL check_signtypes3d (${failures} failures / ${checks} checks)`);
process.exit(failures === 0 ? 0 : 1);
