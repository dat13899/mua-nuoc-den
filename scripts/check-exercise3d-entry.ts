// Entry point for the exercise (tập thể dục) node self-check:
// re-exports only what check_exercise3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  EXERCISE3D, EXERCISES, exerciseDef, freshExercise3d,
  carryBonusKgForStrength, staminaMaxForFitness, meleeMultForStrength,
  isSore, soreHudText, exerciseBlocker, applyExerciseSession,
  serializeExerciseSave, parseExerciseSave, registerExerciseSave,
} from '../src/renderer3d/exercise3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { createDeepSurvival, grantSkillXp, xpForNextLevel } from '../src/renderer3d/survival3d';
export { effMaxWeightKg } from '../src/renderer3d/hidecraft3d';
