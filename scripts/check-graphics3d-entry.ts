// Entry point for the UI-đợt-11 graphics node self-check: re-exports
// only what check_graphics3d.mjs needs (graphics3d.ts is pure — no
// THREE/DOM; settings3d.ts load/save nhận storage tiêm vào nên test
// được bằng fake storage).
export {
  DEFAULT_GRAPHICS_QUALITY,
  GRAPHICS_PRESETS,
  GRAPHICS_QUALITIES,
  graphicsPixelRatioCap,
  graphicsQualityLabel,
  graphicsShadowsEnabled,
  sanitizeGraphicsQuality,
} from '../src/renderer3d/graphics3d';
export type { GraphicsQuality, GraphicsPreset } from '../src/renderer3d/graphics3d';
export { DEFAULT_SETTINGS, SETTINGS_KEY, loadSettings, saveSettings, sanitizeSettings } from '../src/renderer3d/settings3d';
export type { GameSettings } from '../src/renderer3d/settings3d';
