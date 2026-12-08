// Entry point for the NPC/trader map-marker 3D node self-check:
// re-exports only what check_npcmarkers3d.mjs needs (kept separate so
// the other checks don't pay for bundling three.js).
export { projectDots, projectZombieDots } from '../src/renderer3d/mapDots';
export type { MapDotSource } from '../src/renderer3d/mapDots';
