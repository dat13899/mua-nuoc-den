// Entry point for the S8 save-registry node self-check:
// re-exports only what check_save3d.mjs needs (kept separate so the
// other checks don't pay for bundling three.js via world3d / vehicles3d).
export {
  assembleSave, registerSaveFragment, restoreSave, saveFragmentIds, saveFragmentKeys,
} from '../src/renderer3d/save3d';
export { registerGeneratorSave } from '../src/renderer3d/generator3d';
export { registerPowerSave } from '../src/renderer3d/power3d';
export { registerBarricadeSave, registerWallSave } from '../src/renderer3d/build3d';
export { registerSearchedFurnSave } from '../src/renderer3d/interior3d';
export { registerLootSave } from '../src/renderer3d/loot3d';
export { registerWorldFlagsSave } from '../src/renderer3d/world3d';
export { deserializeNpcBarter3D, registerNpcBarterSave } from '../src/renderer3d/barter3d';
export { registerFarmSave } from '../src/renderer3d/farming3d';
export { registerTrapSave } from '../src/renderer3d/forage3d';
export { registerVehicleSave } from '../src/renderer3d/vehicles3d';
export { newCampfire3D, registerCookingSave } from '../src/renderer3d/cooking3d';
export { freshRadio3d, registerRadioSave } from '../src/renderer3d/radio3d';
export { freshTrader3d, registerTraderSave } from '../src/renderer3d/trader3d';
export { freshRadioQuest3d, registerQuestSave } from '../src/renderer3d/radioquest3d';
export { freshEscape3d, registerEscapeSave } from '../src/renderer3d/escape3d';
export { freshSleepSave3D, registerSleepSave } from '../src/renderer3d/sleep3d';
export { freshSiege3d, registerSiegeSave } from '../src/renderer3d/siege3d';
export { freshClothing, registerClothingSave } from '../src/renderer3d/clothing3d';
export { registerSupplyDropSave } from '../src/renderer3d/supplydrop3d';
export { registerPillar2Save } from '../src/renderer3d/pillar2_3d';
export { registerAnimalSave } from '../src/renderer3d/animals3d';
export { newDog3D, registerDogSave } from '../src/renderer3d/dog3d';
export { newCat3D, registerCatSave } from '../src/renderer3d/cat3d';
export { newRainBarrel3D, registerRainBarrelSave } from '../src/renderer3d/rainbarrel3d';
export { initZombiePop, registerZombiePopSave } from '../src/renderer3d/zombiePop3d';
export { registerSheetRopeSave } from '../src/renderer3d/sheetrope3d';
export { registerColdSave } from '../src/renderer3d/cold3d';
export { registerFuelSave } from '../src/renderer3d/fuel3d';
export { freshSurvivor3d, registerSurvivorSave } from '../src/renderer3d/survivor3d';
export { registerExerciseSave } from '../src/renderer3d/exercise3d';
export { registerFireSave } from '../src/renderer3d/fire3d';
export { registerTreeFireSave } from '../src/renderer3d/lightningfire3d';
export { freshSkillBooks3d, registerSkillBooksSave } from '../src/renderer3d/skillbooks3d';
export { freshMarket3d, registerMarketSave } from '../src/renderer3d/market3d';
export { freshBlackMarket3d, registerBlackMarketSave } from '../src/renderer3d/blackmarket3d';
export { newDryingRack3D, registerPreserveSave } from '../src/renderer3d/preserve3d';
export { registerCarPartsSave } from '../src/renderer3d/carparts3d';
export { newChicken3D, newCoop3D, registerChickenSave } from '../src/renderer3d/chicken3d';
export { registerHerbalSave } from '../src/renderer3d/herbal3d';
export { newMapMark3D, registerMapMarkSave } from '../src/renderer3d/mapmark3d';
export { newElectricFence3D, newSpikePit3D, registerTraps2Save } from '../src/renderer3d/traps23d';
export { registerHotbarSave } from '../src/renderer3d/hotbar3d';
export { registerInvpolishSave } from '../src/renderer3d/invpolish3d';
export { registerCraftfilterSave } from '../src/renderer3d/craftfilter3d';
export { registerPlaytimeSave } from '../src/renderer3d/playtime3d';
export { registerAppearanceSave } from '../src/renderer3d/charlook3d';
export { registerOnboardSave } from '../src/renderer3d/onboard3d';
export { registerPanicSave } from '../src/renderer3d/panic3d';
export { registerReloadSave } from '../src/renderer3d/reload3d';
export { registerMoodStatsSave } from '../src/renderer3d/moodstats3d';
export { registerCaloriesSave } from '../src/renderer3d/calories3d';
