// Entry point for the đợt-20 poiloot node self-check: re-exports
// only what check_poiloot3d.mjs needs (poiloot3d.ts + loot3d.ts are
// pure — no THREE/DOM; wiring vào main3d.ts / index.html sống ở
// openLootModal).
export * from '../src/renderer3d/poiloot3d';
export * from '../src/renderer3d/loot3d';
