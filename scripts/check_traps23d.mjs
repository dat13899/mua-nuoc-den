// Bẫy phòng thủ 3D check: hố gai [C] (4 ván + 4 đinh, Chế tạo 1,
// đặt ngoài trời [E], tối đa 6 hố) + hàng rào điện [C] (6 dây +
// 4 phế liệu + 1 ắc-quy, Chế tạo 2 + Cơ khí 1, chỉ giật khi có
// điện lưới/máy phát 22m), zombie dính hố mất 15 máu + 25% kẹt
// 1 giờ game, hố mòn 20%/lần dính (5 lần vỡ), rào giật mất 25
// máu + choáng 3 giây (tốn 1 xăng máy phát/lần, lưới thì miễn
// phí), zombie né hố đã thấy 50% lần 2, bẫy chỉ hại zombie
// (không hại người/chó/mèo/gà). Save `traps2` qua registry S8
// (save cũ thiếu field -> bắt đầu từ 0). Runtime test qua
// esbuild bundle (pattern check_chicken3d.mjs) + static wiring
// asserts trên main3d.ts / interact3d / sim3d / save3d /
// trader3d / autotest3d / README / check_all.
// Fail-on-old: FAILS on master f91fbed (no traps23d.ts).
// Run: node scripts/check_traps23d.mjs
import { buildSync } from 'esbuild';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const out = join(tmpdir(), 'check-traps23d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-traps23d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);

const tSrc = readFileSync('src/renderer3d/traps23d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const interactSrc = readFileSync('src/renderer3d/interact3d.ts', 'utf8');
const simSrc = readFileSync('src/renderer3d/sim3d.ts', 'utf8');
const saveSrc = readFileSync('src/renderer3d/save3d.ts', 'utf8');
const traderSrc = readFileSync('src/renderer3d/trader3d.ts', 'utf8');
const autotestSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8');
const checkAll = readFileSync('scripts/check_all.mjs', 'utf8');
const readme = readFileSync('README.md', 'utf8');
const checkContent = readFileSync('scripts/check_content3d.mjs', 'utf8');
const checkAutotest = readFileSync('scripts/check_autotest3d.mjs', 'utf8');
const checkPrompt = readFileSync('scripts/check_prompt3d.mjs', 'utf8');
const checkBuild = readFileSync('scripts/check_build3d.mjs', 'utf8');
const checkSave = readFileSync('scripts/check_save3d.mjs', 'utf8');
const checkZombieIndex = readFileSync('scripts/check_zombieindex3d.mjs', 'utf8');

// --- 0. Tĩnh: module thuần + lệch vanilla ghi rõ ---------------------------
check('traps23d: no three import', !/from\s+['"]three['"]/.test(tSrc), 'imports three');
check('traps23d: no document usage', !/\bdocument\./.test(tSrc), 'touches document');
check('traps23d: no window usage', !/\bwindow\./.test(tSrc), 'touches window');
check('traps23d: no main3d import', !tSrc.includes("from './main3d'"), 'imports main3d');
check('traps23d: exports craft + place + trigger + power + tick + interact + save',
  tSrc.includes('export function canCraftSpikePit') && tSrc.includes('export function canCraftElectricFence')
  && tSrc.includes('export function canPlaceSpikePitAt3D') && tSrc.includes('export function canPlaceFenceAt3D')
  && tSrc.includes('export function pitTrigger') && tSrc.includes('export function fenceTrigger')
  && tSrc.includes('export function fencePoweredAt') && tSrc.includes('export function drainZapFuel')
  && tSrc.includes('export function tickTrapsFrame') && tSrc.includes('export function isZombieHeld')
  && tSrc.includes('export function registerTraps2Interacts') && tSrc.includes('export function registerTraps2Save')
  && tSrc.includes('export function tryPitInteract3D') && tSrc.includes('export function tryFenceInteract3D')
  && tSrc.includes('export function mergeTraps2Save'), 'missing export');
check('traps23d: header ghi rõ lệch vanilla (B42 không có hố gai / hàng rào điện chế được)',
  tSrc.includes('LỆCH VANILLA CÓ CHỦ Ý') && tSrc.includes('vanilla B42')
  && tSrc.includes('KHÔNG có hố gai hay hàng rào điện chế được'), '');
check('traps23d: tick chỉ duyệt zombie (không chạm người/thú)',
  tSrc.includes('Bẫy CHỈ chạm zombie') && tSrc.includes('host.zombies()'), '');

// --- 1. Hằng số cân bằng -----------------------------------------------------
check('consts: hố 4 ván + 4 đinh, Chế tạo 1, +25 XP; rào 6 dây + 4 phế + 1 ắc-quy, Chế tạo 2 + Cơ khí 1, +40 XP',
  m.TRAPS2.pitCraftPlanks === 4 && m.TRAPS2.pitCraftNails === 4 && m.TRAPS2.pitCraftLevel === 1 && m.TRAPS2.pitCraftXp === 25
  && m.TRAPS2.fenceCraftRope === 6 && m.TRAPS2.fenceCraftScrap === 4 && m.TRAPS2.fenceCraftBattery === 1
  && m.TRAPS2.fenceCraftLevel === 2 && m.TRAPS2.fenceMechanicsLevel === 1 && m.TRAPS2.fenceCraftXp === 40, JSON.stringify(m.TRAPS2));
check('consts: tối đa 6 hố; hố 15 máu + 25% kẹt 60 phút, mòn 20%; rào 25 máu + choáng 3000ms, tốn 1 xăng; né 50%; cooldown 5s',
  m.TRAPS2.maxPits === 6 && m.TRAPS2.pitDamage === 15 && m.TRAPS2.pitSnareChance === 0.25 && m.TRAPS2.pitSnareMinutes === 60
  && m.TRAPS2.pitWearPerHit === 20 && m.TRAPS2.fenceDamage === 25 && m.TRAPS2.fenceStunMs === 3000
  && m.TRAPS2.fenceZapFuel === 1 && m.TRAPS2.dodgeChance === 0.5 && m.TRAPS2.trapCooldownMs === 5000
  && m.TRAPS2.pitRadius === 1.5 && m.TRAPS2.fenceRadius === 1.5 && m.TRAPS2.pitReach === 2.8 && m.TRAPS2.fenceReach === 2.8
  && m.TRAPS2.placeSpacing === 2 && m.TRAPS2.placeXp === 10, '');

// --- 2. Chế tạo [C] -----------------------------------------------------------
check('craft pit: đủ đồ + đủ cấp -> ok; thiếu ván/đinh -> lý do; thiếu cấp -> lý do',
  m.canCraftSpikePit(4, 4, 1).ok && !m.canCraftSpikePit(3, 4, 1).ok && m.canCraftSpikePit(3, 4, 1).reason.includes('Ván gỗ')
  && !m.canCraftSpikePit(4, 3, 1).ok && m.canCraftSpikePit(4, 3, 1).reason.includes('Đinh')
  && !m.canCraftSpikePit(4, 4, 0).ok && m.canCraftSpikePit(4, 4, 0).reason.includes('Chế tạo 1')
  && m.spikePitCraftBlocker(4, 4, 0).includes('Chế tạo'), '');
check('craft fence: đủ đồ + đủ 2 cấp -> ok; thiếu từng món -> lý do; thiếu Chế tạo/Cơ khí -> lý do',
  m.canCraftElectricFence(6, 4, 1, 2, 1).ok
  && !m.canCraftElectricFence(5, 4, 1, 2, 1).ok && m.canCraftElectricFence(5, 4, 1, 2, 1).reason.includes('Dây thừng')
  && !m.canCraftElectricFence(6, 3, 1, 2, 1).ok && m.canCraftElectricFence(6, 3, 1, 2, 1).reason.includes('Phế liệu')
  && !m.canCraftElectricFence(6, 4, 0, 2, 1).ok && m.canCraftElectricFence(6, 4, 0, 2, 1).reason.includes('Ắc-quy')
  && !m.canCraftElectricFence(6, 4, 1, 1, 1).ok && m.canCraftElectricFence(6, 4, 1, 1, 1).reason.includes('Chế tạo 2')
  && !m.canCraftElectricFence(6, 4, 1, 2, 0).ok && m.canCraftElectricFence(6, 4, 1, 2, 0).reason.includes('Cơ khí 1')
  && m.electricFenceCraftBlocker(6, 4, 1, 2, 0).includes('Cơ khí'), '');

// --- 3. Đặt bẫy ---------------------------------------------------------------
const okWorld = {
  inBounds: () => true, isWater: () => false, isInsideBuilding: () => false,
  roadEdgeDist: () => 5, builtNear: () => false, barrelNear: () => false,
  rackNear: () => false, pitNear: () => false, fenceNear: () => false,
};
check('place pit: ngoài trời trống -> ok; nước/trong nhà/trên đường -> từ chối',
  m.canPlaceSpikePitAt3D(0, 0, okWorld, 0).ok
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, isWater: () => true }, 0).ok
  && m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, isWater: () => true }, 0).reason.includes('nước')
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, isInsideBuilding: () => true }, 0).ok
  && m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, isInsideBuilding: () => true }, 0).reason.includes('ngoài trời')
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, roadEdgeDist: () => 0.2 }, 0).ok
  && m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, roadEdgeDist: () => 0.2 }, 0).reason.includes('đường'), '');
