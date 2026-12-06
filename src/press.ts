// GĐ62 — Newspapers, skill magazines & alarm clocks (Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid grounding — read the notes, because one of the three items
// below is NOT vanilla:
// - NEWSPAPER: vanilla B41/B42 literature. Magazines and newspapers
//   "are only good for reducing your boredom, not your depression"
//   (Steam community guide), and the PZWiki magazine pages say
//   "Reading it lowers boredom and stress". No published boredom
//   figure for a newspaper, so the relief is self-chosen and small:
//   −10 boredom / −5 unhappiness / −5 stress — a short 10-minute
//   read, less than this game's book / TV / VHS entertainment relief
//   (−25/−15/−10 in moodles.ts). Read once; re-reads do nothing.
// - MAGAZINE: HONEST NOTE — vanilla B42 magazines are RECIPE
//   magazines (Magazine: Herbalist / The Farmers Guide / The Hunter
//   ...) that teach recipes and ease boredom/stress; there is NO
//   vanilla magazine that grants flat skill XP. Flat-XP "skill
//   literature" is the popular mod convention (W Patrick's Skill
//   Literature). This phase implements the briefed design anyway —
//   one magazine per learnable skill, read once for a small flat XP
//   (25 = 1/4 of a VHS tape's 100), capped at level 3 (the same B42
//   Maximum Media XP Level as VHS), and NOT multiplied by the book
//   ×3 (a deliberate choice: unlike VHS, where B42 multiplies media
//   XP by the book multiplier, a magazine stays the small flat
//   reward). The vanilla distinction is recorded here so a later
//   phase can rework magazines into recipe magazines if wanted.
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

import { SKILL_NAME, type SkillId } from './skills';
import { MAGAZINE_SKILLS, MAGAZINE_TITLES, magazineDefId } from './items';

/** Game-minutes to read one newspaper (short read — self-chosen). */
export const NEWSPAPER_READ_MIN = 10;

/** Flat XP for finishing one magazine (1/4 of a VHS tape — see header). */
export const MAGAZINE_XP = 25;

/** Game-minutes to read one magazine (between a newspaper and a book volume). */
export const MAGAZINE_READ_MIN = 20;

/** B42 media cap, same as VHS: no media XP for a skill at/above this level. */
export const MAGAZINE_MAX_LEVEL = 3;

/** Alarm clock: settable wake-hour range (brief; default = the game's 07:00 wakeHour). */
export const ALARM_HOUR_MIN = 4;
export const ALARM_HOUR_MAX = 10;
export const ALARM_DEFAULT_HOUR = 7;

/** Zomboid sleep bounds: never < 3h, never > 16h asleep. */
export const ALARM_MIN_SLEEP_MIN = 3 * 60;
export const ALARM_MAX_SLEEP_MIN = 16 * 60;

/** Alarm ring noise radius in metres (Zomboid: 15 tiles). */
export const ALARM_NOISE_RADIUS = 15;

/** Human-readable magazine title, e.g. "Tạp chí Nấu ăn ngon". Titles
 *  are short show names so the longest inventory label still fits
 *  the 330px column (like the VHS titles — see check_press). */
export function magazineTitle(skill: SkillId): string {
  return `Tạp chí ${MAGAZINE_TITLES[skill] ?? SKILL_NAME[skill]}`;
}

/** Def id -> skill for magazines, or null for non-magazine defs. */
const MAGAZINE_DEF_TO_SKILL: Record<string, SkillId> = {};
for (const skill of MAGAZINE_SKILLS) MAGAZINE_DEF_TO_SKILL[magazineDefId(skill)] = skill;

/** Which skill a def id is a magazine for (null when it is not one). */
export function magazineSkillOf(defId: string): SkillId | null {
  return MAGAZINE_DEF_TO_SKILL[defId] ?? null;
}

/**
 * Which skills' magazines have been read, as a set of flags. Stored
 * as a plain object so it survives save/load as JSON.
 */
export type MagazinesRead = Partial<Record<SkillId, boolean>>;

export function freshMagazinesRead(): MagazinesRead {
  return {};
}

/** Has this skill's magazine been read already? */
export function isMagazineRead(read: MagazinesRead, skill: SkillId): boolean {
  return read[skill] === true;
}

/** Mark a skill's magazine read (mutates the record, like markVhsWatched). */
export function markMagazineRead(read: MagazinesRead, skill: SkillId): void {
  read[skill] = true;
}

/**
 * XP for finishing a magazine: MAGAZINE_XP, unless the magazine was
 * already read (re-reads give nothing) or the skill is at/above the
 * media cap (B42: level 3).
 */
export function magazineXpFor(skill: SkillId, level: number, read: MagazinesRead): number {
  if (isMagazineRead(read, skill)) return 0;
  if (level >= MAGAZINE_MAX_LEVEL) return 0;
  return MAGAZINE_XP;
}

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

// --- save ------------------------------------------------------------------
/** GĐ62 save: the newspaper read flag, per-skill magazine read flags,
 *  interrupted-read progress per press def id, and the last wake hour
 *  set on the alarm clock (null = no alarm set). */
export interface PressSave {
  newspaperRead: boolean;
  magazinesRead: Partial<Record<string, boolean>>;
  progress: Record<string, number>;
  alarmHour: number | null;
}

export function freshPressSave(): PressSave {
  return { newspaperRead: false, magazinesRead: {}, progress: {}, alarmHour: null };
}

/** Sanitize a loaded save (old saves have no `press` field → fresh;
 *  bad flags are dropped, progress is clamped to 0..1, and an alarm
 *  hour outside 04:00–10:00 becomes "no alarm"). */
export function pressFromSave(v: PressSave | undefined): PressSave {
  if (!v) return freshPressSave();
  const magazinesRead: Partial<Record<string, boolean>> = {};
  if (v.magazinesRead && typeof v.magazinesRead === 'object') {
    for (const [k, val] of Object.entries(v.magazinesRead)) {
      if (val === true) magazinesRead[k] = true;
    }
  }
  const progress: Record<string, number> = {};
  if (v.progress && typeof v.progress === 'object') {
    for (const [k, val] of Object.entries(v.progress)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        progress[k] = Math.max(0, Math.min(1, val));
      }
    }
  }
  const ah = v.alarmHour;
  return {
    newspaperRead: v.newspaperRead === true,
    magazinesRead,
    progress,
    alarmHour:
      typeof ah === 'number' &&
      Number.isInteger(ah) &&
      ah >= ALARM_HOUR_MIN &&
      ah <= ALARM_HOUR_MAX
        ? ah
        : null,
  };
}
