// Entry point for the UI-đợt-13 hudenv node self-check: re-exports
// only what check_hudenv3d.mjs needs (hudenv3d.ts is pure — no
// THREE/DOM; the wiring lives in main3d.ts).
export { envAlertChips, HUDENV3D } from '../src/renderer3d/hudenv3d';
export type { EnvAlertInput } from '../src/renderer3d/hudenv3d';
