// Entry point for the loop6-rainbarrel node self-check: re-exports
// only what check_rainbarrel3d.mjs needs (kept separate so the other
// checks don't pay for bundling anything else; rainbarrel3d.ts is
// pure).
export {
  RAINBARREL3D, barrelBottlesLeft, barrelLabel3D, barrelsForZone,
  canCraftRainBarrel, canPlaceBarrelAt3D, clampBarrelWater,
  drinkFromBarrel, fillBarrelRain, mergeRainBarrelSave,
  newRainBarrel3D, snapshotRainBarrelStore, tickRainBarrels,
  waterPlotFromBarrel, tryBarrelInteract3D,
} from '../src/renderer3d/rainbarrel3d';
export type { BarrelWorld3D, PlacedRainBarrelSave, RainBarrel3D } from '../src/renderer3d/rainbarrel3d';
