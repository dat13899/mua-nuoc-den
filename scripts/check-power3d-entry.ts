// Entry point for the power-grid node self-check:
// re-exports only what check_power3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via cityMesh).
export {
  POWER3D, rollBlackoutDay, rollPowerGrid, blackoutDayForZone, gridOn,
  generatorPowerAt, housePowered, houseCenter, poweredBuildingIds,
  mergePowerGridSave, maybeNotifyBlackout, blackoutToastText,
  registerPowerHourly, registerPowerSave,
} from '../src/renderer3d/power3d';
export { tickDeepSurvival, createDeepSurvival } from '../src/renderer3d/survival3d';
export { rollContainerLoot, rollContainerLootRefill, openContainerLoot } from '../src/renderer3d/loot3d';
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { runHourlyCallbacks } from '../src/renderer3d/clock3d';
