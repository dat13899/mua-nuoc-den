// GĐ9 — Xe cộ (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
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

import { itemDef, rollLoot, type ItemInstance } from './items';
import type { GameMap } from './mapData';
import { mulberry32, pointInPoly } from './iso';
import { insideAnyWater } from './zombies';
// GĐ57: per-part car condition — battery / tire tread / brakes.
// carparts.ts is pure and imports nothing from the game, so this
// import cannot cycle (it only exports numbers + pure functions).
import {
  brakeDecelFor,
  rollCarParts,
  tireGrip,
  tireTopSpeedMult,
  type CarPartState,
} from './carparts';
// GĐ72: car windows — one glass state per car (see carwindows.ts).
import { CAR_WINDOW_HP } from './carwindows';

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

export const CAR_TYPE_IDS: CarType[] = ['sedan', 'hatchback', 'van', 'truck'];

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

// --- derived car numbers -----------------------------------------------------
/** Top speed (m/s) for a car in its current condition. */
export function carTopSpeed(car: CarState): number {
  const t = CAR_TYPES[car.type];
  const engineMult = 0.5 + 0.5 * (car.engine / 100);
  // GĐ57: lốp xì -15% mỗi cái + gai mòn thêm tới -25% (gai mới = như cũ).
  const tireMult = tireTopSpeedMult(car.flatTires, car.tireWear ?? 100);
  return t.topSpeed * engineMult * tireMult;
}

/** Acceleration (m/s^2) for a car in its current condition. */
export function carAccel(car: CarState): number {
  const t = CAR_TYPES[car.type];
  return t.accel * (0.6 + 0.4 * (car.engine / 100));
}

/** Fuel burned for driving `distanceM` metres. */
export function fuelForDistance(distanceM: number): number {
  return distanceM * VEHICLES.fuelPerMetre;
}

/** True when the car can move at all (fuel + a living engine + a body
 * + a battery with charge — a dead battery cannot crank, GĐ57). */
export function carCanDrive(car: CarState): boolean {
  return car.fuel > 0 && car.engine > 0 && car.body > 0 && (car.battery ?? 100) > 0;
}

export function carWrecked(car: CarState): boolean {
  return car.body <= 0;
}

// --- geometry: a rotated rectangle -------------------------------------------
/** The 4 corners of the car's footprint (world coords). */
export function carCorners(car: { x: number; y: number; angle: number; type: CarType }): [number, number][] {
  const t = CAR_TYPES[car.type];
  const hl = t.length / 2;
  const hw = t.width / 2;
  const c = Math.cos(car.angle);
  const s = Math.sin(car.angle);
  const corners: [number, number][] = [];
  for (const [lx, ly] of [
    [hl, hw],
    [hl, -hw],
    [-hl, -hw],
    [-hl, hw],
  ] as [number, number][]) {
    corners.push([car.x + lx * c - ly * s, car.y + lx * s + ly * c]);
  }
  return corners;
}

/** True if the point is inside the car's footprint (margin grows it). */
export function pointInCar(
  x: number,
  y: number,
  car: { x: number; y: number; angle: number; type: CarType },
  margin = 0,
): boolean {
  const t = CAR_TYPES[car.type];
  const dx = x - car.x;
  const dy = y - car.y;
  const c = Math.cos(-car.angle);
  const s = Math.sin(-car.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) < t.length / 2 + margin && Math.abs(ly) < t.width / 2 + margin;
}

/** Distance from a point to the car's footprint (0 when inside). */
/** Distance from a point to the car's footprint (0 when inside). */
export function distToCarRect(
  x: number,
  y: number,
  car: { x: number; y: number; angle: number; type: CarType },
): number {
  const t = CAR_TYPES[car.type];
  const dx = x - car.x;
  const dy = y - car.y;
  const c = Math.cos(-car.angle);
  const s = Math.sin(-car.angle);
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const ex = Math.max(0, Math.abs(lx) - t.length / 2);
  const ey = Math.max(0, Math.abs(ly) - t.width / 2);
  return Math.hypot(ex, ey);
}

