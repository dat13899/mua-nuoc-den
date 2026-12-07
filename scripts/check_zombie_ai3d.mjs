// check_zombie_ai3d.mjs — AI zombie 3D: nghe, điều tra, đập cửa/cửa
// sổ, bầy di cư, ngửi máu (src/renderer3d/zombieAi3d.ts, pure logic).
// Runtime test qua esbuild bundle (pattern của check_map_zombies.mjs)
// + static wiring asserts trên main3d.ts / interior3d.ts / save.
// Số liệu đối chiếu 2D: NOISE_RADIUS gunshot 60, nghe đi 8 / chạy 20,
// ngửi máu 5/12m, mất dấu 3s, ngó 2.5s, bầy 0.5 m/s đổi đích 60–120s,
// ván 30 HP / cửa 100 HP / 1 cú walker 10 dmg.
// Fail-on-old: FAILS on master 9f6dd75 (không có zombieAi3d.ts).
// Run: node scripts/check_zombie_ai3d.mjs
import { buildSync } from 'esbuild';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

let failures = 0;
let checks = 0;
const fail = (msg) => { failures++; console.log(`FAIL: ${msg}`); };
const ok = () => { checks++; };
const assert = (cond, msg) => { if (cond) ok(); else fail(msg); };
const count = (src, sub) => src.split(sub).length - 1;

