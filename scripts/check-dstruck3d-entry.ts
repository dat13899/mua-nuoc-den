// Entry point for the dstruck node self-check: re-exports only what
// check_dstruck3d.mjs needs (module riêng dstruck3d.ts + hằng số plan
// từ streetprops3d.ts).
export {
  DSTRUCK_ENABLED,
  DS_TRUCK_SIZE,
  dsTruckBoxFor,
  dsTruckDirFor,
} from '../src/renderer3d/dstruck3d';
export {
  PARKED_TRUCK_COLORS,
  PARKED_TRUCK_DIMS,
  PARKED_TRUCK_MAX,
} from '../src/renderer3d/streetprops3d';
