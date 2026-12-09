// Entry point for the health panel (UI đợt 1) node self-check:
// re-exports only what check_healthpanel3d.mjs needs (kept separate
// so the other checks don't pay for bundling three.js via main3d).
export {
  HEALTH_BODY_PARTS, HEALTH_PART_IDS,
  PART_SEVERITY_CLASS, PART_SEVERITY_LABEL,
  woundSeverityScore, severityFromScore, partSeverity,
  woundPartOf, woundPartUnknown, worstSeverity,
  colorForGoodPct, colorForBadPct, colorForTemp,
  healthBarDefs, knoxLine, knoxStageLabel,
} from '../src/renderer3d/healthpanel3d';
export { freshMedical3d, addWound3d, bandageWound } from '../src/renderer3d/medical3d';
