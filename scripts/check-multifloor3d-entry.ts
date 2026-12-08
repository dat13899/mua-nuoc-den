// Entry point for the PILLAR A4 node self-check: re-exports only
// what check_multifloor3d.mjs needs (multifloor3d.ts + the 2D
// floors.ts it reuses + the iso/interior helpers the map-count
// section needs to find real doors).
export {
  FLOOR_HEIGHT_3D, MAX_FLOORS_3D, FLOOR_2_MIN_H_M, FLOOR_3_MIN_H_M,
  UPPER_FLOOR_BONUS_PER_FLOOR, UPPER_FLOOR_BONUS_POOL,
  buildingFloorCount3D, stairwellFor3D, floorY, clampFloor,
  containerKeyForFloor, floorOfContainerKey, rollUpperFloorBonus,
  registerStairInteracts, tryStairInteract3D,
} from '../src/renderer3d/multifloor3d';
export {
  FLOOR_HEIGHT_M, MAX_FLOORS, STAIR_SIZE_M, STAIR_REACH,
  buildingFloorCount, computeStairwell, nearStairwell,
  canChangeFloor, nextFloorAfterStairs,
} from '../src/floors';
export { computeDoor } from '../src/interior';
export { distToSegment } from '../src/iso';
