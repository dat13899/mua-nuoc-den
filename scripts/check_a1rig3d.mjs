// Pillar A1 (phase 2) — nhân vật có khớp + zombie 3 phần + lén lút
// [Ctrl] cho game 3D: rig player (đầu/tóc/thân/ba-lô/2 tay/2 chân có
// pivot, animation đi/chạy/cúi lén/vung vũ khí/giơ súng, vũ khí 3D
// trên tay theo equippedId), zombie 3 InstancedMesh (đầu + thân khom
// + 2 tay giơ, 3 draw call, tối đa 256), lén lút toggle [Ctrl] (tốc
// ×0.56, bước chân ồn 8m → 3m, tầm nhìn zombie ×0.55, đánh lén sau
// lưng ×1.6, Shift chạy / lên xe tự đứng dậy, HUD báo trạng thái).
// Runtime test của module thuần src/renderer3d/stealth3d.ts +
// zombieAi3d.ts (bundled với esbuild, mẫu check_dog3d.mjs) + static
// wiring asserts trên src/renderer3d/main3d.ts / autotest3d.ts /
// check_all.mjs (main3d chạm document/THREE/WebGL ở top level nên
// wiring DOM/mesh chỉ assert tĩnh; autotest `stealth` trong game
// kiểm hành vi thật).
//
// Số liệu pin (plan phase 2 — KHÔNG phải vanilla, B41/B42 không có
// lén lút kiểu này cho bản 3D rút gọn):
// - tốc lén ×0.56 (đi 7.8 → 4.37 m/s; đang lén không chạy được);
// - bước chân lén ồn 8m → 3m (×3/8); tầm nhìn zombie ×0.55 (ngày
//   28 → 15.4m, đêm 16 → 8.8m; nhìn sau lưng 4m không đổi);
// - đánh lén sau lưng (hướng mặt zombie = vận tốc) ×1.6, chỉ cận
//   chiến; zombie đứng yên thì không xác định được sau lưng.
// Fail-on-old: FAILS on master 580b6ea (no stealth3d.ts, player vẫn
// capsule, zombie vẫn 1 InstancedMesh, phím Ctrl trống).
// Run: node scripts/check_a1rig3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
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
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
// sliceBetween: cắt từ marker bắt đầu tới marker kết thúc (hàm kế tiếp)
// — phủ đúng thân hàm dù hàm có phình thêm (mẫu check_prompt3d.mjs).
// Hết marker kết thúc thì cắt tới cuối file.
const sliceBetween = (src, from, to) => {
  const a = src.indexOf(from);
  if (a < 0) return '';
  const b = to ? src.indexOf(to, a + from.length) : src.length;
  return src.slice(a, b < 0 ? src.length : b);
};

