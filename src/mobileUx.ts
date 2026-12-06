// GĐ28 — Mobile UX helpers (Soft Auto-Aim on touch & phone-friendly initial zoom).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

export interface AimCandidate {
  x: number;
  y: number;
  alive: boolean;
}

export interface AimResult {
  snapped: boolean;
  faceX: number;
  faceY: number;
  targetDist: number;
}

/**
 * Picks the nearest living zombie within `maxRangeM` for touch soft auto-aim
 * so phone players can tap ĐÁNH without fighting the joystick to face a zombie.
 */
export function pickAutoAimTarget(
  px: number,
  py: number,
  curFaceX: number,
  curFaceY: number,
  candidates: AimCandidate[],
  maxRangeM: number,
): AimResult {
  let bestD = maxRangeM;
  let bestX = 0;
  let bestY = 0;
  let found = false;
  for (const c of candidates) {
    if (!c.alive) continue;
    const dx = c.x - px;
    const dy = c.y - py;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d <= bestD) {
      bestD = d;
      bestX = dx / d;
      bestY = dy / d;
      found = true;
    }
  }
  if (!found) {
    return { snapped: false, faceX: curFaceX, faceY: curFaceY, targetDist: Infinity };
  }
  return { snapped: true, faceX: bestX, faceY: bestY, targetDist: bestD };
}

/**
 * Computes a comfortable starting camera zoom: desktop keeps `defaultZoom` (0.75),
 * while small touch screens (phones <= 960px wide) zoom in slightly (0.95) so
 * zombies, doors and loot are clearly readable on a 6-inch display.
 */
export function initialZoomForDevice(
  isTouch: boolean,
  screenW: number,
  defaultZoom = 0.75,
): number {
  if (!isTouch) return defaultZoom;
  if (screenW <= 960) return Math.min(1.05, Math.max(defaultZoom, 0.95));
  return defaultZoom;
}
