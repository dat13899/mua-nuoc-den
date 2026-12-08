// Lửa trại + nấu ăn sâu + hỏng đồ ăn cho bản 3D (loop2-cooking) —
// pure module, no DOM, no three.js, so node checks can bundle it
// directly (same pattern as farming3d.ts / generator3d.ts).
//
// Số liệu theo Zomboid vanilla (B41/B42), ghi rõ chỗ nào khác:
// - Lửa trại (Campfire): B41 dựng bằng cành/ván + mồi lửa, cháy bằng
//   nhiên liệu; 1 can xăng ~2 giờ game ở đây (đủ nấu ~12 món, mỗi
//   món 10 phút game) — nhanh hơn máy phát (1 can ~14 giờ) vì lửa
//   trại hở đốt xăng hao hơn, và để lửa không thành nguồn sáng vĩnh
//   viễn miễn phí. Vải làm mồi chỉ cháy ~1 giờ.
// - Nấu ăn: B41 nấu trên lửa/bếp, mỗi món ~10 phút game; món nấu
//   chín hồi đói/máu nhiều hơn đồ hộp (đồ hộp +38/+6) và súp/hầm
//   còn bù nước + giảm mệt (tâm trạng tốt — Zomboid: món ngon cho
//   moodle tốt, ở 3D gộp thành -mệt).
// - Hỏng đồ ăn: B41 thịt/cá sống hỏng sau ~2 ngày, rau củ ~4 ngày
//   (tủ lạnh kéo dài — 3D chưa có tủ lạnh chạy điện nên lấy số
//   ngoài tủ). Trạng thái tươi → ôi → thiu: ôi ăn hồi nửa đói +
//   nguy cơ ngộ độc, thiu ăn là ngộ độc chắc chắn. Ăn thịt/cá sống:
//   vanilla có nguy cơ ngộ độc — 3D cũ cho ngộ độc 100% (+45),
//   ở đây đổi thành 60% (vẫn nguy hiểm, không còn chắc chắn).
// - Ngày lấy đồ lưu trong map riêng id → ngày (cookingSpoil),
//   KHÔNG đổi shape InvStack {id, qty}; stack gộp giữ ngày cũ
//   nhất (đồ cũ nhất trong chồng quyết định độ hỏng — an toàn).
// - Nấu bằng đồ ôi/thiu (loop4-e-hijack): vanilla B41 nấu KHÔNG
//   làm sạch đồ hỏng — món nấu ra vẫn ôi/thiu (ghi trong map riêng
//   `cookingTainted`: món -> số phần ôi + độ hỏng nặng nhất), ăn
//   vào lăn ngộ độc như ăn đồ ôi/thiu sống (ôi 50% +30, thiu chắc
//   chắn +50). Phần ôi ăn trước phần ngon trong cùng chồng.

import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export type SpoilStage = 'fresh' | 'stale' | 'rotten';

export const SPOIL_STAGE_NAME: Record<SpoilStage, string> = {
  fresh: 'Tươi',
  stale: 'Ôi',
  rotten: 'Thiu',
};

/** In-game days before a perishable goes stale (fresh -> stale). */
export const SPOIL_DAYS_3D: Record<string, number> = {
  raw_meat: 2,
  fish: 2,
  cabbage: 4,
  carrot: 4,
  potato: 4,
  tomato: 4,
  // loop4-forage: đồ hái lượm hỏng theo đúng hạn 2D (items.ts
  // shelfLifeMin) — quả dại/nấm 2 ngày, thảo mộc/sả chanh 5 ngày.
  berries: 2,
  mushroom: 2,
  mushroom_toxic: 2,
  herbs: 5,
  lemongrass: 5,
  // loop7-seasonal: bánh chưng Tết hỏng sau 4 ngày (như rau củ) —
  // ăn sau Tết phải để ý hạn; mứt Tết là đồ khô nên KHÔNG hỏng.
  banh_chung: 4,
  // feat-hanoifood: bánh mì tươi hỏng sau 3 ngày (đúng hạn 2D
  // items.ts shelfLifeMin 3 ngày); bánh phở/bún khô không hỏng.
  bread: 3,
  // Đợt 5-preserve: thịt/cá đã muối — muối nhân đôi hạn dùng của
  // thịt/cá tươi (2 -> 4 ngày, đúng luật mod Food Drying B42);
  // đồ khô (dried_*) KHÔNG có trong bảng này nên không hỏng.
  salted_meat: 4,
  salted_fish: 4,
  // Đợt 5-chicken: trứng tươi hỏng sau 7 ngày (trứng luộc 3 ngày
  // như bánh mì — đồ nấu chín ăn trong vài ngày).
  egg: 7,
  boiled_egg: 3,
};

