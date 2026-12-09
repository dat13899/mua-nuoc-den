// Entry point for the UI-đợt-7 keybind node self-check: re-exports only
// what check_keybind3d.mjs needs (keybind3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export { DEFAULT_KEYMAP, KEY_ACTIONS, KEY_ACTION_IDS, RESERVED_CODES, bindKey, hotbarSlotForCode, isBindableCode, keyLabel, sanitizeKeymap } from '../src/renderer3d/keybind3d';
export type { KeyAction, Keymap } from '../src/renderer3d/keybind3d';
