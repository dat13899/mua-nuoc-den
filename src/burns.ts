// GĐ68 — Burns (Project Zomboid: standing in fire burns you).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// AUDIT (what fire did before GĐ68 — read from src/fire.ts +
// src/scenes/MapScene.ts tickFirePools):
// - Molotov pool: anything standing in it takes FIRE_DPS (15 HP/s,
//   flat) — zombie AND player. The player took plain HP damage and
//   walked out clean: NO burn wound was ever created.
// - Lit campfire: light + warmth + cooking only. Standing ON a lit
//   campfire hurt nobody (no damage of any kind).
// - Burning corpse: the corpse burns 10 s and is gone. Standing next
//   to it hurt nobody.
// - Wound types were scratch / laceration / bite / fracture only —
//   there was no 'burn' type anywhere in src/medical.ts.
// So fire was a flat HP tax with no lasting injury; GĐ68 gives it
// one: a burn wound (a new WoundType in medical.ts).
//
// Zomboid rules followed here (B42, read from the game code —
// pindrop.gg/project-zomboid/injuries, "Burn" card; projectzom.com
// first-aid B42.22; Steam guide "First aid for dummies"):
// - A burn has its own injury type and healing timer 50–100
//   (severity, REGARDLESS of traits — the burn card lists no Fast /
//   Slow Healer variants, unlike every other wound). Bandaged it
//   heals in 1.9–3.9 days; left open it heals ~20x slower.
// - No Knox risk (burns are not zombie wounds). Burns do NOT bleed
//   (bleeding is a separate state in Zomboid); an unbandaged burn
//   still drains health ("severe health loss" — Steam guide;
//   "Bandaging the wound will stop the health loss").
// - Treatment is a clean bandage, replaced when dirty; painkillers
//   help the pain. Burns CANNOT be stitched (stitching is only for
//   lacerations / bites). Burns CAN get an ordinary wound infection
//   (infection-roll weight −23,000 for a burn, −7,000 more if it
//   needs cleaning).
// - Burns happen "if you stand too close to a fire".
//
// Numbers with NO published value are self-chosen and marked so:
// - Severity on first touch: pool 60, campfire / burning corpse 50
//   (inside the B42 timer range 50–100 — a molotov pool is the
//   fiercer fire, a campfire the milder one, per the brief).
// - Severity gain while standing in fire: pool +12/s, campfire /
//   burning corpse +6/s, capped at 100. Scene arithmetic: the first
//   whole point of a touch opens the wound at the first-touch
//   severity and the remaining points of that second worsen it, so
//   1 s in a pool = 71 (severe), 5 s in a pool = 100 (cap); 1 s on
//   a campfire = 55 (moderate), 5 s = 79 (severe).
// - Pain and HP drain by severity tier live in medical.ts (MED) so
//   the wound tick owns them; this module only owns exposure.
// - One active fire burn at a time: exposure worsens the player's
//   worst unhealed burn instead of opening a new wound on a random
//   part every second (a simplification vs Zomboid's per-part burns —
//   standing in fire for 5 s would otherwise open five separate
//   severe wounds, which is not playable).
// - NOT implemented (documented Zomboid detail): "Need Cleaning" —
//   B42 asks for a fresh bandage every 20 points of burn healing
//   (cleaning hurts: 60 pain minus First Aid level) and an uncleaned
//   burn raises the infection risk. The game's infection model
//   already grows infection on open / dirty-bandage wounds, so the
//   burn is not infection-free; only the cleaning ritual itself is
//   skipped.

import type { BodyPart, MedicalState, Wound } from './medical';
import { addBurnWound, MED } from './medical';

/** Burn severity (the B42 healing timer) is 50–100. */
export const BURN_MIN_SEVERITY = 50;
export const BURN_MAX_SEVERITY = 100;
/** Severity of a fresh burn from a molotov pool (first touch). */
export const POOL_FIRST_SEVERITY = 60;
/** Severity of a fresh burn from a campfire / burning corpse. */
export const SMALL_FIRE_FIRST_SEVERITY = 50;
/** Severity gained per real second standing in a molotov pool. */
export const POOL_SEVERITY_PER_SEC = 12;
/** Severity gained per real second standing on a lit campfire or a
 * burning corpse (a smaller fire than a molotov pool). */
