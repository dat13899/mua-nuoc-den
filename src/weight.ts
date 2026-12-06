// GĐ51 — Cân nặng (Project Zomboid, faithfully).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Weight is tracked in kilograms: Zomboid starts a survivor at
//   80 kg and clamps weight to 35–140 kg (the same clamp the
//   Underweight / Obese traits push against at character creation).
// - Zomboid tracks CALORIES: the body burns roughly 2.000 kcal a day
//   at rest and more when active; food restores calories per item and
//   a sustained surplus / deficit moves weight slowly — weeks of
//   over- or under-eating, not a single meal. This module uses the
//   real-physiology conversion 1 kg of body mass ≈ 7.700 kcal, which
//   lands in the same slow range: eating nothing for a day is about
//   −0,29 kg, and a 1.200 kcal/day deficit takes ~6 days per kilo.
// - The calorie books are kept in HUNGER points (the game's own food
//   currency): 1 hunger point ≈ 15 kcal. That scale is chosen so the
//   game's own economy lines up with the daily need — hunger drains
//   100 points in ~14 game-hours, i.e. ~143 hunger/day to stay fed,
//   which is ~2.150 kcal/day against the 2.200 kcal need. A 35-hunger
//   cooked meal is ~525 kcal: a realistic dinner.
// - Weight bands (Zomboid has the same idea — very light or very
//   heavy survivors lose Fitness, and the extremes lose Strength):
//   under 60 kg = Thiếu cân, 60–100 kg = Bình thường, over 100 kg =
//   Thừa cân. Underweight costs 1 effective level of Strength and
//   Fitness and heals 25% slower (a starved body mends slowly);
//   overweight costs 1 effective level of Fitness, 10% movement
//   speed, and 25% more fatigue while running (carrying the extra
//   kilos is work). The 60–100 kg band is penalty-free.
// - Weight is settled ONCE PER GAME-DAY (at midnight, in tickClock),
//   never per frame — like erosion stages, it is a slow clock.
// - Eating counts the calories of the item EATEN (its hunger value
//   after freshness / cooking), not the hunger actually restored:
//   hunger caps at 100, but Zomboid lets you eat past full — that is
//   exactly how weight is gained. Rotten food restores 0 hunger, so
//   it also adds 0 kcal; drinks restore 0 hunger, so 0 kcal.

/** Tuning (see the module header for the grounding). */
export const WEIGHT = {
  /** starting weight in kg (Zomboid default) */
  startKg: 80,
  /** hard clamp, kg (Zomboid: 35–140) */
  minKg: 35,
  maxKg: 140,
  /** kcal per hunger point of food eaten */
  kcalPerHunger: 15,
  /** kcal the body needs per game-day (active survivor) */
  dailyKcal: 2200,
  /** kcal per kilogram of body mass (real physiology) */
  kcalPerKg: 7700,
  /** safety cap on one day's weight change, kg/day */
  maxChangePerDay: 1,
  /** underweight below this weight (kg) */
  underBelow: 60,
  /** overweight above this weight (kg) */
  overAbove: 100,
  /** effective Strength / Fitness levels lost while underweight */
  underSkillPenalty: 1,
  /** effective Fitness levels lost while overweight */
  overFitnessPenalty: 1,
  /** HP-regen multiplier while underweight (heals slower) */
  underHealMult: 0.75,
  /** movement-speed multiplier while overweight */
  overSpeedMult: 0.9,
  /** running-fatigue multiplier while overweight (tires faster) */
  overFatigueDrainMult: 1.25,
} as const;

/** Weight band for display + penalties. */
export type WeightBand = 'under' | 'normal' | 'over';

export function weightBand(kg: number): WeightBand {
  if (kg < WEIGHT.underBelow) return 'under';
  if (kg > WEIGHT.overAbove) return 'over';
  return 'normal';
}

/** Vietnamese band name for the Health panel. */
export const WEIGHT_BAND_NAME: Record<WeightBand, string> = {
  under: 'Thiếu cân',
  normal: 'Bình thường',
  over: 'Thừa cân',
};

/**
 * Effective skill levels lost to weight (Zomboid: a starved or very
 * heavy body works worse). Flat −1 per skill at the band edge —
 * Zomboid's own bands work the same way.
 */
export function weightSkillPenalty(kg: number): { strength: number; fitness: number } {
  const band = weightBand(kg);
  if (band === 'under') return { strength: WEIGHT.underSkillPenalty, fitness: WEIGHT.underSkillPenalty };
  if (band === 'over') return { strength: 0, fitness: WEIGHT.overFitnessPenalty };
  return { strength: 0, fitness: 0 };
}

/** Skill level after the weight penalty (never below 0). Composes with
 * the exercise soreness penalty: the scene wraps effectiveSkillLevel()
 * (GĐ47) in this call, so both penalties stack. */
