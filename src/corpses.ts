// GĐ13 — Corpse loot (Project Zomboid: dead zombies leave lootable
// corpses). Pure TypeScript (no Phaser) so it can be unit-checked
// from node.
//
// Zomboid rules followed here:
// - A dead zombie leaves a CORPSE on the ground. It is a body, not a
//   zombie: it cannot be attacked, it does not count toward the living
//   population, it is not pulled by noise (helicopter / gunshots),
//   and killing the zombie that made it counted the kill exactly once
//   (at death, not when the corpse rots).
// - The corpse holds a small loot roll, made ONCE at death: a dead
//   survivor's pockets — food, bandages, a few rounds, rarely a
//   weapon, and sometimes the key to a nearby car (Zomboid: the
//   dead often carry the key to the car they drove).
// - Corpses ROT: after 12 game-hours the body is gone (Zomboid:
//   corpses decay and vanish). They are also capped (100) — when
//   the cap is hit the oldest rots first — so a long run can never
//   accumulate corpses forever.
// - A corpse is looted through the SAME container panel as furniture
//   / crates / car trunks (the scene wires it into containerItems /
//   containerTitle) — there is no second inventory UI.

import { ITEM_DEFS, makeItem, type ItemInstance } from './items';
import type { ZombieType } from './zombies';

/** A dead zombie's body on the ground (scene-owned, saved). */
export interface Corpse {
  /** stable id (survives array filters — the open-corpse reference
   * is an id, never an index, because rot/cap removal shifts indices) */
  id: number;
  x: number;
  y: number;
  /** what kind of zombie died (drives the loot roll + the panel title) */
  type: ZombieType;
  /** tattered shirt / pants colours, copied from the zombie */
  shirt: number;
  pants: number;
  /** pose variety (which side the head lies on) */
  seed: number;
  /** absolute game-minute the zombie died (rot is measured from here) */
  bornMin: number;
  /** the loot roll, made once at death — taking items mutates this */
  loot: ItemInstance[];
}

/** Game-minutes a corpse lasts before it rots away (12 game-hours). */
export const CORPSE_ROT_MIN = 12 * 60;
/** Hard cap on corpses in the world (oldest rots first past this). */
export const CORPSE_MAX = 100;
/** E reach for looting a corpse (m) — same as furniture containers. */
export const CORPSE_LOOT_REACH = 2;
/** A car key only drops for a car this close to the death (m). */
export const CORPSE_KEY_RADIUS = 50;

/** Panel title for a corpse of this type. */
export function corpseTitle(type: ZombieType): string {
  if (type === 'runner') return 'Xác zombie (chạy)';
  if (type === 'crawler') return 'Xác zombie (bò)';
  return 'Xác zombie';
}

/** True when the corpse has rotted away at this game-minute. */
export function corpseExpired(c: Corpse, clockMin: number): boolean {
  return clockMin - c.bornMin >= CORPSE_ROT_MIN;
}

/**
 * Remove rotten corpses and enforce the cap. Returns the kept corpses
 * and the ids that were removed (the scene closes the loot panel when
 * the open corpse is among them). Pure — the scene applies the result.
 */
export function sweepCorpses(
  corpses: Corpse[],
  clockMin: number,
): { kept: Corpse[]; removedIds: number[] } {
  const removedIds: number[] = [];
  const kept = corpses.filter((c) => {
    const gone = corpseExpired(c, clockMin);
    if (gone) removedIds.push(c.id);
    return !gone;
  });
  // cap: oldest rots first (earliest bornMin, then lowest id)
  while (kept.length > CORPSE_MAX) {
    let oi = 0;
    for (let i = 1; i < kept.length; i++) {
      if (
        kept[i].bornMin < kept[oi].bornMin ||
        (kept[i].bornMin === kept[oi].bornMin && kept[i].id < kept[oi].id)
      ) {
        oi = i;
      }
    }
    removedIds.push(kept[oi].id);
    kept.splice(oi, 1);
  }
  return { kept, removedIds };
}

// --- the drop table ----------------------------------------------------------
// One roll per corpse (0-1 items). Category weights — Zomboid-plausible:
// the dead carry what they had on them: snacks, a bandage, a few
// rounds, rarely a weapon, sometimes a car key. A runner (a survivor
// who died fast and well-equipped) rolls twice and keeps the better
// category — slightly better loot, same table, no extra items.
const CAT_W = {
  carKey: 15,
  food: 30,
  medical: 20,
  ammo: 10,
  weapon: 3,
  nothing: 22,
} as const;
type CorpseCat = keyof typeof CAT_W;
/** Better categories first (the runner's keep-better rule). */
const CAT_RANK: Record<CorpseCat, number> = {
  weapon: 5,
  ammo: 4,
  carKey: 3,
  medical: 2,
  food: 1,
  nothing: 0,
};

