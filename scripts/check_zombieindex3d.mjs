// Zombie index 3D check (refactor S3): zombie sống tra theo ô spatial
// (zombieIndex, cell 25m, id = slot trong `zombies[]`) thay vì quét toàn
// mảng — emitNoise qua index phải KHỚP brute force (quét toàn mảng,
// Math.hypot) trên fixture cố định: di chuyển qua biên ô, chết, zombie
// đúng biên bán kính, và step() luồn index xuống emitNoise.
// Runtime test qua esbuild bundle (pattern check_zombie_ai3d.mjs) +
// static wiring asserts trên main3d.ts / zombieAi3d.ts.
// Fail-on-old: FAILS on master 05b877f (no zombieIndex in main3d).
// Run: node scripts/check_zombieindex3d.mjs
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

const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const simSrc = readFileSync('src/renderer3d/zombieSim3d.ts', 'utf8'); // S10c: spawn/pop inserts live here
const dbgSrc = readFileSync('src/renderer3d/debug3d.ts', 'utf8'); // S11: debug spawn insert sống ở đây
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotest spawn inserts sống ở đây
const worldSimSrc = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8'); // S10d: callback NPC bắn sống ở đây
const aiSrc = readFileSync('src/renderer3d/zombieAi3d.ts', 'utf8');
const count = (src, sub) => src.split(sub).length - 1;

// --- 0. Tĩnh: wiring index trong main3d + zombieAi3d -----------------------
check('zombieindex: main3d import spatial3d', main3d.includes("from './spatial3d'"));
check('zombieindex: zombieIndex = createSpatialIndex(25)', main3d.includes('const zombieIndex: SpatialIndex = createSpatialIndex(25)'));
check('zombieindex: insert lúc spawn (S10c: main3d + sim, S11: + debug + autotest)', count(main3d, 'zombieIndex.insert(') + count(simSrc, 'h.index().insert(') + count(dbgSrc, 'zombieIndex.insert(') + count(autoSrc, 'zombieIndex.insert(') >= 12, String(count(main3d, 'zombieIndex.insert(') + count(simSrc, 'h.index().insert(') + count(dbgSrc, 'zombieIndex.insert(') + count(autoSrc, 'zombieIndex.insert(')));
check('zombieindex: clear khi mảng bị xóa', count(main3d, 'zombieIndex.clear()') >= 2, String(count(main3d, 'zombieIndex.clear()')));
check('zombieindex: update khi di chuyển', main3d.includes('zombieIndex.update(i, zb.x, zb.z)'));
check('zombieindex: remove khi chết', main3d.includes('zombieIndex.remove(i)'));
check('zombieindex: 12 queryRadius (nearest/lửa/bẫy phòng thủ/NPC/radio/separation/cứu viện/người sống sót/phơi khô/panic) (S10c: main3d + sim, S10d: + worldSim, reputation: + rescue, survivor: + density, traps2: + pit/fence, đợt 15: + panic close/mid/near)', count(main3d, 'zombieIndex.queryRadius(') + count(simSrc, 'h.index().queryRadius(') + count(worldSimSrc, 'zombieIndex.queryRadius(') === 12, String(count(main3d, 'zombieIndex.queryRadius(') + count(simSrc, 'h.index().queryRadius(') + count(worldSimSrc, 'zombieIndex.queryRadius(')));
check('zombieindex: alertZombies truyền index cho emitNoise', main3d.includes('zombieAi.emitNoise(x, z, r, zombies, { zombieIndex })'));
check('zombieindex: step() nhận index (S10c: sim luồn index)', simSrc.includes('}, h.zombies(), h.index(), tier === 0);'));
check('zombieindex: rebuild khi mảng co do splice', main3d.includes('zombies.length < zombieIndexLen'));
check('zombieindex: lửa không còn quét toàn mảng', !main3d.includes('for (const zb of zombies) if (zb.alive && Math.hypot(zb.x - f.x'));
check('zombieindex: radio không còn reduce toàn mảng', !main3d.includes('zombies.reduce((n, z) => n + (z.alive'));
check('zombieindex: emitNoise nhận zombieIndex trong opts', aiSrc.includes('zombieIndex?: SpatialIndex | null'));
check('zombieindex: emitNoise queryRadius khi có index', aiSrc.includes('opts.zombieIndex.queryRadius(x, z, radius)') || aiSrc.includes('opts?.zombieIndex'));
check('zombieindex: step luồn index xuống emitNoise đập cửa', aiSrc.includes('ZAI.bangNoise, zombies, { herdPull: false, zombieIndex }'));
check('zombieindex: step luồn index xuống emitNoise vỡ kính', aiSrc.includes('ZAI.windowSmashNoise, zombies, { herdPull: false, zombieIndex }'));

