// GĐ5 — Cooking, freshness/spoilage, farming, fishing, foraging.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Zomboid rules followed here:
// - Cooking needs a STOVE (kitchens) and takes real seconds; the game
//   does not pause (same timed-action pattern as GĐ4 crafting). Cooked
//   food restores more hunger than its raw ingredients; heating canned
//   food improves it too (Zomboid: heated food is better).
// - Freshness: perishable food rots over in-game days (shelf life per
//   item, in ITEM_DEFS). Stale food (< 50% fresh) restores half hunger;
//   rotten food (0%) restores nothing and adds points to the GĐ61
//   food-poisoning meter (B42 Sick ladder — see foodpoison.ts; there
//   is NO instant HP hit in Zomboid, only the Fever stage drains HP).
//   Non-perishables (canned food, water) never spoil. Freshness is
//   DERIVED from the item's bornMin (clock minute it was looted/cooked/
//   harvested), so no per-frame ticking is needed.
// - Farming: dig a 1x1m plot on grass with a hoe (5s); plant seeds;
//   water with a watering can (4 units, +50 water per unit, refilled at
//   lakes); crops grow over in-game days at a rate set by soil water
//   (Zomboid: plants need water to grow); 3 dry days in a row kill the
//   plant. Growth times are Zomboid's: cabbage 7d, carrot 10d, potato
//   12d, tomato 14d. Yields are 2-4 per plant.
// - Fishing: rod + worms at a lake shore (20s per cast, bait consumed
//   on the cast — Zomboid); dawn (05-08) and dusk (17-20) bite better
//   (+20% on the 35% base chance). Three fish, weighted by size.
// - Foraging: on grass away from roads/buildings (8s); berries,
//   mushrooms (15% chance a mushroom is poisonous, -5 HP), herbs, or
//   nothing. Digging for worms needs a trowel (5s, 1-3 worms).

import type { ItemDef, ItemInstance } from './items';
import type { Recipe } from './crafting';
import { fridgeEffectiveAge } from './weather';
import { farmingGrowthMult, farmingYieldBonus, fishingLevelBonus } from './skills';
import {
  levelCapKg,
  rollFishSize,
  seasonBiteMult,
  speciesHourFactor,
  type FishSize,
} from './fishing';
// GĐ52: compost fertilizer — a fertilized plot grows faster + yields more
import { fertilizerGrowthMult, fertilizerYieldBonus } from './compost';

// --- freshness / eating ------------------------------------------------------
export const FRESH = {
  staleBelow: 50, // % fresh below which food is stale
  staleHungerMult: 0.5, // stale food restores half hunger/thirst
  mushroomPoisonChance: 0.15,
  /** GĐ15: raw meat is risky even when fresh (Zomboid: raw meat can
   * make you sick) — a 50% chance of food poisoning (the GĐ61 meter,
   * not an instant HP hit — see foodpoison.ts) */
  meatRawPoisonChance: 0.5,
} as const;

/**
 * Freshness 0..100 of a perishable item. Non-perishables (no shelf life)
 * and items without a birth minute (legacy) are always fresh.
 * GĐ8: `fridgeMin` = minutes the item spent in a POWERED fridge —
 * fridge time ages the food 4x slower (fridgeEffectiveAge).
 */
export function freshnessOf(
  def: ItemDef,
  bornMin: number | undefined,
  nowMin: number,
  fridgeMin = 0,
): number {
  if (!def.shelfLifeMin) return 100;
  if (bornMin === undefined) return 100;
  const age = fridgeEffectiveAge(nowMin - bornMin, fridgeMin);
  if (age <= 0) return 100;
  return Math.max(0, 100 - (age / def.shelfLifeMin) * 100);
}

/** Display state for a freshness value. */
export function freshnessState(frac: number): '' | 'Hơi ôi' | 'Đã hỏng' {
  if (frac <= 0) return 'Đã hỏng';
  if (frac < FRESH.staleBelow) return 'Hơi ôi';
  return '';
}

export interface EatResult {
  hunger: number;
  thirst: number;
  /** negative = damage (food poisoning) */
  hpDelta: number;
  poisoned: boolean;
}

/**
 * What eating/drinking this item does right now. Drinks never spoil.
 * Rotten food: no hunger, food poisoning (GĐ61 meter — the scene adds
 * the points; hpDelta stays 0 because Zomboid has no instant HP hit
 * from bad food). Stale food: half value.
 * Mushrooms: 15% chance the mushroom itself is poisonous.
 */
