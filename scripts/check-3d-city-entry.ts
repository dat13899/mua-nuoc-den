// Entry point for the 3D city-beauty node self-check: re-exports only
// what check_3d_city.mjs needs (kept separate from check-entry.ts so the
// other checks don't pay for bundling three.js).
export { planCityDetails, planStreetDetails, buildCity3D, buildingColors3D, cityScatterTarget, LAMP_GLOW_VERTS, LIT_WINDOW_VERTS } from '../src/renderer3d/cityMesh';
export type { CityWindow, CityDoorQuad, CityTreeSpot, CityDetails } from '../src/renderer3d/cityMesh';
export { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
export { computeDoor } from '../src/interior';
export { roofColorFor } from '../src/render';
