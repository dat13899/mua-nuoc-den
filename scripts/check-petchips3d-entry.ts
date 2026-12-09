// Entry point for the UI-đợt-9 petchips node self-check: re-exports
// only what check_petchips3d.mjs needs (petchips3d.ts is pure — no
// THREE/DOM; the wiring lives in main3d.ts).
export {
  PETCHIP_WARN_BELOW, PETCHIP_CRIT_BELOW, PETCHIP_HURT_RATIO,
  petChipLevel, buildPetChips, petChipHtml,
  type PetChipDef, type PetChipInput, type PetChipLevel,
} from '../src/renderer3d/petchips3d';
