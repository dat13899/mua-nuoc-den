// Entry point for the zombie-sim-3D node self-check: re-exports only
// what check_zombieSim3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export { ZombieSim3D } from '../src/renderer3d/zombieSim3d';
export { siegeSize } from '../src/renderer3d/siege3d';
export { escapeHordeSize } from '../src/renderer3d/escape3d';
