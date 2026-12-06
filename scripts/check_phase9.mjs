import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
// GĐ9 logic self-check (node, no browser): bundles src/vehicles.ts,
// src/items.ts, src/skills.ts and src/zombies.ts with esbuild and asserts
// the car types / driving / fuel / hotwire / repair / run-over / trunk
// logic, spawns cars on the real map data, and source-checks the scene
// wiring. Run: node scripts/check_phase9.mjs
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'phase9-bundle.mjs');
buildSync({
  entryPoints: ['scripts/check-entry.ts'],
  bundle: true,
  format: 'esm',
  outfile: out,
  logLevel: 'silent',
});
const M = await import(__checkFileURL(out).href);

let fail = 0;
const check = (name, cond, got) => {
  if (cond) console.log(` OK  ${name}`);
  else {
    fail++;
    console.log(`FAIL  ${name} (got ${got})`);
  }
};
const approx = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const {
  ITEM_DEFS, makeItem, Inventory, rollLoot, LOOT_TABLES,
  SKILL_IDS, SKILL_NAME, SKILL_XP, occupationById,
  NOISE_RADIUS,
  insideAnyBuilding, insideAnyWater,
  mulberry32, distToSegment,
  // GĐ9
  CAR_TYPES, CAR_TYPE_IDS, VEHICLES,
  carTopSpeed, carAccel, fuelForDistance, carCanDrive, carWrecked,
  carCorners, pointInCar, distToCarRect, driveStep,
  canHotwire, hotwireChance, mechanicsTimeMult,
  engineRepairAmount, bodyRepairAmount,
  runOverDamage, runOverBodyDamage,
  trunkWeight, trunkCapacity,
  rollCarType, rollKeyKind, spawnCars,
} = M;
// skills.ts re-exports the same Mechanics helpers — they must agree
const skills = M;

// --- car types ----------------------------------------------------------------
check('4 car types: sedan / hatchback / van / truck',
  CAR_TYPE_IDS.length === 4 &&
  ['sedan', 'hatchback', 'van', 'truck'].every((t) => CAR_TYPE_IDS.includes(t)),
  JSON.stringify(CAR_TYPE_IDS));
check('trunk capacity by type: sedan 30, hatchback 25, van 60, truck 80 kg',
  trunkCapacity('sedan') === 30 && trunkCapacity('hatchback') === 25 &&
  trunkCapacity('van') === 60 && trunkCapacity('truck') === 80,
  [trunkCapacity('sedan'), trunkCapacity('hatchback'), trunkCapacity('van'), trunkCapacity('truck')].join('/'));
check('car size / speed / tank: sedan 4.5m 28m/s 40L, hatchback 3.9m 26m/s 35L, van 5.2m 24m/s 60L, truck 6.5m 22m/s 70L',
  CAR_TYPES.sedan.length === 4.5 && CAR_TYPES.sedan.width === 1.9 && CAR_TYPES.sedan.topSpeed === 28 && CAR_TYPES.sedan.fuelCap === 40 &&
  CAR_TYPES.hatchback.length === 3.9 && CAR_TYPES.hatchback.topSpeed === 26 && CAR_TYPES.hatchback.fuelCap === 35 &&
  CAR_TYPES.van.length === 5.2 && CAR_TYPES.van.topSpeed === 24 && CAR_TYPES.van.fuelCap === 60 &&
  CAR_TYPES.truck.length === 6.5 && CAR_TYPES.truck.topSpeed === 22 && CAR_TYPES.truck.fuelCap === 70,
  JSON.stringify(CAR_TYPES));
check('spawn weights sum to 1 (sedan 0.45, hatchback 0.25, van 0.2, truck 0.1)',
  approx(CAR_TYPES.sedan.spawnWeight + CAR_TYPES.hatchback.spawnWeight + CAR_TYPES.van.spawnWeight + CAR_TYPES.truck.spawnWeight, 1) &&
  CAR_TYPES.sedan.spawnWeight === 0.45 && CAR_TYPES.truck.spawnWeight === 0.1, '');
