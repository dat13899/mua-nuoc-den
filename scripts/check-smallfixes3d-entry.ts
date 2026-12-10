// Entry point for the đợt-24 smallfixes node self-check: re-exports
// only what check_smallfixes3d.mjs needs (sleep3d + exercise3d +
// farming3d + pillar2_3d + traps23d + interact3d are pure — no
// THREE/DOM; wiring vào main3d sống ở renderSleepModal /
// confirmSleep / doExercise / registerFarmInteracts).
export { alarmWarning3D, resolveSleep3D } from '../src/renderer3d/sleep3d';
export { EXERCISES, exerciseDef, applyExerciseSession, freshExercise3d } from '../src/renderer3d/exercise3d';
export { registerFarmInteracts } from '../src/renderer3d/farming3d';
export { registerCorpseInteracts, nearestCorpse } from '../src/renderer3d/pillar2_3d';
export { registerTraps2Interacts } from '../src/renderer3d/traps23d';
export { clearInteracts, resolveInteract, interactPrompt } from '../src/renderer3d/interact3d';