export const SPOILABLE_IDS_3D: string[] = Object.keys(SPOIL_DAYS_3D);

/** Map id -> in-game day the stack was first acquired (oldest item). */
export type CookingSpoilMap = Record<string, number>;

/** Record the acquisition day of a spoilable item; keeps the OLDEST
 *  day when a stack merges (the oldest item sets the spoil clock). */
export function noteAcquired3D(map: CookingSpoilMap, id: string, day: number): void {
  if (!(id in SPOIL_DAYS_3D)) return;
  if (map[id] === undefined || day < map[id]) map[id] = day;
}

/** Drop spoil entries for items no longer in the inventory. */
export function pruneSpoilMap3D(map: CookingSpoilMap, heldIds: readonly string[]): void {
  const held = new Set(heldIds);
  for (const id of Object.keys(map)) if (!held.has(id)) delete map[id];
}

/** Spoil stage of an item acquired on `acquiredDay`, seen on `today`:
 *  fresh while age < spoilDays, stale while age < 2x spoilDays,
 *  rotten after that. Non-perishables are always fresh. */
export function spoilStage3D(id: string, acquiredDay: number | undefined, today: number): SpoilStage {
  const days = SPOIL_DAYS_3D[id];
  // Untracked (e.g. restored from a pre-cooking save): treat as fresh.
  if (days === undefined || acquiredDay === undefined) return 'fresh';
  const age = Math.max(0, today - acquiredDay);
  if (age < days) return 'fresh';
  if (age < days * 2) return 'stale';
  return 'rotten';
}

/** Short label for the inventory list, e.g. " (Ôi)" / " (Thiu)". */
export function spoilSuffix3D(id: string, acquiredDay: number | undefined, today: number): string {
  if (acquiredDay === undefined) return '';
  const stage = spoilStage3D(id, acquiredDay, today);
  return stage === 'fresh' ? '' : ` (${SPOIL_STAGE_NAME[stage]})`;
}

// --- Campfire ---------------------------------------------------------------

export const CAMPFIRE3D = {
  /** planks to build one campfire */
  planks: 4,
  /** fuel scale 0..100 (same scale as the generator tank) */
  fuelMax: 100,
  /** one Can xăng adds this much fuel */
  canFuel: 50,
  /** kindling (1 Vải) instead of a can: a smaller, shorter fire */
  clothFuel: 25,
  /** fuel burned per game-hour: one can (50) burns ~2 game-hours,
   *  a full tank ~4 hours. */
  burnPerHour: 25,
  /** reach to cook / tend a campfire, metres */
  cookReach: 4.5,
  /** light radius at night, metres (PointLight range in main3d) */
  lightRadius: 18,
  /** standing this close dries you + warms you (nearHeat in
   *  tickDeepSurvival — same 12m band the molotov fire pools use
   *  is too generous; a campfire warms within 6m) */
  warmRadius: 6,
  /** at night the light + crackle pulls zombies within this radius */
  noiseRadius: 20,
  /** noise pulse cadence, absolute game-minutes (same as generator) */
  noiseEveryMin: 30,
  /** night hours (game clock) when the fire attracts zombies */
  nightStartHour: 19,
  nightEndHour: 6,
  /** warn once when fuel drops to this level while burning */
  lowFuelWarn: 15,
} as const;

export interface Campfire3D {
  x: number;
  z: number;
  /** 0..100 fuel */
  fuel: number;
  /** absolute game-minutes of the last noise pulse */
  lastNoiseMin: number;
  lowWarned: boolean;
  /** zone slug the fire was built in (old saves omit it: treated
   *  as the current zone, like farm plots) */
  zone?: string;
}

export function newCampfire3D(x: number, z: number, fuel: number, nowAbsMin = 0, zone?: string): Campfire3D {
  const f = Math.max(0, Math.min(CAMPFIRE3D.fuelMax, fuel));
  return { x, z, fuel: f, lastNoiseMin: nowAbsMin, lowWarned: false, zone };
}

