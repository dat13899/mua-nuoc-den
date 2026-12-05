// Isometric projection + small geometry helpers.
// World: x = east (m), y = south (m), z = up (m). 1 unit = 1 meter.
// Screen: sx = (x - y) * cos30 * S, sy = (x + y) * sin30 * S - z * S.

export const PX_PER_M = 16; // scene pixels per meter (player ~1.7m -> ~27px)
const COS30 = Math.cos(Math.PI / 6); // 0.866
const SIN30 = 0.5;

export interface Pt {
  x: number;
  y: number;
}

export function worldToScreen(x: number, y: number, z = 0): Pt {
  return {
    x: (x - y) * COS30 * PX_PER_M,
    y: (x + y) * SIN30 * PX_PER_M - z * PX_PER_M,
  };
}

export function screenToWorld(sx: number, sy: number): Pt {
  const a = sx / (COS30 * PX_PER_M);
  const b = sy / (SIN30 * PX_PER_M);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** signed polygon area (world coords, x east / y south) */
export function polyArea(poly: [number, number][]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

export function polyBBox(poly: [number, number][]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

export function polyCentroid(poly: [number, number][]): Pt {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of poly) {
    sx += x;
    sy += y;
  }
  return { x: sx / poly.length, y: sy / poly.length };
}

/** ray-casting point-in-polygon (world coords) */
export function pointInPoly(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** distance from a point to a segment (world coords, meters) */
export function distToSegment(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

/** deterministic pseudo-random from a seed (for grass patches) */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
