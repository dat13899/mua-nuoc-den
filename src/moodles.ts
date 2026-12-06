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
  | 'unhappy'
  | 'stressed'
  | 'uncomfortable';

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
  /** GĐ55: Stress 0..100 (optional — absent = no stressed badge) */
  stress?: number;
  /** GĐ55: Discomfort 0..100 (optional — absent = no uncomfortable badge) */
  discomfort?: number;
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
  // GĐ55: Stress & Discomfort (thresholds + labels from stressLevel /
  // discomfortLevel below; each has 4 B42 rungs, the 4th shows as
  // severity 3 — the badge type only has 1..3, same as GĐ54's unhappy).
  if (inp.stress !== undefined) {
    const sl = stressLevel(inp.stress);
    if (sl === 1) push('stressed', '😰', 'Hơi căng thẳng', 1);
    else if (sl === 2) push('stressed', '😰', 'Bồn chồn', 2);
    else if (sl === 3) push('stressed', '😰', 'Căng thẳng', 3);
    else if (sl === 4) push('stressed', '😰', 'Sắp sụp đổ', 3);
  }
  if (inp.discomfort !== undefined) {
    const dl = discomfortLevel(inp.discomfort);
    if (dl === 1) push('uncomfortable', '😖', 'Hơi khó chịu', 1);
    else if (dl === 2) push('uncomfortable', '😖', 'Khó chịu', 2);
    else if (dl === 3) push('uncomfortable', '😖', 'Rất khó chịu', 3);
    else if (dl === 4) push('uncomfortable', '😖', 'Cực kỳ khó chịu', 3);
  }

  out.sort((a, b) => b.severity - a.severity);
  return out.slice(0, MOODLE_MAX_SHOWN);
}

// --- GĐ54: Boredom & Unhappiness (Zomboid B42 mental moodles) -----------
// AUDIT (GĐ54, updated GĐ55): GĐ26 shipped 10 moodles — hungry, thirsty,
// tired, panic, pain, bleeding, wet, cold, hot, heavy. Zomboid B42's
// mental set also has Bored, Unhappy, Stressed and Uncomfortable; GĐ54
// added the first two, GĐ55 adds the last two below — the B42 mental
// set is now COMPLETE (14 moodles total).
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
//   game — skipped), antidepressants (GĐ63 added them — slow drain
//   after a ~2h delay, see meds.ts), washing off dirt/blood (GĐ60
//   added blood washing: −2 unhappiness per wash), petting animals
//   (none).
// - Deliberately NOT implemented: an XP penalty or a healing penalty
//   for either moodle. B42 gives neither (a common myth); the only
//   mechanical effects are the boredom→unhappiness feed and the
//   timed-action slowdown, both implemented below.
//
// --- GĐ55: Stress & Discomfort (the last two B42 mental moodles) ---------
// Sources (checked 2026-12-07): projectzom.com/mood.html (B42.22),
// pzfans.com B42.20.4 "What Causes Discomfort" + "Moodles Guide
// (Build 42.19)", help.freakhosting.com "Stress and Panic":
// - Stress levels: Tense 25 / Agitated 50 / Stressed Out 75 /
//   At Breaking Point 90. Effects (one source, projectzom): from
//   Agitated up, ~10% less melee damage per level and worse gun
//   accuracy; chronic stress pushes unhappiness up from level 2
//   (same feed as boredom). Causes: zombies nearby / hammering on
//   doors and windows, the Sick moodle, discomfort, night terrors,
//   fear of the Knox infection, nicotine withdrawal (no Smoker trait
//   in this game — skipped), blood on a Hemophobic (GĐ60 added the
//   blood-covered state + the stress feed). Cures: fix the cause, read,
//   rest somewhere safe (the safe-decay below), cigarettes (skipped),
//   alcohol briefly (no alcohol items — skipped), petting animals
//   (none in this game — skipped).
// - Discomfort levels: A Little Uncomfortable 20 / Uncomfortable 40 /
//   Very Uncomfortable 60 / Extremely Uncomfortable 80. NO stated
//   direct penalty — it pushes stress and unhappiness (stronger at
//   each level, no published figures; the feeds below use the same
//   0.08/min-per-level-over-1 rate as the boredom feed). Causes:
//   bulky armor and masks (no DiscomfortModifier clothing items in
//   this game — skipped), wet clothes, being too hot or cold, a bad
//   sleeping surface (no bed-quality tracking — skipped), dragging a
//   corpse (no corpse-dragging — skipped), being overloaded (carried
//   load and vehicle overload — carried load is implemented below).
//   Cures: dry off, fix temperature, drop weight — all implemented
//   as the decay below (discomfort is condition-driven, so it clears
//   fast once the cause is gone).

