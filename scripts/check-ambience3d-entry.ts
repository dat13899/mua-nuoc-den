// Entry point for the ambience node self-check: re-exports only
// what check_ambience3d.mjs needs (ambience3d.ts + settings3d.ts
// are pure — no THREE/DOM; audio engine lives in sfx3d.ts, wiring
// in main3d.ts).
export { AMBIENCE3D, AMBIENCE_CHORDS, chordAt, groanLevel, nextGroanDelayMs, rainLevel, windLevel } from '../src/renderer3d/ambience3d';
export { DEFAULT_SETTINGS, loadSettings, saveSettings, sanitizeSettings, SETTINGS_KEY } from '../src/renderer3d/settings3d';
export { AUTOTEST_NAMES } from '../src/renderer3d/autotest3d';
