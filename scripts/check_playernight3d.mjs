// check_playernight3d.mjs — đợt 26 việc 1/4: người chơi vẫn là
// silhouette đen đặc ban đêm (caveat của nightzombie đợt 25 — chỉ
// sửa zombie, không động người chơi).
// - Trước: rig người chơi dùng material CHIA SẺ, toàn
//   MeshLambertMaterial({ color }) KHÔNG có emissive ở đâu cả
//   (skin/shirt/pants/hair/pack/strap/flap/shoe) + đồ mặc tạo
//   material mới mỗi lần trong refreshPlayerClothing cũng không
//   emissive → ban đêm người chơi chìm hẳn vào nền tối (ảnh đêm
//   02-night-street-after đợt 24: người chơi ở giữa khung gần như
//   là silhouette đen đặc).
// - Sau: nâng emissive lên 0x1a241c (cùng giá trị nightzombie đã
//   chứng minh không wash ban ngày) trên mọi material rig + đồ mặc
//   (set trong add() của refreshPlayerClothing) + vũ khí cầm/đeo
//   lưng (buildWeaponMeshes). ĐẦU NÂNG ĐƯỢC LUÔN (khác zombie):
//   blob shadow người chơi là đĩa texture riêng
//   (makePlayerGroundMarkerTexture + MeshBasicMaterial có map),
//   KHÔNG dùng chung material đầu như zombie nên không sợ đĩa
//   bóng phát sáng. applyAppearance chỉ đổi .color nên emissive
//   sống qua đổi ngoại hình.
// - +0 draw call, +0 tris: chỉ đổi hằng số material, không thêm mesh.
// - Fail-on-old: FAILS on master e5dd1a34 (0 emissive trên rig).
// Test 134 (dự kiến — merge agent gộp lô xếp lại sau).
// Run: node scripts/check_playernight3d.mjs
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
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');

const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
// Đoạn build rig người chơi (vật liệu gốc + ba lô + giày) — tới
// scene.add(playerGroup).
const rigSection = section(main3d, 'const playerBaseMats = {', 'scene.add(playerGroup);');
// Đoạn build mesh vũ khí (tay + lưng dùng chung).
const weaponSection = section(main3d, 'function buildWeaponMeshes', 'function refreshPlayerWeapon');
// Đoạn vẽ đồ đang mặc.
const clothingSection = section(main3d, 'function refreshPlayerClothing', 'function updatePlayerRig');

const countEmissive = (s) => (s.match(/emissive: 0x1a241c/g) ?? []).length;

// --- 1. Rig người chơi: đủ 8 material có emissive 0x1a241c -------------
check('player: da/áo/quần/tóc có emissive 0x1a241c',
  main3d.includes("new THREE.MeshLambertMaterial({ color: 0xf2cfa8, emissive: 0x1a241c })")
  && main3d.includes("new THREE.MeshLambertMaterial({ color: 0x2f68a8, emissive: 0x1a241c })")
  && main3d.includes("new THREE.MeshLambertMaterial({ color: 0x3a3f4a, emissive: 0x1a241c })")
  && main3d.includes("new THREE.MeshLambertMaterial({ color: 0x1e1a16, emissive: 0x1a241c })"), '');
check('player: ba lô/quai/nắp/giày có emissive 0x1a241c',
  main3d.includes("new THREE.MeshLambertMaterial({ color: 0x5c4632, emissive: 0x1a241c })")
  && main3d.includes("new THREE.MeshLambertMaterial({ color: 0x3d2c17, emissive: 0x1a241c })")
  && main3d.includes("new THREE.MeshLambertMaterial({ color: 0x4a3520, emissive: 0x1a241c })")
  && main3d.includes("new THREE.MeshLambertMaterial({ color: 0xa67c52, emissive: 0x1a241c })"), '');
check('player: rig có đúng 8 emissive 0x1a241c (không sót, không thừa literal lạ)',
  countEmissive(rigSection) === 8, `đếm được ${countEmissive(rigSection)}`);
check('player: mắt giữ nguyên (tròng trắng sáng sẵn, con ngươi phải tối)',
  !rigSection.includes("color: 0xf5f0e6, emissive") && !rigSection.includes("color: 0x1a1a1a, emissive"), '');

// --- 2. Đầu nâng được luôn (blob là đĩa texture riêng, không chung material đầu) ---
check('player: blob shadow là đĩa texture riêng (không dùng chung material đầu như zombie)',
  main3d.includes('function makePlayerGroundMarkerTexture()')
  && main3d.includes('new THREE.MeshBasicMaterial({ map: groundMarkerTex'), '');
