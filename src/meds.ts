// GĐ63 — Thuốc đặc trị tâm lý (Project Zomboid B42): beta-blocker,
// thuốc ngủ, thuốc chống trầm cảm. Pure TypeScript (no Phaser) so it
// can be unit-checked from node.
//
// Basis (tra cứu 2026-12-07 — projectzom.com/medicines.html B42.22,
// projectzom.com/mood.html B42.22, pzfans.com B42.20.4/42.21,
// wiki.eso-ui.com Antidepressants/Beta Blockers, zomboiddb.wiki
// injury tool — game-data numbers where they exist):
// - All three come in bottles of ~10 doses, weight 0.2 each
//   (eso-ui: Antidepressants weight 0.2, "about 10" uses; projectzom:
//   Beta Blockers "10 per bottle", Sleeping Pills "10 per bottle").
// - BETA BLOCKERS: act on panic ONLY — "Beta blockers act on panic
//   only. They do nothing for stress or unhappiness." (projectzom
//   mood B42.22). They drain panic and cut new panic gain by 30%
//   per dose (pzfans B42.20.4/42.21: "drain Panic and cut new Panic
//   gain by 30% while they last"; "Up to four doses can work at
//   once"). zomboiddb's game-data numbers: effect duration 0.978
//   game-hours, panic −4,050 / game-hour, accumulated strength
//   +0.3 per dose (incoming panic ×max(0, 1 − strength)) — this
//   module rounds the duration to 1 game-hour and uses the −4,050/h
//   drain verbatim (67.5 panic / game-minute: a full 100-panic
//   meter drains in ~1.5 game-minutes while active — fast, but that
//   is what the game data says). "Sleeping ends the effect" (pzfans)
//   — the scene clears the beta state when falling asleep.
// - SLEEPING PILLS: "Help you fall asleep when anxious or in pain"
//   (projectzom). They raise Fatigue to induce sleep (namu B42.20.4:
//   "Increased Fatigue (10 uses): ... increases fatigue to induce
//   sleep. Since you cannot sleep in the game unless your fatigue
//   level rises above a certain threshold..."). This game's fatigue
//   meter is inverted (100 = rested, sleep needs ≤ 50 — see
//   crafting.ts canSleep), so the pill drains the meter: +0.3
//   fatigue / game-minute while awake (SELF-CHOSEN rate — no
//   published figure; over the 4-hour window that is −72, enough to
//   push a rested player below the sleep threshold). While asleep
//   with the pill active, fatigue restores ×1.5 (deeper sleep —
//   SELF-CHOSEN ×1.5, the brief's example figure). Duration 4
//   game-hours is SELF-CHOSEN (no published duration — sources only
//   say the effect is slow). Re-dosing while active refreshes the
//   window; it does NOT stack the drowsiness rate.
//   OVERDOSE: zomboiddb's game data has a sleeping-pill damage
//   counter ("Each tablet adds 1 to the counter"), but no source we
//   checked publishes a lethal threshold — projectzom B42.22 says
//   "No Build 42 source we checked documents an overdose threshold.
//   Players have long reported deaths after mixing several sleeping
//   pills with heavy drinking, but those are forum anecdotes, not
//   confirmed figures." There is no alcohol item in this game, so
//   this module implements NO overdose death — re-dosing only
//   refreshes the window. (If a lethal threshold is ever published,
//   add it here, not in the scene.)
// - ANTIDEPRESSANTS: "Reduces unhappiness over sustained periods."
//   (tooltip). The first pill needs about two in-game hours before
//   it starts to help (eso-ui: "The first pill needs about two
//   hours before it starts to help"; pzfans: "about two in-game
//   hours"; zomboiddb's game data says initial delay 1.481
//   game-hours — this module uses the commonly cited 2h). After the
//   delay it keeps lowering unhappiness over a long period. "Extra
//   pills reset the timer rather than adding to the effect" (eso-ui)
//   and "Taking another after the effect has fully worn off brings
//   back the two hour wait" — so a re-dose WHILE ACTIVE extends the
//   window with no new delay, while a re-dose during the delay (or
//   after expiry) restarts the delay. The drain rate and the window
//   length are SELF-CHOSEN (no published figures): −5 unhappiness /
//   game-hour for 12 game-hours after the delay (a full course
//   removes at most 60 — a slow, sustained cure, weaker per hour
//   than a book's instant −15 but working even while the causes
//   persist). Stopping is emergent: once the window ends, the
//   normal boredom/stress feeds push unhappiness back up if the
//   causes are still there.
// - What is deliberately NOT here: beta blockers do NOT touch stress
//   or unhappiness (B42 — see above); antidepressants do NOT touch
//   panic (pzfans: "Antidepressants do nothing for Panic");
//   antibiotics do NOT cure food poisoning (GĐ61) and do NOT touch
//   any of these three meters either.

/** One course of the three psychiatric medicines. All times are
 * absolute in-game minutes (same clock as medical.ts). */
