// Entry point for the UI-đợt-7 itemcompare node self-check: re-exports
// only what check_itemcompare3d.mjs needs (itemtip3d.ts is pure — no
// THREE/DOM; the live context + tooltip wiring live in main3d.ts).
export { ITEMTIP_KIND_LABEL, buildItemTipHtml } from '../src/renderer3d/itemtip3d';
export type { ItemTipClothing, ItemTipCompare, ItemTipInput, ItemTipWeapon } from '../src/renderer3d/itemtip3d';
