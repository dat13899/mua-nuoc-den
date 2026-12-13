// Entry point for the dsparkedbike node self-check: re-exports only
// what check_dsparkedbike3d.mjs needs (same module as the drivable
// bikes — parked bikes reuse dsmotorbike3d.ts, no new module).
export {
  DSMOTORBIKE_ENABLED,
  DS_MOTORBIKE_SIZE,
  dsMotorbikeDirFor,
} from '../src/renderer3d/dsmotorbike3d';
