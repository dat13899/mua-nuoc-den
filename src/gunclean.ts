// GĐ69 — Gun cleaning (Project Zomboid-style, with one honest caveat).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// AUDIT (what GĐ11 built, what was missing):
// - A gun's condition (0-100) wears per shot — pistol 0.4 / shotgun
//   0.6 / rifle 0.3 (wearPerShot in items.ts, applied in
//   MapScene.shoot()). At 0 the gun breaks and is unequipped.
// - Jam chance is a function of condition (firearms.ts jamChance):
//   0% at condition >= 50, then (50 - condition) * 0.004 per shot —
//   10% per shot at condition 25, 20% at condition 0. A jammed gun
//   cannot fire until cleared (R, ~2s at Reloading 0).
// - NOTHING could restore a gun's condition before GĐ69: a worn gun
//   was a countdown to a broken gun. This phase adds the restore.
//
// VANILLA CAVEAT — read this before "fixing" the design:
// Vanilla Project Zomboid B42 has NO gun cleaning kit and NO cleaning
// action (projectzom.com/gun-attachments.html, B42.22; pzfans.com
// "How to Repair Weapons", B42.21): "There is no vanilla cleaning
// action or cleaning kit in Build 42. Cleaning kits, rust and dirt
// systems come from mods." Vanilla guns are repaired by combining
// two guns of the SAME family — right-click the damaged gun, Repair,
// donor gun consumed. The first repair restores about 50% of the
// missing condition, the second about 20%, later ones about 10%,
// gated by Aiming (shotgun family 2, pistols 3, rifles 4-5).
// Cleaning kits (Brita's, Universal Gun Repair, ...) are a MOD
// mechanic — like the flat-XP VHS tapes (GĐ45b) and the flat-XP skill
// magazines (GĐ62), which this game also implements as mod-style
// systems. This phase follows the brief (a reusable cleaning kit)
// and documents the vanilla difference HERE so the parent can decide
// later whether to rework cleaning into donor-gun repair. Do not
// silently "correct" this to donor repair without that decision.
//
// The kit (this phase's design — self-chosen, no vanilla numbers
// exist to copy):
// - One kit = 10 cleans (GUNCLEAN_USES_PER_KIT), 0.5 kg. No separate
//   gun-oil item: like the mod kits, the kit already contains oil +
//   cloth + rod, so one item does the whole job.
// - One clean = +20 condition (GUNCLEAN_RESTORE_PER_CLEAN), capped
//   at 100. The jam chance falls automatically because jamChance is
//   a function of condition: a gun at 25 (10% jam/shot) cleans to 45
//   (2% jam/shot); a gun at 0 cleans to 20 (12% jam/shot).
// - Cleaning is a 5-second timed action (~2 game-minutes, the same
//   scale as smoking / washing) — interrupted like any timed action,
//   and the kit is only spent on COMPLETION (cancelling costs
//   nothing, like every other timed action).
// - Cleaning is maintenance, not combat: it is NOT on the R chain
//   (R stays bandage > car repair > reload / clear jam). It is done
//   from the bag panel ("Lau súng" button on a worn gun) or by using
//   the kit itself (U) while a gun is equipped.

import { jamChance } from './firearms';
import type { Inventory, ItemInstance } from './items';
import { isGunInst } from './firearms';

/** Item def id of the cleaning kit (defined in items.ts). */
export const GUNCLEAN_KIT_ID = 'gun_cleaning_kit';

/** Cleans one kit lasts (self-chosen — no vanilla number exists). */
export const GUNCLEAN_USES_PER_KIT = 10;

/** Condition restored by one clean, capped at 100 (self-chosen). */
export const GUNCLEAN_RESTORE_PER_CLEAN = 20;

/** Seconds (real time) one clean takes as a timed action — the same
 * scale as smoking (2 game-min) / washing (3 game-min). */
export const GUNCLEAN_TIME_SEC = 5;

/** Remaining cleans on a kit instance (undefined = a fresh kit). */
export function kitUsesLeft(inst: ItemInstance): number {
  const u = inst.uses;
  if (typeof u !== 'number' || !Number.isFinite(u)) return GUNCLEAN_USES_PER_KIT;
  return Math.max(0, Math.floor(u));
}

/** The first cleaning kit in the inventory with a clean left (null
 * when the player has none — a spent kit is removed on its last
 * clean, so a kit with 0 uses left should not be lying around). */
export function findCleaningKit(inv: Inventory): ItemInstance | null {
  for (const it of inv.items) {
    if (it.defId === GUNCLEAN_KIT_ID && kitUsesLeft(it) > 0) return it;
  }
  return null;
}

/**
 * Gate for cleaning: null when the clean can start, otherwise the
 * Vietnamese reason to show as a notice. A broken gun (condition 0)
 * CAN be cleaned back — cleaning is exactly how you save it.
 */
export function canCleanGun(gun: ItemInstance | null | undefined, kit: ItemInstance | null | undefined): string | null {
  if (!isGunInst(gun)) return 'Cần một khẩu súng để lau';
  if (gun.condition >= 100) return 'Súng đã như mới — không cần lau';
  if (!kit || kit.defId !== GUNCLEAN_KIT_ID) return 'Cần bộ vệ sinh súng trong túi';
  if (kitUsesLeft(kit) <= 0) return 'Bộ vệ sinh súng đã hết — tìm bộ mới';
  return null;
}

export interface CleanGunResult {
  /** Condition before the clean. */
  before: number;
  /** Condition after the clean (capped at 100). */
  after: number;
  /** Jam chance per shot before (0..0.2). */
  jamBefore: number;
  /** Jam chance per shot after. */
  jamAfter: number;
  /** Cleans left on the kit after this one (0 = the kit is spent). */
  usesLeft: number;
}

/**
 * Apply one clean: +20 condition on the gun (capped at 100), -1 use
 * on the kit. The caller removes the kit from the inventory when
 * usesLeft hits 0. Mutates both instances, like consumeRounds.
 */
export function cleanGun(gun: ItemInstance, kit: ItemInstance): CleanGunResult {
  const before = Math.max(0, Math.min(100, gun.condition));
  const after = Math.min(100, before + GUNCLEAN_RESTORE_PER_CLEAN);
  gun.condition = after;
  const usesLeft = kitUsesLeft(kit) - 1;
  kit.uses = usesLeft;
  return {
    before,
    after,
    jamBefore: jamChance(before),
    jamAfter: jamChance(after),
    usesLeft,
  };
}
