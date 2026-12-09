// Entry point for the health interact check (UI đợt 6): re-exports
// only what check_healthinteract3d.mjs needs (kept separate so the
// other checks don't pay for bundling three.js via main3d).
export {
  togglePartSelection, woundsForSelection, selectionLabel, canDisinfect,
} from '../src/renderer3d/healthinteract3d';
export {
  freshMedical3d, addWound3d, bandageWound, disinfectWound,
  disinfectWorstWound, tickMedical3d,
} from '../src/renderer3d/medical3d';