/** Stateful mood: four 0..100 meters evolving over game-minutes
 * (GĐ54: boredom + unhappiness; GĐ55: stress + discomfort). */
export interface MoodState {
  boredom: number;
  unhappiness: number;
  /** GĐ55: stress 0..100 */
  stress: number;
  /** GĐ55: discomfort 0..100 */
  discomfort: number;
}

export function freshMoodState(): MoodState {
  return { boredom: 0, unhappiness: 0, stress: 0, discomfort: 0 };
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
  /** GĐ55: entertainment also calms stress (B42: reading lowers
   * stress) — the same finished book / TV show / VHS tape. */
  entertainmentStressRelief: 10,
  /** Finishing an exercise set (B42: exercise alleviates boredom). */
  exerciseBoredomRelief: 15,
  exerciseUnhappinessRelief: 5,
  /** GĐ60: washing blood off the body (B42: a body wash removes 2
   * Unhappiness per dirty/bloody body part cleaned — one body meter
   * here, so a flat −2 on a wash that actually removed blood). */
  washBloodUnhappinessRelief: 2,
  /** GĐ62: finishing a newspaper / magazine (a short press read —
   * less than a book's entertainment relief; no published figure,
   * self-chosen — see press.ts). */
  pressBoredomRelief: 10,
  pressUnhappinessRelief: 5,
  pressStressRelief: 5,
  /** Any other finished timed action (B42: varied work). */
  workBoredomRelief: 5,
  // --- GĐ55: Stress drift per game-minute -------------------------------
  /** A zombie chasing you within 10m (same range as the panic tick):
   * ~31 game-minutes of continuous chase to reach Tense. Stress is
   * the slow-burning danger meter — panic (8/sec) is the acute one. */
  stressChasePerMin: 0.8,
  /** The Knox infection (B42: fear of infection — the classic reason
   * for being "stressed for no reason"). Never goes away on its own. */
  stressKnoxPerMin: 0.3,
  /** An infected wound (infection >= 50 — the closest in-game
   * equivalent of B42's Sick moodle, listed as a stress cause). */
  stressWoundInfectedPerMin: 0.2,
  /** An open bleeding wound is a stressful situation (approximation —
   * B42 lists "stressful situations" as a cause without a figure,
   * same justification as GĐ54's pain feed into unhappiness). */
  stressBleedingPerMin: 0.2,
  /** Discomfort at level 2+ feeds stress (B42: discomfort is listed
   * as a stress cause; rate mirrors the boredom feed). */
  discomfortStressFeedPerMin: 0.1,
  /** Stress fades when the causes are gone (B42: rest somewhere safe). */
  stressDecayPerMin: 0.3,
  // --- GĐ55: Discomfort drift per game-minute ---------------------------
  /** Wet clothes: soaked (>= 75) builds fast, damp (>= 40) slower. */
  discomfortWetSoakedPerMin: 0.5,
  discomfortWetDampPerMin: 0.25,
  /** Out of the comfort band (same bands as the cold/hot moodles):
   * severe (<= 35.4C or >= 38.6C) builds faster than mild. */
  discomfortTempSeverePerMin: 0.5,
  discomfortTempMildPerMin: 0.3,
  /** Carrying too much (>= 0.95 overloaded, >= 0.8 heavy — same bands
   * as the heavy moodle). */
  discomfortOverloadPerMin: 0.3,
  discomfortHeavyPerMin: 0.15,
  /** Discomfort is condition-driven: it clears fast once you dry off,
   * warm up / cool down, or drop the weight. */
  discomfortDecayPerMin: 0.5,
  /** Discomfort at level 2+ feeds unhappiness (B42: "raises Unhappy
   * over time" — same rate as the boredom feed, no published figure). */
  discomfortUnhappyFeedPerMin: 0.08,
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

// --- GĐ55: Stress & Discomfort levels + combat effects -------------------

/** Stress level 0..4 (B42 thresholds 25/50/75/90). */
export function stressLevel(v: number): 0 | 1 | 2 | 3 | 4 {
  if (v >= 90) return 4;
  if (v >= 75) return 3;
  if (v >= 50) return 2;
  if (v >= 25) return 1;
  return 0;
}

/** Discomfort level 0..4 (B42 thresholds 20/40/60/80). */
export function discomfortLevel(v: number): 0 | 1 | 2 | 3 | 4 {
  if (v >= 80) return 4;
  if (v >= 60) return 3;
  if (v >= 40) return 2;
  if (v >= 20) return 1;
  return 0;
}

/** Melee damage multiplier from stress (B42, one source: about 10%
 * less melee damage per level from Agitated up — level 1 is free). */
export function stressMeleeMult(level: number): number {
  const lv = Math.max(0, Math.min(4, level));
  return 1 - 0.1 * Math.max(0, lv - 1);
}

/** Flat hit-chance penalty from stress, applied in firearms.ts
 * (B42: "worse gun accuracy" from Agitated up, no published figure —
 * approximated at −5% per level from level 2, same shape as the
 * melee penalty). */
export function stressGunPenalty(level: number): number {
  const lv = Math.max(0, Math.min(4, level));
  return 0.05 * Math.max(0, lv - 1);
}

export interface MoodTickInput {
  moving: boolean;
  indoors: boolean;
  radioOn: boolean;
  /** 0..100 (medical pain) */
  pain: number;
  // --- GĐ55: stress + discomfort drivers (all optional — absent =
  // the driver is off, so GĐ54-era callers keep working unchanged) ---
  /** A zombie is chasing the player within 10m (same range as panic). */
  nearChase?: boolean;
  /** The player carries the Knox (zombie) infection. */
  knox?: boolean;
  /** Any wound has infection >= 50 (the Sick moodle's stand-in). */
  woundInfected?: boolean;
  /** Any wound is open and bleeding. */
  bleeding?: boolean;
  /** 0..100 wetness (wet clothes drive discomfort). */
  wetness?: number;
  /** Body temperature in C (out of band drives discomfort). */
  bodyTemp?: number;
  /** Carried weight / capacity (overload drives discomfort). */
  loadRatio?: number;
  /** GĐ56: nicotine-withdrawal stress per game-minute (Smoker only —
   * the scene computes it from smoking.ts; 0 / absent for non-smokers). */
  withdrawalPerMin?: number;
  /** GĐ60: Hemophobic stress per game-minute from being bloody (the
   * scene computes it from blood.ts; 0 / absent for non-Hemophobic
   * characters and for clean ones). */
  bloodFearPerMin?: number;
  /** GĐ63: antidepressant unhappiness drain per game-minute (NEGATIVE
   * when active — the scene computes it from meds.ts; 0 / absent when
   * no antidepressant is running or it is still in its ~2h delay). */
  antidepPerMin?: number;
}

/**
 * Advance the mood by `gmin` game-minutes. Moving outdoors relieves
 * boredom a little; standing around (esp. indoors) builds it; a radio
 * left on halves the rise. Boredom at level 2+ feeds unhappiness, and
 * severe pain does too; unhappiness slowly recovers once the causes
 * are gone. Returns a NEW state (the scene assigns it).
 *
 * GĐ55: discomfort is condition-driven (wet / too hot or cold /
 * overloaded build it; it clears fast once the cause is gone) and
 * at level 2+ feeds both stress and unhappiness. Stress builds
 * while danger lasts (chase, Knox infection, infected or bleeding
 * wounds) and fades when safe; at level 2+ it also feeds
 * unhappiness. Unhappiness only recovers once boredom, stress and
 * discomfort are all back to level 0 and pain is low.
 */
export function tickMood(state: MoodState, inp: MoodTickInput, gmin: number): MoodState {
  if (gmin <= 0) return state;
  let boredom = state.boredom;
  let unhappiness = state.unhappiness;
  let stress = state.stress ?? 0;
  let discomfort = state.discomfort ?? 0;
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

  // --- GĐ55: discomfort (condition-driven) ------------------------------
  const wetness = inp.wetness ?? 0;
  const bodyTemp = inp.bodyTemp ?? 37;
  const loadRatio = inp.loadRatio ?? 0;
  let discomfortRise = 0;
  if (wetness >= 75) discomfortRise += MOOD.discomfortWetSoakedPerMin;
  else if (wetness >= 40) discomfortRise += MOOD.discomfortWetDampPerMin;
  if (bodyTemp <= 35.4 || bodyTemp >= 38.6) discomfortRise += MOOD.discomfortTempSeverePerMin;
  else if (bodyTemp <= 36.2 || bodyTemp >= 37.9) discomfortRise += MOOD.discomfortTempMildPerMin;
  if (loadRatio >= 0.95) discomfortRise += MOOD.discomfortOverloadPerMin;
  else if (loadRatio >= 0.8) discomfortRise += MOOD.discomfortHeavyPerMin;
  if (discomfortRise > 0) discomfort += discomfortRise * gmin;
  else discomfort -= MOOD.discomfortDecayPerMin * gmin;
  discomfort = clampMood(discomfort);
  const dl = discomfortLevel(discomfort);

  // --- GĐ55: stress (sustained danger) ----------------------------------
  let stressRise = 0;
  if (inp.nearChase) stressRise += MOOD.stressChasePerMin;
  if (inp.knox) stressRise += MOOD.stressKnoxPerMin;
  if (inp.woundInfected) stressRise += MOOD.stressWoundInfectedPerMin;
  if (inp.bleeding) stressRise += MOOD.stressBleedingPerMin;
  if (dl >= 2) stressRise += MOOD.discomfortStressFeedPerMin * (dl - 1);
  // GĐ56: nicotine withdrawal (Smoker only — the scene passes the
  // rate from smoking.ts; it feeds the same stress meter, and from
  // stress level 2 the existing feed below pushes unhappiness too,
  // exactly like B42's "once stress gets high enough, unhappiness
  // starts to rise too").
  if (inp.withdrawalPerMin) stressRise += inp.withdrawalPerMin;
  // GĐ60: Hemophobic blood fear (same shape as the withdrawal feed —
  // the scene passes the rate from blood.ts; only Hemophobic
  // characters ever get a non-zero rate, and only while bloody).
  if (inp.bloodFearPerMin) stressRise += inp.bloodFearPerMin;
  if (stressRise > 0) stress += stressRise * gmin;
  else stress -= MOOD.stressDecayPerMin * gmin;
  stress = clampMood(stress);
  const sl = stressLevel(stress);

  // --- unhappiness feeds + recovery --------------------------------------
  if (sl >= 2) unhappiness += MOOD.boredomFeedPerMin * (sl - 1) * gmin;
  if (dl >= 2) unhappiness += MOOD.discomfortUnhappyFeedPerMin * (dl - 1) * gmin;
  // GĐ63: antidepressants drain unhappiness while the drug is active
  // (B42: gradual reduction over a sustained period, after a ~2h
  // delay; the rate comes from meds.ts — negative when active, 0
  // otherwise). Unlike the recovery below, the drug works even while
  // the causes persist — that is the point of taking it.
  if (inp.antidepPerMin) unhappiness += inp.antidepPerMin * gmin;
  if (bl === 0 && sl === 0 && dl === 0 && inp.pain < 25) unhappiness -= MOOD.unhappinessDecayPerMin * gmin;
  unhappiness = clampMood(unhappiness);
  return { boredom, unhappiness, stress, discomfort };
}

/** What kind of stimulation a finished timed action was. */
export type StimulusKind = 'read' | 'watch' | 'watchVhs' | 'readPress' | 'exercise' | 'work';

/** Map a timed-action kind to its stimulation class (unknown kinds are
 * plain work — doing something beats doing nothing). */
export function stimulusForTimedKind(kind: string): StimulusKind {
  if (kind === 'read' || kind === 'watch' || kind === 'watchVhs') return kind;
  // GĐ62: a newspaper and a skill magazine are both short press reads
  // — the same entertainment class, smaller than a book.
  if (kind === 'readPress' || kind === 'readMagazine') return 'readPress';
  if (kind === 'exercise') return 'exercise';
  return 'work';
}

/**
 * Apply the relief from finishing a timed action. Entertainment
 * (book / TV show / VHS tape) relieves both meters the most,
 * exercise next, other work a little (B42: entertainment, varied work).
 * GĐ55: entertainment also calms stress (B42: reading lowers stress);
 * exercise and plain work do not touch stress.
 */
export function noteStimulus(state: MoodState, kind: StimulusKind): MoodState {
  let boredom = state.boredom;
  let unhappiness = state.unhappiness;
  let stress = state.stress ?? 0;
  if (kind === 'read' || kind === 'watch' || kind === 'watchVhs') {
    boredom -= MOOD.entertainmentBoredomRelief;
    unhappiness -= MOOD.entertainmentUnhappinessRelief;
    stress -= MOOD.entertainmentStressRelief;
  } else if (kind === 'readPress') {
    // GĐ62: a newspaper / magazine is a short read — less relief than
    // a book, but the same three meters (see MOOD.press*Relief).
    boredom -= MOOD.pressBoredomRelief;
    unhappiness -= MOOD.pressUnhappinessRelief;
    stress -= MOOD.pressStressRelief;
  } else if (kind === 'exercise') {
    boredom -= MOOD.exerciseBoredomRelief;
    unhappiness -= MOOD.exerciseUnhappinessRelief;
  } else {
    boredom -= MOOD.workBoredomRelief;
  }
  return {
    boredom: clampMood(boredom),
    unhappiness: clampMood(unhappiness),
    stress: clampMood(stress),
    discomfort: state.discomfort ?? 0,
  };
}

/**
 * Apply the mood effect of washing blood off the body (GĐ60 — B42:
 * a body wash removes 2 Unhappiness per bloody body part cleaned).
 * Only call when the wash actually removed blood.
 */
export function noteWashedBlood(state: MoodState): MoodState {
  return { ...state, unhappiness: clampMood(state.unhappiness - MOOD.washBloodUnhappinessRelief) };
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
  /** GĐ55: stress 0..100 (optional — GĐ54-era saves do not have it). */
  stress?: number;
  /** GĐ55: discomfort 0..100 (optional — GĐ54-era saves do not have it). */
  discomfort?: number;
}

/** Sanitize a loaded save blob into a valid state (old saves have no field → fresh). */
export function moodFromSave(v: unknown): MoodState {
  const out = freshMoodState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { boredom?: unknown; unhappiness?: unknown; stress?: unknown; discomfort?: unknown };
  if (typeof o.boredom === 'number' && Number.isFinite(o.boredom)) {
    out.boredom = Math.max(0, Math.min(100, o.boredom));
  }
  if (typeof o.unhappiness === 'number' && Number.isFinite(o.unhappiness)) {
    out.unhappiness = Math.max(0, Math.min(100, o.unhappiness));
  }
  if (typeof o.stress === 'number' && Number.isFinite(o.stress)) {
    out.stress = Math.max(0, Math.min(100, o.stress));
  }
  if (typeof o.discomfort === 'number' && Number.isFinite(o.discomfort)) {
    out.discomfort = Math.max(0, Math.min(100, o.discomfort));
  }
  return out;
}
