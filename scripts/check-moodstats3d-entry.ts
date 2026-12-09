// Entry point for the đợt-16 moodstats node self-check: re-exports only
// what check_moodstats3d.mjs needs (moodstats3d.ts is pure — no THREE/DOM;
// the moodle ids live in moodles3d.ts, the save registry in save3d.ts,
// the [E] registry in interact3d.ts).
export {
  MOODSTATS3D, clampMood, createMoodStatsSaveFragment,
  freshMoodStatsSave3D, moodAfterAlcohol, moodAfterAntidepressant,
  moodAfterCigarette, moodAfterPress, moodAfterReading, moodAfterSleep,
  moodCritical, moodLevelNameVi, moodLevelOf, moodSev, moodStatsSaveFromSave,
  moodTickPerMin, registerMoodStatsSave, registerTvInteracts,
  stressAimMult, tvShowForHour, unhappyHealMult, unhappyXpMult,
} from '../src/renderer3d/moodstats3d';
export { MOODLE_IDS } from '../src/renderer3d/moodles3d';
export { saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { interactEntries, clearInteracts } from '../src/renderer3d/interact3d';
