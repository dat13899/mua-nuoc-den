// Entry point for the loop12-lights node self-check: re-exports only
// what check_lights3d.mjs needs (kept separate from check-entry.ts so the
// other checks don't pay for bundling three.js).
export { planCityDetails, planStreetDetails, planPuddles, updatePuddleWetness, buildCity3D, LAMP_GLOW_VERTS, LIT_WINDOW_VERTS, LAMP_POOL_RADIUS, LAMP_GLOW_HEAD_Y, LAMP_POOL_Y, PUDDLE_MAX_PER_ZONE, PUDDLE_MIN_SPACING, PUDDLE_FILL_MIN, PUDDLE_DRY_HOURS, PUDDLE_FAN_SEGS } from '../src/renderer3d/cityMesh';
export type { CityPuddle } from '../src/renderer3d/cityMesh';
export { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
