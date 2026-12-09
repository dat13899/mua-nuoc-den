// saveload3d.ts — Nhiều slot save + màn Load, kiểu Project Zomboid
// (UI đợt 6). Module thuần: không three, không document, không
// window, không chạm storage (main3d giữ phần đọc/ghi).
//
// Thiết kế slot:
// - 3 slot. Ô 1 dùng đúng key save cũ `hanoi_2026_3d_zomboid_v1`
//   nên save hiện tại của người chơi đọc được như ô 1 (migration
//   miễn phí, không cần convert). Ô 2/3 là key cũ + hậu tố.
// - Slot chỉ là key khác nhau — format save v5 + save registry
//   (save3d.ts) dùng chung, không bump version, không thêm field.
// - Chết/thắng xóa đúng ô đang chơi (permadeath); chơi mới ghi đè
//   ô 1 (hỏi xác nhận trước ở UI, xem main3d.ts).

/** Key save cũ — ô 1, giữ nguyên để save hiện tại không mất. */
export const SAVE_KEY_BASE = 'hanoi_2026_3d_zomboid_v1';
/** Số ô save trên màn Load. */
export const SAVE_SLOT_COUNT = 3;

/** Key lưu trữ của ô `slot` (ô 1 = key cũ, không hậu tố). */
export function saveKeyForSlot(slot: number): string {
  return slot <= 1 ? SAVE_KEY_BASE : `${SAVE_KEY_BASE}_slot${slot}`;
}

/** `slot` có phải ô hợp lệ (1..SAVE_SLOT_COUNT) không. */
export function isSaveSlot(slot: number): boolean {
  return Number.isInteger(slot) && slot >= 1 && slot <= SAVE_SLOT_COUNT;
}

/** Kẹp số ô lạ về 1..SAVE_SLOT_COUNT (ô lạ thì về ô 1). */
export function clampSaveSlot(slot: number): number {
  if (!Number.isFinite(slot)) return 1;
  return Math.max(1, Math.min(SAVE_SLOT_COUNT, Math.floor(slot)));
}

/** Nhãn độ khó tiếng Việt (khớp 3 nút chọn độ khó ở menu chính). */
export const SAVE_DIFF_LABEL: Record<string, string> = {
  normal: 'Sinh tồn',
  hard: 'Khó',
  apocalypse: 'Ác mộng',
} as const;

/** Thông tin 1 ô save để hiện trên màn Load + nút Tiếp tục.
 *  `null` = ô trống (không có save hợp lệ). */
export interface SaveSlotMeta {
  slot: number;
  charName: string;
  day: number;
  gameMinutes: number;
  difficulty: string;
  savedAt: number;
  /** Giây chơi thực (wall-clock) lúc lưu; undefined = save cũ chưa
   *  có field `playtimeSec` (màn Load hiện "—"). */
  playtimeSec?: number;
}

/** Rút thông tin hiển thị từ payload save đã parse (dạng v5:
 *  `{ v, state: { charName, day, gameMinutes, difficulty, ... },
 *  savedAt, mapFp, ... }`). Trả null khi payload không đủ hình
 *  dạng (save hỏng / không phải v5 — main3d đã loại ở readSaveSlot
 *  trước khi gọi tới đây, đây chỉ là lưới phòng thủ thứ hai). */
export function saveSlotMeta(slot: number, payload: unknown): SaveSlotMeta | null {
  if (!payload || typeof payload !== 'object') return null;
  const p = payload as Record<string, unknown>;
  const st = p.state;
  if (!st || typeof st !== 'object') return null;
  const s = st as Record<string, unknown>;
  const charName = typeof s.charName === 'string' && s.charName.trim() ? s.charName.trim() : 'Nhân vật';
  const day = Number.isFinite(Number(s.day)) ? Math.max(1, Math.floor(Number(s.day))) : 1;
  const gameMinutes = Number.isFinite(Number(s.gameMinutes))
    ? Math.max(0, Math.min(24 * 60 - 1, Math.floor(Number(s.gameMinutes))))
    : 0;
  const diffRaw = typeof s.difficulty === 'string' ? s.difficulty : 'normal';
  const difficulty = diffRaw in SAVE_DIFF_LABEL ? diffRaw : 'normal';
  const savedAt = Number.isFinite(Number(p.savedAt)) ? Math.floor(Number(p.savedAt)) : 0;
  // UI đợt 8 — thời gian chơi thực: field optional top-level; save cũ
  // thiếu thì để undefined (màn Load hiện "—", không hiện 0 phút).
  const pt = Number(p.playtimeSec);
  const playtimeSec = Number.isFinite(pt) && pt >= 0 ? Math.floor(pt) : undefined;
  return { slot, charName, day, gameMinutes, difficulty, savedAt, ...(playtimeSec !== undefined ? { playtimeSec } : {}) };
}

/** Ô có `savedAt` lớn nhất (chơi gần nhất) trong danh sách meta
 *  (ô trống = null). Trả null khi không có ô nào có save. */
export function mostRecentSlot(metas: readonly (SaveSlotMeta | null)[]): number | null {
  let best: number | null = null;
  let bestAt = -1;
  for (const m of metas) {
    if (m && m.savedAt > bestAt) { bestAt = m.savedAt; best = m.slot; }
  }
  return best;
}
