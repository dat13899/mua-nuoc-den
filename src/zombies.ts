// GĐ3 — Zombie types, senses, line-of-sight, noise, hordes, population.
// Pure TypeScript so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Three types. Shambler = the GĐ1 zombie (numbers unchanged).
//   Runner: fast, rare, more common at night (Zomboid "sprinters").
//   Crawler: a zombie that fell and keeps crawling — slow, low, hard to
//   see in grass / at night (Zomboid crawlers).
// - Sight: distance + a forward cone (zombies mostly notice what is in
//   front of them); a short rear range for things right behind them.
//   Sight IS blocked by buildings (line-of-sight); hearing and smell
//   are NOT blocked by walls (Zomboid: sound/smell pass through, muffled).
// - Noise: swinging a weapon, slamming a door, gunshots (no guns yet —
//   the radius is defined so a future gun can plug in) attract zombies
//   in a radius; they investigate the noise location.
// - Hordes: zombies spawn in groups clustered at busy places (shops,
//   schools, restaurants, markets) and slowly migrate across the map.
// - Population: density follows the area (commercial/school/busy roads
//   = dense, quiet residential streets = sparse); kills are replaced by
//   a slow trickle of new zombies from outside the player's view
//   (Zomboid-style respawn — never in view).

import { SURVIVAL } from './survival';
import { pointInPoly } from './iso';
import type { GameMap } from './mapData';

/**
 * fix-vision-night (B4): zombie NIGHT sight, rebalanced.
 * The old numbers (shambler 30m / runner 35m at night) let zombies
 * out-see the player at night (player night sight was 12m, now 19m)
 * — nights were only survivable by running (6.5 m/s), which is loud
 * and tiring, while a night runner chases at 5.31 m/s, faster than
 * the player's 4.2 m/s walk. New numbers: shambler 20m, runner 23m
 * (same 2/3 scale as the shambler), crawler 20m (unchanged — it was
 * already 20m). Day sight is UNCHANGED (25/30/15). Hearing, smell
 * and the sight cones are UNCHANGED — only the night range moved.
 * NOTE: SURVIVAL.zombieSightNight is still 30 and is intentionally
 * NOT used here any more; survival.ts is owned by survival tuning
 * (another worker) and its value is pinned by check_phase1 — the
 * live night range is this constant + the per-type table below.
 */
export const ZOMBIE_SIGHT_NIGHT_M = 20;

export type ZombieType = 'shambler' | 'runner' | 'crawler';

export interface ZombieTypeStats {
  hp: number;
  walkSpeed: number; // m/s wandering
  chaseSpeed: number; // m/s chasing
  attackDamage: number;
  attackCooldown: number; // s between bites
  attackRange: number; // m
  sightDay: number; // m
  sightNight: number; // m
  /** cos(half-angle) of the sight cone (0.5 = 120-degree cone) */
  sightConeCos: number;
  /** m: sees the player behind it within this (short) range */
  rearSight: number;
  hearWalk: number; // m: hears the player walking
  hearRun: number; // m: hears the player running
  smell: number; // m: senses the player (not blocked by walls)
  smellBleeding: number; // m: smell radius while the player is bleeding
  spawnWeightDay: number; // relative spawn weight (day)
  spawnWeightNight: number; // relative spawn weight (night)
}

