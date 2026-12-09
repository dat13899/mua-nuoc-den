// Entry point for the UI-đợt-1 moodles node self-check: re-exports only
// what check_moodles3d.mjs needs (moodles3d.ts is pure — no THREE/DOM;
// the trigger conditions + tooltip wiring live in main3d.ts).
export {
  MOODLE_IDS,
  MOODLE_SEV_LABEL,
  MOODLE_SEV_RANK,
  fatigueSev,
  hungerSev,
  knoxSev,
  moodleCellHtml,
  moodleTipText,
  poisonSev,
  thirstSev,
  wetSev,
} from '../src/renderer3d/moodles3d';
export type { MoodleCellDef, MoodleSev } from '../src/renderer3d/moodles3d';
