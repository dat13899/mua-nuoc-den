// Entry point for the UI-đợt-6 saveload node self-check: re-exports only
// what check_saveload3d.mjs needs (saveload3d.ts is pure — no THREE/DOM/
// storage; the live context + modal wiring live in main3d.ts).
export { SAVE_SLOT_COUNT, SAVE_KEY_BASE, SAVE_DIFF_LABEL, saveKeyForSlot, isSaveSlot, clampSaveSlot, saveSlotMeta, mostRecentSlot } from '../src/renderer3d/saveload3d';
export type { SaveSlotMeta } from '../src/renderer3d/saveload3d';