export const SMALL_FIRE_SEVERITY_PER_SEC = 6;
/** Standing within this distance (m) of a lit campfire's centre
 * counts as standing IN the fire (the fire itself is a point). */
export const CAMPFIRE_BURN_DIST = 0.6;
/** Standing within this distance (m) of a burning corpse counts as
 * standing in its fire. */
export const CORPSE_BURN_DIST = 0.7;
/** Notice the first time a fire opens a burn wound. */
export const BURN_NOTICE = 'Lửa liếm vào người — bị bỏng!';

export type BurnSource = 'pool' | 'campfire' | 'corpse';

/** Severity gained per real second in this fire source. */
export function burnSeverityPerSec(source: BurnSource): number {
  return source === 'pool' ? POOL_SEVERITY_PER_SEC : SMALL_FIRE_SEVERITY_PER_SEC;
}

/** Severity of a fresh burn from this fire source (first touch). */
export function burnFirstSeverity(source: BurnSource): number {
  return source === 'pool' ? POOL_FIRST_SEVERITY : SMALL_FIRE_FIRST_SEVERITY;
}

export type BurnTier = 'mild' | 'moderate' | 'severe';

/** Severity tier — the same cut points as the drain table in MED. */
export function burnTier(severity: number): BurnTier {
  if (severity >= MED.burnSevereAt) return 'severe';
  if (severity >= MED.burnModerateAt) return 'moderate';
  return 'mild';
}

/** Vietnamese tier word for the health-panel label. */
export const BURN_TIER_NAME: Record<BurnTier, string> = {
  mild: 'nhẹ',
  moderate: 'vừa',
  severe: 'nặng',
};

/**
 * Pick the body part a fresh burn lands on — the same part weights
 * as a zombie hit (medical.ts MED.partWeight: torso most likely).
 */
export function rollBurnPart(rng: () => number): BodyPart {
  const parts: BodyPart[] = ['torso', 'armL', 'armR', 'legL', 'legR'];
  const total = parts.reduce((s, p) => s + MED.partWeight[p], 0);
  let r = rng() * total;
  for (const p of parts) {
    r -= MED.partWeight[p];
    if (r <= 0) return p;
  }
  return 'torso';
}

export interface BurnExposure {
  wound: Wound;
  /** true = a new burn wound was just opened (the scene shows the
   * "bị bỏng!" notice on this, not on every worsening tick) */
  isNew: boolean;
}

/**
 * Apply `gain` severity points of fire exposure to the player: if no
 * unhealed burn exists, open one on a random part at the source's
 * first-touch severity (at least `gain`); otherwise worsen the worst
 * unhealed burn by `gain` (capped at BURN_MAX_SEVERITY). A burn
 * never starts the Knox infection (addBurnWound does not roll it).
 * Returns the wound and whether it is new.
 */
export function applyBurnExposure(
  s: MedicalState,
  source: BurnSource,
  gain: number,
  nowMin: number,
  rng: () => number,
): BurnExposure {
  const existing = s.wounds.filter((w) => w.type === 'burn' && w.heal < 100);
  if (existing.length === 0) {
    const part = rollBurnPart(rng);
    const severity = Math.max(burnFirstSeverity(source), gain);
    const wound = addBurnWound(s, part, nowMin, severity);
    return { wound, isNew: true };
  }
  let worst = existing[0];
  for (const w of existing) {
    if ((w.severity ?? 0) > (worst.severity ?? 0)) worst = w;
  }
  worst.severity = Math.min(
    BURN_MAX_SEVERITY,
    (worst.severity ?? BURN_MIN_SEVERITY) + gain,
  );
  return { wound: worst, isNew: false };
}
