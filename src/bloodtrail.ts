// GĐ76: blood trail of a wounded animal (Project Zomboid Build 42).
//
// B42 hunting guides (pzguide.com/hunting, gamers.wiki B42 hunting
// guide — the same sources GĐ74/GĐ75 used):
//   - "Shooting an animal does not drop it on the spot. It flees
//     and leaves a blood trail to the corpse. How far it runs
//     depends on the animal and on your Aiming skill"
//   - "A shot deer usually runs. Follow the blood trail to find
//     it."
//   - "A shot deer usually runs" + "Butcher on the spot" — the
//     trail is the tracking mechanic: the drops sit on the ground
//     where the animal actually ran, and a carcass lies where it
//     finally dies, so following the drops leads to the body.
//
// What B42 does NOT publish (and this phase chooses, marked as own
// numbers below): how far apart the drops are, how long blood stays
// visible, and whether blood loss alone can kill. The choices fit
// the game's existing numbers:
//   - Drop spacing: a lightly wounded animal (HP >= 30% of max)
//     leaves 1 drop per 2 m fled; a severely wounded one (HP < 30%)
//     bleeds harder — 1 drop per 1 m, bigger and darker. A pistol
//     round (35 dmg) leaves a deer at 5/40 HP (12.5%): heavy trail.
//     A knife slash (12 dmg) leaves it at 28/40 HP (70%): light.
//   - Lifetime: 30 game-minutes (75 real seconds at 0.4 game-min
//     per real second). Long enough to follow a deer that bolted
//     out of sight, short enough that the ground does not stay
//     bloody forever; blood dries, so drops fade as they age and
//     vanish at 30 min. Sleeping advances the clock 10x, so a trail
//     left at dusk is gone by morning — as it should be.
//   - Bleed-out: ONLY severe wounds bleed out, at 1 HP per
//     game-minute. A deer at 5 HP dies ~5 game-min (~12 real
//     seconds) after the shot if you do not finish it; a rabbit at
//     2 HP dies in ~2 game-min. A lightly wounded animal does NOT
//     bleed out — the wound is superficial, it survives if it
//     escapes (so a deer you only nicked with a knife does not
//     mysteriously die in the bushes; you have to hunt it down).
//     Bleeding runs in every state (fleeing or calmed-down
//     wandering) — blood loss does not stop because the animal sat
//     down — but drops are only left while FLEEING, i.e. while the
//     animal is actually running away (the brief's rule: the trail
//     marks the flight path).
//
// SCOPE: rabbits + deer only (the GĐ74/GĐ75 animals). The GĐ13
// zombie-corpse blood pools (corpses.ts) and the GĐ60 player blood
// (blood.ts) are UNTOUCHED — this module never imports or writes
// either of them. The trail is ambient wildlife state like the
// animals themselves: it is NOT saved (a fresh zone has no trail;
// a load starts with a clean ground — see the scene).

/** One drop of blood on the ground, left by a fleeing wounded animal. */
export interface BloodDrop {
  /** stable id (only used to keep the list ordered — drops are never
   * looked up by id) */
  id: number;
  x: number;
  y: number;
  /** absolute game-minute the drop fell (age is clockMin - bornMin) */
  bornMin: number;
  /** true when the animal was severely wounded (< 30% HP) when the
   * drop fell: denser spacing, bigger and darker drops */
  heavy: boolean;
}

/** Light wound (HP >= 30% of max): 1 drop per this many metres fled. */
export const BLOODTRAIL_DROP_EVERY_M = 2;
/** Severe wound (HP < 30% of max): 1 drop per this many metres fled. */
export const BLOODTRAIL_DROP_EVERY_M_HEAVY = 1;
/** HP fraction below which a wound counts as severe. */
export const BLOODTRAIL_HEAVY_HP_FRAC = 0.3;
/** Game-minutes a drop stays visible before it dries away. */
export const BLOODTRAIL_LIFETIME_MIN = 30;
/** Hard cap on drops in the world (oldest dries first past this) —
 * a fleeing deer at 7 m/s drops ~1/m, so 60 drops is ~60 m of
 * trail, more than one flight path ever needs. */
export const BLOODTRAIL_CAP = 60;
/** Blood lost per game-minute by a severely wounded animal. */
export const BLOODTRAIL_BLEED_PER_MIN = 1;
/** Ground radius (metres) of a light drop — smaller than a zombie
 * corpse's blood pool (GĐ13, r 0.25–0.6), bigger than a rain puddle. */
export const BLOODTRAIL_DROP_RADIUS_M = 0.16;
/** Ground radius (metres) of a heavy drop. */
export const BLOODTRAIL_DROP_RADIUS_M_HEAVY = 0.3;
/** Alpha of a fresh light drop (fades with age — see dropAlpha). */
export const BLOODTRAIL_DROP_ALPHA = 0.5;
/** Alpha of a fresh heavy drop. */
export const BLOODTRAIL_DROP_ALPHA_HEAVY = 0.8;
/** A drop never fades below this fraction of its fresh alpha before
 * the sweep removes it — it stays findable until it dries away. */
