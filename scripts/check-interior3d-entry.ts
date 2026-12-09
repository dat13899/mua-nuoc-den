// Entry point for the interior node self-check (đợt 16): re-exports
// only what check_interior3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  generateInterior,
  computeDoor,
  interiorSeedForFloor,
  UPPER_FLOOR_SEED_STRIDE,
  UPPER_FLOOR_EMPTY_CHANCE,
  UPPER_FLOOR_SPARSE_SKIP,
  UPPER_FLOOR_STAIR_CLEAR,
  UPPER_FLOOR_STAIR_WALL_CLEAR,
} from '../src/interior';
export {
  planInteriorProps,
  planWindowPlanks,
  INTERIOR_PROP_FLAT_TOP,
  INTERIOR_PROP_CHANCE,
  INTERIOR_PROP_MAX,
  INTERIOR_PROP_EDGE_INSET,
  INTERIOR_PROP_MIN_GAP,
  INTERIOR_PROP_BOOK_COLORS,
  INTERIOR_PROP_SURFACE_Y,
  WINDOW_PLANK_LEN_EXTRA,
  WINDOW_PLANK_H,
  WINDOW_PLANK_THICK,
  WINDOW_PLANK_OFFSET,
} from '../src/renderer3d/interiorprops3d';
export type { InteriorProp, InteriorPropPart, WindowPlankPlan, WindowLike } from '../src/renderer3d/interiorprops3d';
export { stairwellFor3D, buildingFloorCount3D } from '../src/renderer3d/multifloor3d';
export { planCityDetails, buildCity3D } from '../src/renderer3d/cityMesh';
export { FURN_HEIGHT } from '../src/renderer3d/interior3d';
export { distToSegment, pointInPoly, mulberry32 } from '../src/iso';
export { isFurnitureBlocked } from '../src/interior';
