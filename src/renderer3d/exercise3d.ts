// Tập thể dục tăng Sức mạnh / Thể lực 3D (đợt 3 — vòng lặp tính năng)
// — pure module, không THREE/DOM, để node-check được như cold3d.ts.
//
// Theo LOGIC THẬT của Project Zomboid (B41/B42): tập thể dục là
// cách duy nhất tăng 2 kỹ năng thụ động Sức mạnh (Strength) và
// Thể lực (Fitness) — chống đẩy tập tay/ngực → Sức mạnh, gập bụng
// tập cơ bụng → Thể lực, squat tập chân → Sức mạnh + Thể lực. Mỗi
// buổi tập tốn thời gian game + đói/khát/mệt, cho XP theo đúng hệ
// kỹ năng có sẵn (survival3d: 80 + 60×cấp, cap 10 — KHÔNG bịa hệ
// mới, chỉ thêm 2 key 'strength'/'fitness' vào SkillKey).
//
// Hiệu quả theo cấp (vanilla: Sức mạnh tăng sức mang vác + sát
// thương cận chiến, Thể lực tăng thể lực tối đa + hồi thể lực):
// - Sức mạnh: +1 kg sức chứa / cấp trên 1 (Lv.10: +9 kg) — cộng
//   vào effMaxWeightKg (hidecraft3d) qua inventory host.
// - Thể lực: +5 thể lực tối đa / cấp trên 1 (Lv.10: 145) —
//   staminaMax() trong main3d thay các trần 100 cứng.
// - Sức mạnh: sát thương cận chiến ×(1 + 3%/cấp trên 1) (Lv.10:
//   ×1,27) — nhân vào getMeleeMult của combat host.
//
// Quá sức (vanilla: tập khi kiệt sức thì căng cơ): bắt đầu buổi
// tập lúc mệt mỏi ≥75 thì sau buổi bị ĐAU CƠ 6 giờ game — tốc độ
// di chuyển ×0,9, hồi thể lực ×0,7. Tập khi đang đau cơ vẫn được
// nhưng nếu mệt ≥75 thì đau cơ gia hạn thêm 6 giờ.
// Tập đều (vanilla: tập quá nhiều trong ngày thì hiệu quả giảm):
// buổi thứ 4 trở đi trong cùng ngày game chỉ cho nửa XP.
//
// Không tập được khi: zombie trong 15 m (đang bị đuổi), thể lực
// <30, đói <10 hoặc khát <10, mệt mỏi ≥90.
// Buổi tập: 30 phút game (như ngủ/nấu: main3d cộng gameMinutes +
// advanceMedical — giờ thay đổi thì hourly tick chạy tự nhiên
// trong animate). Không có block giờ riêng — đau cơ hết hạn theo
// so sánh nowAbsMin, không cần tick.
//
// Save: field optional `exercise` qua save registry S8, không bump
// v5; save cũ thiếu field thì bắt đầu từ 0 (không đau, 0 buổi).

import { registerSaveFragment, type SaveCtx } from './save3d';
import type { SkillKey } from './survival3d';

export type ExerciseId = 'pushups' | 'situps' | 'squats' | 'burpees';

export interface ExerciseDef {
  id: ExerciseId;
  name: string;
  /** phút game mỗi buổi tập */
  minutes: number;
  /** thể lực tốn */
  staminaCost: number;
  /** đói tốn (điểm food 0..100) */
  foodCost: number;
  /** khát tốn (điểm water 0..100) */
  waterCost: number;
  /** mệt mỏi tăng (điểm fatigue 0..100) */
  fatigueCost: number;
  /** XP cho theo kỹ năng */
  xp: { key: Extract<SkillKey, 'strength' | 'fitness'>; amt: number }[];
}

export const EXERCISE3D = {
  /** zombie trong bán kính này thì không tập được (m) */
  zombieSafeRadiusM: 15,
  /** thể lực tối thiểu để bắt đầu buổi tập */
  minStaminaToStart: 30,
  /** đói/khát dưới ngưỡng này thì không tập được */
  minFoodToStart: 10,
  minWaterToStart: 10,
  /** mệt mỏi từ ngưỡng này thì không tập được */
  maxFatigueToStart: 90,
  /** mệt mỏi từ ngưỡng này lúc bắt đầu → đau cơ sau buổi */
  soreFatigueAt: 75,
  /** đau cơ kéo dài bấy nhiêu phút game */
  soreMinutes: 6 * 60,
  /** đau cơ: tốc độ di chuyển nhân với hệ số này */
  soreSpeedMult: 0.9,
  /** đau cơ: hồi thể lực nhân với hệ số này */
  soreRegenMult: 0.7,
  /** buổi thứ mấy trong ngày thì bắt đầu nửa XP */
  fullXpSessionsPerDay: 3,
  /** sức chứa + bấy nhiêu kg / cấp Sức mạnh trên 1 */
  carryKgPerStrengthLevel: 1,
  /** thể lực tối đa + bấy nhiêu / cấp Thể lực trên 1 */
  staminaMaxPerFitnessLevel: 5,
  /** sát thương cận chiến + bấy nhiêu % / cấp Sức mạnh trên 1 */
  meleeMultPerStrengthLevel: 0.03,
} as const;