export const ZOMBIE_TYPES: Record<ZombieType, ZombieTypeStats> = {
  shambler: {
    // GĐ1 numbers, unchanged (check_phase1 pins them via SURVIVAL)
    hp: SURVIVAL.zombieHp,
    walkSpeed: SURVIVAL.zombieWalkSpeed,
    chaseSpeed: SURVIVAL.zombieChaseSpeed,
    attackDamage: SURVIVAL.zombieAttackDamage,
    attackCooldown: SURVIVAL.zombieAttackCooldown,
    attackRange: SURVIVAL.zombieAttackRange,
    sightDay: SURVIVAL.zombieSight,
    sightNight: ZOMBIE_SIGHT_NIGHT_M, // fix-vision-night (B4): 30 -> 20m (SURVIVAL.zombieSightNight stays 30, see header)
    sightConeCos: 0.5, // 120-degree cone
    rearSight: 4,
    hearWalk: SURVIVAL.zombieHearWalk,
    hearRun: SURVIVAL.zombieHearRun,
    smell: 5,
    smellBleeding: 12,
    spawnWeightDay: 0.87,
    spawnWeightNight: 0.84,
  },
  runner: {
    // Zomboid sprinter: fast when it chases, wanders slowly otherwise.
    // Chase 4.5 < player walk 4.2? No: 4.5 > 4.2 — a runner CATCHES a
    // walking player, but the player still outruns it (run 6.5, and
    // 4.5 * 1.18 = 5.31 < 6.5 at night). Keener senses than a shambler.
    hp: 45,
    walkSpeed: 1.2,
    chaseSpeed: 4.5,
    attackDamage: 12,
    attackCooldown: 1.0,
    attackRange: 1.2,
    sightDay: 30,
    sightNight: 23, // fix-vision-night (B4): 35 -> 23m (same 2/3 scale as shambler 30 -> 20)
    sightConeCos: 0.5, // 120-degree cone
    rearSight: 4,
    hearWalk: 8,
    hearRun: 20,
    smell: 5,
    smellBleeding: 12,
    spawnWeightDay: 0.05, // rare by day...
    spawnWeightNight: 0.08, // ...more common at night
  },
  crawler: {
    // Zomboid crawler: fell down and keeps crawling. Slow, low, hard to
    // see — dangerous when you are looting or in the dark, not in a chase.
    hp: 40,
    walkSpeed: 0.5,
    chaseSpeed: 0.6,
    attackDamage: 8,
    attackCooldown: 1.5,
    attackRange: 1.0,
    sightDay: 15,
    sightNight: 20,
    sightConeCos: 0.7, // ~90-degree cone (low, limited view)
    rearSight: 3,
    hearWalk: 6, // worse hearing (head near the ground)
    hearRun: 15,
    smell: 5,
    smellBleeding: 12,
    spawnWeightDay: 0.08,
    spawnWeightNight: 0.08,
  },
};

// --- population: density, hordes, respawn ------------------------------------

/** True if the point is inside any building footprint on the map. */
export function insideAnyBuilding(map: GameMap, x: number, y: number): boolean {
  for (const b of map.buildings) {
    if (pointInPoly(x, y, b.poly)) return true;
  }
  return false;
}

/** True if the point is in any water polygon on the map. */
export function insideAnyWater(map: GameMap, x: number, y: number): boolean {
  for (const w of map.water) {
    if (pointInPoly(x, y, w.poly)) {
      if (w.holes && w.holes.some((h) => pointInPoly(x, y, h))) continue;
      return true;
    }
  }
  return false;
}

/**
 * The closest point on any road polyline to (x, y) that is walkable
 * (not inside a building or water). OSM data has roads whose points lie
 * inside building footprints (driveways under a roof, a road through a
 * yard), so the geometrically-closest road point is not always walkable:
 * in that case fall back to the closest *sampled* road point that is.
 */
export function nearestRoadPoint(map: GameMap, x: number, y: number): { x: number; y: number } {
  let best = { d: Infinity, x, y };
  for (const r of map.roads) {
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      let t = 0;
      if (len2 > 0) t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      const d = Math.hypot(x - px, y - py);
      if (d < best.d) best = { d, x: px, y: py };
    }
  }
  if (!insideAnyBuilding(map, best.x, best.y) && !insideAnyWater(map, best.x, best.y)) {
    return { x: best.x, y: best.y };
  }
  // closest road point is itself indoors: search sampled road points
  // (every 25m along every road), nearest walkable one wins
  const pts: { x: number; y: number; d: number }[] = [];
  for (const r of map.roads) {
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.floor(len / 25));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        pts.push({ x: px, y: py, d: Math.hypot(px - x, py - y) });
      }
    }
  }
  pts.sort((a, b) => a.d - b.d);
  for (const p of pts) {
    if (!insideAnyBuilding(map, p.x, p.y) && !insideAnyWater(map, p.x, p.y)) {
      return { x: p.x, y: p.y };
    }
  }
  // pathological: every road point is indoors — return the closest anyway
  return pts.length > 0 ? { x: pts[0].x, y: pts[0].y } : { x, y };
}
