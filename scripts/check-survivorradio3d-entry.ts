// Entry point for the survivor-radio node self-check: re-exports only
// what check_survivorradio3d.mjs needs (kept separate so the other
// checks don't pay for bundling three.js).
export {
  SURVIVOR3D, SURVIVOR_GROUP, SURVIVOR_CONTACTS, SURVIVOR_STORIES,
  SURVIVOR_TRADE_PAIRS, buildSurvivorText, checkSurvivorTrade,
  deserializeSurvivor, freshSurvivor3d, isSurvivorHour,
  minutesToNextSurvivorSlot, registerSurvivorHourly,
  registerSurvivorInteracts, registerSurvivorSave,
  resolveSurvivorAnchor, rollSurvivorMeetup, serializeSurvivor,
  survivorContactName, survivorMeetupAnnouncesToday, survivorMeetupToday,
  survivorSignal, survivorSlotIndex, survivorStoryForDay,
  survivorTradeValue, trySurvivorInteract3D,
} from '../src/renderer3d/survivor3d';
export type {
  SurvivorBroadcastCtx, SurvivorHourlyHost, SurvivorInteractHost,
  SurvivorMeetupSpec, SurvivorSaveHost, SurvivorSignal, SurvivorState3D,
  SurvivorTradePair,
} from '../src/renderer3d/survivor3d';
export {
  RADIO3D, freshRadio3d,
} from '../src/renderer3d/radio3d';
export {
  onHour, runHourlyCallbacks,
} from '../src/renderer3d/clock3d';
export {
  TRADER_SPOTS, traderSpotIndexForDay, traderValue,
} from '../src/renderer3d/trader3d';
export {
  questIssuesOnDay, questSpotLabel, rollQuestSpec,
} from '../src/renderer3d/radioquest3d';
