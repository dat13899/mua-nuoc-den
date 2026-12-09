// Entry point for the UI-đợt-12 mixer node self-check: re-exports
// only what check_mixer3d.mjs needs (sfx3d.ts is pure Web Audio
// logic — no THREE/DOM; ambienceState() chạy được bằng node vì
// getCtx() trả null khi không có window; settings3d.ts load/save
// nhận storage tiêm vào nên test được bằng fake storage).
export {
  ambienceState,
  getAmbientVolume,
  getMusicVolume,
  isAmbientEnabled,
  isMusicEnabled,
  setAmbientEnabled,
  setAmbientVolume,
  setMusicEnabled,
  setMusicVolume,
} from '../src/renderer3d/sfx3d';
export type { AmbienceState } from '../src/renderer3d/sfx3d';
export { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings, sanitizeSettings } from '../src/renderer3d/settings3d';
export type { GameSettings } from '../src/renderer3d/settings3d';
