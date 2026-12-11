// Entry point for the loop12-lights node self-check: re-exports only
// what check_lights3d.mjs needs (kept separate from check-entry.ts so the
// other checks don't pay for bundling three.js).
// Vũng mưa đã bỏ hẳn (feat-norain): không còn planPuddles /
// updatePuddleWetness / PUDDLE_* / CityPuddle.
export { planCityDetails, planStreetDetails, buildCity3D, LAMP_GLOW_VERTS, LIT_WINDOW_VERTS, LAMP_POOL_RADIUS, LAMP_GLOW_HEAD_Y, LAMP_POOL_Y } from '../src/renderer3d/cityMesh';
export { distToSegment, pointInPoly, polyBBox, polyCentroid, mulberry32 } from '../src/iso';
export { insideAnyWater, insideAnyBuilding } from '../src/zombies';
