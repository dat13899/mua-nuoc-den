// Moodle Quá tải + phạt tốc độ khi mang nặng kiểu Project Zomboid
// (UI đợt 9) — CHỈ đổi cách hiển thị + tốc độ di chuyển, không đổi
// trần túi, không đổi logic chặn cứng của addItem (vẫn chặn khi vượt
// trần), không thêm field save, không bump v5. Ngưỡng tính trên tỉ
// lệ túi so với trần HIỆU DỤNG (state.maxWeight — đã gồm trait Khỏe
// mạnh +4 / Thể trạng yếu −2 / bao da +4 / Sức mạnh +1 kg/cấp trên 1,
// xem recalcMaxWeight trong inventory3d.ts), đúng cùng mẫu số mà
// addItem dùng để chặn nhặt:
//   - tỉ lệ < 80%: bình thường, không moodle, tốc độ không đổi.
//   - tỉ lệ >= 80%: moodle 'Nặng' (vàng) + di chuyển chậm 10% —
//     báo TRƯỚC khi túi đầy, để người chơi kịp bớt đồ.
//   - tỉ lệ >= 100% (túi đầy đúng trần): moodle 'Quá tải' (đỏ) +
//     di chuyển chậm 25%, không nhặt thêm được (addItem đã chặn).
// Không THREE, không DOM — dùng được trong node check.
import type { MoodleSev } from './moodles3d';

/** Tỉ lệ túi/trần bắt đầu báo nặng (vàng). */
export const OVERLOAD_WARN_RATIO = 0.8;
/** Tỉ lệ túi/trần báo quá tải (đỏ). */
export const OVERLOAD_BAD_RATIO = 1;
/** Hệ số tốc độ khi nặng (>= 80%): chậm 10%. */
export const OVERLOAD_WARN_SPEED_MULT = 0.9;
/** Hệ số tốc độ khi quá tải (>= 100%): chậm 25%. */
export const OVERLOAD_BAD_SPEED_MULT = 0.75;
/** Epsilon so sánh tỉ lệ — biên không trượt do float64. */
export const OVERLOAD_EPS = 1e-9;

/** Tỉ lệ túi so với trần (0 khi trần <= 0, không âm). */
export function overloadRatio(weightKg: number, maxKg: number): number {
  if (!(maxKg > 0)) return 0;
  return Math.max(0, weightKg / maxKg);
}

/** Mức moodle quá tải theo cân nặng: null dưới 80% trần. Epsilon 1e-9
 *  để biên không trượt do float (vd 9,6/12 = 0,7999… trong float64). */
export function overloadSev(weightKg: number, maxKg: number): MoodleSev | null {
  const ratio = overloadRatio(weightKg, maxKg);
  if (ratio >= OVERLOAD_BAD_RATIO - OVERLOAD_EPS) return 'bad';
  if (ratio >= OVERLOAD_WARN_RATIO - OVERLOAD_EPS) return 'warn';
  return null;
}

/** Hệ số nhân tốc độ di chuyển theo tỉ lệ túi/trần: 1 dưới 80%,
// 0,9 từ 80%, 0,75 từ 100% trở lên. Epsilon 1e-9 để biên không trượt
// do float (vd 9,6/12 = 0,7999… trong float64, vẫn phải là warn). */
export function overloadSpeedMult(ratio: number): number {
  if (ratio >= OVERLOAD_BAD_RATIO - OVERLOAD_EPS) return OVERLOAD_BAD_SPEED_MULT;
  if (ratio >= OVERLOAD_WARN_RATIO - OVERLOAD_EPS) return OVERLOAD_WARN_SPEED_MULT;
  return 1;
}