export function eatValues(
  def: ItemDef,
  inst: ItemInstance,
  nowMin: number,
  rng: () => number,
): EatResult {
  let hunger = def.hunger ?? 0;
  let thirst = def.thirst ?? 0;
  let hpDelta = 0;
  let poisoned = false;
  if (def.kind === 'food') {
    const f = freshnessOf(def, inst.bornMin, nowMin, inst.fridgeMin);
    if (f <= 0) {
      hunger = 0;
      thirst = 0;
      poisoned = true;
    } else if (f < FRESH.staleBelow) {
      hunger = Math.round(hunger * FRESH.staleHungerMult);
      thirst = Math.round(thirst * FRESH.staleHungerMult);
    }
    if (def.id === 'mushroom' && !poisoned && rng() < FRESH.mushroomPoisonChance) {
      poisoned = true;
    }
    // GĐ15: raw meat — even fresh, half the time it poisons you
    // (Zomboid: cook it first). Rotten meat already poisoned above.
    if (def.id === 'meat_raw' && !poisoned && rng() < FRESH.meatRawPoisonChance) {
      poisoned = true;
    }
  }
  return { hunger, thirst, hpDelta, poisoned };
}

// --- cooking -------------------------------------------------------------------
export const COOK_RECIPES: Recipe[] = [
  {
    id: 'cook_rice',
    name: 'Nấu cơm',
    timeSec: 10,
    needsStove: true,
    ingredients: [
      { id: 'rice', count: 1, consumed: true },
      { id: 'water', count: 1, consumed: true },
    ],
    result: { id: 'cooked_rice', count: 1 },
  },
  {
    id: 'cook_soup',
    name: 'Nấu canh rau',
    timeSec: 15,
    needsStove: true,
    ingredients: [
      { id: 'vegetables', count: 1, consumed: true },
      { id: 'water', count: 1, consumed: true },
    ],
    result: { id: 'soup', count: 1 },
  },
  {
    id: 'cook_dace',
    name: 'Nướng cá diếc',
    timeSec: 12,
    needsStove: true,
    ingredients: [{ id: 'fish_dace', count: 1, consumed: true }],
    result: { id: 'fish_cooked', count: 1 },
  },
  {
    id: 'cook_roach',
    name: 'Nướng cá rô',
    timeSec: 12,
    needsStove: true,
    ingredients: [{ id: 'fish_roach', count: 1, consumed: true }],
    result: { id: 'fish_cooked', count: 1 },
  },
  {
    id: 'cook_carp',
    name: 'Nướng cá chép',
    timeSec: 12,
    needsStove: true,
    ingredients: [{ id: 'fish_carp', count: 1, consumed: true }],
    result: { id: 'fish_cooked', count: 1 },
  },
  {
    // GĐ15: roast trapped game (Zomboid: raw meat must be cooked —
    // a rabbit gives a proper meal, mice and birds a small one).
    id: 'cook_meat',
    name: 'Nướng thịt thú',
    timeSec: 12,
    needsStove: true,
    ingredients: [{ id: 'meat_raw', count: 1, consumed: true }],
    result: { id: 'meat_cooked', count: 1 },
  },
  {
    id: 'cook_catfish',
    name: 'Nướng cá trê',
    timeSec: 12,
    needsStove: true,
    ingredients: [{ id: 'fish_catfish', count: 1, consumed: true }],
    result: { id: 'fish_cooked', count: 2 }, // big fish = two portions
  },
  {
    id: 'cook_canned',
    name: 'Hâm nóng đồ hộp',
    timeSec: 8,
    needsStove: true,
    ingredients: [{ id: 'canned_food', count: 1, consumed: true }],
    result: { id: 'canned_heated', count: 1 },
  },
  // GĐ10: rainwater from the rain barrel is not drinkable raw — boil
  // it at a stove into clean water (Zomboid: dirty water must be
  // boiled; drinking it raw poisons you — see useItem in MapScene).
  {
    id: 'boil_rainwater',
    name: 'Đun nước mưa',
    timeSec: 5,
    needsStove: true,
    ingredients: [{ id: 'rainwater', count: 1, consumed: true }],
    result: { id: 'water', count: 1 },
  },
  // ── GĐ71: magazine-taught cooking recipes (Tạp chí Nấu ăn ngon). ──
  // Self-chosen Hanoi dishes (vanilla has no cooking magazine, but
  // the "magazine teaches a recipe" pattern is vanilla). The
  // `magazine` field must agree with MAGAZINE_RECIPES (press.ts).
  {
    id: 'cook_fish_soup',
    name: 'Canh cá chua',
    timeSec: 15,
    needsStove: true,
    ingredients: [
      { id: 'fish_roach', count: 1, consumed: true },
      { id: 'vegetables', count: 1, consumed: true },
      { id: 'water', count: 1, consumed: true },
    ],
    result: { id: 'fish_soup', count: 1 },
    magazine: 'cooking',
  },
  {
    id: 'cook_fried_rice',
    name: 'Cơm rang',
    timeSec: 12,
    needsStove: true,
    ingredients: [
      { id: 'rice', count: 1, consumed: true },
      { id: 'vegetables', count: 1, consumed: true },
    ],
    result: { id: 'fried_rice', count: 1 },
    magazine: 'cooking',
  },
];

