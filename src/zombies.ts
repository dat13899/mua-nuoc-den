// GĐ3 — Zombie types, senses, line-of-sight, noise, hordes, population.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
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

/** Roll a zombie type from the spawn weights (day or night). */
export function rollZombieType(rng: () => number, night: boolean): ZombieType {
  const r = rng();
  const run = night ? ZOMBIE_TYPES.runner.spawnWeightNight : ZOMBIE_TYPES.runner.spawnWeightDay;
  const crawl = night
    ? ZOMBIE_TYPES.crawler.spawnWeightNight
    : ZOMBIE_TYPES.crawler.spawnWeightDay;
  if (r < run) return 'runner';
  if (r < run + crawl) return 'crawler';
  return 'shambler';
}

/** Chase speed for a type, with the night multiplier applied. */
export function chaseSpeedOf(type: ZombieType, night: boolean): number {
  const s = ZOMBIE_TYPES[type].chaseSpeed;
  return night ? s * SURVIVAL.zombieNightSpeedMult : s;
}

/** Wander speed for a type, with the night multiplier applied. */
export function walkSpeedOf(type: ZombieType, night: boolean): number {
  const s = ZOMBIE_TYPES[type].walkSpeed;
  return night ? s * SURVIVAL.zombieNightSpeedMult : s;
}

/** Sight range for a type, day or night. */
export function sightRangeOf(type: ZombieType, night: boolean): number {
  const s = ZOMBIE_TYPES[type];
  return night ? s.sightNight : s.sightDay;
}

// --- geometry: line-of-sight -----------------------------------------------
/** True if the two segments intersect (including touching / overlapping). */
export function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const d1 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d2 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  const d3 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d4 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const s1 = Math.sign(d1);
  const s2 = Math.sign(d2);
  const s3 = Math.sign(d3);
  const s4 = Math.sign(d4);
  if (s1 * s2 < 0 && s3 * s4 < 0) return true;
  // touching / collinear overlap: an endpoint lies on the other segment
  const onSeg = (px: number, py: number, x1: number, y1: number, x2: number, y2: number): boolean =>
    px >= Math.min(x1, x2) - 1e-9 &&
    px <= Math.max(x1, x2) + 1e-9 &&
    py >= Math.min(y1, y2) - 1e-9 &&
    py <= Math.max(y1, y2) + 1e-9;
  if (s1 === 0 && onSeg(ax, ay, cx, cy, dx, dy)) return true;
  if (s2 === 0 && onSeg(bx, by, cx, cy, dx, dy)) return true;
  if (s3 === 0 && onSeg(cx, cy, ax, ay, bx, by)) return true;
  if (s4 === 0 && onSeg(dx, dy, ax, ay, bx, by)) return true;
  return false;
}

/** True if the segment crosses any edge of the polygon. */
export function segmentIntersectsPoly(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  poly: [number, number][],
): boolean {
  for (let i = 0; i < poly.length; i++) {
    const [px1, py1] = poly[i];
    const [px2, py2] = poly[(i + 1) % poly.length];
    if (segmentsIntersect(x1, y1, x2, y2, px1, py1, px2, py2)) return true;
  }
  return false;
}

/**
 * True if the segment's line of sight is blocked by any of the given
 * building footprints. Either endpoint inside a polygon also counts as
 * blocked (the sight line must cross that building's wall to get out).
 */
export function segmentBlockedByPolys(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  polys: [number, number][][],
): boolean {
  for (const poly of polys) {
    if (pointInPoly(x1, y1, poly) || pointInPoly(x2, y2, poly)) return true;
    if (segmentIntersectsPoly(x1, y1, x2, y2, poly)) return true;
  }
  return false;
}

/** True if the segment crosses any interior wall segment. */
export function segmentBlockedByWalls(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  walls: [number, number, number, number][],
): boolean {
  for (const [wx1, wy1, wx2, wy2] of walls) {
    if (segmentsIntersect(x1, y1, x2, y2, wx1, wy1, wx2, wy2)) return true;
  }
  return false;
}

// --- senses ------------------------------------------------------------------
/**
 * Sight: in range AND (inside the forward cone OR within the short rear
 * range) AND the line of sight is not blocked. `blocked` is computed by
 * the caller (it needs the map's building grid).
 */
export function canSee(
  type: ZombieType,
  night: boolean,
  dist: number,
  inCone: boolean,
  blocked: boolean,
): boolean {
  if (dist > sightRangeOf(type, night)) return false;
  if (!inCone && dist > ZOMBIE_TYPES[type].rearSight) return false;
  if (blocked) return false;
  return true;
}

