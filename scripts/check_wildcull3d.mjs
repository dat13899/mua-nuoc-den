// "Sửa culling thú hoang + xác thú + vệt máu" (đợt 22 việc 1/4):
// thỏ/hươu/nai con/xác thú (world3d.ts) + vệt máu (main3d.ts) VÔ HÌNH
// — cùng lỗi boundingSphere như zombie/mưa đợt 21: Three.js tính
// boundingSphere của InstancedMesh 1 lần rồi cache; lần render đầu ở
// menu scenic mọi instance còn là matrix identity ở gốc tọa độ (thú)
// hoặc đã ghi về (0,−50,0) (máu) nên sphere thành tí hon, vào game cả
// mesh bị cull dù matrix đúng. Fix: frustumCulled = false trên 5 mesh,
// y hệt zombie ×3 + mưa ×1 đợt 21. +0 draw call, +0 tris (không thêm
// mesh nào).
// Fail-on-old: FAILS on master 67d4a6cf (không có frustumCulled =
// false cho thú/xác/máu; không có autotest wildcull).
// Số test 121 (sau trunkloot 120; đánh lại lúc gộp từ 119 dự kiến).
// Run: node scripts/check_wildcull3d.mjs
import { readFileSync } from 'node:fs';

let fail = 0;
let total = 0;
const check = (name, cond, got = '') => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};

