// GĐ23 — Chất liệu nền (procedural pixel textures), sóng mặt hồ & kiến trúc Hà Nội 1993.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

export type SurfaceTextureKind = 'asphalt' | 'grass' | 'brick' | 'tile1993';
export type RoofTextureStyle = 'tile_red' | 'corrugated_rust' | 'concrete_moss';

export const SURFACE_TILE_SIZE = 64;

export interface BuildingArchSpec {
  roofStyle: RoofTextureStyle;
  /** Hanoi 1993 apartment iron balcony cage ("chuồng cọp"). */
  hasTigerCage: boolean;
  /** Horizontal floor-divider bands to draw on multi-story facades. */
  floorBands: number;
  /** Subtle wall weathering tone (0..1). */
  weathering: number;
}

function hash2d(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/**
 * Deterministic pixel-grain value in [-1, 1] for baking 64x64 surface
 * textures onto a CanvasTexture once at scene startup (zero runtime PNG fetch).
 */
export function tilePixelDelta(kind: SurfaceTextureKind, x: number, y: number): number {
  const gx = ((x % SURFACE_TILE_SIZE) + SURFACE_TILE_SIZE) % SURFACE_TILE_SIZE;
  const gy = ((y % SURFACE_TILE_SIZE) + SURFACE_TILE_SIZE) % SURFACE_TILE_SIZE;
  if (kind === 'asphalt') {
    const n = hash2d(gx >> 1, gy >> 1, 17);
    const fine = hash2d(gx, gy, 31);
    return (n - 0.5) * 0.7 + (fine - 0.5) * 0.4;
  }
  if (kind === 'grass') {
    const tuft = hash2d(gx >> 2, gy >> 2, 43);
    const blade = ((gx + gy * 2) % 7 === 0 ? 0.25 : 0) - 0.1;
    return (tuft - 0.5) * 0.8 + blade;
  }
  if (kind === 'brick') {
    const row = Math.floor(gy / 8);
    const col = Math.floor((gx + (row % 2) * 8) / 16);
    const mortar = gy % 8 === 0 || (gx + (row % 2) * 8) % 16 === 0;
    if (mortar) return -0.65;
    return (hash2d(col, row, 71) - 0.5) * 0.55;
  }
  // tile1993 — classic Hanoi patterned floor tile ("gạch bông")
  const tx = gx % 16;
  const ty = gy % 16;
  if (tx === 0 || ty === 0) return -0.45;
  const diag = Math.abs(tx - 8) + Math.abs(ty - 8);
  return diag <= 4 ? 0.35 : -0.1;
}

/** Animated lake shimmer opacity (0.06..0.28) for Hồ Hoàng Cầu / Hồ Thành Công. */
export function waterShimmerAlpha(timeSec: number, seed: number): number {
  return 0.15 + 0.11 * Math.sin(timeSec * 1.9 + seed * 2.37);
}

/** Deterministic Hanoi 1993 architectural features for a building. */
export function buildingArchSpec(bIdx: number, cat: string, heightM: number): BuildingArchSpec {
  const floors = Math.max(1, Math.round(heightM / 3.2));
  const h = hash2d(bIdx, floors, 1993);
  let roofStyle: RoofTextureStyle = 'concrete_moss';
  if (cat === 'house') roofStyle = h < 0.58 ? 'tile_red' : 'corrugated_rust';
  else if (cat === 'commercial' || cat === 'industrial') roofStyle = h < 0.65 ? 'corrugated_rust' : 'concrete_moss';
  else if (cat === 'school') roofStyle = 'tile_red';

  return {
    roofStyle,
    hasTigerCage: cat === 'apartments' && floors >= 2 && h < 0.72,
    floorBands: Math.min(5, Math.max(0, floors - 1)),
    weathering: 0.15 + h * 0.35,
  };
}
