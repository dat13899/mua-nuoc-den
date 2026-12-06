// GĐ60 — Blood (Project Zomboid B42, faithfully).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here (checked 2026-12-07: projectzom.com
// hygiene guide B42.22, knoxtoolkit.com/traits B42.18 game files,
// pindrop.gg B42.22 game files, pzfans B42.19/42.20.4 guides):
// - Blood builds up mostly from MELEE combat. Every hit on a zombie
//   can splash the body parts and clothing nearest the strike, and
//   your own bleeding wounds stain the garment over them. Zomboid
//   tracks blood per body part and per garment; this game uses one
//   0–100 body meter (a deliberate simplification — one meter keeps
//   the health panel readable and the save trivial).
// - Bladed weapons spray more blood than blunt ones (axes / katanas /
//   knives slash and spray; a bat or hammer thuds). No published
//   figure exists for the ratio, so bladed kills add ×1.5 — the
//   direction matches Zomboid, the exact number is tuning.
// - Fear of Blood (Hemophobic) is a B42 NEGATIVE trait: +5 points
//   (B42.18 + B42.22 game files — the GĐ7 value of +4 had no cited
//   basis and is corrected here), mutually exclusive with
//   Desensitized. Its effects: stressed when bloody, panic when
//   performing first aid on yourself, cannot treat other players.
//   The panic-on-self-treatment half is ALREADY in this game (GĐ7:
//   +30 panic at every bandage/clean/suture site); the
//   cannot-treat-others half has no system to attach to (this game
//   has no treat-another-player action — co-op only syncs state),
//   so it is skipped with this note. What GĐ60 adds is the third
//   half: stress that grows while bloody. Yosharian's B42 guide notes
//   the threshold to get stressed "isn't too low" — you do not get
//   stressed from a little blood — so the feed starts at 25 blood
//   and scales up with it.
// - Washing yourself: sinks, bathtubs, showers, rain collectors,
//   wells, rivers and lakes all work. No soap is needed to wash your
//   BODY (soap only speeds the job — this game has no soap, so the
//   slower no-soap time is used). Washing takes time. A body wash
//   removes 2 Unhappiness per dirty/bloody body part actually
//   cleaned (pzfans B42) — one body meter here, so a flat −2.
// - Blood does NOT fade on its own: it stays on skin and clothes
//   until washed (no passive decay — the meter only drops to 0 by
//   washing). Rain does NOT wash blood off either (projectzom
//   hygiene guide: "No source confirms that rain washes blood off a
//   character, so do not rely on it") — standing in the rain makes
//   you wet, it does not clean you. Both are deliberate non-decays,
//   documented here so a later phase does not "fix" them by mistake.

/** Tuning (see the module header for the grounding). */
export const BLOOD = {
  /** melee kill: distance bands (m) for the splash */
  meleeCloseM: 1.5,
  meleeNearM: 2.5,
  /** blood gained per melee kill at close range (<= 1.5m) */
  meleeKillCloseBladed: 12,
  meleeKillCloseBlunt: 8,
  /** blood gained per melee kill at near range (1.5–2.5m) */
  meleeKillNearBladed: 8,
  meleeKillNearBlunt: 5,
  /** a stomp kill happens right on top of the zombie */
  stompKill: 10,
  /** gunshot kill: only a point-blank blast splashes (<= 3m) */
  shotCloseM: 3,
  shotKillClose: 4,
  /** run over (inside the car) and burned (blood burns off): none */
  runoverKill: 0,
  fireKill: 0,
  /** your own blood: a scratch / laceration / bite stains you
   * (B42: bleeding wounds stain the garment over them) */
  woundBlood: 5,
  /** Hemophobic stress feed starts here (B42: the threshold "isn't
   * too low" — a little blood does not stress you) */
  fearThreshold: 25,
  /** Hemophobic stress per game-minute at the threshold (25 blood) */
  fearPerMinAtThreshold: 0.1,
  /** Hemophobic stress per game-minute at full blood (100) — slower
   * than a chase (0.8/min, GĐ55): dull stress, not acute danger */
  fearPerMinAtFull: 0.4,
  /** game-minutes for a full-body wash (B42: washing takes time, no
   * published figure; no soap in this game, so the no-soap time) */
  washMinutes: 3,
  /** unhappiness relieved by washing blood off (B42: −2 per bloody
   * body part cleaned — one body meter here, so a flat −2) */
  washUnhappinessRelief: 2,
  /** rain-barrel water spent per wash (same as one bottle) */
  washCollectorUnits: 1,
  /** crossing this level shows the "find water and wash" notice */
  noticeThreshold: 50,
} as const;