check('place pit: sát đồ đã dựng / sát hố/rào khác -> từ chối; đủ 6 hố -> từ chối',
  !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, builtNear: () => true }, 0).ok
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, barrelNear: () => true }, 0).ok
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, rackNear: () => true }, 0).ok
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, pitNear: () => true }, 0).ok
  && m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, pitNear: () => true }, 0).reason.includes('hố gai')
  && !m.canPlaceSpikePitAt3D(0, 0, { ...okWorld, fenceNear: () => true }, 0).ok
  && !m.canPlaceSpikePitAt3D(0, 0, okWorld, 6).ok
  && m.canPlaceSpikePitAt3D(0, 0, okWorld, 6).reason.includes('tối đa 6')
  && m.canPlaceSpikePitAt3D(0, 0, okWorld, 5).ok, '');
check('place fence: ngoài trời trống -> ok; nước/trong nhà/trên đường/sát đồ -> từ chối; KHÔNG giới hạn số lượng',
  m.canPlaceFenceAt3D(0, 0, okWorld).ok
  && !m.canPlaceFenceAt3D(0, 0, { ...okWorld, isWater: () => true }).ok
  && !m.canPlaceFenceAt3D(0, 0, { ...okWorld, isInsideBuilding: () => true }).ok
  && m.canPlaceFenceAt3D(0, 0, { ...okWorld, isInsideBuilding: () => true }).reason.includes('ngoài trời')
  && !m.canPlaceFenceAt3D(0, 0, { ...okWorld, roadEdgeDist: () => 0.2 }).ok
  && !m.canPlaceFenceAt3D(0, 0, { ...okWorld, pitNear: () => true }).ok
  && !m.canPlaceFenceAt3D(0, 0, { ...okWorld, fenceNear: () => true }).ok, '');