/** 4 bài tập — theo vanilla: chống đẩy → Sức mạnh, gập bụng →
 *  Thể lực, squat → Sức mạnh + Thể lực (chia đôi), burpees →
 *  toàn thân, cường độ Heavy (đợt 24 smallfixes). Vanilla tính
 *  theo rep (burpees: Strength +4,8 + Fitness +3,2/rep); game này
 *  tính theo buổi 30 phút / tổng 35 XP như các bài khác nên chia
 *  21/14 theo đúng tỉ lệ vanilla 60/40 (4,8:3,2). Tốn hơn squat
 *  vì cường độ Heavy. Tạ chưa có trong catalog nên Bicep curls
 *  (cần tạ) để sau. */
export const EXERCISES: ExerciseDef[] = [
  {
    id: 'pushups', name: '💪 Chống đẩy', minutes: 30,
    staminaCost: 25, foodCost: 6, waterCost: 8, fatigueCost: 12,
    xp: [{ key: 'strength', amt: 35 }],
  },
  {
    id: 'situps', name: '🧘 Gập bụng', minutes: 30,
    staminaCost: 20, foodCost: 5, waterCost: 6, fatigueCost: 10,
    xp: [{ key: 'fitness', amt: 35 }],
  },
  {
    id: 'squats', name: '🦵 Squat', minutes: 30,
    staminaCost: 25, foodCost: 6, waterCost: 8, fatigueCost: 12,
    xp: [{ key: 'strength', amt: 25 }, { key: 'fitness', amt: 10 }],
  },
  {
    id: 'burpees', name: '🏋️ Burpees', minutes: 30,
    staminaCost: 30, foodCost: 7, waterCost: 9, fatigueCost: 14,
    xp: [{ key: 'strength', amt: 21 }, { key: 'fitness', amt: 14 }],
  },
];

export function exerciseDef(id: ExerciseId): ExerciseDef {
  return EXERCISES.find((e) => e.id === id)!;
}

/** Trạng thái tập (lưu save field `exercise`). */
export interface ExerciseSave {
  /** phút game tuyệt đối tới lúc hết đau cơ (0 = không đau) */
  soreUntilMin: number;
  /** ngày game của sessionsToday (đổi ngày thì đếm lại từ 0) */
  sessionsDay: number;
  /** số buổi đã tập trong sessionsDay */
  sessionsToday: number;
}

export function freshExercise3d(): ExerciseSave {
  return { soreUntilMin: 0, sessionsDay: 0, sessionsToday: 0 };
}

/** +kg sức chứa theo cấp Sức mạnh (cộng vào effMaxWeightKg). */
export function carryBonusKgForStrength(strengthLevel: number): number {
  return Math.max(0, Math.floor(strengthLevel) - 1) * EXERCISE3D.carryKgPerStrengthLevel;
}

/** Thể lực tối đa theo cấp Thể lực (thay trần 100 cứng). */
export function staminaMaxForFitness(fitnessLevel: number): number {
  return 100 + Math.max(0, Math.floor(fitnessLevel) - 1) * EXERCISE3D.staminaMaxPerFitnessLevel;
}

/** Hệ số sát thương cận chiến theo cấp Sức mạnh (nhân vào
 *  getMeleeMult của combat host). */
export function meleeMultForStrength(strengthLevel: number): number {
  return 1 + Math.max(0, Math.floor(strengthLevel) - 1) * EXERCISE3D.meleeMultPerStrengthLevel;
}

/** Đang đau cơ không (so sánh mốc phút game tuyệt đối). */
export function isSore(ex: ExerciseSave, nowMin: number): boolean {
  return nowMin < ex.soreUntilMin;
}

/** Text HUD khi đang đau cơ (syncHud gắn vào dòng môi trường,
 *  cùng chỗ coldHudText). */
export function soreHudText(ex: ExerciseSave, nowMin: number): string {
  return isSore(ex, nowMin) ? '🥵 Đau cơ' : '';
}

export interface ExercisePlayer {
  stamina: number;
  food: number;
  water: number;
  /** mệt mỏi 0..100 (deep.fatigue) */
  fatigue: number;
  /** khoảng cách tới zombie sống gần nhất (m), Infinity nếu không có */
  nearestZombieDistM: number;
}

/** Lý do không tập được (null = tập được). Thứ tự kiểm: zombie
 *  → kiệt sức → thể lực → đói/khát (wording pin ở check). */
