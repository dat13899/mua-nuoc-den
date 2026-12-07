// Đợt 1 loop1-generator — Máy phát đốt xăng + hút xăng từ xe (3D).
// Pure TypeScript (no three.js) so node can unit-check it from
// scripts/check_generator3d.mjs.
//
// Zomboid spirit: after the Day-14 blackout the grid is gone, so a
// placed generator is the only power — but it burns fuel, it is loud,
// and it stops dead when the tank runs dry. One Can xăng = 55 fuel
// (the same 55 a can adds to a vehicle in main3d.ts), so a freshly
// crafted generator (built with 1 can) starts at 55% and runs
// ~14 game-hours before it needs a refill.

export const GENERATOR3D = {
  /** tank capacity, 0-100 (same 0-100 scale as vehicle fuel). */
  fuelMax: 100,
  /** fuel burned per game-hour while running: a full tank lasts
   *  25 game-hours (~1 game-day); one can (55) lasts ~14 hours. */
  burnPerHour: 4,
  /** one Can xăng refuels this much (same as the +55 a can adds
   *  to a vehicle). */
  canFuel: 55,
  /** power radius in metres: cooking / heat / HUD "Máy phát"
   *  count a running generator within this range. Matches the
   *  old always-on 22m radius. */
  powerRadius: 22,
  /** interact reach for refuel / status. */
  interactReach: 4.5,
  /** a running generator growls this often (absolute game-minutes)
   *  and pulls zombies within this radius. */
  noiseEveryMin: 30,
  noiseRadius: 40,
  /** warn once when fuel drops to this level while running. */
  lowFuelWarn: 15,
  /** siphoning needs the parked vehicle to hold at least this much
   *  fuel — one full can (55) per siphon, nothing created for free. */
  siphonMinVehicleFuel: 55,
} as const;

/** Fuel / running state of one placed generator. `lastNoiseMin` is
 *  in ABSOLUTE game-minutes (day * 1440 + minutes) so the 30-minute
 *  noise pulse survives the midnight wrap. */
export interface GeneratorFuelState {
  fuel: number;
  running: boolean;
  lastNoiseMin: number;
  lowWarned: boolean;
}

export function clampFuel(f: number): number {
  return Math.max(0, Math.min(GENERATOR3D.fuelMax, f));
}

/** Fresh fuel state: a crafted generator starts on the can that
 *  built it (55); a loaded one restores its saved level. A dry
 *  generator starts switched off. */
export function newGeneratorFuel(fuel: number = GENERATOR3D.canFuel, nowAbsMin = 0): GeneratorFuelState {
  const f = clampFuel(fuel);
  return { fuel: f, running: f > 0, lastNoiseMin: nowAbsMin, lowWarned: false };
}

/** Burn fuel for `gameHours` of runtime. Returns true only on the
 *  tick the tank runs dry (the generator switches off). */
export function burnFuel(g: GeneratorFuelState, gameHours: number): boolean {
  if (!g.running || gameHours <= 0) return false;
  g.fuel = clampFuel(g.fuel - GENERATOR3D.burnPerHour * gameHours);
  if (g.fuel <= 0) {
    g.fuel = 0;
    g.running = false;
    return true;
  }
  return false;
}

/** Refuel with one Can xăng: +55, capped at 100. Returns the fuel
 *  actually added (0 when the tank is already full). Refuelling a
 *  dry generator restarts it. */
export function refuelWithCan(g: GeneratorFuelState): number {
  const added = Math.min(GENERATOR3D.canFuel, GENERATOR3D.fuelMax - g.fuel);
  if (added <= 0) return 0;
  g.fuel += added;
  g.running = true;
  g.lowWarned = false;
  return added;
}

/** Is a noise pulse due? A running generator growls every 30
 *  game-minutes; the caller then alerts zombies in noiseRadius. */
export function noiseDue(g: GeneratorFuelState, nowAbsMin: number): boolean {
  if (!g.running) return false;
  if (nowAbsMin - g.lastNoiseMin >= GENERATOR3D.noiseEveryMin) {
    g.lastNoiseMin = nowAbsMin;
    return true;
  }
  return false;
}

