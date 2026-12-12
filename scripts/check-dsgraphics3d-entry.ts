// Entry point for the dsgraphics node self-check: re-exports only
// what check_dsgraphics3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  DSTREE_ENABLED,
  DSTREE_SINK_ENABLED,
  DSTREE_TREE_HEIGHT,
} from '../src/renderer3d/dstree3d';
export {
  DSHOUSE_ENABLED,
  DSHOUSE_MAX_H,
  DSHOUSE_DECAL_OFF,
  DSHOUSE_DOOR_DECAL_OFF,
  DS_DECAL_DEFS,
  DS_FURN_SPRITES,
  DS_WALL_TILE_FILES,
  dsWallTileVariant,
  dsWinDecalSize, dsDoorDecalSize, dsRailingDecalSize, dsSignDecalSize,
  dsSignTextRect,
  dsFurnSpriteSize,
} from '../src/renderer3d/dshouse3d';
