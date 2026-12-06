// GĐ26 (2/2) — Hệ thống Moodles (biểu tượng trạng thái kiểu Project Zomboid)
// & dữ liệu Hotbar nhanh. Pure TypeScript (no Phaser).

export type MoodleId =
  | 'hungry'
  | 'thirsty'
  | 'tired'
  | 'panic'
  | 'pain'
  | 'bleeding'
  | 'wet'
  | 'cold'
  | 'hot'
  | 'heavy'
  | 'bored'
  | 'unhappy';

export interface MoodleBadge {
  id: MoodleId;
  icon: string;
  label: string;
  severity: 1 | 2 | 3;
  bgColor: number;
  borderColor: number;
}

export interface MoodleInput {
  hunger: number; // 0..100 (low = hungry)
  thirst: number; // 0..100 (low = thirsty)
  fatigue: number; // 0..100 (low = tired in this codebase: SURVIVAL.fatigue drains to 0)
  panic: number; // 0..100
  pain: number; // 0..100
  bleeding: boolean;
  wetness: number; // 0..100
  bodyTemp: number; // C (normal 37)
  loadRatio: number; // weight / capacity
  /** GĐ54: Boredom 0..100 (optional — absent = no boredom badge) */
  boredom?: number;
  /** GĐ54: Unhappiness 0..100 (optional — absent = no unhappy badge) */
  unhappiness?: number;
}

export const MOODLE_MAX_SHOWN = 6;

function severityColors(sev: 1 | 2 | 3): { bgColor: number; borderColor: number } {
  if (sev === 3) return { bgColor: 0x7c1d1d, borderColor: 0xff5a4a };
  if (sev === 2) return { bgColor: 0x7a4418, borderColor: 0xf0a040 };
  return { bgColor: 0x5c5420, borderColor: 0xd8c858 };
}

/**
 * Evaluates active Project Zomboid-style Moodles sorted by severity (worst first).
 * Empty array when the survivor is completely healthy & comfortable.
 */
export function computeMoodles(inp: MoodleInput): MoodleBadge[] {
  const out: MoodleBadge[] = [];
  const push = (id: MoodleId, icon: string, label: string, sev: 1 | 2 | 3): void => {
    const c = severityColors(sev);
    out.push({ id, icon, label, severity: sev, ...c });
  };

  if (inp.bleeding) push('bleeding', '🩸', 'Chảy máu', 3);

  if (inp.hunger < 15) push('hungry', '🍖', 'Đói lả', 3);
  else if (inp.hunger < 30) push('hungry', '🍖', 'Rất đói', 2);
  else if (inp.hunger < 45) push('hungry', '🍖', 'Hơi đói', 1);

  if (inp.thirst < 15) push('thirsty', '💧', 'Khát khô', 3);
  else if (inp.thirst < 30) push('thirsty', '💧', 'Rất khát', 2);
  else if (inp.thirst < 45) push('thirsty', '💧', 'Hơi khát', 1);

  if (inp.fatigue < 15) push('tired', '💤', 'Kiệt sức', 3);
  else if (inp.fatigue < 30) push('tired', '💤', 'Buồn ngủ', 2);
  else if (inp.fatigue < 45) push('tired', '💤', 'Mệt', 1);

  if (inp.panic >= 70) push('panic', '!', 'Hoảng loạn', 3);
  else if (inp.panic >= 40) push('panic', '!', 'Hoảng sợ', 2);
  else if (inp.panic >= 20) push('panic', '!', 'Lo lắng', 1);

  if (inp.pain >= 60) push('pain', '✚', 'Đau dữ dội', 3);
  else if (inp.pain >= 25) push('pain', '✚', 'Đau nhức', 2);

  if (inp.wetness >= 75) push('wet', '☂', 'Ướt sũng', 2);
  else if (inp.wetness >= 40) push('wet', '☂', 'Ẩm ướt', 1);

  if (inp.bodyTemp <= 35.4) push('cold', '❄', 'Hạ thân nhiệt', 3);
  else if (inp.bodyTemp <= 36.2) push('cold', '❄', 'Lạnh', 1);
  else if (inp.bodyTemp >= 38.6) push('hot', '☀', 'Say nắng', 3);
  else if (inp.bodyTemp >= 37.9) push('hot', '☀', 'Nóng', 1);

  if (inp.loadRatio >= 0.95) push('heavy', '⚖', 'Quá tải', 3);
  else if (inp.loadRatio >= 0.8) push('heavy', '⚖', 'Nặng nề', 1);

  // GĐ54: Boredom & Unhappiness (thresholds + labels from boredomLevel /
  // unhappinessLevel below; B42's 4th boredom rung (Extremely Bored 90)
  // folds into severity 3, and its 4th unhappiness rung (Hopeless 80)
  // also shows as severity 3 — the badge type only has 1..3).
  if (inp.boredom !== undefined) {
    const bl = boredomLevel(inp.boredom);
    if (bl === 1) push('bored', '🥱', 'Hơi chán', 1);
    else if (bl === 2) push('bored', '🥱', 'Buồn chán', 2);
    else if (bl === 3) push('bored', '🥱', 'Chán ngán', 3);
  }
  if (inp.unhappiness !== undefined) {
    const ul = unhappinessLevel(inp.unhappiness);
    if (ul === 1) push('unhappy', '😞', 'Buồn', 1);
    else if (ul === 2) push('unhappy', '😞', 'Buồn bã', 2);
    else if (ul === 3) push('unhappy', '😞', 'Buồn rầu', 3);
    else if (ul === 4) push('unhappy', '😞', 'Tuyệt vọng', 3);
  }

  out.sort((a, b) => b.severity - a.severity);
  return out.slice(0, MOODLE_MAX_SHOWN);
}

