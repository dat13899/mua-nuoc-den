// GĐ15 — Trapping (Project Zomboid: bẫy thú).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Trapping is a 0-10 skill learned by doing: setting a trap and
//   taking an animal out of one. A snare trap (twine + a stick)
//   catches ground animals; a cage trap catches birds and squirrels
//   as well as mice. Bait is worms or a bit of vegetables — a trap
//   with no bait never catches anything.
// - A baited trap is "checked" every few game-hours (the check
//   interval shrinks as you level: a skilled trapper's traps are
//   checked more often because they are set better). Each check rolls
//   a catch chance that grows with level (+3% / level) and with the
//   spot: near trees or near water is better (+15% each — Zomboid:
//   traps work best in the woods and by the water, not in the street).
// - What you catch depends on level: mice at any level, birds from
//   level 2, rabbits from level 3, squirrels from level 5 (Zomboid:
//   bigger animals need a higher skill). A rabbit gives 2 portions
//   of raw meat, the rest give 1. Raw meat must be cooked (see
//   food.ts) — eating it raw risks food poisoning.
// - Traps are saved (position / kind / bait / next check / caught
//   animal). A trap with no bait and no catch saves as exactly that
//   — a load never invents an animal. At most TRAP_MAX traps can be
//   placed at once (the scene refuses the 11th, like the fire cap).

/** The two trap kinds (build recipes in crafting.ts). */
export type TrapKind = 'snare' | 'cage';

/** Animals a trap can catch. */
export type TrapAnimalId = 'mouse' | 'bird' | 'rabbit' | 'squirrel';

export interface TrapAnimal {
  id: TrapAnimalId;
  name: string;
  /** Trapping level needed before this animal can be caught */
  minLevel: number;
  /** raw-meat portions the animal gives when collected */
  meat: number;
  /** relative weight in the catch roll, per trap kind */
  w: Record<TrapKind, number>;
}

export const TRAP_ANIMALS: TrapAnimal[] = [
  { id: 'mouse', name: 'Chuột', minLevel: 0, meat: 1, w: { snare: 0.55, cage: 0.3 } },
  { id: 'bird', name: 'Chim', minLevel: 2, meat: 1, w: { snare: 0, cage: 0.35 } },
  { id: 'rabbit', name: 'Thỏ', minLevel: 3, meat: 2, w: { snare: 0.3, cage: 0.1 } },
  { id: 'squirrel', name: 'Sóc', minLevel: 5, meat: 1, w: { snare: 0.15, cage: 0.25 } },
];

export function trapAnimalById(id: TrapAnimalId): TrapAnimal {
  return TRAP_ANIMALS.find((a) => a.id === id) ?? TRAP_ANIMALS[0];
}

/** A trap on the ground (scene-owned, saved). */
export interface Trap {
  /** stable id (survives array filters — the scene references it by id) */
  id: number;
  x: number;
  y: number;
  kind: TrapKind;
  /** bait item id ('worm' | 'vegetables') or null = unbaited */
  bait: string | null;
  /** clock minute the trap was placed (save round-trip + age) */
  placedMin: number;
  /** clock minute of the next catch roll (only meaningful while baited) */
  nextCheckMin: number;
  /** the animal waiting in the trap (null = nothing caught yet) */
  caught: TrapAnimalId | null;
}

/** Vietnamese names for the trap kinds (craft panel + prompts). */
export const TRAP_KIND_NAME: Record<TrapKind, string> = {
  snare: 'Bẫy dây',
  cage: 'Bẫy lồng',
};

/** Item ids that count as trap bait (worms dug up, or a bit of vegetables). */
export const TRAP_BAITS = ['worm', 'vegetables'] as const;

export function isTrapBait(defId: string): boolean {
  return (TRAP_BAITS as readonly string[]).includes(defId);
}

/** Max traps placed at once (the scene refuses the 11th). */
export const TRAP_MAX = 10;
/** E reach for a trap (m) — same as campfires / furniture containers. */
export const TRAP_REACH = 2;
/** Real seconds the baiting timed action takes. */
export const BAIT_TIME_SEC = 3;
/** Game-minutes between catch rolls at Trapping 0 (3 game-hours). */
export const TRAP_CHECK_BASE_MIN = 180;
/** Game-minutes the check interval shrinks per Trapping level. */
export const TRAP_CHECK_PER_LEVEL_MIN = 12;
/** Shortest check interval (at level 10: 60 game-minutes). */
export const TRAP_CHECK_MIN_MIN = 60;
/** Base catch chance per check (before level + spot bonuses). */
export const TRAP_BASE_CHANCE = 0.25;
/** Extra catch chance per Trapping level. */
export const TRAP_CHANCE_PER_LEVEL = 0.03;
/** Catch-chance bonus for a good spot (trees / water within range). */
export const TRAP_SITE_BONUS = 0.15;
/** Trees / water this close (m) count as a good spot. */
export const TRAP_SITE_RADIUS = 8;
/** Catch chance is capped (even a master trapper misses sometimes). */
export const TRAP_CHANCE_CAP = 0.85;

