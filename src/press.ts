// GĐ62 — Newspapers, skill magazines & alarm clocks (Project Zomboid).
// GĐ71 — Magazines reworked to vanilla recipe magazines (see below).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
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
//   magazine in this game teaches 1–2 NEW recipes (see
//   MAGAZINE_RECIPES below) that exist nowhere else — reading is the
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

import { SKILL_NAME, type SkillId } from './skills';
import { MAGAZINE_SKILLS, MAGAZINE_TITLES, magazineDefId } from './items';

/** Game-minutes to read one newspaper (short read — self-chosen). */
export const NEWSPAPER_READ_MIN = 10;

/** Game-minutes to read one magazine (between a newspaper and a book volume). */
export const MAGAZINE_READ_MIN = 20;

/**
 * GĐ71 — what each skill's magazine teaches. The recipe ids here
 * MUST match Recipe.magazine in crafting.ts / food.ts (COOK_RECIPES)
 * — check_press asserts both directions. Vanilla grounding per
 * magazine (see the header): carpentry ← Wilderness Survival
 * (fire-hardened spear); cooking ← Hanoi dishes (self-chosen — B42
 * has no cooking magazine, but the pattern "magazine teaches a
 * recipe" is vanilla); firstAid ← Wilderness Survival (grind herbs
 * into poultices); farming ← Farmers Guide (self-chosen: no bird
 * pests / barbed wire is already a colony trap, so the slot is a
 * quick-compost recipe); fishing ← Angler USA (rod + rod repair);
 * mechanics ← garage equipment (self-chosen: a fire extinguisher —
 * vanilla has no mechanics-magazine recipe that fits this game's
 * repair system, which already covers engine/body/tires/battery/
 * brakes); aiming ← improvised firearm (self-chosen Hanoi 1993);
 * reloading ← vanilla "Saw off Shotgun" (shotgun + saw); electrical
 * ← "How to Use Generators" (self-chosen extension: assemble a
 * generator from parts — vanilla only teaches connecting one);
 * metalworking ← smithing titles (forged blades); tailoring ←
 * self-chosen (vanilla has no tailoring magazine; magazine armour
 * needs an armour system this game does not have).
 */
export const MAGAZINE_RECIPES: Partial<Record<SkillId, string[]>> = {
  carpentry: ['spear_fire'],
  cooking: ['cook_fish_soup', 'cook_fried_rice'],
  firstAid: ['poultice_herb'],
  farming: ['compost_quick'],
  fishing: ['rod_craft', 'rod_repair'],
  mechanics: ['fire_extinguisher'],
  aiming: ['zip_gun'],
  reloading: ['shotgun_sawed'],
  electrical: ['generator_craft'],
  metalworking: ['knife_steel', 'axe_steel'],
  tailoring: ['sleeping_bag', 'sweater_knit'],
};

/** Recipe ids taught by one skill's magazine (a copy — never mutate). */
export function recipesTaughtBy(skill: SkillId): string[] {
  return [...(MAGAZINE_RECIPES[skill] ?? [])];
}

/** Which skill's magazine teaches this recipe, or null (a recipe
 *  anyone can learn from skill level alone). */
export function magazineForRecipe(recipeId: string): SkillId | null {
  for (const skill of MAGAZINE_SKILLS) {
    if (MAGAZINE_RECIPES[skill]?.includes(recipeId)) return skill;
  }
  return null;
}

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
