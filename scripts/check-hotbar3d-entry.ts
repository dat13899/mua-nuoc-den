// Entry point for the UI-đợt-5 hotbar node self-check: re-exports only
// what check_hotbar3d.mjs needs (hotbar3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export {
  HOTBAR_SIZE, assignHotbarSlot, clearHotbarSlot, emptyHotbar, hotbarSlotOf,
  isHotbarAssignableKind, pruneHotbar, registerHotbarSave, sanitizeHotbarSave,
  unassignHotbarItem,
} from '../src/renderer3d/hotbar3d';
