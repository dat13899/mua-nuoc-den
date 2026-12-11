// Entry point for the đợt-27 stallloot node self-check: re-exports
// only what check_stallloot3d.mjs needs (stallloot3d.ts + loot3d.ts
// + containercap3d.ts are pure — no THREE/DOM; wiring vào main3d.ts
// / cityMesh.ts / index.html sống ở openLootModal + entry [E] +
// shopFrontProps).
export * from '../src/renderer3d/stallloot3d';
export * from '../src/renderer3d/loot3d';
export * from '../src/renderer3d/containercap3d';
