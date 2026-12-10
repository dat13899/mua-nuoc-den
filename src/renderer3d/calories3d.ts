// Mô hình calo / cân nặng / dinh dưỡng kiểu Project Zomboid B41/B42
// (đợt 17, việc 4/4) — trước đây ăn gì cũng như nhau ngoài độ no
// (ItemDef chỉ có hunger/thirst, state.food 0–100): kẹo = cơm, không
// tăng/giảm cân, không trait Béo/Gầy, không ảnh hưởng cân nặng lên
// sức mạnh/thể lực như vanilla.
//
// Vanilla tham chiếu (B41/B42, số liệu game không công bố công thức
// chính xác nên hệ số dưới đây là tự chọn, ghi rõ trong CALORIES3D):
// - Mỗi món ăn có calo riêng (kẹo/mứt thấp, cơm/thịt/món nấu cao).
// - Nhu cầu ngày ~2200 kcal ở 75 kg, tỉ lệ theo cân nặng.
// - Ăn vượt nhu cầu thì tăng cân dần, đói kéo dài thì giảm cân dần;
//   1 kg mỡ ≈ 7700 kcal (quy ước dinh dưỡng chuẩn, vanilla dùng
//   ~3500 kcal / 0,45 kg ≈ 7778 kcal/kg — làm tròn 7700).
// - Quá cân: chạy chậm hơn, thể lực tối đa giảm (vanilla: Overweight
//   giảm Fitness/Sức mạnh). Quá gầy: yếu hơn, hồi máu chậm hơn
//   (vanilla: Underweight giảm Strength).
// - Trait Béo (+6 điểm, B41: Overweight) / Gầy (+6 điểm, B41:
//   Underweight): khởi đầu nặng/nhẹ hơn, đói nhanh/chậm hơn.
//
// Tích hợp: ăn (useInventoryItem) cộng calo theo id + tầng hỏng
// (tươi ×1, ôi ×0,5, thiu ×0,25); tick theo phút game trong animate()
// đốt calo cơ bản theo cân nặng + chạy nước rút +10 kcal/phút game;
// chốt sổ cuối ngày khi đổi ngày: cân += (ăn − đốt)/7700 rồi reset
// 2 counter. Moodle 'overweight'/'underweight' (warn/bad). Lưu save
// fragment 'calories' (field optional, không bump v5).
import { registerSaveFragment, type SaveCtx, type SaveFragment } from './save3d';
import type { MoodleSev } from './moodles3d';

/** Hằng số mô hình calo — tự chọn theo chuẩn Zomboid, xem header. */
export const CALORIES3D = {
  /** Cân nặng khởi đầu mặc định (kg). */
  startWeightKg: 75,
  /** Cân khởi đầu trait Béo / Gầy (kg). */
  fatStartKg: 95,
  thinStartKg: 60,
  /** 1 kg mỡ ≈ 7700 kcal. */
  kcalPerKg: 7700,
  /** Nhu cầu ngày ở 75 kg (kcal) — tỉ lệ theo cân nặng. */
  dailyNeedKcalBase: 2200,
  /** Đốt thêm khi chạy nước rút (kcal / phút game). */
  sprintBurnPerMin: 10,
  /** Ngưỡng thừa cân: ≥ 90 warn, ≥ 110 bad (moodle). */
  overweightAt: 90,
  obeseAt: 110,
  /** Ngưỡng quá gầy: < 60 warn, < 50 bad (moodle). */
  underweightAt: 60,
  severeThinAt: 50,
  /** Kẹp cân nặng (kg). */
  minWeightKg: 40,
  maxWeightKg: 150,
  /** Tốc độ chạy: −1% mỗi kg quá 90, sàn ×0,85. */
  speedPerKgOver: 0.01,
  speedFloor: 0.85,
  /** Thể lực tối đa: −0,5% mỗi kg quá 90 (sàn ×0,80); quá gầy
   *  −0,3% mỗi kg dưới 60 (sàn ×0,90). */
  staminaPerKgOver: 0.005,
  staminaFloorOver: 0.80,
  staminaPerKgUnder: 0.003,
  staminaFloorUnder: 0.90,
  /** Sức mạnh / cận chiến: −1% mỗi kg dưới 60, sàn ×0,85. */
  strengthPerKgUnder: 0.01,
  strengthFloor: 0.85,
  /** Hồi máu: −0,5% mỗi kg dưới 60, sàn ×0,85. */
  healPerKgUnder: 0.005,
  healFloor: 0.85,
  /** Trait Béo đói nhanh ×1,15 / Gầy đói chậm ×0,9 (hệ số foodDrain). */
  foodDrainFatMult: 1.15,
  foodDrainThinMult: 0.9,
  /** Tỉ lệ calo theo tầng hỏng: tươi / ôi / thiu. */
  stageCalorieMult: { fresh: 1, stale: 0.5, rotten: 0.25 },
} as const;

