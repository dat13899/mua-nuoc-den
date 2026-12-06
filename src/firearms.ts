// GĐ11 — Firearms (Project Zomboid-style).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid reference, adapted to this game's scale (zombie HP 50/45/40,
// katana 25 dmg): guns are POWERFUL but ammo is SCARCE and every shot
// is LOUD (60m — the gunshot noise radius defined in GĐ3, wired in
// MapScene.emitNoise). That tradeoff is the whole point of guns in
// Zomboid: a gun solves one fight and starts the next one.
// - Pistol 9mm (Zomboid M9): 15-round mag, 35 dmg, close-mid range,
//   the police sidearm — the commonest gun on the map.
// - Shotgun 12ga (Zomboid pump shotgun): 6 shells, 6 pellets x 12 dmg
//   up close, devastating at arm's length, falls off fast.
// - Hunting rifle .308 (Zomboid hunting rifle): 5-round mag, 70 dmg,
//   long range, slow bolt-action pace — one shot kills a shambler.
// - Condition 0-100 wears per shot; below 50 the gun can jam (Zomboid:
//   a worn gun jams) and a jammed gun cannot fire until cleared (R, ~2s).
// - Aiming governs hit chance + headshot crit; Reloading governs reload
//   and jam-clear speed (Zomboid: both are real skills).
// - Ammo is stackable: one ItemInstance holds a whole stack (count),
//   like a box of rounds — the inventory has no stack model, so a
//   stack is one instance with count > 1 (see items.ts).
// - Found guns are sometimes loaded (50%: 1..magSize rounds in the
//   magazine) — see rollLoot in items.ts.

import type { GameMap } from './mapData';
import { pointInPoly, distToSegment } from './iso';
import { ITEM_DEFS, type Inventory, type ItemDef, type ItemInstance } from './items';
// GĐ55: the stress gun-accuracy penalty lives in moodles.ts (single
// source of truth, next to the other stress numbers).
import { stressGunPenalty } from './moodles';
import { drunkGunPenalty } from './alcohol';
// The Reloading multiplier lives in skills.ts (single source of truth —
// firearms.ts used to define its own copy, which collided with it in
// check-entry.ts's `export *` and shadowed the skill's value).
import { reloadTimeMult } from './skills';

/** Gun definition ids (the item defs live in items.ts — single source
 * of truth for all item stats, melee included). */
export const GUN_IDS = ['pistol_9mm', 'shotgun_12g', 'rifle_308'] as const;
export type GunId = (typeof GUN_IDS)[number];

/** True when an item def is a gun (has a magazine + ammo type). */
export function isGunDef(def: ItemDef | undefined): boolean {
  return !!def && def.isGun === true && typeof def.ammoId === 'string';
}

/** True when an item instance is a gun (a type guard, so the scene can
 * narrow `equippedWeapon` from `ItemInstance | null` to a gun). */
export function isGunInst(inst: ItemInstance | null | undefined): inst is ItemInstance {
  if (!inst) return false;
  return isGunDef(ITEM_DEFS[inst.defId]);
}

/** The item def of a gun id (undefined when the id is not a gun). */
export function gunDefOf(defId: string): ItemDef | undefined {
  const def = ITEM_DEFS[defId];
  return isGunDef(def) ? def : undefined;
}

/** Rounds currently in the gun's magazine (0 for a fresh / unloaded gun). */
export function gunAmmo(inst: ItemInstance): number {
  return Math.max(0, Math.floor(inst.ammo ?? 0));
}

/** Free slots in the gun's magazine. */
export function magSpace(inst: ItemInstance): number {
  const def = ITEM_DEFS[inst.defId];
  if (!isGunDef(def)) return 0;
  return Math.max(0, (def.magSize ?? 0) - gunAmmo(inst));
}

/** True when the gun needs reloading (mag not full, not jammed). */
export function gunNeedsReload(inst: ItemInstance | null | undefined): boolean {
  return isGunInst(inst) && !inst.jammed && magSpace(inst) > 0;
}

// --- ballistics ----------------------------------------------------------------
export function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(1, v));
}

/**
 * Hit chance for one shot (pistol / rifle): base accuracy at or inside
 * the optimal range, -2.5% per metre beyond it, +4% per Aiming level
 * (Zomboid: Aiming is the whole game), -12% while moving, -15% at
 * 100 panic. Clamped to 5..95% — even a master can miss, even a
 * novice can hit at arm's length.
 */