const out = join(tmpdir(), 'check-zombie-ai3d-bundle.mjs');
try {
  buildSync({ entryPoints: ['scripts/check-zombie-ai3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
} catch (e) {
  console.log(`FAIL: esbuild bundle failed: ${e.message}`);
  process.exit(1);
}
const m = await import(pathToFileURL(out).href);
if (typeof m.ZombieAi3D !== 'function' || !m.ZAI) {
  console.log('FAIL: ZombieAi3D/ZAI missing from src/renderer3d/zombieAi3d.ts (AI zombie 3D not implemented)');
  process.exit(1);
}
const { ZombieAi3D, ZAI } = m;

// --- helpers ---------------------------------------------------------------
const mkZombie = (x, z, kind = 'walker') => ({
  x, z, vx: 0, vz: 0,
  speed: kind === 'brute' ? 2.5 : kind === 'runner' ? 5.2 : 3.0,
  kind, alive: true,
});
/** World stub: mặt đất trống, người chơi đứng yên ngoài tầm nhìn. */
const baseWorld = (over = {}) => ({
  playerX: 1000, playerZ: 1000, night: false, bleeding: false,
  playerMoving: false, playerRunning: false, playerInVehicle: false,
  isBlocked: () => false,
  doorNear: () => null,
  doorPlanks: () => 0,
  doorPos: () => null,
  wallTarget: () => null,
  ...over,
});
/** Chạy step nhiều frame, gom events. */
const runSteps = (ai, zombies, world, seconds, dt = 0.1) => {
  const events = [];
  const n = Math.round(seconds / dt);
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < zombies.length; i++) {
      if (!zombies[i].alive) continue;
      const r = ai.step(i, zombies[i], dt, world, zombies);
      zombies[i].x += r.dx;
      zombies[i].z += r.dz;
      events.push(...r.events);
    }
  }
  return events;
};

// --- 1) bán kính nghe: súng lục 48m, shotgun 72m, bảng 2D -------------
assert(m.NOISE_RADIUS_3D.gunshot === 60, `noise: gunshot 60m (2D) (got ${m.NOISE_RADIUS_3D.gunshot})`);
assert(m.NOISE_RADIUS_3D.alarm === 100, `noise: alarm 100m (2D) (got ${m.NOISE_RADIUS_3D.alarm})`);
assert(m.NOISE_RADIUS_3D.car === 25, `noise: car 25m (2D) (got ${m.NOISE_RADIUS_3D.car})`);
{
  const ai = new ZombieAi3D();
  const near = mkZombie(50, 0); // trong 60m
  const far = mkZombie(80, 0); // ngoài 60m
  const zombies = [near, far];
  ai.step(0, near, 0.1, baseWorld(), zombies);
  ai.step(1, far, 0.1, baseWorld(), zombies);
  const n = ai.emitNoise(0, 0, 60, zombies);
  assert(n === 1, `noise: gunshot 60m đánh động đúng 1 con trong tầm (got ${n})`);
  assert(ai.aiStateOf(0) === 'investigate', 'noise: zombie trong tầm chuyển sang điều tra');
  assert(ai.aiStateOf(1) === 'wander', 'noise: zombie ngoài tầm vẫn lang thang');
}

// --- 2) điều tra: đi tới điểm phát tiếng, tới nơi ngó 2.5s rồi đi tiếp --
{
  const ai = new ZombieAi3D();
  const zb = mkZombie(0, 0);
  const zombies = [zb];
  ai.emitNoise(20, 0, 60, zombies);
  runSteps(ai, zombies, baseWorld(), 6);
  assert(zb.x > 10, `investigate: zombie đi về phía tiếng động (x=${zb.x.toFixed(1)}, cần > 10 sau 6s)`);
  // đi tiếp tới nơi: 20m ở 2.4 m/s ≈ 8.3s + ngó 2.5s
  runSteps(ai, zombies, baseWorld(), 6);
  assert(Math.abs(zb.x - 20) < 3, `investigate: zombie tới điểm phát tiếng (x=${zb.x.toFixed(1)}, cần ~20)`);
  assert(ai.aiStateOf(0) === 'wander', `investigate: ngó xong 2.5s thì lang thang tiếp (got ${ai.aiStateOf(0)})`);
}

// --- 3) đập cửa: ván 30 HP → cửa 100 HP → vỡ, brute nhanh hơn ---------
{
  // Tường ở x=5 (cửa bIdx 7 tại (5,0)); người chơi trong nhà (10,0).
  const doorPos = { x: 5, z: 0 };
  const world = baseWorld({
    playerX: 10, playerZ: 0,
    isBlocked: (x) => x > 5,
    doorNear: (x, z) => (Math.hypot(x - 5, z) < 2.2 ? { bIdx: 7, dist: Math.hypot(x - 5, z) } : null),
    doorPos: () => doorPos,
  });
  const ai = new ZombieAi3D();
  ai.setDoorPlanks(7, 1); // 1 ván chắn cửa
  const zb = mkZombie(0, 0);
  const zombies = [zb];
  const events = runSteps(ai, zombies, world, 20);
  const planks = events.filter((e) => e.type === 'plankBroken');
  const doors = events.filter((e) => e.type === 'doorBroken');
  assert(planks.length === 1, `bang: 1 ván vỡ sau 3 cú walker (got ${planks.length})`);
  assert(doors.length === 1, `bang: cửa vỡ sau 10 cú walker vào cửa 100 HP (got ${doors.length})`);
  assert(ai.isDoorBroken(7), 'bang: cửa bIdx 7 đã vỡ');
  assert(zb.x <= 5.01, `bang: zombie không xuyên tường khi đập (x=${zb.x.toFixed(2)})`);
  // Sau khi cửa vỡ, zombie tràn vào được.
  runSteps(ai, zombies, { ...world, isBlocked: () => false }, 2);
  assert(zb.x > 5, `bang: cửa vỡ xong zombie đi qua được (x=${zb.x.toFixed(2)})`);
}
{
  // Brute 20 dmg/cú: cửa không ván vỡ sau 5 cú ≈ 5.5s.
  const world = baseWorld({
    playerX: 10, playerZ: 0,
    isBlocked: (x) => x > 5,
    doorNear: (x, z) => (Math.hypot(x - 5, z) < 2.2 ? { bIdx: 3, dist: 1 } : null),
    doorPos: () => ({ x: 5, z: 0 }),
  });
  const ai = new ZombieAi3D();
  const zb = mkZombie(0, 0, 'brute');
  const events = runSteps(ai, [zb], world, 8);
  assert(events.some((e) => e.type === 'doorBroken'), 'bang: brute 20 dmg/cú vỡ cửa trong ~5.5s');
  // Walker cùng thời gian chưa vỡ xong cửa 100 HP (10 cú × 1.1s + đi tới).
  const ai2 = new ZombieAi3D();
  const zb2 = mkZombie(0, 0, 'walker');
  const ev2 = runSteps(ai2, [zb2], world, 8);
  assert(!ev2.some((e) => e.type === 'doorBroken'), 'bang: walker chưa vỡ cửa trong 8s (cần ~11s đập + đi tới)');
}

// --- 4) đập cửa sổ: 3 cú vỡ kính → tìm cửa -------------------------------
{
  const world = baseWorld({
    playerX: 10, playerZ: 0,
    isBlocked: (x) => x > 5,
    doorNear: () => null, // không đứng sát cửa
    doorPos: () => ({ x: 5, z: 8 }),
    wallTarget: (x) => (x > 4 ? { bIdx: 9 } : null),
  });
  const ai = new ZombieAi3D();
  const zb = mkZombie(0, 0);
  const events = runSteps(ai, [zb], world, 8);
  assert(events.some((e) => e.type === 'windowSmashed'), 'window: 3 cú đập vỡ kính trong ~3.3s');
  // Vỡ kính xong zombie đi tìm cửa (5,8): men theo tường lên phía +z.
  assert(zb.z > 1, `window: vỡ kính xong zombie tìm cửa (z=${zb.z.toFixed(1)}, cần > 1 sau 8s)`);
}

// --- 5) bầy di cư: tâm bầy trôi 0.5 m/s, zombie lang thang tụ về bầy ----
{
  const ai = new ZombieAi3D();
  // slot 0 neo bầy 0 ở gốc; slot 6 cùng bầy 0 (6 % 6 = 0) ở xa (100,0).
  const anchor = mkZombie(0, 0);
  const zb = mkZombie(100, 0);
  const zombies = [anchor, mkZombie(500, 500), mkZombie(500, 500), mkZombie(500, 500), mkZombie(500, 500), mkZombie(500, 500), zb];
  ai.step(0, anchor, 0.1, baseWorld(), zombies); // neo tâm bầy 0 ở (0,0)
  ai.step(6, zb, 0.1, baseWorld(), zombies);
  runSteps(ai, zombies, baseWorld(), 15);
  assert(zb.x < 85, `herd: zombie lang thang trôi về phía tâm bầy (x=${zb.x.toFixed(1)}, cần < 85 sau 15s)`);
  const before = ai.herdTarget(0);
  for (let t = 0; t < 130; t++) ai.tickHerds(0.5); // ~65s game
  const after = ai.herdTarget(0);
  assert(before && after && Math.hypot(after.x - before.x, after.z - before.z) > 1,
    'herd: đích di cư đổi sau 60–120s (bầy không đứng yên một chỗ)');
}

// --- 6) ngửi máu ban đêm: xuyên tường, 12m khi chảy máu -----------------
{
  const ai = new ZombieAi3D();
  const zb = mkZombie(0, 0); // slot 0 mặt hướng +x; người chơi ở -x (sau lưng)
  const zombies = [zb];
  const world = baseWorld({ playerX: -10, playerZ: 0, night: true, bleeding: true, isBlocked: (x) => x < -5 });
  const r = ai.step(0, zb, 0.1, world, zombies);
  assert(ai.aiStateOf(0) === 'investigate', `smell: chảy máu ban đêm 10m → điều tra dù sau lưng/tường (got ${ai.aiStateOf(0)})`);
  assert(r.dx < 0, 'smell: zombie đi về phía người chơi chảy máu');
  // Không chảy máu, ban đêm, sau lưng 10m: không ngửi (5m), không thấy.
  const ai2 = new ZombieAi3D();
  const zb2 = mkZombie(0, 0);
  ai2.step(0, zb2, 0.1, baseWorld({ playerX: -10, playerZ: 0, night: true, bleeding: false }), [zb2]);
  assert(ai2.aiStateOf(0) === 'wander', 'smell: không chảy máu thì 10m sau lưng không phát hiện');
}

// --- 7) nón nhìn: sau lưng 10m không thấy, trước mặt 10m thấy ----------
{
  const ai = new ZombieAi3D();
  const zb = mkZombie(0, 0); // mặt +x
  ai.step(0, zb, 0.1, baseWorld({ playerX: -10, playerZ: 0 }), [zb]);
  assert(ai.aiStateOf(0) === 'wander', 'sight: người chơi sau lưng 10m không bị thấy (nón 120°)');
  const ai2 = new ZombieAi3D();
  const zb2 = mkZombie(0, 0);
  ai2.step(0, zb2, 0.1, baseWorld({ playerX: 10, playerZ: 0 }), [zb2]);
  assert(ai2.aiStateOf(0) === 'chase', `sight: người chơi trước mặt 10m ban ngày → đuổi (got ${ai2.aiStateOf(0)})`);
  // Nghe bước chân: chạy 15m (trong 20m) → điều tra dù sau lưng.
  const ai3 = new ZombieAi3D();
  const zb3 = mkZombie(0, 0);
  ai3.step(0, zb3, 0.1, baseWorld({ playerX: -15, playerZ: 0, playerMoving: true, playerRunning: true }), [zb3]);
  assert(ai3.aiStateOf(0) === 'investigate', `hear: chạy 15m sau lưng → nghe thấy, điều tra (got ${ai3.aiStateOf(0)})`);
}

// --- 8) save/load cửa: serialize/loadDoors giữ ván + cửa vỡ --------------
{
  const ai = new ZombieAi3D();
  ai.setDoorPlanks(5, 2);
  ai.loadDoors([[9, 0, 0, 0]]); // cửa 9 đã vỡ (doorHp 0)
  assert(ai.isDoorBroken(9), 'save: loadDoors khôi phục cửa vỡ');
  const ai2 = new ZombieAi3D();
  ai2.loadDoors(ai.serializeDoors());
  assert(ai2.isDoorBroken(9), 'save: serialize → load giữ cửa vỡ');
}

// --- 9) static wiring: main3d móc AI, cửa vỡ lưu/load ---------------------
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
assert(main3d.includes("from './zombieAi3d'"), 'wiring: main3d import zombieAi3d');
assert(main3d.includes('zombieAi.step(') || main3d.includes('zombieAi.step'), 'wiring: animate() gọi zombieAi.step cho từng zombie');
assert(main3d.includes('zombieAi.emitNoise'), 'wiring: tiếng động đi qua zombieAi.emitNoise');
assert(main3d.includes('brokenDoors'), 'wiring: main3d có brokenDoors (cửa vỡ lưu/load)');
assert(main3d.includes('doorBroken'), 'wiring: main3d xử lý event doorBroken (toast + mở cửa)');
assert(count(main3d, 'alertZombies') >= 1, 'wiring: alertZombies còn tồn tại (NPC/world callback)');
const interior3d = readFileSync('src/renderer3d/interior3d.ts', 'utf8');
assert(interior3d.includes('brokenDoors'), 'wiring: Interior3DManager có brokenDoors (cửa vỡ = lối đi mở)');

console.log(`\ncheck_zombie_ai3d: ${checks} OK, ${failures} failed`);
process.exit(failures ? 1 : 0);
