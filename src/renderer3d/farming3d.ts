// Nông trại + câu cá sâu cho bản 3D (loop1-farming) — pure module, no
// DOM, no three.js, so node checks can bundle it directly.
//
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { nearestCorpse } from './pillar2_3d';
// Số liệu gốc từ bản 2D cũ (đã xóa), ghi rõ chỗ nào khác:
// - 5 loại cây y hệt 2D + rau thơm: bắp cải 7 ngày, cà rốt 10,
//   khoai tây 12, cà chua 14, rau thơm 5; yield 2-3 / 2-4 / 2-4 /
//   2-3 / 2-3. Rau thơm (feat-hanoifood) là nguyên liệu món Hà
//   Nội — trồng như rau thường, thu hoạch ra Thảo mộc (`herbs`).
//   id cây là 'herbs' (= id món thu hoạch) để khớp luật
//   seedId/foodId trong check_farming3d (seed_herbs / herbs).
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
export type CropId3D = 'cabbage' | 'carrot' | 'potato' | 'tomato' | 'herbs';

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
  herbs: { id: 'herbs', name: 'Rau thơm', seedId: 'seed_herbs', growthDays: 5, yieldMin: 2, yieldMax: 3, foodId: 'herbs', ripeColor: 0x7ec850 },
};

export const CROP_IDS_3D: CropId3D[] = ['cabbage', 'carrot', 'potato', 'tomato', 'herbs'];