export function hitChance(
  def: ItemDef,
  dist: number,
  aimingLv: number,
  moving: boolean,
  panic: number,
  /** GĐ55: B42 stress level 0..4 — worse gun accuracy from Agitated
   * up (no published figure; stressGunPenalty in moodles.ts applies
   * −5% per level from level 2). Defaults to 0 (no stress). */
  stressLv = 0,
  /** GĐ65: B42 drunk level 0..4 — worse gun accuracy when drunk
   * (no published figure; drunkGunPenalty in alcohol.ts applies
   * −5% per level, same shape as the stress penalty). Defaults to
   * 0 (sober). */
  drunkLv = 0,
): number {
  const optimal = def.optimalRange ?? 0;
  const beyond = Math.max(0, dist - optimal);
  const raw =
    (def.accuracy ?? 0.5) +
    0.04 * aimingLv -
    0.025 * beyond -
    (moving ? 0.12 : 0) -
    0.15 * clamp01(panic / 100) -
    stressGunPenalty(stressLv) -
    drunkGunPenalty(drunkLv);
  return Math.max(0.05, Math.min(0.95, raw));
}

/**
 * Hit chance for ONE shotgun pellet: the spread forgives a bad aim up
 * close (+20%) but the pattern opens up with distance (-4% per metre
 * beyond the optimal range, on top of the base falloff).
 */
export function pelletHitChance(
  def: ItemDef,
  dist: number,
  aimingLv: number,
  moving: boolean,
  panic: number,
  /** GĐ55: forwarded to hitChance (see above). */
  stressLv = 0,
  /** GĐ65: forwarded to hitChance (see above). */
  drunkLv = 0,
): number {
  const optimal = def.optimalRange ?? 0;
  const beyond = Math.max(0, dist - optimal);
  return Math.max(
    0.05,
    Math.min(0.95, hitChance(def, dist, aimingLv, moving, panic, stressLv, drunkLv) + 0.2 - 0.04 * beyond),
  );
}

/**
 * Damage of one shot (one pellet for a shotgun) at a distance: full
 * inside the optimal range, then -3% per metre, floor 40% — a rifle
 * still hurts at 60m, a shotgun is a peashooter past 12m.
 */
export function damageAtRange(def: ItemDef, dist: number): number {
  const optimal = def.optimalRange ?? 0;
  const beyond = Math.max(0, dist - optimal);
  const mult = Math.max(0.4, 1 - 0.03 * beyond);
  return (def.damage ?? 0) * mult;
}

/** Headshot crit chance: 5% at Aiming 0, +2% per level, cap 25%. */
export function critChance(aimingLv: number): number {
  return Math.min(0.25, 0.05 + 0.02 * aimingLv);
}

/**
 * Jam chance rolled AFTER a shot, from the gun's condition: a fresh
 * gun never jams (condition >= 50), a worn one jams more and more —
 * 10% per shot at condition 25, 20% at condition 0 (Zomboid: keep
 * your gun maintained or it will betray you mid-fight).
 */
export function jamChance(condition: number): number {
  if (condition >= 50) return 0;
  return (50 - condition) * 0.004;
}

/** Seconds to reload this gun at the given Reloading level. */
export function reloadTimeFor(def: ItemDef, reloadingLv: number): number {
  return (def.reloadTime ?? 2) * reloadTimeMult(reloadingLv);
}

/** Seconds to clear a jam at the given Reloading level (base 2s). */
export const CLEAR_JAM_BASE_SEC = 2;
export function clearJamTime(reloadingLv: number): number {
  return CLEAR_JAM_BASE_SEC * reloadTimeMult(reloadingLv);
}

// --- target selection ------------------------------------------------------------
export interface ShotTarget {
  x: number;
  y: number;
  /** metres along the aim ray */
  dist: number;
  /** index into the targets array passed in */
  idx: number;
}

export interface RayTarget {
  x: number;
  y: number;
  /** false = already dying / not a valid target */
  alive: boolean;
}

/**
 * The first live target on the aim ray: within `maxRange`, within
 * 0.8m of the ray line (a zombie is ~0.5m wide — the tolerance is the
 * aim assist), nearest first, and with a clear line of sight (the
 * caller passes losBlocked, which checks buildings / interior walls).
 * Returns null when nothing is on the ray — the shot flies past.
 */
export function selectShotTarget(
  px: number,
  py: number,
  dx: number,
  dy: number,
  maxRange: number,
  targets: RayTarget[],
  blocked: (x1: number, y1: number, x2: number, y2: number) => boolean,
): ShotTarget | null {
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return null;
  const ux = dx / len;
  const uy = dy / len;
  let best: ShotTarget | null = null;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t.alive) continue;
    const rx = t.x - px;
    const ry = t.y - py;
    const along = rx * ux + ry * uy;
    if (along <= 0 || along > maxRange) continue;
    const perp = Math.abs(rx * uy - ry * ux);
    if (perp > 0.8) continue;
    if (best && along >= best.dist) continue;
    if (blocked(px, py, t.x, t.y)) continue;
    best = { x: t.x, y: t.y, dist: along, idx: i };
  }
  return best;
}

