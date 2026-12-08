// Entry point for the world-sim-3D node self-check: re-exports only
// what check_worldsim3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export { WorldSim } from '../src/renderer3d/worldSim3d';
export { newDog3D } from '../src/renderer3d/dog3d';
