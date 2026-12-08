// Entry point for the 3D loot checks (check_loot3d / check_lootdupe3d /
// check_lootrespawn3d): re-exports ONLY the kept pure modules those checks
// bundle with esbuild. Replaces scripts/check-entry.ts, which was the 2D
// mega-entry (re-exported ~100 2D modules) and was deleted with the 2D game.
export * from '../src/renderer3d/loot3d';
export * from '../src/interior';
export * from '../src/zombies';
