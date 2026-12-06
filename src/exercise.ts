// GĐ47 — Exercise (Project Zomboid, faithfully).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here (the B41/B42 exercise menu, opened from
// the Health panel):
// - Four no-equipment exercises: Push-ups, Sit-ups, Squats, Burpees.
//   Push-ups and Squats train Strength; Sit-ups and Burpees train
//   Fitness. (Zomboid has no books or tapes for Strength / Fitness —
//   these skills are trained by doing, and exercise is the deliberate
//   way to do it.)
// - Exercising costs endurance: a session leaves you tired, so it
//   drains fatigue (Mệt) like a short run.
// - Over-exertion causes MUSCLE STRAIN (căng cơ): in Zomboid, training
//   a muscle group hard — especially while it is already strained —
//   leaves it sore for hours. A sore muscle hurts (pain), its related
//   stat works worse (less damage / carry from Strength, worse
//   endurance from Fitness), and training it again gives less XP.
//   Strain recovers with rest over game-hours; it is tracked per
//   muscle group, so rotating exercises (arms / legs / core / full
//   body) is the way to train every day.
// - You cannot start exercising while exhausted, badly hurt, or in
//   danger (Zomboid blocks exercise in combat / while panicked —
//   doing push-ups next to a chasing zombie is not a thing).
// - A set is a timed action (like reading a book or watching a tape):
//   moving or being hit cancels it, but the reps already done are
//   kept — the next set resumes from that fraction.
//
// NUMBERS (tuned to this game — stated as tuning, not Zomboid values):
// - The XP curve is xpForNext(level) = 100*(level+1) (skills.ts), so
//   1 XP per rep and 10 reps per set means 10 sets for Strength 0→1
//   and 20 sets for 1→2 — "about 10–20 sets per level at low levels".
//   A set takes 25 real seconds (10 game-minutes), so one level at
//   level 0 is ~4 game-hours of training spread across the day.
// - Strain: +34 per set, sore at 60, blocked at 85, decays 12/hour.
//   So 1 set is free, 2 sets in a row on the same muscle leave it
//   sore (68), a 3rd set while sore trains at half XP, and the muscle
//   needs ~40 game-minutes of rest to drop back below the sore line
//   (and ~5.7 game-hours to clear fully).

import type { SkillId } from './skills';

export type ExerciseId = 'pushups' | 'situps' | 'burpees' | 'squats';

/** Which muscle group an exercise loads (Zomboid regularity is per body part). */
export type MuscleGroup = 'arms' | 'legs' | 'core' | 'full';

export interface ExerciseDef {
  id: ExerciseId;
  /** Vietnamese name shown in the chooser / notices */
  name: string;
  /** Zomboid: push-ups & squats → Strength, sit-ups & burpees → Fitness */
  skill: SkillId;
  muscle: MuscleGroup;
  desc: string;
}

export const EXERCISES: Record<ExerciseId, ExerciseDef> = {
  pushups: {
    id: 'pushups',
    name: 'Hít đất',
    skill: 'strength',
    muscle: 'arms',
    desc: 'Tay vai khỏe lên — Sức mạnh. Căng cơ tay nếu tập quá sức.',
  },
  squats: {
    id: 'squats',
    name: 'Squat',
    skill: 'strength',
    muscle: 'legs',
    desc: 'Chân khỏe lên — Sức mạnh. Căng cơ chân nếu tập quá sức.',
  },
  situps: {
    id: 'situps',
    name: 'Gập bụng',
    skill: 'fitness',
    muscle: 'core',
    desc: 'Bụng săn chắc — Thể lực. Căng cơ bụng nếu tập quá sức.',
  },
  burpees: {
    id: 'burpees',
    name: 'Burpee',
    skill: 'fitness',
    muscle: 'full',
    desc: 'Toàn thân — Thể lực. Mệt nhất, căng toàn thân nếu tập quá sức.',
  },
};

export const EXERCISE_IDS: ExerciseId[] = ['pushups', 'squats', 'situps', 'burpees'];

/** Vietnamese muscle name for notices ("cơ tay đã quá căng"). */
export const MUSCLE_NAME: Record<MuscleGroup, string> = {
  arms: 'cơ tay',
  legs: 'cơ chân',
  core: 'cơ bụng',
  full: 'toàn thân',
};

