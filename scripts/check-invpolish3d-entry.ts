// Entry point for the UI-đợt-5 invpolish node self-check: re-exports only
// what check_invpolish3d.mjs needs (invpolish3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export { INV_KIND_ORDER, INV_SORTS, compareInvStacks, isFavoriteIn, registerInvpolishSave, sanitizeFavorites, sortInvStacks, splitQty, toggleFavoriteIn } from '../src/renderer3d/invpolish3d';
