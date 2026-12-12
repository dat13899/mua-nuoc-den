// check_dsanimal3d.mjs — đợt 37 việc 2: thú hoang + zombie 2D billboard
// kiểu Don't Starve sau cờ mới ?dsanimal=1, MẶC ĐỊNH TẮT.
// Đợt 38 việc 1: zombie 4 hướng (trước/sau/trái/phải theo góc tới
// camera) + flash trắng khi trúng đòn + blob shadow cho thú.
// - 5 mẫu art đã duyệt (đợt 36): thỏ đứng / thỏ ngủ / hươu đứng / hươu
//   gặm cỏ (hoa thừa đã cắt) / zombie; hươu con dùng texture hươu đứng
//   thu nhỏ; hươu/hươu con ngủ + xác thú/zombie giữ mesh 3D cũ.
// - Billboard trụ như cây dstree (alphaTest 0.5, frustumCulled false,
//   sway nhẹ, tint đêm qua dsnight) — pose thể hiện bằng texture,
//   không xoay quad.
// - PLACEHOLDER: toàn bộ texture là ảnh AI làm mẫu test tạm — art cuối
//   vẽ lại bằng tay/Aseprite sau (ghi ở đầu dsanimal3d.ts); check này
//   chỉ pin wiring + kích thước, không pin art.
// Pure-logic self-check (node, no browser): cờ mặc định TẮT, hàm tạo
// tồn tại, texture được tham chiếu + file tồn tại, kích thước theo đồ
// thật (bounding box 3D cũ), autotest dsanimal đăng ký.
// Run: node scripts/check_dsanimal3d.mjs
// Fail-on-old (tĩnh, không cần Playwright): FAILS on master 63b66cd7
// (không có dsanimal3d.ts, không có cờ ?dsanimal).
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
const approx = (a, b) => Math.abs(a - b) < 0.005;

