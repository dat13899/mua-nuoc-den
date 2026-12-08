// Entry point for the đợt-6 map-marks node self-check: re-exports only
// what check_mapmark3d.mjs needs (kept separate so the other checks
// don't pay for bundling anything else; mapmark3d.ts is pure, and the
// map/HUD/modal/save wiring lives in main3d.ts).
export {
  MAPMARK3D, MAPMARK_KINDS, MAPMARK_KIND_ORDER,
  addMapMark3D, compassArrow3D, compassDirLabel3D, compassFor3D, compassTarget3D,
  cycleTarget3D, defaultMarkName3D, deleteMapMark3D, marksInZone3D, mergeMapMarkSave,
  nearestMark3D, newMapMark3D, registerMapMarkSave, renameMapMark3D, sanitizeMarkName3D,
  setMarkKind3D,
} from '../src/renderer3d/mapmark3d';
export type { MapMark3D, MapMarkKind, MapMarkSaveHost } from '../src/renderer3d/mapmark3d';
export {
  assembleSave, registerSaveFragment, restoreSave, saveFragmentIds, saveFragmentKeys,
} from '../src/renderer3d/save3d';
