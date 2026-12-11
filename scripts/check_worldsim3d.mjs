// World sim 3D check (refactor S10d): module thuần worldSim3d.ts —
// WorldSim (tickFarmDays/tickTrapDays/checkTrapOnApproach/
// tickRainBarrelsHere/tickFrame/tickDogs/reset) phải giữ y hệt hành
// vi cũ trong main3d.ts: luống lớn theo ngày, bẫy roll theo ngày +
// khi tới gần, thùng hứng mưa theo giờ game, tick frame NPC/thú/
// trực thăng + trực thăng kéo zombie + co-op, chó đi theo/sủa/chết,
// trickle thú mỗi 30s. Sim struct sống trong sim3d.ts (main3d giữ
// 1 struct làm nguồn sự thật duy nhất).
// Pure-module tests via esbuild bundle, như check_zombieSim3d.mjs.
// Fail-on-old: FAILS on master 99306b2 (no worldSim3d.ts / sim3d.ts).
// Run: node scripts/check_worldsim3d.mjs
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

const src = readFileSync('src/renderer3d/worldSim3d.ts', 'utf8');
const simSrc = readFileSync('src/renderer3d/sim3d.ts', 'utf8');
const main3d = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const autoSrc = readFileSync('src/renderer3d/autotest3d.ts', 'utf8'); // S11: autotest dog loop sống ở đây

