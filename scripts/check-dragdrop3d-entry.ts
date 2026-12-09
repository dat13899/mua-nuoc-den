// Entry point for the UI-đợt-9 dragdrop node self-check: re-exports
// only what check_dragdrop3d.mjs needs (dragdrop3d.ts is pure —
// no THREE/DOM; the live context + pointer wiring live in main3d.ts).
export {
  DRAG_START_DIST_PX,
  dragGhostText, dragSourceFromLootRow, dragSourceFromPlayerRow,
  resolveDragDrop,
} from '../src/renderer3d/dragdrop3d';
export type { DragDropAction, DragPane, DragSource } from '../src/renderer3d/dragdrop3d';
