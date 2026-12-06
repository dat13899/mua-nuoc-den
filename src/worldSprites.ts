// GĐ24 — World sprite sheets (Người sống sót Hà Nội 1993, 4 loại Ô tô 8 hướng,
// 4 loại Cây xanh Hà Nội & Xác zombie) + pure frame/sway helpers (no Phaser).

import { ninjaDirIndex } from './ninjapix';
import type { CarType } from './vehicles';
import type { ZombieType } from './zombies';
import type { WeatherKind } from './weather';

export const USE_WORLD_SPRITES = true;

export const SURVIVOR_SHEET = {
  key: 'spr_survivor_1993',
  path: 'assets/sprites/survivor-1993.png',
  frameW: 64,
  frameH: 64,
  cols: 4,
  rows: 8,
  originX: 0.5,
  originY: 0.82,
  scale: 1.0,
} as const;

export const CAR_SHEET = {
  key: 'spr_cars_iso',
  path: 'assets/sprites/cars-iso.png',
  frameW: 128,
  frameH: 128,
  cols: 4,
  rows: 8,
  originX: 0.5,
  originY: 0.58,
  scale: 0.88,
} as const;

export const TREE_SHEET = {
  key: 'spr_trees_iso',
  path: 'assets/sprites/trees-iso.png',
  frameW: 96,
  frameH: 96,
  cols: 4,
  rows: 1,
  originX: 0.5,
  originY: 0.86,
  scale: 1.0,
} as const;

export const CORPSE_SHEET = {
  key: 'spr_corpses_iso',
  path: 'assets/sprites/corpses-iso.png',
  frameW: 64,
  frameH: 64,
  cols: 3,
  rows: 2,
  originX: 0.5,
  originY: 0.58,
  scale: 0.9,
} as const;

const CAR_COL: Record<CarType, number> = {
  sedan: 0,
  truck: 1,
  van: 2,
  hatchback: 3,
};

const CORPSE_COL: Record<ZombieType, number> = {
  shambler: 0,
  runner: 1,
  crawler: 2,
};

export function survivorFrameIndex(
  faceX: number,
  faceY: number,
  moving: boolean,
  walkPhase: number,
  swinging: boolean,
): number {
  const row = ninjaDirIndex(faceX, faceY);
  const col = swinging ? 3 : !moving ? 0 : Math.floor(walkPhase * 2.2) % 2 === 0 ? 1 : 2;
  return row * SURVIVOR_SHEET.cols + col;
}

export function carSpriteFrame(angleRad: number, type: CarType): number {
  const norm = ((angleRad % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const row = Math.round((norm / (Math.PI * 2)) * 8) % 8;
  return row * CAR_SHEET.cols + CAR_COL[type];
}

export function treeVariantCol(x: number, y: number): number {
  const h = Math.abs(Math.floor(x * 13.7 + y * 29.3));
  return h % TREE_SHEET.cols;
}

export function corpseSpriteFrame(type: ZombieType, seed: number): number {
  const row = Math.abs(Math.floor(seed * 100)) % 2;
  return row * CORPSE_SHEET.cols + CORPSE_COL[type];
}

/** Gentle wind sway angle (radians) for Hanoi trees. */
export function treeWindSwayRad(timeSec: number, weather: WeatherKind, x: number, y: number): number {
  const amp = weather === 'rain_heavy' ? 0.085 : weather === 'rain_light' ? 0.045 : 0.018;
  const freq = weather === 'rain_heavy' ? 3.2 : 1.3;
  return Math.sin(timeSec * freq + x * 0.17 + y * 0.11) * amp;
}
