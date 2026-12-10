// Entry point for the đợt-19 poimap node self-check: re-exports only
// what check_poimap3d.mjs needs (poimap3d.ts is pure — no THREE/DOM;
// dấu DOM + legend sống trong main3d.ts / index.html).
export { POI_MAP_KINDS, POI_MAP_MAX_DOTS, poisForMap } from '../src/renderer3d/poimap3d';
export type { PoiMapDot, PoiMapKindDef } from '../src/renderer3d/poimap3d';
