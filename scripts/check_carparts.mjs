// GĐ57 logic self-check (node, no browser): bundles src/carparts.ts,
// src/vehicles.ts, src/items.ts and src/skills.ts with esbuild and
// asserts the per-part car condition — battery (start failures,
// self-discharge, charging, swap), tire tread (top speed, grip, wear),
// brakes (deceleration, stopping distance, wear), engine wear sink,
// spawn ranges, loot, repair priority/gates, save migration, and that
// the old GĐ9 numbers are unchanged for cars without the new fields.
// Run: node scripts/check_carparts.mjs
import { tmpdir as __checkTmpdir } from 'node:os';
import { join as __checkJoin } from 'node:path';
import { pathToFileURL as __checkFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import { writeFileSync, unlinkSync, readFileSync } from 'node:fs';

const out = __checkJoin(__checkTmpdir(), 'carparts-bundle.mjs');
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
  CARPARTS,
  batteryStartFailChance,
  tireTopSpeedMult,
  tireGrip,
  brakeDecelFor,
  brakingDistance,
  canSwapBattery,
  canReplaceBrakes,
  migrateCarParts,
  rollCarParts,
  applyDriveWear,
  applyRunOverWear,
  applyBatterySelfDischarge,
  batteryChargePerSec,
  // GĐ9 (old behaviour must not move)
  CAR_TYPES,
  carTopSpeed,
  carAccel,
  carCanDrive,
  driveStep,
  rollCarType,
  spawnCars,
  ITEM_DEFS,
  makeItem,
  rollLoot,
  LOOT_TABLES,
  WORKSHOP_LOOT,
  mulberry32,
} = M;

const sceneSrc = readFileSync('src/scenes/MapScene.ts', 'utf8');
const vehiclesSrc = readFileSync('src/vehicles.ts', 'utf8');
const uiSrc = readFileSync('src/uilayout.ts', 'utf8');

// --- audit: what the old code had (and what GĐ57 adds) -----------------------
// Old: engine / body / fuel / flatTires only. New: battery / tireWear /
// brakes on every spawned car, in the documented ranges.
{
  const map = JSON.parse(readFileSync('public/maps/hoang-cau.json', 'utf8'));
  const cars = spawnCars(map, mulberry32(20260909), 17, 5);
  check('spawnCars: every car has battery 25-90, tireWear 40-100, brakes 30-100, batteryDay 1',
    cars.length > 20 &&
    cars.every((c) => c.battery >= 25 && c.battery <= 90 && c.tireWear >= 40 && c.tireWear <= 100 &&
      c.brakes >= 30 && c.brakes <= 100 && c.batteryDay === 1),
    `${cars.length} cars, e.g. ${JSON.stringify(cars[0] && { b: cars[0].battery, t: cars[0].tireWear, br: cars[0].brakes })}`);
  check('spawnCars: the old fields are unchanged (engine 30-100, body 40-100, 0-1 flat tires)',
    cars.every((c) => c.engine >= 30 && c.engine <= 100 && c.body >= 40 && c.body <= 100 && c.flatTires >= 0 && c.flatTires <= 1),
    '');
}

// --- battery: start failure ----------------------------------------------------
check('batteryStartFailChance: 0 at 100% charge, 25% at 50%, 50% at 0%',
  approx(batteryStartFailChance(100), 0) && approx(batteryStartFailChance(50), 0.25) &&
  approx(batteryStartFailChance(0), 0.5),
  `${batteryStartFailChance(100)}/${batteryStartFailChance(50)}/${batteryStartFailChance(0)}`);
check('battery crank cost is 1% per attempt (CARPARTS.batteryCrankCost)',
  CARPARTS.batteryCrankCost === 1, String(CARPARTS.batteryCrankCost));
check('carCanDrive: a dead battery (0%) cannot drive; 50% can',
  !carCanDrive({ type: 'sedan', fuel: 10, engine: 50, body: 50, battery: 0 }) &&
  carCanDrive({ type: 'sedan', fuel: 10, engine: 50, body: 50, battery: 50 }),
  '');
