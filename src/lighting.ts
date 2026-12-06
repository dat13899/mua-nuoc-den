// GĐ22 — Ánh sáng môi trường (Lightmap), bóng đổ theo mặt trời & vignette khí quyển.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { WeatherKind } from './weather';

export interface AtmosphereColor {
  r: number;
  g: number;
  b: number;
  /** Packed 0xRRGGBB color used to clear the MULTIPLY lightmap. */
  hex: number;
  /** 0 = bright noon, 1 = deepest midnight. */
  darkness: number;
}

export interface SunShadow {
  /** World-space shadow offset in metres for an object of `heightM`. */
  dx: number;
  dy: number;
  /** Shadow opacity 0..0.38 (0 at night or heavy storm). */
  alpha: number;
}

export interface VignetteState {
  /** Corner atmospheric darkness alpha (0.12..0.46). */
  darkAlpha: number;
  /** Crimson injury/bleeding edge alpha (0..0.45). */
  dangerAlpha: number;
  /** Pulse frequency in Hz when injured. */
  pulseHz: number;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function packRgb(r: number, g: number, b: number): number {
  const rr = Math.max(0, Math.min(255, Math.round(r)));
  const gg = Math.max(0, Math.min(255, Math.round(g)));
  const bb = Math.max(0, Math.min(255, Math.round(b)));
  return (rr << 16) | (gg << 8) | bb;
}

/**
 * Computes the MULTIPLY lightmap base color for the current hour, weather, and
 * indoor power state. White (255,255,255) leaves the scene untouched; darker
 * cool/warm tints create dawn, golden dusk, storm gloom, and deep Zomboid nights.
 */
export function ambientAtmosphere(
  hour: number,
  weather: WeatherKind,
  indoorUnpowered = false,
  sunrise = 6,
  sunset = 19,
): AtmosphereColor {
  const h = ((hour % 24) + 24) % 24;
  // Keyframe RGBs for MULTIPLY blending
  const NIGHT = [42, 52, 78] as const;
  const DAWN = [235, 198, 174] as const;
  const DAY = [255, 252, 246] as const;
  const DUSK = [238, 178, 134] as const;

  let r: number;
  let g: number;
  let b: number;
  let darkness: number;

  if (h >= sunrise - 1 && h < sunrise + 0.5) {
    // Pre-dawn -> sunrise glow
    const t = clamp01((h - (sunrise - 1)) / 1.5);
    r = lerp(NIGHT[0], DAWN[0], t);
    g = lerp(NIGHT[1], DAWN[1], t);
    b = lerp(NIGHT[2], DAWN[2], t);
    darkness = lerp(0.85, 0.22, t);
  } else if (h >= sunrise + 0.5 && h < sunrise + 1.8) {
    // Dawn -> full daylight
    const t = clamp01((h - (sunrise + 0.5)) / 1.3);
    r = lerp(DAWN[0], DAY[0], t);
    g = lerp(DAWN[1], DAY[1], t);
    b = lerp(DAWN[2], DAY[2], t);
    darkness = lerp(0.22, 0.0, t);
  } else if (h >= sunrise + 1.8 && h < sunset - 1.5) {
    // Full day
    r = DAY[0];
    g = DAY[1];
    b = DAY[2];
    darkness = 0;
  } else if (h >= sunset - 1.5 && h < sunset) {
    // Afternoon -> golden dusk
    const t = clamp01((h - (sunset - 1.5)) / 1.5);
    r = lerp(DAY[0], DUSK[0], t);
    g = lerp(DAY[1], DUSK[1], t);
    b = lerp(DAY[2], DUSK[2], t);
    darkness = lerp(0.0, 0.28, t);
  } else if (h >= sunset && h < sunset + 1.5) {
    // Dusk -> deep night
    const t = clamp01((h - sunset) / 1.5);
    r = lerp(DUSK[0], NIGHT[0], t);
    g = lerp(DUSK[1], NIGHT[1], t);
    b = lerp(DUSK[2], NIGHT[2], t);
    darkness = lerp(0.28, 0.85, t);
  } else {
    // Night
    r = NIGHT[0];
    g = NIGHT[1];
    b = NIGHT[2];
    darkness = 0.85;
  }

  // Weather atmospheric shift
  if (weather === 'cloudy') {
    r *= 0.92;
    g *= 0.94;
    b *= 0.97;
    darkness = clamp01(darkness + 0.06);
  } else if (weather === 'rain_light') {
    r *= 0.82;
    g *= 0.86;
    b *= 0.93;
    darkness = clamp01(darkness + 0.14);
  } else if (weather === 'rain_heavy') {
    r *= 0.68;
    g *= 0.72;
    b *= 0.84;
    darkness = clamp01(darkness + 0.24);
  } else if (weather === 'fog') {
    r *= 0.88;
    g *= 0.91;
    b *= 0.92;
    darkness = clamp01(darkness + 0.1);
  } else if (weather === 'snow') {
    r *= 0.9;
    g *= 0.95;
    b *= 1.0;
    darkness = clamp01(darkness + 0.06);
  }

  // Unpowered interiors at night become pitch dark
  if (indoorUnpowered && darkness > 0.35) {
    r *= 0.58;
    g *= 0.58;
    b *= 0.65;
    darkness = clamp01(darkness + 0.14);
  }

  return {
    r: Math.round(r),
    g: Math.round(g),
    b: Math.round(b),
    hex: packRgb(r, g, b),
    darkness,
  };
}

/**
 * Computes directional world-space sun shadow offset for a vertical structure
 * of height `heightM`. Shadows stretch long at dawn/dusk and tighten at noon.
 */
export function sunShadowOffset(
  hour: number,
  heightM: number,
  weather: WeatherKind,
  sunrise = 6,
  sunset = 19,
): SunShadow {
  const h = ((hour % 24) + 24) % 24;
  if (h <= sunrise || h >= sunset || heightM <= 0) {
    return { dx: 0, dy: 0, alpha: 0 };
  }
  const dayFrac = (h - sunrise) / (sunset - sunrise); // 0 = sunrise, 0.5 = noon, 1 = sunset
  const sunElev = Math.sin(dayFrac * Math.PI); // 0..1..0
  const lengthFactor = Math.min(1.35, 0.25 + (1 - sunElev) * 1.15);
  // Morning sun in East -> shadow casts West (-x); evening sun in West -> shadow casts East (+x)
  const dirX = (dayFrac - 0.5) * 2; // -1..+1
  const dirY = 0.42;
  const scale = heightM * lengthFactor * 0.45;

  let weatherMult = 1;
  if (weather === 'cloudy') weatherMult = 0.45;
  else if (weather === 'fog') weatherMult = 0.35;
  else if (weather === 'rain_light' || weather === 'snow') weatherMult = 0.22;
  else if (weather === 'rain_heavy') weatherMult = 0.1;

  const alpha = clamp01(0.32 * Math.min(1, sunElev * 2.2) * weatherMult);
  return {
    dx: dirX * scale,
    dy: dirY * scale,
    alpha,
  };
}

/** Smooth warm flame flicker multiplier (0.91..1.09) for campfires/torches/molotovs. */
export function flickerFactor(timeSec: number, seed = 0): number {
  return 1 + Math.sin(timeSec * 9.3 + seed * 3.1) * 0.055 + Math.sin(timeSec * 17.1 + seed * 7.7) * 0.035;
}

/** Atmospheric + injury/panic vignette parameters. */
export function vignetteParams(healthFrac: number, bleeding: boolean, panic: number): VignetteState {
  const panicFrac = clamp01(panic / 100);
  const darkAlpha = clamp01(0.14 + panicFrac * 0.26);
  const lowHp = clamp01((0.35 - healthFrac) / 0.35);
  const dangerAlpha = clamp01(lowHp * 0.38 + (bleeding ? 0.14 : 0));
  const pulseHz = dangerAlpha > 0 ? 1.1 + lowHp * 1.2 : 0;
  return { darkAlpha, dangerAlpha, pulseHz };
}
