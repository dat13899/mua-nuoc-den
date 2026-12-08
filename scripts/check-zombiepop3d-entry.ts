// Entry point for the zombie-pop-3D node self-check: re-exports only
// what check_zombiepop3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  LIVE_CAP, NEAR_TARGET, PER_TICK_CAP, RENDER_HIDE_DIST, RENDER_HIDE_DIST_SQ, SEPARATION_DIST,
  ZOMBIE_SLOTS, WORLD_PER_ZONE, TIER0_DIST, TIER1_DIST, TIER2_DIST,
  TIER0_DIST_SQ, TIER1_DIST_SQ, TIER2_DIST_SQ,
  RESPAWN_HOURS, RESPAWN_UNSEEN_HOURS, RESPAWN_MULT, META_CELL_SIZE,
  difficultyMult, metaCellKey, zoneCellKeys, zombieTierFor, zombieTierForSq, shouldStepTier,
  separationPush, initZombiePop, totalZombies, zoneTotal, materialize,
  dematerialize, noteKill, touchCellsNear, respawnMeta, migrateMeta,
  serializeZombiePop, deserializeZombiePop,
} from '../src/renderer3d/zombiePop3d';
export { ZombieAi3D, ZAI } from '../src/renderer3d/zombieAi3d';
