// Entry point for the loop10-dog node self-check: re-exports only
// what check_dog3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; dog3d.ts is pure, and the
// [E] / modal / save wiring lives in main3d.ts).
export {
  DOG3D, DOG_NAMES_3D,
  dogBagAdd3D, dogBagRemove3D, dogBagWeightKg3D, dogNameForId3D,
  dogsForZone, feedDog3D, feedTamedDog3D, mergeDogSave, newDog3D,
  releaseDog3D, tameChance3D, tickDog3D, tickDogHunger3D,
  wildDogCountForZone, registerDogInteracts, tryDogInteract3D,
} from '../src/renderer3d/dog3d';
export type { DogBagStack, DogState, FeedDogResult3D, TickDogCtx3D, TickDogEvents3D } from '../src/renderer3d/dog3d';
export { createSpatialIndex } from '../src/renderer3d/spatial3d';
