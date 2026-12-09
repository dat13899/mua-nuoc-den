// Cảnh báo HP thấp kéo dài kiểu Project Zomboid (UI đợt 8) — CHỈ
// đổi cách hiển thị, không đổi logic game: không đổi sát thương,
// hồi máu, save (không thêm field, không bump v5). Ngưỡng HP < 25
// (maxHp 100) thì 3 dấu hiệu cùng bật, tắt hết khi HP hồi >= 25:
//   1. moodle 'low-hp' (bad, critical: true) — nhấp nháy như
//      knox-terminal, xếp bad trước nên không bị cắt bởi cap 2 hàng
//      của #moodles (xem moodles3d.ts).
//   2. Thanh Máu (#bar-hp) đỏ đậm + nhấp nháy (class .bar-hp-low);
//      các thanh khác không đổi.
//   3. Vignette đỏ (#hurt-vignette) duy trì mờ, opacity tỉ lệ với
//      độ thấp: HP 24 mờ nhẹ, HP 0 mờ nhất; flash 0,35s khi trúng
//      đòn (combat3d.ts setHurtTimer) giữ nguyên, vignette lấy max
//      của flash và mức duy trì (xem main3d.ts).
// Không THREE, không DOM — dùng được trong node check.
export const LOWHP_THRESHOLD = 25;

/** Opacity vignette duy trì: sàn 0,15 (HP 24 vẫn thấy mờ) tới
 *  trần 0,6 (HP 0) — dưới flash trúng đòn (opacity tới 1). */
export const LOWHP_VIGNETTE_MIN = 0.15;
export const LOWHP_VIGNETTE_MAX = 0.6;

/** HP thấp = dưới ngưỡng (HP 25 đúng ngưỡng thì KHÔNG thấp). */
export function isLowHp(hp: number): boolean {
  return hp < LOWHP_THRESHOLD;
}

/** Opacity vignette duy trì ở mức HP cho trước: 0 khi HP >= 25,
 *  tăng tuyến tính theo độ thấp xuống tới 0,6 khi HP 0. */
export function lowHpVignetteOpacity(hp: number): number {
  if (hp >= LOWHP_THRESHOLD) return 0;
  const t = Math.max(0, Math.min(1, 1 - hp / LOWHP_THRESHOLD));
  return LOWHP_VIGNETTE_MIN + (LOWHP_VIGNETTE_MAX - LOWHP_VIGNETTE_MIN) * t;
}
