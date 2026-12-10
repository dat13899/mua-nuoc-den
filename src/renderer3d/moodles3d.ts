// Moodles kiểu Project Zomboid B41/B42 (UI đợt 1) — CHỈ đổi cách hiển
// thị, không đổi logic game: mọi điều kiện trigger vẫn nằm trong
// syncHud (main3d.ts), module này chỉ định nghĩa MỨC ĐỘ + cách vẽ
// 1 ô moodle.
//
// Mỗi moodle là 1 ô vuông nhỏ chỉ có icon (emoji hiện có), xếp hàng
// ở góc phải trên (trong #hud-tr, dưới các bar), tối đa 2 hàng, ô
// nặng (bad) xếp trước, ô tốt (good) xếp sau. Màu đúng Zomboid:
//   good (xanh lá) = trạng thái tốt / đồ đang phát huy tác dụng
//   info (xanh dương) = thông tin trung tính (đang câu cá, ướt lạnh)
//   warn (vàng) = cảnh báo, cần xử lý sớm
//   bad (đỏ) = nguy hiểm, xử lý ngay
// Ô good nhỏ hơn + mờ hơn (28px, opacity .7); ô warn/bad 32px.
// Hover (chuột) hiện tooltip qua title; tap (mobile) hiện tooltip
// riêng #moodle-tip (xem main3d.ts showMoodleTip).
// Không THREE, không DOM — dùng được trong node check.
import type { KnoxStage } from './medical3d';

export type MoodleSev = 'good' | 'info' | 'warn' | 'bad';

/** Nhãn mức độ hiện trong tooltip. */
export const MOODLE_SEV_LABEL: Record<MoodleSev, string> = {
  good: 'Tốt',
  info: 'Thông tin',
  warn: 'Cảnh báo',
  bad: 'Nguy hiểm',
};

/** Thứ tự xếp hàng: bad trước, good sau (ô ít quan trọng bị cắt
 *  khi quá 2 hàng thì luôn là ô good). */
export const MOODLE_SEV_RANK: Record<MoodleSev, number> = {
  bad: 0,
  warn: 1,
  info: 2,
  good: 3,
};

export interface MoodleCellDef {
  /** id ổn định — dùng cho data-moodle, autotest + node check. */
  id: string;
  /** Emoji/pictogram hiện có của trạng thái. */
  icon: string;
  /** Tên ngắn hiện trong tooltip. */
  name: string;
  /** Mô tả ngắn hiện trong tooltip (có thể chứa số động: %, giờ...). */
  desc: string;
  sev: MoodleSev;
  /** true = ô nhấp nháy (chỉ dùng cho Knox giai đoạn cuối). */
  critical?: boolean;
}

/** Mọi id moodle hiện có trong game (30) — check node assert main3d
 *  dùng đủ từng id, không thêm/bớt trạng thái khi đổi hiển thị.
 *  UI đợt 7: 3 moodle xe đã bỏ hẳn (trùng 100% car-dash — xem main3d).
 *  UI đợt 8: thêm 'low-hp' (HP < 25, bad + critical).
 *  UI đợt 9: thêm 'overload' (túi >= 80% trần: warn; >= 100%: bad).
 *  Đợt 15: thêm 'panic' (hoảng loạn 4 mức: nhẹ/vừa warn, nặng/cực độ
 *  bad + critical ở cực độ — xem panic3d.ts).
 *  Đợt 16: thêm 'unhappy' / 'bored' / 'stressed' (3 chỉ số cảm xúc:
 *  nhẹ/vừa warn, nặng/cực độ bad + critical ở cực độ — xem
 *  moodstats3d.ts).
 *  Đợt 17: thêm 'overweight' / 'underweight' (cân nặng: ≥90 warn,
 *  ≥110 bad; <60 warn, <50 bad — xem calories3d.ts). */
export const MOODLE_IDS: readonly string[] = [
  'bleeding',
  'low-hp',
  'overload',
  'panic',
  'unhappy',
  'bored',
  'stressed',
  'overweight',
  'underweight',
  'wound-infected',
  'knox-nausea',
  'knox-fever',
  'knox-terminal',
  'door-bang',
  'poison',
  'wet-cold',
  'raincoat',
  'leather-pouch',
  'leather-vest',
  'worn',
  'fatigue',
  'hunger',
  'thirst',
  'crops-ripe',
  'crops-thirsty',
  'fishing',
  'generator',
  'gen-lowfuel',
  'campfire',
  'spoiled-food',
];

