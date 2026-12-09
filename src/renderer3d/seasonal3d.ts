// Lịch game + mùa Hà Nội + Tết (loop7-seasonal) — pure module, no DOM,
// no three.js, no Math.random, để node-check được như loot3d.ts.
//
// Trước đợt này 3D KHÔNG có khái niệm lịch/tháng: chỉ có bộ đếm ngày
// (`state.day`, ngày 1 = bắt đầu chơi) + `seasonForDay` giả — chu kỳ
// 28 ngày Xuân/Hè/Thu/Đông xoay vòng mỗi 7 ngày, không khớp Hà Nội
// thật và không bao giờ có Tết. Đợt này thay bằng LỊCH DƯƠNG THẬT:
//
// - Ngày game 1 = 1/1/2026 (dùng Date.UTC nên tự đúng số ngày từng
//   tháng, năm nhuận, sang năm — ngày 365 = 31/12/2026, ngày 366 =
//   1/1/2027; ngày 1/1/2026 thật là thứ Năm, nhưng game không dùng
//   thứ trong tuần nên không lưu).
// - Tết Bính Ngọ 2026: Mùng 1 = 17/2/2026 = ngày game 48. Tuần Tết
//   (loot Tết + đèn lồng) = ngày 45–55 (14/2–24/2).
// - Mùa Hà Nội (tháng dương lịch):
//     Mùa mưa      tháng 5–10: mưa nhiều, nóng ẩm.
//     Mùa lạnh/khô tháng 11–4: khô, lạnh (tháng 1 ~17°C, tháng 7 ~30°C).
//     Mùa nồm ẩm   tháng 2–4: CHỒNG lên mùa lạnh — ẩm mốc, đồ ăn
//       nhanh ôi, hay cảm cúm (không phải mùa riêng thứ ba mà là
//       "lạnh + nồm", nên loot tính cả hai hệ số).
// - Nhiệt độ trung bình tháng (Hà Nội, °C, làm tròn): T1 17, T2 19,
//   T3 22, T4 25, T5 28, T6 30, T7 30, T8 29, T9 28, T10 26, T11 22,
//   T12 18 — thay cho bảng Xuân 24 / Hè 33 / Thu 25 / Đông 14 cũ
//   của seasonForDay (survival3d.ts giờ gọi sang đây).
//
// Save: KHÔNG cần field mới — mọi thứ tính thuần từ `state.day`
// nên save cũ tương thích hoàn toàn, không bump version.

/** Hằng số lịch/mùa/Tết (ngày game = số ngày kể từ 1/1/2026). */
export const SEASONAL3D = {
  /** Năm/tháng/ngày dương lịch của ngày game 1. */
  epochYear: 2026,
  epochMonth: 1,
  epochDay: 1,
  /** Mùng 1 Tết Bính Ngọ 2026 = 17/2/2026 = ngày game 48. */
  tetDay: 48,
  /** Đầu tuần Tết: ngày 45 = 14/2/2026 (loot Tết + đèn lồng bắt đầu). */
  tetStartDay: 45,
  /** Cuối tuần Tết: ngày 55 = 24/2/2026. */
  tetEndDay: 55,
  /** Áo mưa chặn 70% tốc độ ướt khi đi mưa ngoài trời. */
  raincoatWetBlock: 0.7,
} as const;

/** Mùa chính theo tháng: mưa (5–10) hoặc lạnh/khô (11–4). */
export type SeasonKey3D = 'rainy' | 'cold';

export interface GameDate3D {
  /** Số ngày game (1 = 1/1/2026). */
  day: number;
  year: number;
  /** Tháng dương lịch 1–12. */
  month: number;
  /** Ngày trong tháng 1–31. */
  dayOfMonth: number;
  season: SeasonKey3D;
  /** True trong tháng 2–4 (nồm ẩm, chồng lên mùa lạnh). */
  humid: boolean;
  /** True trong tuần Tết (ngày 45–55). */
  tet: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const EPOCH_MS = Date.UTC(
  SEASONAL3D.epochYear,
  SEASONAL3D.epochMonth - 1,
  SEASONAL3D.epochDay,
);

/** Tên thứ tiếng Việt theo Date.getUTCDay (0 = Chủ nhật). Ngày game 1
 *  = 1/1/2026 thật là thứ Năm. */
export const WEEKDAYS_VI: readonly string[] = [
  'Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy',
] as const;

/** Thứ trong tuần (tiếng Việt) của ngày game `day` (ngày 1 = thứ Năm). */
export function weekdayVi(day: number): string {
  const d = Math.max(1, Math.floor(day) || 1);
  const t = new Date(EPOCH_MS + (d - 1) * DAY_MS);
  return WEEKDAYS_VI[t.getUTCDay()];
}

/** Ngày/tháng/mùa của ngày game `day` (lịch dương thật từ 1/1/2026). */
export function gameDateForDay(day: number): GameDate3D {
  const d = Math.max(1, Math.floor(day) || 1);
  const t = new Date(EPOCH_MS + (d - 1) * DAY_MS);
  const month = t.getUTCMonth() + 1;
  const season: SeasonKey3D = month >= 5 && month <= 10 ? 'rainy' : 'cold';
  return {
    day: d,
    year: t.getUTCFullYear(),
    month,
    dayOfMonth: t.getUTCDate(),
    season,
    humid: month >= 2 && month <= 4,
    tet: d >= SEASONAL3D.tetStartDay && d <= SEASONAL3D.tetEndDay,
  };
}

/** Mùa chính của ngày game: 'rainy' (tháng 5–10) hoặc 'cold' (tháng 11–4). */
export function seasonKeyForDay(day: number): SeasonKey3D {
  return gameDateForDay(day).season;
}

/** True trong mùa nồm ẩm Hà Nội (tháng 2–4). */
export function isHumidSeasonDay(day: number): boolean {
  return gameDateForDay(day).humid;
}

/** True trong tuần Tết (ngày game 45–55, quanh Mùng 1 Tết 17/2). */
export function isTetDay(day: number): boolean {
  return gameDateForDay(day).tet;
}

/** Tên mùa để hiện HUD ("Mùa Nồm" — nồm ưu tiên hơn lạnh vì nó là
 *  đặc trưng Hà Nội tháng 2–4; Tết không phải tên mùa, xem
 *  seasonLabelForDay). */
export function seasonNameForDay(day: number): string {
  const gd = gameDateForDay(day);
  if (gd.humid) return 'Nồm';
  return gd.season === 'rainy' ? 'Mưa' : 'Lạnh';
}

/** Nhãn mùa cho HUD đồng hồ: "🧧 Tết" trong tuần Tết, còn lại
 *  "Mùa mưa" / "Mùa lạnh" / "Mùa nồm". */
export function seasonLabelForDay(day: number): string {
  if (isTetDay(day)) return '🧧 Tết';
  return `Mùa ${seasonNameForDay(day)}`;
}

/** Nhiệt độ trung bình tháng ở Hà Nội (°C, làm tròn) — dùng cho
 *  thân nhiệt (survival3d seasonForDay) thay cho bảng 4 mùa giả cũ. */
export const AMBIENT_C_BY_MONTH: readonly number[] = [
  17, // T1
  19, // T2
  22, // T3
  25, // T4
  28, // T5
  30, // T6
  30, // T7
  29, // T8
  28, // T9
  26, // T10
  22, // T11
  18, // T12
];

/** Nhiệt độ trung bình (°C) của tháng `month` (1–12). */
export function ambientCForMonth(month: number): number {
  const m = Math.max(1, Math.min(12, Math.floor(month) || 1));
  return AMBIENT_C_BY_MONTH[m - 1];
}
