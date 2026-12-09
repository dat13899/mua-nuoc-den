// Entry point for the streetprops node self-check (đợt 15): re-exports
// only what check_streetprops3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export { planCityDetails, planStreetDetails, buildCity3D, CANOPY_COLORS } from '../src/renderer3d/cityMesh';
export type { CityTreeSpot, CityDetails, StreetDetails } from '../src/renderer3d/cityMesh';
export { CAR_COLORS } from '../src/renderer3d/vehicles3d';
export {
  mergeStreetTrees,
  hexToRgb01,
  PARKED_CAR_COLORS,
  PARKED_CAR_DIMS,
  PARKED_CAR_MAX,
  PARKED_CAR_MIN_GAP,
  PARKED_CAR_MIN_HALF_W,
  PARKED_CAR_MIN_JUNCTION,
  PARKED_CAR_OFFSET,
  PARKED_CAR_SPACING,
  STREET_BIN_MAX,
  STREET_BIN_MIN_GAP,
  STREET_BIN_MIN_JUNCTION,
  STREET_BIN_OFFSET,
  STREET_BIN_SPACING,
  STREET_PROPS_SPAWN_CLEAR,
  STREET_TREE_CANOPY_COLORS,
  STREET_TREE_CLEARANCE,
  STREET_TREE_MAX,
  STREET_TREE_MIN_GAP,
  STREET_TREE_MIN_HALF_W,
  STREET_TREE_MIN_JUNCTION,
  STREET_TREE_OFFSET,
  STREET_TREE_SPACING,
} from '../src/renderer3d/streetprops3d';
export type { ParkedCar } from '../src/renderer3d/streetprops3d';
export { distToSegment, pointInPoly, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