export function effectiveLevelWithWeight(
  level: number,
  skill: 'strength' | 'fitness',
  kg: number,
): number {
  const p = weightSkillPenalty(kg);
  return Math.max(0, level - (skill === 'strength' ? p.strength : p.fitness));
}

/** Movement-speed multiplier (1 = no penalty). */
export function weightSpeedMult(kg: number): number {
  return weightBand(kg) === 'over' ? WEIGHT.overSpeedMult : 1;
}

/** Running-fatigue multiplier (1 = no penalty). */
export function weightFatigueDrainMult(kg: number): number {
  return weightBand(kg) === 'over' ? WEIGHT.overFatigueDrainMult : 1;
}

/** HP-regen / wound-healing multiplier (1 = no penalty). */
export function weightHealMult(kg: number): number {
  return weightBand(kg) === 'under' ? WEIGHT.underHealMult : 1;
}

/** One-line Health-panel text, e.g. "Cân nặng: 57,2 kg — Thiếu cân
 * (Sức mạnh −1, Thể lực −1, hồi máu chậm)". */
export function weightLine(kg: number): string {
  const band = weightBand(kg);
  const kgText = kg.toFixed(1).replace('.', ',');
  if (band === 'under') {
    return `Cân nặng: ${kgText} kg — Thiếu cân (Sức mạnh −1, Thể lực −1, hồi máu chậm)`;
  }
  if (band === 'over') {
    return `Cân nặng: ${kgText} kg — Thừa cân (Thể lực −1, chạy chậm 10%, mệt nhanh)`;
  }
  return `Cân nặng: ${kgText} kg — Bình thường`;
}

// --- daily accounting ----------------------------------------------------------

/**
 * Weight state, saved with the run (plain JSON, like books/vhs):
 * current kilos, the calories eaten on the current game-day, and the
 * last day the weight was settled (so sleeping through days still
 * counts the missed meals as deficits).
 */
export interface WeightState {
  kg: number;
  kcalToday: number;
  lastDay: number;
}

export function freshWeightState(startKg: number = WEIGHT.startKg): WeightState {
  // GĐ59: weight traits override the start (Underweight 55 /
  // Overweight 105 / Obese 110 kg — startingWeightKg in skills.ts);
  // the clamp keeps any caller honest, as always.
  return { kg: Math.max(WEIGHT.minKg, Math.min(WEIGHT.maxKg, startKg)), kcalToday: 0, lastDay: 1 };
}

/** Record food eaten: adds its calories to today's tally. */
export function addKcal(state: WeightState, kcal: number): WeightState {
  if (!(kcal > 0) || !Number.isFinite(kcal)) return state;
  return { ...state, kcalToday: state.kcalToday + kcal };
}

/**
 * Settle the weight for every game-day crossed from `lastDay` to
 * `day` (usually one midnight). The first crossed day uses the
 * calories actually eaten; later crossed days (slept through) count
 * as 0 kcal eaten — a deficit each. Daily change is
 * (eaten − need) / 7.700 kg, clamped to ±1 kg/day, and the total is
 * clamped to 35–140 kg. Returns a NEW state (the scene assigns it).
 */
export function tickDay(state: WeightState, day: number): WeightState {
  if (day <= state.lastDay) return state;
  let kg = state.kg;
  for (let d = state.lastDay + 1; d <= day; d++) {
    const eaten = d === state.lastDay + 1 ? state.kcalToday : 0;
    const delta = (eaten - WEIGHT.dailyKcal) / WEIGHT.kcalPerKg;
    kg += Math.max(-WEIGHT.maxChangePerDay, Math.min(WEIGHT.maxChangePerDay, delta));
    kg = Math.max(WEIGHT.minKg, Math.min(WEIGHT.maxKg, kg));
  }
  return { kg, kcalToday: 0, lastDay: day };
}

// --- save ------------------------------------------------------------------------

/** JSON shape of the weight state in the save file (RunSave.weight). */
export interface WeightSave {
  kg: number;
  kcalToday: number;
  lastDay: number;
}

/** Sanitize a loaded save blob into a valid state (old saves have no field → fresh). */
export function weightFromSave(v: unknown): WeightState {
  const out = freshWeightState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { kg?: unknown; kcalToday?: unknown; lastDay?: unknown };
  if (typeof o.kg === 'number' && Number.isFinite(o.kg)) {
    out.kg = Math.max(WEIGHT.minKg, Math.min(WEIGHT.maxKg, o.kg));
  }
  if (typeof o.kcalToday === 'number' && Number.isFinite(o.kcalToday) && o.kcalToday > 0) {
    out.kcalToday = o.kcalToday;
  }
  if (typeof o.lastDay === 'number' && Number.isFinite(o.lastDay) && o.lastDay >= 1) {
    out.lastDay = Math.floor(o.lastDay);
  }
  return out;
}
