// Entry point for the đợt-3 cat node self-check: re-exports only
// what check_cat3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; cat3d.ts is pure, and the
// [E] / modal / save wiring lives in main3d.ts).
export {
  CAT3D, CAT_NAMES_3D,
  catFeedFood, catNameForId3D, catsForZone, feedCat3D, feedTamedCat3D, mergeCatSave, newCat3D,
  registerCatHourly, registerCatInteracts, registerCatSave, releaseCat3D, tameChance3D, tickCat3D, tickCatHunger3D,
  tryCatInteract3D, wildCatCountForZone,
} from '../src/renderer3d/cat3d';
export type { CatState, FeedCatResult3D, TickCatCtx3D, TickCatEvents3D } from '../src/renderer3d/cat3d';
export { createSpatialIndex } from '../src/renderer3d/spatial3d';
