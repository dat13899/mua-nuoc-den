// Entry point for the boil-water (đun sôi nước bẩn) node self-check:
// re-exports only what check_boilwater3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  BOILWATER3D, barrelTaint, taintTier, taintLabel,
  taintedDrinkPoison3D, mixRainTaint, ageBarrelTaint, ageBarrelTaints,
  fillBottleFromBarrel, tryFillBottleInteract3D, tryScoopLakeInteract3D,
  registerBoilWaterInteracts,
} from '../src/renderer3d/boilwater3d';
export {
  RAINBARREL3D, newRainBarrel3D, fillBarrelRain, drinkFromBarrel,
  barrelBottlesLeft, barrelLabel3D, snapshotRainBarrelStore,
  mergeRainBarrelSave, tryBarrelInteract3D, registerRainBarrelSave,
} from '../src/renderer3d/rainbarrel3d';
export { COOK_RECIPES_3D, canCook3D } from '../src/renderer3d/cooking3d';
export { registerInteract, interactEntries, clearInteracts, resolveInteract, interactPrompt } from '../src/renderer3d/interact3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