export function cookRecipeById(id: string): Recipe | undefined {
  return COOK_RECIPES.find((r) => r.id === id);
}

// --- farming -------------------------------------------------------------------
export type CropId = 'cabbage' | 'carrot' | 'potato' | 'tomato';

export interface CropDef {
  id: CropId;
  name: string;
  seedId: string;
  /** in-game days from seed to mature (Zomboid values) */
  growthDays: number;
  yieldMin: number;
  yieldMax: number;
}

export const CROPS: Record<CropId, CropDef> = {
  cabbage: { id: 'cabbage', name: 'Bắp cải', seedId: 'seeds_cabbage', growthDays: 7, yieldMin: 2, yieldMax: 3 },
  carrot: { id: 'carrot', name: 'Cà rốt', seedId: 'seeds_carrot', growthDays: 10, yieldMin: 2, yieldMax: 4 },
  potato: { id: 'potato', name: 'Khoai tây', seedId: 'seeds_potato', growthDays: 12, yieldMin: 2, yieldMax: 4 },
  tomato: { id: 'tomato', name: 'Cà chua', seedId: 'seeds_tomato', growthDays: 14, yieldMin: 2, yieldMax: 3 },
};

export const CROP_IDS: CropId[] = ['cabbage', 'carrot', 'potato', 'tomato'];

/** The food item a harvested crop becomes. */
export const CROP_FOOD: Record<CropId, string> = {
  cabbage: 'cabbage',
  carrot: 'carrot',
  potato: 'potato',
  tomato: 'tomato',
};

export const FARM = {
  digTimeSec: 5, // s to dig one 1x1m plot with a hoe
  waterPerUnit: 50, // one watering-can unit adds 50 water (0-100)
  waterDrainPerDay: 20, // soil dries by 20 per in-game day
  dryDeathDays: 3, // consecutive dry days kill the plant
  maxWater: 100,
} as const;

export interface Plot {
  x: number; // tile centre, metres (integer + 0.5)
  y: number;
  crop: CropId | null;
  /** 0..1 growth (1 = mature) */
  progress: number;
  /** 0..100 soil water */
  water: number;
  /** consecutive in-game days with water == 0 */
  dryDays: number;
  dead: boolean;
  /** GĐ52: compost fertilizer — one compost per crop cycle, consumed
   * at harvest (or when the plant is cleared / dies / replanted).
   * Optional: plots from old saves do not have the field. */
  fertilized?: boolean;
}

export function freshPlot(x: number, y: number): Plot {
  return { x, y, crop: null, progress: 0, water: 0, dryDays: 0, dead: false, fertilized: false };
}

export function plotKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Growth speed by soil water (Zomboid: dry soil barely grows). */
export function growthMult(water: number): number {
  if (water >= 50) return 1;
  if (water >= 25) return 0.7;
  if (water > 0) return 0.3;
  return 0;
}

/**
 * Advance one plot by `gmin` in-game minutes: soil dries, the crop
 * grows (rate set by water), and a plant left dry for 3 days dies.
 * GĐ7: Farming speeds growth (+7% per level).
 * GĐ8: `seasonMult` is 0 in winter — frozen ground, nothing grows.
 * GĐ52: a fertilized plot grows 30% faster (compost).
 */
export function tickPlot(p: Plot, gmin: number, farmingLevel = 0, seasonMult = 1): void {
  const dayFrac = gmin / 1440;
  p.water = Math.max(0, p.water - FARM.waterDrainPerDay * dayFrac);
  if (!p.crop || p.dead) return;
  if (p.water <= 0) {
    p.dryDays += dayFrac;
    if (p.dryDays >= FARM.dryDeathDays) p.dead = true;
    return;
  }
  p.dryDays = 0;
  p.progress = Math.min(
    1,
    p.progress +
      (dayFrac / CROPS[p.crop].growthDays) *
        growthMult(p.water) *
        farmingGrowthMult(farmingLevel) *
        seasonMult *
        fertilizerGrowthMult(p.fertilized === true),
  );
}

