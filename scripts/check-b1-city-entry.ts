// Entry point for the B1 Hanoi-architecture node self-check: re-exports
// only what check_b1city3d.mjs needs (kept separate from
// check-3d-city-entry.ts so the other checks don't pay for bundling
// three.js twice).
export {
  planCityDetails,
  buildCity3D,
  buildingColors3D,
  cityScatterTarget,
  AWNING_COLORS,
  SIGN_COLORS,
  LIT_COLORS_3D,
  CITY_BALCONY_DEPTH,
  CITY_PARAPET_H,
  CITY_SLOPE_RISE,
} from '../src/renderer3d/cityMesh';
export type {
  CityWindow,
  CityDoorQuad,
  CityTreeSpot,
  CityDetails,
  CityBalcony,
  CityAwning,
  CitySign,
  CityRoofBox,
} from '../src/renderer3d/cityMesh';
export { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
export { computeDoor } from '../src/interior';
export { roofColorFor } from '../src/render';
