// Entry point for the zombie-index-3D node self-check: re-exports only
// what check_zombieindex3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export { ZombieAi3D, ZAI } from '../src/renderer3d/zombieAi3d';
export { createSpatialIndex } from '../src/renderer3d/spatial3d';
export type { AiZombieLike } from '../src/renderer3d/zombieAi3d';
