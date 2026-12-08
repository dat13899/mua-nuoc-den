// GĐ17 (1/2) — Cửa sổ, rèm cửa, mảnh kính & chắn ván (kiểu Project Zomboid).
// Pure TypeScript so it can be unit-checked from node.

export const WINDOW_SMASH_NOISE_M = 25; // breaking glass attracts nearby zombies

export interface WindowDef {
  id: string;
  bIdx: number;
  winIdx: number;
  edgeIdx: number;
  edge: [number, number, number, number];
  mid: { x: number; y: number };
  ux: number;
  uy: number;
  /** Outward unit normal pointing away from the building centroid */
  nx: number;
  ny: number;
}
