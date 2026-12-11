// Entry point for the bandall node self-check: re-exports only
// what check_bandall3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export {
  planCityDetails,
  buildCity3D,
  CITY_BAND_H,
  CITY_BAND_DIM,
  CITY_BAND_OFF,
} from '../src/renderer3d/cityMesh';
export type { CityBand, City3DBuildResult } from '../src/renderer3d/cityMesh';