// GĐ48 — exit-spot search: the old exitCar only checked `isBlocked`
// when choosing where to step out, and buildings are hollow shells
// (only the 0.5m wall band blocks), so a spot inside a house interior
// passed `!isBlocked` and the player stepped out INTO the house —
// 7/100 sampled cars parked next to a house on the real map. The
// search below also requires `!insideBuilding`, and widens the ring
// when the 8 primary spots are all bad, instead of placing the player
// anywhere.
/**
 * The 8 primary exit spots around a car (same geometry exitCar has
 * always used: driver's side ±2.5m, rear/front ±4m, 4 diagonals — the
 * spots clear the longest car, 6.5m, and the widest, 2.3m).
 */
export function exitSpots(carX: number, carY: number, angle: number): [number, number][] {
  const fx = Math.cos(angle);
  const fy = Math.sin(angle);
  const px = -fy;
  const py = fx;
  return [
    [carX + px * 2.5, carY + py * 2.5],
    [carX - px * 2.5, carY - py * 2.5],
    [carX - fx * 4, carY - fy * 4],
    [carX + fx * 4, carY + fy * 4],
    [carX + px * 2.5 + fx * 2, carY + py * 2.5 + fy * 2],
    [carX - px * 2.5 - fx * 2, carY - py * 2.5 - fy * 2],
    [carX + px * 2.5 - fx * 2, carY + py * 2.5 - fy * 2],
    [carX - px * 2.5 + fx * 2, carY - py * 2.5 + fy * 2],
  ];
}

/** Ring radii tried around the car when the 8 primary spots are bad. */
export const EXIT_RING_MAX_RADIUS = 8;

/** First exit spot that is neither blocked nor inside a building: the
 * 8 primary spots first, then expanding rings (8 directions in the
 * car's frame, radius 3m up to `maxRadius`). Returns null when the car
 * is fully boxed in — the caller keeps the player in the car
 * (non-forced) or falls back to the nearest road point (wrecked). */
export function findExitSpot(
  carX: number,
  carY: number,
  angle: number,
  isBlocked: (x: number, y: number) => boolean,
  insideBuilding: (x: number, y: number) => boolean,
  maxRadius = EXIT_RING_MAX_RADIUS,
): { x: number; y: number } | null {
  const ok = (x: number, y: number): boolean => !isBlocked(x, y) && !insideBuilding(x, y);
  for (const [sx, sy] of exitSpots(carX, carY, angle)) {
    if (ok(sx, sy)) return { x: sx, y: sy };
  }
  for (let r = 3; r <= maxRadius; r++) {
    for (let k = 0; k < 8; k++) {
      const a = angle + (k * Math.PI) / 4;
      const x = carX + Math.cos(a) * r;
      const y = carY + Math.sin(a) * r;
      if (ok(x, y)) return { x, y };
    }
  }
  return null;
}

// --- driving kinematics (pure: no collision — the scene tests the move) -----
export interface DriveInput {
  /** W / Up held */
  throttle: boolean;
  /** S / Down held (brake while moving forward, reverse when stopped) */
  brake: boolean;
  /** -1 = left, 0 = straight, 1 = right */
  steer: number;
}

export interface DriveStep {
  x: number;
  y: number;
  angle: number;
  speed: number;
  /** metres travelled this step (for fuel) */
  moved: number;
}

/**
 * One arcade driving step: accelerate / brake / reverse / steer / drag.
 * The caller moves the car to (x, y) only if the rectangle there is
 * free; on a blocked move it keeps the old position and zeroes speed.
 */