/** Growth stage 0 (seed) .. 4 (mature) for drawing. */
export function growthStage(p: Plot): number {
  return Math.min(4, Math.floor(p.progress * 5));
}

export function isMature(p: Plot): boolean {
  return !!p.crop && !p.dead && p.progress >= 1;
}

/** Harvest yield: the crop's range, +1 per 3 Farming levels (GĐ7),
 * +1 more from a fertilized plot (GĐ52 compost). */
export function harvestYield(cropId: CropId, rng: () => number, farmingLevel = 0, fertilized = false): number {
  const c = CROPS[cropId];
  const bonus = farmingYieldBonus(farmingLevel) + fertilizerYieldBonus(fertilized);
  return c.yieldMin + bonus + Math.floor(rng() * (c.yieldMax - c.yieldMin + 1));
}

/** One-line state for the interact prompt / plot panel. */
export function plotLabel(p: Plot): string {
  if (p.dead) return 'Luống: cây đã chết — dọn đi';
  if (!p.crop) return 'Luống trống (trồng hạt)';
  const c = CROPS[p.crop];
  const fert = p.fertilized === true ? ' · đã bón phân' : '';
  if (isMature(p)) return `Luống: ${c.name} — đã chín, thu hoạch được${fert}`;
  return `Luống: ${c.name} ${Math.round(p.progress * 100)}% — nước ${Math.round(p.water)}%${fert}`;
}

export interface PlotWorld {
  isWater(x: number, y: number): boolean;
  isInsideBuilding(x: number, y: number): boolean;
  /** metres from the road surface edge (negative = on the road) */
  roadEdgeDist(x: number, y: number): number;
  builtNear(x: number, y: number, r: number): boolean;
  plotNear(x: number, y: number, r: number): boolean;
  inBounds(x: number, y: number): boolean;
}

/** Is this tile a legal place to dig a farm plot? Pure, so the check script can test it. */
export function canDigAt(x: number, y: number, world: PlotWorld): { ok: boolean; reason: string } {
  if (!world.inBounds(x, y)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, y)) return { ok: false, reason: 'Không đào được trên mặt nước' };
  if (world.isInsideBuilding(x, y)) return { ok: false, reason: 'Không đào được trong nhà' };
  if (world.roadEdgeDist(x, y) < 0.5) return { ok: false, reason: 'Không đào được trên đường' };
  if (world.builtNear(x, y, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.plotNear(x, y, 0.9)) return { ok: false, reason: 'Chỗ này đã có luống rồi' };
  return { ok: true, reason: '' };
}

// --- fishing -------------------------------------------------------------------
// GĐ70: species are gated by Fishing level (B42: the level caps the
// heaviest species — see levelCapKg in fishing.ts), their shares shift
// by hour (catfish bite at night, carp at midday — speciesHourFactor)
// and winter months cut the bite chance x0.8 (seasonBiteMult). The
// catch also rolls a size (small/medium/big, odds by level —
// rollFishSize) that scales the XP, not the item: one def per species
// keeps cooking / freshness / loot simple.
export const FISHING = {
  castTimeSec: 20, // s per cast (timed action)
  baseChance: 0.35, // base catch chance per cast
  dawnDuskBonus: 0.2, // extra chance at dawn / dusk (Zomboid)
  dawnStart: 5,
  dawnEnd: 8, // 05:00-08:00
  duskStart: 17,
  duskEnd: 20, // 17:00-20:00
} as const;

export interface FishDef {
  id: string;
  name: string;
  /** relative weight in the catch roll */
  w: number;
  hunger: number;
  /** GĐ70: minimum Fishing level that can hook this species (B42:
   * every species has a level — e.g. Channel Catfish needs 4). */
  minLevel: number;
  /** GĐ70: species maximum weight in kg (B42: the level's cap must
   * cover it — see levelCapKg in fishing.ts). */
  maxKg: number;
}

export const FISH: FishDef[] = [
  { id: 'fish_dace', name: 'Cá diếc', w: 0.35, hunger: 10, minLevel: 0, maxKg: 1.0 },
  { id: 'fish_roach', name: 'Cá rô', w: 0.5, hunger: 15, minLevel: 0, maxKg: 1.4 },
  { id: 'fish_carp', name: 'Cá chép', w: 0.3, hunger: 25, minLevel: 2, maxKg: 1.9 },
  { id: 'fish_catfish', name: 'Cá trê', w: 0.2, hunger: 35, minLevel: 4, maxKg: 2.3 },
];

