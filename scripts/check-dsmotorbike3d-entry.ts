// Entry point for the dsmotorbike node self-check: re-exports only
// what check_dsmotorbike3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DSMOTORBIKE_ENABLED,
  DS_MOTORBIKE_SIZE,
  dsMotorbikeDirFor,
} from '../src/renderer3d/dsmotorbike3d';