export function driveStep(car: CarState, input: DriveInput, dt: number): DriveStep {
  const top = carTopSpeed(car);
  let speed = car.speed;
  let angle = car.angle;
  if (input.throttle && car.started) {
    speed += carAccel(car) * dt;
  } else if (input.brake) {
    if (speed > 0.5) {
      // GĐ57: braking force follows the brake pads (10 m/s² with new
      // pads, 4 m/s² when fully worn — the old constant is the 100% case).
      speed -= brakeDecelFor(car.brakes ?? 100) * dt; // braking
    } else {
      speed -= carAccel(car) * 0.5 * dt; // reversing (half the forward accel)
    }
  }
  // rolling resistance + quadratic drag always pull toward 0
  const drag = VEHICLES.rollingDrag + VEHICLES.dragCoeff * speed * speed;
  if (speed > 0) speed = Math.max(0, speed - drag * dt);
  else if (speed < 0) speed = Math.min(0, speed + drag * dt);
  speed = Math.max(-VEHICLES.maxReverse, Math.min(top, speed));
  // steering: less bite at low speed, reversed while backing up.
  // GĐ57: worn tread grips worse (0.7x at 0% tread — the car wallows).
  const steerFactor =
    Math.min(1, Math.abs(speed) / VEHICLES.steerFullSpeed) * tireGrip(car.tireWear ?? 100);
  angle += input.steer * VEHICLES.turnRate * steerFactor * Math.sign(speed || 1) * dt;
  const dx = Math.cos(angle) * speed * dt;
  const dy = Math.sin(angle) * speed * dt;
  return { x: car.x + dx, y: car.y + dy, angle, speed, moved: Math.abs(speed) * dt };
}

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

// --- running over zombies ------------------------------------------------------
/** Zombie damage from being run over at `speed` m/s. */
export function runOverDamage(speed: number): number {
  return VEHICLES.runOverBase + VEHICLES.runOverPerSpeed * speed;
}

/** Body damage the car takes from running over a zombie at `speed`. */
export function runOverBodyDamage(speed: number): number {
  return VEHICLES.runOverBodyBase + VEHICLES.runOverBodyPerSpeed * speed;
}

// --- trunk ---------------------------------------------------------------------
/** Weight (kg) of everything in the trunk. */
export function trunkWeight(car: CarState): number {
  let w = 0;
  for (const it of car.trunk) w += itemDef(it).weight;
  return Math.round(w * 100) / 100;
}

/** Trunk capacity (kg) by car type. */
export function trunkCapacity(type: CarType): number {
  return CAR_TYPES[type].trunkKg;
}

// --- spawning ------------------------------------------------------------------
const DRIVEABLE_ROADS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'service']);

/** Roll one car type from the spawn weights. */
export function rollCarType(rng: () => number): CarType {
  const r = rng();
  let acc = 0;
  for (const id of CAR_TYPE_IDS) {
    acc += CAR_TYPES[id].spawnWeight;
    if (r < acc) return id;
  }
  return 'sedan';
}

/** Roll where this car's key is: ignition 30% / glovebox 35% / none 35%. */
export function rollKeyKind(rng: () => number): CarKeyKind {
  const r = rng();
  if (r < 0.3) return 'ignition';
  if (r < 0.65) return 'glovebox';
  return 'none';
}

const CAR_COLORS = [0x7a2a2a, 0x2a4a7a, 0x3a5a3a, 0x8a8a8a, 0x6a6a2a, 0x4a3a6a, 0x9a7a3a, 0x2a6a6a];

/**
 * Spawn parked cars along the roadsides of the map. Candidates are
 * sampled every 40m along driveable roads, offset to one side of the
 * road (half the road width + 1.3m, so the car sits on the kerb, not
 * in the traffic lane), then accepted with probability 0.3 until the
 * target count is reached. A candidate is rejected when it is inside
 * a building or water, too close to another car, or too close to the
 * player spawn. Deterministic for a given seed (the scene passes a
 * seeded rng, so the layout is stable inside one run).
 */
