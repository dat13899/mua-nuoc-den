// GĐ14 — Fire (Project Zomboid: campfires, molotovs, burning corpses).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - A campfire is built outdoors from wood and lit with a lighter or
//   matches (Zomboid: campfire kit + a fire source). It burns 1 plank
//   of fuel per game-hour, gives light + warmth in a radius, and a
//   cooking fire: the campfire counts as a stove for the cooking
//   recipes in food.ts. Rain puts it out after a few minutes in the
//   wet (Zomboid: rain kills an unprotected fire); an unlit campfire
//   can be relit while it still has fuel.
// - A molotov is a bottle of liquor + a rag wick, lit with a lighter
//   (Zomboid: Molotov Cocktail). Thrown in the facing direction, it
//   shatters into a fire pool (radius 3m, 10 real seconds). Anything
//   standing in the pool — zombie or player — takes damage per second
//   (Zomboid: fire burns whatever is in it). The pool never spreads.
// - A looted-out corpse can be burned with a lighter / matches
//   (Zomboid: burning corpses clears them). It burns 10 real seconds
//   and is gone — no smell system exists yet, so this is disposal.
// - SAFETY LIMIT (the brief's hard rule, not Zomboid's): fire NEVER
//   spreads to a house or any structure — campfires cannot be placed
//   indoors, a molotov pool can only land outdoors on dry land (a
//   throw at an indoor wall fizzles), and pools never ignite anything
//   else. Every fire self-extinguishes, and the number of fires
//   burning at once is capped (FIRE_MAX) — at the cap no new fire
//   can be started (the molotov is kept, the campfire is not built).

import type { WeatherKind } from './weather';

/** A campfire on the ground (scene-owned, saved). */
export interface Campfire {
  /** stable id (survives array filters — the cook panel references
   * it by id, never by index) */
  id: number;
  x: number;
  y: number;
  /** game-minutes of fuel left (1 plank = 60) */
  fuelMin: number;
  /** lit = burning fuel right now (unlit = out of fuel or rained out) */
  lit: boolean;
  /** game-minutes of continuous rain exposure (resets when dry) */
  rainMin: number;
}

/** A molotov fire pool (scene-owned, TRANSIENT — never saved: it
 * burns out in 10 real seconds, so a load never resurrects one). */
export interface FirePool {
  id: number;
  x: number;
  y: number;
  /** radius in metres */
  r: number;
  /** real seconds left burning */
  leftSec: number;
}

/** Game-minutes of fuel one plank adds (1 plank = 1 game-hour). */
export const CAMPFIRE_FUEL_PER_PLANK_MIN = 60;
/** Planks the campfire recipe consumes — they ARE the initial fuel
 * (4 planks built = 4 game-hours of fire before more wood is needed). */
export const CAMPFIRE_START_PLANKS = 4;
/** Fuel a fresh campfire starts with (game-minutes). */
export const CAMPFIRE_START_FUEL_MIN = CAMPFIRE_START_PLANKS * CAMPFIRE_FUEL_PER_PLANK_MIN;
/** Light + warmth radius of a burning campfire (m). */
export const CAMPFIRE_RADIUS = 6;
/** How much night darkness a nearby campfire cuts (torch = 0.25). */
export const CAMPFIRE_LIGHT = 0.35;
/** Game-minutes of rain that put a campfire out. */
export const CAMPFIRE_RAIN_MIN = 3;
/** How far a thrown molotov flies (m). */
export const MOLOTOV_RANGE = 6;
/** Radius of the fire pool a molotov leaves (m). */
export const MOLOTOV_POOL_RADIUS = 3;
/** Real seconds a molotov pool burns. */
export const MOLOTOV_POOL_SEC = 10;
/** HP lost per real second standing in a fire pool (shambler 50 HP
 * dies in ~3.3s, crawler 45 HP in 3s, runner 40 HP in ~2.7s). */
export const FIRE_DPS = 15;
/** Max fires burning at once (lit campfires + active pools +
 * burning corpses). At the cap no new fire can be started. */
export const FIRE_MAX = 8;
/** Real seconds a corpse burns before it is gone. */
export const CORPSE_BURN_SEC = 10;
/** Real seconds the corpse-burning timed action takes. */
export const CORPSE_BURN_TIME_SEC = 5;
/** Real seconds relighting a campfire takes. */
export const CAMPFIRE_RELIGHT_SEC = 3;
/** E reach for a campfire (m) — same as furniture containers. */
export const CAMPFIRE_REACH = 2;

/** A fresh campfire, lit, with its build planks as fuel. */
export function freshCampfire(id: number, x: number, y: number): Campfire {
  return { id, x, y, fuelMin: CAMPFIRE_START_FUEL_MIN, lit: true, rainMin: 0 };
}

/** Weather that puts a fire out (rain of either strength, and snow). */
export function isWetWeather(weather: WeatherKind): boolean {
  return weather === 'rain_light' || weather === 'rain_heavy' || weather === 'snow';
}

export interface Extinguished {
  fire: Campfire;
  reason: 'fuel' | 'rain';
}

/**
 * Advance all campfires by `gmin` game-minutes. A lit campfire burns
 * fuel (1 plank / game-hour); rain accumulates and puts it out after
 * CAMPFIRE_RAIN_MIN minutes; dry weather resets the rain exposure.
 * Returns the fires that went out this tick (with the reason), so the
 * scene can show a notice — a fire that is already out is untouched.
 */
