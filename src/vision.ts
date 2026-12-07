// GĐ18 — Tầm nhìn khuất (Vision Cone Occlusion) & Ánh sáng động ban đêm.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// fix-vision-night (A8): the 110-degree player FOV cone is REMOVED.
// Vanilla Project Zomboid has NO vision cone — the player sees 360°
// around the character within screen range; darkness only fades with
// distance. The old cone (110° + 2.5m rear awareness circle) made a
// zombie standing behind the player invisible, which is not vanilla
// and not fair. What remains: range (day 38m / night 19m) + wall
// occlusion (line of sight) + distance-graded darkness (shroud).
// The flashlight/headlight beams keep their own narrow cones — those
// are light sources, not the player's eyes (see buildClippedLightBeam
// in zomboidLighting.ts). Zombie sight keeps its 120° cone + rear
// sight (zombies.ts, unchanged by this fix — only its night RANGE
// was rebalanced, B4).

export const VISION_DAY_RANGE_M = 38;
export const VISION_NIGHT_RANGE_M = 19;
export const EXPLORE_CELL_M = 2.0;

export const STREETLIGHT_RADIUS_M = 14;
export const GENERATOR_STREETLIGHT_REACH_M = 20;
export const FLASHLIGHT_CONE_RANGE_M = 24;
export const FLASHLIGHT_HALF_COS = Math.cos((28 * Math.PI) / 180);
export const HEADLIGHT_RANGE_M = 30;
export const HEADLIGHT_HALF_COS = Math.cos((24 * Math.PI) / 180);
export const CAMPFIRE_LIGHT_RADIUS_M = 12;
export const TORCH_LIGHT_RADIUS_M = 9;

export interface OccluderSeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export type LightKind = 'flashlight' | 'headlight' | 'campfire' | 'molotov' | 'streetlight' | 'torch';

export interface DynamicLight {
  kind: LightKind;
  x: number;
  y: number;
  radius: number;
  /** 0..1 darkness cut strength */
  intensity: number;
  dirX?: number;
  dirY?: number;
  halfCos?: number;
  color: number;
}

export interface SoundRipple {
  x: number;
  y: number;
  radius: number;
  ageSec: number;
  maxAgeSec: number;
}

/**
 * Computes player sight distance (m) from time of day, weather, vision traits
 * and held light source.
 */
export function effectiveVisionRange(
  hour: number,
  weather: string,
  eagleEyed: boolean,
  shortSighted: boolean,
  hasFlashlight: boolean,
  hasTorch: boolean,
): number {
  const h = ((hour % 24) + 24) % 24;
  // Full daylight 07:00-18:00; full night 20:00-05:00; smooth twilight transitions
  let dayFrac = 1;
  if (h >= 20 || h < 5) dayFrac = 0;
  else if (h >= 18 && h < 20) dayFrac = (20 - h) / 2;
  else if (h >= 5 && h < 7) dayFrac = (h - 5) / 2;

  let range = VISION_NIGHT_RANGE_M + (VISION_DAY_RANGE_M - VISION_NIGHT_RANGE_M) * dayFrac;
  if (weather === 'fog') range *= 0.55;
  else if (weather === 'storm') range *= 0.65;
  else if (weather === 'heavy_rain') range *= 0.78;
  else if (weather === 'rain') range *= 0.9;

  if (eagleEyed) range *= 1.25;
  if (shortSighted) range *= 0.75;

  if (dayFrac < 1) {
    const nightWeight = 1 - dayFrac;
    if (hasFlashlight) range += 14 * nightWeight;
    else if (hasTorch) range += 6 * nightWeight;
  }
  return Math.max(4, range);
}

/**
 * fix-vision-night (A8): 360° vision — vanilla has no FOV cone.
 * True if (tx, ty) is within `rangeM` of the player, in ANY direction
 * (ahead, to the side, or directly behind). `faceX`/`faceY` are kept
 * only so existing call sites don't churn; facing no longer gates
 * what the player can see. (Formerly `isPointInVisionCone`: 110° cone
 * + 2.5m rear awareness circle — removed, see header.)
 */
export function isPointInVisionRange(
  px: number,
  py: number,
  _faceX: number,
  _faceY: number,
  tx: number,
  ty: number,
  rangeM: number,
): boolean {
  return Math.hypot(tx - px, ty - py) <= rangeM;
}

