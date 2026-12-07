// Entry point for the zombie-AI-3D node self-check: re-exports only
// what check_zombie_ai3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export { ZombieAi3D, ZAI, NOISE_RADIUS_3D, segmentCrossesBlocked } from '../src/renderer3d/zombieAi3d';
export { isWallBlocked, computeDoor } from '../src/interior';
export type { AiZombieLike, AiWorld, AiEvent } from '../src/renderer3d/zombieAi3d';
