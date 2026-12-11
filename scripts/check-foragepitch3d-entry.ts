// Entry point for the foragepitch node self-check: re-exports only
// what check_foragepitch3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export { pointInPoly } from '../src/iso';
