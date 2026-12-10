// Entry point for the streetpolish node self-check: re-exports only
// what check_streetpolish3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  planCityDetails,
  buildCity3D,
  CITY_BAND_H,
  CITY_BAND_DIM,
  CITY_BAND_OFF,
  LAMP_GLOW_VERTS,
  LAMP_POOL_RADIUS,
} from '../src/renderer3d/cityMesh';
export type { CitySign, City3DBuildResult } from '../src/renderer3d/cityMesh';
export {
  SHOP_TYPES,
  shopKindFor,
  shopKindForCat,
} from '../src/renderer3d/shopsigns3d';
