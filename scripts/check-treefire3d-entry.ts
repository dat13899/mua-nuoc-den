// Entry point for the treefire node self-check: re-exports only
// what check_treefire3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DSTREE_FIRE_ENABLED,
  DSTREE_FIRE_FLAME_H,
  DSTREE_FIRE_FLAME_Y,
  DSTREE_FIRE_ASPECT,
  DSTREE_FIRE_FLAME_W,
  DSTREE_FIRE_SMOKE_H,
  DSTREE_FIRE_SMOKE_W,
  DSTREE_FIRE_SMOKE_Y,
  DSTREE_FIRE_FILE,
  dsFlameSize,
} from '../src/renderer3d/dstreefire3d';
