// GĐ12 — Helicopter event (Project Zomboid's signature event).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - The helicopter comes in the first week (day 6-9 of the run) and
//   repeats every 10-20 days. The schedule is rolled from the run seed,
//   so it is stable per run and survives save/load (the scene stores
//   the next event minute + the event index; the flight parameters are
//   rolled deterministically from runSeed + event index).
// - The day before an event the radio warns at 09:00 (the same slot
//   as the GĐ8 power/water warnings). The event itself is announced
//   when it starts — the player hears it whether or not the radio is on.
// - Flight: enter from a map edge, fly to the player's area, circle
//   it, then leave by the nearest edge. ~30 m/s (a real helicopter
//   cruise speed), total ~2-3 game-hours. The circle centre chases the
//   player (Zomboid: the helicopter follows you — you cannot just walk
//   away from it), so the horde it drags follows too.
// - Noise: while overhead the helicopter roars continuously (radius
//   200m — far bigger than a gunshot's 60m). Zombies in range
//   investigate its GROUND position through the EXISTING noise /
//   investigate path (the scene re-emits a noise event along the flight
//   path; updateZombies does the rest). The helicopter never attacks.
//   After it leaves, the attracted zombies stay in the area (they
//   investigate, look around, then wander — they are never removed
//   except as corpses). That is the whole point of the event.
// - Population: the event attracts EXISTING zombies only — it spawns
//   nothing. The normal respawn trickle still refills toward POP.cap
//   (80), clamped by the eye-fix2 rule, so the cap is never exceeded.
// - Counterplay: staying indoors does not hide the player from the
//   noise (the horde still comes to the area), but zombies that cannot
//   see the player do not chase — the existing LOS / investigate rules
//   already give this behaviour, so no special "hidden" flag is added.

import { mulberry32 } from './iso';
import { SURVIVAL } from './survival';

export const HELI = {
  /** first event: day 6-9 of the run (Zomboid: the helicopter comes in the first week) */
  firstDayMin: 6,
  firstDayMax: 9,
  /** repeats: 10-20 days after the previous event */
  repeatMinDays: 10,
  repeatMaxDays: 20,
  /** event start hour: 09:00-12:00 (morning, after the 09:00 radio slot) */
  startHourMin: 9,
  startHourMax: 12,
  /** flight speed (m/s real time — a real helicopter cruises ~30 m/s) */
  speed: 30,
  /** noise radius (m) — far bigger than a gunshot's 60m */
  noiseRadius: 200,
  /** re-emit the noise after the helicopter has moved this far (m) */
  noiseReEmitDist: 100,
  /** ...or after this many real seconds, whichever comes first */
  noiseReEmitSec: 4,
  /** circle radius around the player (m) — inside the noise radius,
   * so the roar always covers the player's area while it circles */
  circleRadius: 120,
  /** circle phase duration (game-minutes) */
  circleMinMin: 100,
  circleMaxMin: 150,
  /** how fast the circle centre chases the player (m per game-minute
   * = 10 m/s real — faster than the player's 6.5 m/s run) */
  anchorSpeed: 25,
  /** visual altitude (m) — how far above its ground shadow the body is drawn */
  altitude: 6,
  /** rotor sound audible range (m) */
  audibleRange: 800,
  /** how far outside the map edge the flight starts / ends (m) */
  entryOffset: 150,
} as const;

/** Metres the helicopter covers per game-minute (30 m/s real time). */
export function heliSpeedPerMin(): number {
  return HELI.speed / SURVIVAL.minPerRealSec;
}

// --- scheduling ---------------------------------------------------------------
/**
 * Roll the event day/hour for event `index` (0 = first event of the
 * run, >= 1 = a repeat `repeatMinDays`-`repeatMaxDays` after `prevDay`).
 * Deterministic per (runSeed, index) — no RNG state to persist.
 */
