// UI đợt 5 — tốc độ thời gian kiểu Project Zomboid (pure, node-checkable
// như craftsearch3d.ts). Zomboid có cụm nút Tạm dừng / 1× / 2× / 3×
// ngay dưới đồng hồ góc phải: chỉ Pause menu mới dừng thế giới, còn
// mở túi/chế tạo/bản đồ thì game vẫn chạy; tua nhanh khi chờ đợi.
// Module này chỉ chứa logic thuần: 4 mức tốc độ, nhãn, thứ tự xoay
// vòng của phím tắt, và hệ số nhân vào đồng hồ game. Cờ pause thật
// (modal pause/cài đặt) sống ở main3d vì nó đọc DOM.

// 0 = tạm dừng thế giới (đồng hồ + zombie + đói/khát đứng yên, nhưng
// KHÔNG mở modal pause); 1/2/3 = đồng hồ game chạy nhanh gấp bấy nhiêu.
export type TimeSpeed = 0 | 1 | 2 | 3;
export const TIME_SPEEDS = [0, 1, 2, 3] as const;
export const TIME_SPEED_DEFAULT: TimeSpeed = 1;
/** Nhãn nút trên HUD (giữ ngắn để vừa panel 262px). */
export const TIME_SPEED_LABELS: Record<TimeSpeed, string> = {
  0: '❚❚',
  1: '1×',
  2: '2×',
  3: '3×',
};
/** Tooltip từng nút. */
export const TIME_SPEED_TITLES: Record<TimeSpeed, string> = {
  0: 'Tạm dừng thế giới [T]',
  1: 'Tốc độ thường (1×) [T]',
  2: 'Nhanh ×2 [T]',
  3: 'Nhanh ×3 [T]',
};
/** Hệ số nhân vào đồng hồ game (dt * 4.0 phút/giây): 0 = đứng yên. */
export function timeSpeedFactor(speed: TimeSpeed): number {
  return speed;
}
/** Phím [T] xoay vòng 1× → 2× → 3× → tạm dừng → 1× (bắt đầu từ 1×
 *  vì đó là tốc độ mặc định; tạm dừng để cuối để không bấm nhầm). */
export function nextTimeSpeed(speed: TimeSpeed): TimeSpeed {
  if (speed === 1) return 2;
  if (speed === 2) return 3;
  if (speed === 3) return 0;
  return 1;
}
/** Mức tốc độ có hợp lệ không (dùng để kẹp giá trị lạ về mặc định). */
export function isTimeSpeed(v: unknown): v is TimeSpeed {
  return v === 0 || v === 1 || v === 2 || v === 3;
}
/** Giá trị lạ / thiếu → tốc độ thường (không throw). */
export function clampTimeSpeed(v: unknown): TimeSpeed {
  return isTimeSpeed(v) ? v : TIME_SPEED_DEFAULT;
}
