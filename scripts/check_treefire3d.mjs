// check_treefire3d.mjs — đợt 31 việc 1/4: cây cháy 2D kiểu Don't
// Starve (mặc định BẬT từ đợt 35, cùng cờ dstree) — lửa cây đang cháy
// hiện bằng sprite billboard trụ (khớp cây billboard) thay cho cone
// cam 3D cũ, khói billboard xám vẽ bằng canvas, đèn cam giữ nguyên.
// ?dstree=0 mới tắt (opt-out, về lửa 3D cũ).
// - PLACEHOLDER: texture lửa là ảnh AI làm mẫu test tạm — art cuối
//   vẽ lại bằng tay/Aseprite sau (ghi ở đầu dstreefire3d.ts);
//   check này chỉ pin wiring + kích thước, không pin art.
// Pure-logic self-check (node, no browser): cờ mặc định BẬT ở trình
// duyệt (bundle node không có window nên vẫn false), hàm tạo tồn tại,
// kích thước lửa/khói theo lửa 3D cũ, lửa KHÔNG ăn tint đêm (ban đêm
// vẫn sáng hết cỡ — lửa là nguồn sáng).
// Run: node scripts/check_treefire3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 33122c6e
// (không có dstreefire3d.ts, không có hook igniteTreeFire, không có
// autotest 'treefire').
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const approx = (a, b) => Math.abs(a - b) < 1e-9;

const out = join(tmpdir(), 'check-treefire3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-treefire3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dstreefire3d missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const {
  DSTREE_FIRE_ENABLED, DSTREE_FIRE_FLAME_H, DSTREE_FIRE_FLAME_Y,
  DSTREE_FIRE_ASPECT, DSTREE_FIRE_FLAME_W, DSTREE_FIRE_SMOKE_H,
  DSTREE_FIRE_SMOKE_W, DSTREE_FIRE_SMOKE_Y, DSTREE_FIRE_FILE, dsFlameSize,
} = m;

