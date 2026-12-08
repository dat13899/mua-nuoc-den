// Entry point for the preserve (phơi khô / muối thực phẩm) node
// self-check: re-exports only what check_preserve3d.mjs needs (kept
// separate so the other checks don't pay for bundling three.js via
// main3d).
export {
  PRESERVE3D, DRYABLE3D, HANG_PRIORITY_3D, SALTED_FROM_3D, DRIED_EAT_3D, SALTED_EAT_3D,
  saltedEat3D, newDryingRack3D, racksHere, isSunnyHour, dryRatePerHour, rackSlotColor,
  tickRackHour, tickRacksHour, tickPreserveHourly, pickHangable, hangItem, collectFinished, raidRack,
  canPlaceRackAt3D, canCraftDryingRack, rackCraftBlocker, rackLabel, rackListLine, preserveHudText,
  preserveFinishedToast, preserveRaidToast,
  serializeDryingRacks, deserializeDryingRacks,
  registerPreserveHourly, registerPreserveInteracts, registerPreserveSave,
} from '../src/renderer3d/preserve3d';
export { SPOIL_DAYS_3D } from '../src/renderer3d/cooking3d';
export { registerInteract, interactEntries, clearInteracts, resolveInteract, interactPrompt } from '../src/renderer3d/interact3d';
export { onHour, hourlyEntryIds, runHourlyCallbacks } from '../src/renderer3d/clock3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
