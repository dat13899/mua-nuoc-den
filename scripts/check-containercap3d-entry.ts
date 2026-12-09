// Entry point for the UI-đợt-7 containercap node self-check: re-exports
// only what check_containercap3d.mjs needs (containercap3d.ts is pure —
// no THREE/DOM; the live context + store wiring live in main3d.ts).
export {
  CONTAINER_CAPACITY_KG, CONTAINER_DEFAULT_CAP_KG,
  containerCapacityKg, containerFreeKg, containerFittingQty, containerWeight,
} from '../src/renderer3d/containercap3d';
export type { ContainerStack } from '../src/renderer3d/containercap3d';
