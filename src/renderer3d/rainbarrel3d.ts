// Thùng chứa nước mưa cho bản 3D (loop6-rainbarrel) — pure module,
// no DOM, no three.js, so node checks can bundle it directly (same
// pattern as farming3d.ts / forage3d.ts / generator3d.ts).
//
// Số liệu theo Zomboid vanilla (ghi rõ chỗ nào khác 3D):
// - B41 (Destructoid / GamerEmpire): thùng nhỏ (crate) 160 đơn vị,
//   Mộc 4; thùng lớn (barrel) 400 đơn vị, Mộc 7; cả hai đều 4 ván +
//   4 đinh + 4 túi rác + búa.
// - B42 (PZwiki, qua pzfans/knoxcalc/theclick): crate 400 L, Mộc 3,
//   4 ván + 4 đinh + 4 túi rác (hoặc 1 bạt); barrel 600 L, Mộc 5,
//   6 ván + 5 đinh + 4 túi rác (hoặc 1 bạt); +50 XP khi chế thùng
//   barrel; tốc độ hứng 18 × cường độ mưa (0..1) × hệ số thùng mỗi
//   giờ game — barrel hệ số 0,25 nên mưa to nhất được 4,5 L/giờ,
//   đầy 600 L sau ~133 giờ mưa liên tục. Chỉ hứng khi đang mưa,
//   đặt ngoài trời (dưới bầu trời mở), có nắp (barrel).
// - Nước mưa trong vanilla B42 là nước NHIỄM BẨN (tainted) — uống
//   thẳng có nguy cơ ngộ độc, phải đun sôi hoặc lấy qua vòi chậu
//   đã nối ống (nước qua vòi mới sạch).
//
// Khác vanilla (ghi rõ, có chủ ý — theo spec đợt 6):
// - Dung tích 3D: 100 đơn vị = 10 chai nước suối (1 chai = 10 đơn
//   vị). Vanilla barrel 400-600 đơn vị sẽ là 40-60 chai — quá lớn
//   so với nhịp 3D (khát cạn sau 32 giờ, 1 chai +45 Khát); 10 chai
//   là ~3 ngày nước uống cho 1 người, đủ để mưa có giá trị mà
//   không làm chai lục trong tủ mất giá.
// - Công thức 3D: 4 ván + 4 đinh + 1 vải — 3D KHÔNG có túi rác /
//   bạt / búa-làm-công-cụ trong catalog, nên 1 vải đóng vai trò
//   lớp lót chống thấm (đúng vai trò của 1 bạt trong biến thể
//   tarp của B42). Cần Chế tạo (Mộc) 3 — bậc crate của B42, vì
//   đây là bậc thùng duy nhất của 3D, dung tích chỉ bằng 1/6
//   barrel vanilla và không có công đoạn kiếm túi rác.
// - +50 XP Chế tạo khi chế (y hệt barrel B42).
// - Tốc độ hứng 4 đơn vị/giờ mưa — làm tròn từ 4,5 L/giờ của
//   barrel B42 lúc mưa to nhất; thùng đầy sau 25 giờ mưa liên tục
//   (~1 ngày mưa, đúng spec). Mưa 3D là nhị phân theo ngày
//   (rainWillFall, 25%/ngày, set lúc 06:00 — xem radio3d.ts), nên
//   không có cường độ mưa 0..1 để nhân vào.
// - Nước mưa 3D UỐNG ĐƯỢC NGAY, không ngộ độc — lệch vanilla B42
//   có chủ ý: 3D không có hệ thống nước nhiễm bẩn / đun sôi /
//   nối ống vòi, cũng không có uống nước sông để phân biệt; theo
//   spec đợt 6, nước mưa 3D được ghi rõ là sạch.
// - Uống 10 đơn vị = +45 Khát, +25 Thể lực (y hệt 1 chai nước
//   suối trong useInventoryItem); tưới luống 10 đơn vị = +50 độ
//   ẩm đất (y hệt 1 chai trong waterPlot, farming3d.ts).
// - Không giới hạn số thùng (vanilla cũng không giới hạn) — chỉ
//   cách nhau tối thiểu 2 m, đặt ngoài trời.
// - Thùng lưu per-zone như bẫy đợt 4 / máy phát đợt 3 (plain data
//   + merge, KHÔNG snapshot: mảng rainBarrels không bao giờ bị
//   loadZone/clearAll wipe — khác máy phát sống trong fxMgr —
//   nên không cần snapshot trước khi đổi quận; xem main3d.ts).

