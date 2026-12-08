// Entry point for the cold (cảm lạnh) node self-check:
// re-exports only what check_cold3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  COLD3D, freshCold3d, feelsLikeCForDay, staminaRegenMultForStage,
  coldHudText, coldEventToast, coldCoughToast,
  coldExposureBuildPerHour, coldExposureDecayPerHour,
  tickCold3d, advanceColdForSleep,
  registerColdHourly, registerColdSave,
  serializeColdSave, parseColdSave,
} from '../src/renderer3d/cold3d';
export { onHour, onDay, runHourlyCallbacks, hourlyEntryIds, dailyEntryIds } from '../src/renderer3d/clock3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { registerSkyHourly, registerLightningHourly } from '../src/renderer3d/weather3d';
export { registerSiegeHourly } from '../src/renderer3d/siege3d';
export { registerHelicopterHourly } from '../src/renderer3d/world3d';
export { registerEscapeHourly } from '../src/renderer3d/escape3d';
export { registerDogHourly } from '../src/renderer3d/dog3d';
export { registerRadioHourly } from '../src/renderer3d/radio3d';
export { registerPowerHourly } from '../src/renderer3d/power3d';
export { registerZombiePopHourly } from '../src/renderer3d/zombiePop3d';
