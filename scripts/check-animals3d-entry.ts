// Entry point for the loop6-animals node self-check: re-exports only
// what check_animals3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; animals3d.ts is pure, and
// the trap-density link lives in forage3d.ts while the meat spoil
// table lives in cooking3d.ts).
export {
  ANIMALS3D, ANIMAL_HP_3D, ANIMAL_NAME_3D, ANIMAL_SPEC_3D,
  BUTCHER_TOOL_IDS_3D,
  animalHash3D, animalSpec3D, animalThreat3D, butcherYield3D,
  butcherYieldText3D, carcassesForZone, countAnimalsNear3D,
  findButcherTool3D, herdAlarmThreat3D, herdSize3D, isAnimalNightHour3D,
  mergeAnimalSave, mergeCarcassSave, newAnimal3D, noiseStartleThreat3D,
  pickAnimalSpawn3D, pickFawnNearDoe3D, pickHerdComposition3D,
  pruneCarcasses3D, rabbitCountForDay3D, snapshotAnimalStore,
  snapshotCarcassStore, animalsForZone, tickAnimal3D,
  tryButcherInteract3D,
} from '../src/renderer3d/animals3d';
export type {
  Animal3DState, AnimalCarcass3D, AnimalKind3D, AnimalSpec3D,
  AnimalState3D, ButcherYield3D, HerdAlarm3D, HerdComposition3D,
  PlacedAnimalSave, PlacedCarcassSave, TickAnimalCtx3D,
} from '../src/renderer3d/animals3d';
export { TRAPS3D, trapAnimalBonus3D } from '../src/renderer3d/forage3d';
export { SPOIL_DAYS_3D } from '../src/renderer3d/cooking3d';
export { createSpatialIndex } from '../src/renderer3d/spatial3d';
