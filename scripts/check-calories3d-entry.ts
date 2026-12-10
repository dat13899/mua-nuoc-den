// Entry point for the đợt-17 calories node self-check: re-exports only
// what check_calories3d.mjs needs (calories3d.ts is pure — no THREE/DOM;
// the moodle ids live in moodles3d.ts, the save registry in save3d.ts,
// the item tooltip in itemtip3d.ts).
export {
  CALORIES3D, CALORIES_KCAL, caloriesAfterEat, caloriesForEat,
  caloriesSaveFromSave, clampWeightKg, createCaloriesSaveFragment,
  dailyNeedKcal, foodDrainMultForTraits, freshCaloriesSave3D,
  registerCaloriesSave, startWeightKgForTraits, tickCaloriesPerMin,
  weightHealMult, weightSev, weightSpeedMult, weightStaminaMult,
  weightStatusLabel, weightStatusText, weightStrengthMult,
} from '../src/renderer3d/calories3d';
export { MOODLE_IDS } from '../src/renderer3d/moodles3d';
export { saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { buildItemTipHtml } from '../src/renderer3d/itemtip3d';
