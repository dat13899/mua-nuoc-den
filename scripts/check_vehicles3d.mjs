// Đợt 2 loop2-vehicles — Xe cộ sâu 3D (tình trạng từng xe, ắc-quy,
// động cơ, lốp, cán zombie, sửa xe, kích điện, cốp xe).
// Pure-logic self-check (node, no browser): bundles the pure logic
// in src/renderer3d/vehicles3d.ts with esbuild and asserts wear,
// repair, hotwire, trunk and the scene wiring in main3d.ts +
// index.html (save round-trip of the `vehicles` field). Run:
// node scripts/check_vehicles3d.mjs
// Fail-on-old: FAILS on master e111c0e (no condition fields, no
// hotwire, no trunk, no `vehicles` save field at all).
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSyncCached } from './check-bundle-cache.mjs';
import { readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'vehicles3d-bundle.mjs');
buildSyncCached({
  entryPoints: ['src/renderer3d/vehicles3d.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
let total = 0;
const check = (name, cond, got) => {
  total++;
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const {
  VEHICLES3D,
  VEHICLE_PART_LABEL,
  clampCond,
  rollVehicleCondition,
  rollVehicleFuel,
  maxSpeedFactor,
  maxSpeedFor,
  isVehicleDead,
  isHeavilyDamaged,
  needsHotwire,
  startEngine,
  stallChancePerSec,
  stallRoll,
  rechargeBattery,
  wearTiresByDistance,
  runOverZombie,
  repairPart,
  replaceBattery,
  hotwireChance,
  attemptHotwire,
  trunkCapacityKg,
  trunkWeight,
  trunkAdd,
  trunkRemove,
  Vehicle3DManager,
  tryVehicleInteract3D,
} = M;
const mainSrc = readFileSync('src/renderer3d/main3d.ts', 'utf8');
const vehSrc = readFileSync('src/renderer3d/vehicles3d.ts', 'utf8');
const indexSrc = readFileSync('index.html', 'utf8');

// Deterministic rand (LCG) for distribution checks.
function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const mkVeh = (over = {}) => ({
  body: 80, engine: 80, battery: 80, tires: 80, tank: 80, brakes: 80, lights: 80,
  hasKey: true, hotwired: false, engineOff: false, ...over,
});

// --- Constants -----------------------------------------------------------
check('start costs 5 battery', VEHICLES3D.startBatteryCost === 5, VEHICLES3D.startBatteryCost);
check('engine weak below 30', VEHICLES3D.engineWeakBelow === 30, VEHICLES3D.engineWeakBelow);
check('tires bad below 25', VEHICLES3D.tiresBadBelow === 25, VEHICLES3D.tiresBadBelow);
check('body damage 2 per zombie run over', VEHICLES3D.bodyDamagePerZombie === 2, VEHICLES3D.bodyDamagePerZombie);
check('heavy damage below body 30', VEHICLES3D.heavyDamageBelow === 30, VEHICLES3D.heavyDamageBelow);
check('1 scrap = +10 repair', VEHICLES3D.repairPerScrap === 10, VEHICLES3D.repairPerScrap);
check('battery replace costs 2 scrap', VEHICLES3D.batteryReplaceScrap === 2, VEHICLES3D.batteryReplaceScrap);
check('engine repair needs mechanics 2', VEHICLES3D.repairMinLevel.engine === 2, VEHICLES3D.repairMinLevel.engine);
check('battery/tires/body repair needs mechanics 1', VEHICLES3D.repairMinLevel.battery === 1 && VEHICLES3D.repairMinLevel.tires === 1 && VEHICLES3D.repairMinLevel.body === 1, JSON.stringify(VEHICLES3D.repairMinLevel));
check('trunk: car 30kg / bike 15kg', trunkCapacityKg('car') === 30 && trunkCapacityKg('motorbike') === 15, `${trunkCapacityKg('car')}/${trunkCapacityKg('motorbike')}`);
check('hotwire base 20% + 15%/level + 20% mechanic', VEHICLES3D.hotwireBaseChance === 0.2 && VEHICLES3D.hotwirePerMechLevel === 0.15 && VEHICLES3D.hotwireMechanicBonus === 0.2, 'hotwire consts');
check('60% of spawns have a key', VEHICLES3D.spawnHasKeyChance === 0.6, VEHICLES3D.spawnHasKeyChance);
check('part labels are Vietnamese', VEHICLE_PART_LABEL.engine === 'Động cơ' && VEHICLE_PART_LABEL.battery === 'Ắc-quy' && VEHICLE_PART_LABEL.tank === 'Bình xăng' && VEHICLE_PART_LABEL.brakes === 'Phanh' && VEHICLE_PART_LABEL.lights === 'Đèn pha', JSON.stringify(VEHICLE_PART_LABEL));
check('tank/brakes repair needs mechanics 2, lights needs 1', VEHICLES3D.repairMinLevel.tank === 2 && VEHICLES3D.repairMinLevel.brakes === 2 && VEHICLES3D.repairMinLevel.lights === 1, JSON.stringify(VEHICLES3D.repairMinLevel));

// --- Spawn distribution: old beat-up cars common, good cars rare ------
{
  const rand = lcg(12345);
  let keys = 0, worn = 0, good = 0;
  const N = 2000;
  for (let i = 0; i < N; i++) {
    const c = rollVehicleCondition(rand);
    if (c.hasKey) keys++;
    if (c.body < 60 && c.engine < 60) worn++;
    if (c.body >= 80 && c.engine >= 80) good++;
    check('spawn condition clamped 0-100', c.body >= 0 && c.body <= 100 && c.engine >= 0 && c.engine <= 100 && c.battery >= 0 && c.battery <= 100 && c.tires >= 0 && c.tires <= 100 && c.tank >= 0 && c.tank <= 100 && c.brakes >= 0 && c.brakes <= 100 && c.lights >= 0 && c.lights <= 100, JSON.stringify(c));
    if (i > 200) break; // keep the per-sample assert cheap; distribution below uses the full run
  }
  // Full-run distribution (fresh rand so the loop above does not skew it).
  const rand2 = lcg(999);
  keys = 0; worn = 0; good = 0;
  for (let i = 0; i < N; i++) {
    const c = rollVehicleCondition(rand2);
    if (c.hasKey) keys++;
    if (c.body < 60) worn++;
    if (c.body >= 80) good++;
  }
  check('~60% spawn with key (55-65%)', keys / N > 0.55 && keys / N < 0.65, keys / N);
  check('worn cars are common (>40% body < 60)', worn / N > 0.4, worn / N);
  check('good cars are rare (<30% body >= 80)', good / N < 0.3, good / N);
}

// --- Spawn fuel: rolled per kind (fuel3d — trạm xăng) -----------------------
// Vanilla: xe spawn với bình ngẫu nhiên. Xe khởi đầu giữ mức cao như
// cũ (ô tô 70 / xe máy 80); xe rải rác: ô tô 25–75, xe máy 35–85.
check('rollVehicleFuel: starter car 70 / bike 80',
  rollVehicleFuel('car', true) === 70 && rollVehicleFuel('motorbike', true) === 80, '');
check('rollVehicleFuel: scattered car 25–75, bike 35–85 (biên)',
  rollVehicleFuel('car', false, () => 0) === 25 && rollVehicleFuel('car', false, () => 0.999) === 75
  && rollVehicleFuel('motorbike', false, () => 0) === 35 && rollVehicleFuel('motorbike', false, () => 0.999) === 85, '');
{
  const rand = lcg(4242);
  let carMin = 100, carMax = 0, bikeMin = 100, bikeMax = 0;
  for (let i = 0; i < 500; i++) {
    const c = rollVehicleFuel('car', false, rand);
    const b = rollVehicleFuel('motorbike', false, rand);
    carMin = Math.min(carMin, c); carMax = Math.max(carMax, c);
    bikeMin = Math.min(bikeMin, b); bikeMax = Math.max(bikeMax, b);
  }
  check('rollVehicleFuel: 500 xe rải rác nằm trong khoảng, có biên độ thật',
    carMin >= 25 && carMax <= 75 && carMax - carMin > 40
    && bikeMin >= 35 && bikeMax <= 85 && bikeMax - bikeMin > 40,
    `car ${carMin}..${carMax} bike ${bikeMin}..${bikeMax}`);
}

// --- Speed factor ----------------------------------------------------------
check('perfect car runs at full speed', maxSpeedFactor(mkVeh()) === 1, maxSpeedFactor(mkVeh()));
check('weak engine (15) cuts speed to 0.775x', Math.abs(maxSpeedFactor(mkVeh({ engine: 15 })) - 0.775) < 1e-9, maxSpeedFactor(mkVeh({ engine: 15 })));
check('bad tires (10) cut speed to 0.55x', Math.abs(maxSpeedFactor(mkVeh({ tires: 10 })) - 0.55) < 1e-9, maxSpeedFactor(mkVeh({ tires: 10 })));
check('heavy damage (body 20) cuts speed to 0.7x', Math.abs(maxSpeedFactor(mkVeh({ body: 20 })) - 0.7) < 1e-9, maxSpeedFactor(mkVeh({ body: 20 })));
check('combined wear multiplies (engine 15 + tires 10)', Math.abs(maxSpeedFactor(mkVeh({ engine: 15, tires: 10 })) - 0.775 * 0.55) < 1e-9, maxSpeedFactor(mkVeh({ engine: 15, tires: 10 })));
check('maxSpeedFor: car base 20 -> 15.5 at engine 15', Math.abs(maxSpeedFor(mkVeh({ engine: 15 }), 20) - 15.5) < 1e-9, maxSpeedFor(mkVeh({ engine: 15 }), 20));

// --- Dead / heavily damaged -----------------------------------------------
check('engine 0 = dead', isVehicleDead(mkVeh({ engine: 0 })), 'not dead');
check('body 0 = dead', isVehicleDead(mkVeh({ body: 0 })), 'not dead');
check('tires 0 = dead (no tires, no driving — feat-carparts)', isVehicleDead(mkVeh({ tires: 0 })), 'not dead');
check('tank/brakes/lights 0 do NOT kill the car (leak / hard stop / dark only)', !isVehicleDead(mkVeh({ tank: 0, brakes: 0, lights: 0 })), 'dead');
check('healthy car is not dead', !isVehicleDead(mkVeh()), 'dead');
check('body 20 = heavily damaged (smoke)', isHeavilyDamaged(mkVeh({ body: 20 })), 'no smoke');
check('body 30 is not heavily damaged', !isHeavilyDamaged(mkVeh({ body: 30 })), 'smoke at 30');
check('body 0 is not "heavily damaged" (it is dead)', !isHeavilyDamaged(mkVeh({ body: 0 })), 'smoke at 0');
check('keyless + not hotwired needs hotwire', needsHotwire(mkVeh({ hasKey: false })), 'no hotwire needed');
check('keyless + hotwired drives fine', !needsHotwire(mkVeh({ hasKey: false, hotwired: true })), 'still needs hotwire');
check('has key needs no hotwire', !needsHotwire(mkVeh()), 'needs hotwire with key');

// --- Battery / ignition ------------------------------------------------------
{
  const v = mkVeh({ battery: 50 });
  check('starting costs 5 battery (50 -> 45)', startEngine(v) === true && v.battery === 45, `${v.battery}`);
  check('starting clears the stalled flag', (() => { const s = mkVeh({ battery: 50, engineOff: true }); return startEngine(s) && !s.engineOff; })(), 'stalled flag kept');
  check('battery 0 cannot start', startEngine(mkVeh({ battery: 0 })) === false, 'started on dead battery');
  check('engine 0 cannot start', startEngine(mkVeh({ engine: 0 })) === false, 'started on dead engine');
  check('battery 3 still starts (clamped to 0, not negative)', (() => { const s = mkVeh({ battery: 3 }); return startEngine(s) && s.battery === 0; })(), 'battery went negative');
  const r = mkVeh({ battery: 90 });
  rechargeBattery(r, 10);
  check('driving recharges battery (+0.15/s)', Math.abs(r.battery - 91.5) < 1e-9, r.battery);
  const full = mkVeh({ battery: 99.9 });
  rechargeBattery(full, 10);
  check('recharge clamps at 100', full.battery === 100, full.battery);
}

// --- Engine stall -------------------------------------------------------------
check('no stall at engine >= 30', stallChancePerSec(30) === 0 && stallChancePerSec(80) === 0, stallChancePerSec(30));
check('stall chance grows as engine worsens', stallChancePerSec(10) > stallChancePerSec(20) && stallChancePerSec(20) > stallChancePerSec(29), `${stallChancePerSec(10)}/${stallChancePerSec(20)}/${stallChancePerSec(29)}`);
check('stall roll fires on a low rand', stallRoll(15, 1, () => 0) === true, 'no stall on rand 0');
check('stall roll does not fire on a high rand', stallRoll(15, 1, () => 0.999) === false, 'stall on rand 0.999');
check('stall roll never fires at engine 80', stallRoll(80, 60, () => 0) === false, 'stall at engine 80');

// --- Tires + running over zombies ----------------------------------------------
{
  const v = mkVeh({ tires: 80 });
  wearTiresByDistance(v, 10000);
  check('10 km wears tires by 20 (2/km)', Math.abs(v.tires - 60) < 1e-9, v.tires);
  wearTiresByDistance(v, 0);
  check('standing still wears nothing', v.tires === 60, v.tires);
  const b = mkVeh({ body: 50, tires: 50 });
  check('one zombie run over: body -2, tires -1.5', runOverZombie(b) === 48 && Math.abs(b.tires - 48.5) < 1e-9, `${b.body}/${b.tires}`);
  const wreck = mkVeh({ body: 1, tires: 10 });
  check('body clamps at 0, never negative', runOverZombie(wreck) === 0, wreck.body);
}

// --- Repair ---------------------------------------------------------------------
{
  const v = mkVeh({ battery: 50 });
  const r = repairPart(v, 'battery', 1, 1);
  check('1 scrap repairs battery +10', r.ok && r.scrapUsed === 1 && r.xp === 15 && v.battery === 60, `${JSON.stringify(r)}/${v.battery}`);
  check('engine repair needs mechanics 2', repairPart(mkVeh({ engine: 50 }), 'engine', 1, 5).ok === false, 'repaired engine at level 1');
  check('engine repair works at mechanics 2', repairPart(mkVeh({ engine: 50 }), 'engine', 2, 1).ok === true, 'failed at level 2');
  check('repair caps at 100', (() => { const x = mkVeh({ tires: 95 }); return repairPart(x, 'tires', 1, 1).ok && x.tires === 100; })(), 'over 100');
  check('tank repair needs mechanics 2, works at 2', repairPart(mkVeh({ tank: 50 }), 'tank', 1, 1).ok === false && repairPart(mkVeh({ tank: 50 }), 'tank', 2, 1).ok === true, 'tank level gate');
  check('brakes repair needs mechanics 2, lights needs 1', repairPart(mkVeh({ brakes: 50 }), 'brakes', 1, 1).ok === false && repairPart(mkVeh({ lights: 50 }), 'lights', 1, 1).ok === true, 'brakes/lights level gate');
  check('1 scrap repairs tank +10', (() => { const x = mkVeh({ tank: 50 }); return repairPart(x, 'tank', 2, 1).ok && x.tank === 60; })(), 'tank +10');
  check('repair at 100 is refused', repairPart(mkVeh({ body: 100 }), 'body', 1, 1).ok === false, 'repaired a perfect part');
  check('repair without scrap is refused', repairPart(mkVeh({ body: 50 }), 'body', 1, 0).ok === false, 'repaired for free');
}
{
  const v = mkVeh({ battery: 0 });
  const r = replaceBattery(v, 1, 2);
  check('battery swap: 2 scrap -> 100', r.ok && r.scrapUsed === 2 && r.xp === 25 && v.battery === 100, `${JSON.stringify(r)}/${v.battery}`);
  check('battery swap needs 2 scrap', replaceBattery(mkVeh({ battery: 10 }), 1, 1).ok === false, 'swapped with 1 scrap');
  check('battery swap needs mechanics 1', replaceBattery(mkVeh({ battery: 10 }), 0, 2).ok === false, 'swapped at level 0');
  check('battery swap at 100 is refused', replaceBattery(mkVeh({ battery: 100 }), 1, 2).ok === false, 'swapped a full battery');
}

// --- Hotwire ----------------------------------------------------------------------
check('hotwire: level 1, not mechanic = 35%', Math.abs(hotwireChance(1, false) - 0.35) < 1e-9, hotwireChance(1, false));
check('hotwire: level 1 mechanic = 55%', Math.abs(hotwireChance(1, true) - 0.55) < 1e-9, hotwireChance(1, true));
check('hotwire: level 5 mechanic caps at 95%', hotwireChance(5, true) === 0.95, hotwireChance(5, true));
check('hotwire: level 0 = base 20%', hotwireChance(0, false) === 0.2, hotwireChance(0, false));
{
  const v = mkVeh({ hasKey: false });
  check('hotwire succeeds on a low rand and unlocks the car', attemptHotwire(v, 1, false, () => 0) === true && v.hotwired, `${v.hotwired}`);
  check('an already-hotwired car stays unlocked', attemptHotwire(v, 1, false, () => 0.999) === true && v.hotwired, 'relocked');
  const w = mkVeh({ hasKey: false });
  check('hotwire fails on a high rand, car stays locked', attemptHotwire(w, 1, false, () => 0.999) === false && !w.hotwired, `${w.hotwired}`);
  check('a car with a key never needs a roll', attemptHotwire(mkVeh({ hasKey: true }), 0, false, () => 0.999) === true, 'key car failed');
}

// --- Trunk --------------------------------------------------------------------------
{
  const w = (id) => ({ fuel: 5, scrap: 0.6, plank: 2 }[id] ?? 0.2);
  const car = [];
  check('car trunk holds 30kg', trunkAdd(car, 'car', 'plank', 10, w) === true && trunkWeight(car, w) === 20, trunkWeight(car, w));
  check('car trunk refuses over 30kg', trunkAdd(car, 'car', 'plank', 6, w) === false && trunkWeight(car, w) === 20, trunkWeight(car, w));
  check('car trunk takes the last 10kg exactly', trunkAdd(car, 'car', 'plank', 5, w) === true && trunkWeight(car, w) === 30, trunkWeight(car, w));
  check('taking from trunk removes it', trunkRemove(car, 'plank', 5) === true && trunkWeight(car, w) === 20, trunkWeight(car, w));
  check('cannot take more than the trunk holds', trunkRemove(car, 'plank', 99) === false && trunkWeight(car, w) === 20, 'over-took');
  check('cannot take an absent item', trunkRemove(car, 'fuel', 1) === false, 'took absent item');
  const bike = [];
  check('bike trunk holds 15kg', trunkAdd(bike, 'motorbike', 'fuel', 3, w) === true && trunkWeight(bike, w) === 15, trunkWeight(bike, w));
  check('bike trunk refuses a 4th can (20kg)', trunkAdd(bike, 'motorbike', 'fuel', 1, w) === false, 'overfilled bike');
  check('stacking the same item merges the stack', (() => { const t = []; trunkAdd(t, 'car', 'scrap', 2, w); trunkAdd(t, 'car', 'scrap', 3, w); return t.length === 1 && t[0].qty === 5; })(), 'not merged');
}

// --- Manager serialize / applySave round-trip ----------------------------------------
{
  const { Scene } = await import('three');
  const mgr = new Vehicle3DManager(new Scene());
  const fake = {
    id: 0, kind: 'car', name: 'Ô tô VinFast VF', x: 0, z: 0, yaw: 0, speed: 0,
    fuel: 65, maxFuel: 100, group: null, headlight: null,
    body: 42, engine: 33, battery: 0, tires: 12, tank: 20, brakes: 45, lights: 10, hasKey: false, hotwired: true,
    engineOff: false, trunk: [{ id: 'scrap', qty: 4 }], smoke: null, headlightGlow: null,
  };
  mgr.vehicles.push(fake);
  const saved = mgr.serialize();
  check('serialize keeps condition + key + trunk', saved.length === 1 && saved[0].body === 42 && saved[0].engine === 33 && saved[0].battery === 0 && saved[0].hasKey === false && saved[0].hotwired === true && saved[0].trunk[0].qty === 4, JSON.stringify(saved[0]));
  check('serialize keeps tank/brakes/lights (feat-carparts)', saved[0].tank === 20 && saved[0].brakes === 45 && saved[0].lights === 10, JSON.stringify(saved[0]));
  fake.body = 90; fake.battery = 90; fake.hotwired = false; fake.trunk = [];
  fake.tank = 90; fake.brakes = 90; fake.lights = 90;
  mgr.applySave(saved);
  check('applySave restores the saved condition', fake.body === 42 && fake.battery === 0 && fake.hotwired === true && fake.trunk.length === 1 && fake.trunk[0].qty === 4, `${fake.body}/${fake.battery}/${fake.hotwired}`);
  check('applySave restores tank/brakes/lights', fake.tank === 20 && fake.brakes === 45 && fake.lights === 10, `${fake.tank}/${fake.brakes}/${fake.lights}`);
  mgr.applySave(undefined);
  check('applySave tolerates a missing field (old save)', fake.body === 42, 'old save wiped state');
  mgr.applySave([{ body: 999, engine: -5, battery: 50, tires: 50, hasKey: true, hotwired: false, fuel: 500, trunk: [{ id: 'scrap', qty: 0 }, { id: 'fuel', qty: 2 }] }]);
  check('applySave clamps out-of-range values', fake.body === 100 && fake.engine === 0 && fake.fuel === 100, `${fake.body}/${fake.engine}/${fake.fuel}`);
  check('applySave: old save without tank/brakes/lights defaults to 60', fake.tank === 60 && fake.brakes === 60 && fake.lights === 60, `${fake.tank}/${fake.brakes}/${fake.lights}`);
  check('applySave drops empty trunk stacks', fake.trunk.length === 1 && fake.trunk[0].id === 'fuel', JSON.stringify(fake.trunk));
}

// --- Scene wiring (source greps) -------------------------------------------------------
check('vehicles3d: smoke shows when heavily damaged', /refreshSmoke\(v: Vehicle3D\)/.test(vehSrc) && /v\.smoke\.visible = isHeavilyDamaged\(v\)/.test(vehSrc), 'no smoke switch');
check('vehicles3d: refreshLights toggles headlight glow by lights cond',
  /refreshLights\(v: Vehicle3D\)/.test(vehSrc) && vehSrc.includes('glowOpacity(v.lights)')
  && vehSrc.includes('v.headlightGlow.opacity = o;'), 'no lights switch');
check('vehicles3d: starter vehicle always has a key', /starter\s*\?\s*\{[^}]*hasKey: true/.test(vehSrc), 'starter may need hotwire');
check('main3d: V checks dead engine/body first', /isVehicleDead\(v\)/.test(mainSrc) && /hỏng động cơ \(0%\)/.test(mainSrc), 'no dead check');
check('main3d: V blocks a keyless car until hotwired', /needsHotwire\(v\)/.test(mainSrc) && /không có chìa khóa/.test(mainSrc), 'no key gate');
check('main3d: V starts the engine (battery cost)', /startEngine\(v\)/.test(mainSrc), 'no startEngine call');
check('vehicles3d: E near a keyless car hotwires it', /needsHotwire\(v\)/.test(vehSrc) && /host\.hotwire\(v\)/.test(vehSrc) && /hotwire: \(v\) => tryHotwire\(v\)/.test(mainSrc), 'no E hotwire');
check('main3d: hotwire failure makes noise that pulls zombies', /tryHotwire/.test(mainSrc) && /emitNoise\(player\.x, player\.z, NOISE_RADIUS_3D\.car, zombies(, \{ zombieIndex \})?\)/.test(mainSrc), 'silent hotwire failure');
check('vehicles3d: E near a keyed car opens the vehicle menu', /host\.openModal\(v\)/.test(vehSrc) && /openModal: \(v\) => openVehicleModal\(v\)/.test(mainSrc), 'no vehicle menu');
check('main3d: repair spends scrap + grants mechanics XP', /repairPart\(v, part, deep\.skills\.mechanics\.level, countItem\('scrap'\)\)/.test(mainSrc) && /addXp\('mechanics', r\.xp\)/.test(mainSrc), 'no repair wiring');
check('main3d: battery swap wired', /replaceBattery\(v, deep\.skills\.mechanics\.level, countItem\('scrap'\)\)/.test(mainSrc), 'no battery swap');
check('main3d: trunk open/store/take wired', /data-open-trunk/.test(mainSrc) && /trunkAdd\(v\.trunk/.test(mainSrc) && /trunkRemove\(v\.trunk/.test(mainSrc), 'no trunk UI');
check('main3d: driving uses condition-based max speed', /maxSpeedFor\(drivingVehicle, baseMax\)/.test(mainSrc), 'no maxSpeedFor');
check('main3d: driving wears tires + recharges battery', /wearTiresByDistance\(drivingVehicle/.test(mainSrc) && /rechargeBattery\(drivingVehicle/.test(mainSrc), 'no wear/charge');
check('main3d: weak engine can stall while driving', /stallRoll\(drivingVehicle\.engine, dt\)/.test(mainSrc) && /engineOff = true/.test(mainSrc), 'no stall');
check('main3d: stalled engine restarts on W (battery cost)', /drivingVehicle\.engineOff/.test(mainSrc) && /Nổ máy lại/.test(mainSrc), 'no restart');
check('main3d: running over a zombie damages the body', /runOverZombie\(drivingVehicle\)/.test(mainSrc), 'no run-over damage');
check('vehicles3d: save fragment stores the `vehicles` field (S8)', /vehicles: ctx\.vehicles!\.serialize\(\)/.test(vehSrc) && mainSrc.includes('registerVehicleSave();'), 'vehicles not saved');
check('vehicles3d: load restores the `vehicles` field (S8)', /ctx\.vehicles!\.applySave\(data\.vehicles\)/.test(vehSrc), 'vehicles not loaded');
check('main3d: no save version bump', /v: 5/.test(mainSrc), 'save version changed');
check('main3d: HUD shows full condition while driving', /Thân \$\{Math\.round\(drivingVehicle\.body\)\}.*Máy \$\{Math\.round\(drivingVehicle\.engine\)\}.*Ắc-quy \$\{Math\.round\(drivingVehicle\.battery\)\}.*Lốp \$\{Math\.round\(drivingVehicle\.tires\)\}/.test(mainSrc), 'no HUD condition');
check('vehicles3d: prompt near a car shows condition + key state', /Kích điện/.test(vehSrc) && /Sửa xe \/ Mở cốp \/ Hút xăng/.test(vehSrc), 'no prompt');
check('S6b: vehicle entry lives in vehicles3d.ts (registerVehicleInteracts), called at boot in main3d.ts',
  vehSrc.includes('export function registerVehicleInteracts()') &&
  vehSrc.includes("id: 'vehicle', priority: 70") &&
  mainSrc.includes('registerVehicleInteracts();') &&
  !mainSrc.includes('function tryVehicleInteract('), '');
// --- S6b: tryVehicleInteract3D with a mock host ------------------------------
// The moved [E] action runs in node against a fake world: one parked
// car, no driving. No browser, no main3d.
{
  const makeCar = (over = {}) => ({
    id: 1, kind: over.kind ?? 'car', name: over.name ?? 'Xe máy cũ',
    x: 1, z: 0, yaw: 0, speed: 0, fuel: 50,
    body: 80, engine: 80, battery: 80, tires: 80,
    hasKey: over.hasKey ?? false, hotwired: over.hotwired ?? false,
    trunk: [], engineOff: false,
  });
  const makeWorld = (over = {}) => {
    const state = { hotwired: null, opened: null };
    const car = over.car ?? makeCar(over);
    const host = {
      nearestVehicle: (_x, _z) => ('vehicle' in over ? over.vehicle : car),
      driving: () => over.driving ?? false,
      condText: () => 'Thân 80%',
      hotwire: (v) => { state.hotwired = v; },
      openModal: (v) => { state.opened = v; },
    };
    const ctx = {
      px: 0, pz: 0, floor: 0, day: 1, gameMinutes: 600, nowMs: 0,
      fishing: null, shiftHeld: false,
      countItem: () => 0,
      vehicle: host,
    };
    return { car, host, ctx, state };
  };
  // Keyless car: [E] hotwires it (no menu yet).
  const w1 = makeWorld();
  check('S6b tryVehicleInteract3D: keyless car -> hotwire, no menu',
    tryVehicleInteract3D(w1.ctx) === true && w1.state.hotwired === w1.car && w1.state.opened === null, '');
  // Keyed car: [E] opens the vehicle menu.
  const w2 = makeWorld({ hasKey: true });
  check('S6b tryVehicleInteract3D: keyed car -> opens the vehicle menu',
    tryVehicleInteract3D(w2.ctx) === true && w2.state.opened === w2.car && w2.state.hotwired === null, '');
  // Already hotwired: [E] opens the menu, no second hotwire.
  const w3 = makeWorld({ hotwired: true });
  check('S6b tryVehicleInteract3D: hotwired car -> opens the menu',
    tryVehicleInteract3D(w3.ctx) === true && w3.state.opened === w3.car && w3.state.hotwired === null, '');
  // Bicycle (never needs a key — real spawns always set hasKey: true,
  // "lên xe là đạp"): [E] opens the menu.
  const w4 = makeWorld({ kind: 'bicycle', name: 'Xe đạp', hasKey: true });
  check('S6b tryVehicleInteract3D: bicycle -> opens the menu (no key)',
    tryVehicleInteract3D(w4.ctx) === true && w4.state.opened === w4.car, '');
  // Driving: [E] is blocked entirely.
  const w5 = makeWorld({ driving: true });
  check('S6b tryVehicleInteract3D: driving -> false, nothing happens',
    tryVehicleInteract3D(w5.ctx) === false && w5.state.opened === null && w5.state.hotwired === null, '');
  // No car near: nothing to do.
  const w6 = makeWorld({ vehicle: null });
  check('S6b tryVehicleInteract3D: no car near -> false',
    tryVehicleInteract3D(w6.ctx) === false, '');
  // No host (entry without ctx.vehicle): nothing to do.
  const w7 = makeWorld();
  check('S6b tryVehicleInteract3D: no host -> false',
    tryVehicleInteract3D({ ...w7.ctx, vehicle: undefined }) === false, '');
}
check('main3d: vehicle modal is in ALL_MODALS', /ALL_MODALS = \[modalInv, modalLoot, modalVehicle,/.test(mainSrc), 'modal not registered');
check('main3d: siphon still works from the vehicle menu', /siphonAmount\(v\.fuel\)/.test(mainSrc), 'siphon lost');
check('index.html: vehicle modal exists', /id="modal-vehicle"/.test(indexSrc) && /id="vehicle-body"/.test(indexSrc) && /id="vehicle-title"/.test(indexSrc), 'no modal-vehicle');

console.log(`\n${total - fail}/${total} checks passed`);
process.exit(fail ? 1 : 0);
