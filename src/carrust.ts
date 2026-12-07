// GĐ83 — Xe rỉ theo Erosion (kiểu Project Zomboid, MỞ RỘNG có chủ ý).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// ĐỐI CHIẾU VANILLA — đây KHÔNG phải cơ chế vanilla nguyên văn:
//   - Vanilla B42 KHÔNG có xe rỉ theo thời gian: xe chỉ spawn với
//     condition ngẫu nhiên và mòn do dùng / va chạm ("Tires,
//     Suspension and Mufflers degrade over time as you drive, Brakes
//     ... as you use your brakes" — vintageisthenewold.com FAQ "Do
//     cars degrade over time in zomboid?"; không một nguồn nào nói xe
//     đậu lâu thì rỉ). Erosion trong vanilla "is mostly visual" và
//     "does not currently reduce the structural integrity of a
//     building or surface" (projectzomboid.fandom.com/wiki/Erosion).
//   - GĐ83 lấy TINH THẦN của Erosion (thế giới hoang hóa dần, đồ đạc
//     ngoài trời xuống cấp theo ngày) áp lên xe đậu ngoài trời —
//     giống cách GĐ46 đã lấy tinh thần erosion cho nứt/rêu/cỏ dại.
//     Số liệu tự chốt BẢO THỦ (xem bảng dưới), không copy vanilla vì
//     vanilla không có số nào để copy.
//
// Bảng tốc độ rỉ (điểm % thân xe mất mỗi ngày đậu, theo erosion
// stage — stage 0 = 0, thế giới còn mới, xe chưa rỉ):
//   stage 0 (ngày 1-30):   0,00 %/ngày
//   stage 1 (ngày 31-60):  0,10 %/ngày  ->  30 ngày  =  3,0 %
//   stage 2 (ngày 61-120): 0,20 %/ngày  ->  60 ngày  = 12,0 %
//   stage 3 (ngày 121-240):0,25 %/ngày  -> 120 ngày  = 30,0 %
//   stage 4 (ngày 241+):   0,30 %/ngày
//   Tổng ngày 31 -> 240: 3 + 12 + 30 = 45% thân mất. Một xe thân
//   100 đậu suốt từ ngày 1 còn 55% ở ngày 241, còn ~18% sau 1 năm
//   đậu (ngày 365: 45 + 124 x 0,30 = 82,2% mất) — rỉ KHÔNG BAO GIỜ
//   phá hủy hẳn xe: sàn thân 10% (RUST_BODY_FLOOR), xe vẫn dùng
//   được, chỉ xấu và yếu.
//   Xe spawn thân 40-100 (vehicles.ts): xe thân 40 đậu từ ngày 1
//   chạm sàn 10% vào khoảng ngày ~300 (30 điểm / ~0,25%/ngày).
//
// Cách hiện thực (dùng lại lớp đã có, KHÔNG vẽ hệ thống mới):
//   - `rust` = số điểm thân ĐÃ MẤT do rỉ (0..90), lưu theo từng xe;
//     `rustDay` = ngày cuối cùng đã chốt rỉ (watermark — giống
//     `batteryDay` của GĐ57); `lastDrivenDay` = ngày cuối xe được
//     lái, ngày đó không rỉ. Cả 3 field đều optional để xe cũ /
//     save cũ load được (`migrateCarRust` điền 0 / 1 / undefined).
//   - Chốt rỉ LAZY theo ngày đã TRÔI QUA HẲN (throughDay = hôm nay
//     - 1): ngày hôm nay chưa kết thúc nên chưa rỉ. Hai nơi gọi
//     cùng một hàm `applyRustDays` (idempotent nhờ watermark):
//     (1) tickClock mỗi lần sang ngày mới — xe đậu ở quận hiện tại
//     rỉ dần dù người chơi không động vào; (2) enterCar — xe ở
//     quận khác (chưa load trong lúc tick) được chốt bù khi quay
//     lại. Xe đang lái được loại hẳn ở tick (lastDrivenDay cũng
//     chặn nó — 2 lớp, ngày lái qua nửa đêm cũng không rỉ oan).
//   - Chỉ rỉ THÂN XE. Ắc-quy đã có mòn đỗ ở GĐ57, lốp/phanh/động
//     cơ chỉ mòn do dùng — GĐ83 KHÔNG động vào chúng.
//   - Sửa thân (hàn Kim khí / vá phế liệu qua R sẵn có) trừ rỉ
//     theo đúng số điểm đã sửa: rỉ = max(0, rỉ - gain) — sửa bao
//     nhiêu thì hết rỉ bấy nhiêu, phần sửa thừa mới hồi vết đâm
//     va chạm. Không có nút sửa rỉ riêng.
//   - Nhìn thấy: xe vẽ bằng code thì vẽ thêm vệt rỉ (ellipse nâu
//     sẫm, vị trí cố định theo hash vị trí xe, số lượng + đậm dần
//     theo mức rỉ); xe vẽ bằng sprite thì không vẽ patch lên được
//     (sprite pool render TRÊN cả 2 lớp graphics của world —
//     gfx depth 0, gfxTop depth 2, sprite ở currentItemDepth —
//     nên patch vẽ trên graphics sẽ chìm dưới sprite), vì vậy
//     sprite rỉ thể hiện bằng tint nghiêng dần sang nâu rỉ
//     (`rustTintFor`). HUD lái xe hiện dòng "Rỉ: nhẹ/vừa/nặng (%)"
//     khi rỉ >= 5 (theo mẫu "chỉ hiện khi cần chú ý" của GĐ57).
//   - Xe thân 0 (đống sắt) không rỉ nữa — đã hỏng hẳn, rỉ là thừa.
//     Xe trong nhà / công trường vẫn rỉ như ngoài trời (game không
//     phân biệt xe đậu trong mái che — ghi rõ, không làm lén một
//     ngoại lệ "đậu trong nhà không rỉ" vì không có dữ liệu vị trí
//     mái che theo xe).