export function tickCampfires(
  campfires: Campfire[],
  gmin: number,
  raining: boolean,
): Extinguished[] {
  const out: Extinguished[] = [];
  for (const cf of campfires) {
    if (!cf.lit) continue;
    cf.fuelMin -= gmin;
    if (cf.fuelMin <= 0) {
      cf.fuelMin = 0;
      cf.lit = false;
      cf.rainMin = 0;
      out.push({ fire: cf, reason: 'fuel' });
      continue;
    }
    if (raining) {
      cf.rainMin += gmin;
      if (cf.rainMin >= CAMPFIRE_RAIN_MIN) {
        cf.lit = false;
        cf.rainMin = 0;
        out.push({ fire: cf, reason: 'rain' });
      }
    } else {
      cf.rainMin = 0;
    }
  }
  return out;
}

/** Advance all fire pools by `dtSec` real seconds; expired ones drop. */
export function tickPools(pools: FirePool[], dtSec: number): FirePool[] {
  for (const p of pools) p.leftSec -= dtSec;
  return pools.filter((p) => p.leftSec > 0);
}

/** Is this point inside a fire pool? (edge counts — the pool is a disc). */
export function poolContains(pool: FirePool, x: number, y: number): boolean {
  return Math.hypot(pool.x - x, pool.y - y) <= pool.r;
}

/**
 * GĐ71 — fire extinguisher (magazine recipe). Uses per canister:
 * 5, on the multi-use "uses" counter (ItemInstance.uses — the gun
 * cleaning kit that used to share this field was removed in GĐ82).
 * The extinguisher only puts out molotov fire
 * pools — campfires and burning corpses are deliberate fires, not
 * something you spray away.
 */
export const EXTINGUISHER_USES = 5;
/** Reach of the extinguisher: the nearest pool within this many metres. */
export const EXTINGUISHER_RANGE_M = 3;

/** The nearest fire pool within range of (x, y), or null. */
export function nearestPoolInRange(pools: FirePool[], x: number, y: number, rangeM: number = EXTINGUISHER_RANGE_M): FirePool | null {
  let best: FirePool | null = null;
  let bestD = rangeM;
  for (const p of pools) {
    const d = Math.hypot(p.x - x, p.y - y) - p.r;
    if (d <= bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Put out one pool (returns the pools without it). */
export function extinguishPool(pools: FirePool[], pool: FirePool): FirePool[] {
  return pools.filter((p) => p.id !== pool.id);
}

export interface FireWorld {
  isInsideBuilding(x: number, y: number): boolean;
  isWater(x: number, y: number): boolean;
}

/**
 * Where a thrown molotov lands. The bottle flies `range` metres in
 * `dir` from `from`, but fire can only exist outdoors on dry land:
 * scan back from the target toward the thrower in 0.5m steps and take
 * the furthest valid point. Null = no valid point on the whole path
 * (the thrower is indoors and the bottle would land inside) — the
 * molotov fizzles instead of starting an indoor fire.
 */
export function molotovLanding(
  fromX: number,
  fromY: number,
  dirX: number,
  dirY: number,
  range: number,
  world: FireWorld,
): { x: number; y: number } | null {
  const len = Math.hypot(dirX, dirY);
  const dx = len > 0 ? dirX / len : 1;
  const dy = len > 0 ? dirY / len : 0;
  for (let d = range; d >= 0.5; d -= 0.5) {
    const x = fromX + dx * d;
    const y = fromY + dy * d;
    if (!world.isInsideBuilding(x, y) && !world.isWater(x, y)) return { x, y };
  }
  return null;
}

/**
 * Does the player carry a fire source (lighter or matches)? `countOf`
 * is the caller's inventory counter (countOfDef in the scene) — the
 * pure function stays inventory-free so the check can drive it.
 */
export function hasFireSource(countOf: (id: string) => number): boolean {
  return countOf('lighter') > 0 || countOf('matches') > 0;
}

/**
 * Advance the burning-corpses map (corpse id -> real seconds left)
 * by `dtSec`. Returns the ids whose burn finished — the scene removes
 * those corpses. Entries at/below zero are removed from the map.
 */
export function tickBurnTimes(burning: Map<number, number>, dtSec: number): number[] {
  const done: number[] = [];
  for (const [id, left] of burning) {
    const next = left - dtSec;
    if (next <= 0) {
      burning.delete(id);
      done.push(id);
    } else {
      burning.set(id, next);
    }
  }
  return done;
}

/** Total fires burning right now (the cap counts all three kinds). */
export function burningFireCount(litCampfires: number, pools: number, burning: number): number {
  return litCampfires + pools + burning;
}

/** Can a new fire be started at this moment (under the cap)? */
export function canStartFire(litCampfires: number, pools: number, burning: number): boolean {
  return burningFireCount(litCampfires, pools, burning) < FIRE_MAX;
}

/** Nearest campfire within `maxDist` (lit or not — null when none). */
export function nearestCampfire(
  campfires: Campfire[],
  x: number,
  y: number,
  maxDist: number,
): Campfire | null {
  let best: Campfire | null = null;
  let bestD = maxDist;
  for (const cf of campfires) {
    const d = Math.hypot(cf.x - x, cf.y - y);
    if (d < bestD) {
      bestD = d;
      best = cf;
    }
  }
  return best;
}

/** Nearest LIT campfire within `maxDist` (null when none). */
export function nearestLitCampfire(
  campfires: Campfire[],
  x: number,
  y: number,
  maxDist: number,
): Campfire | null {
  let best: Campfire | null = null;
  let bestD = maxDist;
  for (const cf of campfires) {
    if (!cf.lit) continue;
    const d = Math.hypot(cf.x - x, cf.y - y);
    if (d < bestD) {
      bestD = d;
      best = cf;
    }
  }
  return best;
}