// --- bundle các module thuần (fail-on-old: không có stealth3d.ts) ---
const out = join(tmpdir(), 'check-a1rig3d-bundle.mjs');
try {
  buildSync({
    entryPoints: ['scripts/check-a1rig3d-entry.ts'],
    bundle: true,
    format: 'esm',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (!m.STEALTH3D || typeof m.moveSpeed3d !== 'function' || typeof m.ZombieAi3D !== 'function') {
  console.log('FAIL: STEALTH3D/moveSpeed3d/ZombieAi3D missing from bundle (stealth3d.ts / zombieAi3d.ts not implemented)');
  process.exit(1);
}
const { STEALTH3D, footstepNoiseRadius3d, isAttackFromBehind3d, meleeDamageWithBackstab3d, moveSpeed3d, sightRange3d, ZAI, ZombieAi3D } = m;

// --- 1) hệ số lén lút -------------------------------------------------------
check('STEALTH3D.speedMult = 0.56', approx(STEALTH3D.speedMult, 0.56), String(STEALTH3D.speedMult));
check('STEALTH3D.sightMult = 0.55', approx(STEALTH3D.sightMult, 0.55), String(STEALTH3D.sightMult));
check('STEALTH3D.backstabMult = 1.6', approx(STEALTH3D.backstabMult, 1.6), String(STEALTH3D.backstabMult));
check('STEALTH3D.footstepNoiseMult = 3/8', approx(STEALTH3D.footstepNoiseMult, 3 / 8), String(STEALTH3D.footstepNoiseMult));
check('STEALTH3D.walkSpeed = 7.8 / runSpeed = 13', STEALTH3D.walkSpeed === 7.8 && STEALTH3D.runSpeed === 13, `${STEALTH3D.walkSpeed}/${STEALTH3D.runSpeed}`);

// --- 2) tốc độ di chuyển ----------------------------------------------------
check('đi thường 7.8 m/s', approx(moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false }), 7.8), String(moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: false })));
check('lén 7.8 × 0.56 = 4.368 m/s', approx(moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false }), 4.368), String(moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: false })));
check('chạy 13 m/s', approx(moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false }), 13), String(moveSpeed3d({ sneaking: false, sprinting: true, runnerTrait: false })));
check('đang lén + Shift vẫn chỉ 4.368 (không chạy lén)', approx(moveSpeed3d({ sneaking: true, sprinting: true, runnerTrait: false }), 4.368), String(moveSpeed3d({ sneaking: true, sprinting: true, runnerTrait: false })));
check('trait runner ×1.15 (đi 8.97, lén 5.0232)', approx(moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: true }), 8.97) && approx(moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: true }), 5.0232), `${moveSpeed3d({ sneaking: false, sprinting: false, runnerTrait: true })}/${moveSpeed3d({ sneaking: true, sprinting: false, runnerTrait: true })}`);

// --- 3) ồn bước chân + tầm nhìn --------------------------------------------
check('bước chân lén 8m → 3m', footstepNoiseRadius3d(8, true) === 3, String(footstepNoiseRadius3d(8, true)));
check('bước chân thường giữ 8m', footstepNoiseRadius3d(8, false) === 8, String(footstepNoiseRadius3d(8, false)));
check('bước chân chạy lén 20m → 7.5m', footstepNoiseRadius3d(20, true) === 7.5, String(footstepNoiseRadius3d(20, true)));
check('tầm nhìn ngày lén 28 → 15.4m', approx(sightRange3d(false, true), 15.4), String(sightRange3d(false, true)));
check('tầm nhìn đêm lén 16 → 8.8m', approx(sightRange3d(true, true), 8.8), String(sightRange3d(true, true)));
check('tầm nhìn ngày thường vẫn 28m', sightRange3d(false, false) === 28, String(sightRange3d(false, false)));
check('ZAI.sightDay/Night không đổi (28/16)', ZAI.sightDay === 28 && ZAI.sightNight === 16, `${ZAI.sightDay}/${ZAI.sightNight}`);
check('ZAI.rearSight không đổi (4m)', ZAI.rearSight === 4, String(ZAI.rearSight));

// --- 4) đánh lén sau lưng ---------------------------------------------------
check('sau lưng: mặt zombie +X, người chơi ở −X → true', isAttackFromBehind3d(1, 0, -2, 0) === true);
check('mặt đối mặt: mặt zombie +X, người chơi ở +X → false', isAttackFromBehind3d(1, 0, 2, 0) === false);
check('bên hông (dot = 0) → false', isAttackFromBehind3d(1, 0, 0, 2) === false);
check('zombie đứng yên (v = 0) → false (không rõ hướng mặt)', isAttackFromBehind3d(0, 0, -2, 0) === false);
check('katana 70 sau lưng → 112', meleeDamageWithBackstab3d(70, true) === 112, String(meleeDamageWithBackstab3d(70, true)));
check('katana 70 mặt đối mặt → 70', meleeDamageWithBackstab3d(70, false) === 70, String(meleeDamageWithBackstab3d(70, false)));
check('dao xương 25 sau lưng → 40', meleeDamageWithBackstab3d(25, true) === 40, String(meleeDamageWithBackstab3d(25, true)));