/** True if the direction to the player is inside the zombie's sight cone. */
export function inSightCone(
  dx: number,
  dy: number,
  faceX: number,
  faceY: number,
  type: ZombieType,
): boolean {
  const d = Math.hypot(dx, dy);
  if (d < 0.01) return true;
  return (dx * faceX + dy * faceY) / d >= ZOMBIE_TYPES[type].sightConeCos;
}

/** Hearing: the player is moving and within the (unblocked) hear radius. */
export function canHear(type: ZombieType, dist: number, playerMoving: boolean, playerRunning: boolean): boolean {
  if (!playerMoving) return false;
  const r = playerRunning ? ZOMBIE_TYPES[type].hearRun : ZOMBIE_TYPES[type].hearWalk;
  return dist < r;
}

/**
 * Smell: the player is within the (unblocked) smell radius. Bleeding
 * (GĐ6 wounds) extends it — for now the scene passes false.
 */
export function canSmell(type: ZombieType, dist: number, bleeding: boolean): boolean {
  const s = ZOMBIE_TYPES[type];
  return dist < (bleeding ? s.smellBleeding : s.smell);
}

// --- noise -------------------------------------------------------------------
export type NoiseKind = 'swing' | 'door' | 'gunshot' | 'dismantle' | 'break' | 'generator' | 'car' | 'crash' | 'alarm';

/** How far a noise carries (m). Gunshot is defined now so a future gun
 * (or a car backfire) can plug into the same system. */
export const NOISE_RADIUS: Record<NoiseKind, number> = {
  swing: 8, // a melee swing (Zomboid: melee is quiet, not silent)
  door: 15, // a door slammed open/shut
  gunshot: 60, // a gunshot carries across the neighbourhood
  dismantle: 20, // smashing furniture / hammering a barricade (GĐ4)
  break: 25, // a zombie smashing through planks / a door (GĐ4)
  generator: 30, // GĐ8: a running generator hums across the street
  car: 25, // GĐ9: a running car engine (re-emitted while driving)
  crash: 30, // GĐ9: running over a zombie / hitting a wall or another car
  alarm: 100, // GĐ13: a house burglar alarm wails across the neighbourhood
};

/** True if a zombie at `dist` from the noise hears it. */
export function noiseHeard(dist: number, kind: NoiseKind): boolean {
  return dist < NOISE_RADIUS[kind];
}

// --- population: density, hordes, respawn ------------------------------------
export const POP = {
  /** zombies alive at the start of a run (GĐ1 count, kept) */
  initial: SURVIVAL.zombieCount,
  /** hard cap on living zombies at Normal difficulty (performance +
   * balance). The scene scales it by the difficulty preset
   * (Easy 240 / Normal 400 / Hard 600) — see MapScene.popCap; the
   * HUD, respawn and every cap check use that, never this raw value. */
  cap: 400,
  /** fraction of scattered spawns placed on roads 100-300m from spawn
   * (the first-minute ring): the player meets zombies almost
   * immediately, but spawn itself stays clear (roadPoint already
   * rejects <spawnMinPlayerDist). The rest spread across the whole
   * map by density.
   * fix-balance (B2): was 0.35 — measured on the live map, 0.35 put
   * 39-62 zombies inside a 250m disc around the player at spawn
   * (the audit's count). 0.15 + the wider 100m clear ring below
   * roughly halves that disc count (~20-30) while keeping the
   * total at POP.initial (200 Normal), so the far map is thinner
   * but the town is still populated. The old 0.25 (zombie-density2)
   * felt empty only because the check counted a disc while the
   * player sees a ~15,000 m^2 viewport — 0.15 keeps ~2-3 zombies
   * visible per frame at spawn instead of ~4-5. */
  nearSpawnFrac: 0.15,
  /** outer radius of the near-spawn ring (m) */
  nearSpawnRadius: 300,
  /** horde centres on the map */
  hordeCount: 10,
  /** zombies in one horde at spawn */
  hordeMin: 2,
  hordeMax: 3,
  /** wander radius around a horde centre */
  hordeRadius: 25,
  /** horde migration: new target every 60-120s, drift 0.5 m/s */
  migrateMin: 60,
  migrateMax: 120,
  migrateSpeed: 0.5,
  /** new migration target: within 250m of the old centre */
  migrateRange: 250,
  /** min distance between horde centres at spawn */
  centreSpacing: 120,
  /** respawn: check every 8 real seconds */
  respawnInterval: 8,
  /** extra respawn when the population is below 25% of the cap */
  respawnLowFrac: 0.25,
  /** never spawn within this distance of the player.
   * fix-balance (B2): was 60m — with nearSpawnFrac 0.35 the ring
   * started right at the edge of sight, so the first zombies were
   * already shambling in. 100m gives the player a full clear
   * breathing space at spawn; the ring is now 100-300m. */
  spawnMinPlayerDist: 100,
  /** lose the player after this long without seeing/hearing/smelling */
  loseSightAfter: 3,
  /** stand and look around this long after reaching a noise / last seen */
  investigateLook: 2.5,
  /** how close counts as "reached" an investigate target */
  investigateArrive: 2,
  /** LOS cache: re-test a zombie's sight line at most every 0.25s */
  losCacheTime: 0.25,
} as const;

