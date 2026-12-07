// Nông trại + câu cá sâu cho bản 3D (loop1-farming) — pure module, no
// DOM, no three.js, so node checks can bundle it directly.
//
// Đối chiếu 2D (src/food.ts, src/fishing.ts, src/compost.ts):
// - 4 loại cây y hệt 2D: bắp cải 7 ngày, cà rốt 10, khoai tây 12,
//   cà chua 14; yield 2-3 / 2-4 / 2-4 / 2-3.
// - Đất khô gần như không lớn (growthMult 1 / 0.7 / 0.3 / 0), khô
//   3 ngày liên tiếp thì cây chết, tưới 1 chai nước +50 (2D: 1 đơn
//   vị bình tưới +50), đất khô 20/ngày — giữ nguyên các số 2D.
// - Câu cá: cơ hội cắn cơ bản 35% +20% lúc bình minh/hoàng hôn
//   (05-08h, 17-20h) +3%/cấp, cap 85% — y hệt fishChance() 2D.
// - Giun: 2D đào bằng cuốc được 1-3 con (75%); 3D không có cuốc,
//   đào bằng tay nên 50% được 1-2 con.
//
// Khác 2D (ghi rõ, có chủ ý):
// - 3D KHÔNG có skill Nông nghiệp / Câu cá riêng — dùng chung kỹ
//   năng Sinh tồn (bắt đầu Lv.1, không phải Lv.0 như skill 2D):
//   lớn nhanh +7%/cấp trên Lv.1, yield +1 mỗi 3 cấp trên Lv.1,
//   câu nhanh hơn khi lên cấp (thời gian chờ giảm theo cấp).
// - Mưa tưới hộ một phần: +30 nước/ngày mưa (trừ 20 khô ráo còn
//   +10 ròng) — mưa một mình giữ cây sống nhưng lớn chậm vì nước
//   hiếm khi đạt 50; vẫn phải tưới tay khi nắng.
// - Không có phân compost 3D (chưa có item phân) nên không có
//   bonus bón phân; không có cần câu riêng — câu bằng tay + giun.
export type CropId3D = 'cabbage' | 'carrot' | 'potato' | 'tomato';

export interface CropDef3D {
  id: CropId3D;
  name: string;
  seedId: string;
  /** in-game days from seed to mature (Zomboid values, same as 2D) */
  growthDays: number;
  yieldMin: number;
  yieldMax: number;
  /** food item id the harvest becomes (= crop id in the 3D catalog) */
  foodId: string;
  /** ripe-plant accent colour for the 3D plot mesh (hex) */
  ripeColor: number;
}

export const CROPS3D: Record<CropId3D, CropDef3D> = {
  cabbage: { id: 'cabbage', name: 'Bắp cải', seedId: 'seed_cabbage', growthDays: 7, yieldMin: 2, yieldMax: 3, foodId: 'cabbage', ripeColor: 0x9be15d },
  carrot: { id: 'carrot', name: 'Cà rốt', seedId: 'seed_carrot', growthDays: 10, yieldMin: 2, yieldMax: 4, foodId: 'carrot', ripeColor: 0xe67e22 },
  potato: { id: 'potato', name: 'Khoai tây', seedId: 'seed_potato', growthDays: 12, yieldMin: 2, yieldMax: 4, foodId: 'potato', ripeColor: 0xd9a441 },
  tomato: { id: 'tomato', name: 'Cà chua', seedId: 'seed_tomato', growthDays: 14, yieldMin: 2, yieldMax: 3, foodId: 'tomato', ripeColor: 0xe74c3c },
};

export const CROP_IDS_3D: CropId3D[] = ['cabbage', 'carrot', 'potato', 'tomato'];

/** Seed item id -> crop (inventory lookup order for planting). */
export const SEED_TO_CROP: Record<string, CropId3D> = {
  seed_cabbage: 'cabbage',
  seed_carrot: 'carrot',
  seed_potato: 'potato',
  seed_tomato: 'tomato',
};

export const FARM3D = {
  /** soil water of a freshly dug plot (dug earth holds some moisture) */
  digWater: 30,
  /** one water bottle adds this much soil water (0-100) */
  waterPerBottle: 50,
  /** soil dries by this much per in-game day */
  waterDrainPerDay: 20,
  /** rain adds this much soil water per rainy day (partial: net +10) */
  rainWaterPerDay: 30,
  /** consecutive dry days that kill the plant */
  dryDeathDays: 3,
  maxWater: 100,
} as const;

