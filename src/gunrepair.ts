// GĐ82 — Donor-gun repair (vanilla Project Zomboid B42).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// This REPLACES the GĐ69 gun-cleaning kit, which was a MOD mechanic
// (Brita's / Universal Gun Repair style kits). Vanilla B42 has NO
// cleaning kit and NO cleaning action: a worn gun is repaired by
// combining it with a second gun of the SAME family — right-click the
// damaged gun, Repair, donor gun consumed. GĐ71 did the same rework
// for skill magazines (flat XP was a mod mechanic; vanilla magazines
// teach recipes); this phase does it for guns.
//
// VANILLA NUMBERS — verified against the live guides (checked
// 2026-12-07; all three agree, B42.19–B42.22):
// - projectzom.com/gun-attachments.html (B42.22): "Vanilla guns are
//   not fixed with duct tape, glue or a repair kit. Instead you
//   combine two guns: right-click the damaged gun and pick Repair,
//   using a donor gun of the same family. The donor is destroyed,
//   but its parts, magazine and loaded rounds go back into your
//   inventory." | "JS-2000, Sawed-off JS-2000, JS-3T: Aiming 2 |
//   Double Barrel Shotgun: 2 | Pistols and revolvers: 3 | MSR788,
//   MSR7T: 4 | MSR700, L92, L94: 4 | M16, M1A, JS-14, Trapper
//   Carbine: 5" | "The first repair restores about 50% of missing
//   condition, the second about 20% and later ones about 10% (one
//   source). Each Aiming level above the requirement adds about 5%,
//   up to 25%, and lowers the failure chance, which is about 5% at
//   the minimum level."
// - pzfans.com/how-to-repair-weapons-in-project-zomboid/ (B42.21):
//   same table (shotguns 2, pistols/revolvers 3, MSR/L9x rifles 4,
//   assault rifles 5) + "The first donor listed restores 50% of the
//   missing condition, the second 20% and the rest 10%. Each
//   *successful* repair divides that by one more (failed gun repairs
//   don't count). Each Aiming level above the requirement adds 5%,
//   up to 25%."
// - wiki.eso-ui.com (JS-3T Tactical Shotgun): "Repairing it needs
//   Aiming 2 and another JS-3T, a JS-2000 Shotgun or a Sawed-off
//   JS-2000 for parts."
//
// HOW THIS GAME MAPS THE VANILLA TABLE (3 gun families + 2 homemade):
// - Shotgun family (Aiming 2): shotgun_12g + shotgun_sawed — the
//   vanilla JS-2000 + Sawed-off JS-2000 pairing, either may donate
//   to either (eso-ui: "another JS-3T, a JS-2000 or a Sawed-off
//   JS-2000 for parts").
// - Pistol family (Aiming 3): pistol_9mm + zip_gun — both 9mm.
//   Vanilla pistols need the SAME MODEL as donor; here the homemade
//   zip gun is a crude 9mm, so it counts as the same 9mm family
//   (self-chosen simplification — the game has one pistol per
//   calibre, and same-model-only would make the zip gun unrepairable
//   forever since it is the only one of its kind).
// - Rifle family (Aiming 4): rifle_308 alone — donor must be another
//   rifle_308 (vanilla MSR/L9x rule: same model).
// - No assault rifles exist in this game, so Aiming 5 has no family.
//
// DELIBERATE SIMPLIFICATIONS (documented, not silent):
// - NO failure chance and NO +5%-per-level bonus. Vanilla rolls
//   ~5% failure at the minimum level (each level above cuts 5%)
//   and adds ~5% restore per level above the requirement (cap
//   +25%). This phase keeps the flat 50/20/10 the brief asked for,
//   so the player can predict the result exactly from the repair
//   count shown in the bag label. The gate (Aiming 2/3/4) is still
//   the vanilla one.
// - Repair XP: vanilla publishes no XP figure for gun repair
//   (guns are outside the Maintenance system; Aiming XP normally
//   comes from shooting). This phase grants 5 Aiming XP per
//   successful repair (SKILL_XP.aimingRepair — the same as crafting
//   a zip gun, and the same shape as the game's other repair jobs:
//   mechanicsWindow 8, mechanicsRepair 10). Self-chosen, not
//   vanilla.
// - The donor's loaded rounds go back into the inventory (vanilla:
//   "its parts, magazine and loaded rounds go back into your
//   inventory"). The scene refunds them through Inventory.add — a
//   full bag drops the rounds at the player's feet instead of
//   losing them (same rule as butcher yield).
// - A broken gun (condition 0) CAN be repaired back — same as the
//   old cleaning behaviour (a broken gun was saved by cleaning);
//   vanilla does not forbid repairing a 0-condition gun either.
// - A jammed gun keeps its jam after repair: repair restores
//   condition only; clear the jam with R as usual (the old item
//   label comment already recorded this for cleaning, and it still
//   holds).