/** POI kinds that draw crowds (shops, schools, food, services). */
const BUSY_POI = new Set([
  'supermarket',
  'restaurant',
  'cafe',
  'fast_food',
  'food_court',
  'school',
  'marketplace',
  'cinema',
  'hospital',
  'police',
  'bank',
  'convenience',
  'clothes',
  'fuel',
]);

const POI_WEIGHT: Record<string, number> = {
  supermarket: 3,
  school: 3,
  hospital: 3,
  marketplace: 3,
  restaurant: 2,
  cafe: 2,
  fast_food: 2,
  fuel: 2,
};

export interface HordeCandidate {
  x: number;
  y: number;
  weight: number;
}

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

/**
 * Candidate horde centres: busy POIs + commercial/school building
 * centroids. Weight = how busy the place is. Centres are always
 * walkable outdoor points: a POI / centroid inside a footprint (or in
 * water) is nudged to the nearest road point, so a horde never anchors
 * inside a wall where its zombies would crowd against it.
 */
export function hordeCenterCandidates(map: GameMap): HordeCandidate[] {
  const out: HordeCandidate[] = [];
  const push = (x: number, y: number, weight: number): void => {
    if (insideAnyBuilding(map, x, y) || insideAnyWater(map, x, y)) {
      const p = nearestRoadPoint(map, x, y);
      x = p.x;
      y = p.y;
    }
    out.push({ x, y, weight });
  };
  for (const p of map.pois) {
    if (!BUSY_POI.has(p.kind)) continue;
    push(p.x, p.y, POI_WEIGHT[p.kind] ?? 1);
  }
  for (const b of map.buildings) {
    if (b.cat !== 'commercial' && b.cat !== 'school') continue;
    let cx = 0;
    let cy = 0;
    for (const [x, y] of b.poly) {
      cx += x;
      cy += y;
    }
    push(cx / b.poly.length, cy / b.poly.length, b.cat === 'school' ? 3 : 2);
  }
  return out;
}

/**
 * Pick `count` horde centres from the candidates: highest weight first,
 * suppressing any candidate within `spacing` of an already-picked one,
 * so the hordes spread across the map instead of stacking on one mall.
 */
export function pickHordeCenters(
  map: GameMap,
  rng: () => number,
  count: number = POP.hordeCount,
  spacing: number = POP.centreSpacing,
): { x: number; y: number }[] {
  const cands = hordeCenterCandidates(map).sort((a, b) => b.weight - a.weight);
  const picked: { x: number; y: number }[] = [];
  for (const c of cands) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < spacing)) continue;
    picked.push({ x: c.x, y: c.y });
  }
  // not enough spread candidates (small map): fill with random candidates
  let guard = 0;
  while (picked.length < count && guard < cands.length * 4) {
    guard++;
    const c = cands[Math.floor(rng() * cands.length)];
    if (picked.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < spacing / 2)) continue;
    picked.push({ x: c.x, y: c.y });
  }
  return picked;
}

// --- area density (100m cells) -----------------------------------------------
export const DENSITY_CELL = 100; // m

const BUILDING_DENSITY: Record<string, number> = {
  commercial: 3,
  school: 3,
  apartments: 2,
  industrial: 1,
  house: 0.3,
};

const MAJOR_ROADS = new Set(['primary', 'secondary', 'tertiary']);

/** Weight of one map cell: how "busy" the area is (drives spawn density). */
export function buildDensityGrid(map: GameMap, cellSize: number = DENSITY_CELL): Map<string, number> {
  const grid = new Map<string, number>();
  const key = (x: number, y: number): string =>
    `${Math.floor(x / cellSize)},${Math.floor(y / cellSize)}`;
  const add = (x: number, y: number, w: number): void => {
    const k = key(x, y);
    grid.set(k, (grid.get(k) ?? 0) + w);
  };
  for (const b of map.buildings) {
    let cx = 0;
    let cy = 0;
    for (const [x, y] of b.poly) {
      cx += x;
      cy += y;
    }
    add(cx / b.poly.length, cy / b.poly.length, BUILDING_DENSITY[b.cat] ?? 0.3);
  }
  for (const r of map.roads) {
    if (!MAJOR_ROADS.has(r.type)) continue;
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      const steps = Math.max(1, Math.floor(len / 25));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        add(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 1);
      }
    }
  }
  for (const p of map.pois) {
    if (BUSY_POI.has(p.kind)) add(p.x, p.y, 2);
  }
  return grid;
}

