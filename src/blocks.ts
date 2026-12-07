// GĐ16 (1/3) — Block theo đường phố thật + dân số trong game.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// The map is partitioned into 14 blocks: faces of the planar
// subdivision formed by the named primary/secondary/tertiary roads +
// the map boundary (see scripts/cut-blocks.py, which generates
// src/blocks-data.ts from public/maps/hoang-cau.json). Every point of
// the playable map belongs to exactly one block, except water
// (lakes + river: blockAt returns null there) and points outside the
// domain (also null).
//
// Population per block uses the same floor-area method as
// block-population-hoang-cau.md (footprint x levels, h/3 clamped
// 1..25, house + apartments only); total pop = 114,157 (inhabited
// extent 2.93 km2 x 38,957/km2, phuong O Cho Dua; regenerated
// 2026-12-07 from the MS AI + OSM map, was 115,063 on the old map). Zombies are a
// SHARE, not an absolute count: the game's existing zombie budget
// (initial 120/200/300 by difficulty, cap 240/400/600) is split by
// population share, so dense blocks are thick with zombies and sparse
// blocks are thin — the totals never change.
//
// Loot per container is scaled by the block's lootMult (also a share:
// dense blocks roll more per container, sparse blocks less). The
// multipliers are normalized so the container-weighted mean is 1.0
// before clamping to [0.5, 2], so the map-wide loot total moves only
// by the clamp effect (measured by scripts/check_blocks.mjs, must
// stay within +/-15% — user decision 2026-12-07, was +/-10%).
import { BLOCKS, BLOCK_WATER, BLOCK_DOMAIN, BLOCK_TOTAL_POP } from './blocks-data';
import { DIFFICULTY, zombieCountScaled, type DifficultyId } from './difficulty';

export interface BlockDef {
  /** stable id, 'B01'..'B14' (north -> south, west -> east) */
  id: string;
  /** short name from the bounding streets, e.g. 'Láng Hạ × Thái Hà' */
  name: string;
  /** closed polygon, [x, y] metres, full precision (0.1 m rounding) */
  poly: [number, number][];
  /** geometric area of the polygon, m2 */
  area: number;
  /** area minus water overlap, m2 */
  landArea: number;
  /** people living in the block (rounded, sums to BLOCK_TOTAL_POP) */
  pop: number;
  /** households = pop / 4 */
  households: number;
  /** share of the map population (sums to 1) */
  share: number;
  /** residential floor area, m2 (footprint x levels) */
  floorArea: number;
  /** residential buildings (house + apartments) */
  buildings: number;
  /** lootable furniture containers in the block */
  containers: number;
  /** loot count multiplier for containers in this block, [0.5, 2] */
  lootMult: number;
}

export { BLOCKS, BLOCK_WATER, BLOCK_DOMAIN, BLOCK_TOTAL_POP };

/** All blocks, in id order. */
export const BLOCK_LIST: BlockDef[] = BLOCKS;

/** Zombie budget placed at spawn (initial population) per difficulty. */
export function zombieBudgetFor(difficulty: DifficultyId): number {
  return zombieCountScaled(200, DIFFICULTY[difficulty].zombieCountMult);
}

/** True if (x, y) is inside the polygon (ray casting). Points exactly
 * on an edge count as inside — so a point on a shared street
 * centreline belongs to the first block (lowest id) that claims it,
 * deterministically. (Kept private: src/iso.ts already exports a
 * pointInPoly without the on-edge rule; this one is the block
 * variant. Road points sampled ON a divider centreline lie exactly
 * on the shared edge, so the on-edge rule is load-bearing here.) */
function polyContains(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    // on-edge (within 1e-9): counts as inside
    const cross = (x - xi) * (yj - yi) - (y - yi) * (xj - xi);
    if (Math.abs(cross) < 1e-9) {
      const minX = Math.min(xi, xj);
      const maxX = Math.max(xi, xj);
      const minY = Math.min(yi, yj);
      const maxY = Math.max(yi, yj);
      if (x >= minX - 1e-9 && x <= maxX + 1e-9 && y >= minY - 1e-9 && y <= maxY + 1e-9) {
        return true;
      }
    }
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** True if (x, y) is in water (lake / river). */
export function isWaterPoint(x: number, y: number): boolean {
  for (const w of BLOCK_WATER) {
    if (polyContains(x, y, w)) return true;
  }
  return false;
}

/** The block containing (x, y), or null for water / outside the
 * domain. Points on a shared boundary belong to the first block (in
 * id order) whose polygon claims them. */
export function blockAt(x: number, y: number): BlockDef | null {
  if (x < BLOCK_DOMAIN.minX || x > BLOCK_DOMAIN.maxX || y < BLOCK_DOMAIN.minY || y > BLOCK_DOMAIN.maxY) {
    return null;
  }
  if (isWaterPoint(x, y)) return null;
  for (const b of BLOCKS) {
    if (polyContains(x, y, b.poly)) return b;
  }
  return null;
}

/** The block by id, or undefined for an unknown id. */
export function blockById(id: string): BlockDef | undefined {
  return BLOCKS.find((b) => b.id === id);
}

/**
 * Split a zombie budget across blocks by population share (largest
 * remainder, so the counts sum to exactly `budget`). Deterministic:
 * ties on the fractional part break by block id. budget <= 0 gives
 * all zeros; the shares are normalized by their actual sum (the
 * stored shares are rounded to 6 decimals).
 */
export function allocateBlockZombies(budget: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of BLOCKS) out[b.id] = 0;
  if (budget <= 0) return out;
  const totalShare = BLOCKS.reduce((s, b) => s + b.share, 0);
  const raw = BLOCKS.map((b) => (b.share / totalShare) * budget);
  const base = raw.map((v) => Math.floor(v));
  let left = budget - base.reduce((s, v) => s + v, 0);
  const order = BLOCKS.map((_b, i) => i).sort((a, c) => {
    const fa = raw[a] - base[a];
    const fc = raw[c] - base[c];
    if (fc !== fa) return fc - fa;
    return BLOCKS[a].id < BLOCKS[c].id ? -1 : 1;
  });
  for (let k = 0; k < left; k++) base[order[k % order.length]] += 1;
  BLOCKS.forEach((b, i) => {
    out[b.id] = base[i];
  });
  return out;
}

/**
 * How many zombies of the spawn budget (initial population for the
 * difficulty: Easy 120 / Normal 200 / Hard 300) belong to this block.
 * Unknown block id -> 0. The cap (240/400/600) is filled by respawn
 * map-wide, not by this allocation.
 */
export function blockZombieShare(blockId: string, difficulty: DifficultyId): number {
  return allocateBlockZombies(zombieBudgetFor(difficulty))[blockId] ?? 0;
}

/** Loot count multiplier for containers in this block (1.0 = average).
 * Unknown block id -> 1.0 (no change). */
export function blockLootMult(blockId: string): number {
  return blockById(blockId)?.lootMult ?? 1;
}
