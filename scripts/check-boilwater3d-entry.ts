// Entry point for the boil-water (đun sôi nước bẩn) node self-check:
// re-exports only what check_boilwater3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
// Thùng mưa đã bỏ hẳn (feat-norain): không còn export nào từ rainbarrel3d.
export {
  BOILWATER3D, taintTier, taintLabel,
  taintedDrinkPoison3D, tryScoopLakeInteract3D,
  registerBoilWaterInteracts,
} from '../src/renderer3d/boilwater3d';
export { COOK_RECIPES_3D, canCook3D } from '../src/renderer3d/cooking3d';
export { registerInteract, interactEntries, clearInteracts, resolveInteract, interactPrompt } from '../src/renderer3d/interact3d';
