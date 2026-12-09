// Entry point for the UI-đợt-8 craftfilter node self-check: re-exports only
// what check_craftfilter3d.mjs needs (craftfilter3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export {
  CRAFT_RECIPE_IDS, CRAFT_XP_SKILL_LABEL, KNOWN_CRAFT_RECIPE_IDS,
  craftXpLabel, filterCraftRecipes, registerCraftfilterSave,
  sanitizeRecipeFavorites, sortCraftRecipesFavFirst, toggleRecipeFavorite,
} from '../src/renderer3d/craftfilter3d';