check('VEHICLES spawn: target 48 cars, min spacing 20m, accept 0.3, sample every 40m, side offset 1.3m, min 60m from the player spawn',
  VEHICLES.targetCount === 48 && VEHICLES.minSpacing === 20 && VEHICLES.acceptProb === 0.3 &&
  VEHICLES.sampleStep === 40 && VEHICLES.sideOffset === 1.3 && VEHICLES.minPlayerDist === 60,
  JSON.stringify(VEHICLES));

// --- fuel -----------------------------------------------------------------------
check('fuel burn 0.01/m: a full 40L sedan tank = 4000m (~2.4 crossings of the 1.7km map); idle 0.001/s',
  approx(fuelForDistance(4000), 40) && approx(fuelForDistance(100), 1) &&
  VEHICLES.fuelPerMetre === 0.01 && VEHICLES.fuelIdlePerSec === 0.001, '');
check('carCanDrive: needs fuel + engine + body; 0 fuel / dead engine / wrecked body all refuse',
  carCanDrive({ type: 'sedan', fuel: 10, engine: 50, body: 50 }) &&
  !carCanDrive({ type: 'sedan', fuel: 0, engine: 50, body: 50 }) &&
  !carCanDrive({ type: 'sedan', fuel: 10, engine: 0, body: 50 }) &&
  !carCanDrive({ type: 'sedan', fuel: 10, engine: 50, body: 0 }),
  '');
check('carWrecked is body <= 0',
  carWrecked({ body: 0 }) && carWrecked({ body: -5 }) && !carWrecked({ body: 1 }), '');

// --- top speed / acceleration by condition ---------------------------------------
{
  const perfect = { type: 'sedan', engine: 100, flatTires: 0 };
  const worn = { type: 'sedan', engine: 50, flatTires: 0 };
  const flat1 = { type: 'sedan', engine: 100, flatTires: 1 };
  const flat4 = { type: 'sedan', engine: 100, flatTires: 4 };
  check('carTopSpeed: perfect sedan 28 m/s (100 km/h); engine 50 => 21; 1 flat tire x0.85 => 23.8; 4 flats x0.4 => 11.2 (the x0.25 floor is never reached with 4 tires)',
    approx(carTopSpeed(perfect), 28) && approx(carTopSpeed(worn), 21) &&
    approx(carTopSpeed(flat1), 23.8) && approx(carTopSpeed(flat4), 11.2),
    [carTopSpeed(perfect), carTopSpeed(worn), carTopSpeed(flat1), carTopSpeed(flat4)].join('/'));
  check('carAccel: perfect sedan 6 m/s^2; dead engine still crawls at 3.6 (x0.6)',
    approx(carAccel(perfect), 6) && approx(carAccel({ type: 'sedan', engine: 0 }), 3.6),
    `${carAccel(perfect)} / ${carAccel({ type: 'sedan', engine: 0 })}`);
  check('a truck is slower than a sedan even when perfect (22 vs 28 m/s)',
    carTopSpeed({ type: 'truck', engine: 100, flatTires: 0 }) < carTopSpeed(perfect), '');
}