/** Is the fire lit? A dry campfire is out (needs refuel to relight). */
export function campfireLit3D(f: Campfire3D): boolean {
  return f.fuel > 0;
}

/** Burn fuel for `gameHours`. Returns true only on the tick the fire
 *  goes out. */
export function burnCampfire3D(f: Campfire3D, gameHours: number): boolean {
  if (f.fuel <= 0 || gameHours <= 0) return false;
  f.fuel = Math.max(0, f.fuel - CAMPFIRE3D.burnPerHour * gameHours);
  if (f.fuel <= 0) {
    f.fuel = 0;
    return true;
  }
  return false;
}

/** Refuel with one Can xăng (+50, capped at 100). Returns the fuel
 *  actually added (0 when already full). Refuelling a dead fire
 *  relights it. */
export function refuelCampfire3D(f: Campfire3D, amount: number = CAMPFIRE3D.canFuel): number {
  const added = Math.min(amount, CAMPFIRE3D.fuelMax - f.fuel);
  if (added <= 0) return 0;
  f.fuel += added;
  f.lowWarned = false;
  return added;
}

/** Whole game-hours of burn left at the current fuel level. */
export function campfireHoursLeft3D(f: Campfire3D): number {
  return f.fuel / CAMPFIRE3D.burnPerHour;
}

/** Is a night noise pulse due? A lit campfire crackles every 30
 *  game-minutes at night (19h-06h) and pulls zombies in 20m. */
export function campfireNoiseDue3D(f: Campfire3D, nowAbsMin: number, hour: number): boolean {
  if (!campfireLit3D(f)) return false;
  const night = hour >= CAMPFIRE3D.nightStartHour || hour < CAMPFIRE3D.nightEndHour;
  if (!night) return false;
  if (nowAbsMin - f.lastNoiseMin >= CAMPFIRE3D.noiseEveryMin) {
    f.lastNoiseMin = nowAbsMin;
    return true;
  }
  return false;
}

/** Low-fuel warning: true once when fuel drops to <=15 while lit;
 *  rearms on the next refuel. */
export function campfireLowFuelDue3D(f: Campfire3D): boolean {
  if (!campfireLit3D(f) || f.fuel > CAMPFIRE3D.lowFuelWarn || f.lowWarned) return false;
  f.lowWarned = true;
  return true;
}

