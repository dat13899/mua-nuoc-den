// GĐ17 (1/2) — Cửa sổ, rèm cửa, mảnh kính & chắn ván (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { MapBuilding } from './mapData';
import type { DoorInfo } from './interior';
import { distToSegment, mulberry32, polyCentroid } from './iso';

export const WINDOW_HALF_W = 0.6; // 1.2m opening
export const WINDOW_DEPTH = 0.65;
export const WINDOW_REACH = 3.2; // m from player to opening
export const WINDOW_SMASH_NOISE_M = 25; // breaking glass attracts nearby zombies
export const WINDOW_GLASS_CUT_CHANCE = 0.65; // climbing uncleared broken glass cuts hands/legs
export const WINDOW_CLEAR_GLASS_SEC = 2.0;
export const WINDOW_CLIMB_SEC = 0.9;
export const WINDOW_BARRICADE_MAX = 4;
export const WINDOW_PLANK_HP = 30;

export type WindowGlassState = 'closed' | 'open' | 'smashed' | 'cleared';
export type CurtainState = 'none' | 'open' | 'closed';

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

export interface WindowState {
  glass: WindowGlassState;
  locked: boolean;
  curtain: CurtainState;
  planks: number;
  plankHp: number;
}

export interface WindowSave {
  key: string;
  state: WindowState;
}

export function windowKey(bIdx: number, winIdx: number): string {
  return `${bIdx}:${winIdx}`;
}

/**
 * Deterministic 1-3 windows per building placed on exterior walls >= 3.2m long,
 * staying >= 2.0m clear of the front door midpoint.
 */
export function computeBuildingWindows(b: MapBuilding, bIdx: number, door: DoorInfo): WindowDef[] {
  const c = polyCentroid(b.poly);
  const rng = mulberry32(((bIdx + 1) * 2654435761) >>> 0);
  const cands: {
    edgeIdx: number;
    edge: [number, number, number, number];
    mid: { x: number; y: number };
    ux: number;
    uy: number;
    nx: number;
    ny: number;
    score: number;
  }[] = [];

  for (let i = 0; i < b.poly.length; i++) {
    const [x1, y1] = b.poly[i];
    const [x2, y2] = b.poly[(i + 1) % b.poly.length];
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 3.2) continue;
    const ux = (x2 - x1) / len;
    const uy = (y2 - y1) / len;
    let nx = -uy;
    let ny = ux;
    const emx = (x1 + x2) * 0.5;
    const emy = (y1 + y2) * 0.5;
    if ((emx - c.x) * nx + (emy - c.y) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    const fracs = len >= 10 ? [0.3, 0.7] : [0.5];
    for (const f of fracs) {
      const mx = x1 + (x2 - x1) * f;
      const my = y1 + (y2 - y1) * f;
      if (Math.hypot(mx - door.mid.x, my - door.mid.y) < 2.0) continue;
      // Prefer iso-visible faces (+x east / +y south) slightly, with seeded jitter
      const visBias = (nx > 0 || ny > 0 ? 0.5 : 0) + rng() * 0.6;
      cands.push({
        edgeIdx: i,
        edge: [x1, y1, x2, y2],
        mid: { x: mx, y: my },
        ux,
        uy,
        nx,
        ny,
        score: visBias + Math.min(len, 12) * 0.05,
      });
    }
  }

  cands.sort((a, b2) => b2.score - a.score);
  const picked: WindowDef[] = [];
  for (const cand of cands) {
    if (picked.length >= 3) break;
    if (picked.some((p) => Math.hypot(p.mid.x - cand.mid.x, p.mid.y - cand.mid.y) < 2.2)) continue;
    const winIdx = picked.length;
    picked.push({
      id: windowKey(bIdx, winIdx),
      bIdx,
      winIdx,
      edgeIdx: cand.edgeIdx,
      edge: cand.edge,
      mid: cand.mid,
      ux: cand.ux,
      uy: cand.uy,
      nx: cand.nx,
      ny: cand.ny,
    });
  }
  return picked;
}

export function freshWindowState(seed: number): WindowState {
  const rng = mulberry32(seed >>> 0);
  return {
    glass: 'closed',
    locked: rng() < 0.45,
    curtain: rng() < 0.35 ? 'open' : 'none',
    planks: 0,
    plankHp: 0,
  };
}

