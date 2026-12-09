// Entry point for the UI-đợt-11 barcolors node self-check: re-exports
// only what check_barcolors3d.mjs needs (barcolors3d.ts is pure — no
// THREE/DOM; the moodle thresholds live in moodles3d.ts, the wiring
// in main3d.ts).
export { barSevClass, fatigueBarSev, foodBarSev, waterBarSev } from '../src/renderer3d/barcolors3d';
export type { BarSev } from '../src/renderer3d/barcolors3d';
export { fatigueSev, hungerSev, thirstSev } from '../src/renderer3d/moodles3d';
