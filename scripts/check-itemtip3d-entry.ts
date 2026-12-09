// Entry point for the UI-đợt-3 itemtip node self-check: re-exports only
// what check_itemtip3d.mjs needs (itemtip3d.ts is pure — no THREE/DOM;
// the live context + tooltip wiring live in main3d.ts).
export { ITEMTIP_KIND_LABEL, buildItemTipHtml } from '../src/renderer3d/itemtip3d';
export type { ItemTipClothing, ItemTipInput, ItemTipRadio, ItemTipSpoil, ItemTipWeapon } from '../src/renderer3d/itemtip3d';
