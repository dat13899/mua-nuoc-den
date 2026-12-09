// Entry point for the UI-đợt-10 xpfb node self-check: re-exports only
// what check_xpfb3d.mjs needs (xpfb3d.ts is pure — no THREE/DOM;
// the DOM wiring + vị trí neo theo nhân vật live in main3d.ts).
export { XPFB_LIFETIME_MS, XPFB_MERGE_WINDOW_MS, isXpFloatSkill, pushXpFloat, xpFloatFrame, xpFloatText } from '../src/renderer3d/xpfb3d';
export type { XpFloatSkill, XpFloatState } from '../src/renderer3d/xpfb3d';