// --- driveStep: throttle / brake / reverse / steer / drag ------------------------
{
  const base = { x: 0, y: 0, angle: 0, speed: 0, type: 'sedan', engine: 100, flatTires: 0, started: true, fuel: 10, body: 100 };
  const go = driveStep({ ...base }, { throttle: true, brake: false, steer: 0 }, 1);
  check('driveStep throttle from 0: accelerates (~6 m/s minus drag) and moves forward',
    go.speed > 4 && go.speed < 6 && go.x > 0 && approx(go.y, 0) && go.moved > 0,
    JSON.stringify(go));
  const coast = driveStep({ ...base, speed: 10 }, { throttle: false, brake: false, steer: 0 }, 1);
  check('driveStep no input: drag slows the car (10 m/s coasts down, never speeds up)',
    coast.speed > 0 && coast.speed < 10, String(coast.speed));
  const stop = driveStep({ ...base, speed: 10 }, { throttle: false, brake: true, steer: 0 }, 1);
  check('driveStep brake: 10 m/s stops to ~0 in 1s (brake 10 m/s^2)',
    stop.speed >= 0 && stop.speed < 1, String(stop.speed));
  const rev = driveStep({ ...base, speed: 0 }, { throttle: false, brake: true, steer: 0 }, 1);
  check('driveStep brake at a standstill reverses, clamped at -5 m/s (maxReverse)',
    rev.speed < 0 && rev.speed >= -5 && rev.x < 0, JSON.stringify(rev));
  const revLong = (() => {
    let c = { ...base, speed: 0 };
    for (let i = 0; i < 10; i++) {
      const s = driveStep(c, { throttle: false, brake: true, steer: 0 }, 1);
      c = { ...c, speed: s.speed, x: s.x, y: s.y, angle: s.angle };
    }
    return c.speed;
  })();
  check('driveStep reverse never exceeds 5 m/s even after 10s of braking',
    revLong >= -5 && revLong < -3, String(revLong));
  const fast = driveStep({ ...base, speed: 100 }, { throttle: true, brake: false, steer: 0 }, 1);
  check('driveStep clamps speed to the top speed (28 m/s for a perfect sedan)',
    approx(fast.speed, 28, 0.5), String(fast.speed));
  const turn = driveStep({ ...base, speed: 10 }, { throttle: false, brake: false, steer: 1 }, 1);
  check('driveStep steering at 10 m/s turns the car (angle changes ~1.6 rad/s at full effect)',
    turn.angle > 1 && turn.angle < 1.8, String(turn.angle));
  const turnSlow = driveStep({ ...base, speed: 1 }, { throttle: false, brake: false, steer: 1 }, 1);
  check('driveStep steering barely bites at 1 m/s (steer factor 1/8 of full)',
    turnSlow.angle > 0 && turnSlow.angle < 0.3, String(turnSlow.angle));
  const turnStill = driveStep({ ...base, speed: 0 }, { throttle: false, brake: false, steer: 1 }, 1);
  check('driveStep cannot steer a stopped car',
    approx(turnStill.angle, 0), String(turnStill.angle));
  const off = driveStep({ ...base, started: false }, { throttle: true, brake: false, steer: 0 }, 1);
  check('driveStep throttle does nothing with the engine off',
    approx(off.speed, 0) && approx(off.x, 0), JSON.stringify(off));
}

// --- hotwire / mechanics ----------------------------------------------------------
check('canHotwire: Mechanics 0 cannot hotwire, 1 can (Zomboid needs Electrical 1 + Mechanics 2; no Electrical skill here, so the gate is Mechanics 1)',
  !canHotwire(0) && canHotwire(1) && canHotwire(10) &&
  !skills.canHotwire(0) && skills.canHotwire(1), '');
check('hotwireChance: level 1 = 32%, level 5 = 60%, level 10 = 95% (cap), level 0 = 25%',
  approx(hotwireChance(1), 0.32) && approx(hotwireChance(5), 0.6) &&
  approx(hotwireChance(10), 0.95) && approx(hotwireChance(0), 0.25) &&
  approx(skills.hotwireChance(5), 0.6), '');
check('mechanicsTimeMult: level 0 = x1, level 5 = x0.75, level 8+ = x0.6 floor',
  approx(mechanicsTimeMult(0), 1) && approx(mechanicsTimeMult(5), 0.75) &&
  approx(mechanicsTimeMult(8), 0.6) && approx(mechanicsTimeMult(10), 0.6) &&
  approx(skills.mechanicsTimeMult(5), 0.75), '');
check('engineRepairAmount: +8 at level 0, +18 at 5, +28 at 10 (1 car part, 30s base)',
  engineRepairAmount(0) === 8 && engineRepairAmount(5) === 18 && engineRepairAmount(10) === 28 &&
  skills.engineRepairAmount(5) === 18, '');
