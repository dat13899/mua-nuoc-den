// Entry point for the dstruckdrive node self-check: re-exports only
// what check_dstruckdrive3d.mjs needs (pure logic from vehicles3d.ts
// + carsleep3d.ts; dstruck3d.ts for the shared billboard helpers).
export {
  VEHICLES3D,
  rollVehicleFuel,
  trunkAdd,
  trunkCapacityKg,
} from '../src/renderer3d/vehicles3d';
export {
  CARSLEEP3D,
  carSleepBlocker,
} from '../src/renderer3d/carsleep3d';
export { DSTRUCK_ENABLED } from '../src/renderer3d/dstruck3d';