check('pitsHere/fencesHere: chỉ lấy bẫy cùng quận',
  m.pitsHere([m.newSpikePit3D(1, 0, 0, 'hoang-cau'), m.newSpikePit3D(2, 0, 0, 'pho-co')], 'hoang-cau').length === 1
  && m.fencesHere([m.newElectricFence3D(1, 0, 0, 'hoang-cau'), m.newElectricFence3D(2, 0, 0, 'pho-co')], 'pho-co').length === 1, '');

// --- 4. Hố gai: sát thương + kẹt + mòn/vỡ + né lần 2 --------------------------
const zb = (x = 0, z = 0) => ({ x, z, hp: 70, alive: true });
{
  const pit = m.newSpikePit3D(1, 0, 0, 'hoang-cau');
  const z = zb();
  const r = m.pitTrigger(z, pit, 1000, 10000, () => 0.99); // rng 0.99: không kẹt (0.25), không né
  check('pit trigger lần đầu: dính 15 máu, mòn 100->80, không kẹt (rng 0.99), nhớ hố',
    r.triggered && r.damage === 15 && !r.snared && !r.broke && pit.cond === 80 && z.seenPits.has(1), JSON.stringify(r));
  check('pit trigger: cooldown 5s chặn dính lại ngay',
    m.pitTrigger(z, pit, 1000, 11000, () => 0).triggered === false, '');
}
{
  const pit = m.newSpikePit3D(2, 0, 0, 'hoang-cau');
  const z = zb();
  const r = m.pitTrigger(z, pit, 1000, 10000, () => 0.1); // rng 0.1: kẹt (0.25)
  check('pit trigger: kẹt 25% -> snareUntilAbsMin = now + 60 phút',
    r.triggered && r.snared && z.snareUntilAbsMin === 1060, JSON.stringify(r));
  check('isZombieHeld: kẹt thì held; hết giờ thì hết held; choáng thì held',
    m.isZombieHeld(z, 1059, 20000) && !m.isZombieHeld(z, 1061, 20000)
    && m.isZombieHeld({ x: 0, z: 0, hp: 70, alive: true, stunUntilMs: 30000 }, 0, 29999)
    && !m.isZombieHeld({ x: 0, z: 0, hp: 70, alive: true, stunUntilMs: 30000 }, 0, 30001), '');
}
{
  const pit = m.newSpikePit3D(3, 0, 0, 'hoang-cau');
  pit.cond = 20;
  const z = zb();
  const r = m.pitTrigger(z, pit, 1000, 10000, () => 0.99);
  check('pit trigger: mòn 20->0 thì vỡ (broke=true)',
    r.triggered && r.broke && pit.cond === 0, JSON.stringify(r));
}
{
  // Zombie đã thấy hố: lần 2, rng 0.3 (< 0.5) -> né, không mất máu/không mòn, vẫn khóa cooldown.
  const pit = m.newSpikePit3D(4, 0, 0, 'hoang-cau');
  const z = zb();
  z.seenPits = new Set([4]);
  const r = m.pitTrigger(z, pit, 1000, 10000, () => 0.3);
  check('pit dodge lần 2: đã thấy hố + rng 0.3 < 0.5 -> né, không mòn, cooldown vẫn set',
    !r.triggered && r.dodged && pit.cond === 100 && z.trapCdUntilMs === 15000, JSON.stringify(r));
  // Cùng zombie, rng 0.7 (>= 0.5) -> không né, dính lại.
  const z2 = zb();
  z2.seenPits = new Set([4]);
  const r2 = m.pitTrigger(z2, pit, 1000, 10000, () => 0.7);
  check('pit dodge lần 2: rng 0.7 >= 0.5 -> không né, dính 15 máu, mòn 100->80',
    r2.triggered && !r2.dodged && r2.damage === 15 && pit.cond === 80, JSON.stringify(r2));
}
check('pit trigger: zombie chết / ngoài 1,5m / trong cooldown -> không dính',
  !m.pitTrigger({ x: 0, z: 0, hp: 0, alive: false }, m.newSpikePit3D(5, 0, 0, 'hoang-cau'), 1000, 10000, () => 0).triggered
  && !m.pitTrigger(zb(2, 0), m.newSpikePit3D(6, 0, 0, 'hoang-cau'), 1000, 10000, () => 0).triggered
  && !m.pitTrigger(Object.assign(zb(), { trapCdUntilMs: 20000 }), m.newSpikePit3D(7, 0, 0, 'hoang-cau'), 1000, 10000, () => 0).triggered, '');

