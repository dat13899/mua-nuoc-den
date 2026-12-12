// "Nhân vật nổi" (đợt 21 Hướng 4): người chơi + zombie đọc được ở zoom
// chơi — blob shadow dưới chân người chơi (vòng chọn cũ thành đĩa blob
// + vòng vàng, +0 draw call) + blob shadow dưới chân zombie (instance
// phụ của head mesh, +0 draw call) + walker xanh lá đậm + áo zombie đa
// dạng màu (đầu giữ màu kind, thân/tay mặc màu áo theo phase).
// Fail-on-old: FAILS on master 85e492ea (chưa có Z_SHIRTS /
// setZombieShadow / đĩa CircleGeometry dưới chân người chơi).
// Số test 117 (sau warmhanoi 115 + shopsigns 116; nightrain 118 gộp sau).
// Run: node scripts/check_herostand3d.mjs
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

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const charlook = readFileSync('src/renderer3d/charlook3d.ts', 'utf8');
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
const zombieSection = section(main3d, 'const zombieHeadMesh', 'const Z_COLORS');
const shirtsSection = section(main3d, 'const Z_SHIRTS', 'const Z_SHADOW');
const herostandMethod = section(autoSrc, 'async autotestHerostand', 'async autotestHerbal');

// --- 1. Blob shadow zombie: instance phụ của head mesh, +0 draw call -----
check('zombie: head mesh 2× slot (256 đầu + 256 bóng), thân/tay giữ 256',
  main3d.includes('MAX_ZOMBIES * 2,') && zombieSection.includes('MAX_ZOMBIES,'),
  '');
check('zombie: không thêm mesh bóng riêng (không ShadowMesh / InstancedMesh mới)',
  !main3d.includes('ShadowMesh') && !main3d.includes('zombieShadowMesh'),
  '');
check('zombie: offset instance bóng = MAX_ZOMBIES',
  main3d.includes('const ZOMBIE_SHADOW_OFFSET = MAX_ZOMBIES;'), '');
check('zombie: setZombieShadow dẹt quả cầu đầu thành đĩa (scale 1,7 / 0,12 / 1,7, y ~0,05)',
  main3d.includes('function setZombieShadow(i: number, x: number, z: number, s: number): void')
  && main3d.includes('dummy.scale.set(1.7 * s, 0.12 * s, 1.7 * s)')
  && main3d.includes('dummy.position.set(x, 0.036 * s + 0.012, z)'), '');
check('zombie: hideZombieSlot giấu luôn instance bóng',
  main3d.includes('setZombiePart(zombieHeadMesh, ZOMBIE_SHADOW_OFFSET + i, 0, -50, 0, 0, 0, 0, 0.01)'), '');
check('zombie: nhánh xác nằm + 2 nhánh sống (DS billboard + mesh 3D) đều ghi bóng + màu bóng tối',
  (main3d.match(/setZombieShadow\(i, zb\.x, zb\.z, zb\.scale\);/g) ?? []).length === 3
  && (main3d.match(/zombieHeadMesh\.setColorAt\(ZOMBIE_SHADOW_OFFSET \+ i, Z_SHADOW\);/g) ?? []).length === 3
  && main3d.includes('const Z_SHADOW = new THREE.Color(0x111111);'), '');

// --- 2. Màu zombie: walker đậm + áo đa dạng --------------------------------
check('zombie: walker xanh lá đậm 0x33602a (trước 0x5a7c4e nhạt như cây)',
  main3d.includes('walker: new THREE.Color(0x33602a),') && !main3d.includes('walker: new THREE.Color(0x5a7c4e),'), '');
const shirtHexes = [...shirtsSection.matchAll(/new THREE\.Color\((0x[0-9a-f]+)\)/g)].map((m) => m[1]);
check('zombie: Z_SHIRTS đủ 8 màu áo khác nhau',
  shirtHexes.length === 8 && new Set(shirtHexes).size === 8, shirtHexes.join(','));
check('zombie: màu áo tránh xanh lá cây + xanh dương áo người chơi (0x2f68a8)',
  !shirtHexes.includes('0x33602a') && !shirtHexes.includes('0x5a7c4e') && !shirtHexes.includes('0x2f68a8'), shirtHexes.join(','));
check('zombie: thân/tay mặc màu áo theo phase (Math.floor vì debug-spawn dùng phase thực)',
  main3d.includes('Z_SHIRTS[Math.abs(Math.floor(zb.phase)) % Z_SHIRTS.length]')
  && main3d.includes('zombieBodyMesh.setColorAt(i, shirtCol)')
  && main3d.includes('zombieArmsMesh.setColorAt(i, shirtCol)')
  && main3d.includes('zombieHeadMesh.setColorAt(i, col)'), '');
check('zombie: emissive chia 2 mức (đợt 25 nightzombie): thân/tay 0x1a241c đọc được ban đêm, đầu giữ 0x0c0f0c vì blob shadow dùng chung material đầu',
  (main3d.match(/new THREE\.MeshLambertMaterial\(\{ color: 0xffffff, emissive: 0x1a241c \}\)/g) ?? []).length === 2
  && (main3d.match(/new THREE\.MeshLambertMaterial\(\{ color: 0xffffff, emissive: 0x0c0f0c \}\)/g) ?? []).length === 1, '');