export function spawnCars(
  map: GameMap,
  rng: () => number,
  playerX: number,
  playerY: number,
): CarState[] {
  // spatial grid over the buildings, so the inside-building test is
  // cheap (the map has ~2000 buildings; a linear scan per candidate
  // would be ~2000x slower)
  const CELL = 100;
  const grid = new Map<string, number[]>();
  map.buildings.forEach((b, i) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of b.poly) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    for (let gx = Math.floor(minX / CELL); gx <= Math.floor(maxX / CELL); gx++) {
      for (let gy = Math.floor(minY / CELL); gy <= Math.floor(maxY / CELL); gy++) {
        const k = `${gx},${gy}`;
        const list = grid.get(k) ?? [];
        list.push(i);
        grid.set(k, list);
      }
    }
  });
  const insideBuilding = (x: number, y: number): boolean => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const i of grid.get(`${gx},${gy}`) ?? []) {
          if (pointInPoly(x, y, map.buildings[i].poly)) return true;
        }
      }
    }
    return false;
  };

  // candidates: one per 40m of driveable road, roadside, road-aligned
  interface Cand { x: number; y: number; angle: number }
  const cands: Cand[] = [];
  for (const r of map.roads) {
    if (!DRIVEABLE_ROADS.has(r.type) || r.w < 4) continue;
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 1) continue;
      const dx = (x2 - x1) / len;
      const dy = (y2 - y1) / len;
      // roadside normal (left or right, picked per candidate below)
      const nx = -dy;
      const ny = dx;
      const steps = Math.max(1, Math.floor(len / VEHICLES.sampleStep));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const bx = x1 + (x2 - x1) * t;
        const by = y1 + (y2 - y1) * t;
        const side = rng() < 0.5 ? 1 : -1;
        const off = r.w / 2 + VEHICLES.sideOffset;
        cands.push({
          x: bx + nx * off * side,
          y: by + ny * off * side,
          angle: Math.atan2(dy, dx),
        });
      }
    }
  }
  // shuffle so the accepted cars spread across the map instead of
  // clustering on the first roads in the file
  for (let i = cands.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cands[i], cands[j]] = [cands[j], cands[i]];
  }

  const cars: CarState[] = [];
  const trunkRng = mulberry32(((rng() * 4294967296) >>> 0) ^ 0x5eed);
  for (const c of cands) {
    if (cars.length >= VEHICLES.targetCount) break;
    if (rng() > VEHICLES.acceptProb) continue;
    if (Math.hypot(c.x - playerX, c.y - playerY) < VEHICLES.minPlayerDist) continue;
    // too close to another parked car?
    if (cars.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < VEHICLES.minSpacing)) continue;
    const type = rollCarType(rng);
    const probe: CarState = {
      x: c.x,
      y: c.y,
      angle: c.angle + (rng() - 0.5) * 0.1,
      speed: 0,
      type,
      engine: 0,
      body: 0,
      fuel: 0,
      locked: false,
      keyKind: 'none',
      hasKey: false,
      hotwired: false,
      started: false,
      lights: false,
      flatTires: 0,
      // GĐ72: windows start intact (old saves migrate in migrateCarWindow).
      windowHp: CAR_WINDOW_HP,
      // GĐ83: new cars start rust-free; rustDay 1 = the car has been
      // sitting since day 1 (same precedent as batteryDay in GĐ57 —
      // a car first found on day 100 is already rusted + drained).
      rust: 0,
      rustDay: 1,
      trunk: [],
      lowWarned: false,
      color: CAR_COLORS[Math.floor(rng() * CAR_COLORS.length)],
    };
    // the whole footprint must be clear: all 4 corners outside
    // buildings and water (a car half-inside a house is not a car)
    const corners = carCorners(probe);
    let blocked = false;
    for (const [px, py] of corners) {
      if (insideBuilding(px, py) || insideAnyWater(map, px, py)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;
    const stats = CAR_TYPES[type];
    const keyKind = rollKeyKind(rng);
    probe.engine = Math.round(30 + rng() * 70);
    probe.body = Math.round(40 + rng() * 60);
    // GĐ57: per-part condition — older cars are worse (see carparts.ts
    // for the ranges; a car spawns with a weak battery / worn tread /
    // worn brakes often enough that the repair loop matters).
    const parts = rollCarParts(rng);
    probe.battery = parts.battery;
    probe.batteryDay = parts.batteryDay;
    probe.tireWear = parts.tireWear;
    probe.brakes = parts.brakes;
    probe.fuel = Math.round(rng() * stats.fuelCap * 0.8 * 10) / 10;
    probe.locked = rng() < 0.6;
    probe.keyKind = keyKind;
    probe.hasKey = keyKind === 'ignition';
    probe.flatTires = rng() < 0.25 ? 1 : 0;
    // trunk loot is rolled once at spawn (stable for the run)
    probe.trunk = rollLoot('trunk', trunkRng);
    cars.push(probe);
  }
  return cars;
}
