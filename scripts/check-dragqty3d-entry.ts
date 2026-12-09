// Entry point for the UI-đợt-11 dragqty node self-check: re-exports
// only what check_dragqty3d.mjs needs (dragdrop3d.ts + splitQty của
// invpolish3d.ts đều pure — no THREE/DOM; popup + wiring sống trong
// main3d.ts).
export {
  dragNeedsQtyChoice, dragQtyOptions,
} from '../src/renderer3d/dragdrop3d';
export type { DragQtyMode, DragQtyOption } from '../src/renderer3d/dragdrop3d';
export { splitQty } from '../src/renderer3d/invpolish3d';
