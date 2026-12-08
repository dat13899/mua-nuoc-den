// Entry point for the loop2-cooking node self-check: re-exports only
// what check_cooking3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; cooking3d.ts is pure).
export {
  CAMPFIRE3D, COOKING_ITEMS, COOK_RECIPES_3D, SPOIL_DAYS_3D, SPOILABLE_IDS_3D,
  SPOIL_STAGE_NAME, VEG_IDS_3D,
  burnCampfire3D, campfireHoursLeft3D, campfireLowFuelDue3D, campfireNoiseDue3D,
  campfireLit3D, canCook3D, nearestLitCampfire3D, newCampfire3D, noteAcquired3D,
  noteTaintedDish3D, pruneSpoilMap3D, pruneTaintedDishes3D, recipeNeedsText3D,
  refuelCampfire3D, resolveVeg3D, spoilStage3D, spoilSuffix3D, spoiledEat3D,
  rawMeatPoisons3D, RAW_MEAT_POISON_3D, nearCampfireWarmth3D,
  taintedDishEat3D, worstIngredientStage3D, tryCampfireInteract3D,
} from '../src/renderer3d/cooking3d';
export type { Campfire3D, CookRecipe3D, CookingSpoilMap, SpoilStage, TaintedDishMap3D, TaintedDishEntry3D } from '../src/renderer3d/cooking3d';