import { erosionStage } from './erosion';

/** Trạng thái rỉ của một xe — các trường đều optional để xe cũ
 * (spawn trước GĐ83 / save cũ) load được; `migrateCarRust` điền
 * giá trị mặc định. */
export interface CarRustState {
  /** điểm thân đã mất do rỉ (0..90; undefined = xe cũ, migrate về 0) */
  rust?: number;
  /** ngày game cuối cùng đã chốt rỉ (undefined = xe cũ, migrate về 1) */
  rustDay?: number;
  /** ngày game cuối cùng xe được lái — ngày đó không rỉ */
  lastDrivenDay?: number;
}

/** % thân mất mỗi ngày đậu, theo erosion stage (index = stage). */
export const RUST_PER_DAY = [0, 0.1, 0.2, 0.25, 0.3] as const;

/** Rỉ không kéo thân xe xuống dưới mức này — xe vẫn dùng được. */
export const RUST_BODY_FLOOR = 10;

/** Từ mức rỉ này trở lên HUD lái xe mới hiện dòng "Rỉ: ..." (theo
 * mẫu GĐ57: bộ phận khỏe thì HUD giữ nguyên 2 dòng). */
export const RUST_HUD_SHOW_AT = 5;

/** Ngưỡng nhãn rỉ: <5 không / <15 nhẹ / <30 vừa / >=30 nặng. */
export const RUST_LABEL_LIGHT_BELOW = 15;
export const RUST_LABEL_MEDIUM_BELOW = 30;

/** Màu nâu rỉ dùng cho vệt rỉ (xe vẽ code) và pha tint (xe sprite). */
export const RUST_COLOR = 0x4a2c14;
export const RUST_TINT_COLOR = 0x6b4423;
/** Tint nghiêng sang nâu rỉ tối đa 50% ở rỉ 90 (xe rỉ nặng vẫn
 * nhận ra màu gốc của nó). */
export const RUST_TINT_MAX = 0.5;

/** Nhãn mức rỉ: 'không' / 'nhẹ' / 'vừa' / 'nặng'. */
export function rustLabel(rust: number): 'không' | 'nhẹ' | 'vừa' | 'nặng' {
  const r = Math.max(0, rust);
  if (r < RUST_HUD_SHOW_AT) return 'không';
  if (r < RUST_LABEL_LIGHT_BELOW) return 'nhẹ';
  if (r < RUST_LABEL_MEDIUM_BELOW) return 'vừa';
  return 'nặng';
}

/** Điền giá trị mặc định cho xe chưa có trạng thái rỉ GĐ83. */
export function migrateCarRust<T extends CarRustState>(car: T): T {
  if (car.rust === undefined) car.rust = 0;
  if (car.rustDay === undefined) car.rustDay = 1;
  return car;
}

/**
 * Chốt rỉ cho các ngày đã TRÔI QUA HẲN: các ngày (rustDay, throughDay]
 * (throughDay = hôm nay - 1 — ngày hôm nay chưa kết thúc nên chưa
 * tính). Mỗi ngày: bỏ qua nếu trùng lastDrivenDay (xe được lái ngày
 * đó), bỏ qua nếu xe đã hỏng (thân <= 0) hoặc đã chạm sàn rỉ
 * (thân <= RUST_BODY_FLOOR); còn lại trừ thân theo tốc độ của
 * erosion stage ngày đó, kẹp đúng phần còn trên sàn. Trả về tổng
 * điểm thân đã mất do rỉ trong lần chốt này (0 = không rỉ thêm).
 * Idempotent: gọi lại cùng throughDay không làm gì thêm.
 */
