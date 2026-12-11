// Zombie sim 3D check (refactor S10c): module thuần zombieSim3d.ts —
// ZombieSim3D (stepOne/tickPop/spawnInitial/spawnSiegeHorde/
// disperseSiegeHorde/spawnEscapeHorde) phải giữ y hệt hành vi cũ
// trong main3d.ts: tier AI 0–3 theo khoảng cách (0 mỗi frame, 1 mỗi
// 4 frame lệch pha, 2 mỗi 60 frame, 3 không chạy), separation
// tier 0–1 qua index (<0.8m), tick meta 1 lần/giây (dematerialize
// xa >300m, materialize bù tới NEAR_TARGET), spawn đầu quận từ meta
// (cell còn chỗ, cách người chơi ≥28m), bầy công thành/bầy cuối +
// tan bầy.
// Pure-module tests via esbuild bundle, như check_combat3d.mjs.
// Fail-on-old: FAILS on master a338801 (no zombieSim3d.ts).
// Run: node scripts/check_zombieSim3d.mjs
import { buildSyncCached as buildSync } from './check-bundle-cache.mjs';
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
const approx = (a, b) => Math.abs(a - b) < 1e-9;

const src = readFileSync('src/renderer3d/zombieSim3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');

// --- 0. Tĩnh: module thuần — không three, không DOM -------------------------
check('zombieSim3d: no three import', !/from\s+['"]three['"]/.test(src) && !src.includes("require('three')"), 'imports three');
check('zombieSim3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('zombieSim3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('zombieSim3d: exports ZombieSim3D', src.includes('export class ZombieSim3D'), 'missing export');
check('zombieSim3d: exports ZombieSimHost + ZombieStepFrame + SimZombie',
  src.includes('export interface ZombieSimHost') && src.includes('export interface ZombieStepFrame')
  && src.includes('export interface SimZombie'), 'missing types');
check('zombieSim3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('main3d: keeps one zombieSim instance + host', main3d.includes('new ZombieSim3D(zombieSimHost)') && main3d.includes('const zombieSimHost: ZombieSimHost'), 'no instance');
check('main3d: animate calls zombieSim.stepOne per zombie', main3d.includes('zombieSim.stepOne(i, zb, held ? { ...stepFrame, frozen: true } : stepFrame)'), 'no stepOne call');
check('main3d: animate ticks pop 1/s through sim (S11: debugFlags)', main3d.includes('if (aiFrameNo % 60 === 0 && !debugFlags.freezeZombies) zombieSim.tickPop();'), 'no tickPop call');
check('main3d: loadZone spawns initial through sim', main3d.includes('zombieSim.spawnInitial();'), 'no spawnInitial call');
check('main3d: bite gate stays in animate (not in sim)', main3d.includes('combat.resolveBite(zb)') && !src.includes('resolveBite'), 'bite moved or gate lost');

// --- Bundle + import ---------------------------------------------------------
let Z;
{
  const out = join(tmpdir(), 'zombiesim3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['scripts/check-zombiesim3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  zombieSim3d: bundle failed: ${e.message}`);
    process.exit(1);
  }
  Z = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
}
check('zombieSim3d: bundle exports ZombieSim3D', typeof Z.ZombieSim3D === 'function');

// --- Mock host ---------------------------------------------------------------
function fakeIndex() {
  const cells = new Map();
  return {
    cells,
    insert: (id, x, z) => cells.set(id, [x, z]),
    update: (id, x, z) => cells.set(id, [x, z]),
    remove: (id) => cells.delete(id),
    clear: () => cells.clear(),
    queryRadius: (x, z, r, out) => {
      const res = out ?? [];
      res.length = 0;
      for (const [id, [ix, iz]] of cells) {
        const dx = ix - x, dz = iz - z;
        if (dx * dx + dz * dz <= r * r) res.push(id);
      }
      return res;
    },
  };
}
const zb = (x, z, over = {}) => ({
  x, z, vx: 0, vz: 0, hp: 70, maxHp: 70, speed: 3, kind: 'walker',
  scale: 1, alive: true, hitFlash: 0, atkCd: 0, phase: 0, ...over,
});
const cell = (count, runners = 0, brutes = 0) => ({
  count, runners, brutes, target: count, lastSeenAbsMin: 0, lastRespawnAbsMin: 0,
});
const frame = (over = {}) => ({
  dt: 0.05, frameNo: 0, frozen: false, night: false, bleeding: false,
  sneaking: false, inVehicle: false, hearingMult: 1,
  world: {
    isBlocked: () => false, doorNear: () => null, doorPlanks: () => 0,
    windowPlanks: () => 0, doorPos: () => null, wallTarget: () => null,
  },
  ...over,
});
function makeWorld(over = {}) {
  const zombies = over.zombies ?? [];
  const index = fakeIndex();
  const aiCalls = [];
  const redirects = [];
  const alerts = [];
  const ai = {
    step: (i, z, dt, world, zs, zi, allowBang) => {
      aiCalls.push({ i, allowBang, night: world.night, hearingMult: world.hearingMult });
      return over.stepResult ?? { dx: 1, dz: 0, events: [], state: 'chase' };
    },
    redirectZombie: (i, z, x, z2) => { redirects.push({ i, x, z: z2 }); },
    tickHerds: () => {},
  };
  const pop = over.pop ?? null;
  const host = {
    ai: () => ai,
    index: () => index,
    zombies: () => zombies,
    pop: () => pop,
    zoneSlug: () => over.zoneSlug ?? 'hoang-cau',
    hasMap: () => over.hasMap ?? true,
    isPlaying: () => over.playing ?? true,
    isDead: () => over.dead ?? false,
    day: () => over.day ?? 3,
    nowAbsMin: () => over.nowAbsMin ?? 1000,
    difficultyMult: () => over.zMult ?? 1.0,
    player: () => over.player ?? { x: 0, z: 0 },
    hitBuilding: over.hitBuilding ?? (() => false),
    inWater: over.inWater ?? (() => false),
    roads: () => over.roads ?? [],
    noteIndexLen: (len) => { host.indexLen = len; },
    alert: (x, z, r, ignoreStorm) => { alerts.push({ x, z, r, ignoreStorm }); },
    playerMotion: () => ({ moving: true, running: false }),
  };
  const sim = new Z.ZombieSim3D(host);
  return { sim, host, zombies, index, aiCalls, redirects, alerts };
}

// --- 1. stepOne: tier gating + decay ------------------------------------------
{
  const w = makeWorld({ zombies: [zb(10, 0)] });
  const r = w.sim.stepOne(0, w.zombies[0], frame({ frozen: true }));
  check('stepOne: frozen → no ai.step, tier 0, distSq 100', w.aiCalls.length === 0 && r.tier === 0 && r.distSq === 100 && r.events.length === 0, `${w.aiCalls.length}/${r.tier}/${r.distSq}`);
  check('stepOne: frozen → stepped stays tier-based (main3d gates on frozen)', r.stepped === true, String(r.stepped));
}
{
  const w = makeWorld({ zombies: [zb(10, 0)] });
  const r = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 0 }));
  check('stepOne: tier 0 steps every frame, allowBang true', w.aiCalls.length === 1 && w.aiCalls[0].allowBang === true && r.stepped === true, `${w.aiCalls.length}`);
  check('stepOne: applies step dx/dz + velocity from step', approx(w.zombies[0].x, 11) && approx(w.zombies[0].vx, 3) && approx(w.zombies[0].vz, 0), `${w.zombies[0].x},${w.zombies[0].vx}`);
  check('stepOne: passes night/hearingMult into AiWorld', w.aiCalls[0].night === false && w.aiCalls[0].hearingMult === 1, 'world wrong');
}
{
  const w = makeWorld({ zombies: [zb(80, 0)] });
  const r1 = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 1 }));
  check('stepOne: tier 1 (80m) skips off-phase frame', w.aiCalls.length === 0 && r1.tier === 1 && r1.stepped === false, `${w.aiCalls.length}/${r1.tier}`);
  const r4 = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 4 }));
  check('stepOne: tier 1 steps on phase frame, allowBang false', w.aiCalls.length === 1 && w.aiCalls[0].allowBang === false && r4.stepped === true, `${w.aiCalls.length}`);
}
{
  const w = makeWorld({ zombies: [zb(200, 0)] });
  const r1 = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 1 }));
  check('stepOne: tier 2 (200m) skips off-phase frame', w.aiCalls.length === 0 && r1.tier === 2 && r1.stepped === false, `${w.aiCalls.length}/${r1.tier}`);
  const r60 = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 60 }));
  check('stepOne: tier 2 steps 1/s (frame 60)', w.aiCalls.length === 1 && r60.stepped === true, `${w.aiCalls.length}`);
}
{
  const w = makeWorld({ zombies: [zb(400, 0)] });
  const r = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 0 }));
  check('stepOne: tier 3 (>300m) never steps', w.aiCalls.length === 0 && r.tier === 3 && r.stepped === false, `${w.aiCalls.length}/${r.tier}`);
}
{
  const w = makeWorld({ zombies: [zb(10, 0, { hitFlash: 0.1, atkCd: 0.1 })] });
  w.sim.stepOne(0, w.zombies[0], frame({ frozen: true }));
  check('stepOne: decays hitFlash/atkCd even when frozen', approx(w.zombies[0].hitFlash, 0.05) && approx(w.zombies[0].atkCd, 0.05), `${w.zombies[0].hitFlash},${w.zombies[0].atkCd}`);
}
{
  const w = makeWorld({ zombies: [zb(10, 0)], stepResult: { dx: 0, dz: 0, events: [{ type: 'doorBroken', bIdx: 3, x: 10, z: 0 }], state: 'bangDoor' } });
  const r = w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 0 }));
  check('stepOne: returns ai events for main3d to dispatch', r.events.length === 1 && r.events[0].type === 'doorBroken', `${r.events.length}`);
}

// --- 2. stepOne: separation ----------------------------------------------------
{
  const w = makeWorld({ zombies: [zb(0, 0), zb(0.5, 0)], stepResult: { dx: 0, dz: 0, events: [], state: 'chase' } });
  w.index.insert(0, 0, 0);
  w.index.insert(1, 0.5, 0);
  w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 0 }));
  check('separation: tier 0 pushes apart (<0.8m → −0.15)', approx(w.zombies[0].x, -0.15), String(w.zombies[0].x));
}
{
  // Tier 2: hai con đứng gần nhau nhưng xa người chơi — không separation.
  const w = makeWorld({ zombies: [zb(200, 0), zb(200.5, 0)], stepResult: { dx: 0, dz: 0, events: [], state: 'chase' } });
  w.index.insert(0, 200, 0);
  w.index.insert(1, 200.5, 0);
  w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 60 }));
  check('separation: tier 2 does not separate', approx(w.zombies[0].x, 200), String(w.zombies[0].x));
}
{
  // Zombie chết trong index thì không bị đẩy vào.
  const w = makeWorld({ zombies: [zb(0, 0), zb(0.5, 0, { alive: false })], stepResult: { dx: 0, dz: 0, events: [], state: 'chase' } });
  w.index.insert(0, 0, 0);
  w.index.insert(1, 0.5, 0);
  w.sim.stepOne(0, w.zombies[0], frame({ frameNo: 0 }));
  check('separation: dead neighbour ignored', approx(w.zombies[0].x, 0), String(w.zombies[0].x));
}

// --- 3. tickPop: dematerialize / materialize ----------------------------------
{
  const pop = { meta: new Map([['hoang-cau:0,0', cell(5, 1, 0)]]), liveCap: 250, worldTarget: 900, difficulty: 'normal' };
  const far = zb(400, 0, { fromMeta: true, metaCell: 'hoang-cau:0,0' });
  const near = zb(10, 0, { fromMeta: true, metaCell: 'hoang-cau:0,0' });
  const w = makeWorld({ zombies: [far, near], pop, roads: [{ pts: [[100, 100]] }] });
  w.index.insert(0, 400, 0);
  w.index.insert(1, 10, 0);
  const totalBefore = [...pop.meta.values()].reduce((a, c) => a + c.count, 0);
  w.sim.tickPop();
  check('tickPop: far fromMeta dematerialized (>300m)', !w.zombies.includes(far) && w.zombies.includes(near), `${w.zombies.length}`);
  check('tickPop: dematerialize keeps meta total', [...pop.meta.values()].reduce((a, c) => a + c.count, 0) === totalBefore, 'meta changed');
  check('tickPop: index rebuilt without far zombie', w.index.queryRadius(400, 0, 25).length === 0 && w.index.queryRadius(10, 0, 1).length === 1 && w.host.indexLen === 1, `${w.index.queryRadius(400, 0, 25).length}/${w.host.indexLen}`);
}
{
  const pop = { meta: new Map([['hoang-cau:0,0', cell(5, 1, 0)]]), liveCap: 250, worldTarget: 900, difficulty: 'normal' };
  const w = makeWorld({ zombies: [], pop, roads: [{ pts: [[100, 100]] }] });
  w.sim.tickPop();
  check('tickPop: materializes up to cell remainder (5)', w.zombies.length === 5, String(w.zombies.length));
  check('tickPop: materialized zombies carry fromMeta + metaCell', w.zombies.every((z) => z.fromMeta === true && z.metaCell === 'hoang-cau:0,0'), 'flags wrong');
  check('tickPop: materialized zombies enter index', w.index.queryRadius(100, 100, 1).length === 5, String(w.index.queryRadius(100, 100, 1).length));
}
{
  const pop = { meta: new Map([['hoang-cau:0,0', cell(5, 1, 0)]]), liveCap: 250, worldTarget: 900, difficulty: 'normal' };
  const wNull = makeWorld({ zombies: [zb(10, 0)], pop: null });
  wNull.sim.tickPop();
  check('tickPop: no-op when pop is null', wNull.zombies.length === 1, String(wNull.zombies.length));
  const wPaused = makeWorld({ zombies: [zb(400, 0, { fromMeta: true, metaCell: 'hoang-cau:0,0' })], pop, playing: false });
  wPaused.sim.tickPop();
  check('tickPop: no-op when not playing', wPaused.zombies.length === 1, String(wPaused.zombies.length));
  const wDead = makeWorld({ zombies: [zb(400, 0, { fromMeta: true, metaCell: 'hoang-cau:0,0' })], pop, dead: true });
  wDead.sim.tickPop();
  check('tickPop: no-op when player dead', wDead.zombies.length === 1, String(wDead.zombies.length));
}
{
  // Zombie sự kiện (không fromMeta) đi xa cũng không dematerialize
  // (materialize vẫn chạy nên chỉ assert con siege còn trong mảng).
  const pop = { meta: new Map([['hoang-cau:0,0', cell(5, 1, 0)]]), liveCap: 250, worldTarget: 900, difficulty: 'normal' };
  const siegeZb = zb(400, 0, { siege: true });
  const w = makeWorld({ zombies: [siegeZb], pop, roads: [] });
  w.sim.tickPop();
  check('tickPop: siege zombie never dematerialized', w.zombies.includes(siegeZb), String(w.zombies.length));
}

// --- 4. spawnInitial ------------------------------------------------------------
{
  const pop = { meta: new Map([['hoang-cau:0,0', cell(2, 0, 0)]]), liveCap: 250, worldTarget: 900, difficulty: 'normal' };
  const roads = [{ pts: [[10, 10]] }, { pts: [[100, 100]] }];
  const w = makeWorld({ zombies: [], pop, roads });
  const n = w.sim.spawnInitial();
  check('spawnInitial: spawns up to cell count (2)', n === 2 && w.zombies.length === 2, `${n}/${w.zombies.length}`);
  check('spawnInitial: skips spots <28m from player', w.zombies.every((z) => Math.hypot(z.x, z.z) >= 28), 'too close');
  check('spawnInitial: fromMeta + metaCell set', w.zombies.every((z) => z.fromMeta === true && z.metaCell === 'hoang-cau:0,0'), 'flags wrong');
  check('spawnInitial: zombies enter index', w.index.queryRadius(100, 100, 1).length === 2, String(w.index.queryRadius(100, 100, 1).length));
}
{
  const w = makeWorld({ zombies: [], pop: null, roads: [{ pts: [[100, 100]] }] });
  check('spawnInitial: no-op when pop is null', w.sim.spawnInitial() === 0, 'spawned');
}

// --- 5. Horde spawns --------------------------------------------------------------
{
  const w = makeWorld({ zombies: [], day: 3 });
  const n = w.sim.spawnSiegeHorde();
  check('spawnSiegeHorde: spawns siegeSize(day) zombies', n === Z.siegeSize(3) && w.zombies.length === n, `${n} vs ${Z.siegeSize(3)}`);
  check('spawnSiegeHorde: all siege-flagged', w.zombies.every((z) => z.siege === true), 'flag missing');
  check('spawnSiegeHorde: alerts 200m ignoreStorm', w.alerts.length === 1 && w.alerts[0].r === 200 && w.alerts[0].ignoreStorm === true, JSON.stringify(w.alerts));
  w.sim.disperseSiegeHorde();
  check('disperseSiegeHorde: redirects every live siege zombie', w.redirects.length === n, `${w.redirects.length} vs ${n}`);
  check('disperseSiegeHorde: target 250m from player', w.redirects.every((r) => Math.abs(Math.hypot(r.x, r.z) - 250) < 1e-9), 'dist wrong');
  const before = w.redirects.length;
  w.sim.disperseSiegeHorde();
  check('disperseSiegeHorde: second call is no-op (idx cleared)', w.redirects.length === before, `${w.redirects.length} vs ${before}`);
  w.sim.clearSiegeIdx();
  check('clearSiegeIdx: exists + callable', typeof w.sim.clearSiegeIdx === 'function', 'missing');
}
{
  const w = makeWorld({ zombies: [], day: 8 });
  const n = w.sim.spawnEscapeHorde();
  check('spawnEscapeHorde: spawns escapeHordeSize(day) zombies', n === Z.escapeHordeSize(8) && w.zombies.length === n, `${n} vs ${Z.escapeHordeSize(8)}`);
  check('spawnEscapeHorde: all siege-flagged, alerts 200m', w.zombies.every((z) => z.siege === true) && w.alerts.length === 1 && w.alerts[0].r === 200, 'flag/alert wrong');
  w.sim.clearEscapeIdx();
  check('clearEscapeIdx: exists + callable', typeof w.sim.clearEscapeIdx === 'function', 'missing');
}
{
  const w = makeWorld({ zombies: [], hasMap: false });
  check('spawnSiegeHorde: no-op without map', w.sim.spawnSiegeHorde() === 0, 'spawned');
  check('spawnEscapeHorde: no-op without map', w.sim.spawnEscapeHorde() === 0, 'spawned');
  check('spawnInitial: no-op without map', w.sim.spawnInitial() === 0, 'spawned');
}

console.log(fail === 0 ? `check_zombieSim3d: ALL OK (${total} checks)` : `check_zombieSim3d: ${fail} FAILURES (${total} checks)`);
process.exit(fail === 0 ? 0 : 1);