// --- 5) AI thật: tầm nhìn + nghe bước chân theo lén lút --------------------
// Slot 0 mới reset có hướng mặt +X (góc 0) — đặt người chơi ở +X để
// nằm trong nón nhìn; đặt ở −X (sau lưng, ngoài rearSight 4m) để
// chỉ còn nghe bước chân.
{
  const mkWorld = (over) => ({
    playerX: 0, playerZ: 0, night: false, bleeding: false,
    playerMoving: false, playerRunning: false, playerInVehicle: false,
    hearingMult: 1,
    isBlocked: () => false,
    doorNear: () => null,
    doorPlanks: () => 0,
    windowPlanks: () => 0,
    doorPos: () => null,
    wallTarget: () => null,
    ...over,
  });
  const mkZb = (x, z) => ({ x, z, vx: 0, vz: 0, speed: 3.0, kind: 'walker', alive: true });
  // Tầm nhìn: zombie ở (0,0), người chơi ở (20,0) — trong nón nhìn.
  const ai1 = new ZombieAi3D();
  const zb1 = mkZb(0, 0);
  const rSneak = ai1.step(0, zb1, 0.05, mkWorld({ playerX: 20, playerZ: 0, playerSneaking: true }), [zb1]);
  check('AI: zombie cách 20m không đuổi khi lén (tầm nhìn 15.4m)', rSneak.state !== 'chase', rSneak.state);
  const ai2 = new ZombieAi3D();
  const zb2 = mkZb(0, 0);
  const rSeen = ai2.step(0, zb2, 0.05, mkWorld({ playerX: 20, playerZ: 0, playerSneaking: false }), [zb2]);
  check('AI: zombie cách 20m đuổi khi đứng thẳng (tầm nhìn 28m)', rSeen.state === 'chase', rSeen.state);
  // Nghe: người chơi ở sau lưng zombie (−5, 0), ngoài rearSight 4m
  // nên không thấy — chỉ còn nghe bước chân (đi 8m / lén 3m).
  const ai3 = new ZombieAi3D();
  const zb3 = mkZb(0, 0);
  const rHearSneak = ai3.step(0, zb3, 0.05, mkWorld({ playerX: -5, playerZ: 0, playerMoving: true, playerSneaking: true }), [zb3]);
  check('AI: bước chân lén ở 5m không đánh động (ồn 3m)', rHearSneak.state !== 'investigate' && rHearSneak.state !== 'chase', rHearSneak.state);
  const ai4 = new ZombieAi3D();
  const zb4 = mkZb(0, 0);
  const rHear = ai4.step(0, zb4, 0.05, mkWorld({ playerX: -5, playerZ: 0, playerMoving: true, playerSneaking: false }), [zb4]);
  check('AI: bước chân thường ở 5m đánh động (ồn 8m)', rHear.state === 'investigate', rHear.state);
}

