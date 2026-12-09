// Entry point for the UI-đợt-4 craftsearch node self-check: re-exports only
// what check_craftsearch3d.mjs needs (craftsearch3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export { COOK_CATS, CRAFT_CATS, cookCatOf, cookRecipeMatch, craftCatOf, craftRecipeMatch, normSearchVi } from '../src/renderer3d/craftsearch3d';
