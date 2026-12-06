// GĐ14 — Tailoring (May vá), kỹ năng thứ 16 (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Tailoring is learned BY DOING: ripping fabric (sheets, t-shirts,
//   ripped fabric) gives a little XP; mending / lining / sewing a bag
//   give more. The gates are level 1 to mend, level 2 to sew a cloth
//   bag, level 3 to add lining (Zomboid: padding a garment takes
//   skill; a beginner can only patch holes).
// - Clothing has condition 0-100 (the item's `condition` field, the
//   same durability scale weapons use). A zombie hit that wounds you
//   can also tear the outer layer you wear: a bite tears it most, a
//   scratch least. Torn clothes insulate less — warmth scales with
//   condition (see effectiveWarmth in items.ts).
// - Mending needs a needle (a tool — it is kept, like Zomboid's) + 1
//   thread (consumed) and restores 30 + 5/level condition. Lining
//   needs 2 cloth + 1 thread and adds +1 warmth, once per garment.
//   A sewn cloth bag holds +8 kg (less than a school bag's +14 —
//   it is a sewn bag, not a manufactured backpack) and uses the
//   normal backpack slot, so it cannot stack with a real backpack.
// - Thread comes from tearing ripped fabric (1 ripped fabric -> 1
//   thread + 1 cloth); cloth comes from ripping sheets / t-shirts
//   (see crafting.ts) and from the same tear. A needle, thread and
//   ripped fabric are wardrobe / shelf / desk loot.

import { Inventory, itemDef, type ItemInstance } from './items';
import { mendRestore } from './skills';
import { removeDefs } from './crafting';

export const TAILORING = {
  /** level needed to mend a torn garment */
  mendLevel: 1,
  /** level needed to sew a cloth bag */
  bagLevel: 2,
  /** level needed to add lining to a garment */
  lineLevel: 3,
  /** real seconds a mend takes (before the Tailoring speed bonus) */
  mendTimeSec: 10,
  /** real seconds lining takes (before the Tailoring speed bonus) */
  lineTimeSec: 15,
  /** thread consumed by one mend */
  mendThread: 1,
  /** cloth consumed by one lining */
  lineCloth: 2,
  /** thread consumed by one lining */
  lineThread: 1,
  /** cloth consumed by one cloth bag (recipe in crafting.ts) */
  bagCloth: 4,
  /** thread consumed by one cloth bag (recipe in crafting.ts) */
  bagThread: 2,
  /** extra kg a sewn cloth bag holds (must match the bag_cloth def) */
  bagCapacity: 8,
  /** warmth added by lining (must match LINED_WARMTH_BONUS in items.ts) */
  lineWarmth: 1,
  /** chance a wound tears the worn outer layer, by wound type */
  tearChance: { scratch: 0.25, laceration: 0.5, bite: 0.8 },
  /** condition lost when a wound tears the garment, by wound type */
  tearAmount: { scratch: [10, 20], laceration: [20, 35], bite: [30, 50] },
} as const;

export type TearWound = 'scratch' | 'laceration' | 'bite';

/**
 * Roll whether a wound tears the worn outer layer, and by how much.
 * Returns the condition lost (0 = no tear). Bites tear most, scratches
 * least — the zombie's teeth catch the cloth where its claws only
 * graze it. The caller applies the loss to the worn outer layer.
 */
export function rollClothTear(wound: TearWound, rng: () => number): number {
  if (rng() >= TAILORING.tearChance[wound]) return 0;
  const [lo, hi] = TAILORING.tearAmount[wound];
  return Math.round(lo + rng() * (hi - lo));
}

// --- mend / line -------------------------------------------------------------
export interface TailorResult {
  ok: boolean;
  reason: string;
}

function countDef(inv: Inventory, defId: string): number {
  let n = 0;
  for (const it of inv.items) if (it.defId === defId) n++;
  return n;
}

/**
 * Can this garment be mended right now? Needs Tailoring 1, a needle
 * (kept), 1 thread (consumed) and a garment that is actually torn.
 */
export function canMend(inv: Inventory, inst: ItemInstance, tailoringLevel: number): TailorResult {
  if (itemDef(inst).kind !== 'clothing') return { ok: false, reason: 'Chỉ vá được quần áo' };
  if (tailoringLevel < TAILORING.mendLevel)
    return { ok: false, reason: `Cần May vá cấp ${TAILORING.mendLevel}` };
  if (!inv.items.includes(inst)) return { ok: false, reason: 'Đồ không còn trong túi' };
  if (inst.condition >= 100) return { ok: false, reason: 'Đồ còn lành, không cần vá' };
  if (countDef(inv, 'needle') < 1) return { ok: false, reason: 'Cần kim may — tìm trong tủ quần áo / kệ' };
  if (countDef(inv, 'thread') < TAILORING.mendThread)
    return { ok: false, reason: 'Cần chỉ may — xé vải rách lấy chỉ' };
  return { ok: true, reason: '' };
}

/**
 * Apply a mend (assumes canMend passed): consume 1 thread, restore
 * 30 + 5/level condition (capped at 100). Returns the condition
 * actually restored.
 */
export function applyMend(inv: Inventory, inst: ItemInstance, tailoringLevel: number): number {
  removeDefs(inv, 'thread', TAILORING.mendThread);
  const before = inst.condition;
  inst.condition = Math.min(100, inst.condition + mendRestore(tailoringLevel));
  return inst.condition - before;
}

/**
 * Can this garment be lined right now? Needs Tailoring 3, 2 cloth + 1
 * thread, and a garment that has not been lined yet (one lining only).
 */
export function canLine(inv: Inventory, inst: ItemInstance, tailoringLevel: number): TailorResult {
  if (itemDef(inst).kind !== 'clothing') return { ok: false, reason: 'Chỉ lót được quần áo' };
  if (tailoringLevel < TAILORING.lineLevel)
    return { ok: false, reason: `Cần May vá cấp ${TAILORING.lineLevel}` };
  if (!inv.items.includes(inst)) return { ok: false, reason: 'Đồ không còn trong túi' };
  if (inst.lined) return { ok: false, reason: 'Đồ đã lót rồi' };
  if (countDef(inv, 'cloth') < TAILORING.lineCloth)
    return { ok: false, reason: `Cần ${TAILORING.lineCloth} vải vụn` };
  if (countDef(inv, 'thread') < TAILORING.lineThread)
    return { ok: false, reason: 'Cần chỉ may — xé vải rách lấy chỉ' };
  return { ok: true, reason: '' };
}

/** Apply a lining (assumes canLine passed): consume 2 cloth + 1 thread, mark lined. */
export function applyLine(inv: Inventory, inst: ItemInstance): void {
  removeDefs(inv, 'cloth', TAILORING.lineCloth);
  removeDefs(inv, 'thread', TAILORING.lineThread);
  inst.lined = true;
}
