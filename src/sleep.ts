// GĐ58 — Sleep quality by sleeping surface (Zomboid B42).
//
// Basis (tra wiki B42 — pzfans.com B42.19 "How to Get a Good Night's
// Sleep", PZWiki "Sleep" B42.20.4): the game rates each surface by bed
// quality, not "any furniture". Sleep length is calculated from current
// Fatigue, adjusted by surface, then clamped to 3–16 hours:
//   Good bed (+pillow variants)  −1 hour to the calculated length
//   Average bed (+pillow)         no extra hour modifier
//   Bad bed / vehicle seat        +1 hour to the calculated length
//   Floor / ground                ×0.7 of the calculated length
// "Sleeping on a bed of 'average' or 'poor' quality (or the floor) will
// reduce the rate at which tiredness disappears, and the player will
// wake up without being fully rested while also being potentially sore
// in the neck." A pillow decreases the chance of neck pain on
// low-quality beds. Sleeping with discomfort raises stress while you
// sleep (this game already models that through the Discomfort moodle —
// GĐ55 — so sleep does NOT add its own stress here).
//
// This game does NOT use Zomboid's calculated-length sleep: it wakes at
// 07:00 (or after a 4h nap) or as soon as Fatigue is full. So the B42
// length modifiers are applied as fatigue-restore-rate multipliers
// instead: ×0.7 on the floor is the same B42 number, applied to the
// rate rather than the length (same rest per hour of sleep, same
// "wake up not fully rested" outcome at 07:00). The good-bed −1h on a
// ~8h night is ≈ +15% rest speed; this module uses ×1.2, the nearest
// round step, and says so in the table comment.
//
// Surfaces this game can actually offer (from the furniture it has):
//   goodBed — a bed in a hotel (3 hotels on the Hoàng Cầu map; hotel
//             beds are where you find the good ones in Hanoi 1993).
//             No pillow item exists yet, so this is the only good bed.
//   bed     — any other bed (PZWiki: an ordinary wooden bed is Average
//             quality — this is the game's only bed furniture, 2.0×1.0m).
//   floor   — indoors, no bed nearby (sleep on the floor).
//   ground  — outdoors (sleep on the ground).
// There is no sofa/chair furniture in the game, and no vehicle sleep,
// so those B42 surfaces are not in the table.

export type SleepSpotKind = 'goodBed' | 'bed' | 'floor' | 'ground';

export interface SleepSpotDef {
  /** Vietnamese label shown in the sleep notice / overlay. */
  label: string;
  /** Short note shown next to the label when falling asleep. */
  detail: string;
  /** Fatigue restored per game-minute, relative to a normal bed (×1). */
  restoreMult: number;
  /** Wound healing + HP regen while asleep, relative to a normal bed. */
  healMult: number;
  /** Chance (0..1) to wake up with a sore neck. */
  soreChance: number;
  /** Pain of the soreness (like a scratch: 10, laceration: 25). */
  sorePain: number;
  /** Game-hours the soreness lasts (morning stiffness, gone by midday). */
  soreHours: number;
}

export const SLEEP_SPOTS: Record<SleepSpotKind, SleepSpotDef> = {
  goodBed: {
    label: 'Giường khách sạn',
    detail: 'giường êm, ngủ ngon nhất',
    restoreMult: 1.2,
    healMult: 1.2,
    soreChance: 0,
    sorePain: 0,
    soreHours: 0,
  },
  bed: {
    label: 'Giường',
    detail: 'giường thường, ngủ bình thường',
    restoreMult: 1,
    healMult: 1,
    soreChance: 0,
    sorePain: 0,
    soreHours: 0,
  },
  floor: {
    label: 'Sàn nhà',
    detail: 'sàn cứng — hồi mệt chậm, có thể đau cổ khi dậy',
    restoreMult: 0.7, // B42 floor: ×0.7 of the calculated length
    healMult: 0.7,
    soreChance: 0.25,
    sorePain: 15,
    soreHours: 6,
  },
  ground: {
    label: 'Ngoài trời',
    detail: 'nằm đất ngoài trời — hồi mệt chậm, dễ đau cổ',
    restoreMult: 0.7, // B42 ground: ×0.7, same as the floor
    healMult: 0.6, // outdoors is worse: cold / exposure on top of the hard ground
    soreChance: 0.35,
    sorePain: 15,
    soreHours: 6,
  },
};

/** What the scene knows about where the player is falling asleep. */
export interface SleepSpotCtx {
  /** a bed within 2m (the bed interactable's reach) */
  nearBed: boolean;
  /** inside a building (the scene's currentBuilding >= 0) */
  insideBuilding: boolean;
  /** the bed is in a hotel (raw OSM building tag 'hotel') */
  hotelBed: boolean;
  /** GĐ71: carrying a sleeping bag (magazine recipe) — the bag is
   * spread under you, so the spot sleeps like a bed. */
  hasSleepingBag?: boolean;
}

/** Pick the sleep spot from the player's position. */
export function classifySleepSpot(ctx: SleepSpotCtx): SleepSpotKind {
  if (ctx.nearBed) return ctx.hotelBed ? 'goodBed' : 'bed';
  if (ctx.hasSleepingBag) return 'bed';
  return ctx.insideBuilding ? 'floor' : 'ground';
}

// --- waking up sore ---------------------------------------------------------
// A rough night leaves a sore neck (B42: poor surfaces "can leave you
// sore in the neck"). Each consecutive rough night adds +5% to the
// chance, capped at +15% — you cannot sleep on the ground forever
// without consequence, but one bad night is survivable.
export const SLEEP_SORE = {
  /** extra sore chance per consecutive rough night */
  perRoughNight: 0.05,
  /** cap on the rough-night bonus */
  maxRoughBonus: 0.15,
} as const;

/** Sore chance for this spot after `roughNights` consecutive rough nights. */
export function soreChanceFor(spot: SleepSpotKind, roughNights: number): number {
  const base = SLEEP_SPOTS[spot].soreChance;
  if (base <= 0) return 0;
  const bonus = Math.min(SLEEP_SORE.maxRoughBonus, Math.max(0, roughNights) * SLEEP_SORE.perRoughNight);
  return Math.min(1, base + bonus);
}

/** Roll the wake-up: true = wake up with a sore neck. */
export function rollWakeSore(
  spot: SleepSpotKind,
  roughNights: number,
  rng: () => number = Math.random,
): boolean {
  return rng() < soreChanceFor(spot, roughNights);
}

/** Rough-night counter after a natural wake: rough spots add one, a bed resets it. */
export function roughNightsAfterWake(spot: SleepSpotKind, roughNights: number): number {
  return spot === 'floor' || spot === 'ground' ? roughNights + 1 : 0;
}

// --- save ------------------------------------------------------------------
/** GĐ58 save: consecutive rough nights (optional — old saves load at 0). */
export interface SleepSave {
  roughNights: number;
}

/** Sanitize a loaded save (clamps to a non-negative integer, defaults to 0). */
export function sleepFromSave(v: SleepSave | undefined): SleepSave {
  if (!v) return { roughNights: 0 };
  const n = Math.floor(v.roughNights);
  return { roughNights: Number.isFinite(n) && n >= 0 ? n : 0 };
}
