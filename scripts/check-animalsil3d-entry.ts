// Entry point for the animalsil node self-check: re-exports only
// what check_animalsil3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export { buildAnimalGeometry, ANIMAL_SILHOUETTE_PARTS } from '../src/renderer3d/world3d';
