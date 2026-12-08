// Entry point for the đợt-5 chicken node self-check: re-exports only
// what check_chicken3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; chicken3d.ts is pure, and the
// [E] / modal / save wiring lives in main3d.ts).
export {
  CHICKEN3D, CHICKEN_NAMES_3D,
  assignChickenToCoop3D, butcherChicken3D, canCraftChickenCoop, chickenCoopBlocker,
  chickenFeedFood, chickenNameForId3D, chickensForZone, cleanCoop3D, collectEggs3D,
  coopChickenCount, feedChicken3D, feedCoop3D, feedTamedChicken3D, mergeChickenSave,
  mergeCoopSave, newChicken3D, newCoop3D, registerChickenHourly, registerChickenInteracts,
  registerChickenSave, releaseChicken3D, tameChance3D, tickChicken3D, tickChickenHourly3D,
  tickCoopHourly3D, tryChickenInteract3D, tryCoopInteract3D, tryHatchChick3D,
  waterCoop3D, wildChickenCountForZone,
} from '../src/renderer3d/chicken3d';
export type { ChickenState3D, CoopState3D, FeedChickenResult3D, TickChickenCtx3D, TickChickenEvents3D, TickChickenHourlyEvents3D } from '../src/renderer3d/chicken3d';
export { createSpatialIndex } from '../src/renderer3d/spatial3d';
export {
  onHour, runHourlyCallbacks,
} from '../src/renderer3d/clock3d';