// --- Bundle + import ---------------------------------------------------------
let m;
{
  const out = join(tmpdir(), 'check-zombieindex3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['scripts/check-zombieindex3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  zombieindex: bundle failed: ${e.message}`);
    process.exit(1);
  }
  m = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('zombieindex: bundle exports ZombieAi3D + createSpatialIndex', typeof m.ZombieAi3D === 'function' && typeof m.createSpatialIndex === 'function');
const { ZombieAi3D, createSpatialIndex } = m;

/** World stub: mặt đất trống, người chơi đứng yên ngoài tầm nhìn (như check_zombie_ai3d). */
const baseWorld = (over = {}) => ({
  playerX: 1000, playerZ: 1000, night: false, bleeding: false,
  playerMoving: false, playerRunning: false, playerInVehicle: false,
  isBlocked: () => false,
  doorNear: () => null,
  doorPlanks: () => 0,
  windowPlanks: () => 0,
  doorPos: () => null,
  wallTarget: () => null,
  ...over,
});
const mkZ = (x, z, alive = true, kind = 'walker') => ({ x, z, vx: 0, vz: 0, speed: 3.0, kind, alive });
const cloneZs = (zs) => zs.map((z) => ({ ...z }));
/** Chạy emitNoise trên 2 AI giống hệt nhau (1 có index, 1 quét tay) rồi
 *  so sánh số con bị đánh động + state từng con (aiStateOf).
 *  hooks.afterBuild(idx, zsIdx, zsBrute) chạy SAU khi index đã build
 *  từ vị trí gốc — dùng để mô phỏng di chuyển/chết rồi đồng bộ index,
 *  áp cùng thay đổi lên cả 2 mảng để 2 đường chạy trên cùng dữ liệu. */
const runBoth = (zs, x, z, radius, hooks = {}) => {
  const aiIdx = new ZombieAi3D();
  const aiBrute = new ZombieAi3D();
  const zsIdx = cloneZs(zs);
  const zsBrute = cloneZs(zs);
  const idx = createSpatialIndex(25);
  zsIdx.forEach((zb, i) => { if (zb.alive) idx.insert(i, zb.x, zb.z); });
  if (hooks.afterBuild) hooks.afterBuild(idx, zsIdx, zsBrute);
  const nIdx = aiIdx.emitNoise(x, z, radius, zsIdx, { zombieIndex: idx });
  const nBrute = aiBrute.emitNoise(x, z, radius, zsBrute);
  const statesIdx = zsIdx.map((_, i) => aiIdx.aiStateOf(i));
  const statesBrute = zsBrute.map((_, i) => aiBrute.aiStateOf(i));
  return { nIdx, nBrute, statesIdx, statesBrute };
};

// --- 1. Fixture cố định: trong / ngoài / đúng biên / chết / âm / biên ô --
const fixture = [
  mkZ(10, 0),    // 0: trong 60m
  mkZ(30, 0),    // 1: trong 60m
  mkZ(59, 0),    // 2: trong 60m, sát biên
  mkZ(60, 0),    // 3: ĐÚNG biên 60m — emitNoise loại (>= radius)
  mkZ(61, 0),    // 4: ngoài 60m
  mkZ(-40, 0),   // 5: trong 60m, tọa độ âm (ô khác)
  mkZ(24, 24),   // 6: trong 60m (~33.9m), sát biên ô x=25
  mkZ(26, 0),    // 7: trong 60m, ô kề
  mkZ(200, 0),   // 8: xa ngoài tầm
  mkZ(15, 0, false), // 9: CHẾT trong tầm — không được đánh động
  mkZ(0, 55),    // 10: trong 60m
  mkZ(100, 100), // 11: xa ngoài tầm
];
{
  const { nIdx, nBrute, statesIdx, statesBrute } = runBoth(fixture, 0, 0, 60);
  check('zombieindex: emitNoise qua index = brute force (số con)', nIdx === nBrute && nIdx === 7, `index=${nIdx} brute=${nBrute} (mong đợi 7)`);
  check('zombieindex: emitNoise qua index = brute force (state từng con)', statesIdx.every((s, i) => s === statesBrute[i]), `index=${statesIdx} brute=${statesBrute}`);
  check('zombieindex: zombie đúng biên 60m không bị đánh động (cả 2 đường)', statesIdx[3] === statesBrute[3] && statesIdx[3] !== 'investigate', `index=${statesIdx[3]} brute=${statesBrute[3]}`);
  check('zombieindex: zombie chết không bị đánh động (cả 2 đường)', statesIdx[9] === statesBrute[9] && statesIdx[9] !== 'investigate', `index=${statesIdx[9]} brute=${statesBrute[9]}`);
  check('zombieindex: zombie trong tầm chuyển sang điều tra (qua index)', statesIdx[0] === 'investigate' && statesIdx[6] === 'investigate' && statesIdx[10] === 'investigate', statesIdx.join(','));
}

// --- 2. Di chuyển qua biên ô: update index rồi query lại ------------------
{
  // Con 8 từ (200,0) dời tới (20,0): vào trong 60m. Index build từ vị
  // trí GỐC rồi mới update — đúng thứ tự game chạy (spawn → di chuyển).
  const move8 = (idx, zsIdx, zsBrute) => {
    zsIdx[8].x = 20;
    zsBrute[8].x = 20;
    idx.update(8, 20, 0);
  };
  const { nIdx, nBrute, statesIdx, statesBrute } = runBoth(fixture, 0, 0, 60, { afterBuild: move8 });
  check('zombieindex: sau di chuyển qua biên ô, index = brute force', nIdx === nBrute && nIdx === 8, `index=${nIdx} brute=${nBrute} (mong đợi 8)`);
  check('zombieindex: zombie vừa dời vào tầm bị đánh động (qua index)', statesIdx[8] === 'investigate', statesIdx[8]);
  // Tiếng ở điểm cũ (200,0) bán kính 10m: không con nào nghe (cả 2 đường).
  const { nIdx: nOld, nBrute: nOldB } = runBoth(fixture, 200, 0, 10, { afterBuild: move8 });
  check('zombieindex: điểm cũ sau khi dời không còn zombie nghe', nOld === 0 && nOldB === 0, `index=${nOld} brute=${nOldB}`);
}

// --- 3. Chết: remove khỏi index rồi query lại ------------------------------
{
  // Con 1 (30,0) chết sau khi đã vào index.
  const kill1 = (idx, zsIdx, zsBrute) => {
    zsIdx[1].alive = false;
    zsBrute[1].alive = false;
    idx.remove(1);
  };
  const { nIdx, nBrute, statesIdx, statesBrute } = runBoth(fixture, 0, 0, 60, { afterBuild: kill1 });
  check('zombieindex: sau khi chết + remove, index = brute force', nIdx === nBrute && nIdx === 6, `index=${nIdx} brute=${nBrute} (mong đợi 6)`);
  check('zombieindex: zombie vừa chết giữ nguyên state (không investigate)', statesIdx[1] === statesBrute[1] && statesIdx[1] !== 'investigate', `index=${statesIdx[1]} brute=${statesBrute[1]}`);
}

// --- 4. step() luồn index xuống emitNoise (không throw, trả kết quả) -------
{
  const ai = new ZombieAi3D();
  const zs = [mkZ(0, 0), mkZ(100, 0)];
  const idx = createSpatialIndex(25);
  zs.forEach((zb, i) => idx.insert(i, zb.x, zb.z));
  let r;
  try {
    r = ai.step(0, zs[0], 0.1, baseWorld(), zs, idx);
  } catch (e) {
    r = null;
  }
  check('zombieindex: step(i, z, dt, world, zombies, index) chạy được', !!r && typeof r.dx === 'number' && typeof r.state === 'string', r ? JSON.stringify(r) : 'throw');
}

console.log(`\nzombieindex3d: ${total - fail} checks, ${fail} failures`);
process.exit(fail ? 1 : 0);
