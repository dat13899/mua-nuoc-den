// check_nightzombie3d.mjs — đợt 25 việc 2/4: zombie gần như TÀNG HÌNH
// ban đêm (audit đợt 25 §1).
// - Trước: cả 3 mesh zombie dùng MeshLambertMaterial({ color:
//   0xffffff, emissive: 0x0c0f0c }) — emissive ~5% sáng. Ảnh đêm
//   02-night-street-after.png (đợt 24): người chơi ở giữa khung gần
//   như là silhouette đen đặc; zombie dùng cùng chất liệu Lambert +
//   cùng ánh sáng scene (setNightFactor(0.95) lúc đêm) nên chìm y
//   hệt — đánh nhau ban đêm không thấy địch ở đâu.
// - Sau: thân + tay zombie nâng emissive lên 0x1a241c (~10–14%,
//   ngả xanh lá nhạt) để đọc được silhouette + màu áo ban đêm;
//   ĐẦU GIỮ 0x0c0f0c vì blob shadow là instance phụ của head mesh
//   (setZombieShadow ghi vào zombieHeadMesh, offset MAX_ZOMBIES,
//   màu Z_SHADOW 0x111111) — emissive là của material nên nâng đầu
//   là đĩa bóng dưới chân cũng phát sáng theo thành vũng xanh trên
//   đất. Blob phải ở lại gần đen (bóng thì ban đêm không thấy, đúng
//   bản chất); đầu tối chấp nhận được vì thân (to nhất) + tay duỗi
//   đã đọc ra hình zombie.
// - Xác zombie cũng dùng chung 3 mesh (màu Z_DEAD) nên xác nằm cũng
//   sáng nhẹ hơn ban đêm — chấp nhận được (dễ tìm xác để lột đồ).
// - +0 draw call, +0 tris: chỉ đổi hằng số material, không thêm mesh.
// - Ban ngày: emissive cộng đều nên nâng quá tay sẽ wash màu áo —
//   giá trị 0x1a241c đã đối chiếu ảnh ngày sau (xem autotest +
//   pilot-previews/nightzombie/day-after.png).
// Fail-on-old: FAILS on master 99adb202 (3× emissive 0x0c0f0c).
// Test 131 (dự kiến — merge agent xếp sau trashloot test 130).
// Run: node scripts/check_nightzombie3d.mjs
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
const checkHerostand = readFileSync('scripts/check_herostand3d.mjs', 'utf8');

const section = (src, start, end) => {
  const i = src.indexOf(start);
  if (i < 0) return '';
  const j = src.indexOf(end, i + start.length);
  return j < 0 ? src.slice(i) : src.slice(i, j);
};
// Đoạn khai báo 3 mesh zombie (đầu/thân/tay) — tới Z_COLORS.
const zombieSection = section(main3d, 'const zombieHeadMesh', 'const Z_COLORS');

// --- 1. Emissive chia 2 mức: thân/tay sáng, đầu giữ mờ (vì blob) -----
const countHex = (hex) => (zombieSection.match(new RegExp(`emissive: ${hex}`, 'g')) ?? []).length;
check('zombie: thân + tay emissive 0x1a241c (đọc được ban đêm)',
  countHex('0x1a241c') === 2, `đếm được ${countHex('0x1a241c')}`);
check('zombie: đầu giữ emissive 0x0c0f0c (blob shadow dùng chung material đầu — nâng đầu là đĩa bóng phát sáng)',
  countHex('0x0c0f0c') === 1, `đếm được ${countHex('0x0c0f0c')}`);
check('zombie: vẫn đúng 3 material Lambert trắng (không đổi color, không thêm mesh)',
  (zombieSection.match(/new THREE\.MeshLambertMaterial\(\{ color: 0xffffff, emissive: 0x[0-9a-f]{6} \}\)/g) ?? []).length === 3, '');
check('zombie: emissive mới ngả xanh lá (G > R, G >= B) — đọc là da thịt bệnh hoạn, không wash trắng',
  (() => {
    const m = zombieSection.match(/emissive: 0x([0-9a-f]{6})/g) ?? [];
    const hexes = m.map((s) => s.slice('emissive: 0x'.length));
    const nz = hexes.filter((h) => h !== '0c0f0c');
    return nz.length === 2 && nz.every((h) => {
      const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
      return g > r && g >= b && g <= 0x40;
    });
  })(), '');
check('zombie: thứ tự khai báo không đổi (đầu → thân → tay)',
  zombieSection.indexOf('zombieHeadMesh') < zombieSection.indexOf('zombieBodyMesh')
  && zombieSection.indexOf('zombieBodyMesh') < zombieSection.indexOf('zombieArmsMesh'), '');

// --- 2. Blob shadow vẫn tối + vẫn là instance của head mesh -------------
check('zombie: blob shadow vẫn màu gần đen Z_SHADOW 0x111111',
  main3d.includes('const Z_SHADOW = new THREE.Color(0x111111);'), '');
