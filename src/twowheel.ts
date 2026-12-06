// GĐ19 (1/2) — Xe 2 bánh Hà Nội 1993 (Xe đạp Phượng Hoàng, Honda Super Cub 81, Minsk Khờ).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap } from './mapData';
import type { ItemInstance } from './items';
import { mulberry32, pointInPoly } from './iso';
import { insideAnyWater } from './zombies';

export type BikeType = 'bicycle' | 'cub50' | 'minsk';
export const BIKE_TYPE_IDS: BikeType[] = ['bicycle', 'cub50', 'minsk'];

export interface BikeTypeStats {
  name: string;
  length: number; // m
  width: number; // m (0.65-0.8m -> navigates narrow Hanoi alleys!)
  topSpeed: number; // m/s
  accel: number; // m/s^2
  fuelCap: number; // L (0 for bicycle)
  fuelPerMetre: number; // L/m
  noiseRadius: number; // m (0 for bicycle)
  rackKg: number; // basket / baga carry capacity
  fatiguePerMin: number; // fatigue drain per game-minute while pedaling
  color: number;
  spawnWeight: number;
}

export const BIKE_TYPES: Record<BikeType, BikeTypeStats> = {
  bicycle: {
    name: 'Xe đạp Phượng Hoàng',
    length: 1.8,
    width: 0.65,
    topSpeed: 11,
    accel: 5.5,
    fuelCap: 0,
    fuelPerMetre: 0,
    noiseRadius: 0,
    rackKg: 8,
    fatiguePerMin: 1.6,
    color: 0x2d5e48,
    spawnWeight: 0.45,
  },
  cub50: {
    name: 'Honda Super Cub 81',
    length: 1.9,
    width: 0.75,
    topSpeed: 20,
    accel: 7.5,
    fuelCap: 4,
    fuelPerMetre: 0.0025,
    noiseRadius: 18,
    rackKg: 15,
    fatiguePerMin: 0,
    color: 0x3a6484,
    spawnWeight: 0.4,
  },
  minsk: {
    name: 'Minsk Khờ 125',
    length: 2.05,
    width: 0.8,
    topSpeed: 22,
    accel: 7.0,
    fuelCap: 10,
    fuelPerMetre: 0.005,
    noiseRadius: 35,
    rackKg: 32,
    fatiguePerMin: 0,
    color: 0x7c3628,
    spawnWeight: 0.15,
  },
};

export interface BikeState {
  id: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  type: BikeType;
  engine: number; // 0..100 (unused for bicycle, kept 100)
  body: number; // 0..100
  fuel: number; // 0 for bicycle
  started: boolean;
  lights: boolean;
  rack: ItemInstance[];
  color: number;
}

/** Narrow Hanoi alley clearance check: two-wheelers fit alleys >= 1.15m where 1.9m cars wedge. */
export function bikeCanFitAlley(type: BikeType, alleyWidthM: number): boolean {
  return BIKE_TYPES[type].width + 0.35 <= alleyWidthM;
}

export function bikeCanRide(bike: BikeState, playerFatigue: number): boolean {
  if (bike.body <= 0) return false;
  if (bike.type === 'bicycle') return playerFatigue > 5;
  return bike.engine > 0 && bike.fuel > 0;
}

export function bikeNoiseRadius(bike: BikeState): number {
  if (bike.type === 'bicycle') return 0;
  if (!bike.started) return 0;
  return BIKE_TYPES[bike.type].noiseRadius;
}

export function bikeFuelForDistance(type: BikeType, distM: number): number {
  return Math.max(0, distM) * BIKE_TYPES[type].fuelPerMetre;
}

export function bikeTopSpeed(bike: BikeState, playerFatigue: number): number {
  const st = BIKE_TYPES[bike.type];
  if (bike.type === 'bicycle') {
    const stam = 0.55 + 0.45 * Math.max(0, Math.min(1, playerFatigue / 100));
    return st.topSpeed * stam;
  }
  return st.topSpeed * (0.5 + 0.5 * (bike.engine / 100));
}