check('zombie: tắt frustum culling trên 3 mesh (BUG CÓ SẴN: boundingSphere cache r=0,3m ở gốc tọa độ từ lúc render menu, cả mesh bị cull khi gốc ra khỏi khung — zombie không render dù matrix đúng)',
  main3d.includes('zombieHeadMesh.frustumCulled = false;')
  && main3d.includes('zombieBodyMesh.frustumCulled = false;')
  && main3d.includes('zombieArmsMesh.frustumCulled = false;'), '');

// --- 3. Đĩa dưới chân người chơi: blob + vòng vàng, chung 1 mesh ----------
check('player: vòng chọn cũ thành đĩa CircleGeometry 0,78 + texture canvas',
  main3d.includes('new THREE.CircleGeometry(0.78, 24)')
  && main3d.includes('makePlayerGroundMarkerTexture()')
  && !main3d.includes("new THREE.RingGeometry(0.55, 0.78, 24), new THREE.MeshBasicMaterial({ color: 0xf7d37a"), '');
check('player: texture đĩa vẽ blob tối giữa + vòng vàng rìa (khớp vòng cũ 0,55–0,78)',
  main3d.includes('function makePlayerGroundMarkerTexture()')
  && main3d.includes("blob.addColorStop(0, 'rgba(0,0,0,0.55)')")
  && main3d.includes("blob.addColorStop(0.62, 'rgba(0,0,0,0)')")
  && main3d.includes("ctx.strokeStyle = '#f7d37a'"), '');
check('player: đĩa trong suốt + depthWrite false (vùng trong suốt không chặn đất)',
  main3d.includes('transparent: true, depthWrite: false, side: THREE.DoubleSide'), '');
check('player: áo xanh dương giữ nguyên (không đổi màu người chơi)',
  charlook.includes('shirt: 0x2f68a8'), '');

// --- 4. Autotest herostand (test thứ 117) --------------------------
check('autotest: có test herostand (NAMES + dispatch + method)',
  autoSrc.includes("'herostand',") && autoSrc.includes('herostand: () => this.autotestHerostand()')
  && autoSrc.includes('async autotestHerostand()'), '');
check('autotest: test assert head mesh 512 slot, thân/tay 256',
  herostandMethod.includes('zombieHeadMesh.count !== 512')
  && herostandMethod.includes('zombieBodyMesh.count !== 256'), '');
check('autotest: test assert đĩa người chơi có texture + transparent',
  herostandMethod.includes("geometry?.type === 'CircleGeometry'")
  && herostandMethod.includes('ringMat.map') && herostandMethod.includes('ringMat.transparent'), '');
check('autotest: test spawn 8 walker phase 0..7, assert đầu cùng màu đậm + áo ≥6 màu',
  herostandMethod.includes('phase: k') && herostandMethod.includes('new THREE.Color(0x33602a)')
  && herostandMethod.includes('bodyKeys.size < 6'), '');
check('autotest: test assert blob shadow đúng vị trí (y ~0,048, scale 1,7/0,12) + màu tối',
  herostandMethod.includes('256 + i') && herostandMethod.includes('0.048')
  && herostandMethod.includes('0x111111'), '');
check('autotest: test giữ khung kiểm mắt 60s như charpanel (autotestSleep)',
  herostandMethod.includes('autotestSleep(60000)'), '');
check('autotest: pin stealth đã cập nhật theo head mesh 512 (đầu 512 / thân 256 / tay 256)',
  autoSrc.includes('mong đợi đầu 512 (256 đầu + 256 bóng) / thân 256 / tay 256'), '');

// --- 5. Pin membership + pin cũ đã cập nhật --------------------------------
check('wiring: check_autotest3d liệt kê herostand (test thứ 117)',
  checkAutotest.includes("'herostand'"), '');
check('pin membership đã cập nhật: check_moodleplus3d liệt kê herostand',
  checkMoodleplus.includes("'herostand'"), '');
check('pin membership đã cập nhật: check_moodstats3d liệt kê herostand',
  checkMoodstats.includes("'herostand'"), '');
check('pin membership đã cập nhật: check_modalgrid3d liệt kê herostand',
  checkModalgrid.includes("'herostand'"), '');
check('pin cũ đã cập nhật: check_a1rig3d cho đầu 512 slot (thân/tay 256)',
  readFileSync('scripts/check_a1rig3d.mjs', 'utf8').includes('MAX_ZOMBIES * 2,'), '');

// --- 6. Đăng ký check_all ---------------------------------------------------
check('check_all: đăng ký check_herostand3d.mjs sau check_charpanel3d.mjs',
  checkAll.includes('check_herostand3d.mjs')
  && checkAll.indexOf('check_herostand3d.mjs') > checkAll.indexOf('check_charpanel3d.mjs'), '');

console.log(`\nherostand3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
