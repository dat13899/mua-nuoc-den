// Entry point for the loop4-forage node self-check: re-exports only
// what check_forage3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; forage3d.ts is pure, and the
// spoil table it relies on lives in cooking3d.ts).
export {
  FORAGE3D, TRAPS3D, TRAP_ANIMALS_3D, TRAP_CRAFT_3D, TRAP_KIND_NAME_3D,
  TRAP_KIND_ITEM_3D,
  erosionStageForDay3D, forageBonus3D, forageFindChance3D,
  isDayForageHour3D, rollForageFind, toxicMushroomEat3D,
  trapAnimalById3D, trapAnimalBonus3D, trapBaitBonus3D,
  trapBreaksAfterCatch3D, trapCatchChance3D, trapLabel3D,
  canPlaceTrapAt3D, newTrap3D, pickTrapAnimal3D, tickTrapDay,
  advanceTraps, snapshotTrapStore, trapsForZone, mergeTrapSave,
  tryTrapInteract3D, tryForageInteract3D,
} from '../src/renderer3d/forage3d';
export type { ForageFindId, ForageResult, Trap3D, TrapKind3D, TrapAnimalId3D, TrapWorld3D, PlacedTrapSave } from '../src/renderer3d/forage3d';
export {
  COOK_RECIPES_3D, COOKING_ITEMS, SPOIL_DAYS_3D, SPOILABLE_IDS_3D,
  spoilStage3D,
} from '../src/renderer3d/cooking3d';
export type { SpoilStage } from '../src/renderer3d/cooking3d';
