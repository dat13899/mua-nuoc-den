// Sương mù buổi sáng (ý tưởng 8 — "SƯƠNG SỚM"): sáng sớm một số ngày sương
// dày đặc, tầm nhìn kém, Bóng Sương lẩn trong sương — nhưng câu cá thì
// nhanh cắn hơn. Chỉ logic thuần (không chạm DOM/canvas) để check + probe
// dùng chung với Game.
//
// Phân biệt với sương đã có sẵn:
// - Điềm đêm SUONG chỉ ảnh hưởng ĐÊM (tầm nhìn đêm ×0,7, sight 440→300);
//   điềm bị xóa thành NONE lúc bình minh nên sáng hôm sau không còn sương.
// - Màn sương bình minh trong atmosphere chỉ là hình ảnh (veil 0,7), không
//   có gameplay. SƯƠNG SỚM là trạng thái buổi sáng có gameplay riêng:
//   lịch riêng (40% + chắc chắn sau đêm SUONG), Bóng Sương phục kích,
//   chó Truy Dấu mạnh hơn, câu nhanh hơn.

/** Tỉ lệ ngày có sương khi đêm qua không phải SUONG (bằng tỉ lệ lịch bão). */
export const FOG_CHANCE = 0.4;
/** Sương tan hẳn lúc t = 0.14 (~8:30 sáng; t: 0 = bình minh, 0.25 = trưa). */
export const FOG_END_T = 0.14;
/** Ngưỡng "sương còn dày" để áp hiệu ứng gameplay (nhìn/tầm chó/câu). */
export const FOG_THICK = 0.3;
/** Tầm quái nhìn thấy bạn trong sương dày (440 bình thường, 300 như đêm SUONG). */
export const FOG_SIGHT_RANGE = 300;
/** Tầm chó Truy Dấu hiện hình Bóng Sương trong sương dày (300 bình thường). */
export const FOG_REVEAL_RANGE = 450;
/** Câu cá buổi sương: thời gian chờ cắn câu ×0,7 (như mưa to, cộng dồn). */
export const FOG_FISH_BITE_MULT = 0.7;
/** Bóng Sương chỉ phục kích từ đêm 2 (đêm 1 người chơi còn súng yếu). */
export const FOG_MISTLING_MIN_NIGHT = 2;

/** Quyết định sương sáng nay: đêm qua điềm SUONG thì sương chắc chắn còn
 * đọng lại tới sáng; không thì 40% ngẫu nhiên. */
export function rollMorningFog(prevNightSuong: boolean, rand: () => number = Math.random): boolean {
  return prevNightSuong || rand() < FOG_CHANCE;
}

/** Độ dày sương tại t01 (1 lúc bình minh → 0 lúc FOG_END_T), mượt smoothstep.
 * Chỉ buổi sáng (t < FOG_END_T); các buổi khác = 0. */
export function fogAmount(t01: number, foggy: boolean): number {
  if (!foggy) return 0;
  const t = ((t01 % 1) + 1) % 1;
  if (t >= FOG_END_T) return 0;
  const f = 1 - t / FOG_END_T;
  return f * f * (3 - 2 * f);
}

/** Số Bóng Sương ẩn trong sương sáng nay: 2 con, +1 mỗi 5 đêm, tối đa 4. */
export function fogMistlingCount(nightNumber: number): number {
  if (nightNumber < FOG_MISTLING_MIN_NIGHT) return 0;
  return 2 + Math.min(2, Math.floor(nightNumber / 5));
}
