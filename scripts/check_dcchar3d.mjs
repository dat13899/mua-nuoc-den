// check_dcchar3d.mjs — nhân vật Dead Cells thành billboard 8 hướng
// (dcchar, opt-in ?dcchar=1 — MẶC ĐỊNH TẮT, rig 3D giữ nguyên).
// Art: 64 sprite nền trong suốt render từ model 3D low-poly Blender
// (8 hướng × 8 frame đi bộ, xem
// ~/workspace/pilot-previews/deadcells-char/REPORT.md), downscale
// 512→256 bằng PIL LANCZOS (tổng 12.629 KiB → 1.516 KiB, nhỏ 8,3×;
// ở cỡ chơi ~30px không phân biệt được 512/256 — đã xem bằng mắt
// 3 cặp so sánh phóng 6×).
// - Chỉ 1 người chơi nên KHÔNG InstancedMesh — 1 THREE.Mesh thường +
//   đổi .map theo hướng/frame (1 draw call + 1 blob). Billboard trụ
//   như dsbicycle (alphaTest 0.5, frustumCulled false, tint đêm qua
//   dsnight, KHÔNG sway), plane nguyên khung 2,1×2,1m, y = −0,15.
// - Hướng 8 dir theo góc tới camera (dcCharDirFor, ngưỡng ±22,5°,
//   y hệt dsZombieDirFor chia 8); frame đi bộ theo walkPhase
//   (dcCharFrameFor, 1 vòng sin = 1 loop 8 frame; đứng yên → frame 1).
// - Wiring main3d: tạo mesh + blob sau khối dsbicycle, refreshDcChar
//   cạnh refreshDsBicycles, chỉ ẩn playerRig.hips (vòng vàng + blob
//   dưới chân là con của playerGroup nên vẫn hiện).
// Pure-logic self-check (node, no browser): cờ opt-in mặc định TẮT,
// hàm tồn tại, texture được tham chiếu + file tồn tại, kích thước,
// autotest dcchar đăng ký.
// Run: node scripts/check_dcchar3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 56f2d9bc
// (không có dcchar3d.ts, không có cờ ?dcchar).
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const approx = (a, b) => Math.abs(a - b) < 0.005;