const fireSrc = readFileSync('src/renderer3d/dstreefire3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const expectedSrc = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH BẬT (đợt 35) ----------
// Trong node (không có window) cờ false; ở trình duyệt lửa cây 2D BẬT
// mặc định, chỉ tắt khi URL có ?dstree=0 (opt-out, cùng cờ dstree).
assert(DSTREE_FIRE_ENABLED === false, 'DSTREE_FIRE_ENABLED must be false in node (no window; browser default is ON unless ?dstree=0)');
assert(fireSrc.includes("get('dstree') !== '0'"), "treefire flag must read exactly get('dstree') !== '0' (same flag as the tree billboards, default ON, opt-out ?dstree=0)");
assert(fireSrc.startsWith('// PLACEHOLDER'), 'dstreefire3d.ts must start with the PLACEHOLDER note (AI art is a temp sample)');

// ---------- 2) Hàm tạo + kích thước theo lửa 3D cũ ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(fireSrc.includes('export function createDstreeTreeFireGroup'), 'createDstreeTreeFireGroup must exist in dstreefire3d.ts');
assert(DSTREE_FIRE_FLAME_H === 3.6, 'flame height must be 3.6m (old 3D cone: base y 0.6 + 3.2 tall, top ~3.8m)');
assert(DSTREE_FIRE_FLAME_Y === 0.2, 'flame base must be y=0.2m (licks up from the ground, top 3.8m like the old cone)');
assert(approx(DSTREE_FIRE_ASPECT, 512 / 1124), 'flame aspect must be 512/1124 (measured from the trimmed PNG)');
assert(approx(DSTREE_FIRE_FLAME_W, 3.6 * 512 / 1124), 'flame width must be height x aspect');
assert(DSTREE_FIRE_SMOKE_H === 7 && DSTREE_FIRE_SMOKE_W === 3 && DSTREE_FIRE_SMOKE_Y === 2.5,
  'smoke billboard must be 3m wide x 7m tall from y=2.5 (old 3D smoke column: 10m tall centred y=6.5)');
assert(DSTREE_FIRE_FILE === 'dstree-fire.png', 'flame texture file must be dstree-fire.png');
assert(existsSync(`public/textures/${DSTREE_FIRE_FILE}`), `referenced texture public/textures/${DSTREE_FIRE_FILE} must exist on disk`);
assert(fireSrc.includes("`/textures/${DSTREE_FIRE_FILE}`"), 'flame texture must be loaded from /textures/dstree-fire.png');
{
  const s = dsFlameSize(3.6);
  assert(approx(s.w, 3.6 * 512 / 1124) && s.h === 3.6, 'dsFlameSize(3.6) must return width = height x aspect');
}
// Billboard trụ + nhấp nháy trong shader (không tốn JS mỗi frame) +
// alphaTest cho lửa (như cây), transparent mềm cho khói.
assert(fireSrc.includes('onBeforeCompile'), 'fire billboard must use onBeforeCompile for the Y-axis billboard vertex shader');
assert(fireSrc.includes('modelMatrix[3][0]'), 'fire billboard must read its position from modelMatrix when not instanced (per-fire Mesh, not InstancedMesh — otherwise the flame renders at world origin)');
assert(fireSrc.includes('flick'), 'flame shader must flicker (time-based scale pulse, not a static sprite)');
assert(fireSrc.includes('alphaTest: 0.5'), 'flame material must use alphaTest 0.5 (no transparent sorting issues, like the trees)');
assert(fireSrc.includes('depthTest: false'), 'flame + smoke must disable depthTest (coplanar with the tree billboard — otherwise the canopy occludes the flame, seen in eye-check round 1)');
assert(fireSrc.includes('renderOrder = 10'), 'flame mesh must render on top of the tree billboard (renderOrder 10)');
assert(fireSrc.includes('renderOrder = 9'), 'smoke mesh must render above the tree billboard (renderOrder 9)');
assert(fireSrc.includes("group.name = 'dstree-treefire'"), "fire group must be named 'dstree-treefire' (autotest hook)");
assert(fireSrc.includes('userData.dsTreeFire = true'), 'fire group must be marked userData.dsTreeFire (autotest hook)');
assert(fireSrc.includes('userData.dsFlame = true'), 'flame mesh must be marked userData.dsFlame (autotest hook)');
assert(fireSrc.includes('userData.dsSmoke = true'), 'smoke mesh must be marked userData.dsSmoke (autotest hook)');

// ---------- 3) Lửa ban đêm vẫn sáng (KHÔNG ăn tint đêm) ----------
// dsnight3d tint đêm k≈0,335 chỉ dành cho cây/nội thất — lửa là nguồn
// sáng nên phải sáng hết cỡ cả ngày lẫn đêm, kèm đèn cam cũ.
assert(!fireSrc.includes('patchDsNightShader'), 'flame must NOT use the dsnight tint (a light source stays full-bright at night)');
assert(!fireSrc.includes('uNightTint'), 'flame shader must not reference the night tint uniform');
assert(fireSrc.includes('new THREE.PointLight(0xff7b24, 1.2, 18, 1.5)'), 'fire group must keep the old orange PointLight (0xff7b24, 1.2, 18m)');

// ---------- 4) Wiring: main3d chỉ dùng lửa 2D khi cờ bật ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(mainSrc.includes("from './dstreefire3d'"), 'main3d must import createDstreeTreeFireGroup from dstreefire3d');
assert(mainSrc.includes('createDstreeTreeFireGroup(f)'), 'addTreeFireVisual must build the 2D fire group when ?dstree=1');
assert(mainSrc.includes('if (DSTREE_ENABLED) {'), 'tree fire visual must branch on DSTREE_ENABLED');
assert(mainSrc.includes('new THREE.ConeGeometry(1.1, 3.2, 8)'), 'old 3D flame cone must still exist (default-off path)');
assert(mainSrc.includes('igniteTreeFire: (x: number, z: number)'), 'main3d must expose the igniteTreeFire test hook');
assert(mainSrc.includes('treeFireCount: () =>'), 'main3d must expose the treeFireCount test hook');
// Nút debug 🔥 Đốt cây gần nhất (debug3d + debugHost) — để kiểm mắt
// lửa 2D mà không cần đợi sét đánh.
const dbgSrc = readFileSync('src/renderer3d/debug3d.ts', 'utf8');
assert(dbgSrc.includes("id=\"debug-burn-tree\""), 'debug panel must have the burn-tree button (id debug-burn-tree)');
assert(dbgSrc.includes('debugIgniteNearestTree'), 'debug3d must define debugIgniteNearestTree');
assert(mainSrc.includes('igniteNearestTree: () =>'), 'debugHost must implement igniteNearestTree');

// ---------- 5) Autotest treefire đăng ký đủ ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi danh sách)
assert(autotestSrc.includes("'treefire'"), "AUTOTEST_NAMES must list 'treefire'");
assert(autotestSrc.includes('treefire: () => this.autotestTreefire()'),
  "dispatch map must route 'treefire' to autotestTreefire");
assert(autotestSrc.includes('async autotestTreefire()'),
  'autotestTreefire method must exist');
assert(autotestSrc.includes('igniteTreeFire('),
  'autotestTreefire must ignite a real tree via the igniteTreeFire hook');
assert(autotestSrc.includes('dsTreeFire'),
  'autotestTreefire must look for the dstree-treefire group in the scene');
assert(autotestSrc.includes('getWorldPosition(flamePos)'),
  'autotestTreefire must check the flame sprite world position matches the burning tree (not world origin)');
assert(autotestSrc.includes('DSTREE_FIRE_FILE'),
  'autotestTreefire must check the flame texture file name');
assert(autotestSrc.includes('advanceClockNatural(180)'),
  'autotestTreefire must advance 3h game to prove the tree burns out');
assert(expectedSrc.includes("'treefire'"), "EXPECTED_AUTOTESTS must list 'treefire'");

// ---------- 6) Đợt 33 fireflat — nằm phẳng khi camera dốc ----------
// Copy cơ chế treemap đợt 32 (dstree3d.ts): shader phải tính sinElev
// từ hướng đầy đủ tới camera và blend trục dọc quad từ Y sang -fwdV
// khi sinElev 0.85→0.95 (góc chơi thường phi 0.64 / sinElev ~0,80
// không đổi; chỉ góc dốc phi ≲ 0,55 mới phẳng dần). Chiều dài khi
// phẳng co về chiều rộng sprite (lửa 1,64m, khói 3m) thành blob gần
// tròn; nâng về y=0,15 chống z-fight; sway tắt dần theo (1 - flatF);
// flicker + depthTest/renderOrder giữ nguyên (lửa vẫn sáng đêm).
assert(fireSrc.includes('float sinElev') && fireSrc.includes('smoothstep(0.85, 0.95, sinElev)'), 'fire shader must flatten toward the ground when the camera looks steeply down (smoothstep(0.85, 0.95, sinElev), same as treemap)');
assert(fireSrc.includes('vec3 vertV = mix(vec3(0.0, 1.0, 0.0), -fwdV, flatF)'), 'fire vertical axis must blend from Y to -fwdV so the flat quad faces up (FrontSide visible from above)');
assert(fireSrc.includes('mix(iscale.y, iscale.x, flatF)'), 'flat fire/smoke length must shrink from sprite height to sprite width (round top-down blob, no long streak)');
assert(fireSrc.includes('flatF * (0.15 - ipos.y)'), 'flat fire/smoke must lift to y=0.15 (no z-fight with the ground/blob shadow)');
assert(fireSrc.includes('(1.0 - flatF)'), 'fire sway must fade out as the quad flattens');
// ---------- 6b) Đợt 35 firegate — cổng flatF theo khoảng cách ----------
// Copy treemapnear đợt 34 (dstree3d.ts): lửa/khói gần (dist 20m,
// phi 0,24) ở góc dốc nằm bẹp đọc như lửa đổ — nên flatF nhân thêm
// smoothstep(40, 50, |toCamFull|): chỉ phẳng khi lửa đủ xa camera,
// zoom gần giữ billboard đứng. Cache key bump v3 (shader đổi).
assert(fireSrc.includes('flatF *= smoothstep(40.0, 50.0, length(toCamFull))'), 'fire/smoke flatF must be distance-gated (smoothstep(40, 50, |toCamFull|)) so near fire stays standing instead of flattening at a steep angle');
assert(fireSrc.includes("'dstree-fire-flame-v3'") && fireSrc.includes("'dstree-fire-smoke-v5'"), 'fire program cache keys must be flame v3 (unchanged) and smoke v5 (size grow added in đợt 37)');

// ---------- 6c) Đợt 35 smokeflat — khói phẳng đậm hơn ----------
// flatF truyền sang fragment qua varying vFlatF để nhân alpha khói khi
// phẳng (x2.6 ở flatF=1) mà không đổi khói đứng ở góc thường (flatF=0).
// Chỉ khói (không flicker) mới có varying — lửa dùng alphaTest.
assert(fireSrc.includes('varying float vFlatF'), 'smoke shader must pass flatF to the fragment shader via varying vFlatF');
assert(fireSrc.includes('diffuseColor.a *= (1.0 + 1.6 * vFlatF)'), 'flat smoke must boost alpha with flatF (x2.6 at flatF=1) so the top-down blob reads on bright and dark ground');
assert(fireSrc.includes('vFlatF = flatF;'), 'smoke vertex shader must write flatF into vFlatF');

// ---------- 6d) Đợt 36 smokefar — khói xa đọc hơn ----------
// Khói ở dist 100+ vẫn mờ dù đợt 35 đã đậm ×2,6 khi phẳng: thêm
// vDistF = smoothstep(60, 150, dist) → alpha ×(1 + 1,2·vDistF) và RGB
// tối thêm ×(1 − 0,15·vDistF) để tăng contrast. Khói gần (<60m) không
// đổi (vDistF=0). Cache key khói bump v3 → v4; lửa giữ v3 (không chạm).
assert(fireSrc.includes('varying float vDistF'), 'smoke shader must pass a distance factor to the fragment shader via varying vDistF');
assert(fireSrc.includes('vDistF = smoothstep(60.0, 150.0, length(toCamFull))'), 'smoke distance factor must ramp 60→150m so near smoke is unchanged and far smoke gets bolder');
assert(fireSrc.includes('diffuseColor.a *= (1.0 + 1.6 * vFlatF) * (1.0 + 1.8 * vDistF)'), 'far smoke must boost alpha with distance on top of the flat boost');
assert(fireSrc.includes('diffuseColor.rgb *= (1.0 - 0.25 * vDistF)'), 'far smoke must darken slightly with distance for contrast against bright ground/sky');
assert(fireSrc.includes("'dstree-fire-smoke-v5'"), 'smoke program cache key must be bumped to v5 (size grow added in đợt 37)');

// ---------- 6e) Đợt 37 smokegrow — khói xa TO HƠN, không chỉ đậm hơn ----------
// Alpha đã bão hòa ×2,8 ở dist ≥150m (đợt 36) nên ở d200 sprite 3×7m
// chỉ còn vài pixel — tăng alpha nữa vô ích (giới hạn pixel), phải
// tăng diện tích phủ: growF = 1 + 0,7·smoothstep(60, 150, dist) nhân
// vào cả 2 offset billboard trong wp3 (khói xa ≥150m to ×1,7:
// 3×7m → 5,1×11,9m; blob phẳng 3m → 5,1m). Khói gần (<60m) growF=1
// không đổi; lửa giữ growF=1.0 (không chạm). Cache key khói v4 → v5.
assert(fireSrc.includes('float growF = 1.0 + 0.7 * smoothstep(60.0, 150.0, length(toCamFull))'), 'far smoke must grow with distance (growF = 1 + 0.7 * smoothstep(60, 150, dist), ~1.7x at 150m+) so it covers more pixels at d200 instead of only getting more opaque');
assert(fireSrc.includes('float growF = 1.0;'), 'flame must keep growF = 1.0 (only smoke grows with distance)');
assert(fireSrc.includes(') * growF + vertV * (') && fireSrc.includes(') * growF + vec3(0.0, flatF * (0.15 - ipos.y), 0.0)'), 'growF must scale both billboard offsets (width + height) in wp3, anchored at the sprite base');

// ---------- 7) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_treefire3d.mjs'), 'check_all.mjs must register check_treefire3d.mjs');

console.log(`treefire checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