/** Density weight of the cell containing (x, y); 0 if the cell is empty. */
export function densityAt(grid: Map<string, number>, cellSize: number, x: number, y: number): number {
  return grid.get(`${Math.floor(x / cellSize)},${Math.floor(y / cellSize)}`) ?? 0;
}

/** Accept probability for a scattered spawn in a cell of this density:
 * busy areas spawn readily, quiet streets still get some zombies. */
export function spawnAcceptProb(density: number): number {
  return Math.max(0.15, Math.min(1, density / 6));
}

// --- road sampling: length-weighted + sector-balanced ring ------------------
// zombie-density2: the old roadPoint picked a road UNIFORMLY, then a
// segment, then t — so a 20m alley weighed the same as a 400m main
// road. Zombies piled into the dense alley grid and the long roads
// the player actually walks held ~0.1 zombies each; and
// roadPointNearSpawn rejection-sampled the whole map, so the ring's
// zombies landed 78% south/west (where the ring's road mass is) and
// ~0-2 in the north-east quadrant, the lake side the player walks
// first. Both defects were invisible to the old check, which counted
// zombies in a 250m disc instead of what the player can see.
// The fix: sample road points by LENGTH (uniform per metre of road)
// and sample the near-spawn ring sector-balanced (8 sectors of 45
// degrees, uniform over the sectors that have road), so every
// direction around spawn — including the lake shore — gets zombies.

/** One road segment, with its endpoints and length. */
export interface RoadSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  len: number;
}

/** Length-weighted index over every road segment of the map. */
export interface RoadIndex {
  segs: RoadSegment[];
  /** cum[i] = total length of segs[0..i-1]; cum.length = segs.length + 1 */
  cum: number[];
  total: number;
}

/** Build the length-weighted road index (pure function of the map). */
export function buildRoadIndex(map: GameMap): RoadIndex {
  const segs: RoadSegment[] = [];
  const cum: number[] = [0];
  for (const r of map.roads) {
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len <= 0) continue;
      segs.push({ x1, y1, x2, y2, len });
      cum.push(cum[cum.length - 1] + len);
    }
  }
  return { segs, cum, total: cum[cum.length - 1] };
}

/** Length-weighted segment pick: binary search on the cumulative lengths. */
function pickLengthWeighted(rng: () => number, segs: RoadSegment[], cum: number[], total: number): RoadSegment {
  const u = rng() * total;
  let lo = 0;
  let hi = segs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid + 1] < u) lo = mid + 1;
    else hi = mid;
  }
  return segs[lo];
}

/** A uniform point per metre of road (length-weighted), anywhere on the map. */
export function sampleRoadPoint(rng: () => number, index: RoadIndex): { x: number; y: number } {
  const s = pickLengthWeighted(rng, index.segs, index.cum, index.total);
  const t = rng();
  return { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t };
}

/** Which 45-degree sector (0-7) a bearing from spawn falls in. */
export function ringSector(dx: number, dy: number): number {
  const a = Math.atan2(dy, dx); // -PI..PI
  return Math.floor(((a + Math.PI) / (Math.PI / 4)) % 8);
}

/** Ring segments grouped by sector, each sector length-weighted. */
export interface RingIndex {
  sectors: { segs: RoadSegment[]; cum: number[]; total: number }[];
  /** sector indices that actually have road in the ring */
  nonEmpty: number[];
  spawnX: number;
  spawnY: number;
  minR: number;
  maxR: number;
}

/**
 * Build the near-spawn ring index: road segments whose MIDPOINT is
 * minR-maxR from spawn, grouped into 8 sectors by bearing. A segment
 * is assigned by its midpoint; the sampled point is verified against
 * the ring by the caller (a long segment can straddle the edge).
 */