// --- Mức độ từng trạng thái (ngưỡng ghi rõ; null = không hiện) -------
// Đói/Khát (thang 0..100): hiện khi < 30 (đúng trigger cũ); < 10 là
// nặng (đỏ) theo đúng ví dụ Zomboid "đói nhẹ vàng, đói nặng đỏ".
export function hungerSev(food: number): MoodleSev | null {
  if (food < 10) return 'bad';
  if (food < 30) return 'warn';
  return null;
}
export function thirstSev(water: number): MoodleSev | null {
  if (water < 10) return 'bad';
  if (water < 30) return 'warn';
  return null;
}
// Mệt (thang 0..100): hiện khi > 70 (đúng trigger cũ); >= 90 kiệt sức.
export function fatigueSev(fatigue: number): MoodleSev | null {
  if (fatigue >= 90) return 'bad';
  if (fatigue > 70) return 'warn';
  return null;
}
// Ngộ độc (thang 0..100, cap 100): hiện khi > 5 (đúng trigger cũ);
// >= 30 là nặng (uống 1 thuốc độc thảo dược +40 là đỏ ngay).
export function poisonSev(poison: number): MoodleSev | null {
  if (poison >= 30) return 'bad';
  if (poison > 5) return 'warn';
  return null;
}
// Ướt (thang 0..100): hiện khi > 50 (đúng trigger cũ); xanh dương
// khi ướt, vàng khi ướt sũng >= 85 (rất dễ cảm lạnh).
export function wetSev(wetness: number): MoodleSev | null {
  if (wetness >= 85) return 'warn';
  if (wetness > 50) return 'info';
  return null;
}
// Knox theo stage (xem knoxStage trong med3d): buồn nôn vàng,
// sốt cao + hấp hối đỏ; chưa nhiễm / đang ủ bệnh thì không hiện.
export function knoxSev(stage: KnoxStage | null): MoodleSev | null {
  if (stage === 'nausea') return 'warn';
  if (stage === 'fever' || stage === 'terminal') return 'bad';
  return null;
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Đợt 17 — chip "+N" khi moodle tràn: #moodles chặn 2 hàng (68px) /
 *  màn ngắn 1 hàng (34px, media query max-height: 500px); ô 32px +
 *  gap 4px (ô good 28px nhỏ hơn nên tính theo ô 32px là chừa dư,
 *  chip chỉ hiện sớm hơn chứ không hiện muộn). */
export const MOODLE_CELL_W = 32;
export const MOODLE_CELL_GAP = 4;

/** Số hàng moodle theo chiều cao viewport (khớp CSS #moodles). */
export function moodleRowsForViewport(viewportHeight: number): number {
  return viewportHeight <= 500 ? 1 : 2;
}

/** Số ô vừa trong #moodles: mỗi hàng floor((rộng + gap) / (ô + gap)) ô. */
export function moodleVisibleMax(containerWidth: number, rows: number): number {
  const perRow = Math.max(1, Math.floor((containerWidth + MOODLE_CELL_GAP) / (MOODLE_CELL_W + MOODLE_CELL_GAP)));
  return perRow * Math.max(1, rows);
}

/** Số moodle đang ẩn khi tổng vượt số ô vừa (0 khi vừa đủ). */
export function moodleHiddenCount(total: number, visibleMax: number): number {
  return Math.max(0, total - visibleMax);
}

/** Số ô moodle thực hiện khi tràn: chừa 1 ô cho chip "+N" (chip là
 *  ô cuối trong flow — không chừa thì chip rớt xuống hàng 3, bị
 *  max-height + overflow:hidden cắt mất: có trong DOM mà mắt không
 *  thấy được, đã gặp thật khi kiểm mắt desktop 1396×881). */
export function moodleShownMax(total: number, visibleMax: number): number {
  return total > visibleMax ? Math.max(0, visibleMax - 1) : total;
}

/** Nhãn chip tràn: "+N". */
export function moodleMoreLabel(hidden: number): string {
  return `+${hidden}`;
}

/** Nội dung tooltip: tên + mô tả + mức độ. */
export function moodleTipText(d: MoodleCellDef): string {
  return `${d.name}: ${d.desc} [${MOODLE_SEV_LABEL[d.sev]}]`;
}

/** Vẽ 1 ô moodle: chỉ có icon, thông tin đầy đủ nằm trong title +
 *  data-* (hover dùng title, tap mobile đọc data-* để vẽ #moodle-tip). */
export function moodleCellHtml(d: MoodleCellDef): string {
  const cls = `moodle-cell sev-${d.sev}${d.critical ? ' moodle-critical' : ''}`;
  return `<span class="${cls}" data-moodle="${esc(d.id)}" data-name="${esc(d.name)}" data-desc="${esc(d.desc)}" data-sev="${d.sev}" title="${esc(moodleTipText(d))}">${d.icon}</span>`;
}