export function applyRustDays(
  car: { body: number; rust?: number; rustDay?: number; lastDrivenDay?: number },
  throughDay: number,
): number {
  const last = car.rustDay ?? 1;
  if (!Number.isFinite(throughDay) || throughDay <= last) return 0;
  let lost = 0;
  for (let d = last + 1; d <= throughDay; d++) {
    if (d === car.lastDrivenDay) continue;
    if (car.body <= RUST_BODY_FLOOR) break;
    const rate = RUST_PER_DAY[erosionStage(d)];
    if (rate <= 0) continue;
    const applied = Math.min(rate, car.body - RUST_BODY_FLOOR);
    if (applied <= 0) continue;
    car.body -= applied;
    car.rust = (car.rust ?? 0) + applied;
    lost += applied;
  }
  car.rustDay = throughDay;
  return lost;
}

/**
 * Sửa thân xe trừ rỉ theo đúng số điểm đã sửa: sửa bao nhiêu thì
 * hết rỉ bấy nhiêu (phần thừa mới hồi vết đâm va chạm). Trả về
 * { removed, cleared } — cleared = rỉ về 0 hẳn (để HUD/notice
 * báo "đã hết rỉ").
 */
export function applyBodyRepairRust(
  car: { rust?: number },
  gain: number,
): { removed: number; cleared: boolean } {
  const before = Math.max(0, car.rust ?? 0);
  const removed = Math.min(before, Math.max(0, gain));
  car.rust = before - removed;
  return { removed, cleared: before > 0 && car.rust === 0 };
}

/** Số vệt rỉ vẽ trên xe vẽ code theo mức rỉ: <5 không vệt, rồi
 * 1 vệt + 1 vệt mỗi 15 điểm, tối đa 6 vệt. */
export function rustPatchCount(rust: number): number {
  const r = Math.max(0, rust);
  if (r < RUST_HUD_SHOW_AT) return 0;
  return Math.min(6, 1 + Math.floor(r / 15));
}

/** Độ đậm của vệt rỉ: 0,35 ở rỉ nhẹ -> 0,85 ở rỉ nặng. */
export function rustPatchAlpha(rust: number): number {
  return Math.min(0.85, 0.35 + Math.max(0, rust) / 200);
}

/** Một vệt rỉ trên thân xe: vị trí theo trục xe (a = dọc, b = ngang,
 * mét) + bán kính (m). Vị trí cố định theo hash vị trí xe nên vệt
 * không nhảy mỗi frame. */
export interface RustPatchSpot {
  a: number;
  b: number;
  r: number;
}

/** Hash FNV-1a 32-bit (cùng cách làm với detailHash trong erosion.ts). */
function hash32(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * 6 vị trí vệt rỉ cố định của một xe (lấy theo thứ tự — vệt đầu
 * tiên ở nắp capo, rồi mui, cốp, hông...). Tọa độ theo trục xe:
 * a dọc thân (-2,2..2,2m), b ngang thân (-0,8..0,8m), r 0,15-0,35m.
 * Xe nào cũng có đủ 6 vị trí; `rustPatchCount` quyết định hiện mấy
 * vệt. */
export function rustPatchSpots(car: { x: number; y: number }): RustPatchSpot[] {
  const seed = hash32(`${Math.round(car.x * 10)}|${Math.round(car.y * 10)}`);
  let s = seed;
  const rnd = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
  const out: RustPatchSpot[] = [];
  for (let i = 0; i < 6; i++) {
    out.push({
      a: -2.2 + rnd() * 4.4,
      b: -0.8 + rnd() * 1.6,
      r: 0.15 + rnd() * 0.2,
    });
  }
  return out;
}

/** Pha màu thân xe sang nâu rỉ theo mức rỉ (cho xe vẽ bằng sprite —
 * xem giải thích trong comment đầu file). Rỉ 0 = màu gốc, rỉ 90 =
 * nghiêng 50% sang nâu rỉ. */
export function rustTintFor(color: number, rust: number): number {
  // t = 0 ở rỉ 0, 0,25 ở rỉ 45 (xe đậu từ ngày 1 tới ngày 241),
  // 0,5 ở rỉ 90 (sàn rỉ — xe vẫn nhận ra màu gốc của nó).
  const t = Math.min(RUST_TINT_MAX, (Math.max(0, rust) / 90) * RUST_TINT_MAX);
  const mix = (a: number, b: number): number => Math.round(a + (b - a) * t);
  const r = mix((color >> 16) & 0xff, (RUST_TINT_COLOR >> 16) & 0xff);
  const g = mix((color >> 8) & 0xff, (RUST_TINT_COLOR >> 8) & 0xff);
  const b = mix(color & 0xff, RUST_TINT_COLOR & 0xff);
  return (r << 16) | (g << 8) | b;
}