check('bodyRepairAmount: +10 at level 0, +20 at 5, +30 at 10 (2 scrap metal, 20s base); tire swap 15s',
  bodyRepairAmount(0) === 10 && bodyRepairAmount(5) === 20 && bodyRepairAmount(10) === 30 &&
  VEHICLES.repairEngineTimeSec === 30 && VEHICLES.repairBodyTimeSec === 20 &&
  VEHICLES.repairTireTimeSec === 15 && VEHICLES.scrapPerBodyRepair === 2 &&
  skills.bodyRepairAmount(5) === 20, '');
check('Mechanics skill is the 11th skill; XP: repair 10, tire 6, hotwire 8, siphon 2',
  SKILL_IDS.includes('mechanics') && SKILL_NAME.mechanics === 'Cơ khí' &&
  SKILL_XP.mechanicsRepair === 10 && SKILL_XP.mechanicsTire === 6 &&
  SKILL_XP.mechanicsHotwire === 8 && SKILL_XP.mechanicsSiphon === 2,
  JSON.stringify({ ids: SKILL_IDS, xp: SKILL_XP }));
check('mechanic occupation starts Mechanics 3 with car parts + screwdriver',
  occupationById('mechanic')?.skills.mechanics === 3 &&
  occupationById('mechanic')?.items.some(([id]) => id === 'car_parts') &&
  occupationById('mechanic')?.items.some(([id]) => id === 'screwdriver'), '');

// --- run-over ----------------------------------------------------------------------
check('runOverDamage: 5 m/s => 35 (a shambler at 50 HP survives one slow hit), 10 m/s => 50 (kills a shambler), 20 m/s => 80 (kills a runner)',
  runOverDamage(5) === 35 && runOverDamage(10) === 50 && runOverDamage(20) === 80, '');
check('runOverBodyDamage: the car takes 3 + 0.3*speed body damage (10 m/s => 6, 20 m/s => 9)',
  approx(runOverBodyDamage(10), 6) && approx(runOverBodyDamage(20), 9), '');
check('run-over jolt: above 12 m/s the player takes 2 HP; a hard hit above 15 m/s has a 15% flat-tire chance',
  VEHICLES.joltSpeed === 12 && VEHICLES.joltDamage === 2 &&
  VEHICLES.tireFlatSpeed === 15 && VEHICLES.tireFlatChance === 0.15, '');
check('crash damage: car-vs-car 2 + 0.4*speed, wall 1.5*speed; low-body warning at 30%',
  VEHICLES.carCrashBase === 2 && VEHICLES.carCrashPerSpeed === 0.4 &&
  VEHICLES.wallCrashPerSpeed === 1.5 && VEHICLES.lowBodyWarnAt === 30, '');
check('noise: engine hum 25m, crash 30m (GĐ3 noise table)',
  NOISE_RADIUS.car === 25 && NOISE_RADIUS.crash === 30, JSON.stringify(NOISE_RADIUS));

// --- geometry ------------------------------------------------------------------------
{
  const sedan = { x: 0, y: 0, angle: 0, type: 'sedan' };
  const corners = carCorners(sedan);
  check('carCorners: a sedan at (0,0) angle 0 has corners at (+/-2.25, +/-0.95)',
    corners.length === 4 &&
    corners.some(([x, y]) => approx(x, 2.25) && approx(y, 0.95)) &&
    corners.some(([x, y]) => approx(x, -2.25) && approx(y, -0.95)),
    JSON.stringify(corners));
  const rot = carCorners({ x: 0, y: 0, angle: Math.PI / 2, type: 'sedan' });
  check('carCorners rotates with the car (90 deg: corners at (+/-0.95, +/-2.25))',
    rot.some(([x, y]) => approx(x, 0.95) && approx(y, 2.25)) &&
    rot.some(([x, y]) => approx(x, -0.95) && approx(y, -2.25)),
    JSON.stringify(rot));
  check('pointInCar: centre inside, 1m ahead inside, 5m ahead outside, 2m to the side outside',
    pointInCar(0, 0, sedan) && pointInCar(1, 0, sedan) &&
    !pointInCar(5, 0, sedan) && !pointInCar(0, 2, sedan), '');
  check('pointInCar margin grows the footprint (2m to the side is inside with margin 1.2)',
    !pointInCar(0, 2, sedan, 0) && pointInCar(0, 2, sedan, 1.2), '');
  check('distToCarRect: 0 inside, 5m past the front bumper (7.25,0) = 5, 5m to the side (0,5) = 4.05',
    distToCarRect(0, 0, sedan) === 0 &&
    approx(distToCarRect(7.25, 0, sedan), 5) &&
    approx(distToCarRect(0, 5, sedan), 4.05),
    [distToCarRect(7.25, 0, sedan), distToCarRect(0, 5, sedan)].join('/'));
}

