// Entry point for the skillsplit (tách kỹ năng đợt 16) node self-check:
// re-exports only what check_skillsplit3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js via main3d).
export {
  SKILLBOOK_SKILL_NAMES, SKILLBOOKS, SKILL_ORDER,
} from '../src/renderer3d/skillbooks3d';
export { MOVEXP3D, freshMoveXp, tickMoveXp } from '../src/renderer3d/movexp3d';
export { createDeepSurvival, grantSkillXp, xpForNextLevel, xpToReachLevel } from '../src/renderer3d/survival3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
