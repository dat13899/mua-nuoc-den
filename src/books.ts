// GĐ13 — Skill books (Project Zomboid, faithfully).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Every learnable skill has 5 book volumes: Beginner (levels 1–2),
//   Intermediate (3–4), Advanced (5–6), Expert (7–8), Master (9–10).
//   Reading the volume that matches your current level gives an XP
//   multiplier (x3) for that skill until you outgrow its range; a book
//   for a range you already passed gives nothing.
// - The multiplier applies while the level you are working TOWARD
//   (current level + 1) is inside the volume's range. So the Beginner
//   book (1–2) boosts XP at levels 0 and 1, the Intermediate book
//   (3–4) at levels 2 and 3, ..., the Master book (9–10) at levels 8
//   and 9. At level 10 (cap) no book helps.
// - You may read a volume AHEAD of your level (Zomboid lets you read
//   ahead); the multiplier only starts applying once your level
//   reaches its range. Reading a volume you already outgrew does
//   nothing — the scene refuses to start it.
// - Books are NOT consumed by reading (Zomboid: you keep the book).
//   What is remembered is a per-skill bitmask of the volumes read.
// - Reading takes game time (20–40 game-minutes by volume, flat).
//   It is a timed action: moving or being hit cancels it, but the
//   pages already read are kept (progress is a fraction per book
//   item, saved with the run) and the next read resumes from there.
// - Only the 11 learnable skills have books. Zomboid has no books for
//   Strength / Fitness / Sprinting / Sneaking / Lightfooted (they are
//   trained by doing, not by reading), and neither do we. GĐ15 adds
//   the 3 GĐ14 skills (Electrical, Metalworking, Tailoring) to the
//   original 8 — same 5 volumes, same rules, no new mechanics.

import { SKILL_NAME, type SkillId } from './skills';

// The book item data (which skills have books, volume names, def ids)
// lives in items.ts — the item catalogue — so the item defs can be
// built without an import cycle (skills.ts -> vehicles.ts -> items.ts).
// Callers import the item data from items.ts and the mechanics from here.

/** XP multiplier while a matching book is active (Zomboid: x3). */
export const BOOK_XP_MULTIPLIER = 3;

/** Level range a volume covers, inclusive [min, max] (1–2 … 9–10). */
export function bookVolumeRange(volume: number): [number, number] {
  const v = Math.max(1, Math.min(5, Math.floor(volume)));
  return [2 * v - 1, 2 * v];
}

/**
 * The volume whose range contains the level being worked toward
 * (`level + 1`), or null at the level cap (10 — no book helps).
 * Level 0 → volume 1, level 2 → volume 2, level 9 → volume 5.
 */
export function bookVolumeForLevel(level: number): number | null {
  if (level < 0 || level >= 10) return null;
  return Math.floor((level + 1 + 1) / 2);
}

/** Game-minutes to read one volume, flat per volume (Zomboid: bigger books take longer). */
export function bookReadMinutes(volume: number): number {
  const v = Math.max(1, Math.min(5, Math.floor(volume)));
  return 15 + 5 * v; // 20 / 25 / 30 / 35 / 40
}

/**
 * Volumes read, per skill, as a bitmask: bit (volume - 1) set means
 * that volume has been read. Stored as a plain number so it survives
 * save/load as JSON. Unknown skills / volumes read as 0 (not read).
 */
export type BooksRead = Partial<Record<SkillId, number>>;

export function freshBooksRead(): BooksRead {
  return {};
}

/** Has this exact volume been read already? */
export function isBookRead(read: BooksRead, skill: SkillId, volume: number): boolean {
  const bits = read[skill] ?? 0;
  return (bits & (1 << (volume - 1))) !== 0;
}

/** Mark a volume read (mutates the record, like gainXp mutates skills). */
export function markBookRead(read: BooksRead, skill: SkillId, volume: number): void {
  read[skill] = (read[skill] ?? 0) | (1 << (volume - 1));
}

/**
 * The volume currently boosting this skill's XP (null = none). The
 * book for the level being worked toward must have been read.
 */
export function activeBookVolume(read: BooksRead, skill: SkillId, level: number): number | null {
  const vol = bookVolumeForLevel(level);
  if (vol === null) return null;
  return isBookRead(read, skill, vol) ? vol : null;
}

/** XP multiplier for a skill at a level (3 with the matching book read, else 1). */
export function bookXpMultiplier(read: BooksRead, skill: SkillId, level: number): number {
  return activeBookVolume(read, skill, level) !== null ? BOOK_XP_MULTIPLIER : 1;
}

/** Human-readable book title. Shows the level range, not the volume
 *  name — the range is what the player needs to decide whether to
 *  read it, and it is also the only format short enough for the
 *  330px inventory label column (the longest title, "Sách Nông
 *  nghiệp 9–10", is 21 chars; the volume-name form was 30).
 *  e.g. "Sách Mộc 1–2", "Sách Nông nghiệp 7–8". */
export function bookTitle(skill: SkillId, volume: number): string {
  const [lo, hi] = bookVolumeRange(Math.max(1, Math.min(5, volume)));
  return `Sách ${SKILL_NAME[skill]} ${lo}–${hi}`;
}