/** Game-minutes between catch rolls at this Trapping level. */
export function trapCheckInterval(level: number): number {
  return Math.max(
    TRAP_CHECK_MIN_MIN,
    TRAP_CHECK_BASE_MIN - TRAP_CHECK_PER_LEVEL_MIN * Math.max(0, level),
  );
}

/** Catch chance for one check: base + level + spot bonus, capped. */
export function trapCatchChance(level: number, siteBonus: number): number {
  return Math.min(
    TRAP_CHANCE_CAP,
    TRAP_BASE_CHANCE + TRAP_CHANCE_PER_LEVEL * Math.max(0, level) + siteBonus,
  );
}

/** Spot bonus at a position: +0.15 near trees, +0.15 near water. */
export function trapSiteBonus(treesNear: boolean, waterNear: boolean): number {
  return (treesNear ? TRAP_SITE_BONUS : 0) + (waterNear ? TRAP_SITE_BONUS : 0);
}

/** A fresh trap, unbaited, waiting for bait. */
export function freshTrap(
  id: number,
  x: number,
  y: number,
  kind: TrapKind,
  nowMin: number,
  level: number,
): Trap {
  return {
    id,
    x,
    y,
    kind,
    bait: null,
    placedMin: nowMin,
    nextCheckMin: nowMin + trapCheckInterval(level),
    caught: null,
  };
}

/** Roll which animal a catch is (level-gated, weighted by trap kind). */
export function rollAnimal(kind: TrapKind, level: number, rng: () => number): TrapAnimalId {
  let total = 0;
  for (const a of TRAP_ANIMALS) {
    if (level >= a.minLevel) total += a.w[kind];
  }
  if (total <= 0) return 'mouse'; // cannot happen (mouse is always eligible)
  let roll = rng() * total;
  for (const a of TRAP_ANIMALS) {
    if (level < a.minLevel) continue;
    roll -= a.w[kind];
    if (roll <= 0) return a.id;
  }
  return 'mouse';
}

export interface TrapCatch {
  trap: Trap;
  animal: TrapAnimalId;
}

/**
 * Advance all traps to `clockMin`. A baited, uncaught trap whose check
 * time has come rolls once: on a catch the bait is eaten (the trap
 * keeps the animal until the player collects it); on a miss the next
 * check is scheduled one interval ahead. A trap whose check time was
 * passed long ago (e.g. the player slept through it) rolls only ONCE
 * — no burst of catches for the missed checks. Unbaited traps and
 * traps already holding an animal never roll. Returns the new catches
 * (the scene shows a notice + the collect grants the XP).
 */
export function tickTraps(
  traps: Trap[],
  clockMin: number,
  level: number,
  siteBonusAt: (x: number, y: number) => number,
  rng: () => number,
): TrapCatch[] {
  const caught: TrapCatch[] = [];
  for (const t of traps) {
    if (!t.bait || t.caught) continue;
    if (clockMin < t.nextCheckMin) continue;
    if (rng() < trapCatchChance(level, siteBonusAt(t.x, t.y))) {
      t.caught = rollAnimal(t.kind, level, rng);
      t.bait = null; // the animal ate the bait
      caught.push({ trap: t, animal: t.caught });
    }
    t.nextCheckMin = clockMin + trapCheckInterval(level);
  }
  return caught;
}

/** Nearest trap within `maxDist` (null when none). */
export function nearestTrap(
  traps: Trap[],
  x: number,
  y: number,
  maxDist: number,
): Trap | null {
  let best: Trap | null = null;
  let bestD = maxDist;
  for (const t of traps) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

// --- placement ---------------------------------------------------------------
export interface TrapWorld {
  isWater(x: number, y: number): boolean;
  isInsideBuilding(x: number, y: number): boolean;
  /** metres from the road surface edge (negative = on the road) */
  roadEdgeDist(x: number, y: number): number;
  builtNear(x: number, y: number, r: number): boolean;
  trapNear(x: number, y: number, r: number): boolean;
  actorNear(x: number, y: number, r: number): boolean;
  inBounds(x: number, y: number): boolean;
}

/**
 * Is this tile a legal place for a trap? A trap needs open ground:
 * the normal build rules (in bounds, not on water, not indoors, no
 * built object or actor on the tile) plus no road (a trap on asphalt
 * catches nothing) and no other trap on the same tile. Pure, so the
 * check script can test it.
 */
export function canTrapAt(
  x: number,
  y: number,
  world: TrapWorld,
): { ok: boolean; reason: string } {
  if (!world.inBounds(x, y)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, y)) return { ok: false, reason: 'Không đặt bẫy trên mặt nước' };
  if (world.isInsideBuilding(x, y)) return { ok: false, reason: 'Không đặt bẫy trong nhà' };
  if (world.roadEdgeDist(x, y) < 0.5) return { ok: false, reason: 'Không đặt bẫy trên đường' };
  if (world.builtNear(x, y, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.trapNear(x, y, 0.9)) return { ok: false, reason: 'Chỗ này đã có bẫy rồi' };
  if (world.actorNear(x, y, 0.8)) return { ok: false, reason: 'Có người / zombie đứng ở đó' };
  return { ok: true, reason: '' };
}