/** Species the given Fishing level may hook: level requirement met
 * and the level's weight cap covers the species maximum. */
export function availableFish(fishingLevel = 0): FishDef[] {
  const cap = levelCapKg(fishingLevel);
  return FISH.filter((f) => f.minLevel <= fishingLevel && f.maxKg <= cap);
}

export function isGoodFishingHour(hour: number): boolean {
  return (
    (hour >= FISHING.dawnStart && hour < FISHING.dawnEnd) ||
    (hour >= FISHING.duskStart && hour < FISHING.duskEnd)
  );
}

/** Catch chance: base 35% (+20% at dawn/dusk), +3% per Fishing level
 * (GĐ7) + any extra bonus (e.g. Outdoorsman +10%), capped at 85%.
 * GĐ70: winter months (Dec–Feb) multiply the chance x0.8 (B42:
 * winter cuts fish availability ~20%). `month` 0 = unknown, no
 * season effect (keeps the old call shape working). */
export function fishChance(hour: number, fishingLevel = 0, extraChance = 0, month = 0): number {
  return Math.min(
    0.85,
    (FISHING.baseChance +
      (isGoodFishingHour(hour) ? FISHING.dawnDuskBonus : 0) +
      fishingLevelBonus(fishingLevel) +
      extraChance) *
      seasonBiteMult(month),
  );
}

export interface CatchResult {
  id: string;
  size: FishSize;
}

/** One cast: null = no bite; otherwise the caught fish's item id and
 * its size (small/medium/big — odds by level, B42). Species are
 * picked from the level's available fish, weighted by the hour
 * factor (catfish at night, carp at midday). */
export function rollCatch(
  rng: () => number,
  hour: number,
  fishingLevel = 0,
  extraChance = 0,
  month = 0,
): CatchResult | null {
  if (rng() >= fishChance(hour, fishingLevel, extraChance, month)) return null;
  const pool = availableFish(fishingLevel);
  let total = 0;
  for (const f of pool) total += f.w * speciesHourFactor(f.id, hour);
  let roll = rng() * total;
  let picked = pool[0];
  for (const f of pool) {
    roll -= f.w * speciesHourFactor(f.id, hour);
    if (roll <= 0) {
      picked = f;
      break;
    }
  }
  return { id: picked.id, size: rollFishSize(rng, fishingLevel) };
}

// --- foraging / worms ------------------------------------------------------------
export const FORAGE = {
  timeSec: 8, // s to forage one grass spot
  digWormsTimeSec: 5, // s to dig for worms with a trowel
  wormChance: 0.75, // chance digging finds any worms at all
} as const;

export interface ForageResult {
  id: string;
  count: number;
}

/**
 * One forage attempt: 40% berries 1-2, 25% mushrooms 1-2, 10% herbs 1,
 * 5% lemongrass 1, 20% nothing edible found.
 * GĐ61: lemongrass (sả chanh) is the B42 food-sickness remedy (-12
 * points per use — see foodpoison.ts); it shares the old herbs band,
 * split 2:1 herbs:lemongrass, so the overall success rate is unchanged.
 * GĐ15 `findBonus`: Keen Eyesight (+0.10) / Short Sighted (-0.10)
 * widens / narrows the success band — the split between berries,
 * mushrooms and herbs keeps its proportions inside the band.
 * GĐ46 `erosionBonus`: overgrown areas forage better (see
 * forageBonus() in erosion.ts: +0.04/stage, cap +0.16). The total
 * success band is clamped to 0.95 so Keen Eyesight + stage 4 can
 * never make foraging a certainty.
 */
export function forageRoll(rng: () => number, findBonus = 0, erosionBonus = 0): ForageResult | null {
  const success = Math.min(0.95, 0.8 + findBonus + erosionBonus); // 0.8 base, 0.9 keen, 0.7 poor
  const r = rng();
  if (r >= success) return null;
  const x = r / success; // 0..1 inside the success band
  if (x < 0.5) return { id: 'berries', count: 1 + Math.floor(rng() * 2) };
  if (x < 0.8125) return { id: 'mushroom', count: 1 + Math.floor(rng() * 2) };
  if (x < 0.9375) return { id: 'herbs', count: 1 };
  return { id: 'lemongrass', count: 1 };
}

/** Digging for worms: 0 (nothing) or 1-3 worms. */
export function digWormsRoll(rng: () => number): number {
  if (rng() >= FORAGE.wormChance) return 0;
  return 1 + Math.floor(rng() * 3);
}
