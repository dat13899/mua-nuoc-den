// Entry point for the dscar node self-check: re-exports only
// what check_dscar3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DSCAR_ENABLED,
  DS_CAR_SIZE,
  dsCarDirFor,
} from '../src/renderer3d/dscar3d';