/** Seed item id -> crop (inventory lookup order for planting). */
export const SEED_TO_CROP: Record<string, CropId3D> = {
  seed_cabbage: 'cabbage',
  seed_carrot: 'carrot',
  seed_potato: 'potato',
  seed_tomato: 'tomato',
  seed_herbs: 'herbs',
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

// --- Fishing [E] entries (S6c2) ---------------------------------------------
// S6c2: entry 'fishing-reel' + 'fishing-cast' sống ở đây, đăng ký
// ở boot trong main3d.ts (registerFishingInteracts) — thay cho 2
// entry inline trong registerAllInteracts() + tryFish() /
// tryReelInteract() / resolveFishing() cũ ở main3d.ts. Logic giữ
// nguyên từng nhánh: quăng cần mất mồi ngay lúc quăng, chờ theo
// cấp Sinh tồn, cắn câu roll theo GIỜ QUĂNG (không phải giờ resolve
// — xem ghi chú trong tryFish3D). Mọi thứ main3d sở hữu (trạng thái
// cần câu, bờ nước, túi đồ, đồng hồ game) đi qua
// FishingInteractHost gắn trên InteractCtx — module này vẫn thuần,
// không import main3d, không chạm DOM/THREE.

/** Một lần quăng cần đang chờ cá cắn — snapshot giờ quăng để
 *  roll cắn câu (xem tryFish3D). */
export interface FishingLine3D {
  startedAt: number;
  waitMs: number;
  x: number;
  z: number;
  hour: number;
}

/** Những gì logic câu cá cần từ thế giới game — main3d bind 1 lần
 *  ở boot (fishingHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryFish3D / resolveFishing3D mà không cần
 *  browser. */
export interface FishingInteractHost {
  /** Cần câu đang quăng (null khi chưa quăng). */
  fishing(): FishingLine3D | null;
  /** Đặt / hủy trạng thái cần câu (quăng cần, thu cần, resolve). */
  setFishing(f: FishingLine3D | null): void;
  /** Người chơi có đứng sát bờ hồ (8 hướng × 7m) không? */
  isNearWater(): boolean;
  /** Cấp Sinh tồn hiệu dụng (đã tính nghề). */
  survivalLevel(): number;
  /** Vị trí người chơi lúc quăng (cần câu cắm ở đó). */
  playerPos(): { x: number; z: number };
  addItem(id: string, qty: number): boolean;
  removeItem(id: string, qty: number): boolean;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  syncHud(): void;
  /** syncHud + saveGame(true) sau khi câu xong / cá cắn. */
  persist(): void;
  /** [E] bị chặn hẳn: chưa có map / đã chết / đang lái xe. */
  blocked(): boolean;
}

/** Quăng cần câu — dùng chung cho entry registry và nút [🎣] trong
 *  modal hành động (đường chạy thật). Trả true khi hành động chạy
 *  (quăng / thu cần / báo thiếu mồi / báo xa bờ); false khi bị
 *  chặn (chưa có map / đã chết / đang lái xe) hoặc không có host. */
export function tryFish3D(ctx: InteractCtx): boolean {
  const host = ctx.fish;
  if (!host || host.blocked()) return false;
  // Pressing again while a line is out reels it in (cancel).
  if (host.fishing()) { host.setFishing(null); host.toast('🎣 Thôi câu cá.'); host.syncHud(); return true; }
  if (!host.isNearWater()) { host.toast('🎣 Hãy đứng sát bờ hồ để câu cá!'); return true; }
  if (ctx.countItem('worm') <= 0) { host.toast('🎣 Cần Giun làm mồi! Đào luống [E] có thể tìm thấy giun, hoặc lục tủ.'); return true; }
  // Zomboid-faithful: the bait is gone the moment the line goes in,
  // even if nothing bites.
  host.removeItem('worm', 1);
  const waitMs = fishWaitSec3D(host.survivalLevel(), Math.random) * 1000;
  // loop3-fishing: snapshot the CAST hour — the bite roll in
  // resolveFishing3D uses this, not the hour at resolve time. The
  // game clock runs 4 game-min per real second, so a Lv.1 cast
  // waits 14-20s = ~1 game-hour: rolling at resolve time silently
  // dropped the +20% dawn/dusk bonus for casts in the last hour of
  // each window (07:xx / 19:xx resolved outside it ~99% of the
  // time — measured 0.8% / 0.7% kept the bonus).
  const p = host.playerPos();
  host.setFishing({ startedAt: ctx.nowMs, waitMs, x: p.x, z: p.z, hour: Math.floor(ctx.gameMinutes / 60) % 24 });
  host.toast('🎣 Đã quăng cần — chờ cá cắn câu... (đừng di chuyển!)');
  host.syncHud();
  return true;
}

/** Resolve a finished cast: bite roll by hour + Survival level. */
export function resolveFishing3D(ctx: InteractCtx): void {
  const host = ctx.fish;
  if (!host) return;
  const f = host.fishing();
  host.setFishing(null);
  if (!f) return;
  // loop3-fishing: bite chance by the CAST hour (f.hour), not the
  // resolve hour — see tryFish3D.
  const hour = f.hour;
  if (Math.random() < fishBiteChance3D(hour, host.survivalLevel())) {
    const species = rollCatchSpecies3D(host.survivalLevel(), Math.random);
    if (host.addItem('fish', 1)) {
      host.addSurvivalXp(FISHING3D.xpPerCatch);
      host.chime();
      host.toast(`🎣 Câu được +1 ${species}! Nướng lên trong [K] để ăn.`);
    }
  } else {
    host.addSurvivalXp(5);
    host.toast('🎣 Cá không cắn câu... thử lại lúc bình minh/hoàng hôn nhé.');
  }
  host.persist();
}

/** [E] thu cần câu đang quăng (line đã ra) — hủy câu, không mất
 *  mồi (mồi đã mất lúc quăng, xem tryFish3D). */
export function tryReelInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.fish;
  if (!host || !host.fishing()) return false;
  host.setFishing(null); host.toast('🎣 Thôi câu cá.'); host.syncHud(); return true;
}

/** Đăng ký entry 'fishing-reel' + 'fishing-cast' vào registry [E]
 *  (gọi 1 lần ở boot trong main3d.ts, thay cho 2 entry inline cũ
 *  trong registerAllInteracts). Priority 60 (reel — line đã ra
 *  thắng mọi thứ phía dưới) và 100 (cast — entry cuối cùng, LUÔN
 *  khớp fallback: handler cũ gọi tryFish() vô điều kiện ở cuối —
 *  không gần nước thì toast, không có mồi thì toast). Prompt
 *  quăng cần chỉ hiện khi gần nước (null ngoài bờ hồ → không hiện
 *  prompt). */