export const RAINBARREL3D = {
  /** tank capacity, in 3D water units (10 units = 1 water bottle). */
  capacity: 100,
  /** one bottle's worth: what a drink / a plot-watering costs. */
  unitsPerBottle: 10,
  /** units collected per game-hour while it is raining (vanilla
   *  B42 barrel: 4.5/h at full intensity — full in ~25h here). */
  fillPerHour: 4,
  /** [E] reach for drinking / watering from a barrel (same as
   *  farm plots / traps). */
  reach: 2.8,
  /** minimum spacing between two barrels, metres. */
  spacing: 2,
  /** craft cost (see header: cloth stands in for the B42 tarp). */
  craftPlanks: 4,
  craftNails: 4,
  craftCloth: 1,
  /** minimum Crafting (Mộc) level to build one (B42 crate tier). */
  minCrafting: 3,
  /** Crafting XP for building one (vanilla B42 barrel: +50). */
  craftXp: 50,
  /** thirst restored by one full drink (10 units = 1 bottle). */
  drinkThirst: 45,
  /** stamina restored by one full drink (same as a bottle). */
  drinkStamina: 25,
} as const;

/** Craft-cost check (inventory counts + Crafting level). */
export function canCraftRainBarrel(
  planks: number,
  nails: number,
  cloth: number,
  craftingLevel: number,
): { ok: boolean; reason: string } {
  if (Math.floor(craftingLevel) < RAINBARREL3D.minCrafting) {
    return { ok: false, reason: `Cần Chế tạo ${RAINBARREL3D.minCrafting}` };
  }
  if (planks < RAINBARREL3D.craftPlanks) return { ok: false, reason: 'Cần 4 Ván gỗ' };
  if (nails < RAINBARREL3D.craftNails) return { ok: false, reason: 'Cần 4 Đinh' };
  if (cloth < RAINBARREL3D.craftCloth) return { ok: false, reason: 'Cần 1 Vải' };
  return { ok: true, reason: '' };
}

/** One placed rain barrel as plain save data. `zone` is the zone
 *  slug it was placed in; old saves omit the whole list (no
 *  barrels), zone-less entries belong to the save's zone. */
export interface RainBarrel3D {
  x: number;
  z: number;
  /** 0..100 water units currently in the barrel. */
  water: number;
  zone?: string;
}

export type PlacedRainBarrelSave = RainBarrel3D;

export function newRainBarrel3D(x: number, z: number, zone?: string): RainBarrel3D {
  return { x, z, water: 0, zone };
}

/** Clamp a water level to 0..capacity (a barrel never overflows —
 *  rain that falls on a full barrel just runs off). */
export function clampBarrelWater(w: number): number {
  return Math.max(0, Math.min(RAINBARREL3D.capacity, w));
}

/**
 * Collect rain for `gameHours` of rain. No rain (or no time) adds
 * nothing; a full barrel stays full. Returns the units actually
 * collected (0 when dry / full).
 */
export function fillBarrelRain(b: RainBarrel3D, gameHours: number, raining: boolean, rateMult = 1): number {
  if (!raining || gameHours <= 0) return 0;
  const before = b.water;
  b.water = clampBarrelWater(b.water + RAINBARREL3D.fillPerHour * rateMult * gameHours);
  return b.water - before;
}

/** Fill every barrel in `barrels` for `gameHours` of rain. Returns
 *  the total units collected (the caller owns the rain flag — it
 *  must pass the live fxMgr.raining, never a fresh roll).
 *  `rateMult` = 2 trong siêu bão (loop7-siege: +8/giờ thay vì +4). */
export function tickRainBarrels(barrels: RainBarrel3D[], gameHours: number, raining: boolean, rateMult = 1): number {
  let total = 0;
  for (const b of barrels) total += fillBarrelRain(b, gameHours, raining, rateMult);
  return total;
}

/** Drink from a barrel: takes up to 10 units (a bottle's worth),
 *  scaled when less is left. Returns what was taken and the
 *  thirst/stamina it restores (a full drink = 1 water bottle). */
export function drinkFromBarrel(b: RainBarrel3D): { taken: number; thirst: number; stamina: number } {
  const taken = Math.min(RAINBARREL3D.unitsPerBottle, b.water);
  b.water = clampBarrelWater(b.water - taken);
  const k = taken / RAINBARREL3D.unitsPerBottle;
  return {
    taken,
    thirst: Math.round(RAINBARREL3D.drinkThirst * k),
    stamina: Math.round(RAINBARREL3D.drinkStamina * k),
  };
}

/**
 * Water a farm plot from a barrel: costs 10 units (1 bottle) for
 * +50 soil water — the same exchange rate as waterPlot() with a
 * bottle. Returns the new soil water, or -1 when the barrel holds
 * less than one bottle's worth (nothing is spent then).
 */
export function waterPlotFromBarrel(
  b: RainBarrel3D,
  plot: { water: number },
): number {
  if (b.water < RAINBARREL3D.unitsPerBottle) return -1;
  b.water = clampBarrelWater(b.water - RAINBARREL3D.unitsPerBottle);
  plot.water = Math.min(100, plot.water + 50);
  return plot.water;
}

