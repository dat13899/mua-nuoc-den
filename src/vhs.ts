// GĐ45 — VHS skill tapes (Project Zomboid, faithfully).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here (sources: pzfans.com VHS guide,
// thenerdstash.com VHS guide, culturedvultures.com VHS XP list):
// - B41: a skill VHS grants FLAT XP when watched — 12.5–125 per
//   tape, most tapes 50–100 (Carzone 75, Woodcraft 50–75, The Cook
//   Show 50–100, Tailoring 101 75, Muldraugh AV Club 75, Basic Gun
//   Handling 75 Aiming + 75 Reloading, Exposure Survival E6 125
//   Trapping). Our XP curve is xpForNext(level) = 100*(level+1)
//   (skills.ts), so VHS_XP = 100 is exactly one level at level 0,
//   half a level at level 1, a third at level 2 — "about one level
//   at low levels, fading at higher levels".
// - B42: Maximum Media XP Level = 3 by default (Apocalypse preset):
//   once a skill is at level 3, TV and VHS give no more XP for it.
//   We enforce the same cap (VHS_MAX_LEVEL).
// - One viewing per tape per player: a watched tape gives no XP on
//   replay (B42 tracks per media line; we have one tape per skill,
//   so per-skill is the same thing).
// - Watching needs a TV with power (same condition as the GĐ8 live
//   shows) and takes game time: a tape runs 30 game-minutes, half a
//   60-minute live show. It is a timed action: moving or being hit
//   cancels it, but the minutes already watched are kept (progress
//   is a fraction per tape, saved with the run) and the next watch
//   resumes from there — like books.
// - Tapes are NOT consumed by watching (Zomboid: you keep the tape).
//   What is remembered is which skills' tapes were watched.
// - Only the 11 learnable skills have tapes, like books. Zomboid has
//   no tapes for Strength / Fitness / Sprinting / Sneaking /
//   Lightfooted, and neither do we.

import { SKILL_NAME, type SkillId } from './skills';
import { VHS_SKILLS, VHS_TITLES, vhsDefId } from './items';

/** Flat XP for finishing one tape (see header for the Zomboid grounding). */
export const VHS_XP = 100;

/** Game-minutes one tape runs (half a 60-minute live TV show). */
export const VHS_WATCH_MIN = 30;

/** B42 media cap: no VHS/TV XP for a skill at or above this level. */
export const VHS_MAX_LEVEL = 3;

/** Human-readable tape title, e.g. "Băng VHS: Dạy nấu ăn". Titles
 *  are short show names so the longest inventory label still fits
 *  the 330px column (see check_vhs). */
export function vhsTitle(skill: SkillId): string {
  return `Băng VHS: ${VHS_TITLES[skill] ?? SKILL_NAME[skill]}`;
}

/** Def id -> skill for tapes, or null for non-tape defs. */
const VHS_DEF_TO_SKILL: Record<string, SkillId> = {};
for (const skill of VHS_SKILLS) VHS_DEF_TO_SKILL[vhsDefId(skill)] = skill;

/** Which skill a def id is a tape for (null when it is not a tape). */
export function vhsSkillOf(defId: string): SkillId | null {
  return VHS_DEF_TO_SKILL[defId] ?? null;
}

/**
 * Which skills' tapes have been watched, as a set of flags. Stored
 * as a plain object so it survives save/load as JSON.
 */
export type VhsWatched = Partial<Record<SkillId, boolean>>;

export function freshVhsWatched(): VhsWatched {
  return {};
}

/** Has this skill's tape been watched already? */
export function isVhsWatched(watched: VhsWatched, skill: SkillId): boolean {
  return watched[skill] === true;
}

/** Mark a skill's tape watched (mutates the record, like markBookRead). */
export function markVhsWatched(watched: VhsWatched, skill: SkillId): void {
  watched[skill] = true;
}

/**
 * XP for finishing a tape: VHS_XP, unless the tape was already
 * watched (replays give nothing) or the skill is at/above the
 * media cap (B42: level 3).
 */
export function vhsXpFor(skill: SkillId, level: number, watched: VhsWatched): number {
  if (isVhsWatched(watched, skill)) return 0;
  if (level >= VHS_MAX_LEVEL) return 0;
  return VHS_XP;
}

/**
 * First unwatched tape in the inventory (inventory order), skipping
 * tapes whose skill fails `usable` (the scene passes the media-cap
 * test, so a tape that would give no XP is never offered). `usable`
 * may be omitted to take the first unwatched tape regardless of
 * level. Returns the def id + skill + title so the scene can label
 * the pill without re-deriving anything.
 */
export function firstUnwatchedVhs(
  defIds: string[],
  watched: VhsWatched,
  usable?: (skill: SkillId) => boolean,
): { defId: string; skill: SkillId; title: string } | null {
  for (const defId of defIds) {
    const skill = vhsSkillOf(defId);
    if (skill === null) continue;
    if (isVhsWatched(watched, skill)) continue;
    if (usable && !usable(skill)) continue;
    return { defId, skill, title: vhsTitle(skill) };
  }
  return null;
}