export interface Plot3D {
  x: number; // snapped centre, metres (integer + 0.5)
  z: number;
  crop: CropId3D | null;
  /** 0..1 growth (1 = mature) */
  progress: number;
  /** 0..100 soil water */
  water: number;
  /** consecutive in-game days with water == 0 */
  dryDays: number;
  dead: boolean;
  /** zone slug the plot was dug in (old saves omit it: treated as the current zone) */
  zone?: string;
}

export function freshPlot3D(x: number, z: number): Plot3D {
  return { x, z, crop: null, progress: 0, water: FARM3D.digWater, dryDays: 0, dead: false };
}

/** Growth speed by soil water (same bands as 2D growthMult). */
export function growthMult3D(water: number): number {
  if (water >= 50) return 1;
  if (water >= 25) return 0.7;
  if (water > 0) return 0.3;
  return 0;
}

/** Growth speed from Survival level (3D skill starts at Lv.1). */
export function farmingGrowthMult3D(survivalLevel: number): number {
  return 1 + 0.07 * Math.max(0, Math.floor(survivalLevel) - 1);
}

/** Extra yield: +1 per 3 Survival levels above Lv.1. */
export function farmingYieldBonus3D(survivalLevel: number): number {
  return Math.floor(Math.max(0, Math.floor(survivalLevel) - 1) / 3);
}

/**
 * Advance one plot by one in-game day. Order per day: rain waters
 * (+30), soil dries (-20), then a watered plant grows at the rate
 * set by its remaining water; a dry plant counts a dry day and dies
 * on the 3rd consecutive one. A dead or empty plot only dries.
 */
export function tickPlotDay(p: Plot3D, raining: boolean, survivalLevel = 1): void {
  p.water = Math.min(FARM3D.maxWater, p.water + (raining ? FARM3D.rainWaterPerDay : 0));
  p.water = Math.max(0, p.water - FARM3D.waterDrainPerDay);
  if (!p.crop || p.dead) return;
  if (p.water <= 0) {
    p.dryDays += 1;
    if (p.dryDays >= FARM3D.dryDeathDays) p.dead = true;
    return;
  }
  p.dryDays = 0;
  p.progress = Math.min(
    1,
    p.progress +
      (1 / CROPS3D[p.crop].growthDays) *
        growthMult3D(p.water) *
        farmingGrowthMult3D(survivalLevel),
  );
  // 7 x (1/7) is 0.9999999999999998 in floats — snap so a watered
  // cabbage is actually mature on day 7, not stuck at 99.99%.
  if (p.progress > 1 - 1e-9) p.progress = 1;
}

/** Advance every plot by `days` whole in-game days (day jumps from
 *  debug set-day / sleep / natural rollover all funnel through here). */
export function advancePlots(plots: Plot3D[], days: number, raining: boolean, survivalLevel = 1): void {
  const n = Math.max(0, Math.floor(days));
  for (let d = 0; d < n; d++) {
    for (const p of plots) tickPlotDay(p, raining, survivalLevel);
  }
}

/** Water a plot with one bottle: +50, capped at 100. Returns the
 *  new water level (caller consumes the bottle). */
export function waterPlot(p: Plot3D): number {
  p.water = Math.min(FARM3D.maxWater, p.water + FARM3D.waterPerBottle);
  return p.water;
}

/** Growth stage 0 (seed) .. 4 (mature) for the 3D mesh. */
export function growthStage3D(p: Plot3D): number {
  return Math.min(4, Math.floor(p.progress * 5));
}

export function isMature3D(p: Plot3D): boolean {
  return !!p.crop && !p.dead && p.progress >= 1;
}

/** Harvest yield: the crop's range + Survival bonus (see above). */
export function harvestYield3D(cropId: CropId3D, rng: () => number, survivalLevel = 1): number {
  const c = CROPS3D[cropId];
  return c.yieldMin + farmingYieldBonus3D(survivalLevel) + Math.floor(rng() * (c.yieldMax - c.yieldMin + 1));
}