export function buildRingIndex(
  map: GameMap,
  spawnX: number,
  spawnY: number,
  minR: number = POP.spawnMinPlayerDist,
  maxR: number = POP.nearSpawnRadius,
): RingIndex {
  const sectors = Array.from({ length: 8 }, () => ({ segs: [] as RoadSegment[], cum: [0], total: 0 }));
  for (const r of map.roads) {
    for (let s = 0; s < r.pts.length - 1; s++) {
      const [x1, y1] = r.pts[s];
      const [x2, y2] = r.pts[s + 1];
      const mx = (x1 + x2) / 2 - spawnX;
      const my = (y1 + y2) / 2 - spawnY;
      const d = Math.hypot(mx, my);
      if (d < minR || d > maxR) continue;
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len <= 0) continue;
      const sec = sectors[ringSector(mx, my)];
      sec.segs.push({ x1, y1, x2, y2, len });
      sec.cum.push(sec.cum[sec.cum.length - 1] + len);
      sec.total += len;
    }
  }
  const nonEmpty = sectors.map((s, i) => (s.total > 0 ? i : -1)).filter((i) => i >= 0);
  return { sectors, nonEmpty, spawnX, spawnY, minR, maxR };
}

/**
 * A road point in the first-minute ring, sector-balanced: pick a
 * random sector that has road, then a length-weighted point inside
 * it. Returns null when the ring has no road at all (or after the
 * retries — a long segment straddling the ring edge can put the
 * sampled point outside minR-maxR). The caller still verifies the
 * point (blocked / inside a building) like any road point.
 */
export function sampleRingPoint(rng: () => number, ring: RingIndex): { x: number; y: number } | null {
  if (ring.nonEmpty.length === 0) return null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const si = ring.nonEmpty[Math.floor(rng() * ring.nonEmpty.length)];
    const sec = ring.sectors[si];
    for (let t = 0; t < 8; t++) {
      const s = pickLengthWeighted(rng, sec.segs, sec.cum, sec.total);
      const u = rng();
      const x = s.x1 + (s.x2 - s.x1) * u;
      const y = s.y1 + (s.y2 - s.y1) * u;
      const d = Math.hypot(x - ring.spawnX, y - ring.spawnY);
      if (d >= ring.minR && d <= ring.maxR) return { x, y };
    }
  }
  return null;
}

// --- horde migration -----------------------------------------------------------
/**
 * Next migration target: a weighted pick among the horde-centre
 * candidates within `range` of the old centre (hordes drift between
 * busy places). Falls back to a random point within 150m.
 */
export function nextHordeTarget(
  rng: () => number,
  cx: number,
  cy: number,
  candidates: HordeCandidate[],
  range: number = POP.migrateRange,
): { x: number; y: number } {
  const near = candidates.filter((c) => Math.hypot(c.x - cx, c.y - cy) < range);
  if (near.length > 0) {
    const total = near.reduce((s, c) => s + c.weight, 0);
    let roll = rng() * total;
    for (const c of near) {
      roll -= c.weight;
      if (roll <= 0) return { x: c.x, y: c.y };
    }
    return { x: near[near.length - 1].x, y: near[near.length - 1].y };
  }
  const a = rng() * Math.PI * 2;
  const r = 50 + rng() * 100;
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}

/** Move a point toward a target at `speed` m/s for `dt` seconds. */
export function driftTowards(
  cx: number,
  cy: number,
  tx: number,
  ty: number,
  speed: number,
  dt: number,
): { x: number; y: number } {
  const dx = tx - cx;
  const dy = ty - cy;
  const d = Math.hypot(dx, dy);
  const step = speed * dt;
  if (d <= step || d < 0.01) return { x: tx, y: ty };
  return { x: cx + (dx / d) * step, y: cy + (dy / d) * step };
}

// --- respawn -------------------------------------------------------------------
/** How many zombies to respawn right now (0 when the cap is reached). */
export function respawnBatch(alive: number, cap: number = POP.cap): number {
  if (alive >= cap) return 0;
  return alive < cap * POP.respawnLowFrac ? 2 : 1;
}

/**
 * Pick a respawn point from the candidates: it must be far enough from
 * the player and outside the player's view (the caller supplies the
 * view test — the scene knows its camera). Returns null when nothing
 * qualifies (e.g. the player can see the whole area).
 */
export function pickRespawnPoint(
  rng: () => number,
  candidates: { x: number; y: number }[],
  playerX: number,
  playerY: number,
  inView: (x: number, y: number) => boolean,
  minPlayerDist: number = POP.spawnMinPlayerDist,
): { x: number; y: number } | null {
  const ok = candidates.filter(
    (c) => Math.hypot(c.x - playerX, c.y - playerY) >= minPlayerDist && !inView(c.x, c.y),
  );
  if (ok.length === 0) return null;
  return ok[Math.floor(rng() * ok.length)];
}
