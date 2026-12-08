// Entry point for the đợt-6 carsleep node self-check: re-exports only
// what check_carsleep3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; carsleep3d.ts is pure, and the
// [E] / modal / save wiring lives in main3d.ts).
export {
  CARSLEEP3D,
  carBangChancePerHour, carSleepBlocker, hasCarBlanket3D, isCarSleepDead,
  rollCarBangHour3D,
} from '../src/renderer3d/carsleep3d';
export type { CarSleepEnv, CarSleepVehicle } from '../src/renderer3d/carsleep3d';
export {
  SLEEP_SPOT3D,
  freshSleepSave3D, resolveSleep3D, sleepRestoreFor3D, sleepSaveFromSave,
} from '../src/renderer3d/sleep3d';
export type { SleepCtx3D, SleepSave3D } from '../src/renderer3d/sleep3d';
