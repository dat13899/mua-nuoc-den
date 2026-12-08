// Entry point for the herbal (thuốc thảo dược) node self-check:
// re-exports only what check_herbal3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  HERBAL3D, HERBAL_RECIPES,
  herbalRecipeById, canCraftHerbalRecipe, herbalCraftBlocker,
  getHerbalRemediesCrafted, setHerbalRemediesCrafted, bumpHerbalRemediesCrafted,
  registerHerbalSave,
} from '../src/renderer3d/herbal3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
