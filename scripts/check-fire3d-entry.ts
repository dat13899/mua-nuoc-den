// Entry point for the fire (lửa lan + cháy nhà) node self-check:
// re-exports only what check_fire3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  FIRE3D, newHouseFire3D, burnDurationHours, findHouseFire,
  isHouseBurnt, isHouseBurning, tryIgniteHouse, bottlesToDouse,
  applyDouse, fireHudText, fireIgniteToast, fireMolotovToast,
  fireSpreadToast, fireBurntToast, fireExplodeToast, fireStormToast,
  fireSmokeToast, fireCampfireWarnToast,
  tickFireHourly, registerFireHourly, registerFireInteracts,
  registerFireSave, serializeHouseFires, parseHouseFires,
} from '../src/renderer3d/fire3d';
export { onHour, onDay, runHourlyCallbacks, hourlyEntryIds, dailyEntryIds } from '../src/renderer3d/clock3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { registerInteract, interactEntries, clearInteracts, resolveInteract, interactPrompt } from '../src/renderer3d/interact3d';
export { registerSkyHourly, registerLightningHourly } from '../src/renderer3d/weather3d';
export { registerSiegeHourly } from '../src/renderer3d/siege3d';
export { registerHelicopterHourly } from '../src/renderer3d/world3d';
export { registerEscapeHourly } from '../src/renderer3d/escape3d';
export { registerDogHourly } from '../src/renderer3d/dog3d';
export { registerRadioHourly } from '../src/renderer3d/radio3d';
export { registerPowerHourly } from '../src/renderer3d/power3d';
export { registerColdHourly } from '../src/renderer3d/cold3d';
export { registerColdSave } from '../src/renderer3d/cold3d';
export { registerFuelSave } from '../src/renderer3d/fuel3d';
export { registerZombiePopHourly } from '../src/renderer3d/zombiePop3d';
