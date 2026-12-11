// Entry point for the street-signs node self-check: re-exports only
// what check_streetsigns3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  STREETSIGN_MAX_PER_ZONE,
  STREETSIGN_MIN_SPACING_M,
  STREETSIGN_ATLAS_FACE_W,
  STREETSIGN_ATLAS_FACE_H,
  STREETSIGN_ATLAS_COLS,
  STREETSIGN_ATLAS_INSET_PX,
  STREETSIGN_POLE_H,
  STREETSIGN_TOP_Y,
  STREETSIGN_BOTTOM_Y,
  STREETSIGN_PLATE_H,
  planStreetSigns,
  buildStreetSigns,
  streetSignAtlasLayout,
  streetSignAtlasRect,
  buildStreetSignAtlas,
  splitStreetName,
  roadClassWeight,
  isSignableStreetName,
  drawStreetSignFace,
  drawPoleBands,
} from '../src/renderer3d/streetsigns3d';
export type { StreetSign, StreetSignPlate, StreetSignBuildResult, StreetSignAtlasRect } from '../src/renderer3d/streetsigns3d';
export { distToSegment, pointInPoly, polyBBox } from '../src/iso';
export { insideAnyWater } from '../src/zombies';
