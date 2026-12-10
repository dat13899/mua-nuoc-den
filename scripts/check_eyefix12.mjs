// check_eyefix12.mjs — Kiểm mắt + sửa visual phase 2 (đợt 12, việc 4).
// Pin các số đã đổi theo những gì mắt thấy trên ảnh chụp local:
//  1. Màu mái/tường: nhà nhỏ ra xám nhợt (#b8b8b6, R≈G≈B) vì mix cũ
//     chỉ giữ 45% màu mái / 15% màu tường (mix01(a,b,t) = a*t +
//     b*(1−t)). Nay mái giữ 85%, tường giữ 95% — tường vàng đất
//     phải giữ sắc ấm (R−B ≥ 0.12), mái ngói phải giữ độ bão hòa.
//  2. Ánh sáng ngày: hemi cũ xanh-trắng làm mặt khuất nắng mất sắc
//     ấm → hemi ngày ấm (trời 0xfff3e2 / đất 0x9a8d76).
//  3. Hoàng hôn cũ nhuộm đường nhựa thành nâu (#6b442a) → mặt trời
//     bớt cam (0xffab6e) + cường độ 1.65 → 1.5.
//  4. Đêm cũ tối đến mức nhân vật tàng hình (đường #030917) → mặt
//     trời 0.48 → 0.55, hemi 0.38 → 0.46. ACES exposure: đợt 21
//     warmhanoi đổi 1.15 → 1.08 (mắt thấy exposure cũ + nắng/hemi
//     sáng làm cả khung trôi về be/xám, Bạch Mai trắng bệch) — vẫn
//     pin số chính xác để không ai vặn bừa, chỉ đổi giá trị theo.
//  5. Bó vỉa cắt ngang mặt đường khác (dải nằm giữa ngã rẽ Phố Cổ):
//     plan rà cắt đã có — check hành vi nằm ở check_b2streets3d.mjs,
//     ở đây chỉ pin wiring (helper curbOnOtherRoad tồn tại).
// Fail-on-old: FAILS on master 5990a20 (mix cũ + hemi/hoàng hôn/đêm cũ).
// Run: node scripts/check_eyefix12.mjs
import { buildSyncCached } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };

const out = join(tmpdir(), 'check-eyefix12-bundle.mjs');
try {
  buildSyncCached({ entryPoints: ['scripts/check-b1-city-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.buildingColors3D !== 'function') {
  console.log('FAIL: buildingColors3D missing from src/renderer3d/cityMesh.ts');
  process.exit(1);
}
const { buildingColors3D } = m;
const citySrc = readFileSync('src/renderer3d/cityMesh.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');

// ---------- 1) mái/tường giữ màu gốc (giá trị, không chỉ regex) ----------
{
  // Nhà nhỏ (h < 20, không phải hospital): tường vàng đất/kem phải
  // giữ sắc ấm — R−B ≥ 0.12 với mọi idx thử. Mix cũ (giữ 15%) cho
  // R−B ≈ 0.02 (xám nhợt); mix mới (giữ 95%) cho ≥ 0.13.
  let warm = 0; const N = 31;
  for (let idx = 0; idx < N; idx++) {
    const { wall } = buildingColors3D({ cat: 'house', h: 6, poly: [[0, 0], [1, 0], [1, 1], [0, 1]] }, idx);
    if (wall[0] - wall[2] >= 0.12) warm++;
  }
  assert(warm === N, `buildingColors3D: only ${warm}/${N} house walls keep a warm tint (R-B >= 0.12) — walls wash out to grey`);
  // Mái ngói phải giữ độ bão hòa: (max−min) ≥ 0.2 với ít nhất 40%
  // idx thử (bảng mái có 5/8 màu bão hòa cao). Mix cũ (giữ 45%)
  // chỉ cho ~0.19 tối đa ở màu ngói đậm nhất.
  let saturated = 0;
  for (let idx = 0; idx < N; idx++) {
    const { roof } = buildingColors3D({ cat: 'house', h: 6, poly: [[0, 0], [1, 0], [1, 1], [0, 1]] }, idx);
    const mx = Math.max(...roof), mn = Math.min(...roof);
    if (mx - mn >= 0.2) saturated++;
  }
  assert(saturated >= Math.floor(N * 0.4), `buildingColors3D: only ${saturated}/${N} house roofs keep saturation >= 0.2 — roofs wash out to grey`);
  // Tháp/hospital vẫn giữ palette trắng F4map riêng (không đổi).
  const tower = buildingColors3D({ cat: 'house', h: 25, poly: [[0, 0], [1, 0], [1, 1], [0, 1]] }, 3);
  assert(tower.wall[0] > 0.85 && tower.wall[1] > 0.9, `towers must keep the near-white F4map palette (got wall ${tower.wall.map((v) => v.toFixed(2))})`);
}

// ---------- 2) ánh sáng ngày ấm ----------
assert(/hemiLight\.color\.setHex\(0xfff3e2\)/.test(mainSrc), 'main3d.ts: day hemisphere sky must be warm 0xfff3e2 (not blue-white 0xeaf4ff)');
assert(/hemiLight\.groundColor\.setHex\(0x9a8d76\)/.test(mainSrc), 'main3d.ts: day hemisphere ground must be warm 0x9a8d76 (not blue-grey 0x8896a8)');

// ---------- 3) hoàng hôn bớt cam ----------
assert(/sunLight\.color\.setHex\(0xffab6e\); sunLight\.intensity = 1\.5;/.test(mainSrc), 'main3d.ts: sunset sun must be 0xffab6e at intensity 1.5 (old 0xff9c54 @ 1.65 turned roads chocolate-brown)');
assert(/hemiLight\.color\.setHex\(0xffd9b8\)/.test(mainSrc), 'main3d.ts: sunset hemisphere must be 0xffd9b8 (old 0xffcca4 over-saturated the scene)');

// ---------- 4) đêm sáng hơn một chút, ACES exposure không đổi ----------
assert(/sunLight\.color\.setHex\(0x6b8ec2\); sunLight\.intensity = 0\.55;/.test(mainSrc), 'main3d.ts: night sun must be 0.55 (old 0.48 hid the player)');
assert(/hemiLight\.color\.setHex\(0x2c4062\); hemiLight\.groundColor\.setHex\(0x161b24\); hemiLight\.intensity = 0\.46;/.test(mainSrc), 'main3d.ts: night hemisphere must be 0.46 (old 0.38 left roads near-black)');
assert(/toneMappingExposure = 1\.08;/.test(mainSrc), 'main3d.ts: ACES exposure must be 1.08 (warmhanoi đợt 21 — 1.15 cũ trôi sáng làm phố be/xám, Bạch Mai trắng bệch)');

// ---------- 5) wiring cắt bó vỉa khỏi mặt đường khác ----------
assert(citySrc.includes('curbOnOtherRoad'), 'cityMesh.ts: curbOnOtherRoad helper must exist (trims curbs off other roads)');
assert(citySrc.includes('curbSegGrid'), 'cityMesh.ts: curbSegGrid must exist (segment grid for the curb trim)');

console.log(`check_eyefix12: ${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
