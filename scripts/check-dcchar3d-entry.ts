// Entry point for the dcchar node self-check: re-exports only
// what check_dcchar3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DCCHAR_ENABLED,
  DC_CHAR_SIZE,
  DC_CHAR_GROUND_Y,
  dcCharDirFor,
  dcCharFrameFor,
  dcCharFileFor,
} from '../src/renderer3d/dcchar3d';
