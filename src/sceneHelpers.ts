// GĐ31 — Pure helper utilities extracted out of MapScene.ts for cleaner
// modularity, spatial culling, and UI formatting (no Phaser import).

export interface BBox2D {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Fast axis-aligned viewport culling test with optional padding (m). */
export function pointInViewBox(x: number, y: number, box: BBox2D, pad = 0): boolean {
  return x >= box.minX - pad && x <= box.maxX + pad && y >= box.minY - pad && y <= box.maxY + pad;
}

/** Fast segment-vs-viewport culling test with optional padding (m). */
export function segInViewBox(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  box: BBox2D,
  pad = 0,
): boolean {
  return (
    Math.max(ax, bx) >= box.minX - pad &&
    Math.min(ax, bx) <= box.maxX + pad &&
    Math.max(ay, by) >= box.minY - pad &&
    Math.min(ay, by) <= box.maxY + pad
  );
}

/** Finds the closest item within `maxDist` from `(px, py)` without allocating intermediate arrays. */
export function findNearestWithin<T extends { x: number; y: number }>(
  items: readonly T[],
  px: number,
  py: number,
  maxDist: number,
): T | null {
  let best: T | null = null;
  let bestD = maxDist;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const d = Math.hypot(it.x - px, it.y - py);
    if (d < bestD) {
      bestD = d;
      best = it;
    }
  }
  return best;
}

/** Formats the milestone progress badge for Pause / Paper Map headers. */
export function formatMilestoneBadge(unlockedCount: number, totalCount: number): string {
  return `Cột mốc sinh tồn: ${unlockedCount}/${totalCount}`;
}