/** Tuning (see the module header for the grounding). */
export const EXERCISE = {
  /** reps in one set (a timed action) */
  repsPerSet: 10,
  /** real seconds per rep (a set = 25 real s = 10 game-minutes) */
  secPerRep: 2.5,
  /** XP per completed rep (10 XP per set) */
  xpPerRep: 1,
  /** fatigue (Mệt, 0..100, 100 = rested) drained per finished set */
  fatiguePerSet: 6,
  /** minimum fatigue to start a set */
  minFatigueToStart: 20,
  /** strain added to the muscle group per finished set */
  strainPerSet: 34,
  /** strain at/above which the muscle is sore */
  soreAt: 60,
  /** strain at/above which no new set may start on that muscle */
  blockAt: 85,
  /** strain recovered per game-hour of rest */
  strainDecayPerHour: 12,
  /** XP multiplier while the muscle is sore (Zomboid: strained muscles train slower) */
  soreXpMult: 0.5,
  /** movement-speed multiplier while any muscle is sore */
  soreSpeedMult: 0.95,
} as const;

/** Strain of one muscle group: value 0..100 at game-minute `atMin` (decays with time). */
export interface MuscleStrain {
  value: number;
  atMin: number;
}

/**
 * Exercise state, saved with the run (plain JSON, like books/vhs):
 * per-muscle strain + the fraction of the current set done per
 * exercise (kept when a set is interrupted, like a book's pages).
 */
export interface ExerciseState {
  strain: Partial<Record<MuscleGroup, MuscleStrain>>;
  progress: Partial<Record<ExerciseId, number>>;
}

export function freshExerciseState(): ExerciseState {
  return { strain: {}, progress: {} };
}

/** Current strain of a muscle group, decayed to `nowMin` (0 when never strained). */
export function strainAt(state: ExerciseState, muscle: MuscleGroup, nowMin: number): number {
  const s = state.strain[muscle];
  if (!s) return 0;
  const decayed = s.value - (EXERCISE.strainDecayPerHour * Math.max(0, nowMin - s.atMin)) / 60;
  return Math.max(0, Math.min(100, decayed));
}

/** True when the muscle is sore right now (strain at/above the sore line). */
export function isSore(state: ExerciseState, muscle: MuscleGroup, nowMin: number): boolean {
  return strainAt(state, muscle, nowMin) >= EXERCISE.soreAt;
}

/**
 * Apply one finished set's strain to its muscle group (mutates the
 * state, like gainXp mutates skills). Returns whether this set made
 * the muscle sore (it was fine before, sore now).
 */
export function addSetStrain(
  state: ExerciseState,
  muscle: MuscleGroup,
  nowMin: number,
): { becameSore: boolean } {
  const before = strainAt(state, muscle, nowMin);
  const after = Math.min(100, before + EXERCISE.strainPerSet);
  state.strain[muscle] = { value: after, atMin: nowMin };
  return { becameSore: before < EXERCISE.soreAt && after >= EXERCISE.soreAt };
}

/** XP for finishing one set of this exercise (halved while its muscle is sore). */
export function exerciseXpFor(id: ExerciseId, state: ExerciseState, nowMin: number): number {
  const def = EXERCISES[id];
  const base = EXERCISE.repsPerSet * EXERCISE.xpPerRep;
  if (isSore(state, def.muscle, nowMin)) return Math.max(1, Math.floor(base * EXERCISE.soreXpMult));
  return base;
}

/** Can a new set of this exercise start? Blocked only by its own muscle's strain. */
export function canStartSet(
  state: ExerciseState,
  id: ExerciseId,
  nowMin: number,
): { ok: boolean; reason?: string } {
  const def = EXERCISES[id];
  if (strainAt(state, def.muscle, nowMin) >= EXERCISE.blockAt) {
    return { ok: false, reason: `${MUSCLE_NAME[def.muscle]} đã quá căng — nghỉ ngơi vài giờ đã` };
  }
  return { ok: true };
}

/**
 * Effective skill levels lost to soreness (Zomboid: strained muscles
 * work worse — Strength hits / carry suffer when arms or legs are
 * sore, Fitness endurance suffers when core / whole body is sore).
 * Cap: at most 2 levels lost per skill.
 */
export function soreSkillPenalty(
  state: ExerciseState,
  nowMin: number,
): { strength: number; fitness: number } {
  let strength = 0;
  let fitness = 0;
  if (isSore(state, 'arms', nowMin)) strength += 1;
  if (isSore(state, 'legs', nowMin)) strength += 1;
  if (isSore(state, 'core', nowMin)) fitness += 1;
  if (isSore(state, 'full', nowMin)) fitness += 1;
  return { strength: Math.min(2, strength), fitness: Math.min(2, fitness) };
}

