// Entry point for the escape-campaign-3D node self-check: re-exports only
// what check_escape3d.mjs needs (kept separate so the other checks
// don't pay for bundling three.js).
export {
  ESCAPE3D, ESCAPE_CHECKLIST, ESCAPE_SPOT_LABEL,
  advanceContact, buildEscapeAnnounceText, buildEscapeFlightReminderText,
  checkBoarding, checkHandIn, checkPrep, checklistComplete,
  checklistStatus, completeBoarding, completeHandIn, deserializeEscape,
  ensureEscapeForDay, escapeHordeSize, escapeHudLines, escapeSpotLabel,
  freshEscape3d, isFlightDay, markEscapeBroadcast, markMissed,
  nextFlightDay, pendingEscapeBroadcast, registerEscapeInteracts,
  resolveEscapeAnchor, serializeEscape, tryEscapeInteract3D,
} from '../src/renderer3d/escape3d';
export type { EscapeState3D, EscapeStatus } from '../src/renderer3d/escape3d';
// Radio wiring (broadcast kind 'escape' + priority) lives in radio3d.
export {
  buildBroadcastText, freshRadio3d, pickBroadcastKind, tickRadio,
} from '../src/renderer3d/radio3d';
export { TRADER_SPOTS, resolveTraderAnchor } from '../src/renderer3d/trader3d';
