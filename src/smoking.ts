// GĐ56 — Smoking (Project Zomboid B42, faithfully).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here (checked 2026-12-07: pzfans.com B42.19
// smoking guide + projectzom.com/smoking.html B42.22):
// - Smoker is a negative trait: it gives back +3 points at creation
//   and is mutually exclusive with Athletic. It grants no skill XP
//   or recipes. A Smoker starts with a pack of cigarettes + a lighter.
// - One cigarette: stress −5 and unhappiness −5 for a Smoker (the
//   trait text: "Stress and unhappiness decrease after smoking
//   tobacco" — the unhappiness relief equals the stress relief). A
//   non-smoker gets NO stress/unhappiness relief from nicotine and
//   does NOT become addicted (only Smoker characters have a nicotine
//   timer). Smoking needs a flame (lighter or matches).
// - A pack holds 20 cigarettes; a single cigarette weighs 0.01 kg,
//   a full pack 0.2 kg. (Modelled as one stackable item whose `count`
//   is the cigarettes left — the same stack model as ammo.)
// - Withdrawal: a Smoker's smoke-free timer rises over time; only
//   after a short delay does the craving start raising stress, and
//   the rate grows with time since the last smoke, peaking after
//   about thirteen hours. Once stress gets high enough, unhappiness
//   starts to rise too — that second half is already in this game:
//   GĐ55's stress→unhappiness feed at stress level 2+.
// - Deliberately NOT implemented:
//   * Coughing (~1 in 2 for a cigarette in B42; a cough can draw
//     zombies). The brief does not ask for it and the relief /
//     withdrawal loop is the mechanic that matters.
//   * Food sickness for a non-smoker (+14 per cigarette in B42).
//     This game has no food-sickness meter, and mapping it onto the
//     12-hour food-poisoning status (-1 HP/h) would be wildly
//     disproportionate for one cigarette.

import { ammoRounds, consumeRounds } from './firearms';
import type { Inventory } from './items';
import type { MoodState } from './moodles';

/** Tuning (see the module header for the grounding). */
export const SMOKING = {
  /** game-minutes to smoke one cigarette (5 real seconds at 0.4 min/s) */
  smokeMinutes: 2,
  /** stress relieved by one cigarette (Smoker only) — B42: −5 */
  stressRelief: 5,
  /** unhappiness relieved by one cigarette (Smoker only) — B42: same as stress */
  unhappinessRelief: 5,
  /** cigarettes in a fresh pack (B42: 20) */
  packSize: 20,
  /** smoke-free game-minutes before withdrawal starts (tuning — B42
   * says "a short delay", no published figure; 2h is short enough
   * to matter in a session, long enough not to punish a fresh run) */
  withdrawalDelayMin: 120,
  /** withdrawal stress rate at the delay (per game-minute) */
  withdrawalRateStart: 0.1,
  /** withdrawal stress rate at the ~13h peak (per game-minute) */
  withdrawalRatePeak: 0.3,
  /** game-minutes after the last smoke at which the rate peaks (B42: ~13h) */
  withdrawalPeakMin: 13 * 60,
} as const;

/**
 * Smoking state, saved with the run (plain JSON, like books/vhs):
 * when the last cigarette was finished + how many were smoked.
 * `lastSmokeMin` is null when no cigarette was ever smoked this run
 * (a fresh Smoker counts as "just smoked" at run start — the scene
 * sets it to the run clock when loading such a state; see
 * smokingFromSave's caller).
 */
export interface SmokingState {
  lastSmokeMin: number | null;
  smoked: number;
}

export function freshSmokingState(): SmokingState {
  return { lastSmokeMin: null, smoked: 0 };
}

/**
 * Stress per game-minute from nicotine withdrawal (Smoker only).
 * 0 inside the delay; then ramps linearly from withdrawalRateStart
 * to withdrawalRatePeak at ~13h smoke-free, and stays at the peak
 * (B42: the rate "grows with time since the last smoke, peaking
 * after about thirteen hours").
 */