check('player: đầu dùng chung material skin (đã có emissive) — không có material đầu riêng tối',
  rigSection.includes("const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin);"), '');

// --- 3. Đồ mặc + vũ khí cũng có emissive -------------------------------
check('player: đồ mặc set emissive trong add() của refreshPlayerClothing',
  clothingSection.includes("new THREE.MeshLambertMaterial({ color, emissive: 0x1a241c })"), '');
check('player: vũ khí cầm/đeo lưng có emissive (thép/thép tối/gỗ/súng)',
  countEmissive(weaponSection) === 4, `đếm được ${countEmissive(weaponSection)}`);

// --- 4. Emissive sống qua đổi ngoại hình + không wash ban ngày ---------
check('player: applyAppearance vẫn chỉ đổi .color (emissive sống qua charlook)',
  main3d.includes('playerBaseMats.skin.color.setHex(appearance.skin)')
  && main3d.includes('playerBaseMats.hair.color.setHex(appearance.hair)')
  && main3d.includes('playerBaseMats.shirt.color.setHex(appearance.shirt)')
  && main3d.includes('playerBaseMats.pants.color.setHex(appearance.pants)'), '');
check('player: emissive ngả xanh lá nhạt (G > R, G >= B, G <= 0x40) — không wash trắng ban ngày',
  (() => {
    const m = rigSection.match(/emissive: 0x([0-9a-f]{6})/g) ?? [];
    return m.length === 8 && m.every((s) => {
      const h = s.slice('emissive: 0x'.length);
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      return g > r && g >= b && g <= 0x40;
    });
  })(), '');
check('player: không thêm mesh (không ShadowMesh / playerShadowMesh riêng)',
  !main3d.includes('playerShadowMesh') && !main3d.includes('ShadowMesh'), '');

// --- 5. Không vỡ pin zombie (nightzombie scope về block zombie) --------
check('zombie: pin nightzombie vẫn scope về zombieSection (thêm literal 0x1a241c cho người chơi không vỡ)',
  readFileSync('scripts/check_nightzombie3d.mjs', 'utf8')
    .includes("section(main3d, 'const zombieHeadMesh', 'const Z_COLORS')"), '');
check('zombie: herostand vẫn pin đúng 2× trắng 0x1a241c + 1× trắng 0x0c0f0c (material người chơi màu khác nên không lọt)',
  (main3d.match(/new THREE\.MeshLambertMaterial\(\{ color: 0xffffff, emissive: 0x1a241c \}\)/g) ?? []).length === 2
  && (main3d.match(/new THREE\.MeshLambertMaterial\(\{ color: 0xffffff, emissive: 0x0c0f0c \}\)/g) ?? []).length === 1, '');

// --- 6. Autotest playernight (test 134): đo pixel render thật ----------
check('autotest: có test playernight (NAMES + dispatch + method)',
  autoSrc.includes("'playernight',") && autoSrc.includes('playernight: () => this.autotestPlayerNight()')
  && autoSrc.includes('async autotestPlayerNight()'), '');
check('autotest: playernight đo pixel thật (readPixels + so người chơi sáng hơn đất ban đêm)',
  autoSrc.includes('readPixels') && autoSrc.includes('autotestPlayerNight'), '');
check('autotest: playernight kiểm lại ban ngày không wash (đo pixel ngày)',
  (() => {
    const i = autoSrc.indexOf('async autotestPlayerNight');
    const body = i < 0 ? '' : autoSrc.slice(i, i + 12000);
    return body.includes("applySkyLighting('day')");
  })(), '');
check('wiring: check_autotest3d liệt kê playernight (EXPECTED_AUTOTESTS)',
  checkAutotest.includes("'playernight'"), '');

// --- 7. Đăng ký check_all (header tự nhất quán, không pin số cứng) ------
// Pin số script tự nhất quán: header phải bằng đúng số entry trong
// CHECKS (không pin số cứng — mỗi việc gộp sau đều thêm 1 entry và
// làm pin cứng stale; ý nghĩa pin là header khớp thực tế).
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checkCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
const headerMatch = checkAll.match(/— (\d+) script,/);
check('check_all: đăng ký check_playernight3d.mjs sau check_nightzombie3d.mjs',
  checkAll.includes('check_playernight3d.mjs')
  && checkAll.indexOf('check_playernight3d.mjs') > checkAll.indexOf('check_nightzombie3d.mjs'), '');
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerMatch !== null && Number(headerMatch[1]) === checkCount, `header ${headerMatch?.[1]} vs CHECKS ${checkCount}`);

console.log(`\nplayernight3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