export function exerciseBlocker(def: ExerciseDef, p: ExercisePlayer): string | null {
  void def;
  if (p.nearestZombieDistM < EXERCISE3D.zombieSafeRadiusM) return 'Có zombie gần đây — không tập được!';
  if (p.fatigue >= EXERCISE3D.maxFatigueToStart) return 'Kiệt sức rồi — ngủ đã rồi tập!';
  if (p.stamina < EXERCISE3D.minStaminaToStart) return 'Quá mệt để tập thể dục!';
  if (p.food < EXERCISE3D.minFoodToStart) return 'Đói quá — ăn đã rồi tập!';
  if (p.water < EXERCISE3D.minWaterToStart) return 'Khát quá — uống đã rồi tập!';
  return null;
}

export interface ExerciseResult {
  /** phút game buổi tập tốn */
  minutes: number;
  staminaDelta: number;
  foodDelta: number;
  waterDelta: number;
  fatigueDelta: number;
  /** XP thực nhận (đã chia nửa nếu tập quá 3 buổi/ngày) */
  xp: { key: Extract<SkillKey, 'strength' | 'fitness'>; amt: number }[];
  /** true = buổi này gây đau cơ (mệt ≥75 lúc bắt đầu) */
  soreApplied: boolean;
  /** true = nửa XP vì đã tập quá 3 buổi trong ngày */
  halfXp: boolean;
}

/** Áp 1 buổi tập: trừ chi phí, đếm buổi trong ngày, đau cơ nếu
 *  mệt ≥75 lúc bắt đầu. Không kiểm gate ở đây — main3d gọi
 *  exerciseBlocker trước. Trả kết quả để main3d áp vào state /
 *  deep + cộng thời gian + addXp. */
export function applyExerciseSession(
  ex: ExerciseSave,
  def: ExerciseDef,
  p: ExercisePlayer,
  nowMin: number,
): ExerciseResult {
  if (ex.sessionsDay !== Math.floor(nowMin / 1440) + 1) {
    // Đổi ngày game (ngày 1 = phút 0..1439): đếm buổi lại từ 0.
    // nowMin là phút game tuyệt đối kể từ đầu ngày 1.
    ex.sessionsDay = Math.floor(nowMin / 1440) + 1;
    ex.sessionsToday = 0;
  }
  ex.sessionsToday += 1;
  const halfXp = ex.sessionsToday > EXERCISE3D.fullXpSessionsPerDay;
  const soreApplied = p.fatigue >= EXERCISE3D.soreFatigueAt;
  if (soreApplied) ex.soreUntilMin = nowMin + EXERCISE3D.soreMinutes;
  return {
    minutes: def.minutes,
    staminaDelta: -def.staminaCost,
    foodDelta: -def.foodCost,
    waterDelta: -def.waterCost,
    fatigueDelta: def.fatigueCost,
    xp: def.xp.map((x) => ({ key: x.key, amt: halfXp ? Math.floor(x.amt / 2) : x.amt })),
    soreApplied,
    halfXp,
  };
}

// --- Save fragment (S8) -----------------------------------------------------

export function serializeExerciseSave(ex: ExerciseSave): ExerciseSave {
  return { soreUntilMin: ex.soreUntilMin, sessionsDay: ex.sessionsDay, sessionsToday: ex.sessionsToday };
}

/** Parse field `exercise` của save cũ/mới: số kẹp trong khoảng;
 *  save cũ thiếu field thì bắt đầu từ 0 (không đau, 0 buổi). */
export function parseExerciseSave(value: unknown): ExerciseSave {
  const fresh = freshExercise3d();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const v = value as Partial<ExerciseSave>;
  fresh.soreUntilMin = typeof v.soreUntilMin === 'number' && Number.isFinite(v.soreUntilMin)
    ? Math.max(0, Math.floor(v.soreUntilMin)) : 0;
  fresh.sessionsDay = typeof v.sessionsDay === 'number' && Number.isFinite(v.sessionsDay)
    ? Math.max(0, Math.floor(v.sessionsDay)) : 0;
  fresh.sessionsToday = typeof v.sessionsToday === 'number' && Number.isFinite(v.sessionsToday)
    ? Math.max(0, Math.floor(v.sessionsToday)) : 0;
  return fresh;
}

export interface ExerciseSaveHost {
  exercise(): ExerciseSave;
  setExercise(s: ExerciseSave): void;
}

export function registerExerciseSave(): void {
  registerSaveFragment({
    id: 'exercise', keys: ['exercise'], phase: 'main',
    save: (ctx: SaveCtx) => ({ exercise: serializeExerciseSave(ctx.exercise!.exercise()) }),
    restore: (data, ctx) => {
      const h = ctx.exercise!;
      h.setExercise(parseExerciseSave(data.exercise));
    },
  });
}
