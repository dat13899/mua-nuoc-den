// Entry point for the đợt-23 farmyield node self-check: re-exports
// only what check_farmyield3d.mjs needs (farming3d + pillar2_3d +
// traps23d + interact3d are pure — no THREE/DOM; wiring vào main3d
// sống ở registerFarmInteracts/registerCorpseInteracts/registerTraps2Interacts).
export { registerFarmInteracts } from '../src/renderer3d/farming3d';
export { registerCorpseInteracts, nearestCorpse, CORPSE3D } from '../src/renderer3d/pillar2_3d';
export { registerTraps2Interacts } from '../src/renderer3d/traps23d';
export { clearInteracts, resolveInteract, interactEntries, interactPrompt } from '../src/renderer3d/interact3d';