// --- trunk loot / items ---------------------------------------------------------------
check('new items: car parts 1.5kg, scrap metal 1.0kg, spare tire 3.5kg (all lootable)',
  ITEM_DEFS.car_parts?.weight === 1.5 && ITEM_DEFS.scrap_metal?.weight === 1.0 &&
  ITEM_DEFS.spare_tire?.weight === 3.5, JSON.stringify([ITEM_DEFS.car_parts, ITEM_DEFS.scrap_metal, ITEM_DEFS.spare_tire]));
check('trunk loot table: 1-3 items when not empty, 40% empty, gasoline / car parts / scrap / spare tire inside',
  LOOT_TABLES.trunk.countMin === 1 && LOOT_TABLES.trunk.countMax === 3 &&
  LOOT_TABLES.trunk.emptyChance === 0.4 &&
  LOOT_TABLES.trunk.entries.some((e) => e.id === 'gasoline') &&
  LOOT_TABLES.trunk.entries.some((e) => e.id === 'car_parts') &&
  LOOT_TABLES.trunk.entries.some((e) => e.id === 'spare_tire'), '');
{
  const rng = mulberry32(4242);
  let empty = 0;
  let maxN = 0;
  for (let i = 0; i < 1000; i++) {
    const loot = rollLoot('trunk', rng);
    if (loot.length === 0) empty++;
    maxN = Math.max(maxN, loot.length);
  }
  check('rollLoot(trunk): ~40% empty over 1000 rolls and never more than 3 items',
    empty > 300 && empty < 500 && maxN <= 3, `empty ${empty}/1000, max ${maxN}`);
}
{
  const car = { type: 'sedan', trunk: [makeItem('gasoline'), makeItem('car_parts')] };
  check('trunkWeight: 1 gasoline (1.0) + 1 car part (1.5) = 2.5 kg',
    approx(trunkWeight(car), 2.5), String(trunkWeight(car)));
  const inv = new Inventory();
  check('Inventory.roomForDef: a fresh 12kg bag fits 12 gasoline cans (1kg each)',
    inv.roomForDef('gasoline') === 12, String(inv.roomForDef('gasoline')));
  for (let i = 0; i < 5; i++) inv.add(makeItem('gasoline'));
  check('Inventory.roomForDef: after 5 gasoline cans, 7 more fit',
    inv.roomForDef('gasoline') === 7, String(inv.roomForDef('gasoline')));
}
{
  const rng = mulberry32(11);
  const types = {};
  for (let i = 0; i < 2000; i++) {
    const t = rollCarType(rng);
    types[t] = (types[t] || 0) + 1;
  }
  check('rollCarType: all 4 types appear, sedan the most common (~45%)',
    types.sedan > 700 && types.sedan < 1100 && types.truck > 100 && types.truck < 350 &&
    types.hatchback > 300 && types.van > 250, JSON.stringify(types));
  const keys = {};
  const rng2 = mulberry32(22);
  for (let i = 0; i < 2000; i++) {
    const k = rollKeyKind(rng2);
    keys[k] = (keys[k] || 0) + 1;
  }
  check('rollKeyKind: ignition ~30%, glovebox ~35%, none ~35%',
    keys.ignition > 450 && keys.ignition < 750 &&
    keys.glovebox > 550 && keys.glovebox < 850 &&
    keys.none > 550 && keys.none < 850, JSON.stringify(keys));
}

