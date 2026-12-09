// Entry point for the charlook node self-check: re-exports only
// what check_charlook3d.mjs needs (charlook3d.ts is pure — no
// THREE/DOM; save fragment id/keys live in save3d.ts, wiring in
// main3d.ts).
export { APPEARANCE_DEFAULTS, APPEARANCE_LABELS, APPEARANCE_OPTIONS, pickBackWeaponId, registerAppearanceSave, sanitizeAppearance } from '../src/renderer3d/charlook3d';
export type { Appearance } from '../src/renderer3d/charlook3d';
export { saveFragmentIds, saveFragmentKeys } from '../src/renderer3d/save3d';