// --- 5. Hàng rào điện: giật + choáng + cần điện -------------------------------
{
  const fence = m.newElectricFence3D(1, 0, 0, 'hoang-cau');
  const z = zb();
  const r = m.fenceTrigger(z, fence, true, 10000);
  check('fence trigger có điện: giật 25 máu, choáng 3000ms, zaps 0->1, cooldown 5s',
    r.triggered && r.damage === 25 && z.stunUntilMs === 13000 && z.trapCdUntilMs === 15000 && fence.zaps === 1, JSON.stringify(r));
  check('fence trigger: mất điện / cooldown / ngoài 1,5m / zombie chết -> không giật',
    !m.fenceTrigger(zb(), m.newElectricFence3D(2, 0, 0, 'hoang-cau'), false, 10000).triggered
    && !m.fenceTrigger(z, fence, true, 11000).triggered
    && !m.fenceTrigger(zb(2, 0), m.newElectricFence3D(3, 0, 0, 'hoang-cau'), true, 10000).triggered
    && !m.fenceTrigger({ x: 0, z: 0, hp: 0, alive: false }, m.newElectricFence3D(4, 0, 0, 'hoang-cau'), true, 10000).triggered, '');
}
check('fencePoweredAt: lưới còn -> có điện; lưới cắt + máy phát 22m đang chạy -> có điện; lưới cắt + máy phát xa/tắt -> mất điện',
  m.fencePoweredAt({ 'hoang-cau': 99 }, 'hoang-cau', 1, 0, 0, []) === true
  && m.fencePoweredAt({ 'hoang-cau': 1 }, 'hoang-cau', 5, 0, 0, [{ x: 10, z: 0, running: true }]) === true
  && m.fencePoweredAt({ 'hoang-cau': 1 }, 'hoang-cau', 5, 0, 0, [{ x: 30, z: 0, running: true }]) === false
  && m.fencePoweredAt({ 'hoang-cau': 1 }, 'hoang-cau', 5, 0, 0, [{ x: 10, z: 0, running: false }]) === false, '');
{
  const gen = (x, fuel, running) => ({ x, z: 0, fuel: { fuel, running } });
  const g1 = gen(10, 50, true);
  check('drainZapFuel: lưới còn -> miễn phí (không trừ xăng máy phát)',
    m.drainZapFuel([g1], 0, 0, 1, true).source === 'grid' && g1.fuel.fuel === 50, '');
  check('drainZapFuel: không lưới -> trừ máy phát gần nhất 1 xăng',
    m.drainZapFuel([g1], 0, 0, 1, false).source === 'generator' && g1.fuel.fuel === 49 && g1.fuel.running, '');
  const g2 = gen(10, 1, true);
  const d2 = m.drainZapFuel([g2], 0, 0, 1, false);
  check('drainZapFuel: máy phát cạn xăng (1->0) -> tắt máy, wentDry=true',
    d2.wentDry && g2.fuel.fuel === 0 && !g2.fuel.running, JSON.stringify(d2));
  check('drainZapFuel: không máy phát nào chạy gần -> source none',
    m.drainZapFuel([gen(30, 50, true), gen(10, 50, false)], 0, 0, 1, false).source === 'none', '');
}

