// Container weight caps, Project Zomboid-style (UI đợt 7 — pure, no
// DOM/three, so node checks can bundle it through check-entry).
//
// Before this, a furniture container held unlimited weight — the [I]
// pane even said so ("(container không giới hạn cân)"), while the
// vehicle trunk ALREADY had a cap (trunkCapacityKg: car 30 /
// motorbike 15 / bicycle 5 kg, vehicles3d.ts). Zomboid treats
// capacity as a base rule of storage; one wardrobe holding infinite
// loot breaks base balance. This module is the same pattern as the
// trunk: a per-kind capacity table + weight/free/fitting helpers,
// wired into storeItemIntoContainer in main3d.ts.
//
// Capacity table (kg) — furniture is bigger than a car trunk (30),
// a corpse is not a warehouse, a supply crate is a big military box:
//   fridge 60 (largest appliance; food + water are heavy) · wardrobe
//   50 (big, clothes are light but fill every shelf) · cupboard 40
//   (large kitchen cabinet) · supplydrop 40 (big military crate) ·
//   shelf 30 / trunk 30 (open shelf / chest, same as a car trunk) ·
//   counter 25 (narrow kitchen counter) · desk 20 (small desk, books
//   + paper are light) · corpse 20 (what a zombie carried: a small
//   bag + clothes, not a warehouse) · trash 10 (street bin — small,
//   mostly light junk; rolled loot over cap stays readable, only
//   STORING more is blocked) · stall 15 (street food stall — a cart
//   holds more than a bin, less than a car trunk).
// Unknown kinds fall back to 30 (a car trunk) so a new kind is never
// unlimited by accident.
//
// Over-cap content (rolled loot, or items stored before this cap
// existed in an old save) stays readable — only STORING more is
// blocked. Nothing here deletes player items.
export const CONTAINER_CAPACITY_KG: Record<string, number> = {
  fridge: 60,
  wardrobe: 50,
  cupboard: 40,
  supplydrop: 40,
  shelf: 30,
  trunk: 30,
  counter: 25,
  desk: 20,
  corpse: 20,
  trash: 10,
  stall: 15,
};

/** Fallback cap for a kind with no table entry (never unlimited). */
export const CONTAINER_DEFAULT_CAP_KG = 30;

/** Capacity of one container of this lootKind, in kg. */
export function containerCapacityKg(lootKind: string): number {
  return CONTAINER_CAPACITY_KG[lootKind] ?? CONTAINER_DEFAULT_CAP_KG;
}

export interface ContainerStack {
  id: string;
  qty: number;
}

/** Total weight (kg) of the stacks currently in a container. */
export function containerWeight(
  items: readonly ContainerStack[],
  weightOf: (id: string) => number,
): number {
  return items.reduce((s, st) => s + weightOf(st.id) * st.qty, 0);
}

/** Free kg left in a container (negative when over cap — old saves). */
export function containerFreeKg(
  lootKind: string,
  items: readonly ContainerStack[],
  weightOf: (id: string) => number,
): number {
  return containerCapacityKg(lootKind) - containerWeight(items, weightOf);
}

/** How many of `qty` × `id` fit into the container's remaining space
 *  (0 when full, `qty` when it all fits, a partial count in between).
 *  Weightless items always fit (they take no space). */
export function containerFittingQty(
  lootKind: string,
  items: readonly ContainerStack[],
  weightOf: (id: string) => number,
  id: string,
  qty: number,
): number {
  if (qty <= 0) return 0;
  const w = weightOf(id);
  if (w <= 0) return qty;
  const free = containerFreeKg(lootKind, items, weightOf);
  if (free <= 0.01) return 0;
  return Math.min(qty, Math.floor((free + 0.01) / w));
}