// --- 0. Tĩnh: module thuần — không three, không DOM -------------------------
check('worldSim3d: no three import', !/from\s+['"]three['"]/.test(src) && !src.includes("require('three')"), 'imports three');
check('worldSim3d: no document usage', !/\bdocument\./.test(src), 'touches document');
check('worldSim3d: no window usage', !/\bwindow\./.test(src), 'touches window');
check('worldSim3d: exports WorldSim + WorldSimHost', src.includes('export class WorldSim') && src.includes('export interface WorldSimHost'), 'missing export');
check('worldSim3d: no main3d import', !src.includes("from './main3d'"), 'imports main3d');
check('sim3d: no three import', !/from\s+['"]three['"]/.test(simSrc), 'imports three');
check('sim3d: no document/window usage', !/\bdocument\./.test(simSrc) && !/\bwindow\./.test(simSrc), 'touches DOM');
check('sim3d: exports Sim interface', simSrc.includes('export interface Sim'), 'missing Sim');
check('sim3d: no main3d import', !simSrc.includes("from './main3d'"), 'imports main3d');

// --- 1. Tĩnh: main3d nối dây vào WorldSim / Sim -----------------------------
check('main3d: holds one Sim struct', main3d.includes('const sim: Sim = {'), 'no sim struct');
check('main3d: constructs WorldSim from sim + host', main3d.includes('new WorldSim(sim, worldSimHost)'), 'no WorldSim instance');
check('main3d: animate calls worldSim.tickFarmDays', main3d.includes('worldSim.tickFarmDays();'), 'no tickFarmDays call');
check('main3d: animate calls worldSim.tickTrapDays', main3d.includes('worldSim.tickTrapDays();'), 'no tickTrapDays call');
check('main3d: animate calls worldSim.tickRainBarrelsHere', main3d.includes('worldSim.tickRainBarrelsHere();'), 'no tickRainBarrelsHere call');
check('main3d: animate checks trap on approach through sim', main3d.includes('worldSim.checkTrapOnApproach(nearT)'), 'no checkTrapOnApproach call');
check('main3d: animate calls worldSim.tickFrame', main3d.includes('worldSim.tickFrame(dt, elapsed);'), 'no tickFrame call');
check('main3d: animate calls worldSim.tickDogs', main3d.includes('worldSim.tickDogs(dt, elapsed);'), 'no tickDogs call');
check('main3d: debugSetTime advances through sim', main3d.includes('worldSim.tickFarmDays();') && main3d.includes('worldSim.tickTrapDays();'), 'debug ticks missing');
check('main3d: new run resets world sim', main3d.includes('worldSim.reset();'), 'no reset call');
check('main3d: forage host delegates trap approach to sim', main3d.includes('checkOnApproach: (t) => worldSim.checkTrapOnApproach(t)'), 'host not delegated');
check('autotest: autotest dog ticks through sim (S11: Autotest3D gọi worldSim qua host)', autoSrc.includes('this.h.worldSim.tickDogs(0.05, i * 0.05);'), 'autotest not delegated');
check('main3d: old tick fns gone', !main3d.includes('function tickFarmDays') && !main3d.includes('function tickTrapDays')
  && !main3d.includes('function checkTrapOnApproach') && !main3d.includes('function trickleAnimals')
  && !main3d.includes('function tickRainBarrelsHere') && !main3d.includes('function tickDogs'), 'old fn left');
check('main3d: old tick accumulators gone', !main3d.includes('let animalTrickleT') && !main3d.includes('let heliPullAcc') && !main3d.includes('let heliWasActive'), 'old let left');
check('main3d: no direct worldMgr.update call left', !main3d.includes('worldMgr.update('), 'direct update left');

// --- Bundle + import ---------------------------------------------------------
let W;
let newDog3D;
{
  const out = join(tmpdir(), 'worldsim3d-bundle.mjs');
  try {
    buildSync({ entryPoints: ['scripts/check-worldsim3d-entry.ts'], bundle: true, format: 'esm', outfile: out, logLevel: 'silent' });
  } catch (e) {
    console.log(`FAIL  worldSim3d: bundle failed: ${e.message}`);
    process.exit(1);
  }
  const mod = await import(pathToFileURL(out).href + `?v=${Date.now()}`);
  W = mod.WorldSim;
  newDog3D = mod.newDog3D;
}

// --- 2. Mock Sim + host ------------------------------------------------------
function makeWorld(over = {}) {
  const toasts = [];
  const calls = {
    refreshPlotMeshes: 0, refreshTrapVisuals: 0, refreshBarrelVisuals: 0,
    refreshAnimalVisuals: 0, refreshTraderVisual: 0, removeDogMesh: [],
    playBark: 0, playHurt: 0, syncDogMesh: 0, syncHud: 0, saveGame: 0,
    closeAllModals: 0, spawnTracer: 0, alerts: [], damages: [],
    worldMgrUpdate: [], spawnAnimal: [], coopTick: [],
  };
  const sim = {
    state: { day: 1, gameMinutes: 540, zoneSlug: 'hoang-cau', currentBuilding: -1, hp: 100, kills: 0 },
    player: { x: 0, z: 0, yaw: 0 },
    playerFloor: 0,
    currentMap: { landuse: [] },
    farmPlots: [], farmLastDay: 1, farmVersion: 0,
    forageTraps: [], trapLastDay: 1, trapVersion: 0,
    rainBarrels: [], barrelLastAbsMin: 0, barrelVersion: 0,
    dogs: [], dogVersion: 0, activeDog: null,
    zombies: [],
    zombieIndex: { queryRadius: () => [] },
    zombieSim: {},
    combat: { alert: (x, z, r) => calls.alerts.push([x, z, r]), damage: (z, dmg) => calls.damages.push(z) },
    inv: { add: () => true },
    fxMgr: { raining: false },
    radio: { heliLingerUntilAbsMin: 0 },
    interiorMgr: { getStairwell: () => null },
    worldMgr: {
      animals: [], heliActive: false,
      update: (...a) => calls.worldMgrUpdate.push(a),
      spawnAnimal: (...a) => calls.spawnAnimal.push(a),
    },
    coopMgr: { tick: (...a) => calls.coopTick.push(a) },
    noiseEvents: [],
    clearNoiseEvents() { sim.noiseEvents = []; },
    ...over,
  };
  const host = {
    showToast: (m) => toasts.push(m),
    refreshPlotMeshes: () => calls.refreshPlotMeshes++,
    refreshTrapVisuals: () => calls.refreshTrapVisuals++,
    refreshBarrelVisuals: () => calls.refreshBarrelVisuals++,
    refreshAnimalVisuals: () => calls.refreshAnimalVisuals++,
    refreshTraderVisual: () => calls.refreshTraderVisual++,
    removeDogMesh: (id) => calls.removeDogMesh.push(id),
    playBark: () => calls.playBark++,
    playHurt: () => calls.playHurt++,
    syncDogMesh: () => calls.syncDogMesh++,
    syncHud: () => calls.syncHud++,
    saveGame: () => calls.saveGame++,
    closeAllModals: () => calls.closeAllModals++,
    spawnTracer: () => calls.spawnTracer++,
    survivalLevel: () => 1,
    trapSite: () => ({ siteBonus: 0, animalBonus: 0 }),
    animalSpawnOk: () => true,
    hitBuilding: () => false,
    inWater: () => false,
    itemName: (id) => id,
  };
  return { sim, host, toasts, calls, ws: new W(sim, host) };
}

// --- 3. Farm: tickFarmDays ----------------------------------------------------
{
  const { sim, host, toasts, calls, ws } = makeWorld();
  const plot = { x: 0.5, z: 0.5, crop: 'cabbage', progress: 0.9, water: 100, dryDays: 0, dead: false, zone: 'hoang-cau' };
  sim.farmPlots = [plot];
  ws.tickFarmDays();
  check('farm: no-op when day unchanged', plot.progress === 0.9 && sim.farmVersion === 0 && toasts.length === 0, `progress ${plot.progress}`);
  sim.state.day = 2;
  ws.tickFarmDays();
  check('farm: advances + ripens watered cabbage in 1 day', plot.progress === 1 && sim.farmLastDay === 2, `progress ${plot.progress}`);
  check('farm: ripe toast + mesh refresh + version', toasts.some((t) => t.includes('đã chín')) && calls.refreshPlotMeshes === 1 && sim.farmVersion === 1, toasts.join('|'));
  const w2 = makeWorld();
  w2.sim.currentMap = null;
  w2.sim.state.day = 5;
  w2.ws.tickFarmDays();
  check('farm: no-op without map', w2.sim.farmLastDay === 1 && w2.sim.farmVersion === 0, 'advanced without map');
}

// --- 4. Trap: tickTrapDays + checkTrapOnApproach ------------------------------
const trap = () => ({ id: 1, x: 0, z: 0, kind: 'snare', bait: 'worm', placedDay: 1, lastCheckDay: 1, caught: null, zone: 'hoang-cau' });
{
  const { sim, toasts, calls, ws } = makeWorld();
  const t = trap();
  sim.forageTraps = [t];
  ws.tickTrapDays();
  check('trap: no-op when day unchanged', t.caught === null && t.lastCheckDay === 1 && sim.trapVersion === 0, 'rolled early');
  sim.state.day = 2;
  const origRandom = Math.random;
  Math.random = () => 0; // always catches (chance >= 0.25 + worm 0.15)
  ws.tickTrapDays();
  Math.random = origRandom;
  check('trap: daily roll catches baited trap', t.caught !== null && t.lastCheckDay === 2, `caught ${t.caught}`);
  check('trap: catch toast + visuals + version', toasts.some((x) => x.includes('đã dính')) && calls.refreshTrapVisuals === 1 && sim.trapVersion === 1, toasts.join('|'));
}
{
  const { sim, toasts, ws } = makeWorld();
  const t = trap();
  t.bait = null;
  sim.state.day = 2;
  ws.checkTrapOnApproach(t);
  check('trap approach: unbaited trap never rolls', t.caught === null && toasts.length === 0, 'rolled unbaited');
  const t2 = trap();
  t2.caught = 'rabbit';
  ws.checkTrapOnApproach(t2);
  check('trap approach: already-caught trap skips', toasts.length === 0, 're-rolled');
  const t3 = trap();
  t3.lastCheckDay = 2;
  sim.state.day = 2;
  ws.checkTrapOnApproach(t3);
  check('trap approach: checked-today trap skips', t3.caught === null && toasts.length === 0, 'rolled twice a day');
  const t4 = trap();
  const origRandom = Math.random;
  Math.random = () => 0;
  ws.checkTrapOnApproach(t4);
  Math.random = origRandom;
  check('trap approach: due trap catches on walk-up', t4.caught !== null && toasts.some((x) => x.includes('Bấm [E] thu hoạch')), toasts.join('|'));
}

// --- 5. Rain barrel: tickRainBarrelsHere --------------------------------------
{
  const { sim, calls, ws } = makeWorld();
  sim.rainBarrels = [{ x: 0, z: 0, water: 0, zone: 'hoang-cau' }];
  sim.fxMgr.raining = true;
  ws.tickRainBarrelsHere();
  check('barrel: first call only initialises the clock', sim.barrelLastAbsMin > 0 && sim.rainBarrels[0].water === 0, `water ${sim.rainBarrels[0].water}`);
  sim.state.gameMinutes = 600; // +60 game-min = 1 game-hour of rain
  ws.tickRainBarrelsHere();
  check('barrel: fills 4 units per rainy game-hour', sim.rainBarrels[0].water === 4 && sim.barrelVersion === 1 && calls.refreshBarrelVisuals === 1, `water ${sim.rainBarrels[0].water}`);
  sim.fxMgr.raining = false;
  sim.state.gameMinutes = 660;
  const before = sim.rainBarrels[0].water;
  ws.tickRainBarrelsHere();
  check('barrel: no fill when not raining (clock still advances)', sim.rainBarrels[0].water === before && sim.barrelVersion === 1, `water ${sim.rainBarrels[0].water}`);
}

// --- 6. Frame: tickFrame -------------------------------------------------------
{
  const { sim, calls, ws } = makeWorld();
  sim.noiseEvents = [{ x: 1, z: 2, radius: 10 }];
  ws.tickFrame(0.016, 1.5);
  check('frame: worldMgr.update gets (dt, elapsed, px, pz, map, ...)', calls.worldMgrUpdate.length === 1
    && calls.worldMgrUpdate[0][0] === 0.016 && calls.worldMgrUpdate[0][1] === 1.5
    && calls.worldMgrUpdate[0][2] === 0 && calls.worldMgrUpdate[0][3] === 0
    && calls.worldMgrUpdate[0][4] === sim.currentMap, JSON.stringify(calls.worldMgrUpdate[0]?.slice(0, 5)));
  check('frame: noises consumed after update', sim.noiseEvents.length === 0, `${sim.noiseEvents.length} left`);
  check('frame: coop tick gets (dt, px, pz, hp, kills)', calls.coopTick.length === 1
    && calls.coopTick[0][0] === 0.016 && calls.coopTick[0][3] === 100 && calls.coopTick[0][4] === 0, JSON.stringify(calls.coopTick[0]));
  const w2 = makeWorld();
  w2.sim.currentMap = null;
  w2.ws.tickFrame(0.016, 1.5);
  check('frame: no-op without map', w2.calls.worldMgrUpdate.length === 0 && w2.calls.coopTick.length === 0, 'ticked without map');
}
{
  const { sim, calls, toasts, ws } = makeWorld();
  sim.worldMgr.heliActive = true;
  ws.tickFrame(1.2, 10);
  check('frame: heli pulls zombies ~1/s while flying', calls.alerts.length === 1 && calls.alerts[0][0] === 0 && calls.alerts[0][2] === 40, JSON.stringify(calls.alerts));
  sim.worldMgr.heliActive = false;
  ws.tickFrame(0.016, 11);
  check('frame: heli leaving sets 6h linger + 3 linger alerts + toast', sim.radio.heliLingerUntilAbsMin === 540 + 360
    && calls.alerts.length === 4 && toasts.some((t) => t.includes('Trực thăng đã bay xa')), `linger ${sim.radio.heliLingerUntilAbsMin}`);
  ws.tickFrame(0.016, 12);
  check('frame: linger fires only once', calls.alerts.length === 4, `${calls.alerts.length} alerts`);
}
{
  // trickle: 30 real seconds with an empty world spawns one animal on grass.
  const { sim, calls, ws } = makeWorld();
  sim.currentMap = { landuse: [{ kind: 'park', poly: [[-100, -100], [100, -100], [100, 100], [-100, 100]] }] };
  const origRandom = Math.random;
  Math.random = () => 0.9; // spot near (80, 80): >60 m from the player
  ws.tickFrame(30, 30);
  Math.random = origRandom;
  check('frame: trickle spawns one animal after 30s', calls.spawnAnimal.length === 1, `${calls.spawnAnimal.length} spawns`);
  const w2 = makeWorld();
  w2.ws.tickFrame(29, 29);
  check('frame: no trickle before 30s', w2.calls.spawnAnimal.length === 0, `${w2.calls.spawnAnimal.length} spawns`);
}

// --- 7. Dogs: tickDogs ---------------------------------------------------------
{
  const { sim, calls, ws } = makeWorld();
  const dead = newDog3D(7, 5, 5, 'hoang-cau', () => 0.5);
  dead.alive = false;
  sim.dogs = [dead];
  ws.tickDogs(0.05, 0);
  check('dog: dead dog removed + mesh removed + version', sim.dogs.length === 0 && calls.removeDogMesh.includes(7) && sim.dogVersion === 1, `${sim.dogs.length} left`);
}
{
  const { sim, ws } = makeWorld();
  const d = newDog3D(1, 10, 0, 'hoang-cau', () => 0.5);
  d.tamed = true;
  sim.dogs = [d];
  const before = Math.hypot(d.x - sim.player.x, d.z - sim.player.z);
  ws.tickDogs(1, 1);
  const after = Math.hypot(d.x - sim.player.x, d.z - sim.player.z);
  check('dog: tamed dog walks toward the player', after < before, `${before} -> ${after}`);
}
{
  const { sim, calls, toasts, ws } = makeWorld();
  const d = newDog3D(2, 0, 0, 'hoang-cau', () => 0.5);
  d.tamed = true;
  sim.dogs = [d];
  sim.zombies = [{ x: 5, z: 0, alive: true, scale: 1 }];
  sim.zombieIndex = { queryRadius: () => [0] };
  ws.tickDogs(0.5, 0);
  check('dog: barks at zombie within 18m + pulls zombies', calls.playBark === 1 && toasts.some((t) => t.includes('sủa'))
    && calls.alerts.length === 1, `barks ${calls.playBark}, alerts ${calls.alerts.length}`);
}
{
  const { sim, calls, toasts, ws } = makeWorld();
  const d = newDog3D(3, 0.5, 0, 'hoang-cau', () => 0.5);
  d.tamed = true;
  d.hp = 10;
  d.bag = [{ id: 'bandage', qty: 1 }];
  sim.dogs = [d];
  sim.zombies = [{ x: 0.5, z: 0, alive: true, scale: 1 }];
  sim.zombieIndex = { queryRadius: () => [0] };
  ws.tickDogs(0.5, 0);
  check('dog: bitten to death — bag returned, mesh removed, toast', sim.dogs.length === 0
    && calls.removeDogMesh.includes(3) && calls.playHurt === 1 && toasts.some((t) => t.includes('đã chết')), toasts.join('|'));
}
{
  const { sim, ws } = makeWorld();
  const d = newDog3D(4, 10, 0, 'pho-co', () => 0.5);
  d.tamed = true;
  sim.dogs = [d];
  ws.tickDogs(1, 1);
  check('dog: other-zone dog skipped', d.x === 10 && d.z === 0, `moved to ${d.x},${d.z}`);
}

// --- 8. reset() ----------------------------------------------------------------
{
  const { sim, calls, toasts, ws } = makeWorld();
  sim.worldMgr.heliActive = true;
  ws.tickFrame(1.2, 10); // sets heliWasActive
  ws.reset();
  sim.worldMgr.heliActive = false;
  ws.tickFrame(0.016, 11);
  check('reset: heli linger forgotten after reset', sim.radio.heliLingerUntilAbsMin === 0 && !toasts.some((t) => t.includes('Trực thăng đã bay xa')), `linger ${sim.radio.heliLingerUntilAbsMin}`);
  const w2 = makeWorld();
  w2.sim.currentMap = { landuse: [{ kind: 'park', poly: [[-100, -100], [100, -100], [100, 100], [-100, 100]] }] };
  const origRandom = Math.random;
  Math.random = () => 0.9;
  w2.ws.tickFrame(29, 29);
  w2.ws.reset();
  w2.ws.tickFrame(29, 58);
  Math.random = origRandom;
  check('reset: trickle accumulator forgotten after reset', w2.calls.spawnAnimal.length === 0, `${w2.calls.spawnAnimal.length} spawns`);
}

console.log(`\nworldSim3d: ${total - fail}/${total} passed`);
if (fail > 0) process.exit(1);
