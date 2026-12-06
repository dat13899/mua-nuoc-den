// GĐ14 — Kỹ năng Điện (Electrical), kiểu Project Zomboid.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Electrical 0-10 like every other skill (XP 100*(n+1) per level,
//   see skills.ts). It is the "wiring" skill: hotwiring a car needs
//   Electrical 1 (Zomboid: Electrical 1 + Mechanics 2) OR Mechanics 1
//   (this game's GĐ9 gate, kept so old runs keep working); the
//   effective level for the chance/time is the higher of the two.
// - Flashlight: battery + bulb, brighter than a torch (light 0.4 vs
//   0.25) — but the charge still only lasts 6 game-hours, like a
//   torch (Zomboid flashlights eat batteries; a new one costs a fresh
//   battery + bulb).
// - Handheld radio: the same `radio` item houses already have (1
//   battery per 6 game-hours, 09:00 forecast + shutoff warnings) —
//   Electrical 2 lets you BUILD one from radio parts + wire + battery.
// - Generator: Zomboid generators wear out with use and need
//   Electrical to repair. A running generator loses 1 condition per
//   game-hour; at 0 it stops and cannot be restarted until repaired
//   (Electrical 3 + scrap metal + wire, timed, restores 30 + 5/level,
//   faster at higher levels).
// - Motion sensor (Zomboid: a door sensor built from electronics):
//   placed on a door, it chirps + warns when a zombie comes within
//   10m of that door (at most once per 5 game-minutes per sensor, so
//   a horde loitering outside does not spam the player).

export const ELECTRICAL = {
  /** GĐ9 hotwire gate, kept (Mechanics 1 still opens a car). */
  hotwireMinMechanics: 1,
  /** GĐ14: the Zomboid Electrical path (Electrical 1 also opens a car). */
  hotwireMinElectrical: 1,
  /** flashlight light value (torch is 0.25). */
  flashlightLight: 0.4,
  /** one flashlight charge = 6 game-hours (same as a torch). */
  flashlightBurnMin: 360,
  /** a sensor trips on a zombie within this many metres of its door. */
  sensorRange: 10,
  /** game-minutes between two alerts from the same sensor. */
  sensorCooldownMin: 5,
  /** real seconds between sensor scans. */
  sensorScanSec: 1,
  /** max sensors placed at once (a house has few doors worth guarding). */
  sensorMax: 10,
  /** the player must stand this close to a door opening to place one. */
  sensorPlaceReach: 2,
  /** generator condition lost per game-hour while running. */
  genWearPerHour: 1,
  /** Electrical level needed to repair a broken generator. */
  genRepairMinLevel: 3,
  /** generator condition restored by one repair (+5 per level). */
  genRepairBase: 30,
  genRepairPerLevel: 5,
  /** base seconds a generator repair takes (before the level speed-up). */
  genRepairTimeSec: 30,
} as const;

/** A motion sensor placed on a door (building index + last alert time). */
export interface MotionSensor {
  bIdx: number;
  /** game-minute of the last alert (placement sets this to "cooldown
   * already passed", so a sensor trips at once if a zombie is there). */
  lastAlertMin: number;
}

/** Hotwiring needs Mechanics 1 (GĐ9) OR Electrical 1 (GĐ14, Zomboid). */
export function canHotwireEither(mechanicsLevel: number, electricalLevel: number): boolean {
  return (
    mechanicsLevel >= ELECTRICAL.hotwireMinMechanics ||
    electricalLevel >= ELECTRICAL.hotwireMinElectrical
  );
}

/** The level that drives the hotwire chance/time: the higher skill. */
export function hotwireEffectiveLevel(mechanicsLevel: number, electricalLevel: number): number {
  return Math.max(mechanicsLevel, electricalLevel);
}

/** Repair work gets faster with Electrical: -5% / level (floor x0.5). */
export function electricalTimeMult(electricalLevel: number): number {
  return Math.max(0.5, 1 - 0.05 * electricalLevel);
}

/** Generator condition restored by one repair (+30 + 5/level). */
export function genRepairAmount(electricalLevel: number): number {
  return ELECTRICAL.genRepairBase + ELECTRICAL.genRepairPerLevel * electricalLevel;
}

/** A generator's condition (0-100); old saves have no field — a
 * generator that never wore down is at full condition. */
export function genCondition(g: { condition?: number }): number {
  return g.condition ?? 100;
}

/** Condition after running `hoursOn` game-hours (wear 1/hour, floor 0). */
export function genWearAfter(condition: number, hoursOn: number): number {
  return Math.max(0, condition - ELECTRICAL.genWearPerHour * hoursOn);
}

/** Distance from a point to the nearest of `pts` (Infinity when none). */
export function nearestDist(x: number, y: number, pts: { x: number; y: number }[]): number {
  let best = Infinity;
  for (const p of pts) best = Math.min(best, Math.hypot(p.x - x, p.y - y));
  return best;
}

/**
 * Scan every sensor against the zombie positions: returns the indices
 * of sensors that should alert now (a zombie within 10m of the door
 * AND the 5-game-minute cooldown since its last alert has passed).
 * `doorPos` maps a building index to its door midpoint (the scene's
 * getDoor). Pure, so the check script can drive it with fake
 * doors/zombies.
 */
export function scanMotionSensors(
  sensors: MotionSensor[],
  zombies: { x: number; y: number }[],
  doorPos: (bIdx: number) => { x: number; y: number },
  clockMin: number,
): number[] {
  const fired: number[] = [];
  for (let i = 0; i < sensors.length; i++) {
    const s = sensors[i];
    if (clockMin - s.lastAlertMin < ELECTRICAL.sensorCooldownMin) continue;
    const d = doorPos(s.bIdx);
    if (nearestDist(d.x, d.y, zombies) <= ELECTRICAL.sensorRange) fired.push(i);
  }
  return fired;
}
