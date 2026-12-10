// Entry point for the đợt-22 trunkloot node self-check: re-exports
// only what check_trunkloot3d.mjs needs (trunkloot3d.ts + loot3d.ts are
// pure — no THREE/DOM; wiring vào main3d.ts / index.html sống ở
// openLootModal + entry [E]).
export * from '../src/renderer3d/trunkloot3d';
export * from '../src/renderer3d/loot3d';
