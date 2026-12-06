// GĐ38 — Siêu Bão Bắc Bộ & Ngập Úng Phố Hà Nội 1993.
// Pure TypeScript (no Phaser): lịch bão theo runSeed, vùng ngập trũng quanh hồ/sông/đường thật,
// tia chớp lóe đêm, ngập bô chết máy xe Cub/Minsk và Xuồng cao su vượt nước ngập.

import type { GameMap } from './mapData';
import { mulberry32, polyBBox } from './iso';
import type { WeatherKind } from './weather';

export type TyphoonPhase = 'calm' | 'watch' | 'landfall' | 'flood_aftermath';

export const TYPHOON_PHASE_LABEL: Record<TyphoonPhase, string> = {
  calm: 'Bình thường',
  watch: 'Cảnh báo bão Bắc Bộ',
  landfall: 'SIÊU BÃO ĐỔ BỘ!',
  flood_aftermath: 'Ngập úng sau bão',
};

export interface FloodZone {
  x: number;
  y: number;
  rx: number;
  ry: number;
  depthMax: number; // meters (up to 0.75m)
  label: string;
}

export interface TyphoonState {
  phase: TyphoonPhase;
  firstStormDay: number;
  stormIntervalDays: number;
  windX: number;
  windY: number;
  windStrength: number; // 0..1
  floodLevel: number; // 0..1
  lightningFlash: number; // 0..1
  nextLightningSec: number;
  zones: FloodZone[];
}

/**
 * Generates realistic Hanoi urban flood basins around actual OSM lakes/rivers
 * plus low-lying major avenues (e.g. Hoàng Cầu / Thái Hà / Phố Cổ lowlands).
 */
export function buildFloodZones(map: GameMap, runSeed = 1993): FloodZone[] {
  const zones: FloodZone[] = [];
  for (const w of map.water) {
    if (w.poly.length < 3) continue;
    const bb = polyBBox(w.poly);
    const cx = (bb.minX + bb.maxX) * 0.5;
    const cy = (bb.minY + bb.maxY) * 0.5;
    const rx = Math.min(260, Math.max(45, (bb.maxX - bb.minX) * 0.65 + 32));
    const ry = Math.min(260, Math.max(45, (bb.maxY - bb.minY) * 0.65 + 32));
    zones.push({
      x: cx,
      y: cy,
      rx,
      ry,
      depthMax: 0.65,
      label: w.name ? `Vùng ngập ven ${w.name}` : 'Vùng ngập ven hồ',
    });
  }
  const rng = mulberry32((runSeed ^ 0x54595048) >>> 0);
  const bigRoads = map.roads.filter((r) => (r.type === 'primary' || r.type === 'secondary') && r.pts.length >= 2);
  const picks = Math.min(6, bigRoads.length);
  for (let i = 0; i < picks; i++) {
    const r = bigRoads[Math.floor(rng() * bigRoads.length)];
    const mid = r.pts[Math.floor(r.pts.length / 2)];
    zones.push({
      x: mid[0],
      y: mid[1],
      rx: 48 + rng() * 34,
      ry: 40 + rng() * 30,
      depthMax: 0.52,
      label: r.name ? `Điểm ngập ${r.name}` : 'Đoạn phố trũng ngập nước',
    });
  }
  return zones;
}

export function initTyphoonState(map: GameMap, runSeed: number): TyphoonState {
  const rng = mulberry32((runSeed ^ 0x930709) >>> 0);
  return {
    phase: 'calm',
    firstStormDay: 4 + Math.floor(rng() * 2), // Day 4 or 5
    stormIntervalDays: 7,
    windX: -0.82,
    windY: 0.57,
    windStrength: 0,
    floodLevel: 0,
    lightningFlash: 0,
    nextLightningSec: 6,
    zones: buildFloodZones(map, runSeed),
  };
}

