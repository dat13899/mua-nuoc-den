// GĐ14 — Metalworking (Kim khí), Zomboid-style welding.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Metalworking is the welding skill (Zomboid: Metalworking 0-10).
//   It governs welding steel plates onto doors, welding car bodies
//   back together, and crafting metal weapons. XP is earned BY DOING
//   (a plate welded on, a body welded, a weapon forged).
// - Steel plates (Zomboid: metal barricades) are the tough version
//   of wooden planks: one plate is 60 HP + 6 per Metalworking level —
//   exactly twice a wooden plank (30 + 3 per Carpentry level) at the
//   same skill level. Fewer fit on a door (2 steel plates vs 4 wood
//   planks) and each one costs 2 metal sheets + a gas canister — the
//   weld consumes propane (Zomboid: a propane tank feeds the torch).
// - Welding a car body (Zomboid: body repair needs Metalworking +
//   a welding torch + a propane tank + metal sheets) restores more
//   condition than patching it with scrap (Mechanics): 15 + 3 per
//   Metalworking level vs 10 + 2 per Mechanics level — but it costs
//   a rarer kit, so the scrap repair stays as the cheap fallback.
// - The welding torch is a TOOL (kept, not consumed); the gas
//   canister is the consumable — one per weld (plate / body repair /
//   forged weapon), the same "1 unit per can" abstraction as the
//   gasoline cans (GĐ8).
// - Workshop loot (gara / xưởng): this map has NO industrial or
//   warehouse buildings in its OSM data (the pipeline maps those
//   tags to the 'industrial' category when they exist), so the
//   workshop source is the buildings the codebase already treats as
//   workplaces — 'commercial' or 'industrial' (the same predicate
//   interior.ts uses for its open-plan shop floors). 23 commercial
//   buildings on this map; 0 industrial.

export const METAL = {
  /** HP of one welded steel plate at Metalworking 0 (wooden plank: 30) */
  plateHpBase: 60,
  /** +HP per Metalworking level (wooden plank: +3/level) */
  plateHpPerLevel: 6,
  /** max steel plates per door (wooden planks: 4) */
  maxPlates: 2,
  /** metal sheets consumed per plate */
  sheetsPerPlate: 2,
  /** gas canisters consumed per weld (plate / body repair / weapon) */
  gasPerWeld: 1,
  /** metal sheets consumed per weld body repair */
  sheetsPerWeldRepair: 1,
  /** Metalworking level needed to weld a plate on (L1) */
  plateLevel: 1,
  /** Metalworking level needed to weld a car body (L2) */
  weldRepairLevel: 2,
  /** body condition restored by one weld repair, at the gate level */
  weldRepairBase: 15,
  /** +body condition per Metalworking level */
  weldRepairPerLevel: 3,
  /** base seconds to weld one plate on (wooden plank: 3s — welding
   * is slower, skilled work) */
  weldTimeSec: 8,
  /** base seconds to cut one plate off (wooden plank: 2s) */
  unplateTimeSec: 6,
  /** metal sheets returned when a plate is cut off (the other sheet
   * was consumed by the weld — Zomboid returns the sheets, not the
   * gas; here one sheet is lost to the weld) */
  sheetsReturnedPerPlate: 1,
} as const;

/** HP of one steel plate at `metalworkingLevel` (60 + 6/level). */
export function metalPlateHpForLevel(metalworkingLevel: number): number {
  const lv = Math.max(0, Math.min(10, Math.floor(metalworkingLevel)));
  return METAL.plateHpBase + METAL.plateHpPerLevel * lv;
}

/** Welding work gets faster with Metalworking: -5% / level (floor x0.5)
 * — the same curve as carpentryTimeMult / mechanicsTimeMult. */
export function metalworkingTimeMult(metalworkingLevel: number): number {
  return Math.max(0.5, 1 - 0.05 * metalworkingLevel);
}

/** Body condition restored by one weld repair (15 + 3/level). */
export function weldBodyRepairAmount(metalworkingLevel: number): number {
  return METAL.weldRepairBase + METAL.weldRepairPerLevel * metalworkingLevel;
}

/** True when the level can weld a plate onto a door (Metalworking 1). */
export function canWeldPlate(metalworkingLevel: number): boolean {
  return metalworkingLevel >= METAL.plateLevel;
}

/** True when the level can weld a car body (Metalworking 2). */
export function canWeldRepair(metalworkingLevel: number): boolean {
  return metalworkingLevel >= METAL.weldRepairLevel;
}

/**
 * Is this building a workshop (gara / xưởng) — the source of welding
 * gear? The codebase already treats 'commercial' or 'industrial' as
 * the workplace category (interior.ts: open-plan shop floors); the
 * OSM pipeline maps building=industrial / warehouse to 'industrial'.
 * This map has 23 commercial + 0 industrial buildings.
 */
export function isWorkshopBuilding(cat: string): boolean {
  return cat === 'commercial' || cat === 'industrial';
}