/** Nearest lit campfire within cook reach, or null. */
export function nearestLitCampfire3D(
  fires: readonly Campfire3D[],
  x: number,
  z: number,
): Campfire3D | null {
  let best: Campfire3D | null = null;
  let bd: number = CAMPFIRE3D.cookReach;
  for (const f of fires) {
    if (!campfireLit3D(f)) continue;
    const d = Math.hypot(f.x - x, f.z - z);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

/** Is the player close enough to a lit campfire to feel its warmth
 *  (dries wetness + warms body via nearHeat in tickDeepSurvival)? */
export function nearCampfireWarmth3D(fires: readonly Campfire3D[], x: number, z: number): boolean {
  return fires.some((f) => campfireLit3D(f) && Math.hypot(f.x - x, f.z - z) < CAMPFIRE3D.warmRadius);
}

// --- Recipes ----------------------------------------------------------------

export interface CookRecipe3D {
  id: string;
  name: string;
  /** inventory ids consumed, in order (a 'veg' entry means any one
   *  harvested vegetable: cabbage / carrot / potato / tomato) */
  needs: string[];
  /** dish item id produced */
  makes: string;
  /** game-minutes the dish takes on the fire */
  minutes: number;
  /** Survival XP granted */
  xp: number;
}

/** Any harvested vegetable satisfies a 'veg' slot. */
export const VEG_IDS_3D = ['cabbage', 'carrot', 'potato', 'tomato'] as const;

export const COOK_RECIPES_3D: CookRecipe3D[] = [
  { id: 'grilled_meat', name: '🍖 Thịt nướng', needs: ['raw_meat'], makes: 'cooked_food', minutes: 10, xp: 25 },
  { id: 'grilled_fish', name: '🐟 Cá nướng', needs: ['fish'], makes: 'grilled_fish', minutes: 10, xp: 25 },
  { id: 'soup', name: '🍲 Súp rau', needs: ['veg', 'water_bottle'], makes: 'soup', minutes: 10, xp: 30 },
  { id: 'stew', name: '🥘 Thịt hầm rau củ', needs: ['raw_meat', 'veg', 'water_bottle'], makes: 'stew', minutes: 10, xp: 40 },
  // Đợt 4-boilwater: đun sôi nước bẩn -> nước sạch uống được.
  // Vanilla B42 cần nồi (cooking pot); 3D không có item nồi nên bỏ
  // điều kiện nồi (lệch có chủ ý). 10 phút như mọi món nấu khác,
  // +15 XP (ít hơn món ăn — chỉ là việc vặt); cần lửa trại đang
  // cháy hoặc bếp điện có điện như mọi công thức [K] khác.
  { id: 'boil_water', name: '💧 Đun sôi nước', needs: ['dirty_water'], makes: 'water_bottle', minutes: 10, xp: 15 },
  // Đợt 5-chicken: luộc trứng — 1 trứng sống → 1 trứng luộc, 10
  // phút như mọi món nấu khác, +20 XP (ít hơn món chính vì chỉ 1
  // nguyên liệu); cần lửa trại đang cháy hoặc bếp điện có điện như
  // mọi công thức [K] khác.
  { id: 'boiled_egg', name: '🥚 Trứng luộc', needs: ['egg'], makes: 'boiled_egg', minutes: 10, xp: 20 },
  // loop4-forage: nấm độc nướng chín thành an toàn (B42 — nấu chín
  // khử độc nấm); nấm thường nướng cũng ra món này.
  { id: 'grilled_mushroom', name: '🍄 Nấm nướng', needs: ['mushroom_toxic'], makes: 'cooked_mushroom', minutes: 10, xp: 25 },
  // feat-hanoifood: 5 món Hà Nội — nguyên liệu đúng vị: phở cần
  // bánh phở khô + thảo mộc + nước dùng; bún chả cần bún rối +
  // thảo mộc; bánh mì kẹp thịt nướng; cơm rang cần gạo + thịt +
  // rau bất kỳ; canh chua cần cá + cà chua + nước. Tất cả 10 phút
  // như mọi món nấu khác; XP cao hơn vì nhiều nguyên liệu hơn.
  { id: 'pho_ga', name: '🍜 Phở gà', needs: ['raw_meat', 'rice_noodles', 'herbs', 'water_bottle'], makes: 'pho_ga', minutes: 10, xp: 50 },
  { id: 'bun_cha', name: '🍖 Bún chả', needs: ['raw_meat', 'rice_vermicelli', 'herbs'], makes: 'bun_cha', minutes: 10, xp: 45 },
  { id: 'banh_mi', name: '🥖 Bánh mì thịt nướng', needs: ['bread', 'raw_meat', 'herbs'], makes: 'banh_mi', minutes: 10, xp: 40 },
  { id: 'com_rang', name: '🍚 Cơm rang', needs: ['rice', 'raw_meat', 'veg'], makes: 'fried_rice', minutes: 10, xp: 40 },
  { id: 'canh_chua', name: '🍲 Canh chua cá', needs: ['fish', 'tomato', 'water_bottle'], makes: 'canh_chua', minutes: 10, xp: 45 },
];

/** Dishes introduced by loop2-cooking. `cooked_food` already exists
 *  in main3d.ts (thịt nướng) so it is NOT redefined here. Effects
 *  beat canned food (+38 Đói, +6 Máu) — hot cooked food is the
 *  reward for hauling fuel and standing by a fire. Soup/stew also
 *  restore water (they are cooked with a bottle) and ease fatigue
 *  (món ngon, tâm trạng tốt). feat-hanoifood: món nước nóng (phở,
 *  canh chua) còn ấm người — `warm` cộng thẳng vào nhiệt độ cơ thể
 *  (deep.tempC, cùng hệ lạnh của survival3d), tối đa 37,8°C. */
export const COOKING_ITEMS: Record<string, {
  id: string; name: string; weight: number; kind: 'food'; desc: string;
  food: number; hp: number; water: number; fatigue: number; warm?: number;
}> = {
  grilled_fish: { id: 'grilled_fish', name: '🐟 Cá nướng nóng', weight: 0.5, kind: 'food', desc: '+50 Đói, +12 Máu', food: 50, hp: 12, water: 0, fatigue: 0 },
  soup: { id: 'soup', name: '🍲 Súp rau nóng', weight: 0.6, kind: 'food', desc: '+60 Đói, +20 Máu, +25 Khát, đỡ mệt', food: 60, hp: 20, water: 25, fatigue: -10 },
  stew: { id: 'stew', name: '🥘 Thịt hầm rau củ', weight: 0.7, kind: 'food', desc: '+75 Đói, +25 Máu, +10 Khát, tâm trạng tốt', food: 75, hp: 25, water: 10, fatigue: -15 },
  // loop4-forage: nấm nướng — kể cả nấm độc, nấu chín là ăn được.
  cooked_mushroom: { id: 'cooked_mushroom', name: '🍄 Nấm nướng nóng', weight: 0.3, kind: 'food', desc: '+30 Đói, +8 Máu (nấm độc nấu chín thành an toàn)', food: 30, hp: 8, water: 0, fatigue: 0 },
  // feat-hanoifood: 5 món Hà Nội — đều hơn đồ hộp (+38/+6) như mọi
  // món nấu khác; phở/canh chua là món nước nên bù khát nhiều +
  // ấm người; bún chả/cơm rang/bánh mì đỡ mệt (tâm trạng tốt).
  pho_ga: { id: 'pho_ga', name: '🍜 Phở gà nóng', weight: 0.7, kind: 'food', desc: '+70 Đói, +25 Máu, +30 Khát, ấm người', food: 70, hp: 25, water: 30, fatigue: -15, warm: 0.5 },
  bun_cha: { id: 'bun_cha', name: '🍖 Bún chả', weight: 0.7, kind: 'food', desc: '+75 Đói, +20 Máu, +10 Khát, tâm trạng tốt', food: 75, hp: 20, water: 10, fatigue: -15 },
  banh_mi: { id: 'banh_mi', name: '🥖 Bánh mì thịt nướng', weight: 0.5, kind: 'food', desc: '+65 Đói, +15 Máu, ăn được ngay khi đi đường', food: 65, hp: 15, water: 0, fatigue: -10 },
  fried_rice: { id: 'fried_rice', name: '🍚 Cơm rang', weight: 0.5, kind: 'food', desc: '+60 Đói, +20 Máu, tâm trạng tốt', food: 60, hp: 20, water: 0, fatigue: -10 },
  canh_chua: { id: 'canh_chua', name: '🍲 Canh chua cá', weight: 0.7, kind: 'food', desc: '+55 Đói, +15 Máu, +30 Khát, ấm người', food: 55, hp: 15, water: 30, fatigue: -10, warm: 0.5 },
  // Đợt 5-chicken: trứng luộc — hơn trứng sống (+12/+1) vì đã nấu
  // chín, vẫn kém đồ hộp (+38/+6) như mọi món nấu 1 nguyên liệu.
  boiled_egg: { id: 'boiled_egg', name: '🥚 Trứng luộc', weight: 0.06, kind: 'food', desc: '+25 Đói, +3 Máu', food: 25, hp: 3, water: 0, fatigue: 0 },
};

/** Resolve a 'veg' slot to the vegetable the player actually holds
 *  (first one found), or null when none is held. */
export function resolveVeg3D(countItem: (id: string) => number): string | null {
  for (const v of VEG_IDS_3D) if (countItem(v) > 0) return v;
  return null;
}

/** Can this recipe be cooked with the given inventory counts?
 *  A 'veg' slot is satisfied by any one harvested vegetable. */
export function canCook3D(recipe: CookRecipe3D, countItem: (id: string) => number): boolean {
  // Count concrete needs; 'veg' counts once against the resolved veg.
  const need = new Map<string, number>();
  for (const n of recipe.needs) {
    const id = n === 'veg' ? resolveVeg3D(countItem) : n;
    if (id === null) return false;
    need.set(id, (need.get(id) ?? 0) + 1);
  }
  for (const [id, qty] of need) if (countItem(id) < qty) return false;
  return true;
}

/** Human-readable ingredient list for a recipe ("1 Thịt tươi + 1 Rau
 *  bất kỳ + 1 Chai nước suối"). */
export function recipeNeedsText3D(recipe: CookRecipe3D, itemName: (id: string) => string): string {
  return recipe.needs.map((n) => (n === 'veg' ? '1 Rau bất kỳ' : `1 ${itemName(n)}`)).join(' + ');
}

// --- Eating: raw food & spoiled food ----------------------------------------

/** Vanilla-style raw-meat risk: eating raw meat/fish poisons ~60%
 *  of the time (B41 food poisoning chance; the old 3D code poisoned
 *  100% of the time). `rng` is injected so checks stay deterministic. */
export function rawMeatPoisons3D(rng: () => number = Math.random): boolean {
  return rng() < 0.6;
}

/** Poison added (deep.poison 0..100) when raw meat/fish poisons you. */
export const RAW_MEAT_POISON_3D = 45;

export interface SpoiledEat3D {
  /** hunger restored (already scaled for the stage) */
  food: number;
  /** hp restored */
  hp: number;
  /** poison added (0 when the roll says safe) */
  poison: number;
  /** did this bite poison the player? */
  poisoned: boolean;
}

/**
 * Eating a perishable at a given spoil stage. Fresh raw meat/fish:
 * +18 Đói (old value) with a 60% poison roll; fresh veg is safe
 * raw (+30/+4, as loop1-farming set). Stale: half the hunger and a
 * poison roll (50% meat/fish, 25% veg). Rotten: almost no nutrition
 * and CERTAIN poisoning (+60 meat/fish, +50 veg) — never worth it.
 */
export function spoiledEat3D(
  id: string,
  stage: SpoilStage,
  rng: () => number = Math.random,
): SpoiledEat3D {
  const isMeat = id === 'raw_meat' || id === 'fish';
  const freshFood = isMeat ? 18 : 30;
  const freshHp = isMeat ? 0 : 4;
  if (stage === 'fresh') {
    if (isMeat) {
      const poisoned = rawMeatPoisons3D(rng);
      return { food: freshFood, hp: freshHp, poison: poisoned ? RAW_MEAT_POISON_3D : 0, poisoned };
    }
    return { food: freshFood, hp: freshHp, poison: 0, poisoned: false };
  }
  if (stage === 'stale') {
    const chance = isMeat ? 0.5 : 0.25;
    const poisoned = rng() < chance;
    return {
      food: Math.round(freshFood / 2),
      hp: 0,
      poison: poisoned ? (isMeat ? 30 : 25) : 0,
      poisoned,
    };
  }
  // rotten: certain poisoning, barely any nutrition.
  return { food: 5, hp: 0, poison: isMeat ? 60 : 50, poisoned: true };
}

// --- Cooking with spoiled ingredients (loop4-e-hijack) ----------------------

/** Worst spoil stage among a recipe's concrete ingredient ids
 *  ('fresh' < 'stale' < 'rotten'). The caller resolves 'veg' slots
 *  to the vegetable actually held first. Non-perishables are fresh. */
export function worstIngredientStage3D(
  ids: readonly string[],
  stageOf: (id: string) => SpoilStage,
): SpoilStage {
  let worst: SpoilStage = 'fresh';
  for (const id of ids) {
    const s = stageOf(id);
    if (s === 'rotten') return 'rotten';
    if (s === 'stale') worst = 'stale';
  }
  return worst;
}

/** Eating a dish cooked from stale/rotten ingredients. Vanilla B41:
 *  cooking does NOT clean rotten food — the dish itself is tainted.
 *  Stale: 50% poison +30 (same odds/amount as eating stale meat
 *  raw); rotten: certain poison +50; fresh: never. */
export function taintedDishEat3D(
  stage: SpoilStage,
  rng: () => number = Math.random,
): { poison: number; poisoned: boolean } {
  if (stage === 'fresh') return { poison: 0, poisoned: false };
  if (stage === 'stale') {
    const poisoned = rng() < 0.5;
    return { poison: poisoned ? 30 : 0, poisoned };
  }
  return { poison: 50, poisoned: true };
}

/** Tainted dishes held by the player: dish id -> tainted units owned
 *  (bag + vehicle trunks) and the worst stage among them. A stack
 *  merges good and tainted dishes, so the count — not the position
 *  in the stack — decides; tainted units are eaten first. */
export interface TaintedDishEntry3D { n: number; stage: SpoilStage }
export type TaintedDishMap3D = Record<string, TaintedDishEntry3D>;

/** Record one freshly cooked dish: fresh ingredients change nothing,
 *  a stale/rotten ingredient makes the dish tainted at that stage
 *  (a later worse cook upgrades the stored stage). */
export function noteTaintedDish3D(map: TaintedDishMap3D, dishId: string, stage: SpoilStage): void {
  if (stage === 'fresh') return;
  const e = map[dishId];
  if (!e) { map[dishId] = { n: 1, stage }; return; }
  e.n += 1;
  if (stage === 'rotten') e.stage = 'rotten';
}

/** Cap each tainted count at the units actually owned (bag + trunks)
 *  and drop entries with nothing left — dishes dropped, stored away
 *  for good, or eaten must not haunt a fresh dish cooked later. */
export function pruneTaintedDishes3D(map: TaintedDishMap3D, owned: (id: string) => number): void {
  for (const id of Object.keys(map)) {
    const e = map[id];
    e.n = Math.min(Math.max(0, Math.floor(e.n)), owned(id));
    if (e.n <= 0) delete map[id];
  }
}

// --- Campfire [E] entry (S6c2) ----------------------------------------------
// S6c2: entry 'campfire' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerCampfireInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryCampfireInteract() cũ ở main3d.ts.
// Logic giữ nguyên từng nhánh: có xăng/vải thì châm thêm; không
// thì báo thời gian cháy còn lại / đã tắt. Lửa đặt sẵn thắng các
// hành động địa hình (nông trại/hái lượm/câu cá) nhưng thua mọi vật
// đặt sẵn + xe phía trên. Mọi thứ main3d sở hữu (lửa gần nhất, túi
// đồ) đi qua CampfireInteractHost gắn trên InteractCtx — module này
// vẫn thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic lửa trại cần từ thế giới game — main3d bind 1
 *  lần ở boot (campfireHost) và gắn vào InteractCtx; check node
 *  dùng mock host để chạy tryCampfireInteract3D mà không cần
 *  browser. */
export interface CampfireInteractHost {
  /** Lửa trại đã đặt gần nhất trong tầm nấu, null nếu không có. */
  nearestCampfire(): Campfire3D | null;
  removeItem(id: string, qty: number): boolean;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau khi châm thêm nhiên liệu. */
  persist(): void;
}

/** [E] lửa trại đã đặt gần nhất (loop8-e-priority): có xăng/vải
 *  thì châm thêm; không thì báo thời gian cháy còn lại / đã tắt.
 *  Lửa đặt sẵn thắng các hành động địa hình (nông trại/hái lượm/
 *  câu cá) nhưng thua mọi vật đặt sẵn + xe phía trên. */
export function tryCampfireInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.campfire;
  if (!host) return false;
  const nearFire = host.nearestCampfire();
  if (!nearFire) return false;
  if (ctx.countItem('fuel') > 0 && nearFire.fuel < CAMPFIRE3D.fuelMax) {
    host.removeItem('fuel', 1);
    const added = refuelCampfire3D(nearFire);
    host.chime();
    host.toast(`⛽ Đã châm xăng lửa trại (+${added}% → ${Math.round(nearFire.fuel)}%, cháy ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ nữa)`);
    host.persist(); return true;
  }
  if (ctx.countItem('cloth') > 0 && nearFire.fuel < CAMPFIRE3D.fuelMax) {
    host.removeItem('cloth', 1);
    const added = refuelCampfire3D(nearFire, CAMPFIRE3D.clothFuel);
    host.chime();
    host.toast(`🧵 Đã thêm vải làm mồi (+${added}% → ${Math.round(nearFire.fuel)}%, cháy ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ nữa)`);
    host.persist(); return true;
  }
  if (nearFire.fuel <= 0) host.toast('🔥 Lửa đã tắt! Cần Can xăng hoặc Vải để nhóm lại.');
  else host.toast(`🔥 Lửa trại đang cháy — còn ~${campfireHoursLeft3D(nearFire).toFixed(1)} giờ${ctx.countItem('fuel') > 0 || ctx.countItem('cloth') > 0 ? ' · [E] châm thêm' : ' · Cần Can xăng/Vải để châm thêm'} · [K] nấu ăn`);
  return true;
}

/** Đăng ký entry 'campfire' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, thay cho entry inline cũ trong
 *  registerAllInteracts). Priority 89, radius CAMPFIRE3D.cookReach,
 *  group 'placed' — sau xẻ thịt (88), trước nông trại (90). */
export function registerCampfireInteracts(): void {
  registerInteract({
    id: 'campfire', priority: 89, group: 'placed', radius: CAMPFIRE3D.cookReach,
    find: (ctx) => {
      const host = ctx.campfire;
      if (!host) return null;
      const f = host.nearestCampfire();
      if (!f) return null;
      return { id: `campfire:${f.x},${f.z}`, dist: Math.hypot(f.x - ctx.px, f.z - ctx.pz), data: f };
    },
    prompt: (_t, ctx) => {
      const host = ctx.campfire;
      if (!host) return null;
      const cf = host.nearestCampfire();
      if (!cf) return null;
      return cf.fuel > 0 ? `🔥 [E] Lửa trại (~${campfireHoursLeft3D(cf).toFixed(1)} giờ) · [K] nấu ăn` : '🔥 [E] Lửa trại đã tắt — châm xăng/vải để nhóm lại';
    },
    canAct: () => true,
    act: (_t, ctx) => { tryCampfireInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `cookingCampfires` + `cookingSpoil` + `cookingTainted`
// sống ở đây, đăng ký ở boot trong main3d.ts (registerCookingSave)
// — thay cho payload inline trong saveGame + khối restore trong
// loadZone. Save cũ thiếu thì bắt đầu với không lửa / đồng hồ spoil
// mới / không món nhiễm độc.
export interface CookingSaveHost {
  campfires(): Campfire3D[];
  addCampfire(f: Campfire3D): void;
  spoil(): CookingSpoilMap;
  setSpoil(m: CookingSpoilMap): void;
  tainted(): TaintedDishMap3D;
  setTainted(m: TaintedDishMap3D): void;
  /** Id món đang cầm trong túi (để cắt spoil của món không còn). */
  inventoryIds(): string[];
  /** Số lượng món ăn đang sở hữu (để cắt món nhiễm độc không còn). */
  ownedDishQty(id: string): number;
}
export function registerCookingSave(): void {
  registerSaveFragment({
    id: 'cooking', keys: ['cookingCampfires', 'cookingSpoil', 'cookingTainted'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.cooking!;
      return {
        cookingCampfires: h.campfires().map((f) => ({ x: +f.x.toFixed(1), z: +f.z.toFixed(1), fuel: Math.round(f.fuel), zone: f.zone ?? ctx.zoneSlug })),
        cookingSpoil: h.spoil(),
        cookingTainted: h.tainted(),
      };
    },
    restore: (data, ctx) => {
      const h = ctx.cooking!;
      if (Array.isArray(data.cookingCampfires)) {
        for (const c of data.cookingCampfires as { x: number; z: number; fuel?: number; zone?: string }[]) {
          if (!Number.isFinite(c.x) || !Number.isFinite(c.z)) continue;
          h.addCampfire(newCampfire3D(c.x, c.z, c.fuel ?? 0, ctx.nowAbsMin, c.zone));
        }
      }
      if (data.cookingSpoil && typeof data.cookingSpoil === 'object') {
        const spoil: CookingSpoilMap = {};
        for (const [id, day] of Object.entries(data.cookingSpoil as Record<string, unknown>)) {
          if (typeof day === 'number' && Number.isFinite(day)) spoil[id] = day;
        }
        pruneSpoilMap3D(spoil, h.inventoryIds());
        h.setSpoil(spoil);
      }
      if (data.cookingTainted && typeof data.cookingTainted === 'object') {
        const tainted: TaintedDishMap3D = {};
        for (const [id, e] of Object.entries(data.cookingTainted as Record<string, unknown>)) {
          if (e && typeof e === 'object') {
            const n = (e as { n?: unknown }).n;
            const stage = (e as { stage?: unknown }).stage;
            if (typeof n === 'number' && Number.isFinite(n) && (stage === 'stale' || stage === 'rotten')) tainted[id] = { n, stage };
          }
        }
        pruneTaintedDishes3D(tainted, (id) => h.ownedDishQty(id));
        h.setTainted(tainted);
      }
    },
  });
}