/**
 * Touch auto-aim (no mouse on a phone): the nearest live zombie inside
 * the gun's range, preferring the 60-degree cone in front of the
 * player (dot >= 0.5); if nothing is in the cone, the nearest zombie
 * in range in ANY direction (so the ĐÁNH button still does something
 * when a zombie is right behind you). Null when nothing is in range —
 * the touch button does NOT waste a round on empty air.
 */
export function autoAimTarget(
  px: number,
  py: number,
  faceX: number,
  faceY: number,
  maxRange: number,
  targets: RayTarget[],
  blocked: (x1: number, y1: number, x2: number, y2: number) => boolean,
): ShotTarget | null {
  const fl = Math.hypot(faceX, faceY) || 1;
  const fx = faceX / fl;
  const fy = faceY / fl;
  let bestCone: ShotTarget | null = null;
  let bestAny: ShotTarget | null = null;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t.alive) continue;
    const dx = t.x - px;
    const dy = t.y - py;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRange) continue;
    if (blocked(px, py, t.x, t.y)) continue;
    const dot = dist < 0.01 ? 1 : (dx * fx + dy * fy) / dist;
    if (dot >= 0.5 && (!bestCone || dist < bestCone.dist)) {
      bestCone = { x: t.x, y: t.y, dist, idx: i };
    }
    if (!bestAny || dist < bestAny.dist) {
      bestAny = { x: t.x, y: t.y, dist, idx: i };
    }
  }
  return bestCone ?? bestAny;
}

/** One pellet's direction: the aim direction rotated by a random
 * angle inside the spread cone (+/- spreadDeg). */
export function pelletDirection(
  dx: number,
  dy: number,
  spreadDeg: number,
  rng: () => number,
): { x: number; y: number } {
  const a = ((rng() * 2 - 1) * spreadDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

// --- ammo (stacks) ---------------------------------------------------------------
/** Total rounds of one ammo type in the inventory (stacks summed). */
export function ammoRounds(inv: Inventory, ammoId: string): number {
  let n = 0;
  for (const it of inv.items) {
    if (it.defId === ammoId) n += it.count ?? 1;
  }
  return n;
}

/**
 * Remove `n` rounds of one ammo type from the inventory (across stacks,
 * oldest first). Returns how many rounds were actually removed (fewer
 * than n when the player does not have that many).
 */
export function consumeRounds(inv: Inventory, ammoId: string, n: number): number {
  let left = n;
  let removed = 0;
  for (let i = 0; i < inv.items.length && left > 0; i++) {
    const it = inv.items[i];
    if (it.defId !== ammoId) continue;
    const have = it.count ?? 1;
    const take = Math.min(have, left);
    const rest = have - take;
    if (rest <= 0) {
      inv.items.splice(i, 1);
      i--;
    } else {
      it.count = rest;
    }
    left -= take;
    removed += take;
  }
  return removed;
}

// --- loot: police stations ---------------------------------------------------------
/**
 * Buildings that are police stations: a police POI point inside the
 * footprint, or on / within 1m of its boundary (one POI sits exactly
 * on a wall edge — ray casting alone misses it). On the real Hoàng
 * Cầu map this finds exactly 4 buildings (the 5th police POI is a
 * vehicle-registration office with no building within 30m — correctly
 * excluded: an admin office has no armoury). Gun stores do not exist
 * in this OSM data (no `gun` POI kind), so the police stations are
 * THE gun source, plus rare house / car-trunk finds.
 */
export function policeBuildingIndices(map: GameMap): Set<number> {
  const out = new Set<number>();
  for (const poi of map.pois) {
    if (poi.kind !== 'police') continue;
    for (let i = 0; i < map.buildings.length; i++) {
      const b = map.buildings[i];
      if (out.has(i)) continue;
      if (pointInPoly(poi.x, poi.y, b.poly)) {
        out.add(i);
        continue;
      }
      let d = Infinity;
      for (let e = 0; e < b.poly.length; e++) {
        const [x1, y1] = b.poly[e];
        const [x2, y2] = b.poly[(e + 1) % b.poly.length];
        d = Math.min(d, distToSegment(poi.x, poi.y, x1, y1, x2, y2));
      }
      if (d <= 1) out.add(i);
    }
  }
  return out;
}
