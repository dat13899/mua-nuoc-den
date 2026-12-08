// Entry point for the pillar2 node self-check: re-exports only what
// check_pillar2_3d.mjs needs (kept separate so the other checks don't
// pay for bundling three.js; pillar2_3d.ts is pure).
export {
  ALARM3D, CORPSE3D, WINDOWCLIMB3D,
  advanceGameClock, alarmIsRinging, alarmShouldReEmit,
  closestBoundaryPoint, corpseAgeDays, corpseLootForAge, corpsesForZone,
  hash01, houseAlarmChance, houseHasAlarm, isCorpseExpired,
  mergeAlarmSave, mergeCorpseSave, nearestCorpse, purgeExpiredCorpses,
  ringingAlarmForHouse, rollCorpseLoot, rollZombieRole, windowClimbCut,
  tryCorpseInteract3D, trySilenceAlarm3D,
} from '../src/renderer3d/pillar2_3d';
export type { Corpse3D, CorpseRole, HouseAlarm3D } from '../src/renderer3d/pillar2_3d';
