// Entry point for the UI-đợt-4 settings node self-check: re-exports only
// what check_settings3d.mjs needs (settings3d.ts is pure — no THREE/DOM;
// load/save nhận storage tiêm vào nên test được bằng fake storage).
export { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings, sanitizeSettings } from '../src/renderer3d/settings3d';
export type { GameSettings } from '../src/renderer3d/settings3d';
