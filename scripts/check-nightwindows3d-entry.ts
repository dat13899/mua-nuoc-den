// Entry point for the đợt-15 nightwindows node self-check: re-exports
// only what check_nightwindows3d.mjs needs (kept separate from
// check-entry.ts so the other checks don't pay for bundling three.js).
export { planCityDetails, planStreetDetails, buildCity3D, CITY_LIT_FRAC, CITY_LIT_FRAC_GROUND, CITY_LIT_FRAC_UPPER, LIT_COLORS_3D, LIT_WINDOW_VERTS, LIT_HALO_DIM, LAMP_GLOW_VERTS, hash01 } from '../src/renderer3d/cityMesh';
export type { CityWindow, CityDetails } from '../src/renderer3d/cityMesh';