export function rollEventDay(
  runSeed: number,
  index: number,
  prevDay: number,
): { day: number; hour: number } {
  const rng = mulberry32((runSeed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0);
  const hour =
    HELI.startHourMin + Math.floor(rng() * (HELI.startHourMax - HELI.startHourMin + 1));
  if (index === 0) {
    const day = HELI.firstDayMin + Math.floor(rng() * (HELI.firstDayMax - HELI.firstDayMin + 1));
    return { day, hour };
  }
  const day = prevDay + HELI.repeatMinDays + Math.floor(rng() * (HELI.repeatMaxDays - HELI.repeatMinDays + 1));
  return { day, hour };
}

/** Absolute game-minute an event starts on `day` at `hour`. */
export function eventStartMin(day: number, hour: number): number {
  return (day - 1) * 1440 + hour * 60;
}

/**
 * Next event on/after `fromDay` for a run whose schedule was never
 * stored (a save from before this feature): roll the schedule forward
 * from index 0 until the day is not in the past. Returns the
 * day/hour/index of that event.
 */
export function nextEventAfter(
  runSeed: number,
  fromDay: number,
): { day: number; hour: number; index: number } {
  let index = 0;
  let prevDay = 0;
  for (;;) {
    const e = rollEventDay(runSeed, index, prevDay);
    if (e.day >= fromDay) return { ...e, index };
    prevDay = e.day;
    index++;
    if (index > 100) return { ...e, index }; // unreachable guard
  }
}

// --- flight path ---------------------------------------------------------------
export interface MapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** A random point on a map edge, outside the map (the flight enters from here). */
export function pickEntryPoint(rng: () => number, bounds: MapBounds): { x: number; y: number } {
  const edge = Math.floor(rng() * 4);
  const t = rng();
  switch (edge) {
    case 0: // north edge (y = south, so the north edge is minY)
      return { x: bounds.minX + t * (bounds.maxX - bounds.minX), y: bounds.minY - HELI.entryOffset };
    case 1: // south edge
      return { x: bounds.minX + t * (bounds.maxX - bounds.minX), y: bounds.maxY + HELI.entryOffset };
    case 2: // west edge
      return { x: bounds.minX - HELI.entryOffset, y: bounds.minY + t * (bounds.maxY - bounds.minY) };
    default: // east edge
      return { x: bounds.maxX + HELI.entryOffset, y: bounds.minY + t * (bounds.maxY - bounds.minY) };
  }
}

/** The nearest point on the map edge (outside it), for leaving by the shortest way out. */
export function nearestEdgePoint(
  x: number,
  y: number,
  bounds: MapBounds,
  offset: number = HELI.entryOffset,
): { x: number; y: number } {
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
  const dTop = y - bounds.minY;
  const dBottom = bounds.maxY - y;
  const dLeft = x - bounds.minX;
  const dRight = bounds.maxX - x;
  const m = Math.min(dTop, dBottom, dLeft, dRight);
  if (m === dTop) return { x: clamp(x, bounds.minX, bounds.maxX), y: bounds.minY - offset };
  if (m === dBottom) return { x: clamp(x, bounds.minX, bounds.maxX), y: bounds.maxY + offset };
  if (m === dLeft) return { x: bounds.minX - offset, y: clamp(y, bounds.minY, bounds.maxY) };
  return { x: bounds.maxX + offset, y: clamp(y, bounds.minY, bounds.maxY) };
}

/**
 * Roll the flight parameters for event `index` (deterministic per
 * run): the entry point, the circle duration and the orbit direction.
 */
export function rollFlightParams(
  runSeed: number,
  index: number,
  bounds: MapBounds,
): { entry: { x: number; y: number }; circleMin: number; dir: 1 | -1 } {
  // 0x48454c49 = "HELI" — a salt so the flight rolls differ from the
  // schedule rolls (same runSeed + index, different stream)
  const rng = mulberry32((runSeed ^ Math.imul(index + 1, 0x9e3779b9) ^ 0x48454c49) >>> 0);
  return {
    entry: pickEntryPoint(rng, bounds),
    circleMin: HELI.circleMinMin + Math.floor(rng() * (HELI.circleMaxMin - HELI.circleMinMin + 1)),
    dir: rng() < 0.5 ? 1 : -1,
  };
}

export type HeliPhase = 'approach' | 'circle' | 'leave';

/** Serializable flight state (plain data — it is stored in the save). */
export interface HeliFlightState {
  phase: HeliPhase;
  /** game-minutes spent in the current phase */
  phaseMin: number;
  /** entry point (map edge, outside the map) */
  entryX: number;
  entryY: number;
  /** circle centre — chases the player while the helicopter flies */
  anchorX: number;
  anchorY: number;
  /** orbit angle (rad) and direction (+1 counter-clockwise, -1 clockwise) */
  angle: number;
  dir: 1 | -1;
  /** current orbit radius (m) — spirals out to circleRadius after the
   * approach, so the helicopter buzzes the player first, then circles */
  radius: number;
  /** circle phase duration (game-minutes), rolled at event start */
  circleMin: number;
  /** leave target (nearest map edge point, set when the circle ends) */
  exitX: number;
  exitY: number;
  /** map bounds (for the leave target) */
  bounds: MapBounds;
  /** current ground position */
  x: number;
  y: number;
  /** current heading (world angle, rad) — for drawing the body */
  heading: number;
}

/**
 * Start a flight: from `entry` to the player's position (`anchor`),
 * then circle it, then leave. The approach chases the LIVE anchor, so
 * the helicopter buzzes the player wherever they are when it arrives.
 */
export function createFlight(
  entry: { x: number; y: number },
  anchor: { x: number; y: number },
  bounds: MapBounds,
  circleMin: number,
  dir: 1 | -1,
): HeliFlightState {
  return {
    phase: 'approach',
    phaseMin: 0,
    entryX: entry.x,
    entryY: entry.y,
    anchorX: anchor.x,
    anchorY: anchor.y,
    angle: Math.atan2(anchor.y - entry.y, anchor.x - entry.x),
    dir,
    radius: 0,
    circleMin,
    exitX: entry.x,
    exitY: entry.y,
    bounds: { ...bounds },
    x: entry.x,
    y: entry.y,
    heading: Math.atan2(anchor.y - entry.y, anchor.x - entry.x),
  };
}

/** Move the circle centre toward the player (it chases at anchorSpeed). */
function moveAnchor(f: HeliFlightState, px: number, py: number, gmin: number): void {
  const step = HELI.anchorSpeed * gmin;
  const dx = px - f.anchorX;
  const dy = py - f.anchorY;
  const d = Math.hypot(dx, dy);
  if (d <= step || d < 0.01) {
    f.anchorX = px;
    f.anchorY = py;
  } else {
    f.anchorX += (dx / d) * step;
    f.anchorY += (dy / d) * step;
  }
}

const clampNum = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * Advance the flight by `gmin` game-minutes (the clock runs 10x while
 * the player sleeps, so the flight is driven by game-minutes, not real
 * seconds). Returns the phase after the step ('done' when the
 * helicopter has left the map).
 */
export function updateFlight(
  f: HeliFlightState,
  gmin: number,
  playerX: number,
  playerY: number,
): HeliPhase | 'done' {
  const speed = heliSpeedPerMin();
  if (f.phase === 'approach') {
    moveAnchor(f, playerX, playerY, gmin);
    // chase the LIVE anchor (the player): the helicopter buzzes the
    // player wherever they are when it arrives, then spirals out
    const step = speed * gmin;
    const dx = f.anchorX - f.x;
    const dy = f.anchorY - f.y;
    const d = Math.hypot(dx, dy);
    f.phaseMin += gmin;
    if (d <= step) {
      f.x = f.anchorX;
      f.y = f.anchorY;
      // enter the circle: the orbit starts where the helicopter is
      // (on top of the player) and spirals out to the orbit radius.
      // The angle continues the approach heading, so there is no jump.
      const adx = f.x - f.anchorX;
      const ady = f.y - f.anchorY;
      f.radius = Math.hypot(adx, ady);
      f.angle = f.radius > 1 ? Math.atan2(ady, adx) : f.heading;
      f.phase = 'circle';
      f.phaseMin = 0;
      f.heading = f.angle + (f.dir * Math.PI) / 2;
    } else {
      f.x += (dx / d) * step;
      f.y += (dy / d) * step;
      f.heading = Math.atan2(dy, dx);
    }
    return f.phase;
  }
  if (f.phase === 'circle') {
    f.phaseMin += gmin;
    moveAnchor(f, playerX, playerY, gmin);
    // spiral out (or in) to the orbit radius, at most 30 m per
    // game-minute — smooth in both directions
    const dr = HELI.circleRadius - f.radius;
    const rStep = 30 * gmin;
    f.radius += clampNum(dr, -rStep, rStep);
    // orbit: the angle advances at tangential speed / radius
    f.angle += (f.dir * speed * gmin) / Math.max(f.radius, 1);
    f.x = f.anchorX + Math.cos(f.angle) * f.radius;
    f.y = f.anchorY + Math.sin(f.angle) * f.radius;
    f.heading = f.angle + (f.dir * Math.PI) / 2;
    if (f.phaseMin >= f.circleMin) {
      const exit = nearestEdgePoint(f.x, f.y, f.bounds);
      f.exitX = exit.x;
      f.exitY = exit.y;
      f.phase = 'leave';
      f.phaseMin = 0;
      f.heading = Math.atan2(exit.y - f.y, exit.x - f.x);
    }
    return f.phase;
  }
  // leave
  const step = speed * gmin;
  const dx = f.exitX - f.x;
  const dy = f.exitY - f.y;
  const d = Math.hypot(dx, dy);
  f.phaseMin += gmin;
  if (d <= step) {
    f.x = f.exitX;
    f.y = f.exitY;
    return 'done';
  }
  f.x += (dx / d) * step;
  f.y += (dy / d) * step;
  f.heading = Math.atan2(dy, dx);
  return f.phase;
}

/** Rotor loudness 0..1 from the player's distance to the helicopter (audible ~800m). */
export function rotorLevel(dist: number): number {
  if (dist >= HELI.audibleRange) return 0;
  return Math.max(0, 1 - dist / HELI.audibleRange);
}

// --- save / load ---------------------------------------------------------------
/** Plain copy of a flight state (for the save). */
export function serializeFlight(f: HeliFlightState): HeliFlightState {
  return { ...f, bounds: { ...f.bounds } };
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

/**
 * Validate an unknown value as a flight state (a corrupt / hand-edited
 * save must never break the flight — returns null, the caller then
 * treats the event as not in progress).
 */
export function deserializeFlight(v: unknown): HeliFlightState | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const nums = [
    'phaseMin', 'entryX', 'entryY', 'anchorX', 'anchorY',
    'angle', 'radius', 'circleMin', 'exitX', 'exitY', 'x', 'y', 'heading',
  ];
  if (!nums.every((k) => isNum(o[k]))) return null;
  if (o.phase !== 'approach' && o.phase !== 'circle' && o.phase !== 'leave') return null;
  if (o.dir !== 1 && o.dir !== -1) return null;
  if (typeof o.bounds !== 'object' || o.bounds === null) return null;
  const b = o.bounds as Record<string, unknown>;
  if (!isNum(b.minX) || !isNum(b.minY) || !isNum(b.maxX) || !isNum(b.maxY)) return null;
  return {
    phase: o.phase,
    phaseMin: o.phaseMin as number,
    entryX: o.entryX as number,
    entryY: o.entryY as number,
    anchorX: o.anchorX as number,
    anchorY: o.anchorY as number,
    angle: o.angle as number,
    dir: o.dir as 1 | -1,
    radius: o.radius as number,
    circleMin: o.circleMin as number,
    exitX: o.exitX as number,
    exitY: o.exitY as number,
    bounds: { minX: b.minX as number, minY: b.minY as number, maxX: b.maxX as number, maxY: b.maxY as number },
    x: o.x as number,
    y: o.y as number,
    heading: o.heading as number,
  };
}
