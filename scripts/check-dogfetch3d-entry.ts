// Entry point for the loop13-dogfetch node self-check: re-exports
// only what check_dogfetch3d.mjs needs (kept separate so the other
// checks don't pay for bundling anything else; dog3d.ts is pure, and
// the [E] / modal / save wiring lives in main3d.ts / worldSim3d.ts).
export {
  DOG3D,
  canFetch3D, cancelFetch3D, dogBagAdd3D, dogBagWeightKg3D, fetchBagRoomKg3D,
  fetchBlockReason3D, mergeDogSave, newDog3D, pickFetchItem3D, registerDogInteracts,
  releaseDog3D, startFetch3D, tickDogFetch3D, tickDogHunger3D, tryFetchCommand3D,
} from '../src/renderer3d/dog3d';
export type { DogFetchCtx3D, DogFetchEvents3D, DogFetchSource, DogFetchState, DogState } from '../src/renderer3d/dog3d';
export { clearInteracts, interactPrompt, registerInteract, resolveInteract } from '../src/renderer3d/interact3d';
