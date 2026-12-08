// GĐ9 — Xe cộ (kiểu Project Zomboid).
// Pure TypeScript so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Cars park at the roadside (offset from the road centreline, aligned
//   with the road direction), never inside a building or in water, never
//   blocking the whole road. Types are Zomboid-plausible: sedan /
//   hatchback / van / truck, each with its own trunk capacity, top
//   speed and fuel tank.
// - A car needs fuel + a working engine. The key is in the ignition
//   (starts freely), in the glovebox (found on first entry) or missing
//   (hotwire: Zomboid needs Electrical 1 + Mechanics 2 — this game
//   lets either skill open the car: Mechanics 1 (GĐ9) or Electrical 1
//   (GĐ14); the chance/time use the higher of the two levels, and a
//   failed hotwire makes noise).
// - Fuel: gasoline is 1 unit per can (GĐ8 item, 1.0 kg). Driving burns
//   fuel per metre; siphoning moves fuel from another car into cans;
//   gas stations (real OSM `amenity=fuel` POIs) refuel the car directly
//   or fill cans on foot, from a finite station supply.
// - Mechanics (new skill, 0-10): repairs scale with level, hotwiring
//   gets easier, repair work gets faster. XP by repairing, hotwiring
//   and siphoning.
// - Running over zombies: damage scales with speed, the car takes body
//   damage too, it is loud (crash noise), and a hard hit can flatten a
//   tire. A wrecked car (body 0) cannot be driven.
// - Trunk: a storage container with a weight capacity by car type
//   (sedan 30 / hatchback 25 / van 60 / truck 80 kg).

import { itemDef, type ItemInstance } from './items';
// GĐ57: per-part car condition — battery / tire tread / brakes.
// carparts.ts is pure and imports nothing from the game, so this
// import cannot cycle (it only exports numbers + pure functions).
import {
  type CarPartState,
} from './carparts';

export type CarType = 'sedan' | 'hatchback' | 'van' | 'truck';

export interface CarTypeStats {
  /** m */
  length: number;
  /** m */
  width: number;
  /** kg the trunk holds */
  trunkKg: number;
  /** m/s top speed with a perfect engine */
  topSpeed: number;
  /** m/s^2 acceleration with a perfect engine */
  accel: number;
  /** fuel tank capacity (gasoline units) */
  fuelCap: number;
  /** spawn weight */
  spawnWeight: number;
  /** Vietnamese name */
  name: string;
}

export const CAR_TYPES: Record<CarType, CarTypeStats> = {
  // Zomboid-plausible: a family sedan is the all-rounder, a hatchback
  // is small and nimble, a van carries a lot, a truck carries the most
  // but is slow. Tank sizes are real-world-ish (35-70 L).
  sedan: { length: 4.5, width: 1.9, trunkKg: 30, topSpeed: 28, accel: 6, fuelCap: 40, spawnWeight: 0.45, name: 'Xe sedan' },
  hatchback: { length: 3.9, width: 1.8, trunkKg: 25, topSpeed: 26, accel: 6.5, fuelCap: 35, spawnWeight: 0.25, name: 'Xe hatchback' },
  van: { length: 5.2, width: 2.1, trunkKg: 60, topSpeed: 24, accel: 4.5, fuelCap: 60, spawnWeight: 0.2, name: 'Xe van' },
  truck: { length: 6.5, width: 2.3, trunkKg: 80, topSpeed: 22, accel: 4, fuelCap: 70, spawnWeight: 0.1, name: 'Xe tải' },
};

/** Where this car's key is (Zomboid: ignition / glovebox / missing). */
export type CarKeyKind = 'ignition' | 'glovebox' | 'none';

export interface CarState extends CarPartState {
  x: number;
  y: number;
  /** heading, radians (0 = +x east, world coords) */
  angle: number;
  /** m/s, signed (forward positive, reverse negative) */
  speed: number;
  type: CarType;
  /** 0-100 engine condition */
  engine: number;
  /** 0-100 body condition */
  body: number;
  /** gasoline units in the tank */
  fuel: number;
  locked: boolean;
  keyKind: CarKeyKind;
  /** the player can start this car (ignition cars start true; a
   * glovebox key is found on first entry; a hotwire sets it too) */
  hasKey: boolean;
  hotwired: boolean;
  /** engine currently running */
  started: boolean;
  lights: boolean;
  /** flat tires (0-4): each one cuts top speed 15% */
  flatTires: number;
  /** GĐ72: car-window glass HP (undefined = old spawn / old save: intact).
   * 0 = smashed — zombies can bite the driver through the open frame,
   * rain leaks in while driving. Not repairable in this phase. */
  windowHp?: number;
  /** GĐ72: the "zombie đang đập kính xe!" warning already shown once */
  windowWarned?: boolean;
  /** GĐ83: điểm thân đã mất do rỉ (undefined = xe cũ, migrate về 0) */
  rust?: number;
  /** GĐ83: ngày game cuối cùng đã chốt rỉ (undefined = xe cũ, migrate về 1) */
  rustDay?: number;
  /** GĐ83: ngày game cuối cùng xe được lái — ngày đó không rỉ */
  lastDrivenDay?: number;
  /** trunk contents (persist with the car for the run) */
  trunk: ItemInstance[];
  /** body-damage warning already shown (< 30 body) */
  lowWarned: boolean;
  /** body colour (hex) */
  color: number;
}