export function registerFishingInteracts(): void {
  registerInteract({
    id: 'fishing-reel', priority: 60, group: 'terrain', radius: 0,
    find: (ctx) => (ctx.fishing ? { id: 'fishing-reel', dist: 0 } : null),
    prompt: (_t, ctx) => (ctx.fishing
      ? `🎣 Đang câu... ${Math.min(99, Math.floor(((ctx.nowMs - ctx.fishing.startedAt) / ctx.fishing.waitMs) * 100))}% — đứng yên!`
      : null),
    canAct: () => true,
    act: (_t, ctx) => { tryReelInteract3D(ctx); },
  });
  registerInteract({
    id: 'fishing-cast', priority: 100, group: 'terrain', radius: 0,
    find: () => ({ id: 'fishing-cast', dist: 0 }),
    prompt: (_t, ctx) => {
      const host = ctx.fish;
      if (!host || !host.isNearWater()) return null;
      return ctx.countItem('worm') > 0 ? '🎣 [E] Câu cá (đã có mồi)' : '🎣 [E] Câu cá (cần Giun làm mồi)';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryFish3D(ctx); },
  });
}

// --- Farm [E] entry (S6c2) --------------------------------------------------
// S6c2: entry 'farm' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerFarmInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryFarmInteract() cũ ở main3d.ts.
// Logic giữ nguyên từng nhánh: dọn luống chết / gieo hạt (bắp cải
// trước) / thu hoạch (+1 Dân dã) / tưới / đào luống mới (đào được
// giun). Mọi thứ main3d sở hữu (luống đã đào, điểm đào, đất hái
// lượm, túi đồ, visual) đi qua FarmInteractHost gắn trên
// InteractCtx — module này vẫn thuần, không import main3d, không
// chạm DOM/THREE.

/** Những gì logic nông trại cần từ thế giới game — main3d bind 1
 *  lần ở boot (farmHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryFarmInteract3D mà không cần browser. */
export interface FarmInteractHost {
  /** Luống gần nhất trong tầm maxD, null nếu không có. */
  nearestPlot(maxD: number): Plot3D | null;
  /** Điểm đào luống trước mặt người chơi (chân người chơi). */
  digSpot(): { x: number; z: number };
  /** (x, z) có phải đất hái lượm (cỏ/công viên) không? */
  isForageGround(x: number, z: number): boolean;
  /** Đào luống ở (x, z) có hợp lệ không? */
  placeCheck(x: number, z: number): { ok: boolean; reason: string };
  /** Gỡ luống đã dọn khỏi danh sách live. */
  removePlot(p: Plot3D): void;
  /** Thêm luống mới đào vào danh sách live. */
  addPlot(p: Plot3D): void;
  /** Luống đổi trạng thái: bump farmVersion + refresh visual. */
  plotChanged(): void;
  /** Người chơi có trait id không (vd 'outdoorsman' +1 thu hoạch). */
  hasTrait(id: string): boolean;
  /** Cấp Sinh tồn hiệu dụng (đã tính nghề). */
  survivalLevel(): number;
  addItem(id: string, qty: number): boolean;
  removeItem(id: string, qty: number): boolean;
  addSurvivalXp(n: number): void;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau mỗi hành động đổi state. */
  persist(): void;
  /** [E] bị chặn hẳn: chưa có map / đã chết. */
  blocked(): boolean;
  /** Slug quận hiện tại (ghi lên luống mới đào). */
  zoneSlug(): string;
}

/** Farming [E] action — dùng chung cho entry registry và autotest
 *  (đường chạy thật). Returns true when a plot was in reach (the
 *  action ran or reported why it could not) or a new plot was dug;
 *  false when there is nothing farmable here (caller falls through
 *  to fishing). */
