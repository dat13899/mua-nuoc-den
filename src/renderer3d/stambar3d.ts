// Tách thanh Thể lực / Mệt mỏi kiểu Project Zomboid (UI đợt 12) —
// follow-up của barcolors đợt 11: trước đây 1 thanh "Mệt" duy nhất
// fill theo state.stamina (thể lực còn lại) nhưng màu theo
// deep.fatigue (đúng moodle 'fatigue') nên lúc fatigue 95 +
// stamina 100 thanh trông ĐẦY nhưng đỏ đậm toàn chiều dài — người
// chơi không phân biệt được "sắp kiệt sức" hay "buồn ngủ" (Zomboid
// tách riêng endurance và tiredness, panel [H] cũng đã tách 2 thanh
// Mệt / Thể lực — xem healthpanel3d.ts).
//   Thể lực (bar-stam): fill + số theo stamina, màu theo TỈ LỆ
//     stamina/staminaMax (< 30% vàng warn, < 10% đỏ đậm nhấp nháy
//     bad — cùng ngưỡng 30/10 như Đói/Khát, vì staminaMax thay đổi
//     theo cấp Thể lực nên ngưỡng phải tính theo tỉ lệ, không phải
//     số tuyệt đối).
//   Mệt mỏi (bar-fatigue): fill + số theo deep.fatigue, màu tái dùng
//     đúng fatigueBarSev của barcolors3d.ts (> 70 vàng, >= 90 đỏ
//     đậm nhấp nháy — khớp ngưỡng moodle, không định nghĩa lại).
// CHỈ đổi hiển thị: không đổi logic stamina/fatigue, không động
// save, không bump v5, không đổi ngưỡng moodle.
// Không THREE, không DOM — dùng được trong node check.
import type { BarSev } from './barcolors3d';

/** Ngưỡng vàng thanh Thể lực: dưới 30% stamina tối đa. */
export const STAMINA_WARN_BELOW_PCT = 30;

/** Ngưỡng đỏ thanh Thể lực: dưới 10% stamina tối đa. */
export const STAMINA_BAD_BELOW_PCT = 10;

/** Mức màu thanh Thể lực theo tỉ lệ stamina / staminaMax (0..100%):
 *  < 10% đỏ đậm nhấp nháy (bad), < 30% vàng (warn), còn lại giữ
 *  màu gốc (null). staminaMax <= 0 thì không có mức (null). */
export function staminaBarSev(stamina: number, staminaMax: number): BarSev {
  if (!(staminaMax > 0)) return null;
  const pct = (stamina / staminaMax) * 100;
  if (pct < STAMINA_BAD_BELOW_PCT) return 'bad';
  if (pct < STAMINA_WARN_BELOW_PCT) return 'warn';
  return null;
}
