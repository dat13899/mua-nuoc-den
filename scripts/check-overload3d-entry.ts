// Entry point for the UI-đợt-9 overload node self-check: re-exports only
// what check_overload3d.mjs needs (overload3d.ts is pure — no THREE/DOM;
// the moodle id lives in moodles3d.ts, the speed wiring in stealth3d.ts
// + main3d.ts).
export { OVERLOAD_BAD_RATIO, OVERLOAD_BAD_SPEED_MULT, OVERLOAD_WARN_RATIO, OVERLOAD_WARN_SPEED_MULT, overloadRatio, overloadSev, overloadSpeedMult } from '../src/renderer3d/overload3d';
export { MOODLE_IDS } from '../src/renderer3d/moodles3d';
export { moveSpeed3d, STEALTH3D } from '../src/renderer3d/stealth3d';
