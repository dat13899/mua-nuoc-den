// GĐ13 — Loot respawn (Project Zomboid-style container refill).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// In Zomboid, a looted container refills after a configurable time
// (default ~30 days, sandbox-adjustable). Our game days pass fast
// (1 game-day = 60 real minutes), so the interval here is 7
// game-days. A refilled container rolls fresh from its SAME loot
// table (police stations keep the armoury table — the scene passes
// the override through), at 60% of a normal roll: respawned loot is
// sparser in Zomboid, and 60% keeps the world from becoming a farm.
//
// Rules (all enforced here; the scene only wires them in):
//   - "Looted" = the player TOOK at least one item from the
//     container. Merely opening it does not start the timer, and a
//     container never looted is untouched.
//   - One refill per loot: a container looted on day 1 refills on
//     day 8; if it is still unlooted on day 15 it does NOT
//     double-fill — it holds the one refilled roll until looted
//     again. Taking items again re-starts the 7-day timer from the
//     latest loot.
//   - The refill is invisible and fair: it only happens when the
//     player is far away (>60m — the same "outside view / far away"
//     spirit as the zombie respawn trickle), not in the same
//     building the player is standing in, and never into a container
//     the player currently has open.
//   - Player storage NEVER refills: only world furniture containers
//     live in the looted map. Built crates (this.built[].loot) and
//     car trunks (car.trunk) are separate arrays the scene never
//     records here, so they cannot refill.
//   - The refill REPLACES the old contents (leftovers included) —
//     the container holds the one refilled roll, nothing stacks.
//     An empty roll does NOT consume the refill slot (the container
//     stays due and retries next window), so a container can never
//     brick itself empty.
//   - All times are GAME time (clockMin): sleeping advances the
//     clock 10x, and sleeping counts toward the 7 days.

import { lootCountScaled } from './difficulty';

/** Game-days after a loot before the container refills. */
export const LOOT_RESPAWN_DAYS = 7;
/** The same interval in game-minutes (7 * 1440). */
export const LOOT_RESPAWN_MIN = LOOT_RESPAWN_DAYS * 1440;
/** A refilled container rolls this fraction of a normal roll. */
export const LOOT_REFILL_QTY = 0.6;
/** Minimum distance (m) between the player and a refilling container. */
export const LOOT_REFILL_MIN_DIST = 60;

/** One world container the player has looted (per container key). */
export interface LootedContainer {
  /** clockMin when the player last took an item from it */
  lootedAt: number;
  /** clockMin of the last (non-empty) refill, null = never refilled */
  refilledAt: number | null;
  /** world position (furniture centre, metres) — for the distance rule */
  x: number;
  y: number;
}

/** Container key: building index + stable furniture id (same format
 *  as MapScene.containerLoot). */
export function lootKey(bIdx: number, furnId: string): string {
  return `${bIdx}:${furnId}`;
}

/** Split a container key back into building + furniture id. */
export function parseLootKey(key: string): { bIdx: number; furnId: string } | null {
  const i = key.indexOf(':');
  if (i < 0) return null;
  const bIdx = Number(key.slice(0, i));
  if (!Number.isInteger(bIdx) || bIdx < 0) return null;
  const furnId = key.slice(i + 1);
  if (!furnId) return null;
  return { bIdx, furnId };
}

/** Time-only eligibility: 7 game-days since the last loot, and no
 *  refill has happened since that loot (one refill per loot — an
 *  unlooted container does not double-fill). */
export function isRefillDue(rec: LootedContainer, nowMin: number): boolean {
  if (nowMin - rec.lootedAt < LOOT_RESPAWN_MIN) return false;
  if (rec.refilledAt !== null && rec.refilledAt >= rec.lootedAt) return false;
  return true;
}

/** Full eligibility: due + far from the player (>60m) + not in the
 *  player's current building + not the open container.
 *  `playerBuilding` is the building the player stands in, -1 outside. */
export function canRefill(
  rec: LootedContainer,
  key: string,
  nowMin: number,
  playerX: number,
  playerY: number,
  playerBuilding: number,
  openKey: string | null,
): boolean {
  if (!isRefillDue(rec, nowMin)) return false;
  if (Math.hypot(rec.x - playerX, rec.y - playerY) <= LOOT_REFILL_MIN_DIST) return false;
  const parsed = parseLootKey(key);
  if (parsed && playerBuilding >= 0 && parsed.bIdx === playerBuilding) return false;
  if (openKey !== null && openKey === key) return false;
  return true;
}

/** Refill quantity: 60% of the normal roll, then the difficulty loot
 *  multiplier (the same lootCountScaled as the first roll). */
export function refillTargetCount(rolledCount: number, lootMult: number): number {
  return lootCountScaled(Math.round(rolledCount * LOOT_REFILL_QTY), lootMult);
}

/** Seed for a refill roll: the container's first-roll seed mixed with
 *  the refill game-time, so every refill re-rolls fresh instead of
 *  repeating the first roll. */
export function refillSeed(baseSeed: number, nowMin: number): number {
  return (baseSeed ^ Math.floor(nowMin * 2654435761)) >>> 0;
}
