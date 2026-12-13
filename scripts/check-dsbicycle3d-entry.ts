// Entry point for the dsbicycle node self-check: re-exports only
// what check_dsbicycle3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DSBICYCLE_ENABLED,
  DS_BICYCLE_SIZE,
  dsBicycleDirFor,
} from '../src/renderer3d/dsbicycle3d';
