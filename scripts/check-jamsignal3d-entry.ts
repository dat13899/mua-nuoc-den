// Entry point for the đợt-17 jamsignal node self-check: re-exports only
// what check_jamsignal3d.mjs needs (toastlog3d.ts + itemtip3d.ts are pure
// — no THREE/DOM; the live wiring lives in main3d.ts / combat3d.ts).
export { CRITICAL_TOAST_PATTERNS, classifyToast } from '../src/renderer3d/toastlog3d';
export type { ToastLevel } from '../src/renderer3d/toastlog3d';
export { buildItemTipHtml } from '../src/renderer3d/itemtip3d';
export type { ItemTipInput, ItemTipWeapon } from '../src/renderer3d/itemtip3d';