/** Whole bottles' worth left in the barrel (for the prompt). */
export function barrelBottlesLeft(b: RainBarrel3D): number {
  return Math.floor(b.water / RAINBARREL3D.unitsPerBottle);
}

export interface BarrelWorld3D {
  isWater(x: number, z: number): boolean;
  isInsideBuilding(x: number, z: number): boolean;
  /** metres from the road surface edge (negative = on the road) */
  roadEdgeDist(x: number, z: number): number;
  builtNear(x: number, z: number, r: number): boolean;
  barrelNear(x: number, z: number, r: number): boolean;
  inBounds(x: number, z: number): boolean;
}

/**
 * Is this spot a legal place for a rain barrel? A barrel ONLY works
 * outdoors — rain never falls inside a building, so an indoor
 * barrel would stay empty forever (vanilla: the tile must count as
 * outside). Otherwise the same ground rules as traps/plots: no
 * water, no road, no building on top, in bounds.
 */
export function canPlaceBarrelAt3D(
  x: number,
  z: number,
  world: BarrelWorld3D,
): { ok: boolean; reason: string } {
  if (!world.inBounds(x, z)) return { ok: false, reason: 'Ngoài bản đồ' };
  if (world.isWater(x, z)) return { ok: false, reason: 'Không đặt thùng được trên mặt nước' };
  if (world.isInsideBuilding(x, z)) return { ok: false, reason: 'Thùng phải đặt ngoài trời mới hứng được mưa!' };
  if (world.roadEdgeDist(x, z) < 0.5) return { ok: false, reason: 'Không đặt thùng được trên đường' };
  if (world.builtNear(x, z, 0.9)) return { ok: false, reason: 'Chỗ này đã có đồ xây rồi' };
  if (world.barrelNear(x, z, RAINBARREL3D.spacing)) return { ok: false, reason: 'Chỗ này đã có thùng rồi' };
  return { ok: true, reason: '' };
}

/**
 * One-line state for the interact prompt. When a planted plot
 * nearby needs water, [E] waters it from the barrel instead of
 * drinking (same [E] priority the handler uses).
 */
export function barrelLabel3D(b: RainBarrel3D, plotNeedsWater = false): string {
  const level = `Thùng mưa: ${Math.floor(b.water)}/${RAINBARREL3D.capacity}`;
  if (b.water <= 0) return `${level} (trống — chờ trời mưa)`;
  if (plotNeedsWater) return `${level} — [E] tưới luống (10 đơn vị = +50 nước)`;
  return `${level} — [E] uống (${barrelBottlesLeft(b)} chai còn lại)`;
}

// --- Per-zone save store (loop3-gen-vanish pattern, plain-data
// variant — see the header note on why no snapshot is needed) ------

/** Barrels stored for one zone — what loadZone re-places there. */
export function barrelsForZone(store: PlacedRainBarrelSave[], zone: string): PlacedRainBarrelSave[] {
  return store.filter((b) => (b.zone ?? zone) === zone);
}

/** Snapshot the live barrels of one zone into the store, replacing
 *  that zone's stored entries. Returns the new store (the input
 *  array is not mutated). Kept for symmetry with the generator /
 *  trap stores; the live array IS the store in main3d.ts, so this
 *  is only used by the check + saveGame's defensive copy. */
export function snapshotRainBarrelStore(
  store: PlacedRainBarrelSave[],
  zone: string,
  live: RainBarrel3D[],
): PlacedRainBarrelSave[] {
  const kept = store.filter((b) => (b.zone ?? zone) !== zone);
  for (const b of live) {
    kept.push({ x: +b.x.toFixed(1), z: +b.z.toFixed(1), water: Math.round(b.water), zone });
  }
  return kept;
}

/** Merge a save's barrel list into the store (same dedup rule as
 *  mergeGeneratorSave / mergeTrapSave: same zone, < 0.6 m away
 *  keeps the store entry). Old saves have no list at all and load
 *  with no barrels; zone-less entries belong to the save's zone. */
export function mergeRainBarrelSave(
  store: PlacedRainBarrelSave[],
  list: unknown,
  fallbackZone: string,
): PlacedRainBarrelSave[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as Partial<RainBarrel3D>[]) {
    if (!e || !Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    const water = clampBarrelWater(typeof e.water === 'number' && Number.isFinite(e.water) ? e.water : 0);
    if (out.some((b) => (b.zone ?? fallbackZone) === zone && Math.hypot(b.x - (e.x as number), b.z - (e.z as number)) < 0.6)) continue;
    out.push({ x: +(e.x as number).toFixed(1), z: +(e.z as number).toFixed(1), water, zone });
  }
  return out;
}
