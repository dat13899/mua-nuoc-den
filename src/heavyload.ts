// GĐ67 — Strength XP from carrying heavy loads (Project Zomboid B42).
//
// AUDIT (what existed before GĐ67):
// - Strength XP came from exactly three sources: landing a melee hit
//   (+4 XP, SKILL_XP.strengthPerHit), killing a zombie with melee
//   (+8 XP, SKILL_XP.strengthPerKill), and finishing an exercise set
//   (+10 XP per 10-rep set, GĐ47 — 1 XP/rep, 25 s real per set, so
//   0.4 XP/s while exercising, paid for with fatigue −6 and muscle
//   strain +34 per set). Running trains Fitness + Sprinting, moving
//   while sneaking trains Sneaking — neither gives Strength.
// - Carrying a heavy load gave NO Strength XP at all, even though the
//   load already slowed the player (Inventory.speedMult: ×0.95 at
//   >= 50% of capacity, ×0.9 at >= 75%) and drove the moodles
//   (moodles.ts: >= 0.8 "Nặng nề" level 1, >= 0.95 "Quá tải"
//   level 3; discomfort +0.15/min heavy, +0.3/min overloaded).
//
// ZOMBOID BASIS (all three agree on the rule; none publishes a rate):
// - pzwiki Player (42.20): Strength "can be leveled up mainly by
//   doing strength exercise/trs, carrying more than 50% of the carry
//   capacity, and running."
// - pzfans Skills Guide (B42.19): Strength earns "chance XP while
//   moving at over ~50% max carry weight".
// - eso-ui Strength Skill: "Carrying more than half of the
//   character's carry limit also builds Strength over time."
// So the trigger is load > 50% of capacity WHILE MOVING. The
// per-second rates below are SELF-CHOSEN (no published figure —
// vanilla speaks only of "chance XP"), calibrated to this game's
// own movement-XP rates so the new source sits in the same league:
// fitness 0.15/s running, sprinting 0.25/s, sneaking 0.30/s moving,
// exercise 0.4 XP/s standing still. Tier bounds reuse the moodle
// bands (0.8 / 0.95) so the badge and the XP agree with each other.
//
// XP PATH: the scene grants it through gainSkillXp, exactly like
// exercise — so Fast/Slow Learner applies (effects.xpMult) and the
// book ×3 does not (there are no Strength books, so
// bookXpMultiplier is always 1 for Strength — the same note the
// exercise completion already carries). Vanilla Zomboid actually
// ignores Fast Learner for Strength/Fitness, but this game already
// routes exercise Strength XP through gainSkillXp, so heavy-load
// XP follows the same in-game convention instead of inventing a
// second XP path.
//
// SCOPE: on foot only. movePlayer() runs only in the on-foot branch
// (driving uses driveCar, cycling uses rideTwoWheeler) and returns
// early with no movement input, so standing still, driving and
// cycling earn nothing — no extra gating is needed in the scene.

/** Load fraction (weight / capacity) above which carrying builds
 * Strength while moving — Zomboid: "more than 50%". */
export const HEAVYLOAD_THRESHOLD = 0.5;

/** Heavy-load tier from the load fraction (0 = too light to train):
 * 1 = 50–80% of capacity, 2 = 80–95% (moodle "Nặng nề"),
 * 3 = >= 95% (moodle "Quá tải"). */
export function heavyLoadTier(loadFrac: number): 0 | 1 | 2 | 3 {
  if (loadFrac >= 0.95) return 3;
  if (loadFrac >= 0.8) return 2;
  if (loadFrac >= HEAVYLOAD_THRESHOLD) return 1;
  return 0;
}

/** Strength XP per real second of moving on foot at this load.
 * Self-chosen (see the header): 0.15 / 0.30 / 0.40 — tier 3 trains
 * exactly as fast as a push-up set (0.4 XP/s), but you get to travel
 * while doing it; tiers 1–2 match the running / sneaking rates. */
export function heavyLoadStrengthPerSec(loadFrac: number): number {
  switch (heavyLoadTier(loadFrac)) {
    case 1: return 0.15;
    case 2: return 0.30;
    case 3: return 0.40;
    default: return 0;
  }
}

/** One-time hint shown the first time a heavy load starts training
 * Strength in a session (the scene resets its flag when the load
 * drops back under the threshold). */
export const HEAVYLOAD_NOTICE = 'Vác nặng thế này cũng là tập Sức mạnh đấy';
