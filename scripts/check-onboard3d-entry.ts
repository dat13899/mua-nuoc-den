// Entry point for the UI-đợt-10 onboard node self-check: re-exports only
// what check_onboard3d.mjs needs (onboard3d.ts is pure — no THREE/DOM;
// the toast level lives in toastlog3d.ts, the save registry in save3d.ts).
export {
  ONBOARD_ANIMAL_RADIUS_M, ONBOARD_CHECK_THROTTLE_MS, ONBOARD_GENERATOR_RADIUS_M,
  ONBOARD_HINT_IDS, ONBOARD_HINT_MS, ONBOARD_HINTS, ONBOARD_HORDE_MIN_COUNT,
  ONBOARD_HORDE_RADIUS_M, ONBOARD_MARKET_RADIUS_M, ONBOARD_VEHICLE_RADIUS_M,
  countWithinRadius, isHorde, isHintShown, markHintShown, registerOnboardSave,
  sanitizeHintsShown, shouldShowHint, withinRadius,
} from '../src/renderer3d/onboard3d';
export { TOAST_HINT_MS, TOAST_LEVEL_CLASS, TOAST_LEVEL_LABEL, toastLifetimeMs } from '../src/renderer3d/toastlog3d';
export { registerSaveFragment, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