export function tryFarmInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.farm;
  if (!host || host.blocked()) return false;
  const p = host.nearestPlot(2.8);
  if (p) {
    if (p.dead) {
      host.removePlot(p);
      host.plotChanged();
      host.toast('🌱 Đã dọn luống cây chết.');
      host.persist();
      return true;
    }
    if (!p.crop) {
      // Plant the first seed type in the bag (cabbage first).
      for (const cid of CROP_IDS_3D) {
        const seedId = CROPS3D[cid].seedId;
        if (ctx.countItem(seedId) > 0) {
          host.removeItem(seedId, 1);
          p.crop = cid; p.progress = 0; p.dryDays = 0;
          host.plotChanged();
          host.addSurvivalXp(10);
          host.toast(`🌱 Đã gieo ${CROPS3D[cid].name} — chín sau ${CROPS3D[cid].growthDays} ngày, nhớ tưới nước!`);
          host.persist();
          return true;
        }
      }
      host.toast('🌱 Cần Hạt giống trong túi để gieo — lục tủ hoặc tìm quanh nhà!');
      return true;
    }
    if (isMature3D(p)) {
      const cropId = p.crop!;
      const crop = CROPS3D[cropId];
      // loop2-content: Dân dã thu hoạch thêm +1 (ngoài bonus cấp Sinh tồn).
      const qty = harvestYield3D(cropId, Math.random, host.survivalLevel())
        + (host.hasTrait('outdoorsman') ? 1 : 0);
      if (host.addItem(crop.foodId, qty)) {
        host.addSurvivalXp(20);
        host.chime();
        host.toast(`🌱 Thu hoạch +${qty} ${crop.name}!`);
        p.crop = null; p.progress = 0; p.water = 20; p.dryDays = 0;
        host.plotChanged();
        host.persist();
      }
      return true;
    }
    if (p.water >= 100) {
      host.toast('💧 Đất đã đủ ẩm, chưa cần tưới.');
      return true;
    }
    if (ctx.countItem('water_bottle') <= 0) {
      host.toast('💧 Cần Chai nước suối trong túi để tưới!');
      return true;
    }
    host.removeItem('water_bottle', 1);
    const w = waterPlot(p);
    host.plotChanged();
    host.addSurvivalXp(5);
    host.toast(`💧 Đã tưới luống ${CROPS3D[p.crop!].name} (nước ${Math.round(w)}%)`);
    host.persist();
    return true;
  }
  const spot = host.digSpot();
  // loop4-forage: inside a park/grass polygon [E] forages instead of
  // digging — a public park is for foraging, farm plots go on the
  // verges/yards outside it (canDigAt still allows those). Existing
  // plots inside a park (dug before this change) still work: the
  // nearestPlot branch above already handled them.
  if (host.isForageGround(spot.x, spot.z)) return false;
  if (!host.placeCheck(spot.x, spot.z).ok) return false;
  const plot = freshPlot3D(spot.x, spot.z);
  plot.zone = host.zoneSlug();
  host.addPlot(plot);
  host.plotChanged();
  host.addSurvivalXp(10);
  const worms = rollDigWorms(Math.random);
  if (worms > 0 && host.addItem('worm', worms)) {
    host.chime();
    host.toast(`🌱 Đã đào luống mới! Đào được +${worms} Giun làm mồi câu.`);
  } else {
    host.toast('🌱 Đã đào luống mới! Gieo hạt [E] khi có hạt giống.');
  }
  host.persist();
  return true;
}

/** Đăng ký entry 'farm' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 90, radius 2.8, group 'terrain' — đào / gieo / tưới /
 *  thu hoạch luống trong tầm. */