/** Deterministic typhoon cycle: watch (06:00–14:00), landfall (14:00–24:00), flood aftermath (next day 00:00–12:00). */
export function typhoonPhaseAt(day: number, hour: number, firstStormDay: number, intervalDays = 7): TyphoonPhase {
  if (day < firstStormDay) return 'calm';
  const offset = (day - firstStormDay) % intervalDays;
  if (offset === 0) {
    if (hour >= 14) return 'landfall';
    if (hour >= 6) return 'watch';
    return 'calm';
  }
  if (offset === 1 && hour < 12) return 'flood_aftermath';
  return 'calm';
}

/** Flood water depth in meters at world (x, y). 0 when dry or outside basins. */
export function waterDepthAt(state: TyphoonState, x: number, y: number): number {
  if (state.floodLevel <= 0.02) return 0;
  let maxDepth = 0;
  for (const z of state.zones) {
    const nx = (x - z.x) / z.rx;
    const ny = (y - z.y) / z.ry;
    const d2 = nx * nx + ny * ny;
    if (d2 >= 1) continue;
    const falloff = 1 - Math.sqrt(d2);
    const d = z.depthMax * state.floodLevel * Math.min(1, falloff * 1.45);
    if (d > maxDepth) maxDepth = d;
  }
  return maxDepth;
}

/** Walk/run multiplier through Hanoi floodwaters. Carrying a rubber boat flips knee-deep water into a speed boost. */
export function floodSpeedMult(depthM: number, hasRubberBoat: boolean): number {
  if (depthM < 0.15) return 1;
  if (hasRubberBoat && depthM >= 0.25) return 1.15;
  if (depthM >= 0.4) return 0.52;
  if (depthM >= 0.25) return 0.65;
  return 0.85;
}

/** Motorbikes (Cub 81/50 / Minsk) stall their exhaust when driven into >= 0.35m floodwater; bicycles keep rolling. */
export function bikeStallInFlood(bikeType: string, depthM: number): boolean {
  if (bikeType === 'bicycle') return false;
  return depthM >= 0.35;
}

export interface TyphoonTickEvent {
  phaseChanged: TyphoonPhase | null;
  thunder: boolean;
}

export function tickTyphoon(
  state: TyphoonState,
  day: number,
  hour: number,
  weather: WeatherKind,
  dt: number,
  rng: () => number = Math.random,
): TyphoonTickEvent {
  const nextPhase = typhoonPhaseAt(day, hour, state.firstStormDay, state.stormIntervalDays);
  const phaseChanged = nextPhase !== state.phase ? nextPhase : null;
  state.phase = nextPhase;

  const targetWind = nextPhase === 'landfall' ? 1 : nextPhase === 'watch' ? 0.45 : weather === 'rain_heavy' ? 0.35 : 0.05;
  state.windStrength += (targetWind - state.windStrength) * Math.min(1, dt * 1.2);

  // Flood rises quickly during typhoon landfall or heavy rain, drains slowly afterward
  if (nextPhase === 'landfall') {
    state.floodLevel = Math.min(1, state.floodLevel + dt * 0.035);
  } else if (weather === 'rain_heavy') {
    state.floodLevel = Math.min(0.65, state.floodLevel + dt * 0.012);
  } else if (nextPhase === 'flood_aftermath') {
    state.floodLevel = Math.max(0.45, state.floodLevel - dt * 0.006);
  } else {
    state.floodLevel = Math.max(0, state.floodLevel - dt * 0.015);
  }

  let thunder = false;
  if (state.lightningFlash > 0) {
    state.lightningFlash = Math.max(0, state.lightningFlash - dt * 2.4);
  }
  if (nextPhase === 'landfall' || (nextPhase === 'watch' && weather === 'rain_heavy')) {
    state.nextLightningSec -= dt;
    if (state.nextLightningSec <= 0) {
      state.lightningFlash = nextPhase === 'landfall' ? 0.85 : 0.5;
      state.nextLightningSec = nextPhase === 'landfall' ? 4 + rng() * 7 : 10 + rng() * 12;
      thunder = true;
    }
  }
  return { phaseChanged, thunder };
}
