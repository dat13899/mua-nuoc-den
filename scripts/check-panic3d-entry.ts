// Entry point for the đợt-15 panic node self-check: re-exports only
// what check_panic3d.mjs needs (panic3d.ts is pure — no THREE/DOM;
// the moodle id lives in moodles3d.ts, the nightmare wiring in
// sleep3d.ts, the save registry in save3d.ts).
export {
  PANIC3D, clampPanic, createPanicSaveFragment, freshPanicSave3D,
  panicAfterAlcohol, panicAfterAntidepressant, panicAfterBeta,
  panicAfterSelfTreatment, panicAfterSleep, panicAfterWounded,
  panicAimMult, panicCritical, panicLevelNameVi, panicLevelOf,
  panicMeleeMult, panicPenaltyMult, panicRiseMult, panicSaveFromSave,
  panicSev, panicTickPerMin, registerPanicSave,
} from '../src/renderer3d/panic3d';
export { MOODLE_IDS } from '../src/renderer3d/moodles3d';
export { NIGHTMARE3D, nightmareChance3D } from '../src/renderer3d/sleep3d';
export { saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