/** Giai đoạn hỏng (cùng tên với SpoilStage bên cooking3d.ts). */
export type CalorieStage = 'fresh' | 'stale' | 'rotten';

/** Calo một phần ăn tươi (kcal) — tự chọn plausibly theo phần ăn
 *  ngoài đời (đồ hộp ~340, cơm ~350, thịt nướng ~450, phở ~480,
 *  cơm rang ~550, bánh chưng ~500, mứt Tết ~180, rau củ 30–40,
 *  quả dại 60, bia 150, cà-phê 5, nước 0). Món lạ không có trong
 *  bảng = 0 kcal (check bao phủ: mọi id ăn được trong catalog 3D
 *  phải có mặt trong bảng). */
export const CALORIES_KCAL: Record<string, number> = {
  // Catalog 3D (ITEMS): đồ hộp / thịt / cá / rau củ / đồ khô.
  canned_food: 340, raw_meat: 250, cooked_food: 450, fish: 180,
  berries: 60, mushroom: 40, mushroom_toxic: 40, herbs: 20,
  egg: 70, boiled_egg: 70, cabbage: 40, carrot: 35, potato: 90,
  tomato: 30, rice: 350, noodles: 320, bread: 220,
  banh_chung: 500, mut_tet: 180,
  salted_meat: 200, salted_fish: 180,
  dried_meat: 250, dried_fish: 220, dried_veg: 120,
  dried_berries: 80, dried_mushroom: 90,
  // Món nấu [K] (COOKING_ITEMS, đã merge vào ITEMS).
  grilled_fish: 300, soup: 280, stew: 550, cooked_mushroom: 90,
  pho_ga: 480, bun_cha: 520, banh_mi: 380, fried_rice: 550,
  canh_chua: 300,
  // Đồ uống có calo + thảo mộc ăn kèm (kind med, +5 Đói).
  beer: 150, coffee: 5, water_bottle: 0, dirty_water: 0,
  lemongrass: 10,
};

/** State calo/cân nặng lưu trong save (fragment 'calories'). */
export interface CalorieSave3D {
  /** Cân nặng hiện tại (kg). */
  weightKg: number;
  /** Calo đã ăn trong ngày game hiện tại. */
  calEatenToday: number;
  /** Calo đã đốt trong ngày game hiện tại. */
  calBurnedToday: number;
  /** Ngày game đã chốt sổ lần cuối (state.day lúc chốt). */
  dayCounted: number;
}

export function clampWeightKg(v: number): number {
  if (!Number.isFinite(v)) return CALORIES3D.startWeightKg;
  return Math.min(CALORIES3D.maxWeightKg, Math.max(CALORIES3D.minWeightKg, v));
}

export function freshCaloriesSave3D(weightKg: number = CALORIES3D.startWeightKg): CalorieSave3D {
  return { weightKg: clampWeightKg(weightKg), calEatenToday: 0, calBurnedToday: 0, dayCounted: 1 };
}

