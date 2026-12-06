// GĐ66 — Clothing insulation & water resistance (Zomboid B42).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// --- AUDIT (what existed before GĐ66) ---
// Clothing items (src/items.ts, GĐ8): 5 garments, one worn outer
// layer at a time (Inventory.wornOuter) + the clothes you start in
// (0.5 warmth). Warmth points: t-shirt 0.5, jacket 2, sweater 3,
// raincoat 1, áo mưa cánh dơi 0.2. A torn outer layer insulates less
// (effectiveWarmth scales by condition), a lined one +1 (GĐ14
// tailoring). Inventory.warmth() = 0.5 + effective outer warmth,
// and bodyTempTarget already used it in the COLD branch only
// (warmth x 1.5 offsets cold stress). Inventory.waterproof() was a
// BOOLEAN: a raincoat or áo mưa blocked rain wetting 100%.
// What was MISSING vs Zomboid:
//  (1) HEAT: warmth never made you hotter — bodyTempTarget's heat
//      branch (>30C ambient) ignored clothing entirely. Zomboid
//      B42 says the opposite: "High insulation overheats you in
//      warm weather" (projectzom best-clothing, B42.22) and the
//      Hyperthermia moodle's level-1 tip is "Consider wearing less
//      clothing" (pzfans B42.19). GĐ66 adds the heat penalty below.
//  (2) GRADED WATERPROOF: Zomboid gives every garment a Water
//      Resistance % (e.g. Sheriff Deputy Jacket 25%, Military
//      Jacket 55% — wiki.eso-ui.com, B42 item data), not a yes/no.
//      GĐ66 turns `waterproof` into a 0..100 % on the item def:
//      raincoat 100 (unchanged behaviour), áo mưa cánh dơi 80 (the
//      brief's example: it slows wetting by 80%, it does not stop
//      it). A torn rain layer also leaks more (condition-scaled,
//      same rule as warmth).
//  (3) TOTALS LINE: the Health panel showed the worn item
//      ("Đã mặc: ... +3 ấm, chống mưa") but never the totals. GĐ66
//      adds "Giữ ấm: X — Chống nước: Y%" (see clothingLine).
// Deliberately NOT done: extra slots / layering beyond the single
// outer layer (Zomboid stacks insulation across hat/torso/legs/...
// slots — this game has no such slots, only the outer layer, so
// there is nothing to stack); bite/scratch defence from clothing
// (no per-body-part armour model in this game); wind resistance
// (no wind mechanic).

/**
 * Warmth points that are "free" in hot weather: the clothes you
 * start in (0.5) + a t-shirt (0.5) + a thin raincoat (1) never
 * overheat you. Only warmth ABOVE this traps heat.
 * TỰ CHỐT — no published Zomboid formula; the qualitative rule
 * (too much insulation overheats you) is B42-documented, the
 * numbers are tuned so a sweater in a 32C Hanoi midday makes you
 * 'Nóng' (level 1) while a t-shirt does not (see check_clothing).
 */
export const HEAT_FREE_WARMTH = 1.5;
/** Extra target body temperature (°C) per warmth point above the free allowance. */
export const HEAT_PER_WARMTH = 0.4;

/** Heat penalty (°C added to the body-temp target) from worn warmth. */
export function heatPenaltyC(warmth: number): number {
  return Math.max(0, warmth - HEAT_FREE_WARMTH) * HEAT_PER_WARMTH;
}

/** One-line clothing totals for the Health panel (comma decimals, like weightLine). */
export function clothingLine(warmth: number, waterResistPct: number): string {
  const warmText = (Math.round(warmth * 10) / 10).toFixed(1).replace('.', ',');
  return `Giữ ấm: ${warmText} — Chống nước: ${Math.round(waterResistPct)}%`;
}