// --- 6) wiring tĩnh trên main3d.ts ------------------------------------------
const main = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const combat = readFileSync('src/renderer3d/combat3d.ts', 'utf8'); // S10b: performAttack + backstab sống ở đây
const sim = readFileSync('src/renderer3d/zombieSim3d.ts', 'utf8'); // S10c: AiWorld dựng trong stepOne
const auto = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
check('main3d import stealth3d', main.includes("from './stealth3d'"), 'missing import');
check('rig player: playerRig có đủ khớp', main.includes('playerRig') && main.includes('armL') && main.includes('armR') && main.includes('legL') && main.includes('legR') && main.includes('hair'), 'playerRig incomplete');
check('rig player: không còn capsule xanh cũ', !main.includes('CapsuleGeometry(0.38, 0.85, 6, 10), new THREE.MeshLambertMaterial({ color: 0x2f68a8 })'), 'old capsule still present');
check('rig player: animation updatePlayerRig', main.includes('function updatePlayerRig') && main.includes('updatePlayerRig(dt,'), 'updatePlayerRig missing');
check('rig player: vũ khí 3D theo equippedId', main.includes('function refreshPlayerWeapon') && main.includes('refreshPlayerWeapon()'), 'refreshPlayerWeapon missing');
check('zombie 3 mesh: đầu + thân + tay', main.includes('zombieHeadMesh') && main.includes('zombieBodyMesh') && main.includes('zombieArmsMesh'), 'missing zombie part mesh');
check('zombie 3 mesh: 3 draw call (3 InstancedMesh)', main.includes('zombieHeadMesh = new THREE.InstancedMesh') && main.includes('zombieBodyMesh = new THREE.InstancedMesh') && main.includes('zombieArmsMesh = new THREE.InstancedMesh'), 'not 3 InstancedMesh');
check('zombie cũ: không còn zombieMesh 1 capsule', !main.includes('zombieMesh'), 'zombieMesh still present');
check('zombie 3 mesh: thân/tay 256 slot, đầu 512 slot (đợt 21 herostand: 256 đầu + 256 blob shadow instance phụ, +0 draw call)', main.includes('MAX_ZOMBIES * 2,') && (main.match(/MAX_ZOMBIES,\n\);/g) ?? []).length >= 2, 'MAX_ZOMBIES count wrong');
check('lén lút: toggleSneak + phím Ctrl', main.includes('function toggleSneak') && main.includes('isSneakKey(e)') && main.includes("kb().sneak"), 'toggleSneak/Ctrl missing');
check('lén lút: Shift chạy tự đứng dậy', main.includes('sprinting && sneaking'), 'sprint stand-up missing');
check('lén lút: lên xe tự đứng dậy', main.includes('if (sneaking) { sneaking = false; syncHud(); }'), 'vehicle stand-up missing');
check('lén lút: tốc qua moveSpeed3d', main.includes('moveSpeed3d({ sneaking, sprinting'), 'moveSpeed3d not used in movement');
check('lén lút: AI nhận playerSneaking (S10c: stepFrame → sim)', main.includes('sneaking, inVehicle') && sim.includes('playerSneaking: f.sneaking'), 'AiWorld playerSneaking not passed');
check('lén lút: HUD báo "Lén lút"', main.includes("Lén lút"), 'HUD sneak indicator missing');
check('đánh lén: combat.attack dùng isAttackFromBehind3d (S10b)', combat.includes('isAttackFromBehind3d(zb.vx, zb.vz, -dx, -dz)'), 'backstab check missing in combat.attack');
check('đánh lén: không nhân cho xô đẩy (S10b)', combat.includes("!shoveOnly && isAttackFromBehind3d"), 'shove must not backstab');
check('autotest3d: có tên stealth', auto.includes("'stealth'"), 'AUTOTEST_NAMES missing stealth');
check('autotest3d: autotestStealth đăng ký trong tests map (S11)', auto.includes('stealth: () => this.autotestStealth()'), 'tests map missing stealth');
check('autotest3d: có method autotestStealth (S11)', auto.includes('async autotestStealth('), 'autotestStealth missing');
check('check_all.mjs đăng ký check_a1rig3d.mjs', checkAll.includes('check_a1rig3d.mjs'), 'check_all missing a1rig3d');
{
  // Lén lút là trạng thái phiên chơi — không được lọt vào saveGame
  // (key/version không đổi, save cũ vẫn đọc được).
  // Q9 (plan-optimize): cửa sổ cố định 4000 ký tự chỉ phủ ~nửa đầu
  // saveGame (dài 8.112 ký tự tới hàm kế tiếp readSave) nên field
  // sneak* thêm ở nửa sau sẽ không bị bắt (false-negative). Dùng
  // sliceBetween tới hàm kế tiếp để phủ hết thân saveGame dù hàm có
  // phình thêm; guard marker kết thúc để slice không chạy lặng tới
  // cuối file nếu readSave bị đổi tên/xóa.
  const svStart = main.indexOf('function saveGame');
  const svBody = sliceBetween(main, 'function saveGame', 'function readSave');
  check('save: không thêm field save mới (không bump version)', svStart > 0 && main.indexOf('function readSave', svStart) > svStart && !svBody.includes('sneak') && main.includes("const SAVE_KEY = 'hanoi_2026_3d_zomboid_v1'"), 'sneaking leaked into saveGame or SAVE_KEY changed');
}

console.log(`\na1rig3d: ${total} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