/** Save cũ không có fragment 'calories' thì khởi đầu 75 kg, ngày 1. */
export function caloriesSaveFromSave(v: unknown): CalorieSave3D {
  const o = (v ?? {}) as Partial<CalorieSave3D>;
  return {
    weightKg: clampWeightKg(typeof o.weightKg === 'number' ? o.weightKg : CALORIES3D.startWeightKg),
    calEatenToday: Number.isFinite(o.calEatenToday) ? Math.max(0, o.calEatenToday as number) : 0,
    calBurnedToday: Number.isFinite(o.calBurnedToday) ? Math.max(0, o.calBurnedToday as number) : 0,
    dayCounted: Number.isFinite(o.dayCounted) ? Math.max(1, Math.floor(o.dayCounted as number)) : 1,
  };
}

/** Cân nặng khởi đầu theo trait đã chọn (Béo 95 / Gầy 60 / thường 75). */
export function startWeightKgForTraits(traits: string[]): number {
  if (traits.includes('fat')) return CALORIES3D.fatStartKg;
  if (traits.includes('thin')) return CALORIES3D.thinStartKg;
  return CALORIES3D.startWeightKg;
}

/** Hệ số đói theo trait (Béo ×1,15 / Gầy ×0,9 — nhân vào foodDrain). */
export function foodDrainMultForTraits(traits: string[]): number {
  if (traits.includes('fat')) return CALORIES3D.foodDrainFatMult;
  if (traits.includes('thin')) return CALORIES3D.foodDrainThinMult;
  return 1;
}

/** Nhu cầu calo/ngày (kcal), tỉ lệ theo cân nặng (2200 ở 75 kg). */
export function dailyNeedKcal(weightKg: number): number {
  return Math.round((CALORIES3D.dailyNeedKcalBase * weightKg) / CALORIES3D.startWeightKg);
}

/** Calo một lần ăn món id ở tầng hỏng stage (làm tròn, món lạ = 0). */
export function caloriesForEat(id: string, stage: CalorieStage = 'fresh'): number {
  const base = CALORIES_KCAL[id] ?? 0;
  return Math.round(base * CALORIES3D.stageCalorieMult[stage]);
}

/** Ăn 1 món: cộng calo hôm nay (không đổi độ no — chỉ thêm song song). */
export function caloriesAfterEat(save: CalorieSave3D, id: string, stage: CalorieStage = 'fresh'): CalorieSave3D {
  return { ...save, calEatenToday: save.calEatenToday + caloriesForEat(id, stage) };
}

/** Tick theo phút game: đốt calo cơ bản (nhu cầu ngày / 1440 phút) +
 *  chạy nước rút +10 kcal/phút; đổi ngày thì chốt sổ: cân +=
 *  (ăn − đốt)/7700 rồi reset 2 counter. Trả về save mới. */
export function tickCaloriesPerMin(save: CalorieSave3D, dtMin: number, day: number, sprinting: boolean): CalorieSave3D {
  let next = save;
  if (day !== save.dayCounted) {
    const deltaKg = (save.calEatenToday - save.calBurnedToday) / CALORIES3D.kcalPerKg;
    next = {
      weightKg: clampWeightKg(save.weightKg + deltaKg),
      calEatenToday: 0,
      calBurnedToday: 0,
      dayCounted: day,
    };
  }
  const burnPerMin = dailyNeedKcal(next.weightKg) / 1440 + (sprinting ? CALORIES3D.sprintBurnPerMin : 0);
  return { ...next, calBurnedToday: next.calBurnedToday + burnPerMin * Math.max(0, dtMin) };
}

/** Hệ số tốc độ chạy theo cân nặng (≥90: −1%/kg, sàn ×0,85). */
export function weightSpeedMult(weightKg: number): number {
  const over = Math.max(0, weightKg - CALORIES3D.overweightAt);
  return Math.max(CALORIES3D.speedFloor, 1 - over * CALORIES3D.speedPerKgOver);
}

/** Hệ số thể lực tối đa (quá cân −0,5%/kg sàn ×0,80; quá gầy
 *  −0,3%/kg sàn ×0,90). */
