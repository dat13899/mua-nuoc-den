// Entry point for the shop-signs node self-check: re-exports only
// what check_shopsigns3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  SHOP_TYPES,
  SHOP_SIGN_FACE_W,
  SHOP_SIGN_FACE_H,
  SHOP_SIGN_ATLAS_SIZE,
  SHOP_SIGNLESS_CATS,
  SHOP_SIGNLESS_KIND,
  SHOP_MOTORBIKE_MAX,
  SHOP_STALL_MAX,
  SHOP_POT_MAX,
  SHOP_BIN_MAX,
  SHOP_MOTORBIKE_OFFSET,
  SHOP_STALL_OFFSET,
  SHOP_POT_OFFSET,
  MOTORBIKE_COLORS,
  STALL_CANOPY_COLORS,
  shopHash01,
  shopKindFor,
  shopKindForCat,
  shopSignTextColor,
  DS_BOARD_TEXT_COLOR,
  drawShopSignFace,
  makeShopSignAtlas,
  buildShopSignTextMesh,
  planShopFrontProps,
} from '../src/renderer3d/shopsigns3d';
export type {
  ShopType,
  ShopSignInput,
  ShopFrontProps,
  ShopMotorbike,
  ShopStall,
  ShopPot,
  ShopBin,
} from '../src/renderer3d/shopsigns3d';
export {
  planCityDetails,
  buildCity3D,
  hash01,
  AWNING_COLORS,
  AWNING_STRIPES,
  SIGN_COLORS,
} from '../src/renderer3d/cityMesh';
export type { CitySign, City3DBuildResult } from '../src/renderer3d/cityMesh';
export { distToSegment, pointInPoly, polyBBox } from '../src/iso';
export { insideAnyWater } from '../src/zombies';