export function bikeCorners(bike: { x: number; y: number; angle: number; type: BikeType }): [number, number][] {
  const st = BIKE_TYPES[bike.type];
  const hl = st.length * 0.5;
  const hw = st.width * 0.5;
  const fx = Math.cos(bike.angle);
  const fy = Math.sin(bike.angle);
  const rx = -fy;
  const ry = fx;
  return [
    [bike.x + fx * hl + rx * hw, bike.y + fy * hl + ry * hw],
    [bike.x + fx * hl - rx * hw, bike.y + fy * hl - ry * hw],
    [bike.x - fx * hl - rx * hw, bike.y - fy * hl - ry * hw],
    [bike.x - fx * hl + rx * hw, bike.y - fy * hl + ry * hw],
  ];
}

/**
 * Two-wheeler vulnerability balance (Zomboid-style): no steel cabin means
 * high-speed wall crashes or slow zombie grabs can throw the rider off.
 */
export function checkTwoWheelFall(
  speedMps: number,
  cause: 'crash' | 'zombie_grab',
  rng: () => number,
): { fell: boolean; scratch: boolean; damage: number } {
  const absSpd = Math.abs(speedMps);
  if (cause === 'crash') {
    if (absSpd >= 8) {
      return { fell: true, scratch: true, damage: Math.round(absSpd * 1.1) };
    }
    return { fell: false, scratch: false, damage: 0 };
  }
  // Slow rider (< 4 m/s) grabbed by zombie has 55% chance to be pulled off
  if (absSpd < 4 && rng() < 0.55) {
    return { fell: true, scratch: rng() < 0.5, damage: 4 };
  }
  return { fell: false, scratch: false, damage: 0 };
}

export function rollBikeType(rng: () => number): BikeType {
  const r = rng();
  if (r < BIKE_TYPES.bicycle.spawnWeight) return 'bicycle';
  if (r < BIKE_TYPES.bicycle.spawnWeight + BIKE_TYPES.cub50.spawnWeight) return 'cub50';
  return 'minsk';
}

/** Spawns deterministic Hanoi two-wheelers along residential streets & alleys. */
export function spawnHanoiBikes(map: GameMap, seed: number, targetCount = 32): BikeState[] {
  const rng = mulberry32(((seed ^ 0x930709) >>> 0));
  const out: BikeState[] = [];
  let nextId = 1;

  for (let ri = 0; ri < map.roads.length && out.length < targetCount; ri++) {
    const road = map.roads[ri];
    if (road.type !== 'residential' && road.type !== 'service' && road.type !== 'living_street' && road.type !== 'tertiary') {
      continue;
    }
    for (let si = 0; si < road.pts.length - 1 && out.length < targetCount; si++) {
      const [x1, y1] = road.pts[si];
      const [x2, y2] = road.pts[si + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 12) continue;
      if (rng() > 0.12) continue;
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      if (Math.hypot(mx, my) < 25) continue;
      if (out.some((b) => Math.hypot(b.x - mx, b.y - my) < 16)) continue;
      if (insideAnyWater(map, mx, my)) continue;
      if (map.buildings.some((b) => pointInPoly(mx, my, b.poly))) continue;

      const type = rollBikeType(rng);
      const st = BIKE_TYPES[type];
      const fuel = type === 'bicycle' ? 0 : +(st.fuelCap * (0.25 + rng() * 0.65)).toFixed(2);
      out.push({
        id: nextId++,
        x: mx,
        y: my,
        angle: Math.atan2(y2 - y1, x2 - x1),
        speed: 0,
        type,
        engine: type === 'bicycle' ? 100 : Math.round(55 + rng() * 45),
        body: Math.round(65 + rng() * 35),
        fuel,
        started: type === 'bicycle',
        lights: false,
        rack: [],
        color: st.color,
      });
    }
  }
  return out;
}