check('carCanDrive: a car without the new fields still drives (battery defaults to 100)',
  carCanDrive({ type: 'sedan', fuel: 10, engine: 50, body: 50 }),
  '');

// --- battery: self-discharge + charging ---------------------------------------
{
  const car = { battery: 60, batteryDay: 1 };
  const lost = applyBatterySelfDischarge(car, 11);
  check('applyBatterySelfDischarge: 10 parked days drain 3% (0.3%/day) and stamp batteryDay',
    approx(lost, 3) && approx(car.battery, 57) && car.batteryDay === 11,
    `lost ${lost}, battery ${car.battery}, day ${car.batteryDay}`);
  const lost2 = applyBatterySelfDischarge(car, 11);
  check('applyBatterySelfDischarge: same day drains nothing',
    approx(lost2, 0) && approx(car.battery, 57), String(lost2));
  const dead = { battery: 1, batteryDay: 1 };
  applyBatterySelfDischarge(dead, 101);
  check('applyBatterySelfDischarge: charge never goes below 0',
    approx(dead.battery, 0), String(dead.battery));
  check('batteryChargePerSec: +3%/game-hour = 0.02%/real second (1 game-hour = 150 real s)',
    approx(batteryChargePerSec(), 0.02), String(batteryChargePerSec()));
}

// --- battery: swap gates --------------------------------------------------------
check('canSwapBattery: needs Mechanics 1 AND Electrical 1 (B41 install gate)',
  canSwapBattery(1, 1) && !canSwapBattery(0, 1) && !canSwapBattery(1, 0) && !canSwapBattery(0, 0),
  '');
check('canReplaceBrakes: needs Mechanics 2 (B41)',
  canReplaceBrakes(2) && canReplaceBrakes(10) && !canReplaceBrakes(1),
  '');

// --- tires: top speed + grip ----------------------------------------------------
check('tireTopSpeedMult: new tread = 1, 1 flat = 0.85, 4 flats = 0.4, bald tread = 0.75, 4 flats + bald = 0.3',
  approx(tireTopSpeedMult(0, 100), 1) && approx(tireTopSpeedMult(1, 100), 0.85) &&
  approx(tireTopSpeedMult(4, 100), 0.4) && approx(tireTopSpeedMult(0, 0), 0.75) &&
  approx(tireTopSpeedMult(4, 0), 0.3),
  [tireTopSpeedMult(0, 100), tireTopSpeedMult(1, 100), tireTopSpeedMult(4, 100), tireTopSpeedMult(0, 0), tireTopSpeedMult(4, 0)].join('/'));
check('tireGrip: 1.0 with new tread, 0.85 at 50%, 0.7 bald',
  approx(tireGrip(100), 1) && approx(tireGrip(50), 0.85) && approx(tireGrip(0), 0.7),
  `${tireGrip(100)}/${tireGrip(50)}/${tireGrip(0)}`);
check('carTopSpeed: perfect sedan still 28; bald tread 21; 1 flat + bald 17.85 (old numbers preserved at tread 100)',
  approx(carTopSpeed({ type: 'sedan', engine: 100, flatTires: 0 }), 28) &&
  approx(carTopSpeed({ type: 'sedan', engine: 100, flatTires: 0, tireWear: 0 }), 21) &&
  approx(carTopSpeed({ type: 'sedan', engine: 100, flatTires: 1, tireWear: 0 }), 17.85),
  [carTopSpeed({ type: 'sedan', engine: 100, flatTires: 0 }), carTopSpeed({ type: 'sedan', engine: 100, flatTires: 0, tireWear: 0 }), carTopSpeed({ type: 'sedan', engine: 100, flatTires: 1, tireWear: 0 })].join('/'));

// --- brakes: deceleration + stopping distance -----------------------------------
check('brakeDecelFor: 10 m/s² with new pads, 7 at 50%, 4 fully worn',
  approx(brakeDecelFor(100), 10) && approx(brakeDecelFor(50), 7) && approx(brakeDecelFor(0), 4),
  `${brakeDecelFor(100)}/${brakeDecelFor(50)}/${brakeDecelFor(0)}`);