/** Low-fuel warning: true once when fuel drops to <=15 while
 *  running; rearms on the next refuel. */
export function lowFuelDue(g: GeneratorFuelState): boolean {
  if (!g.running || g.fuel > GENERATOR3D.lowFuelWarn || g.lowWarned) return false;
  g.lowWarned = true;
  return true;
}

/** Siphon one can (55) from a parked vehicle. Returns the fuel
 *  taken, or 0 when the vehicle holds less than one can's worth —
 *  the vehicle never goes below 0 and no fuel is created. */
export function siphonAmount(vehicleFuel: number): number {
  return vehicleFuel >= GENERATOR3D.siphonMinVehicleFuel ? GENERATOR3D.canFuel : 0;
}

/** Whole game-hours of runtime left at the current fuel level. */
export function hoursLeft(g: GeneratorFuelState): number {
  return g.fuel / GENERATOR3D.burnPerHour;
}

// --- Per-zone placed-generator store (loop3-gen-vanish) -----------------
// A placed generator is a live THREE object in WorldEffects3D
// (weather3d.ts), wiped by clearAll() on every loadZone — unlike
// campfires / farm plots, which are plain data with a `zone` field
// and survive zone changes. This plain-data store is the source of
// truth across zones: snapshot the live generators before leaving a
// zone, re-place the stored ones on entering it. Fuel is the live
// tank level at snapshot time; a dry generator (fuel 0) restores
// switched off, exactly like the old single-zone restore via
// newGeneratorFuel. Zomboid logic: a generator is a physical object
// bolted to the ground where it was placed — leaving the area never
// despawns it, it keeps its fuel (it only burns while the player is
// there to run the tick; the stored level is the level it had when
// the player left).

/** One placed generator as plain save data. `zone` is the zone slug
 *  it was placed in; old saves omit it and the loader treats it as
 *  the save's zone (same convention as campfires / farm plots). */
export interface PlacedGeneratorSave {
  x: number;
  z: number;
  fuel: number;
  zone: string;
}

/** Snapshot the live generators of one zone into the store,
 *  replacing that zone's stored entries. Returns the new store
 *  (the input array is not mutated). */
export function snapshotGeneratorStore(
  store: PlacedGeneratorSave[],
  zone: string,
  live: { x: number; z: number; fuel: number }[],
): PlacedGeneratorSave[] {
  const kept = store.filter((g) => g.zone !== zone);
  for (const g of live) {
    kept.push({ x: +g.x.toFixed(1), z: +g.z.toFixed(1), fuel: g.fuel, zone });
  }
  return kept;
}

/** Generators stored for one zone — what loadZone re-places there. */
export function generatorsForZone(store: PlacedGeneratorSave[], zone: string): PlacedGeneratorSave[] {
  return store.filter((g) => g.zone === zone);
}

/** Merge a save's generator list into the store. An entry already
 *  present (same zone, < 0.6 m away) keeps the store fuel — a save
 *  is never fresher than the live snapshot taken when the player
 *  left the zone; missing entries are added, with old saves'
 *  zone-less entries belonging to the save's zone. Returns the new
 *  store (the input array is not mutated). */
export function mergeGeneratorSave(
  store: PlacedGeneratorSave[],
  list: unknown,
  fallbackZone: string,
): PlacedGeneratorSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { x?: unknown; z?: unknown; fuel?: unknown; zone?: unknown }[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    const fuel = clampFuel(typeof e.fuel === 'number' && Number.isFinite(e.fuel) ? e.fuel : GENERATOR3D.canFuel);
    if (out.some((g) => g.zone === zone && Math.hypot(g.x - (e.x as number), g.z - (e.z as number)) < 0.6)) continue;
    out.push({ x: +(e.x as number).toFixed(1), z: +(e.z as number).toFixed(1), fuel, zone });
  }
  return out;
}