// --- spawnCars on the real map ---------------------------------------------------------
{
  const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
  const fuels = map.pois.filter((p) => p.kind === 'fuel');
  check('the real map has 4 fuel stations (amenity=fuel POIs) for refuelling',
    fuels.length === 4, JSON.stringify(fuels.map((p) => [p.name, p.x, p.y])));
  const spawn = { x: 0, y: 0 };
  const cars = spawnCars(map, mulberry32(20260909), spawn.x, spawn.y);
  check('spawnCars: 30-60 cars on the real map (target 48, some candidates rejected)',
    cars.length >= 30 && cars.length <= 60, String(cars.length));
  let badBuilding = 0;
  let badWater = 0;
  let badSpacing = 0;
  let badPlayer = 0;
  let badCond = 0;
  let badTrunk = 0;
  for (const c of cars) {
    const corners = carCorners(c);
    for (const [px, py] of [...corners, [c.x, c.y]]) {
      if (insideAnyBuilding(map, px, py)) badBuilding++;
      if (insideAnyWater(map, px, py)) badWater++;
    }
    if (Math.hypot(c.x - spawn.x, c.y - spawn.y) < 60) badPlayer++;
    if (c.engine < 30 || c.engine > 100 || c.body < 40 || c.body > 100) badCond++;
    if (c.fuel < 0 || c.fuel > CAR_TYPES[c.type].fuelCap * 0.8 + 1e-9) badCond++;
    if (trunkWeight(c) > trunkCapacity(c.type) + 1e-9) badTrunk++;
    for (const o of cars) {
      if (o === c) continue;
      if (Math.hypot(o.x - c.x, o.y - c.y) < 19) badSpacing++;
    }
  }
  check('spawnCars: every car corner + centre is outside buildings and water',
    badBuilding === 0 && badWater === 0, `in buildings: ${badBuilding}, in water: ${badWater}`);
  check('spawnCars: cars are >= 20m apart (minSpacing) and >= 60m from the player spawn',
    badSpacing === 0 && badPlayer === 0, `too close pairs: ${badSpacing}, near spawn: ${badPlayer}`);
  check('spawnCars: engine 30-100, body 40-100, fuel 0-80% of the tank',
    badCond === 0, `bad condition: ${badCond}`);
  check('spawnCars: trunk loot never exceeds the trunk capacity',
    badTrunk === 0, `overfull trunks: ${badTrunk}`);
  // roadside: each car sits next to a road, aligned with its direction
  const angDiff = (a, b) => {
    let d = Math.abs(a - b) % Math.PI;
    return Math.min(d, Math.PI - d);
  };
  let offRoad = 0;
  let misaligned = 0;
  for (const c of cars) {
    let bestDist = Infinity;
    let bestAng = Infinity;
    for (const r of map.roads) {
      if (!['primary', 'secondary', 'tertiary', 'residential', 'service'].includes(r.type)) continue;
      for (let s = 0; s < r.pts.length - 1; s++) {
        const [x1, y1] = r.pts[s];
        const [x2, y2] = r.pts[s + 1];
        const d = distToSegment(c.x, c.y, x1, y1, x2, y2);
        if (d < bestDist) bestDist = d;
        if (d < 8) {
          const a = Math.atan2(y2 - y1, x2 - x1);
          bestAng = Math.min(bestAng, angDiff(c.angle, a));
        }
      }
    }
    if (bestDist > 8) offRoad++;
    if (bestAng > 0.2) misaligned++;
  }
  check('spawnCars: every car is within 8m of a driveable road (roadside, half width + 1.3m) and aligned with it (<= 0.2 rad)',
    offRoad === 0 && misaligned === 0, `off-road: ${offRoad}, misaligned: ${misaligned}`);
  const again = spawnCars(map, mulberry32(20260909), spawn.x, spawn.y);
  check('spawnCars is deterministic for a given seed (same seed => identical cars)',
    JSON.stringify(cars.map((c) => [c.x, c.y, c.type])) === JSON.stringify(again.map((c) => [c.x, c.y, c.type])), '');
  const keyKinds = new Set(cars.map((c) => c.keyKind));
  const lockedN = cars.filter((c) => c.locked).length;
  const flatN = cars.filter((c) => c.flatTires === 1).length;
  check('spawnCars: all 3 key kinds appear, ~60% of cars locked, ~25% with a flat tire',
    keyKinds.size === 3 && lockedN > cars.length * 0.4 && lockedN < cars.length * 0.8 &&
    flatN > 0 && flatN < cars.length * 0.5, `locked ${lockedN}/${cars.length}, flat ${flatN}/${cars.length}`);
}

