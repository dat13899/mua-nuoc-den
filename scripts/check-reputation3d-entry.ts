// Entry point for the reputation node self-check: re-exports only
// what check_reputation3d.mjs needs (kept separate so the other
// checks don't pay for bundling barter3d's save/interact deps).
export {
  BARTER3D, REP3D, REP_TIERS, repTierForTrust, repPriceFactor, isNpcHostile,
  isNpcRefusing, barterVerdict, barterStackValue, executeBarter3D,
  freshNpcBarter3D, noteQuestCompleted, noteQuestExpired,
  repQuestBonusEligible, REP_QUEST_BONUS, shouldRepRescue,
  serializeNpcBarter3D, deserializeNpcBarter3D, registerNpcBarterSave,
  tryNpcInteract3D, registerNpcInteracts,
} from '../src/renderer3d/barter3d';
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