check('brakingDistance: from 20 m/s, 20m with new pads, 50m fully worn (v²/2a)',
  approx(brakingDistance(20, 100), 20) && approx(brakingDistance(20, 0), 50),
  `${brakingDistance(20, 100)}/${brakingDistance(20, 0)}`);

// --- driveStep: old numbers preserved, new parts bite ---------------------------
{
  const base = { x: 0, y: 0, angle: 0, speed: 0, type: 'sedan', engine: 100, flatTires: 0, started: true, fuel: 10, body: 100 };
  const stop = driveStep({ ...base, speed: 10 }, { throttle: false, brake: true, steer: 0 }, 1);
  check('driveStep brake with new pads: 10 m/s stops to ~0 in 1s (old behaviour, brakes default 100)',
    stop.speed >= 0 && stop.speed < 1, String(stop.speed));
  const stopWorn = driveStep({ ...base, speed: 10, brakes: 0 }, { throttle: false, brake: true, steer: 0 }, 1);
  check('driveStep brake with fully worn pads: 10 m/s only drops to ~5.3 in 1s (brake 4 m/s²)',
    stopWorn.speed > 4 && stopWorn.speed < 6, String(stopWorn.speed));
  const turn = driveStep({ ...base, speed: 10 }, { throttle: false, brake: false, steer: 1 }, 1);
  check('driveStep steering with new tread: full turn ~1.6 rad/s (old behaviour, tread default 100)',
    turn.angle > 1 && turn.angle < 1.8, String(turn.angle));
  const turnBald = driveStep({ ...base, speed: 10, tireWear: 0 }, { throttle: false, brake: false, steer: 1 }, 1);
  check('driveStep steering with bald tread: only ~1.12 rad/s (0.7x grip — the car wallows)',
    turnBald.angle > 0.9 && turnBald.angle < 1.3, String(turnBald.angle));
}

// --- wear: driving / run-overs ---------------------------------------------------
{
  const car = { engine: 100, tireWear: 100, brakes: 100 };
  applyDriveWear(car, 1000, true, 20, 10);
  check('applyDriveWear: 1000m + 10s hard braking — engine 99.8, tread 99.5, brakes 99.4',
    approx(car.engine, 99.8) && approx(car.tireWear, 99.5) && approx(car.brakes, 99.4),
    JSON.stringify(car));
  const car2 = { engine: 100, tireWear: 100, brakes: 100 };
  applyDriveWear(car2, 1000, false, 20, 10);
  check('applyDriveWear: not braking leaves the brakes alone',
    approx(car2.brakes, 100) && approx(car2.engine, 99.8) && approx(car2.tireWear, 99.5),
    JSON.stringify(car2));
  const car3 = { engine: 100, tireWear: 100, brakes: 100 };
  applyDriveWear(car3, 0, true, 0.4, 10);
  check('applyDriveWear: braking below 0.5 m/s does not wear the pads',
    approx(car3.brakes, 100), String(car3.brakes));
  const car4 = { engine: 100, tireWear: 100 };
  applyRunOverWear(car4, 10);
  check('applyRunOverWear at 10 m/s: tread -1%, engine untouched',
    approx(car4.tireWear, 99) && approx(car4.engine, 100), JSON.stringify(car4));
  applyRunOverWear(car4, 20);
  check('applyRunOverWear at 20 m/s: tread -1% more, engine -1%',
    approx(car4.tireWear, 98) && approx(car4.engine, 99), JSON.stringify(car4));
  const car5 = { engine: 0.5, tireWear: 0.5, brakes: 0.5 };
  applyDriveWear(car5, 100000, true, 20, 100000);
  applyRunOverWear(car5, 20);
  check('wear never drives a part below 0',
    car5.engine === 0 && car5.tireWear === 0 && car5.brakes === 0, JSON.stringify(car5));
}

