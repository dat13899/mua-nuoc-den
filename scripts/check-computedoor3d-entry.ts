// Entry point for the computedoor node self-check: re-exports only
// what check_computedoor3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export { planCityDetails } from '../src/renderer3d/cityMesh';
export { computeDoor } from '../src/interior';
export { pointInPoly, polyCentroid } from '../src/iso';