export function weightStaminaMult(weightKg: number): number {
  if (weightKg >= CALORIES3D.overweightAt) {
    return Math.max(CALORIES3D.staminaFloorOver, 1 - (weightKg - CALORIES3D.overweightAt) * CALORIES3D.staminaPerKgOver);
  }
  if (weightKg < CALORIES3D.underweightAt) {
    return Math.max(CALORIES3D.staminaFloorUnder, 1 - (CALORIES3D.underweightAt - weightKg) * CALORIES3D.staminaPerKgUnder);
  }
  return 1;
}

/** Hệ số Sức mạnh / cận chiến (quá gầy −1%/kg dưới 60, sàn ×0,85). */
export function weightStrengthMult(weightKg: number): number {
  const under = Math.max(0, CALORIES3D.underweightAt - weightKg);
  return Math.max(CALORIES3D.strengthFloor, 1 - under * CALORIES3D.strengthPerKgUnder);
}

/** Hệ số hồi máu (quá gầy −0,5%/kg dưới 60, sàn ×0,85). */
export function weightHealMult(weightKg: number): number {
  const under = Math.max(0, CALORIES3D.underweightAt - weightKg);
  return Math.max(CALORIES3D.healFloor, 1 - under * CALORIES3D.healPerKgUnder);
}

/** Mức moodle cân nặng: ≥110 bad, ≥90 warn, <50 bad, <60 warn. */
export function weightSev(weightKg: number): MoodleSev | null {
  if (weightKg >= CALORIES3D.obeseAt || weightKg < CALORIES3D.severeThinAt) return 'bad';
  if (weightKg >= CALORIES3D.overweightAt || weightKg < CALORIES3D.underweightAt) return 'warn';
  return null;
}

/** Nhãn trạng thái cân nặng tiếng Việt. */
export function weightStatusLabel(weightKg: number): string {
  if (weightKg >= CALORIES3D.obeseAt) return 'Béo phì';
  if (weightKg >= CALORIES3D.overweightAt) return 'Thừa cân';
  if (weightKg < CALORIES3D.severeThinAt) return 'Gầy nặng';
  if (weightKg < CALORIES3D.underweightAt) return 'Gầy';
  return 'Bình thường';
}

/** Dòng mô tả cân nặng cho panel [K] / tooltip thanh Đói (kèm hệ
 *  số phạt đang áp dụng, làm tròn 2 chữ số). */
export function weightStatusText(weightKg: number): string {
  const label = weightStatusLabel(weightKg);
  const w = weightKg.toFixed(1);
  if (weightKg >= CALORIES3D.overweightAt) {
    return `${label} (${w} kg) — chạy ×${weightSpeedMult(weightKg).toFixed(2)}, thể lực tối đa ×${weightStaminaMult(weightKg).toFixed(2)}`;
  }
  if (weightKg < CALORIES3D.underweightAt) {
    return `${label} (${w} kg) — cận chiến ×${weightStrengthMult(weightKg).toFixed(2)}, hồi máu ×${weightHealMult(weightKg).toFixed(2)}, thể lực tối đa ×${weightStaminaMult(weightKg).toFixed(2)}`;
  }
  return `${label} (${w} kg)`;
}

/** Host save cho fragment 'calories' (theo mẫu panic/moodstats). */
export interface CaloriesSaveHost {
  state(): CalorieSave3D;
  setState(s: CalorieSave3D): void;
}

export function createCaloriesSaveFragment(): SaveFragment {
  return {
    id: 'calories',
    keys: ['calories'],
    phase: 'main' as const,
    save: (ctx: SaveCtx) => ({ calories: { ...ctx.calories!.state() } }),
    restore: (data: Record<string, unknown>, ctx: SaveCtx) => {
      ctx.calories!.setState(caloriesSaveFromSave(data.calories));
    },
  };
}

export function registerCaloriesSave(): void {
  registerSaveFragment(createCaloriesSaveFragment());
}
