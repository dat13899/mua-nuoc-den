// Entry point for the autotest node self-check: re-exports only what
// check_autotest3d.mjs needs (kept separate so the other checks don't
// pay for bundling three.js; autotest3d.ts is pure).
export {
  AUTOTEST_NAMES, BROADCAST_SLOTS, formatAutotestLine,
  minutesToNextBroadcastSlot, parseAutotestParam,
} from '../src/renderer3d/autotest3d';
export type { AutotestName } from '../src/renderer3d/autotest3d';
