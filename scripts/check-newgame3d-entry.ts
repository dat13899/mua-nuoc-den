// Entry point for the new-game-reset node self-check: re-exports only
// what check_newgame3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export { prepareGeneratorStoreForLoad, prepareBarricadeStoreForLoad } from '../src/renderer3d/newgame3d';
export {
  GENERATOR3D, generatorsForZone, mergeGeneratorSave,
  snapshotGeneratorStore,
} from '../src/renderer3d/generator3d';
export { freshMedical3d } from '../src/renderer3d/medical3d';
export { createDeepSurvival } from '../src/renderer3d/survival3d';
export { deserializeRadio, freshRadio3d, serializeRadio } from '../src/renderer3d/radio3d';
export {
  deserializeTrader, ensureTraderForDay, freshTrader3d,
  rollTraderStock, serializeTrader,
} from '../src/renderer3d/trader3d';
export { BARTER3D, freshNpcBarter3D } from '../src/renderer3d/barter3d';
export { parseContainerLoot, parseLootedDays } from '../src/renderer3d/loot3d';
export { mergeTrapSave } from '../src/renderer3d/forage3d';
export { mergeSupplyDropSave } from '../src/renderer3d/supplydrop3d';
export { newCampfire3D } from '../src/renderer3d/cooking3d';
