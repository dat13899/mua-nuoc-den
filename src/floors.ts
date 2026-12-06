// GĐ17 (2/2) — Cầu thang đa tầng & Dây vải thoát hiểm (Sheet Rope).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { MapBuilding } from './mapData';
import type { DoorInfo } from './interior';
import type { WindowDef } from './windows';
import { mulberry32, pointInPoly, polyBBox, polyCentroid } from './iso';

export const FLOOR_HEIGHT_M = 3.2;
export const MAX_FLOORS = 4;
export const STAIR_SIZE_M = 1.6;
export const STAIR_REACH = 2.0;
export const SHEET_ROPE_REACH = 2.5;
export const SHEET_ROPE_CLIMB_SEC = 1.4;
export const SHEET_ROPE_MAX_HP = 40;

export interface Stairwell {
  bIdx: number;
  x: number;
  y: number;
  w: number;
  h: number;
  maxFloors: number;
}

export interface SheetRope {
  key: string;
  bIdx: number;
  winIdx: number;
  topFloor: number;
  groundX: number;
  groundY: number;
  topX: number;
  topY: number;
  hp: number;
}

/** Number of walkable floors derived from real OSM building height (1..4). */
export function buildingFloorCount(b: MapBuilding): number {
  const h = Number.isFinite(b.h) && b.h > 0 ? b.h : FLOOR_HEIGHT_M;
  return Math.max(1, Math.min(MAX_FLOORS, Math.floor(h / FLOOR_HEIGHT_M)));
}

/**
 * Deterministic stairwell inside any multi-story building (>= 2 floors),
 * guaranteed inside the footprint polygon and clear of the front door.
 */
export function computeStairwell(b: MapBuilding, bIdx: number, door: DoorInfo): Stairwell | null {
  const maxFloors = buildingFloorCount(b);
  if (maxFloors < 2) return null;

  const bb = polyBBox(b.poly);
  const bw = bb.maxX - bb.minX;
  const bh = bb.maxY - bb.minY;
  if (bw < 3.0 || bh < 3.0) return null;

  const rng = mulberry32(((bIdx + 7) * 2246822519) >>> 0);
  const c = polyCentroid(b.poly);

  for (let attempt = 0; attempt < 16; attempt++) {
    const px = attempt < 12 ? bb.minX + 1.0 + rng() * Math.max(0.2, bw - 2.0) : c.x;
    const py = attempt < 12 ? bb.minY + 1.0 + rng() * Math.max(0.2, bh - 2.0) : c.y;
    if (!pointInPoly(px, py, b.poly)) continue;
    if (attempt < 14 && Math.hypot(px - door.mid.x, py - door.mid.y) < 2.2) continue;
    return {
      bIdx,
      x: px,
      y: py,
      w: STAIR_SIZE_M,
      h: STAIR_SIZE_M,
      maxFloors,
    };
  }

  if (pointInPoly(c.x, c.y, b.poly)) {
    return { bIdx, x: c.x, y: c.y, w: STAIR_SIZE_M, h: STAIR_SIZE_M, maxFloors };
  }
  return null;
}

export function nearStairwell(x: number, y: number, stair: Stairwell): boolean {
  return Math.hypot(x - stair.x, y - stair.y) <= STAIR_REACH;
}

export function canChangeFloor(currentFloor: number, delta: 1 | -1, maxFloors: number): boolean {
  const next = currentFloor + delta;
  return next >= 0 && next < maxFloors;
}

export function nextFloorAfterStairs(currentFloor: number, maxFloors: number, preferDown = false): number {
  if (maxFloors <= 1) return 0;
  if (preferDown) return currentFloor > 0 ? currentFloor - 1 : Math.min(maxFloors - 1, currentFloor + 1);
  return currentFloor + 1 < maxFloors ? currentFloor + 1 : 0;
}

/** Attach a sheet rope to an upper-floor window (topFloor >= 1). */
export function createSheetRope(
  bIdx: number,
  winIdx: number,
  win: WindowDef,
  topFloor: number,
): SheetRope | null {
  if (topFloor < 1) return null;
  return {
    key: `${bIdx}:${winIdx}:${topFloor}`,
    bIdx,
    winIdx,
    topFloor,
    groundX: win.mid.x + win.nx * 0.9,
    groundY: win.mid.y + win.ny * 0.9,
    topX: win.mid.x - win.nx * 0.85,
    topY: win.mid.y - win.ny * 0.85,
    hp: SHEET_ROPE_MAX_HP,
  };
}

export function canClimbSheetRope(
  x: number,
  y: number,
  floor: number,
  rope: SheetRope,
): 'up' | 'down' | null {
  if (rope.hp <= 0) return null;
  if (floor === 0 && Math.hypot(x - rope.groundX, y - rope.groundY) <= SHEET_ROPE_REACH) {
    return 'up';
  }
  if (floor === rope.topFloor && Math.hypot(x - rope.topX, y - rope.topY) <= SHEET_ROPE_REACH) {
    return 'down';
  }
  return null;
}

/** Returns true if zombie pulling snapped the sheet rope. */
export function damageSheetRope(rope: SheetRope, dmg: number): boolean {
  rope.hp = Math.max(0, rope.hp - dmg);
  return rope.hp <= 0;
}

export function isEntityVisibleOnFloor(entityFloor: number, viewerFloor: number): boolean {
  return entityFloor === viewerFloor;
}
