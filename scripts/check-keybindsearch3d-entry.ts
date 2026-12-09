// Entry point for the UI-đợt-14 keybindsearch node self-check:
// re-exports only what check_keybindsearch3d.mjs needs
// (keybindsearch3d.ts is pure — no THREE/DOM; the live context +
// modal wiring live in main3d.ts).
export {
  filterKeybindActions,
  keybindSearchMatch,
} from '../src/renderer3d/keybindsearch3d';
export { normSearchVi } from '../src/renderer3d/craftsearch3d';
export { KEY_ACTIONS } from '../src/renderer3d/keybind3d';
