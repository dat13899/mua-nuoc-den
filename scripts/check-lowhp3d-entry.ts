// Entry point for the UI-đợt-8 lowhp node self-check: re-exports only
// what check_lowhp3d.mjs needs (lowhp3d.ts is pure — no THREE/DOM;
// the moodle id lives in moodles3d.ts, the wiring in main3d.ts).
export { LOWHP_THRESHOLD, LOWHP_VIGNETTE_MAX, LOWHP_VIGNETTE_MIN, isLowHp, lowHpVignetteOpacity } from '../src/renderer3d/lowhp3d';
export { MOODLE_IDS } from '../src/renderer3d/moodles3d';