/** Edge weapons that slash and spray (bladed) — everything else
 * (hammer, bat, stick, spear, torch, bare hands) counts as blunt.
 * Spears thrust rather than slash, so they use the blunt rate. */
export const BLADED_WEAPONS: readonly string[] = ['knife', 'katana', 'axe'];

/** True when the equipped weapon (def id, null = bare hands) is a
 * bladed weapon that sprays extra blood on a melee kill. */
export function isBladedWeapon(defId: string | null | undefined): boolean {
  if (!defId) return false;
  return BLADED_WEAPONS.includes(defId);
}

/** How a zombie died — only the player's own close kills splash
 * blood on the player ('other' = NPC / guard / siege kills and any
 * death the player did not cause up close). */
export type KillCause = 'melee' | 'stomp' | 'shot' | 'runover' | 'fire' | 'other';

/**
 * Blood gained from one zombie kill. Melee kills splash by distance
 * (close / near / beyond reach) and by weapon (bladed ×1.5); a stomp
 * is point-blank; a point-blank gunshot splashes a little; being run
 * over from inside the car or burning in a fire pool splashes none.
 */
export function bloodGainOnKill(cause: KillCause, distM: number, bladed: boolean): number {
  switch (cause) {
    case 'melee':
      if (distM <= BLOOD.meleeCloseM) return bladed ? BLOOD.meleeKillCloseBladed : BLOOD.meleeKillCloseBlunt;
      if (distM <= BLOOD.meleeNearM) return bladed ? BLOOD.meleeKillNearBladed : BLOOD.meleeKillNearBlunt;
      return 0;
    case 'stomp':
      return BLOOD.stompKill;
    case 'shot':
      return distM <= BLOOD.shotCloseM ? BLOOD.shotKillClose : 0;
    case 'runover':
      return BLOOD.runoverKill;
    case 'fire':
      return BLOOD.fireKill;
    default:
      return 0;
  }
}

/** Blood on the body, 0..100 (0 = clean). */
export interface BloodState {
  level: number;
}

export function freshBloodState(): BloodState {
  return { level: 0 };
}

function clampBlood(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

/** Add blood, clamped to 0..100. */
export function addBlood(level: number, gain: number): number {
  return clampBlood(level + gain);
}

/**
 * Hemophobic stress per game-minute from being bloody. 0 below the
 * threshold; then ramps linearly from fearPerMinAtThreshold (at 25
 * blood) to fearPerMinAtFull (at 100 blood). The caller gates this
 * on the Hemophobic trait — without the trait, blood is only dirt
 * and feeds nothing (B42: only Hemophobic characters get a reliable
 * penalty from blood on their body).
 */
export function bloodFearPerMin(level: number): number {
  const l = clampBlood(level);
  if (l < BLOOD.fearThreshold) return 0;
  const t = (l - BLOOD.fearThreshold) / (100 - BLOOD.fearThreshold);
  return BLOOD.fearPerMinAtThreshold + t * (BLOOD.fearPerMinAtFull - BLOOD.fearPerMinAtThreshold);
}

/** Health-panel line for the blood state (null when clean). */
export function bloodLine(level: number): string | null {
  const l = clampBlood(level);
  if (l <= 0) return null;
  const n = Math.round(l);
  return l >= BLOOD.fearThreshold ? `Dính máu: ${n}% — cần rửa` : `Dính máu: ${n}% (nhẹ)`;
}

/** Guards for starting a wash (mirrors canSmoke in smoking.ts).
 * Standing in water is NOT a block — rivers and lakes are wash
 * sources. Water availability is per-source and checked by the
 * scene (tap = grid water, collector = 1 unit, river/lake = free). */
export function canWashBlood(inp: { blood: number; driving: boolean; chased: boolean }): {
  ok: boolean;
  reason?: string;
} {
  if (inp.blood <= 0) return { ok: false, reason: 'Người đã sạch — không có máu để rửa' };
  if (inp.driving) return { ok: false, reason: 'Không rửa được khi đang lái xe' };
  if (inp.chased) return { ok: false, reason: 'Zombie đang đuổi — rửa sau đi!' };
  return { ok: true };
}

// --- save ------------------------------------------------------------------------

/** JSON shape of the blood state in the save file (RunSave.blood). */
export interface BloodSave {
  level: number;
}

/** Sanitize a loaded save blob into a valid state (old saves have no field → clean). */
export function bloodFromSave(v: unknown): BloodState {
  const out = freshBloodState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { level?: unknown };
  if (typeof o.level === 'number' && Number.isFinite(o.level)) {
    out.level = clampBlood(o.level);
  }
  return out;
}
