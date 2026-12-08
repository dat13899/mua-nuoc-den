// Entry point for the loop1-farming node self-check: re-exports only
// what check_farming3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; farming3d.ts is pure).
export {
  CROPS3D, CROP_IDS_3D, SEED_TO_CROP, FARM3D, FISHING3D,
  freshPlot3D, growthMult3D, farmingGrowthMult3D, farmingYieldBonus3D,
  tickPlotDay, advancePlots, waterPlot, growthStage3D, isMature3D,
  harvestYield3D, plotLabel3D, canDigAt3D, rollDigWorms,
  isGoodFishingHour3D, fishBiteChance3D, fishWaitSec3D, rollCatchSpecies3D,
  tryFish3D, tryFarmInteract3D, tryReelInteract3D, resolveFishing3D,
} from '../src/renderer3d/farming3d';
export type { CropId3D, CropDef3D, Plot3D, PlotWorld3D } from '../src/renderer3d/farming3d';