/** Segment intersection parameter t in (0, 1) along ray A->B against segment C->D, or null. */
export function raySegmentHitT(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number | null {
  const rX = bx - ax;
  const rY = by - ay;
  const sX = dx - cx;
  const sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return null;
  const qpX = cx - ax;
  const qpY = cy - ay;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  if (t > 1e-4 && t < 1 - 1e-4 && u >= 0 && u <= 1) return t;
  return null;
}

export function segmentIntersectsOccluder(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  occluders: OccluderSeg[],
): boolean {
  const minX = Math.min(ax, bx);
  const maxX = Math.max(ax, bx);
  const minY = Math.min(ay, by);
  const maxY = Math.max(ay, by);
  for (let i = 0; i < occluders.length; i++) {
    const s = occluders[i];
    if (
      Math.max(s.x1, s.x2) < minX ||
      Math.min(s.x1, s.x2) > maxX ||
      Math.max(s.y1, s.y2) < minY ||
      Math.min(s.y1, s.y2) > maxY
    ) {
      continue;
    }
    if (raySegmentHitT(ax, ay, bx, by, s.x1, s.y1, s.x2, s.y2) !== null) return true;
  }
  return false;
}

/** Full Zomboid visibility test: within range (360°, no cone) AND unobstructed line of sight.
 * `faceX`/`faceY` are ignored since fix-vision-night (A8) — kept in the
 * signature so the MapScene call sites don't churn. */
export function canPlayerSeePoint(
  px: number,
  py: number,
  faceX: number,
  faceY: number,
  tx: number,
  ty: number,
  rangeM: number,
  occluders: OccluderSeg[],
): boolean {
  if (!isPointInVisionRange(px, py, faceX, faceY, tx, ty, rangeM)) return false;
  return !segmentIntersectsOccluder(px, py, tx, ty, occluders);
}

/**
 * Casts a closed 2D visibility polygon around (px, py): `rayCount` rays
 * over the FULL 360° circle up to `rangeM`, wall-clipped. (Formerly a
 * 110° forward cone + a small rear circle — removed by fix-vision-night
 * A8; vanilla sees in all directions.) `faceX`/`faceY` are ignored,
 * kept in the signature for call-site compatibility. The returned
 * points are in angular order starting at angle 0 (east), so the
 * first and last points coincide — ring/shroud builders rely on the
 * 1:1 vertex correspondence between polygons cast with the same
 * `rayCount`.
 */
export function castVisionPolygon(
  px: number,
  py: number,
  _faceX: number,
  _faceY: number,
  rangeM: number,
  occluders: OccluderSeg[],
  rayCount = 40,
): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];

  const castOne = (ang: number, maxDist: number): { x: number; y: number } => {
    const ex = px + Math.cos(ang) * maxDist;
    const ey = py + Math.sin(ang) * maxDist;
    let bestT = 1;
    for (let i = 0; i < occluders.length; i++) {
      const s = occluders[i];
      const t = raySegmentHitT(px, py, ex, ey, s.x1, s.y1, s.x2, s.y2);
      if (t !== null && t < bestT) bestT = t;
    }
    return { x: px + (ex - px) * bestT, y: py + (ey - py) * bestT };
  };

  for (let i = 0; i <= rayCount; i++) {
    const ang = (i / rayCount) * Math.PI * 2;
    pts.push(castOne(ang, rangeM));
  }
  return pts;
}

export function exploreKey(x: number, y: number): string {
  return `${Math.floor(x / EXPLORE_CELL_M)},${Math.floor(y / EXPLORE_CELL_M)}`;
}

/** Marks visible 2m cells around the player into `explored` — 360° since
 * fix-vision-night (A8): the fog of war now reveals in all directions,
 * not just inside the old forward cone. Walls still block revelation
 * (line of sight). `faceX`/`faceY` are ignored, kept for call-site
 * compatibility. */
export function markExploredAround(
  explored: Set<string>,
  px: number,
  py: number,
  faceX: number,
  faceY: number,
  rangeM: number,
  occluders: OccluderSeg[],
): number {
  const step = EXPLORE_CELL_M * 2; // sample every 4m for fast O(1) per-second updates
  const r = Math.min(rangeM, 28);
  let added = 0;
  for (let gx = Math.floor((px - r) / step) * step; gx <= px + r; gx += step) {
    for (let gy = Math.floor((py - r) / step) * step; gy <= py + r; gy += step) {
      if (!isPointInVisionRange(px, py, faceX, faceY, gx, gy, r)) continue;
      if (segmentIntersectsOccluder(px, py, gx, gy, occluders)) continue;
      const k = exploreKey(gx, gy);
      if (!explored.has(k)) {
        explored.add(k);
        added++;
      }
    }
  }
  return added;
}