// --- 6. Tick khung: hố + rào qua zombieIndex ----------------------------------
{
  const pits = [m.newSpikePit3D(1, 0, 0, 'hoang-cau')];
  const fences = [m.newElectricFence3D(1, 10, 0, 'hoang-cau')];
  const zombies = [
    { x: 0.5, z: 0, hp: 70, alive: true },   // trên hố
    { x: 10.5, z: 0, hp: 70, alive: true },  // trên rào
    { x: 50, z: 50, hp: 70, alive: true },   // xa, không dính
  ];
  const idx = m.createSpatialIndex(25);
  zombies.forEach((z, i) => idx.insert(i, z.x, z.z));
  let brokeCalled = false;
  const host = {
    pits: () => pits, fences: () => fences, zone: () => 'hoang-cau', day: () => 1,
    nowAbsMin: () => 1000, nowMs: () => 10000,
    grid: () => ({ 'hoang-cau': 99 }), // ngày 1 lưới còn -> rào có điện
    generators: () => [],
    queryZombies: (x, z, r, out) => idx.queryRadius(x, z, r, out),
    zombies: () => zombies,
    damageZombie: (i, dmg) => { zombies[i].hp -= dmg; },
    removePit: (id) => { const k = pits.findIndex((p) => p.id === id); if (k >= 0) pits.splice(k, 1); },
    onPitBroke: () => { brokeCalled = true; },
    rng: () => 0.99, // không kẹt, không né
  };
  const res = m.tickTrapsFrame(host);
  check('tick frame: hố dính 1 zombie (70->55, mòn 100->80), rào giật 1 zombie (70->45, choáng), zombie xa an toàn',
    res.pitHits === 1 && res.zaps === 1 && res.dodges === 0 && res.snares === 0 && res.broke === 0
    && zombies[0].hp === 55 && pits[0].cond === 80 && zombies[1].hp === 45 && zombies[1].stunUntilMs === 13000
    && zombies[2].hp === 70, JSON.stringify(res));
  check('tick frame: không có bẫy ở quận khác (quận pho-co -> 0 hit)',
    m.tickTrapsFrame({ ...host, zone: () => 'pho-co' }).pitHits === 0, '');
  // Hố vỡ sau 5 lần dính: cond 20 + 1 lần dính -> vỡ, removePit chạy, onPitBroke chạy.
  pits[0].cond = 20;
  zombies[0].trapCdUntilMs = 0;
  const res2 = m.tickTrapsFrame({ ...host, nowMs: () => 20000 });
  check('tick frame: hố mòn 20->0 thì vỡ, gỡ khỏi danh sách, onPitBroke gọi',
    res2.broke === 1 && pits.length === 0 && brokeCalled, JSON.stringify(res2));
  // Rào mất điện (ngày 5, lưới cắt, không máy phát) -> không giật.
  const zombies3 = [{ x: 10.5, z: 0, hp: 70, alive: true }];
  const idx3 = m.createSpatialIndex(25);
  idx3.insert(0, 10.5, 0);
  const res3 = m.tickTrapsFrame({
    pits: () => [], fences: () => [m.newElectricFence3D(9, 10, 0, 'hoang-cau')], zone: () => 'hoang-cau', day: () => 5,
    nowAbsMin: () => 1000, nowMs: () => 10000, grid: () => ({ 'hoang-cau': 1 }), generators: () => [],
    queryZombies: (x, z, r, out) => idx3.queryRadius(x, z, r, out), zombies: () => zombies3,
    damageZombie: (i, dmg) => { zombies3[i].hp -= dmg; }, removePit: () => {},
  });
  check('tick frame: rào mất điện (lưới cắt, không máy phát) -> 0 lần giật, zombie nguyên máu',
    res3.zaps === 0 && zombies3[0].hp === 70, JSON.stringify(res3));
}

