// check_foragepitch3d.mjs — đợt 29 việc 2/4: probe bãi cỏ Phố Cổ +
// mở rộng `isOnForageGround` thêm 'pitch' (test 141).
// - Probe thật trên master (Playwright, debug teleport tới (676,30)):
//   sân cỏ xanh có vạch trắng (vòng tròn giữa sân) nhưng đứng lên chỉ
//   có prompt "🌱 [E] Đào luống trồng rau", không có prompt hái lượm —
//   vì isOnForageGround chỉ park/grass. Điểm (676,30) là centroid của
//   1 trong 5 pitch Phố Cổ (toàn map 56 pitch).
// - Sau: isOnForageGround thêm 'pitch' (1 dòng) — farm nhường cho
//   forage trên sân (farm find đã return null trên forage ground),
//   nên prompt trên sân thành "🌿 [E] Hái lượm (30 phút)".
// - Quyết ghi rõ trong comment main3d: mở chung cho cả 3 chỗ dùng hàm
//   này — hái lượm + bonus bẫy cỏ + animalSpawnOk (cả 3 đều hợp lý
//   trên sân cỏ). Đợt 30 đồng bộ world3d.isGrassPoint3D thêm 'pitch'
//   (mục 4 dưới) — thú gặm cỏ được trên sân, không chỉ spawn/hái.
// Pure-logic self-check (node, no browser): wiring tĩnh + đo map thật.
// Run: node scripts/check_foragepitch3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 23ee5cfd
// (isOnForageGround không có 'pitch').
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

