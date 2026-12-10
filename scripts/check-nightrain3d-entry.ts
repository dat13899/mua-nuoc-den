// Entry point for the đợt 21 nightrain node self-check: re-exports only
// what check_nightrain3d.mjs needs.
export {
  planCityDetails,
  planStreetDetails,
  planPuddles,
  buildCity3D,
  LAMP_POOL_RADIUS,
  LAMP_MAX_PER_ZONE,
  LAMP_GLOW_VERTS,
  LIT_WINDOW_VERTS,
  CITY_LIT_FRAC,
  CITY_LIT_FRAC_GROUND,
  CITY_LIT_FRAC_UPPER,
  hash01,
} from '../src/renderer3d/cityMesh';
