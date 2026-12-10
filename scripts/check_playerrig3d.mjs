// Nâng cấp rig nhân vật chính (playerrig): tóc bo tròn ôm đầu (bỏ
// hộp nắp cũ vốn rộng hơn đầu và để đỉnh cầu lòi ra như đốm hói),
// mặt có mắt, cổ da, đầu nhỏ lại r 0,24, ba lô có quai/nắp/túi,
// tay da + giày tách màu, katana có đốc kiếm tsuba + lưỡi dày hơn.
// Chỉ rig nhân vật chính — không động zombie, không đổi animation
// đi/chạy/chém, không đổi số liệu món đồ; ngoại hình charlook
// (da/tóc/áo/quần qua playerBaseMats) + đồ mặc ngoài + katana đeo
// lưng giữ nguyên. Run: node scripts/check_playerrig3d.mjs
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
const readme = readFileSync('README.md', 'utf8');

// --- 0. Hộp tóc cũ đã bỏ hẳn ----------------------------------------------
check('main3d: không còn hộp nắp tóc hairTop / tấm sau hairBack',
  !main3d.includes('hairTop') && !main3d.includes('hairBack'), 'còn hairTop/hairBack');
check('main3d: không còn hộp tóc 0.5x0.16x0.5',
  !main3d.includes('BoxGeometry(0.5, 0.16, 0.5)'), 'còn hộp nắp tóc');
check('main3d: đầu cũ r 0.26 đã bỏ (đầu mới r 0.24)',
  !main3d.includes('SphereGeometry(0.26, 10, 10)'), 'còn đầu r 0.26');

// --- 1. Tóc bo tròn ôm đầu --------------------------------------------------
check('tóc: mũ tóc nửa cầu r 0.26, thetaLength 0.42π, vật liệu tóc, y +0.01',
  main3d.includes('SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42)')
  && main3d.includes("userData.playerrig = part; return m;")
  && main3d.includes("hairCap.position.y = 0.01"), '');