// --- GĐ54: Boredom & Unhappiness (Zomboid B42 mental moodles) -----------
// AUDIT (GĐ54): GĐ26 shipped 10 moodles — hungry, thirsty, tired, panic,
// pain, bleeding, wet, cold, hot, heavy. Zomboid B42's mental set also
// has Bored, Unhappy, Stressed and Uncomfortable; this phase adds the
// first two. Stressed and Uncomfortable are STILL MISSING (future work:
// stress from combat/blood, discomfort from heavy/wet clothing).
//
// Sources (checked 2026-12-07): projectzom.com/mood.html (B42.22) and
// pzfans.com (B42.20.4/42.21):
// - Boredom levels: Getting Bored 25 / Bored 50 / Very Bored 75 /
//   Extremely Bored 90. NO direct penalty — it pushes unhappiness up,
//   faster from level 2. Rises during long dull stretches (esp. idle
//   indoors); lowered by entertainment books, TV/VHS, radio, time
//   outdoors, varied work.
// - Unhappiness levels: Sad 20 / Weepy 45 / Miserable 60 / Hopeless 80.
//   Effect: timed actions (reading, crafting, changing gear...) take
//   longer: 1.25x / 1.5x / 1.75x / 2x (= 1 + level/4). Combat swings
//   are NOT slowed. Raises: boredom/stress at level 2+, bad food,
//   smoker withdrawal (no Smoker trait in this game — skipped).
//   Lowers: books/comics, good food, alcohol (no alcohol items in this
//   game — skipped), antidepressants (none — skipped), washing off
//   dirt/blood (no hygiene system — skipped), petting animals (none).
// - Deliberately NOT implemented: an XP penalty or a healing penalty
//   for either moodle. B42 gives neither (a common myth); the only
//   mechanical effects are the boredom→unhappiness feed and the
//   timed-action slowdown, both implemented below.

/** Stateful mood: two 0..100 meters evolving over game-minutes. */
export interface MoodState {
  boredom: number;
  unhappiness: number;
}

export function freshMoodState(): MoodState {
  return { boredom: 0, unhappiness: 0 };
}