// --- migration: old cars / old saves ----------------------------------------------
{
  const old = { engine: 50, body: 50, flatTires: 0 };
  migrateCarParts(old);
  check('migrateCarParts: a pre-GĐ57 car gets mid defaults (battery 60, day 1, tread 70, brakes 70)',
    old.battery === 60 && old.batteryDay === 1 && old.tireWear === 70 && old.brakes === 70,
    JSON.stringify(old));
  const kept = { battery: 20, batteryDay: 5, tireWear: 90, brakes: 10 };
  migrateCarParts(kept);
  check('migrateCarParts: existing part values are never overwritten',
    kept.battery === 20 && kept.batteryDay === 5 && kept.tireWear === 90 && kept.brakes === 10,
    JSON.stringify(kept));
  const rng = mulberry32(99);
  let lo = { battery: 100, tireWear: 100, brakes: 100 };
  let hi = { battery: 0, tireWear: 0, brakes: 0 };
  for (let i = 0; i < 2000; i++) {
    const p = rollCarParts(rng);
    lo.battery = Math.min(lo.battery, p.battery);
    hi.battery = Math.max(hi.battery, p.battery);
    lo.tireWear = Math.min(lo.tireWear, p.tireWear);
    hi.tireWear = Math.max(hi.tireWear, p.tireWear);
    lo.brakes = Math.min(lo.brakes, p.brakes);
    hi.brakes = Math.max(hi.brakes, p.brakes);
  }
  check('rollCarParts: battery 25-90, tread 40-100, brakes 30-100 over 2000 rolls',
    lo.battery >= 25 && hi.battery <= 90 && lo.tireWear >= 40 && hi.tireWear <= 100 &&
    lo.brakes >= 30 && hi.brakes <= 100,
    JSON.stringify({ lo, hi }));
}

// --- items + loot -------------------------------------------------------------------
check('ITEM_DEFS: car_battery (10 kg) and brake_pads (0.5 kg) exist as misc items',
  ITEM_DEFS.car_battery && ITEM_DEFS.car_battery.weight === 10 && ITEM_DEFS.car_battery.kind === 'misc' &&
  ITEM_DEFS.brake_pads && ITEM_DEFS.brake_pads.weight === 0.5 && ITEM_DEFS.brake_pads.kind === 'misc',
  `${ITEM_DEFS.car_battery?.weight}/${ITEM_DEFS.brake_pads?.weight}`);
check('loot tables: shelf, trunk and WORKSHOP_LOOT all carry car_battery + brake_pads',
  ['shelf', 'trunk'].every((t) => LOOT_TABLES[t].entries.some((e) => e.id === 'car_battery') &&
    LOOT_TABLES[t].entries.some((e) => e.id === 'brake_pads')) &&
  WORKSHOP_LOOT.entries.some((e) => e.id === 'car_battery') &&
  WORKSHOP_LOOT.entries.some((e) => e.id === 'brake_pads'),
  '');
{
  const rng = mulberry32(7);
  let sawBattery = 0;
  let sawPads = 0;
  for (let i = 0; i < 2000; i++) {
    for (const it of rollLoot('trunk', rng)) {
      if (it.defId === 'car_battery') sawBattery++;
      if (it.defId === 'brake_pads') sawPads++;
    }
  }
  check('rollLoot(trunk): car batteries and brake pads actually roll (2000 trunks)',
    sawBattery > 20 && sawPads > 20, `battery ${sawBattery}, pads ${sawPads}`);
  const b = makeItem('car_battery');
  check('makeItem(car_battery): a looted battery starts fully charged (condition 100)',
    b.condition === 100, String(b.condition));
}

// --- scene wiring (source checks) ----------------------------------------------------
check('MapScene tryStartEngine: dead battery blocks the crank, weak battery may fail (batteryStartFailChance)',
  sceneSrc.includes('Ắc-quy đã chết') && sceneSrc.includes('batteryStartFailChance('),
  '');
check('MapScene enterCar: battery self-discharge is applied on entry (applyBatterySelfDischarge)',
  sceneSrc.includes('applyBatterySelfDischarge(car, dayNow)'),
  '');
check('MapScene drive loop: parts wear with distance/braking (applyDriveWear) and the alternator charges (batteryChargePerSec)',
  sceneSrc.includes('applyDriveWear(car, step.moved, input.brake') &&
  sceneSrc.includes('batteryChargePerSec() * dt'),
  '');
