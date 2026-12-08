// Entry point for the lightning-fire (sét đánh bén lửa) node self-check:
// re-exports only what check_lightningfire3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  LIGHTNINGFIRE3D, newTreeFire3D, findTreeFire, isTreeBurning,
  tryIgniteTree, nearestTree,
  lightningHouseToast, lightningTreeToast, lightningShockToast,
  lightningCloseToast, lightningKillToast, treeFireSpreadToast,
  treeFireHudText,
  resolveLightningStrike, tickTreeFiresHourly, registerTreeFireHourly,
  serializeTreeFires, parseTreeFires, registerTreeFireSave,
} from '../src/renderer3d/lightningfire3d';
export { onHour, onDay, runHourlyCallbacks, hourlyEntryIds, dailyEntryIds } from '../src/renderer3d/clock3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { registerSkyHourly, registerLightningHourly } from '../src/renderer3d/weather3d';
export {
  STORM3D, lightningIsCloseStrike, lightningStrikesThisHour,
  registerSiegeHourly, stormWillHappen,
} from '../src/renderer3d/siege3d';
export { FIRE3D, tryIgniteHouse } from '../src/renderer3d/fire3d';
export { registerFireHourly, registerFireSave } from '../src/renderer3d/fire3d';
export { registerFuelSave } from '../src/renderer3d/fuel3d';
export { registerColdHourly, registerColdSave } from '../src/renderer3d/cold3d';
export { registerPowerHourly } from '../src/renderer3d/power3d';
export { registerRadioHourly } from '../src/renderer3d/radio3d';
export { registerDogHourly } from '../src/renderer3d/dog3d';
export { registerEscapeHourly } from '../src/renderer3d/escape3d';
export { registerHelicopterHourly } from '../src/renderer3d/world3d';
export { registerZombiePopHourly } from '../src/renderer3d/zombiePop3d';