const worldSrc = readFileSync('src/renderer3d/world3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkMoodleplus = readFileSync('scripts/check_moodleplus3d.mjs', 'utf8');
const checkMoodstats = readFileSync('scripts/check_moodstats3d.mjs', 'utf8');
const checkModalgrid = readFileSync('scripts/check_modalgrid3d.mjs', 'utf8');
const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
const wildcullMethod = section(autoSrc, 'async autotestWildcull', '// --- Runner ---');
const countOcc = (src, sub) => (src.split(sub).length - 1);

// --- 1. Fix: frustumCulled = false trên 5 mesh -------------------------
check('thú: tắt frustum culling trên cả 4 mesh thú/xác (rabbit/deer/fawn/carcass)',
  worldSrc.includes('this.rabbitMesh.frustumCulled = false')
  && worldSrc.includes('this.deerMesh.frustumCulled = false')
  && worldSrc.includes('this.fawnMesh.frustumCulled = false')
  && worldSrc.includes('this.carcassMesh.frustumCulled = false'), '');
check('thú: đúng 4 dòng frustumCulled = false trong world3d.ts (không sửa mesh khác)',
  countOcc(worldSrc, 'frustumCulled = false') === 4, String(countOcc(worldSrc, 'frustumCulled = false')));
check('máu: tắt frustum culling trên bloodMesh (main3d.ts)',
  main3d.includes('bloodMesh.frustumCulled = false'), '');
check('máu: main3d.ts có đúng 4 dòng frustumCulled = false (zombie ×3 + máu ×1)',
  countOcc(main3d, 'frustumCulled = false') === 4, String(countOcc(main3d, 'frustumCulled = false')));

// --- 2. Không thêm mesh: +0 draw call, +0 tris --------------------------
check('thú: world3d.ts vẫn đúng 4 InstancedMesh (thỏ/hươu/nai/xác), không thêm mesh',
  countOcc(worldSrc, 'new THREE.InstancedMesh') === 4, String(countOcc(worldSrc, 'new THREE.InstancedMesh')));
check('thú: slot giữ nguyên thỏ 9 / hươu 6 / nai 4 / xác 20',
  worldSrc.includes('MAX_RABBITS = 9') && worldSrc.includes('MAX_DEER = 6')
  && worldSrc.includes('MAX_FAWNS = 4') && worldSrc.includes('MAX_CARCASSES = 20'), '');
check('máu: bloodMesh vẫn InstancedMesh 100 slot (MAX_BLOOD), không đổi hình dạng',
  main3d.includes('const MAX_BLOOD = 100')
  && main3d.includes('new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), new THREE.MeshBasicMaterial({ color: 0xaa1616 }), MAX_BLOOD)'), '');

// --- 3. Autotest đọc được mesh: getter + host ---------------------------
check('thú: LivingWorld3D expose animalMeshes getter (thỏ/hươu/nai/xác) cho autotest',
  worldSrc.includes('get animalMeshes()')
  && worldSrc.includes('rabbit: this.rabbitMesh, deer: this.deerMesh, fawn: this.fawnMesh, carcass: this.carcassMesh'), '');
check('máu: AutotestHost expose bloodMesh + spawnBlood, literal main3d truyền đủ',
  autoSrc.includes('bloodMesh: THREE.InstancedMesh;')
  && autoSrc.includes('spawnBlood: (x: number, z: number, count?: number) => void;')
  && main3d.includes('  bloodMesh,\n  spawnBlood,'), '');

// --- 4. Autotest wildcull (test thứ 121) --------------------------------
check('autotest: có test wildcull (NAMES + dispatch + method)',
  autoSrc.includes("'wildcull',") && autoSrc.includes('wildcull: () => this.autotestWildcull()')
  && autoSrc.includes('async autotestWildcull()'), '');
check('autotest: test pin frustumCulled=false cả 5 mesh (không fail nhanh để showcase vẫn chạy)',
  wildcullMethod.includes("meshes.rabbit.frustumCulled") && wildcullMethod.includes("meshes.deer.frustumCulled")
  && wildcullMethod.includes("meshes.fawn.frustumCulled") && wildcullMethod.includes("meshes.carcass.frustumCulled")
  && wildcullMethod.includes("h.bloodMesh.frustumCulled")
  && wildcullMethod.includes("còn frustumCulled=true (thú/máu bị cull, không vẽ)"), '');
check('autotest: test spawn đúng 1 thỏ + 1 hươu + 1 nai + 1 xác + máu quanh người chơi rồi đọc matrix thật',
  wildcullMethod.includes("wm.spawnAnimal('rabbit'") && wildcullMethod.includes("wm.spawnAnimal('deer'")
  && wildcullMethod.includes("wm.spawnAnimal('fawn'") && wildcullMethod.includes('wm.carcasses.push(')
  && wildcullMethod.includes('h.spawnBlood(') && wildcullMethod.includes('instanceMatrix.array'), '');
check('autotest: test giữ khung kiểm mắt 60s như herostand (showcase + marker cho driver chụp)',
  wildcullMethod.includes('while (Date.now() - t0 < 60000)') && wildcullMethod.includes('autotestSleep(300)')
  && wildcullMethod.includes('showcase đang chạy'), '');

// --- 5. Pin membership + pin cũ đã cập nhật ------------------------------
check('wiring: check_autotest3d liệt kê wildcull (test thứ 121)',
  checkAutotest.includes("'wildcull'"), '');
check('pin membership đã cập nhật: check_moodleplus3d liệt kê wildcull',
  checkMoodleplus.includes("'wildcull'"), '');
check('pin membership đã cập nhật: check_moodstats3d liệt kê wildcull',
  checkMoodstats.includes("'wildcull'"), '');
check('pin membership đã cập nhật: check_modalgrid3d liệt kê wildcull',
  checkModalgrid.includes("'wildcull'"), '');

// --- 6. Đăng ký check_all -------------------------------------------------
check('check_all: đăng ký check_wildcull3d.mjs sau check_checkcache2.mjs (cuối danh sách)',
  checkAll.includes('check_wildcull3d.mjs')
  && checkAll.indexOf('check_wildcull3d.mjs') > checkAll.indexOf('check_checkcache2.mjs'), '');
// Pin số script tự nhất quán: header phải bằng đúng số entry trong
// CHECKS (không pin số cứng 173/174/175 — mỗi việc gộp sau đều thêm 1
// entry và làm pin cứng stale; ý nghĩa pin là header khớp thực tế).
const headerCount = Number((checkAll.match(/— (\d+) script,/) ?? [])[1]);
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checksCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerCount === checksCount && checksCount > 0, `header=${headerCount} checks=${checksCount}`);

console.log(`\nwildcull3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
