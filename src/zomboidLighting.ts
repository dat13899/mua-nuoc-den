// GĐ42 — Project Zomboid Signature Raycasted FOV Desaturation Shroud,
// Wall-Clipped Flashlight Cone & Wet-Asphalt Rain Sheen.
// Pure TypeScript (no Phaser): zero framebuffer / zero stencil — safe on all DPR 1–3 phones at 60 FPS!

import { raySegmentHitT, type OccluderSeg } from './vision';
import type { WeatherKind } from './weather';

export interface WorldPoint {
  x: number;
  y: number;
}

export type ShadowQuad = [WorldPoint, WorldPoint, WorldPoint, WorldPoint];

/**
 * Computes cool slate-grey Project Zomboid FOV shroud opacity outside the 110° vision cone.
 * Daytime stays subtle (~0.30) so explored architecture stays readable; night/indoors deepens (~0.56).
 */
export function fovShroudAlpha(
  hour: number,
  weather: WeatherKind,
  indoor: boolean,
  sunrise = 6,
  sunset = 18.5,
): number {
  const h = ((hour % 24) + 24) % 24;
  let nightFrac = 0;
  if (h < sunrise - 1 || h >= sunset + 1) nightFrac = 1;
  else if (h < sunrise) nightFrac = (sunrise - h);
  else if (h > sunset) nightFrac = (h - sunset);

  let alpha = 0.28 + nightFrac * 0.24;
  if (weather === 'fog' || weather === 'rain_heavy') alpha += 0.06;
  if (indoor) alpha += 0.05;
  return Math.min(0.62, Math.max(0.22, Math.round(alpha * 100) / 100));
}

/**
 * Given a closed star-shaped visibility polygon around (px, py) (from castVisionPolygon),
 * builds non-overlapping exterior shadow quads projecting outward to `outerRadiusM`.
 * Drawing these quads in world space shades everything outside the vision cone & behind walls
 * with ZERO RenderTexture / stencil overhead (60 FPS on HiDPI mobile & desktop).
 */
export function buildFovShadowQuads(
  px: number,
  py: number,
  visionPoly: WorldPoint[],
  outerRadiusM = 160,
): ShadowQuad[] {
  const n = visionPoly.length;
  if (n < 3) return [];
  const out: ShadowQuad[] = [];
  for (let i = 0; i < n; i++) {
    const a = visionPoly[i];
    const b = visionPoly[(i + 1) % n];
    const da = Math.hypot(a.x - px, a.y - py) || 0.001;
    const db = Math.hypot(b.x - px, b.y - py) || 0.001;
    const aOut: WorldPoint = {
      x: px + ((a.x - px) / da) * outerRadiusM,
      y: py + ((a.y - py) / da) * outerRadiusM,
    };
    const bOut: WorldPoint = {
      x: px + ((b.x - px) / db) * outerRadiusM,
      y: py + ((b.y - py) / db) * outerRadiusM,
    };
    out.push([a, aOut, bOut, b]);
  }
  return out;
}

/**
 * Casts a narrow wall-clipped flashlight or headlight beam polygon so light NEVER bleeds through brick walls.
 */
export function buildClippedLightBeam(
  px: number,
  py: number,
  dirX: number,
  dirY: number,
  rangeM: number,
  halfAngleRad: number,
  occluders: OccluderSeg[],
  rayCount = 14,
): WorldPoint[] {
  const base = Math.atan2(dirY, dirX);
  const pts: WorldPoint[] = [{ x: px, y: py }];
  for (let i = 0; i <= rayCount; i++) {
    const ang = base - halfAngleRad + (i / rayCount) * (halfAngleRad * 2);
    const ex = px + Math.cos(ang) * rangeM;
    const ey = py + Math.sin(ang) * rangeM;
    let bestT = 1;
    for (let s = 0; s < occluders.length; s++) {
      const seg = occluders[s];
      const t = raySegmentHitT(px, py, ex, ey, seg.x1, seg.y1, seg.x2, seg.y2);
      if (t !== null && t < bestT) bestT = t;
    }
    pts.push({ x: px + (ex - px) * bestT, y: py + (ey - py) * bestT });
  }
  return pts;
}

/** Specular rain sheen alpha on wet Hanoi asphalt during rain / typhoon / flood aftermath. */
export function wetAsphaltSheenAlpha(weather: WeatherKind, floodLevel: number): number {
  let a = 0;
  if (weather === 'rain_heavy') a = 0.22;
  else if (weather === 'rain_light') a = 0.12;
  a = Math.max(a, Math.min(0.24, floodLevel * 0.28));
  return Math.round(a * 100) / 100;
}
