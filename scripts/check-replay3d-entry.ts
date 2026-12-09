// Entry point for the UI-đợt-8 replay node self-check: re-exports only
// what check_replay3d.mjs needs (playtime3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export { formatPlaytimeVi, getPlaytimeSec, parsePlaytimeSec, registerPlaytimeSave, resetPlaytime, setPlaytimeSec, tickPlaytime } from '../src/renderer3d/playtime3d';
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
export { saveSlotMeta } from '../src/renderer3d/saveload3d';