import { jamChance } from './firearms';
import type { Inventory, ItemInstance } from './items';
import { ITEM_DEFS } from './items';
import { isGunInst } from './firearms';

/** Gun families — by calibre, like the vanilla JS-2000 family. */
export type GunFamily = 'pistol' | 'shotgun' | 'rifle';

/** Aiming level vanilla requires to repair each family (see header). */
export const GUN_REPAIR_AIMING: Record<GunFamily, number> = {
  shotgun: 2,
  pistol: 3,
  rifle: 4,
};

/** Vietnamese family name, for gates and notices. */
export const GUN_FAMILY_NAME: Record<GunFamily, string> = {
  pistol: 'súng lục',
  shotgun: 'súng săn',
  rifle: 'súng trường',
};

/** Which defIds belong to each family (homemade guns join by calibre). */
export const GUN_FAMILY_MEMBERS: Record<GunFamily, string[]> = {
  pistol: ['pistol_9mm', 'zip_gun'],
  shotgun: ['shotgun_12g', 'shotgun_sawed'],
  rifle: ['rifle_308'],
};

/** Seconds (real time) one repair takes as a timed action — the same
 * 5s the old cleaning action used (vanilla publishes no time; the
 * scale matches smoking / washing, and the donor is only spent on
 * COMPLETION, like every other timed action). */
export const GUN_REPAIR_TIME_SEC = 5;

/**
 * Fraction of the MISSING condition restored by each successful
 * repair, by repair count: 1st 50%, 2nd 20%, 3rd+ 10% (vanilla).
 */
export const GUN_REPAIR_FRACTIONS = [0.5, 0.2, 0.1] as const;

/** Restore fraction for a gun that has already been repaired `n` times. */
export function repairRestoreFrac(repairs: number): number {
  const n = Math.max(0, Math.floor(repairs));
  if (n <= 0) return GUN_REPAIR_FRACTIONS[0];
  if (n === 1) return GUN_REPAIR_FRACTIONS[1];
  return GUN_REPAIR_FRACTIONS[2];
}

/** The family a gun def belongs to (null when the def is not a gun). */
export function gunFamilyOf(defId: string): GunFamily | null {
  if (GUN_FAMILY_MEMBERS.pistol.includes(defId)) return 'pistol';
  if (GUN_FAMILY_MEMBERS.shotgun.includes(defId)) return 'shotgun';
  if (GUN_FAMILY_MEMBERS.rifle.includes(defId)) return 'rifle';
  return null;
}

/** Successful repairs already done on this gun (undefined = never
 * repaired — old saves load as 0, like the `lined` tailoring flag). */
export function repairsDone(gun: ItemInstance): number {
  const n = gun.repairs;
  if (typeof n !== 'number' || !Number.isFinite(n)) return 0;
  return Math.max(0, Math.floor(n));
}

