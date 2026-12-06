// GĐ21 — Đồng bộ Sprite Sheets Pixel Art 8 hướng (Zombie, Xe 2 bánh, Vũ khí cầm tay)
// & Object-Pool Budget Helper. Pure TypeScript (no Phaser) so Node can check it.

import { ninjaDirIndex } from './ninjapix';
import type { ZombieType } from './zombies';
import type { BikeType } from './twowheel';

/** One-line rollback flag mirroring USE_PIXELLAB_NINJA in ninjapix.ts */
export const USE_PIXEL_SPRITES = true;

export const SPRITE8_CELL = 64;
export const SPRITE8_SCALE = 0.65;
export const SPRITE8_ORIGIN_X = 0.5;
export const SPRITE8_ORIGIN_Y = 58 / 64;

export const ZOMBIE_SHEETS: Record<ZombieType, { key: string; url: string; cols: number; rows: number }> = {
  shambler: { key: 'zom-shambler', url: 'assets/sprites/zombie-shambler.png', cols: 4, rows: 8 },
  runner: { key: 'zom-runner', url: 'assets/sprites/zombie-runner.png', cols: 4, rows: 8 },
  crawler: { key: 'zom-crawler', url: 'assets/sprites/zombie-crawler.png', cols: 4, rows: 8 },
};

export const BIKE_SHEET = {
  key: 'bikes-iso',
  url: 'assets/sprites/bikes-iso.png',
  cols: 3,
  rows: 8,
} as const;

export const WEAPON_HAND_SHEET = {
  key: 'weapons-hand',
  url: 'assets/sprites/weapons-hand.png',
  cols: 4,
  rows: 8,
} as const;

/** Maps world facing (faceX, faceY) to 0..7 compass row (shared source of truth with ninjaDirIndex). */
export function zombieSpriteDirRow(faceX: number, faceY: number): number {
  return ninjaDirIndex(faceX, faceY);
}

/** Animation column inside a 4-column zombie sheet (0=idle, 1=stepL, 2=stepR, 3=lunge). */
export function zombieSpriteCol(state: string, phase: number, attacking = false): number {
  if (attacking) return 3;
  if (state === 'dying') return 0;
  const cycle = (((phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
  const step = Math.floor((cycle / (Math.PI * 2)) * 4) % 4;
  return step === 0 ? 0 : step === 1 ? 1 : step === 2 ? 0 : 2;
}

export function zombieSpriteFrame(dirRow: number, col: number): number {
  return dirRow * 4 + col;
}

export function bikeSpriteCol(type: BikeType): number {
  return type === 'bicycle' ? 0 : type === 'cub50' ? 1 : 2;
}

export function bikeSpriteFrame(worldAngleRad: number, type: BikeType): number {
  const row = ninjaDirIndex(Math.cos(worldAngleRad), Math.sin(worldAngleRad));
  return row * BIKE_SHEET.cols + bikeSpriteCol(type);
}

export function weaponOverlayCol(defId: string, isGun: boolean): number {
  if (isGun) return defId === 'pistol_9mm' ? 2 : 3;
  if (defId === 'katana' || defId === 'knife' || defId === 'axe' || defId === 'spear' || defId === 'metal_spear') {
    return 0;
  }
  return 1;
}

export function weaponOverlayFrame(faceX: number, faceY: number, defId: string, isGun: boolean): number {
  const row = ninjaDirIndex(faceX, faceY);
  return row * WEAPON_HAND_SHEET.cols + weaponOverlayCol(defId, isGun);
}

/** Deterministic sprite pool capacity sizing (zero per-frame GC allocation). */
export function computePoolCap(visibleCount: number, currentCap: number, maxCap = 240): number {
  if (visibleCount <= currentCap) return currentCap;
  return Math.min(maxCap, Math.max(32, Math.ceil(visibleCount / 16) * 16));
}
