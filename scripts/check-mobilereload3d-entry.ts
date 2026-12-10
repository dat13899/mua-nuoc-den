// Entry point for the đợt-18 mobilereload node self-check: re-exports
// only what check_mobilereload3d.mjs needs (itemtip3d.ts + onboard3d.ts
// đều pure — no THREE/DOM; menu + wiring sống trong main3d.ts).
export {
  buildItemTipHtml, gunJamHint, gunReloadHint,
} from '../src/renderer3d/itemtip3d';
export type { ItemTipInput } from '../src/renderer3d/itemtip3d';
export { ONBOARD_HINTS, onboardHintText } from '../src/renderer3d/onboard3d';
export type { OnboardHintId } from '../src/renderer3d/onboard3d';