export function registerFarmInteracts(): void {
  registerInteract({
    id: 'farm', priority: 90, group: 'terrain', radius: 2.8,
    find: (ctx) => {
      const host = ctx.farm;
      if (!host) return null;
      // Đợt 24 smallfixes: farm chỉ nhường nhánh ĐÀO luống mới.
      // Luống đã có sẵn thì farm thắng để chăm luống — đợt 23 nhường
      // cả nhánh chăm nên cầm hố gai trong túi là không chăm được
      // luống nào (chặn hoàn toàn), dù hố/xác chỉ cần nhường khi đào
      // luống mới. Thứ tự: luống gần thắng trước, rồi mới xét nhường.
      const p = host.nearestPlot(2.8);
      if (p) return { id: `plot:${p.x},${p.z}`, dist: Math.hypot(p.x - ctx.px, p.z - ctx.pz), data: p };
      // farmyield (đợt 23): farm (90) được xét trước spike-pit (92) /
      // electric-fence (93) / corpse (96) nên phải tự nhường [E] khi
      // đào luống mới mà (a) người chơi đang cầm hố gai/rào điện —
      // nếu không, hố/rào chỉ đặt được trên cỏ hoang (nơi farm đã
      // nhường cho forage); (b) có xác zombie còn đồ trong tầm lục
      // 2.2m — nếu không, xác nằm trên đất đào được không lục được
      // (prompt hiện "Đào luống" thay vì "Lục xác"). nearestCorpse
      // đã lọc xác hết hạn + hết đồ nên farm chỉ nhường khi xác lục
      // được thật.
      if (ctx.countItem('spike_pit') > 0 || ctx.countItem('electric_fence') > 0) return null;
      const ch = ctx.corpse;
      if (ch && nearestCorpse(ch.corpses(), ch.zoneSlug(), ctx.px, ctx.pz, ctx.day)) return null;
      const spot = host.digSpot();
      // loop4-forage: inside a park/grass polygon [E] forages
      // instead of digging — tryFarmInteract3D trả false trên đất
      // hái lượm để nhường cho forage (95).
      if (host.isForageGround(spot.x, spot.z)) return null;
      if (!host.placeCheck(spot.x, spot.z).ok) return null;
      return { id: 'farm-dig', dist: 0 };
    },
    prompt: (_t, ctx) => {
      const host = ctx.farm;
      if (!host) return null;
      const p = host.nearestPlot(2.8);
      if (p) return `🌱 [E] ${plotLabel3D(p)}`;
      return '🌱 [E] Đào luống trồng rau';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryFarmInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `plots` + `farmLastDay` sống ở đây, đăng ký ở boot trong
// main3d.ts (registerFarmSave) — thay cho payload inline trong
// saveGame + khối restore trong loadZone. Restore validate +
// normalise từng luống (save thiếu thì bắt đầu với nông trại trống);
// loadZone vẫn gán farmLastDay = state.day sau restore như cũ.
export interface FarmSaveHost {
  plots(): Plot3D[];
  setPlots(p: Plot3D[]): void;
  farmLastDay(): number;
  setFarmLastDay(n: number): void;
  /** Bump farmVersion + vẽ lại mesh luống sau khi restore. */
  refreshPlots(): void;
}
export function registerFarmSave(): void {
  registerSaveFragment({
    id: 'farm', keys: ['plots', 'farmLastDay'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.farm!;
      return { plots: h.plots(), farmLastDay: h.farmLastDay() };
    },
    restore: (data, ctx) => {
      const h = ctx.farm!;
      if (Array.isArray(data.plots)) {
        const plots = (data.plots as Partial<Plot3D>[]).filter((p): p is Plot3D =>
          !!p && Number.isFinite(p.x) && Number.isFinite(p.z) &&
          typeof p.progress === 'number' && typeof p.water === 'number');
        for (const p of plots) {
          p.crop = p.crop ?? null;
          p.dryDays = p.dryDays ?? 0;
          p.dead = p.dead === true;
          p.water = Math.max(0, Math.min(100, p.water));
          p.progress = Math.max(0, Math.min(1, p.progress));
        }
        h.setPlots(plots);
        h.refreshPlots();
      }
      if (typeof data.farmLastDay === 'number') h.setFarmLastDay(data.farmLastDay);
    },
  });
}