function clampMood(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

export const MOOD = {
  // Boredom drift per game-minute (a game day is 1440 min; ~100 min
  // idle indoors to reach level 1 — dull, but visible inside one
  // session without waiting half a day).
  boredomIdleIndoorsPerMin: 0.3,
  boredomIdleOutdoorsPerMin: 0.15,
  /** Walking/running/driving around outdoors relieves a little. */
  boredomMovingReliefPerMin: 0.05,
  /** A radio left on halves the boredom rise (B42: radio = entertainment). */
  radioRiseMult: 0.5,
  /** Unhappiness per game-minute per boredom level above 1
   * (level 2: +0.08, level 3: +0.16 — B42: "faster from level 2"). */
  boredomFeedPerMin: 0.08,
  /** Severe pain (>= 60) is a stressful situation: it pushes
   * unhappiness up too (approximation — B42 lists "stressful
   * situations" as a cause without a published figure). */
  painFeedPerMin: 0.05,
  /** Slow recovery when the causes are gone (boredom level 0 and pain low). */
  unhappinessDecayPerMin: 0.05,
  /** Eating rotten food (B42: bad food). */
  rottenFoodUnhappiness: 15,
  /** Eating a poisonous mushroom (bad, but not "rotten food"). */
  badFoodUnhappiness: 5,
  /** Eating a cooked meal (B42: good food cheers you up). */
  cookedFoodRelief: 10,
  /** Finishing a book / TV show / VHS tape (B42 entertainment). */
  entertainmentBoredomRelief: 25,
  entertainmentUnhappinessRelief: 15,
  /** Finishing an exercise set (B42: exercise alleviates boredom). */
  exerciseBoredomRelief: 15,
  exerciseUnhappinessRelief: 5,
  /** Any other finished timed action (B42: varied work). */
  workBoredomRelief: 5,
} as const;

/** Boredom level 0..3 (B42 thresholds 25/50/75; its 4th rung at 90
 * folds into level 3 — see the badge comment above). */
export function boredomLevel(v: number): 0 | 1 | 2 | 3 {
  if (v >= 75) return 3;
  if (v >= 50) return 2;
  if (v >= 25) return 1;
  return 0;
}

/** Unhappiness level 0..4 (B42 thresholds 20/45/60/80). */
export function unhappinessLevel(v: number): 0 | 1 | 2 | 3 | 4 {
  if (v >= 80) return 4;
  if (v >= 60) return 3;
  if (v >= 45) return 2;
  if (v >= 20) return 1;
  return 0;
}

/** Timed-action duration multiplier (B42: 1 + level/4 → 1.25x .. 2x). */
export function unhappyTimedMult(level: number): number {
  return 1 + Math.max(0, Math.min(4, level)) / 4;
}

export interface MoodTickInput {
  moving: boolean;
  indoors: boolean;
  radioOn: boolean;
  /** 0..100 (medical pain) */
  pain: number;
}

/**
 * Advance the mood by `gmin` game-minutes. Moving outdoors relieves
 * boredom a little; standing around (esp. indoors) builds it; a radio
 * left on halves the rise. Boredom at level 2+ feeds unhappiness, and
 * severe pain does too; unhappiness slowly recovers once the causes
 * are gone. Returns a NEW state (the scene assigns it).
 */
export function tickMood(state: MoodState, inp: MoodTickInput, gmin: number): MoodState {
  if (gmin <= 0) return state;
  let boredom = state.boredom;
  let unhappiness = state.unhappiness;
  if (inp.moving) {
    boredom -= MOOD.boredomMovingReliefPerMin * gmin;
  } else {
    let rise = (inp.indoors ? MOOD.boredomIdleIndoorsPerMin : MOOD.boredomIdleOutdoorsPerMin) * gmin;
    if (inp.radioOn) rise *= MOOD.radioRiseMult;
    boredom += rise;
  }
  boredom = clampMood(boredom);
  const bl = boredomLevel(boredom);
  if (bl >= 2) unhappiness += MOOD.boredomFeedPerMin * (bl - 1) * gmin;
  if (inp.pain >= 60) unhappiness += MOOD.painFeedPerMin * gmin;
  if (bl === 0 && inp.pain < 25) unhappiness -= MOOD.unhappinessDecayPerMin * gmin;
  unhappiness = clampMood(unhappiness);
  return { boredom, unhappiness };
}

/** What kind of stimulation a finished timed action was. */
export type StimulusKind = 'read' | 'watch' | 'watchVhs' | 'exercise' | 'work';

/** Map a timed-action kind to its stimulation class (unknown kinds are
 * plain work — doing something beats doing nothing). */
export function stimulusForTimedKind(kind: string): StimulusKind {
  if (kind === 'read' || kind === 'watch' || kind === 'watchVhs') return kind;
  if (kind === 'exercise') return 'exercise';
  return 'work';
}

/**
 * Apply the relief from finishing a timed action. Entertainment
 * (book / TV show / VHS tape) relieves both meters the most,
 * exercise next, other work a little (B42: entertainment, varied work).
 */
export function noteStimulus(state: MoodState, kind: StimulusKind): MoodState {
  let boredom = state.boredom;
  let unhappiness = state.unhappiness;
  if (kind === 'read' || kind === 'watch' || kind === 'watchVhs') {
    boredom -= MOOD.entertainmentBoredomRelief;
    unhappiness -= MOOD.entertainmentUnhappinessRelief;
  } else if (kind === 'exercise') {
    boredom -= MOOD.exerciseBoredomRelief;
    unhappiness -= MOOD.exerciseUnhappinessRelief;
  } else {
    boredom -= MOOD.workBoredomRelief;
  }
  return { boredom: clampMood(boredom), unhappiness: clampMood(unhappiness) };
}

/**
 * Apply the mood effect of eating something. Rotten food raises
 * unhappiness (B42: bad food); a poisonous mushroom raises it a
 * little; a cooked meal lowers it (B42: good food). Plain fresh food
 * is neutral. `cooked` only counts when the meal actually restored
 * hunger (rotten cooked food restores 0 — it is still bad food).
 */
export function noteEaten(
  state: MoodState,
  food: { rotten: boolean; poisoned: boolean; cooked: boolean },
): MoodState {
  let unhappiness = state.unhappiness;
  if (food.rotten) unhappiness += MOOD.rottenFoodUnhappiness;
  else if (food.poisoned) unhappiness += MOOD.badFoodUnhappiness;
  if (food.cooked) unhappiness -= MOOD.cookedFoodRelief;
  return { ...state, unhappiness: clampMood(unhappiness) };
}

// --- save ------------------------------------------------------------------------

/** JSON shape of the mood state in the save file (RunSave.mood). */
export interface MoodSave {
  boredom: number;
  unhappiness: number;
}

/** Sanitize a loaded save blob into a valid state (old saves have no field → fresh). */
export function moodFromSave(v: unknown): MoodState {
  const out = freshMoodState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { boredom?: unknown; unhappiness?: unknown };
  if (typeof o.boredom === 'number' && Number.isFinite(o.boredom)) {
    out.boredom = Math.max(0, Math.min(100, o.boredom));
  }
  if (typeof o.unhappiness === 'number' && Number.isFinite(o.unhappiness)) {
    out.unhappiness = Math.max(0, Math.min(100, o.unhappiness));
  }
  return out;
}
