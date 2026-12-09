// Entry point for the UI-đợt-10 saveio node self-check: re-exports
// only what check_saveio3d.mjs needs (saveio3d.ts is pure —
// no THREE/DOM; the live context + file wiring live in main3d.ts).
export {
  firstEmptySlot,
  sanitizeSaveFileNamePart,
  saveExportFileName,
  validateSaveFileText,
} from '../src/renderer3d/saveio3d';
