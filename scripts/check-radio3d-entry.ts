// Entry point for the radio-3D node self-check: re-exports only
// what check_radio3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  RADIO3D, RADIO_ITEMS, SAFE_ZONE_RUMORS, buildBroadcastText,
  deserializeRadio, directionName, freshRadio3d, hashDay, heliWillFly,
  nearestHerd, pickBroadcastKind, rainWillFall, registerPoliceRadioInteracts,
  serializeRadio, tickRadio, tryPoliceRadioInteract3D,
} from '../src/renderer3d/radio3d';
export type { RadioCtx, RadioState3D } from '../src/renderer3d/radio3d';
