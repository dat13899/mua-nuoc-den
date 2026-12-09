// Entry point for the UI-đợt-12 stambar node self-check: re-exports
// only what check_stambar3d.mjs needs (stambar3d.ts is pure — no
// THREE/DOM; the fatigue colour comes from barcolors3d.ts, the
// wiring in main3d.ts).
export { STAMINA_BAD_BELOW_PCT, STAMINA_WARN_BELOW_PCT, staminaBarSev } from '../src/renderer3d/stambar3d';
export { fatigueBarSev } from '../src/renderer3d/barcolors3d';
export type { BarSev } from '../src/renderer3d/barcolors3d';