// --- 7. Save: serialize / deserialize / merge ---------------------------------
{
  const pits = [m.newSpikePit3D(1, 1.234, 2.345, 'hoang-cau'), m.newSpikePit3D(2, 3, 4, 'pho-co')];
  pits[0].cond = 60;
  const fences = [m.newElectricFence3D(3, 5, 6, 'hoang-cau')];
  fences[0].zaps = 7;
  const sp = m.serializeSpikePits(pits);
  const sf = m.serializeElectricFences(fences);
  check('save serialize: làm tròn tọa độ 1 chữ số thập phân, giữ cond/zaps',
    sp[0].x === 1.2 && sp[0].z === 2.3 && sp[0].cond === 60 && sf[0].zaps === 7, JSON.stringify(sp));
  const dp = m.deserializeSpikePits(sp);
  const df = m.deserializeElectricFences(sf);
  check('save deserialize: round-trip giữ nguyên id/x/z/zone/cond/zaps',
    dp.length === 2 && dp[0].id === 1 && dp[0].cond === 60 && df[0].id === 3 && df[0].zaps === 7, '');
  check('save deserialize: rác (thiếu id/x/z/zone, không phải mảng) -> bỏ, không crash; cond kẹp 1..100, zaps >= 0',
    m.deserializeSpikePits([{ id: 1 }, { x: 1, z: 2, zone: 'a' }, null, 'x']).length === 0
    && m.deserializeSpikePits(null).length === 0
    && m.deserializeSpikePits([{ id: 9, x: 1, z: 2, zone: 'a', cond: 500 }])[0].cond === 100
    && m.deserializeElectricFences([{ id: 9, x: 1, z: 2, zone: 'a', zaps: -3 }])[0].zaps === 0, '');
  const merged = m.mergeTraps2Save([], [], 1, { spikePits: sp, electricFences: sf, nextTrap2Id: 4 });
  check('save merge: nhận bẫy từ save, nextId = max(id)+1 (4)',
    merged.pits.length === 2 && merged.fences.length === 1 && merged.nextId === 4, JSON.stringify(merged.nextId));
  const mergedOld = m.mergeTraps2Save(pits, fences, 4, {});
  check('save merge: save cũ thiếu field -> giữ list hiện tại, nextId tự tăng theo id lớn nhất',
    mergedOld.pits.length === 2 && mergedOld.fences.length === 1 && mergedOld.nextId === 4, '');
  const mergedDup = m.mergeTraps2Save(pits, fences, 4, { spikePits: [{ id: 99, x: 1.3, z: 2.4, zone: 'hoang-cau', cond: 50 }], electricFences: [], nextTrap2Id: 5 });
  check('save merge: entry trùng vị trí (< 0.6m) -> dedupe, không nhân đôi',
    mergedDup.pits.length === 2 && mergedDup.nextId === 5, JSON.stringify(mergedDup.pits.length));
}

// --- 8. Nhãn / HUD -------------------------------------------------------------
check('labels: pitLabel có độ bền %; fenceLabel có điện/mất điện + số lần giật',
  m.pitLabel(m.newSpikePit3D(1, 0, 0, 'hoang-cau')).includes('độ bền 100%')
  && m.fenceLabel(m.newElectricFence3D(1, 0, 0, 'hoang-cau'), true).includes('ĐANG CÓ ĐIỆN')
  && m.fenceLabel(m.newElectricFence3D(1, 0, 0, 'hoang-cau'), false).includes('MẤT ĐIỆN')
  && m.fenceLabel(Object.assign(m.newElectricFence3D(1, 0, 0, 'hoang-cau'), { zaps: 3 }), true).includes('đã giật 3 lần'), '');

