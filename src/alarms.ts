// GĐ13 — House burglar alarms (Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// In Zomboid, some houses have burglar alarms: breaking in (here:
// opening the front door from outside) sets off a loud siren that
// draws zombies from across the neighbourhood. The player gets no
// warning — there is no UI marker on an alarmed house before it
// goes off; the risk is the point. Alarms need power: once the grid
// is down (GĐ8 shutoff) and no generator powers the house, the
// alarm stays silent, which makes the power-outage system matter.
//
// The alarm itself is scene state (triggered set + active alarm);
// this module holds the constants, the seeded alarmed flag, the
// pure trigger decision, the game-clock tick and the save shape.

import { mulberry32 } from './iso';

export const ALARM = {
  /** fraction of map houses that are alarmed (~20% — Zomboid houses
   * are alarmed often enough that breaking in is always a gamble) */
  rate: 0.2,
  /** how long the siren wails once triggered (game-minutes) */
  durationMin: 30,
  /** how far the siren carries (m) — neighbourhood-wide, well past a
   * gunshot (60m); the noise goes through the existing noise system */
  noiseRadius: 100,
  /** noise re-emit cadence (real seconds) — noise events live 5s, so
   * re-emitting every 5s keeps the attraction continuous (same
   * pattern as the GĐ8 generator hum) */
  reEmitSec: 5,
  /** the siren is audible up to this far (m); the sound level fades
   * linearly with the player's distance to the house */
  hearDist: 150,
} as const;

/**
 * Is this house alarmed? Seeded by run seed + house index: the same
 * house is always/never alarmed within one run, and the alarmed set
 * varies from run to run. Player-built structures are never alarmed
 * (they are not map houses and have no door through toggleDoor).
 */
export function isHouseAlarmed(runSeed: number, bIdx: number): boolean {
  const seed = (runSeed ^ Math.imul(bIdx + 1, 2654435761) ^ 0xa1a2d) >>> 0;
  return mulberry32(seed)() < ALARM.rate;
}

/** Plain (JSON-safe) alarm state for the save file. */
export interface AlarmSave {
  /** house indices whose alarm has already gone off (spent) */
  triggered: number[];
  /** the alarm currently wailing (null = none); endMin is the absolute
   * game-minute the siren stops */
  active: { bIdx: number; endMin: number } | null;
}

/** Live alarm state in the scene. */
export interface AlarmState {
  triggered: Set<number>;
  active: { bIdx: number; endMin: number } | null;
}

export function freshAlarmState(): AlarmState {
  return { triggered: new Set(), active: null };
}

export function serializeAlarms(s: AlarmState): AlarmSave {
  return {
    triggered: [...s.triggered].sort((a, b) => a - b),
    active: s.active ? { ...s.active } : null,
  };
}

/**
 * Restore saved alarms. A save from before this feature has no field
 * (fresh state — flags are re-derived from the run seed, none
 * triggered). An active alarm whose end already passed while the
 * save sat is dropped. The active house is always in `triggered`
 * (it was added the moment it went off) — enforced here so a
 * hand-edited save cannot re-trigger a wailing alarm.
 */
export function deserializeAlarms(save: AlarmSave | undefined, clockMin: number): AlarmState {
  if (!save) return freshAlarmState();
  const triggered = new Set(Array.isArray(save.triggered) ? save.triggered : []);
  const active =
    save.active && typeof save.active.endMin === 'number' && save.active.endMin > clockMin
      ? { ...save.active }
      : null;
  if (active) triggered.add(active.bIdx);
  return { triggered, active };
}

/**
 * The pure trigger decision — the scene passes the facts, this
 * decides. Every gate matters:
 * - alarmed: only ~20% of houses have an alarm at all;
 * - triggered: a spent alarm never goes off twice (re-opening the
 *   door after closing it stays silent);
 * - doorWasOpen: opening an already-open door is not an entry (the
 *   player just walks through — no E press, no trigger);
 * - playerInside: opening the door from INSIDE (leaving) is not
 *   breaking in;
 * - powered: no power (grid down, no generator) = no alarm.
 */
export function alarmShouldTrigger(args: {
  alarmed: boolean;
  triggered: boolean;
  doorWasOpen: boolean;
  playerInside: boolean;
  powered: boolean;
}): boolean {
  return (
    args.alarmed && !args.triggered && !args.doorWasOpen && !args.playerInside && args.powered
  );
}

/**
 * Advance the active alarm against the game clock. Returns 'active'
 * while it still wails, 'ended' the moment it expires (the caller
 * silences the siren + notice), 'none' when no alarm is running.
 * The state is mutated (active cleared on expiry).
 */
export function alarmTick(state: AlarmState, clockMin: number): 'active' | 'ended' | 'none' {
  if (!state.active) return 'none';
  if (clockMin >= state.active.endMin) {
    state.active = null;
    return 'ended';
  }
  return 'active';
}

/**
 * Siren loudness 0..1 from the player's distance to the alarmed
 * house: full volume at the door, silent at hearDist and beyond.
 */
export function alarmHearLevel(dist: number): number {
  if (dist >= ALARM.hearDist) return 0;
  if (dist <= 0) return 1;
  return Math.max(0, Math.min(1, 1 - dist / ALARM.hearDist));
}
