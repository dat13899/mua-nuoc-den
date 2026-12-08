// Entry point for the đợt-6 traps2 node self-check: re-exports only
// what check_traps23d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; traps23d.ts is pure, and the
// [E] / modal / save wiring lives in main3d.ts).
export {
  TRAPS2,
  canCraftElectricFence, canCraftSpikePit, canPlaceFenceAt3D, canPlaceSpikePitAt3D,
  deserializeElectricFences, deserializeSpikePits, drainZapFuel, electricFenceCraftBlocker,
  fenceLabel, fenceListLine, fencePoweredAt, fenceTrigger, fencesHere, isZombieHeld,
  mergeTraps2Save, newElectricFence3D, newSpikePit3D, pitLabel, pitListLine, pitTrigger,
  pitsHere, registerTraps2Interacts, registerTraps2Save, serializeElectricFences,
  serializeSpikePits, spikePitCraftBlocker, tickTrapsFrame, tryFenceInteract3D, tryPitInteract3D,
} from '../src/renderer3d/traps23d';
export type { ElectricFence3D, SpikePit3D, TrapZombie, Traps2FrameHost, Traps2FrameResult } from '../src/renderer3d/traps23d';
export { createSpatialIndex } from '../src/renderer3d/spatial3d';