// --- 9. [E] interact: đặt + báo trạng thái -------------------------------------
function makeInteractHost(over = {}) {
  const bag = { spike_pit: 1, electric_fence: 1 };
  const placed = { pits: [], fences: [] };
  let toasts = [];
  return {
    host: {
      nearestPit: () => placed.pits[0] ?? null,
      nearestFence: () => placed.fences[0] ?? null,
      digSpot: () => ({ x: 0, z: 0 }),
      pitCount: () => placed.pits.length,
      placePitCheck: () => ({ ok: true, reason: '' }),
      placeFenceCheck: () => ({ ok: true, reason: '' }),
      placePit: (x, z) => placed.pits.push({ id: 1, x, z, zone: 'hoang-cau', cond: 100 }),
      placeFence: (x, z) => placed.fences.push({ id: 2, x, z, zone: 'hoang-cau', zaps: 0 }),
      trapsChanged: () => {},
      poweredAt: () => true,
      itemName: (id) => id,
      removeItem: (id, qty) => { bag[id] -= qty; return true; },
      addItem: () => true,
      addSurvivalXp: () => {},
      chime: () => {},
      toast: (msg) => toasts.push(msg),
      persist: () => {},
      blocked: () => false,
      zoneSlug: () => 'hoang-cau',
      ...over,
    },
    bag, placed,
    toasts: () => toasts,
  };
}
function makeCtx(host, bag) {
  return {
    px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 0, nowMs: 10000,
    fishing: null, shiftHeld: false,
    countItem: (id) => bag[id] ?? 0,
    traps2: host,
  };
}
{
  const { host, bag, placed, toasts } = makeInteractHost();
  const ctx = makeCtx(host, bag);
  check('interact pit: cầm hố, không có hố gần -> đặt, trừ túi, toast đặt xong',
    m.tryPitInteract3D(ctx) && placed.pits.length === 1 && bag.spike_pit === 0 && toasts().some((t) => t.includes('Đã đặt Hố gai')), '');
  check('interact pit: có hố gần -> báo độ bền, không đặt thêm',
    m.tryPitInteract3D(ctx) && placed.pits.length === 1 && toasts().some((t) => t.includes('độ bền 100%')), '');
}
{
  const { host, bag, placed, toasts } = makeInteractHost();
  const ctx = makeCtx(host, bag);
  check('interact fence: cầm rào, không có rào gần -> đặt, trừ túi, toast đặt xong',
    m.tryFenceInteract3D(ctx) && placed.fences.length === 1 && bag.electric_fence === 0 && toasts().some((t) => t.includes('Đã đặt Hàng rào điện')), '');
  check('interact fence: có rào gần -> báo có điện, không đặt thêm',
    m.tryFenceInteract3D(ctx) && placed.fences.length === 1 && toasts().some((t) => t.includes('ĐANG CÓ ĐIỆN')), '');
}
{
  const { host, bag } = makeInteractHost({ blocked: () => true });
  const ctx = makeCtx(host, bag);
  check('interact: blocked (chưa có map/chết/lái xe) -> false, không đặt',
    !m.tryPitInteract3D(ctx) && !m.tryFenceInteract3D(ctx), '');
  const h2 = makeInteractHost();
  const ctx2 = makeCtx(h2.host, { spike_pit: 0, electric_fence: 0 });
  check('interact: không cầm bẫy + không có bẫy gần -> false (không chiếm [E])',
    !m.tryPitInteract3D(ctx2) && !m.tryFenceInteract3D(ctx2), '');
  const h3 = makeInteractHost({ placePitCheck: () => ({ ok: false, reason: 'Hố gai phải đặt ngoài trời!' }) });
  const ctx3 = makeCtx(h3.host, { spike_pit: 1, electric_fence: 0 });
  check('interact: điểm đặt trong nhà -> toast lý do, không đặt, vẫn return true (chiếm [E])',
    m.tryPitInteract3D(ctx3) && h3.placed.pits.length === 0 && h3.toasts().some((t) => t.includes('ngoài trời')), '');
}

// --- 10. Wiring: main3d --------------------------------------------------------
check('main3d: import traps23d (module + hằng số + host + tick + save)',
  main3d.includes("from './traps23d'") && main3d.includes('TRAPS2') && main3d.includes('registerTraps2Interacts')
  && main3d.includes('registerTraps2Save') && main3d.includes('tickTrapsFrame'), 'no import');
check('main3d: catalog 2 món mới (spike_pit, electric_fence)',
  main3d.includes("id: 'spike_pit'") && main3d.includes("id: 'electric_fence'"), 'missing ITEMS');
