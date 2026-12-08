// Entry point for the skill books (sách kỹ năng) node self-check:
// re-exports only what check_skillbooks3d.mjs needs (kept separate
// so the other checks don't pay for bundling three.js via main3d).
export {
  SKILLBOOKS3D, SKILLBOOKS, SKILLBOOK_TIERS, SKILLBOOK_SKILL_NAMES,
  skillBookTier, skillBookDef, isSkillBookId, rollSkillBookId,
  skillBookTraderValue, skillBookProgressLabel, isBookRead,
  readingBlocker, applyReadingSession, freshSkillBooks3d,
  serializeSkillBooksSave, parseSkillBooksSave, registerSkillBooksSave,
} from '../src/renderer3d/skillbooks3d';
export { registerSaveFragment, assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { createDeepSurvival, grantSkillXp, xpForNextLevel } from '../src/renderer3d/survival3d';
export { rollContainerLoot } from '../src/renderer3d/loot3d';
export { rollTraderStock, rollTraderBooks, traderValue } from '../src/renderer3d/trader3d';