const out = join(tmpdir(), 'check-foragepitch3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-foragepitch3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (iso.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { pointInPoly } = m;
if (typeof pointInPoly !== 'function') {
  console.log('FAIL: pointInPoly missing (foragepitch not implemented)');
  process.exit(1);
}

const main3dSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const expectedSrc = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

// ---------- 1) Wiring: isOnForageGround thêm 'pitch' ----------
const fnStart = main3dSrc.indexOf('function isOnForageGround');
assert(fnStart >= 0, 'isOnForageGround must exist in main3d.ts');
const fnBody = main3dSrc.slice(fnStart, main3dSrc.indexOf('\n}\n', fnStart));
assert(fnBody.includes("lu.kind !== 'pitch'"), "isOnForageGround must filter in 'pitch' (lu.kind !== 'pitch')");
assert(fnBody.includes("lu.kind !== 'park'") && fnBody.includes("lu.kind !== 'grass'"),
  "isOnForageGround must still accept 'park' and 'grass'");
// Quyết mở chung phải ghi rõ trong comment ngay trên hàm (hái lượm +
// bonus bẫy + spawn thú; đợt 30 isGrassPoint3D đã đồng bộ 'pitch').
const commentStart = main3dSrc.lastIndexOf('/**', fnStart);
const comment = main3dSrc.slice(commentStart, fnStart);
assert(comment.includes("'pitch'"), "comment above isOnForageGround must record the 'pitch' decision");
assert(comment.includes('bonus') && comment.includes('animalSpawnOk'),
  'comment must record the shared side effects (trap bonus + animalSpawnOk)');
assert(comment.includes('isGrassPoint3D'),
  'comment must note the world3d.isGrassPoint3D pitch sync (dot 30)');

// ---------- 2) Map thật: pitch Phố Cổ tồn tại, điểm probe là pitch-only ----------
const pc = JSON.parse(readFileSync('public/maps/pho-co.json', 'utf8'));
const pitchPolys = (pc.landuse ?? []).filter((lu) => lu.kind === 'pitch');
assert(pitchPolys.length === 5, `pho-co must have 5 pitch polygons (got ${pitchPolys.length})`);
for (const [i, lu] of pitchPolys.entries()) {
  let sx = 0, sz = 0;
  for (const pt of lu.poly) { sx += pt[0]; sz += pt[1]; }
  const cx = sx / lu.poly.length, cz = sz / lu.poly.length;
  assert(pointInPoly(cx, cz, lu.poly), `pitch #${i} centroid (${cx.toFixed(1)}, ${cz.toFixed(1)}) must be inside its own polygon`);
}
// Điểm probe (676,30): trong pitch, ngoài mọi park/grass — đúng lý do
// trước đây không hái được (không phải do điểm đáp lệch hay bị chặn).
const inPitch = pitchPolys.some((lu) => pointInPoly(676, 30, lu.poly));
assert(inPitch, 'probe spot (676,30) must be inside a pitch polygon');
const inParkGrass = (pc.landuse ?? []).some((lu) =>
  (lu.kind === 'park' || lu.kind === 'grass') && pointInPoly(676, 30, lu.poly));
assert(!inParkGrass, 'probe spot (676,30) must NOT be inside any park/grass polygon (else forage already worked there)');
// Toàn map 56 pitch (HC 11, PC 5, GH 10, BM 30) — mở rộng có ý nghĩa
// khắp map, không chỉ 1 sân Phố Cổ.
let totalPitch = 0;
for (const zone of ['hoang-cau', 'pho-co', 'ga-hanoi', 'bach-mai']) {
  const map = JSON.parse(readFileSync(`public/maps/${zone}.json`, 'utf8'));
  totalPitch += (map.landuse ?? []).filter((lu) => lu.kind === 'pitch').length;
}
assert(totalPitch === 56, `whole map must have 56 pitch polygons (got ${totalPitch})`);

// ---------- 3) Autotest foragepitch đăng ký đủ ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi danh sách)
assert(autotestSrc.includes("'foragepitch'"), "AUTOTEST_NAMES must list 'foragepitch'");
assert(autotestSrc.includes('foragepitch: () => this.autotestForagePitch()'),
  "dispatch map must route 'foragepitch' to autotestForagePitch");
assert(autotestSrc.includes('async autotestForagePitch()'),
  'autotestForagePitch method must exist');
assert(autotestSrc.includes("this.autotestTeleport('pho-co', 676, 30, 'sân bóng Phố Cổ')"),
  'autotestForagePitch must teleport to the probed pitch spot (676,30) in pho-co');
assert(autotestSrc.includes('isOnForageGround(this.sim.player.x, this.sim.player.z)'),
  'autotestForagePitch must assert isOnForageGround at the teleported spot');
assert(expectedSrc.includes("'foragepitch'"), "EXPECTED_AUTOTESTS must list 'foragepitch'");

// ---------- 4) Đợt 30: isGrassPoint3D đồng bộ 'pitch' ----------
// Thú gặm cỏ qua isGrass của tickAnimal3D (chỉ deer/fawn, ban ngày) —
// phải nhận pitch thì thú đứng trên sân mới gặm cỏ được (trước đây
// chỉ spawn/hái được trên sân). Mở chung, không tách hàm: cả 3 caller
// (graze, acceptGrass spawn thỏ, vòng cỏ mở pickHerdCentre) đều hợp
// lý trên sân cỏ; nước/nhà vẫn bị chặn ở caller.
const world3dSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const grassStart = world3dSrc.indexOf('export function isGrassPoint3D');
assert(grassStart >= 0, 'isGrassPoint3D must exist in world3d.ts');
const grassBody = world3dSrc.slice(grassStart, world3dSrc.indexOf('\n}\n', grassStart));
assert(grassBody.includes("lu.kind !== 'pitch'"), "isGrassPoint3D must filter in 'pitch' (lu.kind !== 'pitch')");
assert(grassBody.includes("lu.kind !== 'park'") && grassBody.includes("lu.kind !== 'grass'"),
  "isGrassPoint3D must still accept 'park' and 'grass'");
const grassComment = world3dSrc.slice(world3dSrc.lastIndexOf('/**', grassStart), grassStart);
assert(grassComment.includes("'pitch'") && grassComment.includes('isOnForageGround'),
  "comment above isGrassPoint3D must record the 'pitch' sync with isOnForageGround");
assert(world3dSrc.includes('isGrass: (x, z) => isGrassPoint3D(map, x, z)'),
  'world3d.update must still pass isGrassPoint3D as the graze gate to tickAnimal3D');

console.log(`foragepitch checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
