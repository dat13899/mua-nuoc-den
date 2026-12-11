// Entry point for the signtypes node self-check: re-exports only
// what check_signtypes3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  planCityDetails,
  buildCity3D,
} from '../src/renderer3d/cityMesh';
export type { CitySign, City3DBuildResult } from '../src/renderer3d/cityMesh';
export {
  SHOP_TYPES,
  SHOP_SIGNLESS_CATS,
  SHOP_SIGNLESS_KIND,
  shopKindFor,
  shopKindForCat,
} from '../src/renderer3d/shopsigns3d';
