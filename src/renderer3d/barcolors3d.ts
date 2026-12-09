// Màu thanh Đói/Khát/Mệt đổi theo ngưỡng kiểu Project Zomboid (UI
// đợt 11) — follow-up của cảnh báo HP thấp đợt 8 (lowhp3d.ts): copy
// đúng pattern ngưỡng + class CSS nhấp nháy/đỏ đậm, khớp ngưỡng
// moodle đã có (moodles3d.ts), không đổi ngưỡng moodle:
//   Đói/Khát (thang 0..100, càng thấp càng tệ): < 30 vàng (warn),
//     < 10 đỏ đậm nhấp nháy (bad).
//   Mệt (deep.fatigue 0..100, càng cao càng tệ): > 70 vàng (warn),
//     >= 90 đỏ đậm nhấp nháy (bad).
// Màu nền gốc của mỗi thanh giữ nguyên khi ở mức bình thường.
// CHỈ đổi hiển thị: không đổi logic game, không động save, không
// bump v5. Lưu ý (UI đợt 12 — stambar): thanh Mệt mỏi giờ là
// bar-fatigue riêng, fill theo deep.fatigue; bar-stam là thanh Thể
// lực, fill theo state.stamina, màu theo staminaBarSev
// (stambar3d.ts) — không còn 1 thanh vừa fill stamina vừa màu theo
// fatigue như trước.
// Không THREE, không DOM — dùng được trong node check.
import { fatigueSev, hungerSev, thirstSev, type MoodleSev } from './moodles3d';

/** Mức màu của 1 thanh: null = bình thường (giữ màu gốc), 'warn' =
 *  vàng, 'bad' = đỏ đậm nhấp nháy. */
export type BarSev = 'warn' | 'bad' | null;

/** Moodle sev -> mức màu thanh: chỉ warn/bad có màu riêng, good/info
 *  (không xảy ra ở 3 hàm dưới) và null đều về màu gốc. */
function sevToBar(sev: MoodleSev | null): BarSev {
  if (sev === 'warn' || sev === 'bad') return sev;
  return null;
}

/** Mức màu thanh Đói theo state.food (0..100). */
export function foodBarSev(food: number): BarSev {
  return sevToBar(hungerSev(food));
}

/** Mức màu thanh Khát theo state.water (0..100). */
export function waterBarSev(water: number): BarSev {
  return sevToBar(thirstSev(water));
}

/** Mức màu thanh Mệt theo deep.fatigue (0..100). */
export function fatigueBarSev(fatigue: number): BarSev {
  return sevToBar(fatigueSev(fatigue));
}

/** Class CSS cho thanh theo mức: warn -> 'bar-warn' (vàng đặc),
 *  bad -> 'bar-bad' (đỏ đậm + nhấp nháy), null -> '' (màu gốc). */
export function barSevClass(sev: BarSev): string {
  if (sev === 'bad') return 'bar-bad';
  if (sev === 'warn') return 'bar-warn';
  return '';
}
