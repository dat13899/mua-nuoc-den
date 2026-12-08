// Entry point for the radio-quest-3D node self-check: re-exports only
// what check_radioquest3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  QUEST3D, QUEST_GIVERS, QUEST_REQUESTS, QUEST_REWARDS,
  buildQuestAnnounceText, buildQuestExpiredText, checkQuestDelivery,
  completeQuest, deserializeQuest, ensureQuestForDay,
  freshRadioQuest3d, markQuestBroadcast, pendingQuestBroadcast,
  questBaseTier, questGiverName, questIssuesOnDay, questRequestValue,
  questSpotLabel, registerQuestInteracts, resolveQuestAnchor, rollQuestSpec,
  serializeQuest, tryQuestInteract3D,
} from '../src/renderer3d/radioquest3d';
export type { QuestSpec, RadioQuestState3D } from '../src/renderer3d/radioquest3d';
// Radio wiring (broadcast kind 'quest' + priority) lives in radio3d.
export {
  RADIO3D, buildBroadcastText, freshRadio3d, heliWillFly,
  pickBroadcastKind, supplyDropWillHappen, tickRadio,
} from '../src/renderer3d/radio3d';
export { TRADER_SPOTS, traderSpotIndexForDay } from '../src/renderer3d/trader3d';