/** Skill level after the soreness penalty (never below 0). */
export function effectiveSkillLevel(
  level: number,
  skill: 'strength' | 'fitness',
  state: ExerciseState,
  nowMin: number,
): number {
  const p = soreSkillPenalty(state, nowMin);
  return Math.max(0, level - (skill === 'strength' ? p.strength : p.fitness));
}

/** Movement-speed multiplier while any muscle is sore (1 = no soreness). */
export function soreSpeedMult(state: ExerciseState, nowMin: number): number {
  for (const m of ['arms', 'legs', 'core', 'full'] as MuscleGroup[]) {
    if (isSore(state, m, nowMin)) return EXERCISE.soreSpeedMult;
  }
  return 1;
}

/** Real seconds for a set, resuming from `doneFrac` (0 = fresh set). */
export function setSeconds(doneFrac: number): { total: number; left: number } {
  const total = EXERCISE.repsPerSet * EXERCISE.secPerRep;
  const frac = Math.max(0, Math.min(1, doneFrac));
  return { total, left: total * (1 - frac) };
}

// --- starting conditions -------------------------------------------------------
// (Zomboid blocks exercise in combat / while exhausted or badly hurt.
// The scene computes the five facts and passes them in — the module
// stays pure and testable.)

export interface ExerciseContext {
  /** fatigue (Mệt) 0..100, 100 = fully rested */
  fatigue: number;
  /** driving a car or riding a bike */
  driving: boolean;
  /** standing in water (lake / flooded street) */
  inWater: boolean;
  /** unsplinted fracture, a bleeding wound, or pain >= 50 */
  severelyWounded: boolean;
  /** a zombie is chasing within 20m */
  chased: boolean;
}

/** Can the player start exercising at all? (Per-exercise strain is checked separately.) */
export function canExercise(ctx: ExerciseContext): { ok: boolean; reason?: string } {
  if (ctx.driving) return { ok: false, reason: 'Đang lái xe — xuống xe rồi tập' };
  if (ctx.inWater) return { ok: false, reason: 'Đang đứng trong nước — lên bờ rồi tập' };
  if (ctx.chased) return { ok: false, reason: 'Zombie đang đuổi — chạy thoát đã rồi tập' };
  if (ctx.severelyWounded) return { ok: false, reason: 'Đang bị thương nặng — chữa lành đã rồi tập' };
  if (ctx.fatigue < EXERCISE.minFatigueToStart) {
    return { ok: false, reason: `Kiệt sức rồi (mệt ${Math.round(ctx.fatigue)}/100) — ngủ / nghỉ đã rồi tập` };
  }
  return { ok: true };
}

// --- save ------------------------------------------------------------------------

/** JSON shape of the exercise state in the save file (RunSave.exercise). */
export interface ExerciseSave {
  strain: Partial<Record<MuscleGroup, MuscleStrain>>;
  progress: Partial<Record<ExerciseId, number>>;
}

/** Sanitize a loaded save blob into a valid state (old saves have no field → fresh). */
export function exerciseFromSave(v: unknown): ExerciseState {
  const out = freshExerciseState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { strain?: unknown; progress?: unknown };
  if (o.strain && typeof o.strain === 'object') {
    for (const [k, s] of Object.entries(o.strain as Record<string, unknown>)) {
      if (k !== 'arms' && k !== 'legs' && k !== 'core' && k !== 'full') continue;
      if (!s || typeof s !== 'object') continue;
      const sv = (s as { value?: unknown; atMin?: unknown }).value;
      const at = (s as { value?: unknown; atMin?: unknown }).atMin;
      if (typeof sv === 'number' && Number.isFinite(sv) && typeof at === 'number' && Number.isFinite(at)) {
        out.strain[k as MuscleGroup] = { value: Math.max(0, Math.min(100, sv)), atMin: Math.max(0, at) };
      }
    }
  }
  if (o.progress && typeof o.progress === 'object') {
    for (const [k, p] of Object.entries(o.progress as Record<string, unknown>)) {
      if (k !== 'pushups' && k !== 'situps' && k !== 'burpees' && k !== 'squats') continue;
      if (typeof p === 'number' && Number.isFinite(p) && p > 0 && p < 1) {
        out.progress[k as ExerciseId] = p;
      }
    }
  }
  return out;
}