interface SubPick {
  id: string;
  w: number;
  min: number;
  max: number;
}

const FOOD_PICKS: SubPick[] = [
  { id: 'chips', w: 4, min: 1, max: 1 },
  { id: 'canned_food', w: 4, min: 1, max: 1 },
  { id: 'bread', w: 3, min: 1, max: 1 },
  { id: 'apple', w: 2, min: 1, max: 2 },
  { id: 'water', w: 3, min: 1, max: 1 },
  // GĐ56: the dead carry what they had on them — a smoker's pockets
  // often hold a few cigarettes (stackable: 1-2 smokes, not a pack)
  { id: 'cigarettes', w: 3, min: 1, max: 2 },
];

const MEDICAL_PICKS: SubPick[] = [
  { id: 'bandage', w: 5, min: 1, max: 2 },
  { id: 'alcohol', w: 3, min: 1, max: 1 },
  { id: 'painkillers', w: 2, min: 1, max: 1 },
];

const AMMO_PICKS: SubPick[] = [
  { id: 'ammo_9mm', w: 5, min: 4, max: 10 },
  { id: 'ammo_shell', w: 3, min: 2, max: 4 },
  { id: 'ammo_308', w: 2, min: 2, max: 4 },
];

const WEAPON_PICKS: SubPick[] = [
  { id: 'knife', w: 4, min: 1, max: 1 },
  { id: 'hammer', w: 3, min: 1, max: 1 },
  { id: 'bat', w: 2, min: 1, max: 1 },
  { id: 'stick', w: 2, min: 1, max: 1 },
  // a dead cop / survivor's pistol — rare, like the wardrobe roll
  { id: 'pistol_9mm', w: 1, min: 1, max: 1 },
];

function pickWeighted(rng: () => number, picks: SubPick[]): SubPick {
  const total = picks.reduce((s, p) => s + p.w, 0);
  let roll = rng() * total;
  for (const p of picks) {
    roll -= p.w;
    if (roll <= 0) return p;
  }
  return picks[picks.length - 1];
}

function rollCategory(rng: () => number, canKey: boolean): CorpseCat {
  // the car key is only in the table when an eligible car is nearby;
  // its weight is dropped (not re-rolled) otherwise
  const entries = (Object.keys(CAT_W) as CorpseCat[]).filter((c) => c !== 'carKey' || canKey);
  const total = entries.reduce((s, c) => s + CAT_W[c], 0);
  let roll = rng() * total;
  for (const c of entries) {
    roll -= CAT_W[c];
    if (roll <= 0) return c;
  }
  return entries[entries.length - 1];
}

function makeLootFor(cat: CorpseCat, rng: () => number, carIdx: number | null): ItemInstance[] {
  if (cat === 'nothing') return [];
  if (cat === 'carKey') {
    if (carIdx === null) return [];
    const key = makeItem('car_key');
    key.carIdx = carIdx;
    return [key];
  }
  const picks =
    cat === 'food' ? FOOD_PICKS : cat === 'medical' ? MEDICAL_PICKS : cat === 'ammo' ? AMMO_PICKS : WEAPON_PICKS;
  const picked = pickWeighted(rng, picks);
  const n = picked.min + Math.floor(rng() * (picked.max - picked.min + 1));
  const def = ITEM_DEFS[picked.id];
  if (def?.stackable) return [makeItem(picked.id, undefined, n)];
  const out: ItemInstance[] = [];
  for (let k = 0; k < n; k++) {
    const inst = makeItem(picked.id);
    if (def?.isGun && def.magSize) {
      // a found gun is loaded half the time (same rule as rollLoot)
      inst.ammo = rng() < 0.5 ? 1 + Math.floor(rng() * def.magSize) : 0;
    }
    out.push(inst);
  }
  return out;
}

/**
 * Roll one corpse's loot. `carIdx` is the index of an eligible nearby
 * car (locked, key not in the ignition, key not yet found) or null
 * when there is none — the key category is then out of the table.
 * Runners roll twice and keep the better category (same table, one
 * item max); shamblers and crawlers roll once.
 */
export function rollCorpseLoot(
  type: ZombieType,
  rng: () => number,
  carIdx: number | null,
): ItemInstance[] {
  const canKey = carIdx !== null;
  if (type === 'runner') {
    const a = rollCategory(rng, canKey);
    const b = rollCategory(rng, canKey);
    const best = CAT_RANK[a] >= CAT_RANK[b] ? a : b;
    return makeLootFor(best, rng, carIdx);
  }
  return makeLootFor(rollCategory(rng, canKey), rng, carIdx);
}