/** Streetlights turn on 18:00-05:30 when city grid power is on OR within 20m of an active generator. */
export function isStreetlightActive(
  hour: number,
  gridPowerOn: boolean,
  sx: number,
  sy: number,
  activeGenerators: { x: number; y: number }[],
): boolean {
  const h = ((hour % 24) + 24) % 24;
  const darkHour = h >= 18 || h < 5.5;
  if (!darkHour) return false;
  if (gridPowerOn) return true;
  for (let i = 0; i < activeGenerators.length; i++) {
    const g = activeGenerators[i];
    if (Math.hypot(g.x - sx, g.y - sy) <= GENERATOR_STREETLIGHT_REACH_M) return true;
  }
  return false;
}

export interface CollectLightsInput {
  px: number;
  py: number;
  faceX: number;
  faceY: number;
  flashlightOn: boolean;
  torchOn: boolean;
  cars: { x: number; y: number; angle: number; lights: boolean; started: boolean }[];
  campfires: { x: number; y: number; lit: boolean }[];
  firePools: { x: number; y: number }[];
  poles: { x: number; y: number }[];
  hour: number;
  gridPowerOn: boolean;
  activeGenerators: { x: number; y: number }[];
  viewRangeM?: number;
}

export function collectDynamicLights(input: CollectLightsInput): DynamicLight[] {
  const out: DynamicLight[] = [];
  const maxR = input.viewRangeM ?? 65;

  if (input.flashlightOn) {
    out.push({
      kind: 'flashlight',
      x: input.px,
      y: input.py,
      radius: FLASHLIGHT_CONE_RANGE_M,
      intensity: 0.9,
      dirX: input.faceX,
      dirY: input.faceY,
      halfCos: FLASHLIGHT_HALF_COS,
      color: 0xf4f0d8,
    });
  } else if (input.torchOn) {
    out.push({
      kind: 'torch',
      x: input.px,
      y: input.py,
      radius: TORCH_LIGHT_RADIUS_M,
      intensity: 0.65,
      color: 0xffb85c,
    });
  }

  for (const car of input.cars) {
    if (!car.lights || !car.started) continue;
    if (Math.hypot(car.x - input.px, car.y - input.py) > maxR) continue;
    out.push({
      kind: 'headlight',
      x: car.x,
      y: car.y,
      radius: HEADLIGHT_RANGE_M,
      intensity: 0.92,
      dirX: Math.cos(car.angle),
      dirY: Math.sin(car.angle),
      halfCos: HEADLIGHT_HALF_COS,
      color: 0xfff2b8,
    });
  }

  for (const cf of input.campfires) {
    if (!cf.lit) continue;
    if (Math.hypot(cf.x - input.px, cf.y - input.py) > maxR) continue;
    out.push({
      kind: 'campfire',
      x: cf.x,
      y: cf.y,
      radius: CAMPFIRE_LIGHT_RADIUS_M,
      intensity: 0.85,
      color: 0xff9842,
    });
  }

  for (const fp of input.firePools) {
    if (Math.hypot(fp.x - input.px, fp.y - input.py) > maxR) continue;
    out.push({
      kind: 'molotov',
      x: fp.x,
      y: fp.y,
      radius: 10,
      intensity: 0.8,
      color: 0xff6e32,
    });
  }

  for (const pole of input.poles) {
    if (Math.hypot(pole.x - input.px, pole.y - input.py) > maxR) continue;
    if (isStreetlightActive(input.hour, input.gridPowerOn, pole.x, pole.y, input.activeGenerators)) {
      out.push({
        kind: 'streetlight',
        x: pole.x,
        y: pole.y,
        radius: STREETLIGHT_RADIUS_M,
        intensity: 0.72,
        color: 0xffd27a,
      });
    }
  }

  return out;
}

/**
 * Computes residual darkness at world point (x, y) after applying dynamic light sources.
 * 0 = fully lit, baseDarkness = completely unlit.
 */
export function darknessAfterLights(
  x: number,
  y: number,
  baseDarkness: number,
  lights: DynamicLight[],
): number {
  if (baseDarkness <= 0 || lights.length === 0) return Math.max(0, baseDarkness);
  let maxCut = 0;
  for (let i = 0; i < lights.length; i++) {
    const l = lights[i];
    const dx = x - l.x;
    const dy = y - l.y;
    const d = Math.hypot(dx, dy);
    if (d > l.radius) continue;
    if (l.dirX !== undefined && l.dirY !== undefined && l.halfCos !== undefined && d > 1.0) {
      const fLen = Math.hypot(l.dirX, l.dirY);
      if (fLen > 1e-6) {
        const dot = (dx * l.dirX + dy * l.dirY) / (d * fLen);
        if (dot < l.halfCos) continue;
      }
    }
    const falloff = 1 - d / l.radius;
    const cut = l.intensity * falloff;
    if (cut > maxCut) maxCut = cut;
  }
  return Math.max(0, baseDarkness * (1 - Math.min(1, maxCut)));
}
