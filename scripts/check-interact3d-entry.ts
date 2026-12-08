// Entry point for the S4 interact-registry node self-check:
// re-exports only what check_interact3d.mjs needs (kept separate
// so the other checks don't pay for bundling anything else;
// interact3d.ts is pure).
export {
  clearInteracts, interactEntries, interactPrompt, registerInteract, resolveInteract,
} from '../src/renderer3d/interact3d';
export type { InteractCtx, InteractEntry, InteractTarget, ResolvedInteract } from '../src/renderer3d/interact3d';