export function withdrawalStressPerMin(lastSmokeMin: number | null, nowMin: number): number {
  if (lastSmokeMin === null) return 0;
  const free = nowMin - lastSmokeMin;
  if (free <= SMOKING.withdrawalDelayMin) return 0;
  const t = Math.min(
    1,
    (free - SMOKING.withdrawalDelayMin) / (SMOKING.withdrawalPeakMin - SMOKING.withdrawalDelayMin),
  );
  return SMOKING.withdrawalRateStart + (SMOKING.withdrawalRatePeak - SMOKING.withdrawalRateStart) * t;
}

/** True when a Smoker is in withdrawal right now (past the delay). */
export function inWithdrawal(state: SmokingState, nowMin: number): boolean {
  return withdrawalStressPerMin(state.lastSmokeMin, nowMin) > 0;
}

/**
 * Apply one finished cigarette to the mood. Smokers get −5 stress
 * and −5 unhappiness (B42); non-smokers get nothing from nicotine
 * (no relief, no addiction). Returns a NEW state.
 */
export function noteSmoked(mood: MoodState, isSmoker: boolean): MoodState {
  if (!isSmoker) return mood;
  return {
    ...mood,
    stress: Math.max(0, Math.min(100, mood.stress - SMOKING.stressRelief)),
    unhappiness: Math.max(0, Math.min(100, mood.unhappiness - SMOKING.unhappinessRelief)),
  };
}

/** Health-panel line while a Smoker is in withdrawal (null otherwise). */
export function withdrawalLine(state: SmokingState, nowMin: number, isSmoker: boolean): string | null {
  if (!isSmoker || !inWithdrawal(state, nowMin)) return null;
  const hours = Math.max(1, Math.floor((nowMin - (state.lastSmokeMin ?? nowMin)) / 60));
  return `Nghiện thuốc: đang cai ${hours} giờ — stress tăng dần (hút 1 điếu để hết)`;
}

// --- starting conditions -------------------------------------------------------
// (Zomboid blocks smoking while driving / in water / chased — the same
// danger blocks as exercise. The scene computes the three facts and
// passes them in; the module stays pure and testable.)

export interface SmokeContext {
  /** driving a car or riding a bike */
  driving: boolean;
  /** standing in water (lake / flooded street) */
  inWater: boolean;
  /** a zombie is chasing within 20m */
  chased: boolean;
}

/** Can the player light a cigarette right now? */
export function canSmoke(ctx: SmokeContext): { ok: boolean; reason?: string } {
  if (ctx.driving) return { ok: false, reason: 'Đang lái xe — xuống xe rồi hút' };
  if (ctx.inWater) return { ok: false, reason: 'Đang đứng trong nước — lên bờ rồi hút' };
  if (ctx.chased) return { ok: false, reason: 'Zombie đang đuổi — chạy thoát đã rồi hút' };
  return { ok: true };
}

// --- inventory -----------------------------------------------------------------
// (A cigarette pack is a stackable item whose `count` is the cigarettes
// left — the same stack model as ammo, so the ammo helpers in
// firearms.ts do the counting; these wrappers keep the call sites
// readable.)

/** Total cigarettes carried (sum of pack counts). */
export function cigaretteCount(inv: Inventory): number {
  return ammoRounds(inv, 'cigarettes');
}

/** Remove one cigarette from the inventory (oldest pack first).
 * Returns true when one was removed. */
export function consumeCigarette(inv: Inventory): boolean {
  return consumeRounds(inv, 'cigarettes', 1) === 1;
}

// --- save ------------------------------------------------------------------------

/** JSON shape of the smoking state in the save file (RunSave.smoking). */
export interface SmokingSave {
  lastSmokeMin: number | null;
  smoked: number;
}

/** Sanitize a loaded save blob into a valid state (old saves have no field → fresh). */
export function smokingFromSave(v: unknown): SmokingState {
  const out = freshSmokingState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { lastSmokeMin?: unknown; smoked?: unknown };
  if (o.lastSmokeMin === null) out.lastSmokeMin = null;
  else if (typeof o.lastSmokeMin === 'number' && Number.isFinite(o.lastSmokeMin)) {
    out.lastSmokeMin = Math.max(0, o.lastSmokeMin);
  }
  if (typeof o.smoked === 'number' && Number.isFinite(o.smoked)) {
    out.smoked = Math.max(0, Math.floor(o.smoked));
  }
  return out;
}