export interface MedsState {
  /** beta-blocker: game-minutes until the effect ends (0 = inactive) */
  betaUntilMin: number;
  /** beta-blocker doses stacked (0..4 — each cuts new panic by 30%) */
  betaDoses: number;
  /** sleeping pill: game-minutes until the drowsiness ends (0 = inactive) */
  sleepPillUntilMin: number;
  /** antidepressant: game-minutes when the unhappiness drain starts
   * (0 = inactive — still in the ~2h delay, or never taken) */
  antidepActiveFromMin: number;
  /** antidepressant: game-minutes when the drain window ends (0 = inactive) */
  antidepUntilMin: number;
}

export function freshMedsState(): MedsState {
  return {
    betaUntilMin: 0,
    betaDoses: 0,
    sleepPillUntilMin: 0,
    antidepActiveFromMin: 0,
    antidepUntilMin: 0,
  };
}

export const MEDS = {
  /** beta-blocker effect length (zomboiddb: 0.978 game-hours → 1h) */
  betaDurationMin: 60,
  /** beta-blocker panic drain, panic / game-minute (zomboiddb: −4,050 / game-hour) */
  betaPanicDrainPerMin: 4050 / 60,
  /** new-panic cut per stacked beta dose (zomboiddb: +0.3 strength / dose) */
  betaGainCutPerDose: 0.3,
  /** beta doses stack to this many (pzfans: "up to four doses can work at once") */
  betaMaxDoses: 4,
  /** sleeping-pill drowsiness length (SELF-CHOSEN — no published duration) */
  sleepPillDurationMin: 4 * 60,
  /** extra fatigue drain / game-minute while awake on a sleeping pill
   * (SELF-CHOSEN — no published figure; −72 over the full window) */
  sleepPillDrowsinessPerMin: 0.3,
  /** fatigue restore multiplier while asleep on a sleeping pill
   * (SELF-CHOSEN ×1.5 — deeper sleep, the brief's example figure) */
  sleepPillRestoreMult: 1.5,
  /** antidepressant delay before the drain starts (~2 game-hours — eso-ui / pzfans) */
  antidepDelayMin: 2 * 60,
  /** antidepressant drain window after the delay (SELF-CHOSEN — "sustained period") */
  antidepWindowMin: 12 * 60,
  /** unhappiness drained / game-hour while an antidepressant is active
   * (SELF-CHOSEN — no published figure; at most −60 per course) */
  antidepUnhappinessPerHour: 5,
} as const;

// --- beta blockers ---------------------------------------------------------
/** True while a beta-blocker dose is still running. */
export function isBetaActive(s: MedsState, nowMin: number): boolean {
  return s.betaUntilMin > nowMin && s.betaDoses > 0;
}

/**
 * Take one beta-blocker dose: restarts the ~1h duration and stacks one
 * dose (up to 4). Returns the dose count now active. A dose taken after
 * the previous course expired starts a fresh course at 1 dose.
 */
export function takeBetaBlocker(s: MedsState, nowMin: number): number {
  const active = isBetaActive(s, nowMin);
  s.betaDoses = Math.min(MEDS.betaMaxDoses, (active ? s.betaDoses : 0) + 1);
  s.betaUntilMin = nowMin + MEDS.betaDurationMin;
  return s.betaDoses;
}

/** Panic drained / game-minute while a beta-blocker is active (0 when not). */
export function betaPanicDrainPerMin(s: MedsState, nowMin: number): number {
  return isBetaActive(s, nowMin) ? MEDS.betaPanicDrainPerMin : 0;
}

/** Multiplier on NEW panic gain while a beta-blocker is active
 * (1 = no drug; 0.7 at 1 dose, 0.4 at 2, 0.1 at 3, 0 at 4 doses —
 * zomboiddb: incoming panic ×max(0, 1 − strength)). */
export function betaPanicGainMult(s: MedsState, nowMin: number): number {
  if (!isBetaActive(s, nowMin)) return 1;
  return Math.max(0, 1 - MEDS.betaGainCutPerDose * s.betaDoses);
}

/** Sleeping ends the beta-blocker effect (B42 — "Sleeping ends the
 * effect"): clear it when falling asleep. The sleeping pill and the
 * antidepressant keep running — only beta blockers end on sleep. */
export function clearBetaBlocker(s: MedsState): MedsState {
  return { ...s, betaUntilMin: 0, betaDoses: 0 };
}

// --- sleeping pills ----------------------------------------------------------
/** True while a sleeping pill is still making the player drowsy. */
export function isSleepPillActive(s: MedsState, nowMin: number): boolean {
  return s.sleepPillUntilMin > nowMin;
}

/**
 * Take one sleeping pill: a 4-game-hour drowsiness window. Re-dosing
 * while active only refreshes the window — the drowsiness rate does
 * NOT stack (see the overdose note in the header: no published lethal
 * threshold, so this game has no pill-overdose death).
 */
export function takeSleepingPill(s: MedsState, nowMin: number): void {
  s.sleepPillUntilMin = nowMin + MEDS.sleepPillDurationMin;
}