// --- MapScene wiring (source checks) ------------------------------------------------------
const scene = readFileSync('src/scenes/MapScene.ts', 'utf8');
check('MapScene spawns cars per run (seeded) and builds fuel pumps from the real fuel POIs (500L each, nudged off buildings)',
  scene.includes('spawnCars(this.map, mulberry32(this.runSeed') &&
  scene.includes("p.kind !== 'fuel'") && scene.includes('VEHICLES.stationSupply') &&
  scene.includes('nearestRoadPoint(this.map, px, py)'), '');
check('MapScene has a driving branch in update() (driveCar + handleCarKeys, world still ticks, no looting/attacking while driving)',
  scene.includes('} else if (this.driving) {') && scene.includes('this.driveCar(dt)') &&
  scene.includes('this.handleCarKeys()') && scene.includes('this.tickClock(dt)'), '');
check('MapScene driveCar: first throttle starts the engine, fuel burns per metre + idle, engine noise every 5s, out of fuel stalls',
  scene.includes('tryStartEngine(car)') && scene.includes('fuelForDistance(step.moved)') &&
  scene.includes('VEHICLES.fuelIdlePerSec') && scene.includes("emitNoise('car'") &&
  scene.includes('Xe hết xăng'), '');
check('MapScene collisions while driving: wall hit (1.5/speed), car-vs-car, run-over with knock-aside + jolt + flat-tire chance',
  scene.includes('tryMoveCar') && scene.includes('VEHICLES.wallCrashPerSpeed') &&
  scene.includes('VEHICLES.carCrashBase') && scene.includes('checkRunOver') &&
  scene.includes('runOverZombie') && scene.includes('VEHICLES.tireFlatChance'), '');
check('MapScene enter/exit: locked without a key is refused, glovebox key found on first entry, wrecked car refuses, exit only when stopped with 8 fallback spots',
  scene.includes('Xe đã khóa') && scene.includes('Tìm thấy chìa khóa trong hộc đựng găng') &&
  scene.includes('Xe đã hỏng hoàn toàn') && scene.includes('Xe đang chạy — dừng hẳn rồi hãy xuống') &&
  scene.includes('nearestRoadPoint(this.map, car.x, car.y)'), '');
check('MapScene zombie-vs-car: zombies bite the car body (distToCarRect) while the player drives, and the car warns + wrecks at body 0',
  scene.includes('zombieAttackCar') && scene.includes('distToCarRect(z.x, z.y, this.driving)') &&
  scene.includes('wreckCar'), '');
check('MapScene timed actions: hotwire (chance by level, failure makes noise), siphon (max 10 units, capped by bag room), repair (engine/body/tire, parts consumed), refuel + pumpfill',
  scene.includes("kind: 'hotwire'") && scene.includes("kind: 'siphon'") &&
  scene.includes("kind: 'repair'") && scene.includes("kind: 'refuel'") &&
  scene.includes("kind: 'pumpfill'") && scene.includes('hotwireChance(lv)') &&
  scene.includes('VEHICLES.siphonUnits') && scene.includes('roomForDef'), '');
