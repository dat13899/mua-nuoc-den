// Entry point for the đợt-17 lootqty node self-check: re-exports only
// what check_lootqty3d.mjs needs (dragdrop3d.ts + moodstats3d.ts đều
// pure — no THREE/DOM; popup + wiring sống trong main3d.ts).
export {
  dragNeedsQtyChoice, dragQtyOptions,
} from '../src/renderer3d/dragdrop3d';
export type { DragQtyMode, DragQtyOption } from '../src/renderer3d/dragdrop3d';
export { tvShowForHour } from '../src/renderer3d/moodstats3d';
