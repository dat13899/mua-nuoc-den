// Entry point for the UI-đợt-5 timespeed node self-check: re-exports only
// what check_timespeed3d.mjs needs (timespeed3d.ts is pure — no THREE/DOM;
// the live context + modal wiring live in main3d.ts).
export { TIME_SPEEDS, TIME_SPEED_DEFAULT, TIME_SPEED_LABELS, TIME_SPEED_TITLES, clampTimeSpeed, isTimeSpeed, nextTimeSpeed, timeSpeedFactor } from '../src/renderer3d/timespeed3d';
export type { TimeSpeed } from '../src/renderer3d/timespeed3d';
