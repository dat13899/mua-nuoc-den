// GĐ62 — Newspapers, skill magazines & alarm clocks (Project Zomboid).
// GĐ71 — Magazines reworked to vanilla recipe magazines (see below).
// Pure TypeScript so it can be unit-checked from node.
//
// Zomboid grounding:
// - NEWSPAPER: vanilla B41/B42 literature. Magazines and newspapers
//   "are only good for reducing your boredom, not your depression"
//   (Steam community guide), and the PZWiki magazine pages say
//   "Reading it lowers boredom and stress". No published boredom
//   figure for a newspaper, so the relief is self-chosen and small:
//   −10 boredom / −5 unhappiness / −5 stress — a short 10-minute
//   read, less than this game's book / TV / VHS entertainment relief
//   (−25/−15/−10 in moodles.ts). Read once; re-reads do nothing.
// - MAGAZINE (GĐ71, vanilla rework): vanilla B42 magazines are
//   RECIPE magazines — reading one teaches recipes that skill levels
//   alone do not give you (projectzom.com/magazines.html, B42.22;
//   wiki.eso-ui.com magazine pages). The vanilla titles behind this
//   game's 11 skill magazines: Wilderness Survival (Herbalist +
//   poultices, stone blade, fire-hardened spear), The Farmers Guide
//   (scarecrow, barbed wire), Angler USA (fishing rod, rod repair,
//   chum, fishing net), The Hunter / Small Game Hunting (snare, cage
//   and box traps), How to Use Generators (connecting/running
//   generators), The Cheapskate's John Spiral (aerosol/flame/pipe
//   bombs), and the smithing titles (Everyday Smithing, Modern
//   Blacksmithing at Home, Medieval Armory — forged blades). Each
//   magazine in this game teaches 1–2 NEW recipes
//   that exist nowhere else — reading is the
//   only way to learn them, exactly like vanilla. GĐ62 briefly gave
//   magazines a flat 25 XP per read (the popular mod convention, W
//   Patrick's Skill Literature); GĐ71 removes that — magazines give
//   NO XP, only recipes + the usual boredom/stress relief. Where a
//   vanilla recipe has no equivalent in this game's mechanics
//   (scarecrow needs bird pests, barbed wire is already a colony
//   trap built from raw wire, chum needs a bait system), the slot is
//   filled with a Hanoi-1993 adaptation marked self-chosen below.
// - ALARM CLOCK: B42 (projectzom.com/alarms, B42.22) — alarm clocks
//   and digital watches have a settable alarm, and "The alarm also
//   wakes you." Item data: an alarm clock weighs 1.0, sits on bedside
//   tables, rings ~10 seconds with a sound radius of 15 tiles.
//   Zomboid sleep bounds: never less than 3 hours, never more than
//   16 hours asleep. This game wakes at 07:00 by default
//   (crafting.ts SLEEP.wakeHour); with a clock the player picks
//   04:00–10:00 at bedtime and wakes at that hour even if still
//   tired. The ringing alarm is a noise event (15m) — zombies hear
//   it, as in Zomboid.

import { type SkillId } from './skills';
import { MAGAZINE_SKILLS, magazineDefId } from './items';

/** Alarm clock: settable wake-hour range (brief; default = the game's 07:00 wakeHour). */
export const ALARM_HOUR_MIN = 4;
export const ALARM_HOUR_MAX = 10;

/** Zomboid sleep bounds: never < 3h, never > 16h asleep. */
export const ALARM_MIN_SLEEP_MIN = 3 * 60;
export const ALARM_MAX_SLEEP_MIN = 16 * 60;

/** Def id -> skill for magazines, or null for non-magazine defs. */
const MAGAZINE_DEF_TO_SKILL: Record<string, SkillId> = {};
for (const skill of MAGAZINE_SKILLS) MAGAZINE_DEF_TO_SKILL[magazineDefId(skill)] = skill;

/**
 * Absolute in-game minutes to wake at when sleeping at night with an
 * alarm set to `alarmHour` (04:00–10:00, clamped). The next occurrence
 * of that hour, pushed to the following day if it is less than 3h away
 * and clamped to 16h away (Zomboid's sleep bounds — see header).
 * Daytime naps ignore the alarm (the scene falls back to sleepWakeAt).
 */
export function alarmWakeAt(clockMin: number, alarmHour: number): number {
  const h = Math.max(ALARM_HOUR_MIN, Math.min(ALARM_HOUR_MAX, Math.floor(alarmHour)));
  const day = Math.floor(clockMin / 1440);
  let target = day * 1440 + h * 60;
  if (target <= clockMin) target += 1440;
  if (target - clockMin < ALARM_MIN_SLEEP_MIN) target += 1440;
  if (target - clockMin > ALARM_MAX_SLEEP_MIN) target = clockMin + ALARM_MAX_SLEEP_MIN;
  return target;
}
