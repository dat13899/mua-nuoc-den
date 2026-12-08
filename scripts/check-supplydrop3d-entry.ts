// Entry point for the supply-drop 3D node self-check: re-exports only
// what check_supplydrop3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  SUPPLYDROP3D, SUPPLYDROP_ITEMS, cratesForZone, dropAreaName,
  mergeSupplyDropSave, nearestUnopenedCrate, newSupplyDropCrate,
  openSupplyDrop, pickSupplyDropSpot, isValidDropSpot,
  unopenedCountForZone, supplyDropWillHappen, trySupplyCrateInteract3D,
} from '../src/renderer3d/supplydrop3d';
export type { SupplyDropCrate, DropSpotWorld } from '../src/renderer3d/supplydrop3d';
export { rollSupplyDropLoot } from '../src/renderer3d/loot3d';
export type { LootStack } from '../src/renderer3d/loot3d';
export {
  RADIO3D, buildBroadcastText, freshRadio3d, heliWillFly,
  pickBroadcastKind, supplyDropWillHappen as radioSupplyDropWillHappen,
} from '../src/renderer3d/radio3d';
export type { RadioCtx } from '../src/renderer3d/radio3d';
export { projectDots, projectZombieDots } from '../src/renderer3d/mapDots';
export type { MapDotSource } from '../src/renderer3d/mapDots';
