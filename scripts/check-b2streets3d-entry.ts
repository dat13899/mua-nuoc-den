// Entry point for the B2 streets node self-check: re-exports only
// what check_b2streets3d.mjs needs (kept separate from
// check-3d-city-entry.ts so the other checks don't pay for bundling
// three.js twice).
export {
  planCityDetails, planStreetDetails, buildCity3D, buildingColors3D, cityScatterTarget,
  roadSurfaceY, ROAD_DROP, CURB_H, CURB_W, ROAD_Y, ROAD_Y_OLD, PHOENIX_RED,
} from '../src/renderer3d/cityMesh';
export type { CityTreeSpot, CityDetails, StreetDetails, StreetCurb, StreetCrosswalk, StreetRailing, StreetProp } from '../src/renderer3d/cityMesh';
export { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
export { computeDoor } from '../src/interior';
export { roofColorFor } from '../src/render';