check('tóc: mũ tóc r 0.26 lớn hơn đầu r 0.24 nên che kín đỉnh (không còn đốm hói)',
  (() => {
    const cap = main3d.match(/hairCap = tag\(new THREE\.Mesh\(new THREE\.SphereGeometry\((0\.\d+)/);
    const head = main3d.match(/new THREE\.Mesh\(new THREE\.SphereGeometry\((0\.\d+), 12, 10\), skin\)/);
    return !!cap && !!head && parseFloat(cap[1]) > parseFloat(head[1]);
  })(), '');
check('tóc: gáy bo tròn r 0.25, scale (0.98, 0.92, 0.72) ở (0, -0.04, -0.1)',
  main3d.includes('SphereGeometry(0.25, 10, 8)')
  && main3d.includes('hairNape.scale.set(0.98, 0.92, 0.72)')
  && main3d.includes('hairNape.position.set(0, -0.04, -0.1)'), '');
check('tóc: nhóm tóc cùng y với đầu (0.92) nên mũ tóc ôm đúng đầu',
  main3d.includes('head.position.y = 0.92') && main3d.includes('hair.position.y = 0.92'), '');
check('tóc: mũ tóc + gáy đều dùng vật liệu tóc (đổi màu theo ngoại hình)',
  main3d.includes("new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), hairMat)")
  && main3d.includes("new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), hairMat)"), '');

// --- 2. Đầu / mặt / cổ -------------------------------------------------------
check('đầu: cầu da r 0.24 ở y 0.92 (nhỏ lại cho bớt chibi)',
  main3d.includes('new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), skin)')
  && main3d.includes('head.position.y = 0.92'), '');
check('cổ: trụ da (0.09, 0.11, 0.16) ở y 0.7 giữa thân và đầu',
  main3d.includes('CylinderGeometry(0.09, 0.11, 0.16, 8), skin')
  && main3d.includes('neck.position.y = 0.7'), '');
check('mắt v2: tròng trắng r 0.046 màu 0xf5f0e6 ở (±0.085, 0.03, 0.2) + con ngươi r 0.028 màu 0x1a1a1a ở (±0.085, 0.03, 0.235) dẹt z 0.7, con của đầu',
  main3d.includes('SphereGeometry(0.046, 8, 6)')
  && main3d.includes('eyeWhiteL.position.set(-0.085, 0.03, 0.2)')
  && main3d.includes('eyeWhiteR.position.set(0.085, 0.03, 0.2)')
  && main3d.includes('SphereGeometry(0.028, 6, 6)')
  && main3d.includes('eyeL.position.set(-0.085, 0.03, 0.235)')
  && main3d.includes('eyeR.position.set(0.085, 0.03, 0.235)')
  && main3d.includes('head.add(eyeWhiteL, eyeWhiteR, eyeL, eyeR)'), '');

// --- 3. Tay da + giày ---------------------------------------------------------
check('tay: 2 bàn tay hộp da (0.16, 0.12, 0.18) cuối pivot tay y -0.74',
  main3d.includes('BoxGeometry(0.16, 0.12, 0.18), skin')
  && main3d.includes('handL.position.set(0, -0.74, 0)')
  && main3d.includes('handR.position.set(0, -0.74, 0)')
  && main3d.includes('armL.add(handL); armR.add(handR);'), '');
check('giày v2: 2 giày da nâu sáng hơn (0.28, 0.1, 0.38) 0xa67c52, mũi thò 0.10 trước chân, cuối pivot chân (0, -0.86, 0.03)',
  main3d.includes('BoxGeometry(0.28, 0.1, 0.38), shoeMat')
  && main3d.includes('shoeL.position.set(0, -0.86, 0.03)')
  && main3d.includes('shoeR.position.set(0, -0.86, 0.03)')
  && main3d.includes('legL.add(shoeL); legR.add(shoeR);'), '');

// --- 4. Ba lô có chi tiết ------------------------------------------------------
check('ba lô: 2 quai vai (0.09, 0.44, 0.03) 0x3d2c17 trước ngực (±0.18, 0.4, 0.195)',
  main3d.includes('BoxGeometry(0.09, 0.44, 0.03), strapMat')
  && main3d.includes('strapL.position.set(-0.18, 0.4, 0.195)')
  && main3d.includes('strapR.position.set(0.18, 0.4, 0.195)'), '');
check('ba lô: nắp trên (0.48, 0.12, 0.26) ở (0, 0.66, -0.32) + túi ngoài (0.3, 0.22, 0.06) ở (0, 0.22, -0.46)',
  main3d.includes('BoxGeometry(0.48, 0.12, 0.26), flapMat')
  && main3d.includes('packFlap.position.set(0, 0.66, -0.32)')
  && main3d.includes('BoxGeometry(0.3, 0.22, 0.06), packMat')
  && main3d.includes('packPocket.position.set(0, 0.22, -0.46)'), '');
check('ba lô: quai/nắp/túi/cổ gắn vào hips cùng thân/đầu/tóc',
  main3d.includes('hips.add(torso, pack, strapL, strapR, packFlap, packPocket, neck, head, hair, armL, armR, legL, legR);'), '');

// --- 5. Katana: đốc kiếm tsuba + lưỡi dày hơn ----------------------------------
check('katana: đốc kiếm tsuba đĩa r 0.09 dày 0.02 giữa cán và lưỡi, chỉ katana',
  main3d.includes("if (id === 'katana') {")
  && main3d.includes('CylinderGeometry(0.09, 0.09, 0.02, 12), darkSteel')
  && main3d.includes('tsuba.position.set(0, -0.12 - handleLen, 0)')
  && main3d.includes("tsuba.userData.playerrig = 'tsuba'"), '');
check('katana: lưỡi dày 0.07 (cũ 0.05) để đọc được ở zoom chơi, các món khác giữ 0.09',
  main3d.includes("id === 'katana' ? 0.07 : 0.09, bladeLen, 0.03"), '');

// --- 6. Mũ/nón mặc ngoài dời theo đầu --------------------------------------------
check('mũ bảo hiểm + mũ len dời +0.10 theo đầu (vỏ 1.08, vành 0.98, len 1.06)',
  main3d.includes('BoxGeometry(0.56, 0.2, 0.56), 0x8a1f1f, 0, 1.08, 0')
  && main3d.includes('BoxGeometry(0.62, 0.05, 0.62), 0x8a1f1f, 0, 0.98, 0')
  && main3d.includes('BoxGeometry(0.54, 0.2, 0.54), 0x3d5a80, 0, 1.06, 0'), '');

// --- 7. Ngoại hình charlook + animation giữ nguyên --------------------------------
check('charlook: playerBaseMats vẫn 4 vật liệu, applyAppearance setHex cả 4',
  main3d.includes('const playerBaseMats = {')
  && main3d.includes('playerBaseMats.skin.color.setHex(appearance.skin)')
  && main3d.includes('playerBaseMats.hair.color.setHex(appearance.hair)')
  && main3d.includes('playerBaseMats.shirt.color.setHex(appearance.shirt)')
  && main3d.includes('playerBaseMats.pants.color.setHex(appearance.pants)'), '');
check('animation: updatePlayerRig vẫn dùng hips y 0.92 + walkPhase (không đổi luật)',
  main3d.includes('r.hips.position.y = 0.92 - crouch * 0.16')
  && main3d.includes('walkPhase += dt * (2.2 + speed * 0.85)'), '');
check('rig: mọi bộ phận mới đều gắn nhãn userData.playerrig để check/autotest tìm đúng mesh (15 tag() + tsuba)',
  (main3d.match(/tag\(new THREE\.Mesh\(/g) || []).length === 15
  && main3d.includes("tsuba.userData.playerrig = 'tsuba'")
  && ['hairCap', 'hairNape', 'eye', 'eyeWhite', 'neck', 'hand', 'shoe', 'strap', 'packFlap', 'packPocket'].every((p) => main3d.includes(`'${p}')`)), '');

// --- 8. Autotest + wiring ---------------------------------------------------------
check('autotest: có test playerrig (NAMES + dispatch + method)',
  autoSrc.includes("'playerrig'") && autoSrc.includes('playerrig: () => this.autotestPlayerrig()')
  && autoSrc.includes('async autotestPlayerrig()'), '');
check('autotest: playerrig kiểm mũ tóc che đỉnh + mắt + cổ + quai ba lô + đốc kiếm + màu tóc đổi theo ngoại hình',
  autoSrc.slice(autoSrc.indexOf('async autotestPlayerrig')).includes('hairCap')
  && autoSrc.slice(autoSrc.indexOf('async autotestPlayerrig')).includes('hairNape')
  && autoSrc.slice(autoSrc.indexOf('async autotestPlayerrig')).includes('playerrig')
  && autoSrc.slice(autoSrc.indexOf('async autotestPlayerrig')).includes('tsuba')
  && autoSrc.slice(autoSrc.indexOf('async autotestPlayerrig')).includes('setAppearance')
  && autoSrc.slice(autoSrc.indexOf('async autotestPlayerrig')).includes('backWeaponMeshCount'), '');
check('wiring: check_autotest3d pin 99 test (playerrig là test thứ 99 trên nhánh này)',
  checkAutotest.includes('length === 99') && checkAutotest.includes("'playerrig'"), '');
check('wiring: check_all đăng ký check_playerrig3d.mjs', checkAll.includes('check_playerrig3d.mjs'), 'not registered');
check('README: có mục nâng cấp rig nhân vật chính', readme.includes('playerrig') && readme.includes('check_playerrig3d.mjs'), 'README not updated');

console.log(`\nplayerrig3d: ${total - fail}/${total} checks passed, ${fail} failed`);
if (fail > 0) process.exit(1);
