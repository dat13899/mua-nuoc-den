// Entry point for the map-zombie-dots node self-check: re-exports only
// what check_map_zombies.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export { projectZombieDots } from '../src/renderer3d/mapDots';
export type { MapDotSource, MapDot } from '../src/renderer3d/mapDots';
