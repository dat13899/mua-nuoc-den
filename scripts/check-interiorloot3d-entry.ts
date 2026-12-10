// Entry point for the đợt-23 interiorloot node self-check: re-exports
// only what check_interiorloot3d.mjs needs (interiorloot3d.ts is pure
// — no THREE/DOM; interior3d.ts bundles three.js for the manager
// rebuild test, kept separate from check-entry.ts so the other checks
// don't pay for bundling it).
export * from '../src/renderer3d/interiorloot3d';
export {
  Interior3DManager,
  buildInteriorPropsMesh,
  parseLootedProps,
  registerLootedPropsSave,
} from '../src/renderer3d/interior3d';
export {
  planInteriorProps,
  INTERIOR_PROP_CHANCE,
  INTERIOR_PROP_MAX,
} from '../src/renderer3d/interiorprops3d';
export { generateInterior, interiorSeedForFloor } from '../src/interior';
export {
  assembleSave,
  restoreSave,
  registerSaveFragment,
  saveFragmentIds,
} from '../src/renderer3d/save3d';
export { isSkillBookId } from '../src/renderer3d/skillbooks3d';
export { mulberry32 } from '../src/iso';