export function distToWindowOpening(x: number, y: number, w: WindowDef): number {
  const ax = w.mid.x - w.ux * WINDOW_HALF_W;
  const ay = w.mid.y - w.uy * WINDOW_HALF_W;
  const bx = w.mid.x + w.ux * WINDOW_HALF_W;
  const by = w.mid.y + w.uy * WINDOW_HALF_W;
  return distToSegment(x, y, ax, ay, bx, by);
}

export function pointInWindowPassage(x: number, y: number, w: WindowDef): boolean {
  const dx = x - w.mid.x;
  const dy = y - w.mid.y;
  const along = dx * w.ux + dy * w.uy;
  const out = dx * w.nx + dy * w.ny;
  return Math.abs(along) < WINDOW_HALF_W && out > -WINDOW_DEPTH && out < WINDOW_DEPTH;
}

/** Closed curtains or >=3 barricade planks block line of sight & night light spill. */
export function windowBlocksSight(st: WindowState): boolean {
  return st.curtain === 'closed' || st.planks >= 3;
}

export function windowCanClimb(st: WindowState): boolean {
  return st.planks === 0 && (st.glass === 'open' || st.glass === 'smashed' || st.glass === 'cleared');
}

export function windowClimbCutChance(st: WindowState): number {
  return st.glass === 'smashed' ? WINDOW_GLASS_CUT_CHANCE : 0;
}

export function tryOpenWindow(
  st: WindowState,
  fromInside: boolean,
): { ok: boolean; reason?: 'barricaded' | 'locked' | 'already_open' } {
  if (st.planks > 0) return { ok: false, reason: 'barricaded' };
  if (st.glass !== 'closed') return { ok: false, reason: 'already_open' };
  if (st.locked && !fromInside) return { ok: false, reason: 'locked' };
  st.locked = false;
  st.glass = 'open';
  return { ok: true };
}

export function closeWindow(st: WindowState): boolean {
  if (st.glass !== 'open') return false;
  st.glass = 'closed';
  return true;
}

export function smashWindow(st: WindowState): { smashed: boolean; noiseM: number } {
  if (st.glass === 'smashed' || st.glass === 'cleared') return { smashed: false, noiseM: 0 };
  st.glass = 'smashed';
  st.locked = false;
  return { smashed: true, noiseM: WINDOW_SMASH_NOISE_M };
}

export function clearWindowGlass(st: WindowState): boolean {
  if (st.glass !== 'smashed') return false;
  st.glass = 'cleared';
  return true;
}

export function hangWindowCurtain(st: WindowState): boolean {
  if (st.curtain !== 'none') return false;
  st.curtain = 'closed';
  return true;
}

export function toggleWindowCurtain(st: WindowState): { ok: boolean; curtain: CurtainState } {
  if (st.curtain === 'none') return { ok: false, curtain: 'none' };
  st.curtain = st.curtain === 'closed' ? 'open' : 'closed';
  return { ok: true, curtain: st.curtain };
}

export function addWindowPlank(st: WindowState): boolean {
  if (st.planks >= WINDOW_BARRICADE_MAX) return false;
  st.planks++;
  st.plankHp = WINDOW_PLANK_HP;
  return true;
}

export function removeWindowPlank(st: WindowState): boolean {
  if (st.planks <= 0) return false;
  st.planks--;
  st.plankHp = st.planks > 0 ? WINDOW_PLANK_HP : 0;
  return true;
}

export function damageWindow(
  st: WindowState,
  dmg: number,
): { plankBroken: boolean; glassSmashed: boolean } {
  let plankBroken = false;
  let glassSmashed = false;
  if (st.planks > 0) {
    st.plankHp -= dmg;
    if (st.plankHp <= 0) {
      st.planks--;
      st.plankHp = st.planks > 0 ? WINDOW_PLANK_HP : 0;
      plankBroken = true;
    }
    return { plankBroken, glassSmashed };
  }
  if (st.glass === 'closed') {
    st.glass = 'smashed';
    st.locked = false;
    glassSmashed = true;
  }
  return { plankBroken, glassSmashed };
}

/** Computes the landing position 0.85m on the opposite side of the window wall. */
export function climbWindowDestination(x: number, y: number, w: WindowDef): { x: number; y: number } {
  const out = (x - w.mid.x) * w.nx + (y - w.mid.y) * w.ny;
  const targetSign = out >= 0 ? -1 : 1;
  return {
    x: w.mid.x + w.nx * 0.85 * targetSign,
    y: w.mid.y + w.ny * 0.85 * targetSign,
  };
}