export const VEHICLES = {
  /** cars spawned per run on the ~2km² map (Zomboid-like density) */
  targetCount: 48,
  /** min distance between two parked cars */
  minSpacing: 20,
  /** accept probability per roadside candidate */
  acceptProb: 0.3,
  /** sampling step along a road (m) */
  sampleStep: 40,
  /** roadside offset from the road centreline: half the road width + this */
  sideOffset: 1.3,
  /** never spawn a car this close to the player spawn */
  minPlayerDist: 60,
  /** fuel burned per metre driven (40 L tank = 4000 m, ~2.4 map crossings) */
  fuelPerMetre: 0.01,
  /** fuel burned per second while the engine idles */
  fuelIdlePerSec: 0.001,
  /** max reverse speed (m/s) */
  maxReverse: 5,
  /** braking deceleration (m/s^2) */
  brakeDecel: 10,
  /** rolling resistance (m/s^2) + quadratic drag coefficient */
  rollingDrag: 0.6,
  dragCoeff: 0.004,
  /** steering: max turn rate (rad/s) at full speed factor */
  turnRate: 1.6,
  /** speed (m/s) at which steering reaches full effect */
  steerFullSpeed: 8,
  /** engine start: below this condition the engine may fail to start */
  startFailBelow: 20,
  /** ...with this failure chance per attempt */
  startFailChance: 0.3,
  /** hotwire: base time (s) before the Mechanics speed-up */
  hotwireTimeSec: 15,
  /** siphon: time (s) to transfer up to this many units */
  siphonTimeSec: 20,
  siphonUnits: 10,
  /** pump fill on foot: time (s) to fill up to this many cans */
  pumpFillTimeSec: 10,
  pumpFillUnits: 5,
  /** refuel while driving: seconds per 10 units pumped */
  refuelSecPer10: 2,
  /** gas station supply per station (units) */
  stationSupply: 500,
  /** repair: base time (s) before the Mechanics speed-up */
  repairEngineTimeSec: 30,
  repairBodyTimeSec: 20,
  repairTireTimeSec: 15,
  /** repair: engine +8 + 2/level (1 car part), body +10 + 2/level (2 scrap) */
  repairEngineBase: 8,
  repairBodyBase: 10,
  repairPerLevel: 2,
  scrapPerBodyRepair: 2,
  /** run-over: zombie damage = 20 + 3 * speed; car body = 3 + 0.3 * speed */
  runOverBase: 20,
  runOverPerSpeed: 3,
  runOverBodyBase: 3,
  runOverBodyPerSpeed: 0.3,
  /** run-over jolt: player takes this HP above this speed */
  joltSpeed: 12,
  joltDamage: 2,
  /** a hard run-over (above this speed) has this chance to flatten a tire */
  tireFlatSpeed: 15,
  tireFlatChance: 0.15,
  /** zombie bites on the car use the zombie's own attack damage */
  /** car-car collision: body damage = 2 + 0.4 * speed (both cars) */
  carCrashBase: 2,
  carCrashPerSpeed: 0.4,
  /** wall hit: body damage = 1.5 * speed */
  wallCrashPerSpeed: 1.5,
  /** a wrecked car (body 0) ejects the player; below this body the
   * "xe đang hỏng nặng" warning shows once */
  lowBodyWarnAt: 30,
} as const;

// --- hotwire / repair (Mechanics) --------------------------------------------
/** Hotwiring needs Mechanics 1 (GĐ9; GĐ14 adds the Electrical 1 path —
 * see canHotwireEither in electrical.ts). Kept as-is: check_phase9
 * pins the single-skill gate. */
export function canHotwire(mechanicsLevel: number): boolean {
  return mechanicsLevel >= 1;
}

/** Hotwire success chance: 32% at level 1, 60% at 5, 95% at 10 (cap). */
export function hotwireChance(mechanicsLevel: number): number {
  return Math.min(0.95, 0.25 + 0.07 * mechanicsLevel);
}

/** Repair work gets faster with Mechanics: -5% / level (floor x0.6). */
export function mechanicsTimeMult(mechanicsLevel: number): number {
  return Math.max(0.6, 1 - 0.05 * mechanicsLevel);
}

/** Engine condition restored by one repair (+8 + 2/level). */
export function engineRepairAmount(mechanicsLevel: number): number {
  return VEHICLES.repairEngineBase + VEHICLES.repairPerLevel * mechanicsLevel;
}

/** Body condition restored by one repair (+10 + 2/level). */
export function bodyRepairAmount(mechanicsLevel: number): number {
  return VEHICLES.repairBodyBase + VEHICLES.repairPerLevel * mechanicsLevel;
}

// --- trunk ---------------------------------------------------------------------
/** Weight (kg) of everything in the trunk. */
export function trunkWeight(car: CarState): number {
  let w = 0;
  for (const it of car.trunk) w += itemDef(it).weight;
  return Math.round(w * 100) / 100;
}