check('MapScene runOverZombie: running over wears tread + engine (applyRunOverWear)',
  sceneSrc.includes('applyRunOverWear(car, speed)'),
  '');
check("MapScene TimedAction: repairWhat gains 'battery' and 'brakes'",
  sceneSrc.includes("repairWhat?: 'engine' | 'body' | 'tire' | 'weldBody' | 'battery' | 'brakes'"),
  '');
{
  const repair = sceneSrc.slice(sceneSrc.indexOf('private tryRepair'), sceneSrc.indexOf('private tryRefuel'));
  const iBat = repair.indexOf("repairWhat: 'battery'");
  const iBrk = repair.indexOf("repairWhat: 'brakes'");
  const iTire = repair.indexOf("repairWhat: 'tire'");
  const iBody = repair.indexOf("repairWhat: 'body'");
  check('tryRepair priority: engine, then battery, then brakes, then tire, then body',
    repair.indexOf("repairWhat: 'engine'") >= 0 && iBat > 0 && iBrk > iBat && iTire > iBrk && iBody > iTire,
    `${iBat}/${iBrk}/${iTire}/${iBody}`);
  check('tryRepair: battery swap needs the 50% threshold + Mechanics 1 + Electrical 1 (canSwapBattery)',
    repair.includes('CARPARTS.batterySwapBelow') && repair.includes('canSwapBattery(lv, elec)'),
    '');
  check('tryRepair: worn tread (not just flats) offers a tire change',
    repair.includes('(car.tireWear ?? 100) < 100'),
    '');
}
check('completeTimed battery swap: fits the best-charged spare, old battery back with its charge (condition)',
  sceneSrc.includes("spares.sort((a, b) => b.it.condition - a.it.condition)") &&
  sceneSrc.includes('old.condition = oldCharge'),
  '');
check('completeTimed brakes: brake pads consumed, brakes back to 100',
  sceneSrc.includes("repairWhat === 'brakes'") && sceneSrc.includes('car.brakes = 100'),
  '');
check('completeTimed tire: a flat is replaced first, otherwise the tread is restored to 100',
  sceneSrc.includes('car.tireWear = 100'),
  '');
check('MapScene save: old cars are migrated on load (migrateCarParts in applySaveData + legacy restore)',
  (sceneSrc.match(/migrateCarParts\(/g) || []).length >= 2,
  String((sceneSrc.match(/migrateCarParts\(/g) || []).length));
check('MapScene driving HUD: battery / tread / brakes ride in the driving block',
  sceneSrc.includes('battery: Math.round(this.driving.battery') &&
  sceneSrc.includes('tireWear: Math.round(this.driving.tireWear') &&
  sceneSrc.includes('brakes: Math.round(this.driving.brakes'),
  '');
check('itemLabel: a car battery shows its charge (Sạc X%)',
  sceneSrc.includes("inst.defId === 'car_battery'") && sceneSrc.includes('(Sạc '),
  '');
check('uilayout drivingLines: worn parts get a line only below 50% (Ắc-quy / Gai lốp / Phanh)',
  uiSrc.includes("extra.push(`Ắc-quy ${Math.round(d.battery ?? 0)}%`)") &&
  uiSrc.includes("extra.push(`Gai lốp ${Math.round(d.tireWear ?? 0)}%`)") &&
  uiSrc.includes("extra.push(`Phanh ${Math.round(d.brakes ?? 0)}%`)"),
  '');
check('vehicles.ts: spawnCars rolls the new parts (rollCarParts) and driveStep uses brakeDecelFor + tireGrip',
  vehiclesSrc.includes('rollCarParts(rng)') &&
  vehiclesSrc.includes('brakeDecelFor(car.brakes ?? 100)') &&
  vehiclesSrc.includes('tireGrip(car.tireWear ?? 100)'),
  '');

unlinkSync(out);
if (fail > 0) {
  console.log(`\n${fail} CARPARTS CHECK(S) FAILED`);
  process.exit(1);
} else {
  console.log('\nALL CARPARTS CHECKS PASSED');
}
