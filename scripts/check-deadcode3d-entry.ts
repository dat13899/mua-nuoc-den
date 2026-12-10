// Entry point for the deadcode node self-check: re-exports only
// what check_deadcode3d.mjs needs (alarm3d + trader3d pure; npcs.ts
// kept ONLY as the old-rule oracle for the barter equivalence check
// — the check itself importing npcs.ts does not put it in the game
// bundle).
export {
  ALARM_HOUR_MAX, ALARM_HOUR_MIN, ALARM_MAX_SLEEP_MIN,
  ALARM_MIN_SLEEP_MIN, alarmWakeAt,
} from '../src/renderer3d/alarm3d';
export { barterValue, traderValue, TRADER_VALUE } from '../src/renderer3d/trader3d';
export { barterValue as oldBarterValue } from '../src/npcs';
