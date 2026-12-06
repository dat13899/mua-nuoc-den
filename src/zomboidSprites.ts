// GĐ43 — Project Zomboid 2:1 Isometric Sprite Atlas Registry (Furniture + Hanoi Street/Base Props).
// Pure TypeScript (no Phaser) so it can be unit-checked from Node.

/** Rollback flag: flip false to revert furniture/props to procedural drawBox primitives. */
export const USE_ZOMBOID_ATLAS = true;

export const FURNITURE_SHEET = {
  key: 'zomboid_furniture_iso',
  path: 'assets/sprites/furniture-iso.png',
  frameW: 64,
  frameH: 64,
  frames: 11,
  originX: 0.5,
  originY: 0.72,
  scale: 0.92,
} as const;

export const PROPS_SHEET = {
  key: 'zomboid_props_iso',
  path: 'assets/sprites/props-iso.png',
  frameW: 64,
  frameH: 64,
  frames: 8,
  originX: 0.5,
  originY: 0.75,
  scale: 0.96,
} as const;

export const FURNITURE_FRAME_MAP: Record<string, number> = {
  bed: 0,
  table: 1,
  fridge: 2,
  cupboard: 3,
  wardrobe: 4,
  shelf: 5,
  counter: 6,
  desk: 7,
  stove: 8,
  sink: 9,
  tv: 10,
};

export const PROP_FRAME_MAP: Record<string, number> = {
  stall: 0,
  bin: 1,
  bench: 2,
  lamp: 3,
  billboard: 4,
};

export const BUILT_FRAME_MAP: Record<string, number> = {
  crate: 5,
  collector: 6,
  generator: 7,
};

export function furnitureAtlasFrame(kind: string): number {
  return FURNITURE_FRAME_MAP[kind] ?? -1;
}

export function propAtlasFrame(kind: string): number {
  return PROP_FRAME_MAP[kind] ?? -1;
}

export function builtAtlasFrame(kind: string): number {
  return BUILT_FRAME_MAP[kind] ?? -1;
}
