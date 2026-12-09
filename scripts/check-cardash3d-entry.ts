// Entry point for the UI-đợt-6 cardash node self-check: re-exports only
// what check_cardash3d.mjs needs (cardash3d.ts is pure — no THREE/DOM;
// the live context + syncHud wiring live in main3d.ts).
export { BICYCLE_KMH_FACTOR, CARDASH_WARN, MS_TO_KMH, bicycleKmh, dashWarnings, motorKmh } from '../src/renderer3d/cardash3d';
export type { CarDashVehicle } from '../src/renderer3d/cardash3d';