/** Extra fatigue drain / game-minute while awake on a sleeping pill (0 when not). */
export function sleepPillDrowsinessPerMin(s: MedsState, nowMin: number): number {
  return isSleepPillActive(s, nowMin) ? MEDS.sleepPillDrowsinessPerMin : 0;
}

/** Fatigue restore multiplier while asleep on a sleeping pill (1 when not). */
export function sleepPillRestoreMult(s: MedsState, nowMin: number): number {
  return isSleepPillActive(s, nowMin) ? MEDS.sleepPillRestoreMult : 1;
}

// --- antidepressants ---------------------------------------------------------
/** True while the antidepressant delay has passed and the drain window is open. */
export function isAntidepActive(s: MedsState, nowMin: number): boolean {
  return s.antidepActiveFromMin > 0 && nowMin >= s.antidepActiveFromMin && nowMin < s.antidepUntilMin;
}

/** True while a pill was taken but the ~2h delay has not passed yet. */
export function isAntidepWaiting(s: MedsState, nowMin: number): boolean {
  return s.antidepActiveFromMin > nowMin;
}

/**
 * Take one antidepressant. 'started' = a fresh course (2h delay, then
 * a 12h drain window); 'extended' = re-dosed while already active —
 * the window extends 12h from now with NO new delay (eso-ui: "Extra
 * pills reset the timer rather than adding to the effect"). A re-dose
 * during the delay restarts the delay (a fresh course).
 */
export function takeAntidepressant(s: MedsState, nowMin: number): 'started' | 'extended' {
  if (isAntidepActive(s, nowMin)) {
    s.antidepUntilMin = nowMin + MEDS.antidepWindowMin;
    return 'extended';
  }
  s.antidepActiveFromMin = nowMin + MEDS.antidepDelayMin;
  s.antidepUntilMin = s.antidepActiveFromMin + MEDS.antidepWindowMin;
  return 'started';
}

/** Unhappiness drained / game-minute while an antidepressant is active
 * (negative = a drain; 0 when inactive or still in the delay). */
export function antidepUnhappinessPerMin(s: MedsState, nowMin: number): number {
  return isAntidepActive(s, nowMin) ? -MEDS.antidepUnhappinessPerHour / 60 : 0;
}

// --- health-panel lines ------------------------------------------------------
/** Whole game-hours left on a timer, rounded up (a 61-minute effect
 * still reads "~2 giờ" only once it passes 90 minutes — round-half-up
 * keeps the common cases exact: 60 min → 1, 720 min → 12). */
function hoursLeft(untilMin: number, nowMin: number): number {
  return Math.max(1, Math.round((untilMin - nowMin) / 60));
}

/** Status lines for the health panel (one per active drug — the panel
 * counts them in its layout, like the weight / withdrawal / blood
 * lines). Empty when nothing is active. */
export function medsLines(s: MedsState, nowMin: number): string[] {
  const out: string[] = [];
  if (isBetaActive(s, nowMin)) {
    out.push(
      `Thuốc chẹn beta: còn ~${hoursLeft(s.betaUntilMin, nowMin)} giờ — hoảng sợ giảm nhanh (${s.betaDoses}/4 liều)`,
    );
  }
  if (isSleepPillActive(s, nowMin)) {
    out.push(
      `Thuốc ngủ: còn ~${hoursLeft(s.sleepPillUntilMin, nowMin)} giờ — buồn ngủ, ngủ sâu hơn`,
    );
  }
  if (isAntidepActive(s, nowMin)) {
    out.push(
      `Thuốc chống trầm cảm: đang có tác dụng (còn ~${hoursLeft(s.antidepUntilMin, nowMin)} giờ)`,
    );
  } else if (isAntidepWaiting(s, nowMin)) {
    out.push(
      `Thuốc chống trầm cảm: chờ ~${hoursLeft(s.antidepActiveFromMin, nowMin)} giờ mới có tác dụng`,
    );
  }
  return out;
}

// --- save --------------------------------------------------------------------
/** JSON shape of the meds state in the save file (RunSave.meds). */
export interface MedsSave {
  betaUntilMin: number;
  betaDoses: number;
  sleepPillUntilMin: number;
  antidepActiveFromMin: number;
  antidepUntilMin: number;
}

function clampMin(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, v) : 0;
}

/** Sanitize a loaded save blob into a valid state (old saves have no
 * field → fresh; a hand-edited save is clamped, never trusted). */
export function medsFromSave(v: unknown): MedsState {
  const out = freshMedsState();
  if (!v || typeof v !== 'object') return out;
  const o = v as Partial<MedsSave>;
  out.betaUntilMin = clampMin(o.betaUntilMin);
  const doses = Math.floor(clampMin(o.betaDoses));
  out.betaDoses = Math.min(MEDS.betaMaxDoses, doses);
  out.sleepPillUntilMin = clampMin(o.sleepPillUntilMin);
  out.antidepActiveFromMin = clampMin(o.antidepActiveFromMin);
  out.antidepUntilMin = clampMin(o.antidepUntilMin);
  return out;
}