/**
 * The first valid donor for `target` in the inventory: a gun of the
 * same family, a DIFFERENT instance. Same model first (a second
 * pistol_9mm donates to a pistol_9mm before the zip gun does —
 * closest to the vanilla same-model rule), then any other family
 * member. Null when no donor exists.
 */
export function findDonorGun(inv: Inventory, target: ItemInstance): ItemInstance | null {
  const family = gunFamilyOf(target.defId);
  if (!family) return null;
  let fallback: ItemInstance | null = null;
  for (const it of inv.items) {
    if (it === target || !isGunInst(it)) continue;
    if (gunFamilyOf(it.defId) !== family) continue;
    if (it.defId === target.defId) return it;
    if (!fallback) fallback = it;
  }
  return fallback;
}

/**
 * Gate for a donor repair: null when the repair can start, otherwise
 * the Vietnamese reason to show as a notice. A broken gun
 * (condition 0) CAN be repaired back — repair is how you save it.
 */
export function canRepairGun(
  gun: ItemInstance | null | undefined,
  donor: ItemInstance | null | undefined,
  aimingLv: number,
): string | null {
  if (!isGunInst(gun)) return 'Cần một khẩu súng để gộp';
  if (gun.condition >= 100) return 'Súng đã như mới — không cần gộp';
  if (!donor || !isGunInst(donor)) return 'Cần một khẩu súng cùng họ trong túi để làm súng donor';
  if (donor === gun) return 'Không thể gộp một khẩu súng với chính nó';
  const family = gunFamilyOf(gun.defId);
  if (!family) return 'Cần một khẩu súng để gộp';
  if (gunFamilyOf(donor.defId) !== family) {
    return `Súng donor phải cùng họ — ${GUN_FAMILY_NAME[family]} chỉ gộp với ${GUN_FAMILY_NAME[family]}`;
  }
  const req = GUN_REPAIR_AIMING[family];
  if (aimingLv < req) return `Cần Ngắm bắn ${req} để gộp ${GUN_FAMILY_NAME[family]} (đang có ${aimingLv})`;
  return null;
}

export interface RepairGunResult {
  /** Condition before the repair. */
  before: number;
  /** Condition after the repair (capped at 100). */
  after: number;
  /** Condition points restored. */
  restored: number;
  /** Fraction of the missing condition this repair restored. */
  frac: number;
  /** Successful repairs on this gun after this one (1 = first). */
  repairs: number;
  /** Jam chance per shot before (0..0.2). */
  jamBefore: number;
  /** Jam chance per shot after. */
  jamAfter: number;
  /** Rounds loaded in the donor's magazine (refunded to the bag). */
  donorAmmo: number;
  /** Ammo def id of the donor's rounds ('' when the donor was empty). */
  donorAmmoId: string;
}

/**
 * Apply one donor repair: restore frac(repairs) of the MISSING
 * condition (capped at 100) and count one more successful repair on
 * the gun. The caller removes the donor from the inventory and
 * refunds its loaded rounds. Mutates the gun instance, like
 * consumeRounds.
 */
export function repairGun(gun: ItemInstance, donor: ItemInstance): RepairGunResult {
  const before = Math.max(0, Math.min(100, gun.condition));
  const frac = repairRestoreFrac(repairsDone(gun));
  const restored = (100 - before) * frac;
  const after = Math.min(100, before + restored);
  gun.condition = after;
  gun.repairs = repairsDone(gun) + 1;
  const donorAmmo = Math.max(0, Math.floor(donor.ammo ?? 0));
  // Ammo id comes from the donor's own def (single source of truth
  // in items.ts) — never a hardcoded copy of the calibre table.
  const donorAmmoId = donorAmmo > 0 ? (ITEM_DEFS[donor.defId]?.ammoId ?? '') : '';
  return {
    before,
    after,
    restored: after - before,
    frac,
    repairs: gun.repairs,
    jamBefore: jamChance(before),
    jamAfter: jamChance(after),
    donorAmmo,
    donorAmmoId,
  };
}
