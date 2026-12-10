// Toast giới hạn số lượng + nhật ký thông báo kiểu Project Zomboid
// (UI đợt 8): toast cũ chỉ append rồi xóa sau 2450ms, không cap,
// không hàng đợi, không log — burst 315 điểm gọi showToast che màn
// hình, cảnh báo quan trọng (Knox hấp hối, báo động hú, thú bỏ
// đi/chết) trôi như toast thường.
//
// Module THUẦN (không THREE/DOM): mọi quyết định sống ở đây để
// check node kiểm được; main3d.ts chỉ render DOM + nối dây.
// Không đổi logic game nào — chỉ phân loại mức độ, cap hiển thị
// và ghi nhật ký phiên chơi (không lưu save).

import { gameDateForDay } from './seasonal3d';

/** Mức độ toast: thường (2,45s), nghiêm trọng (7s + viền đỏ) hay
 *  gợi ý onboarding (5s + viền vàng, UI đợt 10). */
export type ToastLevel = 'normal' | 'critical' | 'hint';

/** Tối đa toast cùng lúc trên màn hình — toast cũ nhất mờ dần rồi xóa. */
export const TOAST_MAX_VISIBLE = 5;
/** Toast thường sống bao lâu (ms) — khớp animation fadeToast cũ. */
export const TOAST_NORMAL_MS = 2450;
/** Toast nghiêm trọng sống 6–8 giây (ms) — chọn 7s giữa khoảng. */
export const TOAST_CRITICAL_MS = 7000;
/** Toast gợi ý onboarding sống 5 giây (ms) — dài hơn toast thường
 *  để đọc kịp 1 câu, ngắn hơn toast nghiêm trọng. */
export const TOAST_HINT_MS = 5000;
/** Nhật ký giữ tối đa bao nhiêu mục gần nhất (chỉ phiên chơi). */
export const TOAST_LOG_MAX = 30;
/** Toast mờ dần rồi xóa trong bao lâu (ms) khi bị cap đẩy ra. */
export const TOAST_FADE_OUT_MS = 300;
/** Máu dưới ngưỡng này thì cảnh báo nghiêm trọng (1 lần/lượt chạm ngưỡng). */
export const TOAST_LOW_HP_BELOW = 25;
/** Hồi trên ngưỡng này thì lần sau chạm ngưỡng lại báo tiếp. */
export const TOAST_LOW_HP_RESET_AT = 30;

/** Mẫu text xác định toast nghiêm trọng — phân loại tự động cho mọi
 *  điểm gọi showToast cũ mà không phải sửa 315 chỗ:
 *  - Knox hấp hối: "Hấp hối vì nhiễm Knox"
 *  - Báo động nhà hú: "BÁO ĐỘNG ... hú còi"
 *  - Thú đồng hành bỏ đi: "bỏ đi vì đói" (chó/mèo)
 *  - Thú đồng hành chết: "đã chết — zombie cắn chết" (chó/mèo/gà
 *    qua worldSim) / "chết vì đói/khát" (gà qua chicken3d)
 *  - Hết xăng giữa đường: "Hết xăng giữa đường" (xe đang lái;
 *    máy phát hết xăng KHÔNG khớp mẫu này nên vẫn là thường).
 *  - Súng kẹt: "Súng bị kẹt! Bấm [R] để gỡ kẹt." — toast lúc kẹt
 *    xảy ra (combat3d) + toast ở lần bóp cò sau đều dùng đúng câu
 *    này. Cố ý KHÔNG khớp chung "kẹt" ("Đã gỡ kẹt súng!" là tin
 *    tốt, phải ở mức thường).
 *  Máu dưới 25 không phân loại bằng text được (không có trong
 *  text toast) nên main3d truyền level 'critical' tường minh tại
 *  điểm chạm ngưỡng trong syncHud.
 *  Cố ý KHÔNG khớp chung "chết" (vd "Đã dọn luống cây chết",
 *  "xe chết hẳn", "Động cơ chết máy" đều là thường). */