/** One-line state for the interact prompt. */
export function plotLabel3D(p: Plot3D): string {
  if (p.dead) return 'Luống: cây đã chết — dọn đi [E]';
  if (!p.crop) return 'Luống trống — gieo hạt [E]';
  const c = CROPS3D[p.crop];
  if (isMature3D(p)) return `Luống: ${c.name} đã chín — thu hoạch [E]`;
  return `Luống: ${c.name} ${Math.round(p.progress * 100)}% — nước ${Math.round(p.water)}%`;
}

export interface PlotWorld3D {
  isWater(x: number, z: number): boolean;
  isInsideBuilding(x: number, z: number): boolean;
  /** metres from the road surface edge (negative = on the road) */
  roadEdgeDist(x: number, z: number): number;
  builtNear(x: number, z: number, r: number): boolean;
  plotNear(x: number, z: number, r: number): boolean;
  inBounds(x: number, z: number): boolean;
}

/** Is this spot a legal place to dig a farm plot? Pure, so the
 *  check script can test it (mirrors 2D canDigAt). */
export function canDigAt3D(x: number, z: number, world: PlotWorld3D): { ok: boolean; reason: string } {
  if (!world.inBounds(x, z)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, z)) return { ok: false, reason: 'Không đào được trên mặt nước' };
  if (world.isInsideBuilding(x, z)) return { ok: false, reason: 'Không đào được trong nhà' };
  if (world.roadEdgeDist(x, z) < 0.5) return { ok: false, reason: 'Không đào được trên đường' };
  if (world.builtNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.plotNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có luống rồi' };
  return { ok: true, reason: '' };
}

/** Worms found while digging a plot by hand: 50% chance of 1-2
 *  (2D with a trowel is 75% of 1-3 — no trowel in 3D, so worse). */
export function rollDigWorms(rng: () => number): number {
  if (rng() >= 0.5) return 0;
  return 1 + (rng() < 0.5 ? 1 : 0);
}

// --- fishing (deep) ---------------------------------------------------------
export const FISHING3D = {
  /** base bite chance per cast (same as 2D FISHING.baseChance) */
  baseChance: 0.35,
  /** extra bite chance at dawn (05-08h) / dusk (17-20h) */
  dawnDuskBonus: 0.2,
  /** extra bite chance per Survival level above Lv.1 */
  perLevel: 0.03,
  /** hard cap, same as 2D fishChance */
  cap: 0.85,
  /** XP per caught fish (kept from the old instant tryFish) */
  xpPerCatch: 25,
  dawnStart: 5,
  dawnEnd: 8,
  duskStart: 17,
  duskEnd: 20,
} as const;

export function isGoodFishingHour3D(hour: number): boolean {
  return (
    (hour >= FISHING3D.dawnStart && hour < FISHING3D.dawnEnd) ||
    (hour >= FISHING3D.duskStart && hour < FISHING3D.duskEnd)
  );
}

/** Bite chance for one cast: base 35% (+20% dawn/dusk) +3% per
 *  Survival level above Lv.1, capped at 85% (mirrors 2D fishChance
 *  with Fishing level = Survival level - 1, since 3D starts at 1). */
export function fishBiteChance3D(hour: number, survivalLevel = 1): number {
  const lv = Math.max(0, Math.floor(survivalLevel) - 1);
  return Math.min(
    FISHING3D.cap,
    FISHING3D.baseChance +
      (isGoodFishingHour3D(hour) ? FISHING3D.dawnDuskBonus : 0) +
      FISHING3D.perLevel * lv,
  );
}

/** How long a cast takes to resolve (seconds of real time): a
 *  skilled survivor waits less — Lv.1 waits 14-20s, Lv.10 waits
 *  6-12s. One rng draw, so the check can bound it exactly. */
export function fishWaitSec3D(survivalLevel: number, rng: () => number): number {
  const base = Math.max(6, 14 - (Math.max(1, Math.floor(survivalLevel)) - 1));
  return base + rng() * 6;
}

/** Flavour species for the catch toast (the item is always 'fish',
 *  cooked as before): catfish needs Survival Lv.4+, carp Lv.2+. */
export function rollCatchSpecies3D(survivalLevel: number, rng: () => number): string {
  const r = rng();
  if (survivalLevel >= 4 && r < 0.25) return 'Cá trê';
  if (survivalLevel >= 2 && r < 0.55) return 'Cá chép';
  return r < 0.5 ? 'Cá rô' : 'Cá diếc';
}
