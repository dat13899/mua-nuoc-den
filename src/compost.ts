// GĐ52 — Composting (ủ phân) + fertilizing farm plots, Project Zomboid style.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here (B41/B42, wiki "Compost" / "Composter"):
// - A composter bin is built with Carpentry (B41: Carpentry 2, 5 planks +
//   4 nails). Rotten food placed in the bin turns into compost.
// - In Zomboid the wait is 2 weeks (14 in-game days) per batch. This game
//   halves it to 7 days: crops here take 7-14 days to grow, so a 14-day
//   compost time would make the first harvest unfertilizable by
//   construction — 7 days lets compost started on day 1 pay off for the
//   second planting while still requiring real waiting.
// - The Zomboid bin holds 5 inputs at a time; each input (1 rotten food
//   item) becomes 1 compost. Dry leaves are a gameplay addition (Zomboid
//   has no leaf input): leaves let composting work even with no rotten
//   food, and 1 leaf counts as 1 input like 1 rotten item.
// - Fertilizer (Zomboid: compost makes crops grow faster and yield
//   more): a fertilized plot grows 30% faster and yields +1 at harvest.
//   One compost per plot per crop cycle — it is consumed at harvest (or
//   when the plant is cleared / dies / a new crop is planted).
// - Compost timing is DERIVED from each input's readyMin (like freshness
//   from bornMin), so no per-frame ticking is needed.

export type CompostInputKind = 'food' | 'leaves';

export interface CompostInput {
  kind: CompostInputKind;
  /** absolute game-minute this input becomes usable compost */
  readyMin: number;
}

export interface CompostBin {
  inputs: CompostInput[];
}

export const COMPOST = {
  /** Zomboid composter capacity: 5 inputs at a time */
  binCap: 5,
  /** days for one input to become compost (Zomboid: 14 — halved here, see above) */
  compostDays: 7,
  /** game-minutes for one input to become compost */
  compostMin: 7 * 1440,
  /** fertilized plot growth speed (Zomboid: compost grows crops faster) */
  growthMult: 1.3,
  /** extra yield at harvest from a fertilized plot */
  yieldBonus: 1,
  /** seconds to gather dry leaves near a tree */
  leavesTimeSec: 5,
  /** leaves per gather action */
  leavesMin: 1,
  leavesMax: 2,
  /** gather range: metres from a tree trunk */
  leavesRadiusM: 3,
} as const;

export function freshCompostBin(): CompostBin {
  return { inputs: [] };
}

/** How many inputs have finished composting by `nowMin`. */
export function compostReadyCount(bin: CompostBin, nowMin: number): number {
  let n = 0;
  for (const i of bin.inputs) if (i.readyMin <= nowMin) n++;
  return n;
}

export interface CompostStatus {
  /** inputs in the bin (ready + still composting) */
  inputs: number;
  /** inputs ready to take out as compost */
  ready: number;
  /** bin capacity */
  cap: number;
  /** whole days until the next input is ready (0 when one is ready or the bin is empty) */
  nextReadyDays: number;
}

export function compostStatus(bin: CompostBin, nowMin: number): CompostStatus {
  let next = Infinity;
  for (const i of bin.inputs) {
    if (i.readyMin > nowMin) next = Math.min(next, i.readyMin - nowMin);
  }
  return {
    inputs: bin.inputs.length,
    ready: compostReadyCount(bin, nowMin),
    cap: COMPOST.binCap,
    nextReadyDays: next === Infinity ? 0 : Math.ceil(next / 1440),
  };
}

/** Is there room for one more input? */
export function canAddCompostInput(bin: CompostBin): boolean {
  return bin.inputs.length < COMPOST.binCap;
}

/** Add one input (fails when the bin is full). */
export function addCompostInput(bin: CompostBin, kind: CompostInputKind, nowMin: number): boolean {
  if (!canAddCompostInput(bin)) return false;
  bin.inputs.push({ kind, readyMin: nowMin + COMPOST.compostMin });
  return true;
}

/** Take one ready compost out of the bin (fails when none is ready).
 * Takes the earliest-ready input first. */
export function takeCompost(bin: CompostBin, nowMin: number): boolean {
  let best = -1;
  for (let i = 0; i < bin.inputs.length; i++) {
    if (bin.inputs[i].readyMin <= nowMin && (best < 0 || bin.inputs[i].readyMin < bin.inputs[best].readyMin)) {
      best = i;
    }
  }
  if (best < 0) return false;
  bin.inputs.splice(best, 1);
  return true;
}

/** Growth speed multiplier for a plot (1.3 fertilized, 1 otherwise). */
export function fertilizerGrowthMult(fertilized: boolean): number {
  return fertilized ? COMPOST.growthMult : 1;
}

/** Extra yield at harvest from a fertilized plot (+1, 0 otherwise). */
export function fertilizerYieldBonus(fertilized: boolean): number {
  return fertilized ? COMPOST.yieldBonus : 0;
}

/** Dry leaves from one gather action near a tree (1-2). */
export function leavesYield(rng: () => number): number {
  return COMPOST.leavesMin + Math.floor(rng() * (COMPOST.leavesMax - COMPOST.leavesMin + 1));
}

/**
 * Sanitize a saved bin (old saves have no compost field at all — the
 * scene passes undefined and gets a fresh empty bin; a corrupt entry
 * is dropped to a fresh bin instead of crashing the load).
 */
export function compostBinFromSave(v: unknown): CompostBin {
  const bin = freshCompostBin();
  if (!v || typeof v !== 'object') return bin;
  const inputs = (v as { inputs?: unknown }).inputs;
  if (!Array.isArray(inputs)) return bin;
  for (const i of inputs) {
    if (bin.inputs.length >= COMPOST.binCap) break;
    if (!i || typeof i !== 'object') continue;
    const kind = (i as { kind?: unknown }).kind;
    const readyMin = (i as { readyMin?: unknown }).readyMin;
    if ((kind === 'food' || kind === 'leaves') && typeof readyMin === 'number' && Number.isFinite(readyMin)) {
      bin.inputs.push({ kind, readyMin });
    }
  }
  return bin;
}