check('MapScene car keys: T trunk, R repair, F siphon (falls through from dismantle), L hotwire — all guarded when a panel is open',
  scene.includes('tryOpenTrunk()') && scene.includes('tryRepair()') &&
  scene.includes('trySiphon()') && scene.includes('tryHotwire()'), '');
check('MapScene trunk: openCar container in the inventory panel, trunk capacity enforced on transfer, auto-close when walking away',
  scene.includes('openCar') && scene.includes('trunkCapacity(car.type)') &&
  scene.includes('Cốp xe đã đầy') && scene.includes('containerItems'), '');
check('MapScene isBlocked treats cars as solid obstacles (pedestrians + zombies walk around them) with ignoreCar for the driven car',
  scene.includes('private isBlocked(x: number, y: number, ignoreCar?: CarState)') &&
  scene.includes('pointInCar(x, y, c, 0.15)'), '');
check('MapScene draws cars (rotated box, damage darkening, headlights) + pumps + the headlight cone at night, and hides the ninja while driving',
  scene.includes('drawCar(gg, it.car)') && scene.includes('drawPump(gg, it.pump)') &&
  scene.includes('drawHeadlights') && scene.includes('if (!this.driving) items.push({ depth: pDepth'), '');
// uiux-hud: the driving status lines moved to drivingLines() in
// src/uilayout.ts (the scene passes driving data); the driving-keys
// line is gone — the hint bar carries the keys (hintBarText, driving).
const uiLayoutSrc = readFileSync('src/uilayout.ts', 'utf8');
check('MapScene HUD shows the driving status (speed, fuel, engine, body, lights) + driving keys, and fuel/parts/spare tires in the info block',
  scene.includes('driving: this.driving') && uiLayoutSrc.includes('Xe: ${d.name} — ${d.kmh} km/h') &&
  uiLayoutSrc.includes('Xăng ${Math.floor(d.fuel)}/${d.fuelCap}L') && uiLayoutSrc.includes('W ga · S phanh/lùi') &&
  scene.includes('Xăng: ${gasN} can') && scene.includes('Phụ tùng: ${carPartsN}'), '');
// uiux-hud: the panel height formula moved to skillsPanelLayout()
// in uilayout.ts (one-col height still grows with the skill list).
check('MapScene skills panel lists Mechanics (17 skills, GĐ11 adds Aiming + Reloading, GĐ14 adds Electrical + Metalworking + Tailoring, GĐ15 adds Trapping) with its hotwire/repair effect line',
  scene.includes("'mechanics', // GĐ9") && scene.includes('hotwireChance(lv)') &&
  uiLayoutSrc.includes('const oneColH = 44 + skillCount * SKILLS_ROW_H + 52'), '');
check('MapScene headlights cut the night darkness by 0.3 while driving with the lights on',
  scene.includes('this.driving.lights') && scene.includes('dark -= 0.3'), '');
check('MapScene interact: cars (E to enter) and pumps (E to fill cans) join the nearest-interactable prompt — outdoors only (no reaching a car through a house wall)',
  scene.includes("kind: 'car'") && scene.includes("kind: 'pump'") &&
  scene.includes('enterCar(t.car)') && scene.includes('fillAtPump(t.pump)') &&
  scene.includes('if (this.currentBuilding < 0) {'), '');
check('items.ts: car parts / scrap metal / spare tires are lootable from shelves, desks and counters',
  readFileSync('src/items.ts', 'utf8').includes('car_parts') &&
  readFileSync('src/items.ts', 'utf8').includes('spare_tire') &&
  readFileSync('src/items.ts', 'utf8').includes('scrap_metal'), '');
check('check-entry.ts re-exports vehicles so the bundle covers it',
  readFileSync('scripts/check-entry.ts', 'utf8').includes("from '../src/vehicles'"), '');

// --- summary ----------------------------------------------------------------------------------
try { unlinkSync(out); } catch { /* already gone */ }
console.log(fail === 0 ? '\nGĐ9 ALL OK' : `\nGĐ9 ${fail} FAILURES`);
process.exit(fail === 0 ? 0 : 1);