const out = join(tmpdir(), 'check-dcchar3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dcchar3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dcchar3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DCCHAR_ENABLED, DC_CHAR_SIZE, DC_CHAR_GROUND_Y, dcCharDirFor, dcCharFrameFor, dcCharFileFor } = m;

const dccharSrc = readFileSync('src/renderer3d/dcchar3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH TẮT (opt-in ?dcchar=1) ----------
// Trong node (không có window) cờ false; ở trình duyệt chỉ bật khi
// URL có ?dcchar=1 — ngược với dsbicycle/dscar opt-out (mặc định bật).
assert(DCCHAR_ENABLED === false, 'DCCHAR_ENABLED must be false in node (no window; browser default is OFF unless ?dcchar=1)');
assert(dccharSrc.includes("get('dcchar') === '1'"), "dcchar flag must read exactly get('dcchar') === '1' (opt-in, default OFF)");

// ---------- 2) Hàm tạo billboard tồn tại ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(dccharSrc.includes('export function createDcCharMesh'), 'createDcCharMesh must exist in dcchar3d.ts');
assert(dccharSrc.includes('export function setDcCharFrame'), 'setDcCharFrame must exist in dcchar3d.ts');
assert(dccharSrc.includes('export function createDcCharBlobMesh'), 'createDcCharBlobMesh must exist in dcchar3d.ts');
assert(dccharSrc.includes('export function dcCharDirFor'), 'dcCharDirFor must exist in dcchar3d.ts');
assert(dccharSrc.includes('export function dcCharFrameFor'), 'dcCharFrameFor must exist in dcchar3d.ts');
assert(dccharSrc.includes('alphaTest: 0.5'), 'billboard material must use alphaTest 0.5 (no transparent sorting bugs, like dstree/dsanimal/dscar)');
assert(dccharSrc.includes('frustumCulled = false'), 'billboard mesh must disable frustum culling (boundingSphere cache bug, like dstree/dsanimal/dscar)');
assert(dccharSrc.includes('patchDsNightShader'), 'billboard material must use the dsnight patch (character must darken at night like trees/animals/cars)');
assert(!dccharSrc.includes('uTime'), 'character billboard must NOT sway (no uTime uniform — characters do not sway like trees/animals)');
assert(dccharSrc.includes("customProgramCacheKey = () => 'dcchar-billboard-v1'"), 'character billboard must have its own program cache key (dcchar-billboard-v1)');
assert(dccharSrc.includes("name = 'dcchar'"), "billboard mesh must be named 'dcchar' (autotest counts it by name)");
assert(dccharSrc.includes("name = 'dcchar-blob'"), "blob mesh must be named 'dcchar-blob' (autotest counts it by name)");
assert(dccharSrc.includes('for (let d = 0; d < 8; d++) for (let f = 1; f <= 8; f++) loadDcCharTexture(d, f)'), 'createDcCharMesh must preload all 64 textures at creation (lazy load per frame makes the sprite blink out on first sight of a new dir/frame — seen in the walk probe)');
assert(dccharSrc.includes('img.complete'), 'setDcCharFrame must only swap .map once the new texture image is complete (keep the old frame instead of blinking out)');

// ---------- 3) Texture được tham chiếu + file tồn tại ----------
// 64 file 8 hướng × 8 frame (d=0..7, f=1..8), downscale 256.
for (let d = 0; d < 8; d++) {
  for (let f = 1; f <= 8; f++) {
    const file = `dcchar-d${d}-f${f}.png`;
    assert(dcCharFileFor(d, f) === file, `dcCharFileFor(${d}, ${f}) must be ${file}`);
    assert(existsSync(`public/textures/${file}`), `texture file public/textures/${file} must exist`);
  }
}

// ---------- 3b) Nền sạch: whiteT0 = 0 + whiteF/whiteVis ≤ 110 mỗi file ----------
// Đo thật bằng scripts/ds-texture-process.py --measure (node không
// có PNG decoder nên spawn python đo, parse 3 cột whiteF/whiteVis/
// whiteT0). Đã đo 2026-12-13 trên cả 64 file 256: TỔNG 3997/128/0,
// whiteT0 = 0 mọi file, whiteVis ≤ 5/file, max whiteF/file 108
// (dir2_f6) — xem REPORT.md.
//
// ĐÍNH CHÍNH SỐ ĐO PLAN.md: số 657/657/0, max 84 trong plan là đo
// trên bản 512 GỐC (dir4_f3 = 84, dir2_f1 = 0 ở 512). Downscale
// LANCZOS 512→256 trộn mép lưỡi katana sáng với nền trong suốt nên
// whiteF tăng (dir2_f1: 0 → 105, dir4_f3: 84 → 100); whiteT0 vẫn
// 0 mọi file, whiteVis chỉ ≤ 5/file nên vệt trắng NHÌN THẤY gần
// như không có — vẫn là mép AA của art thật, không phải quầng trắng.
//
// NGOẠI LỆ ĐÃ BIẾT (KHÔNG assert 0, KHÔNG sửa art):
// - white_fringe = pixel bán trong suốt (alpha 1–254) có cả 3 kênh
//   RGB > 200. Lưỡi katana #C8CCD2 (200/204/210) — mép AA của lưỡi
//   ở mặt sau (dir4, lưỡi chéo to trước ba lô: 84–100/file) và
//   profile trái (dir2: 91–108/file, lưỡi katana dọc thân) dính
//   đúng ngưỡng này. Đó là mép AA của art thật, không phải quầng
//   trắng (quầng trắng phải có whiteT0 > 0).
// - whiteVis chỉ 0–5/file: vài px tròng trắng mắt ở góc profile
//   (dir2/dir7) + mép lưỡi katana nhìn thấy — art thật, không đáng kể.
// - Mũi katana chạm/cắt mép trên khung ở hướng trước (bbox alpha>30:
//   top=0, w=298, h=489) — cần ortho_scale 2,1→2,3 nếu kiểm mắt
//   chứng minh lộ rõ trong game (chưa render lại cho prototype).
// - Mắt ở góc profile lòi như mảng trắng trên má (2 cầu mắt trắng
//   đặt hơi nhô về trước).
// - Vạt áo (hem) thò ra như cái tab ở hông (hem rộng 0,44 so với
//   torso 0,42 + vỏ outline phóng 1,05×).
const dccharFiles = [];
for (let d = 0; d < 8; d++) for (let f = 1; f <= 8; f++) dccharFiles.push(`dcchar-d${d}-f${f}.png`);
for (const f of dccharFiles) {
  const r = spawnSync('python3', ['scripts/ds-texture-process.py', '--measure', `public/textures/${f}`], { encoding: 'utf8' });
  const line = (r.stdout ?? '').split('\n').find((l) => l.includes(f)) ?? '';
  const cols = line.trim().split(/\s+/);
  // Cột: file fringe whiteF whiteVis trAdj whiteT0.
  const whiteF = Number(cols[2]), whiteVis = Number(cols[3]), whiteT0 = Number(cols[5]);
  assert(r.status === 0 && cols.length >= 6 && whiteT0 === 0 && whiteF <= 110 && whiteVis <= 110,
    `${f} must measure whiteT0=0 and whiteF/whiteVis <= 110 (got ${whiteF}/${whiteVis}/${whiteT0}; raw: ${line.trim() || r.stderr?.slice(0, 120)})`);
}

// ---------- 4) Kích thước plane + y đặt ----------
// Nguyên khung ortho 2,1×2,1m, y = −0,15 (chân chạm đất đúng).
assert(approx(DC_CHAR_SIZE.w, 2.1) && approx(DC_CHAR_SIZE.h, 2.1), `char plane must be 2.1x2.1m (got ${DC_CHAR_SIZE.w}x${DC_CHAR_SIZE.h})`);
assert(approx(DC_CHAR_GROUND_Y, -0.15), `char ground Y must be -0.15 (got ${DC_CHAR_GROUND_Y})`);

// ---------- 5) Chọn hướng theo góc tới camera (pure, 8 hướng) ----------
// Nhân vật yaw 0 đối mặt +Z; camera ở +Z → dir0 (trước), −Z → dir4
// (sau), +X → dir2 (profile trái), −X → dir6 (profile phải);
// +X+Z → dir1, −X−Z → dir5 (y hệt dsZombieDirFor chia 8).
assert(typeof dcCharDirFor === 'function', 'dcCharDirFor must exist in dcchar3d.ts');
assert(dcCharDirFor(0, 0, 0, 0, 1) === 0, 'camera trước mặt (yaw 0, cam +Z) phải cho dir0');
assert(dcCharDirFor(0, 0, 0, 0, -1) === 4, 'camera sau lưng (yaw 0, cam −Z) phải cho dir4');
assert(dcCharDirFor(0, 0, 0, 1, 0) === 2, 'camera bên trái (yaw 0, cam +X) phải cho dir2');
assert(dcCharDirFor(0, 0, 0, -1, 0) === 6, 'camera bên phải (yaw 0, cam −X) phải cho dir6');
assert(dcCharDirFor(0, 0, 0, 1, 1) === 1, 'camera chéo trước-trái (yaw 0, cam +X+Z) phải cho dir1');
assert(dcCharDirFor(0, 0, 0, -1, -1) === 5, 'camera chéo sau-phải (yaw 0, cam −X−Z) phải cho dir5');
assert(dcCharDirFor(Math.PI / 2, 0, 0, 1, 0) === 0, 'nhân vật quay đông (yaw π/2), camera ở đông phải cho dir0');

// ---------- 6) Frame đi bộ theo walkPhase (pure) ----------
// 1 vòng sin = 1 loop 8 frame; f(0)=1, f(π/4)=2, f(2π)=1 (loop kín),
// f(2π·7/8)=8. Đứng yên → frame 1 (do caller giữ, xem main3d).
assert(typeof dcCharFrameFor === 'function', 'dcCharFrameFor must exist in dcchar3d.ts');
assert(dcCharFrameFor(0) === 1, 'walkPhase 0 phải cho frame 1');
assert(dcCharFrameFor(Math.PI / 4) === 2, 'walkPhase π/4 phải cho frame 2');
assert(dcCharFrameFor(2 * Math.PI) === 1, 'walkPhase 2π phải loop kín về frame 1');
assert(dcCharFrameFor(2 * Math.PI * 7 / 8) === 8, 'walkPhase 2π·7/8 phải cho frame 8');

// ---------- 7) Wiring: main3d ----------
// Tạo mesh + blob sau khối dsbicycle, refresh mỗi frame cạnh
// refreshDsBicycles, chỉ ẩn playerRig.hips (vòng vàng + blob dưới
// chân là con của playerGroup nên vẫn hiện).
assert(mainSrc.includes('DCCHAR_ENABLED'), 'main3d.ts must gate the DC character billboard on DCCHAR_ENABLED');
assert(mainSrc.includes('createDcCharMesh'), 'main3d.ts must create the DC character billboard via createDcCharMesh');
assert(mainSrc.includes('createDcCharBlobMesh'), 'main3d.ts must create the DC character blob via createDcCharBlobMesh');
assert(mainSrc.includes('refreshDcChar'), 'main3d.ts must refresh the DC character billboard every frame via refreshDcChar');
assert(mainSrc.includes('dcCharDirFor'), 'main3d.ts must pick the DC character texture by camera angle via dcCharDirFor');
assert(mainSrc.includes('dcCharFrameFor'), 'main3d.ts must pick the DC character walk frame via dcCharFrameFor');
assert(mainSrc.includes('playerRig.hips.visible = !DCCHAR_ENABLED'), 'main3d.ts must hide only playerRig.hips when DCCHAR_ENABLED (gold ring + foot blob stay visible)');
assert(mainSrc.includes('DC_CHAR_GROUND_Y'), 'main3d.ts must place the DC character plane at DC_CHAR_GROUND_Y (-0.15)');

// ---------- 8) Autotest dcchar đăng ký ----------
// (đăng ký tên trong AUTOTEST_NAMES + EXPECTED_AUTOTESTS do
// check_autotest3d.mjs pin; ở đây chỉ pin hàm test tồn tại.)
assert(autotestSrc.includes('autotestDcchar'), 'autotest3d.ts must define autotestDcchar');
assert(autotestSrc.includes('dcchar: () => this.autotestDcchar()'), 'autotest registry must map dcchar to autotestDcchar');
assert(autotestSrc.includes('DCCHAR_ENABLED'), 'autotest3d.ts must branch on DCCHAR_ENABLED (opt-in ?dcchar=1 keeps the 3D rig by default)');

// ---------- 9) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dcchar3d.mjs'), 'check_all.mjs must register check_dcchar3d.mjs');

console.log(`dcchar checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
