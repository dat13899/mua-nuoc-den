// GĐ70 — Full fishing: bait, rod wear, species by skill / hour / season.
//
// AUDIT (read from the real code before writing anything):
// - GĐ5 already had the basics: a rod is required, 1 worm is consumed
//   on the cast (even on cancel — Zomboid-faithful), 3 fish (roach /
//   carp / catfish, static weights 0.5 / 0.3 / 0.2), dawn/dusk +20%
//   bite chance, +3% per Fishing level, Outdoorsman +10%, 12 XP per
//   catch / 2 XP per empty cast, worms dug with a trowel (1-3, 75%),
//   Fisherman starts with rod + 2 worms. Worms are ALSO trap bait
//   (GĐ15) — that use is untouched.
// - What was MISSING (this phase):
//   (1) Rod durability — a rod lasted forever. B42 wears the LINE
//       during the fight (red arc); a snapped line leaves a "rod
//       without line", a makeshift rod breaks into a stick (pzfans
//       B42.21). This game has one rod item (no separate line/hook),
//       so the line+rod are abstracted into ONE rod condition that
//       wears per caught fish — documented here, not vanilla-exact.
//   (2) Species by skill — the old roll picked from the same 3 fish
//       at every level. B42 caps the heaviest species by Fishing
//       level (pindrop B42.22.2: L0 1.4 kg, L2 1.9, L4 2.3, L5 2.8,
//       L6 4.5, L7 9, L8 27, L10 45 kg) and shifts the small/medium/
//       big mix with level (L0 95/5/0 ... L10 10/40/50).
//   (3) Species by hour — the old roll ignored the hour for species.
//       B42: catfish are night feeders (Blue Catfish "Night bite",
//       pindrop) and carp bite twice as often at midday (pzguide,
//       with corn bait — toned to x1.5 here since the game uses
//       worms, documented below).
//   (4) Season — the old roll ignored it. B42: winter (Nov–Feb)
//       cuts fish availability ~20% (scalacube; pzfans: cold air
//       cuts bites, x0.25 at -10 C). The game applies it as a flat
//       x0.8 bite multiplier in winter months.
// - NOT done: separate line/hook items, lures, nets, spearfishing,
//   trash catches (B42 has them; the game's empty cast already
//   covers the "nothing" outcome), chum, fish stock per spot.

/** Rod condition lost per CAUGHT fish (self-chosen — no vanilla
 * number to copy: B42 wears the line per fight, not the rod per
 * catch; 5% means 20 catches per rod, about a week of steady
 * fishing. An empty cast wears nothing: only a fighting fish
 * strains the line. */
export const ROD_WEAR_PER_CATCH = 5;

/** Wear a rod by one catch: returns the new condition and whether
 * the rod just broke (condition <= 0 — the scene removes it). */
export function wearRod(condition: number): { condition: number; broken: boolean } {
  const next = Math.max(0, condition - ROD_WEAR_PER_CATCH);
  return { condition: next, broken: next <= 0 };
}

/**
 * B42 heaviest-species cap by Fishing level (pindrop B42.22.2):
 * L0 1.4, L2 1.9, L4 2.3, L5 2.8, L6 4.5, L7 9, L8 27, L10 45 kg.
 * Odd levels interpolate between the published rows.
 */
export const LEVEL_CAP_KG: readonly number[] = [
  1.4, 1.4, 1.9, 2.0, 2.3, 2.8, 4.5, 9, 27, 27, 45,
];

export function levelCapKg(fishingLevel: number): number {
  const lv = Math.max(0, Math.min(10, Math.floor(fishingLevel)));
  return LEVEL_CAP_KG[lv];
}

export type FishSize = 'small' | 'medium' | 'big';

/**
 * B42 small / medium / big size mix by Fishing level (pindrop
 * B42.22.2 rows at 0/2/4/5/6/8/10, interpolated for odd levels):
 * L0 95/5/0, L2 75/24/1, L4 60/30/10, L5 48/40/12, L6 35/45/20,
 * L8 20/40/40, L10 10/40/50.
 */
export const SIZE_ODDS: readonly (readonly [number, number, number])[] = [
  [0.95, 0.05, 0],
  [0.85, 0.14, 0.01],
  [0.75, 0.24, 0.01],
  [0.68, 0.27, 0.05],
  [0.6, 0.3, 0.1],
  [0.48, 0.4, 0.12],
  [0.35, 0.45, 0.2],
  [0.28, 0.42, 0.3],
  [0.2, 0.4, 0.4],
  [0.15, 0.4, 0.45],
  [0.1, 0.4, 0.5],
];

export function sizeOdds(fishingLevel: number): readonly [number, number, number] {
  const lv = Math.max(0, Math.min(10, Math.floor(fishingLevel)));
  return SIZE_ODDS[lv];
}

/** Roll a catch size from the level's odds (one rng draw). */
export function rollFishSize(rng: () => number, fishingLevel = 0): FishSize {
  const [s, m] = sizeOdds(fishingLevel);
  const r = rng();
  if (r < s) return 'small';
  if (r < s + m) return 'medium';
  return 'big';
}

/**
 * Fishing XP by size. B42: base XP is twice the fish's length in cm,
 * so bigger fish level you faster (pzfans B42.21). The game's flat
 * 12 XP per catch (GĐ7) is the small-fish rate; medium x1.5, big x2
 * (self-chosen, documented).
 */
export const FISHING_XP_BY_SIZE: Record<FishSize, number> = {
  small: 12,
  medium: 18,
  big: 24,
};

/** Vietnamese size adjective for the catch notice ('' = no word). */
export function sizeAdjective(size: FishSize): string {
  return size === 'small' ? 'nhỏ' : size === 'big' ? 'lớn' : '';
}

/**
 * Species weight factor by hour of day. Catfish are night feeders
 * (B42 Blue Catfish "Night bite", pindrop): x2 at night and at
 * dawn/dusk, x0.5 at midday (10:00-16:00). Carp bite best at midday
 * (pzguide: 2x for carp at midday with corn bait — x1.5 here, since
 * the game fishes with worms, not corn). Roach and crucian carp are
 * day fish and take no factor.
 */
export function speciesHourFactor(fishId: string, hour: number): number {
  if (fishId === 'fish_catfish') {
    if (hour >= 20 || hour < 5) return 2;
    if (hour >= 5 && hour < 8) return 2; // dawn
    if (hour >= 17 && hour < 20) return 2; // dusk
    if (hour >= 10 && hour < 16) return 0.5;
    return 1;
  }
  if (fishId === 'fish_carp') {
    if (hour >= 10 && hour < 16) return 1.5;
    return 1;
  }
  return 1;
}

/** Winter months (Dec–Feb) — B42 cuts fish availability ~20%. */
export function isWinterMonth(month: number): boolean {
  return month === 12 || month === 1 || month === 2;
}

/** Bite-chance multiplier for the season (1 outside winter). */
export function seasonBiteMult(month: number): number {
  return isWinterMonth(month) ? 0.8 : 1;
}