const out = join(tmpdir(), 'check-dsanimal3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-dsanimal3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed (dsanimal3d.ts missing?): ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
const { DSANIMAL_ENABLED, DS_ANIMAL_HEIGHT, DS_ANIMAL_ASPECT, DS_ZOMBIE_ASPECT, dsZombieDirFor } = m;

const dsanimalSrc = readFileSync('src/renderer3d/dsanimal3d.ts', 'utf8');
const worldSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');

// ---------- 1) Cờ tồn tại và MẶC ĐỊNH TẮT (opt-in ?dsanimal=1) ----------
// Trong node (không có window) cờ false; ở trình duyệt chỉ bật khi URL
// có ?dsanimal=1 — ngược với cây/nhà DS (mặc định bật từ đợt 35).
assert(DSANIMAL_ENABLED === false, 'DSANIMAL_ENABLED must be false in node (no window; browser default is OFF unless ?dsanimal=1)');
assert(dsanimalSrc.includes("get('dsanimal') === '1'"), "dsanimal flag must read exactly get('dsanimal') === '1' (opt-in, default OFF)");
assert(dsanimalSrc.startsWith('// PLACEHOLDER'), 'dsanimal3d.ts must start with the PLACEHOLDER note (AI art is a temp sample)');

// ---------- 2) Hàm tạo billboard tồn tại ----------
// (chỉ pin sự tồn tại của chính tính năng này, không pin đuôi mảng)
assert(dsanimalSrc.includes('export function createDsAnimalMesh'), 'createDsAnimalMesh must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('export function setDsAnimalInstance'), 'setDsAnimalInstance must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('export function hideDsAnimalInstance'), 'hideDsAnimalInstance must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('alphaTest: 0.5'), 'billboard material must use alphaTest 0.5 (no transparent sorting bugs, like dstree)');
assert(dsanimalSrc.includes('frustumCulled = false'), 'billboard mesh must disable frustum culling (InstancedMesh boundingSphere cache bug, like dstree)');
assert(dsanimalSrc.includes('patchDsNightShader'), 'billboard material must use the dsnight patch (animals/zombies must darken at night like trees)');

// ---------- 3) Texture được tham chiếu + file tồn tại ----------
// 5 mẫu art đã duyệt (đợt 36): thỏ / thỏ ngủ / hươu / hươu gặm cỏ / zombie.
// Đợt 38: zombie thêm 3 texture hướng (trước/sau mới, phải = lật trái).
for (const f of ['dsanimal-rabbit.png', 'dsanimal-rabbit-sleep.png', 'dsanimal-deer.png', 'dsanimal-deer-graze.png', 'dsanimal-zombie.png', 'dsanimal-zombie-front.png', 'dsanimal-zombie-back.png', 'dsanimal-zombie-right.png']) {
  assert(dsanimalSrc.includes(f), `dsanimal3d.ts must reference texture ${f}`);
  assert(existsSync(`public/textures/${f}`), `texture file public/textures/${f} must exist`);
}

// ---------- 4) Kích thước theo đồ thật ----------
// Aspect đo từ PNG đã xử lý (bbox alpha>30, xem process-dsanimal37.py);
// chiều cao khớp bounding box 3D cũ (world3d.ts: thỏ ~0,58 / hươu ~1,27
// / zombie ~1,75 — hươu đứng lấy 1,50 vì art vẽ sừng/cổ dài kiểu DS).
assert(approx(DS_ANIMAL_ASPECT.rabbit, 1.036), `rabbit aspect must be ~1.036 (got ${DS_ANIMAL_ASPECT.rabbit})`);
assert(approx(DS_ANIMAL_ASPECT.rabbitSleep, 1.147), `rabbitSleep aspect must be ~1.147 (got ${DS_ANIMAL_ASPECT.rabbitSleep})`);
assert(approx(DS_ANIMAL_ASPECT.deer, 0.464), `deer aspect must be ~0.464 (got ${DS_ANIMAL_ASPECT.deer})`);
assert(approx(DS_ANIMAL_ASPECT.deerGraze, 1.374), `deerGraze aspect must be ~1.374 (got ${DS_ANIMAL_ASPECT.deerGraze})`);
assert(approx(DS_ANIMAL_ASPECT.zombie, 0.513), `zombie aspect must be ~0.513 (got ${DS_ANIMAL_ASPECT.zombie})`);
assert(DS_ANIMAL_HEIGHT.rabbit === 0.55, `rabbit height must be 0.55m (got ${DS_ANIMAL_HEIGHT.rabbit})`);
assert(DS_ANIMAL_HEIGHT.rabbitSleep === 0.32, `rabbitSleep height must be 0.32m (got ${DS_ANIMAL_HEIGHT.rabbitSleep})`);
assert(DS_ANIMAL_HEIGHT.deer === 1.5, `deer height must be 1.5m (got ${DS_ANIMAL_HEIGHT.deer})`);
assert(DS_ANIMAL_HEIGHT.deerGraze === 1.05, `deerGraze height must be 1.05m (got ${DS_ANIMAL_HEIGHT.deerGraze})`);
assert(DS_ANIMAL_HEIGHT.fawn === 0.8, `fawn height must be 0.8m (got ${DS_ANIMAL_HEIGHT.fawn})`);
assert(DS_ANIMAL_HEIGHT.zombie === 1.8, `zombie height must be 1.8m (got ${DS_ANIMAL_HEIGHT.zombie})`);

// ---------- 4b) Đợt 38: zombie 4 hướng + flash trắng + blob thú ----------
// Chọn texture theo góc giữa hướng zombie đối mặt và hướng tới camera
// (dsZombieDirFor, pure — test trực tiếp ở node): zombie yaw 0 đối mặt
// +Z; camera ở +Z → trước, −Z → sau, +X → trái, −X → phải.
assert(typeof dsZombieDirFor === 'function', 'dsZombieDirFor must exist in dsanimal3d.ts');
assert(dsZombieDirFor(0, 0, 0, 0, 1) === 'front', 'camera trước mặt zombie (yaw 0, cam +Z) phải cho front');
assert(dsZombieDirFor(0, 0, 0, 0, -1) === 'back', 'camera sau lưng zombie (yaw 0, cam −Z) phải cho back');
assert(dsZombieDirFor(0, 0, 0, 1, 0) === 'left', 'camera bên trái zombie (yaw 0, cam +X) phải cho left');
assert(dsZombieDirFor(0, 0, 0, -1, 0) === 'right', 'camera bên phải zombie (yaw 0, cam −X) phải cho right');
assert(dsZombieDirFor(Math.PI / 2, 0, 0, 1, 0) === 'front', 'zombie quay đông (yaw π/2), camera ở đông phải cho front');
assert(approx(DS_ZOMBIE_ASPECT.front, 0.467), `zombie-front aspect must be ~0.467 (got ${DS_ZOMBIE_ASPECT.front})`);
assert(approx(DS_ZOMBIE_ASPECT.back, 0.369), `zombie-back aspect must be ~0.369 (got ${DS_ZOMBIE_ASPECT.back})`);
assert(approx(DS_ZOMBIE_ASPECT.left, 0.513), `zombie-left aspect must be ~0.513 (got ${DS_ZOMBIE_ASPECT.left})`);
assert(approx(DS_ZOMBIE_ASPECT.right, 0.513), `zombie-right aspect must be ~0.513 (got ${DS_ZOMBIE_ASPECT.right})`);
assert(dsanimalSrc.includes('export function createDsZombieMeshes'), 'createDsZombieMeshes must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('export function setDsZombieInstance'), 'setDsZombieInstance must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('export function hideDsZombieInstance'), 'hideDsZombieInstance must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('export function setDsZombieFlash'), 'setDsZombieFlash must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('dsanimal-zombie-${dir}'), 'zombie meshes must be named dsanimal-zombie-<dir> (autotest counts per direction)');
assert(dsanimalSrc.includes('new THREE.Color(2.5, 2.5, 2.5)'), 'flash color must be 2.5x white (ACES compresses it to near-white, like a real hit flash)');
assert(dsanimalSrc.includes('export function createDsAnimalBlobMesh'), 'createDsAnimalBlobMesh must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes('export function setDsAnimalBlobInstance'), 'setDsAnimalBlobInstance must exist in dsanimal3d.ts');
assert(dsanimalSrc.includes("name = 'dsanimal-blob'"), 'animal blob mesh must be named dsanimal-blob');

// ---------- 5) Wiring: thú hoang (world3d) + zombie (main3d) ----------
// Thú sống vẽ billboard khi cờ bật (pose theo texture), hươu ngủ giữ
// mesh 3D cũ; zombie sống vẽ billboard (state ZSLOT_DS), xác giữ 3D.
assert(worldSrc.includes('DSANIMAL_ENABLED'), 'world3d.ts must gate the animal billboards on DSANIMAL_ENABLED');
assert(worldSrc.includes('createDsAnimalMesh'), 'world3d.ts must create the animal billboard meshes via createDsAnimalMesh');
assert(worldSrc.includes('setDsAnimalInstance'), 'world3d.ts must write animal billboard instances via setDsAnimalInstance');
assert(worldSrc.includes('createDsAnimalBlobMesh'), 'world3d.ts must create the DS animal blob-shadow mesh via createDsAnimalBlobMesh');
assert(worldSrc.includes('setDsAnimalBlobInstance'), 'world3d.ts must write animal blob-shadow instances via setDsAnimalBlobInstance');
assert(mainSrc.includes('DSANIMAL_ENABLED'), 'main3d.ts must gate the zombie billboard on DSANIMAL_ENABLED');
assert(mainSrc.includes('createDsZombieMeshes'), 'main3d.ts must create the 4-direction zombie billboard meshes via createDsZombieMeshes');
assert(mainSrc.includes('dsZombieDirFor'), 'main3d.ts must pick the zombie texture by camera angle via dsZombieDirFor');
assert(mainSrc.includes('setDsZombieFlash'), 'main3d.ts must flash the zombie billboard white on hit via setDsZombieFlash');
assert(mainSrc.includes('ZSLOT_DS'), 'main3d.ts must track the DS-billboard zombie slot state (ZSLOT_DS)');
assert(mainSrc.includes('dsanimal-zombie') || dsanimalSrc.includes("name = `dsanimal-${key}`"), 'zombie billboard mesh must be named dsanimal-zombie (autotest counts it by name)');

// ---------- 6) Autotest dsanimal đăng ký ----------
// (đăng ký tên trong AUTOTEST_NAMES + EXPECTED_AUTOTESTS do
// check_autotest3d.mjs pin; ở đây chỉ pin hàm test tồn tại.)
assert(autotestSrc.includes('autotestDsanimal'), 'autotest3d.ts must define autotestDsanimal');
assert(autotestSrc.includes("dsanimal: () => this.autotestDsanimal()"), 'autotest registry must map dsanimal to autotestDsanimal');
assert(autotestSrc.includes('dsanimal-zombie-front'), 'autotest must count the front zombie billboards (dsanimal-zombie-front)');
assert(autotestSrc.includes('dsanimal-zombie-back'), 'autotest must count the back zombie billboards (dsanimal-zombie-back)');
assert(autotestSrc.includes('dsanimal-zombie-left'), 'autotest must count the left zombie billboards (dsanimal-zombie-left)');
assert(autotestSrc.includes('dsanimal-zombie-right'), 'autotest must count the right zombie billboards (dsanimal-zombie-right)');
assert(autotestSrc.includes('flashAt'), 'autotest must verify the white hit-flash color on the zombie billboard (flashAt)');

// ---------- 7) Đăng ký check vào check_all ----------
assert(checkAll.includes('check_dsanimal3d.mjs'), 'check_all.mjs must register check_dsanimal3d.mjs');

console.log(`dsanimal checks: ${checks} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