check('main3d: 2 công thức [C] + 2 handler chế tạo (vật liệu + cấp + hoàn nguyên liệu khi túi đầy)',
  main3d.includes("id: 'spike_pit'") && main3d.includes("id: 'electric_fence'")
  && main3d.includes('canCraftSpikePit') && main3d.includes('canCraftElectricFence')
  && main3d.includes('spikePitCraftBlocker') && main3d.includes('electricFenceCraftBlocker'), 'missing craft');
check('main3d: state bẫy + version + nextTrap2Id + Sim construction',
  main3d.includes('spikePits') && main3d.includes('electricFences') && main3d.includes('nextTrap2Id')
  && main3d.includes('trap2Version'), 'missing state');
check('main3d: zombie bị kẹt/choáng thì đứng yên (isZombieHeld + frozen stepFrame)',
  main3d.includes('isZombieHeld') && main3d.includes('frozen: true'), 'zombie not held');
check('main3d: Zombie3D có field bẫy (snareUntilAbsMin / stunUntilMs / trapCdUntilMs / seenPits)',
  main3d.includes('snareUntilAbsMin') && main3d.includes('stunUntilMs') && main3d.includes('trapCdUntilMs') && main3d.includes('seenPits'), 'missing zombie fields');
check('main3d: traps2Host + register interacts/save ở boot + visual trap2Group + refreshTrap2Visuals',
  main3d.includes('traps2Host') && main3d.includes('registerTraps2Interacts()') && main3d.includes('registerTraps2Save()')
  && main3d.includes('trap2Group') && main3d.includes('refreshTrap2Visuals'), 'missing host/visual');
check('main3d: placementWorld trả pitNear/fenceNear; modal [C] liệt kê bẫy đã đặt',
  main3d.includes('pitNear') && main3d.includes('fenceNear') && main3d.includes('pitListLine') && main3d.includes('fenceListLine'), '');
check('main3d: tick bẫy sau vòng lửa (tickTrapsFrame dùng queryZombies qua zombieIndex)',
  main3d.includes('tickTrapsFrame') && main3d.includes('queryZombies'), '');

// --- 11. Wiring: interact / sim / save / trader / autotest --------------------
check('interact3d: InteractCtx có field traps2 (Traps2InteractHost)',
  interactSrc.includes('traps2?: Traps2InteractHost') && interactSrc.includes('Traps2InteractHost'), 'missing ctx field');
check('interact3d: 2 entry [E] spike-pit 92 + electric-fence 93 (sau chicken-coop 91, trước forage 95)',
  tSrc.includes("id: 'spike-pit', priority: 92") && tSrc.includes("id: 'electric-fence', priority: 93"), '');
check('sim3d: Sim có spikePits / electricFences / trap2Version',
  simSrc.includes('spikePits') && simSrc.includes('electricFences') && simSrc.includes('trap2Version'), 'missing sim fields');
check('save3d: SaveCtx có field traps2 (Traps2SaveHost)',
  saveSrc.includes('traps2?: Traps2SaveHost') && saveSrc.includes('Traps2SaveHost'), 'missing save ctx');
check('trader3d: giá barter hố gai 12 / rào điện 25',
  traderSrc.includes("spike_pit: 12") && traderSrc.includes("electric_fence: 25"), 'missing trader value');
check('autotest3d: test traps2 (tên + dispatch + method)',
  autotestSrc.includes("'traps2'") && autotestSrc.includes('autotestTraps2'), 'missing autotest');
check('check_all: đăng ký check_traps23d.mjs sau block chicken',
  checkAll.includes('check_traps23d.mjs'), 'not registered');
check('README: ghi bẫy phòng thủ (hố gai + hàng rào điện) + số món/công thức mới',
  readme.toLowerCase().includes('hố gai') && readme.toLowerCase().includes('hàng rào điện')
  && readme.includes('153 món') && readme.includes('38 công thức'), 'README missing');
check('pins: content 153 món / 38 công thức; autotest 37 test; prompt/build [E] 40; save traps2; zombieindex 9 query',
  checkContent.includes('153') && checkAutotest.includes('length === 37') && checkPrompt.includes('40') && checkBuild.includes('40')
  && checkSave.includes("'traps2'") && checkZombieIndex.includes('9'), 'stale pin');

console.log(`\n${total - fail}/${total} checks passed`);
if (fail > 0) process.exit(1);
