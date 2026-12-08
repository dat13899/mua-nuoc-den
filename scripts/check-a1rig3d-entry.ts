// Entry point for the pillar-A1 node self-check: re-exports only
// what check_a1rig3d.mjs needs (stealth3d.ts is pure; zombieAi3d.ts
// is pure too and carries the sight/hearing integration, so both
// bundle here — the mesh/key/HUD wiring lives in main3d.ts and is
// asserted statically; the in-game autotest `stealth` covers the
// real behaviour).
export {
  STEALTH3D,
  footstepNoiseRadius3d,
  isAttackFromBehind3d,
  meleeDamageWithBackstab3d,
  moveSpeed3d,
  sightRange3d,
} from '../src/renderer3d/stealth3d';
export { ZAI, ZombieAi3D } from '../src/renderer3d/zombieAi3d';
export type { AiZombieLike, AiWorld } from '../src/renderer3d/zombieAi3d';