check('zombie: không thêm mesh bóng riêng (không ShadowMesh / zombieShadowMesh)',
  !main3d.includes('ShadowMesh') && !main3d.includes('zombieShadowMesh'), '');
check('zombie: blob vẫn ghi vào head mesh (offset MAX_ZOMBIES), không đổi',
  main3d.includes('zombieHeadMesh.setColorAt(ZOMBIE_SHADOW_OFFSET + i, Z_SHADOW);')
  && main3d.includes('const ZOMBIE_SHADOW_OFFSET = MAX_ZOMBIES;'), '');
check('zombie: tắt frustum culling trên 3 mesh vẫn giữ (đợt 21)',
  main3d.includes('zombieHeadMesh.frustumCulled = false;')
  && main3d.includes('zombieBodyMesh.frustumCulled = false;')
  && main3d.includes('zombieArmsMesh.frustumCulled = false;'), '');

// --- 3. Màu áo zombie không đổi (ban ngày không wash màu) ---------------
const shirtsSection = section(main3d, 'const Z_SHIRTS', 'const Z_SHADOW');
const shirtHexes = [...shirtsSection.matchAll(/new THREE\.Color\((0x[0-9a-f]+)\)/g)].map((m) => m[1]);
check('zombie: Z_SHIRTS vẫn đủ 8 màu áo khác nhau (không đổi để bù emissive)',
  shirtHexes.length === 8 && new Set(shirtHexes).size === 8, shirtHexes.join(','));
check('zombie: thân/tay vẫn mặc màu áo theo phase',
  main3d.includes('zombieBodyMesh.setColorAt(i, shirtCol)')
  && main3d.includes('zombieArmsMesh.setColorAt(i, shirtCol)'), '');

// --- 4. Autotest nightzombie (test 131): đo pixel render thật -----------
check('autotest: có test nightzombie (NAMES + dispatch + method)',
  autoSrc.includes("'nightzombie',") && autoSrc.includes('nightzombie: () => this.autotestNightzombie()')
  && autoSrc.includes('async autotestNightzombie()'), '');
check('autotest: nightzombie đo pixel thật (readPixels + so thân sáng hơn đất ban đêm)',
  autoSrc.includes('readPixels') && autoSrc.includes('autotestNightzombie'), '');
check('autotest: nightzombie KHÔNG assert pixel blob (ghi rõ lý do: nền chân lẫn vũng đèn/vạch kẻ sáng 16–20 luma — độ tối blob pin ở mức material)',
  (() => {
    const i = autoSrc.indexOf('async autotestNightzombie');
    const body = i < 0 ? '' : autoSrc.slice(i, i + 12000);
    return body.includes('KHÔNG assert pixel blob') && !body.includes('blobNight');
  })(), '');
check('autotest: nightzombie kiểm lại ban ngày không wash (đo pixel ngày)',
  (() => {
    const i = autoSrc.indexOf('async autotestNightzombie');
    const body = i < 0 ? '' : autoSrc.slice(i, i + 12000);
    return body.includes("applySkyLighting('day')");
  })(), '');
check('wiring: check_autotest3d liệt kê nightzombie (EXPECTED_AUTOTESTS)',
  checkAutotest.includes("'nightzombie'"), '');
check('pin cũ đã cập nhật: check_herostand3d không còn pin 3× emissive 0x0c0f0c',
  !checkHerostand.includes("emissive: 0x0c0f0c \\}\\)/g) ?? []).length === 3"), '');

// --- 5. Đăng ký check_all (header tự nhất quán, không pin số cứng) ------
// Pin số script tự nhất quán: header phải bằng đúng số entry trong
// CHECKS (không pin số cứng — mỗi việc gộp sau đều thêm 1 entry và
// làm pin cứng stale; ý nghĩa pin là header khớp thực tế).
const checksBody = checkAll.slice(checkAll.indexOf('const CHECKS = ['), checkAll.indexOf('];', checkAll.indexOf('const CHECKS = [')));
const checkCount = (checksBody.match(/'check_[^']+\.mjs',/g) ?? []).length;
const headerMatch = checkAll.match(/— (\d+) script,/);
check('check_all: đăng ký check_nightzombie3d.mjs sau check_streetpolish3d.mjs',
  checkAll.includes('check_nightzombie3d.mjs')
  && checkAll.indexOf('check_nightzombie3d.mjs') > checkAll.indexOf('check_streetpolish3d.mjs'), '');
check('check_all.mjs header đếm đúng số script đăng ký trong CHECKS',
  headerMatch !== null && Number(headerMatch[1]) === checkCount, `header ${headerMatch?.[1]} vs CHECKS ${checkCount}`);

console.log(`\nnightzombie3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
