// Entry cho scripts/check_hanoifood3d.mjs: bundle 1 lần để check
// dùng chung các module thuần (cooking/farming/loot/trader — chỉ
// lấy đúng export cần, tránh export * đụng tên giữa các module).
export {
  COOKING_ITEMS, COOK_RECIPES_3D, SPOIL_DAYS_3D, SPOILABLE_IDS_3D, VEG_IDS_3D,
  canCook3D, recipeNeedsText3D, resolveVeg3D, spoilStage3D,
} from '../src/renderer3d/cooking3d';
export {
  CROPS3D, CROP_IDS_3D, SEED_TO_CROP,
  freshPlot3D, harvestYield3D, isMature3D, tickPlotDay, tryFarmInteract3D,
} from '../src/renderer3d/farming3d';
export { rollContainerLoot } from '../src/renderer3d/loot3d';
export {
  TRADER_STOCK_RULES, TRADER_VALUE, rollTraderStock, traderValue,
} from '../src/renderer3d/trader3d';