export const CRITICAL_TOAST_PATTERNS: readonly RegExp[] = [
  /hấp hối vì nhiễm knox/i,
  /BÁO ĐỘNG.*hú/,
  /bỏ đi vì đói/,
  /đã chết — zombie cắn chết/,
  /chết vì đói\/khát/,
  /hết xăng giữa đường/i,
  /súng bị kẹt/i,
];

/** Phân loại mức độ toast theo text — mặc định thường. */
export function classifyToast(msg: string): ToastLevel {
  return CRITICAL_TOAST_PATTERNS.some((re) => re.test(msg)) ? 'critical' : 'normal';
}

/** Thời gian sống của toast theo mức độ (ms). */
export function toastLifetimeMs(level: ToastLevel): number {
  return level === 'critical' ? TOAST_CRITICAL_MS : level === 'hint' ? TOAST_HINT_MS : TOAST_NORMAL_MS;
}

/** 1 mục nhật ký thông báo — kèm ngày/giờ trong game lúc toast hiện. */
export interface ToastLogEntry {
  msg: string;
  level: ToastLevel;
  day: number;
  hour: number;
  minute: number;
}

/** Thêm 1 mục vào nhật ký, cắt còn tối đa TOAST_LOG_MAX mục gần
 *  nhất (cũ nhất rơi ra). Trả về mảng mới, không mutate đầu vào. */
export function pushToastLog(log: readonly ToastLogEntry[], entry: ToastLogEntry): ToastLogEntry[] {
  const next = [...log, entry];
  return next.length > TOAST_LOG_MAX ? next.slice(next.length - TOAST_LOG_MAX) : next;
}

/** Dấu thời gian game của 1 mục: "Ngày 3 (3/1) · 14:05"
 *  (ngày 1 = 1/1/2026, khớp questDateText trong questlog3d). */
export function formatToastLogStamp(day: number, hour: number, minute: number): string {
  const gd = gameDateForDay(Math.max(1, Math.floor(day)));
  const hh = String(Math.floor(hour) % 24).padStart(2, '0');
  const mm = String(Math.floor(minute) % 60).padStart(2, '0');
  return `Ngày ${Math.max(1, Math.floor(day))} (${gd.dayOfMonth}/${gd.month}) · ${hh}:${mm}`;
}

/** Nhãn mức độ hiển thị trong nhật ký. */
export const TOAST_LEVEL_LABEL: Record<ToastLevel, string> = {
  normal: 'Thường',
  critical: 'Nghiêm trọng',
  hint: 'Gợi ý',
};

/** Class CSS cho mức độ trong nhật ký (ghép sau `toastlog-level `). */
export const TOAST_LEVEL_CLASS: Record<ToastLevel, string> = {
  normal: 'toastlog-normal',
  critical: 'toastlog-critical',
  hint: 'toastlog-hint',
};

/** Lọc tab Thông báo theo mức độ (UI đợt 18): 'all' = tất cả. */
export type ToastLogFilter = 'all' | ToastLevel;

/** Thứ tự chip lọc tab Thông báo (Tất cả trước, rồi 3 mức). */
export const TOAST_FILTER_ORDER: ToastLogFilter[] = ['all', 'normal', 'critical', 'hint'];

/** Lọc nhật ký toast theo mức độ — 'all' trả nguyên danh sách
 *  (cùng tham chiếu, không copy); lọc khác trả mảng mới, giữ
 *  nguyên thứ tự log (cũ → mới; render đảo ngược để mới nhất lên
 *  đầu). Không đổi gốc. */
export function filterToastLogEntries(
  log: ToastLogEntry[],
  filter: ToastLogFilter,
): ToastLogEntry[] {
  return filter === 'all' ? log : log.filter((t) => t.level === filter);
}