export const BLOODTRAIL_FADE_FLOOR = 0.3;

/** True when the animal is wounded at all (HP below its max). */
export function isWounded(hp: number, maxHp: number): boolean {
  return hp > 0 && hp < maxHp;
}

/** True when the wound is severe (HP below 30% of max) — heavy
 * drops + bleed-out. Exactly 30% is NOT severe (the boundary is
 * strict, like the moodle thresholds). */
export function isSeverelyWounded(hp: number, maxHp: number): boolean {
  return hp > 0 && hp < maxHp * BLOODTRAIL_HEAVY_HP_FRAC;
}

/** Drop spacing in metres for this wound: 1 m when severe, 2 m when
 * light. Dead or unwounded animals never drop (spacing is only read
 * for a wounded, living animal — see stepBloodTrail). */
export function dropSpacingM(hp: number, maxHp: number): number {
  return isSeverelyWounded(hp, maxHp)
    ? BLOODTRAIL_DROP_EVERY_M_HEAVY
    : BLOODTRAIL_DROP_EVERY_M;
}

/** Ground radius (metres) of a drop of this weight. */
export function dropRadiusM(heavy: boolean): number {
  return heavy ? BLOODTRAIL_DROP_RADIUS_M_HEAVY : BLOODTRAIL_DROP_RADIUS_M;
}

/** Alpha of a drop of this weight at this age (game-minutes since it
 * fell): full when fresh, fading linearly toward the fade floor as
 * it dries; at/past the lifetime it is 0 (the sweep has removed it
 * by then — this only guards the drawing code). */
export function dropAlpha(heavy: boolean, ageMin: number): number {
  const fresh = heavy ? BLOODTRAIL_DROP_ALPHA_HEAVY : BLOODTRAIL_DROP_ALPHA;
  if (ageMin <= 0) return fresh;
  if (ageMin >= BLOODTRAIL_LIFETIME_MIN) return 0;
  const frac = 1 - ageMin / BLOODTRAIL_LIFETIME_MIN;
  return fresh * (BLOODTRAIL_FADE_FLOOR + (1 - BLOODTRAIL_FADE_FLOOR) * frac);
}

/** True when this drop has dried away at this game-minute. */
export function dropExpired(d: BloodDrop, clockMin: number): boolean {
  return clockMin - d.bornMin >= BLOODTRAIL_LIFETIME_MIN;
}

/**
 * Remove dried drops (and enforce the cap, oldest first). Pure —
 * the scene applies the result. The cap is enforced after the
 * expiry filter so a burst of fresh drops never evicts a drop that
 * is still wet.
 */
export function sweepBloodTrail(drops: BloodDrop[], clockMin: number): BloodDrop[] {
  const kept = drops.filter((d) => !dropExpired(d, clockMin));
  while (kept.length > BLOODTRAIL_CAP) kept.shift();
  return kept;
}

/**
 * Leave drops for the distance a wounded animal just fled. `a` is
 * the animal (its `trailDist` accumulator carries the leftover
 * distance from the previous step, so drops land exactly every
 * spacing metres even when the animal moves in 0.1 m frame steps).
 * Drops are pushed onto `drops` (the cap drops the oldest one when
 * it is exceeded) and the next drop id is returned. Dead or
 * unwounded animals leave nothing; a wounded animal that is NOT
 * fleeing leaves nothing either (the caller only calls this while
 * the animal is fleeing — the trail marks the flight path).
 * `rng` jitters each drop by up to ±0.15 m so the trail looks like
 * splatter, not a dotted line.
 */
export function stepBloodTrail(
  drops: BloodDrop[],
  a: { x: number; y: number; hp: number; trailDist: number },
  maxHp: number,
  movedM: number,
  clockMin: number,
  nextId: number,
  rng: () => number = Math.random,
): number {
  if (!isWounded(a.hp, maxHp)) return nextId;
  const spacing = dropSpacingM(a.hp, maxHp);
  a.trailDist += movedM;
  while (a.trailDist >= spacing) {
    a.trailDist -= spacing;
    drops.push({
      id: nextId++,
      x: a.x + (rng() - 0.5) * 0.3,
      y: a.y + (rng() - 0.5) * 0.3,
      bornMin: clockMin,
      heavy: isSeverelyWounded(a.hp, maxHp),
    });
    if (drops.length > BLOODTRAIL_CAP) drops.shift();
  }
  return nextId;
}

/**
 * Blood loss for one step: a severely wounded animal loses
 * BLOODTRAIL_BLEED_PER_MIN HP per game-minute (`dtMin` is the
 * game-minutes this step covered — the scene passes
 * dt * SURVIVAL.minPerRealSec). Light wounds and unwounded animals
 * lose nothing; a dead animal stays dead. Returns the new HP
 * (possibly <= 0 — the caller kills the animal then).
 */
export function bleedHp(hp: number, maxHp: number, dtMin: number): number {
  if (!isSeverelyWounded(hp, maxHp)) return hp;
  return hp - BLOODTRAIL_BLEED_PER_MIN * dtMin;
}
