// Phản hồi XP khi đánh nhau kiểu Project Zomboid (UI đợt 10) —
// floating text `+14 XP Cận chiến` / `+16 XP Bắn súng` hiện thoáng
// qua gần nhân vật, bay lên rồi mờ sau 1,5 giây. Không dùng toast
// (toast đã cap 5 + có nhật ký ở đợt 8 — XP từng lần hạ mà đi qua
// toast sẽ spam). Chỉ XP combat (melee/aiming); các nguồn XP khác
// (chế tạo, săn thú, đọc sách...) không đổi, không đổi số XP, không
// thêm field save, không bump v5.
// Bay lên + mờ dần tính bằng JS theo tuổi wall-clock (xpFloatFrame,
// main3d gọi mỗi frame trong animate) thay vì CSS animation: đồng
// hồ animation của Chromium headless + SwiftShader bị đóng băng
// (currentTime kẹt 0 rồi nhảy thẳng tới finished) nên float CSS
// không bao giờ hiện trên ảnh kiểm mắt; rAF của game thì chạy bình
// thường. Trên máy thật 2 cách nhìn y hệt nhau.
// Không THREE, không DOM — dùng được trong node check.
export const XPFB_MERGE_WINDOW_MS = 1000;
export const XPFB_LIFETIME_MS = 1500;

export type XpFloatSkill = 'melee' | 'aiming';

/** Trạng thái 1 dòng floating đang hiện (đủ để gộp dồn + hẹn xóa). */
export interface XpFloatState {
  skill: XpFloatSkill;
  label: string;
  amount: number;
  startedAt: number;
}

/** Chỉ 2 kỹ năng combat mới có floating text. */
export function isXpFloatSkill(key: string): key is XpFloatSkill {
  return key === 'melee' || key === 'aiming';
}

/** Text hiển thị của 1 dòng floating: `+14 XP Cận chiến`.
 *  Chỉ hiển thị làm tròn tới phần đơn vị (XP lưu trong save vẫn giữ
 *  số thập phân sau khi nhân hệ số Buồn bã — xem addXp). */
export function xpFloatText(entry: Pick<XpFloatState, 'amount' | 'label'>): string {
  return `+${Math.round(entry.amount)} XP ${entry.label}`;
}

/** Opacity + độ bay lên (px) của 1 dòng floating theo tuổi (ms):
 *  0–180ms hiện dần, giữ nguyên tới 1050ms, mờ dần tới 1500ms;
 *  bay từ +6px lên −52px. Cùng đường cong với keyframes CSS cũ
 *  (0% mờ/+6px, 12% rõ/0px, 70% rõ, 100% mờ/−52px). */
export function xpFloatFrame(ageMs: number): { opacity: number; risePx: number } {
  const t = Math.max(0, Math.min(1, ageMs / XPFB_LIFETIME_MS));
  const raw = t < 0.12 ? t / 0.12 : t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
  return { opacity: Math.max(0, Math.min(1, raw)), risePx: 6 - 58 * t };
}

/**
 * Đẩy 1 lần nhận XP combat vào danh sách float đang hiện:
 * - Cùng kỹ năng và lần trước cách đây <= 1 giây thì GỘP DỒN vào
 *   dòng cũ (cộng amount, tính lại startedAt để bay + mờ lại từ
 *   đầu), trả merged: true — không spam 10 dòng khi 1 nhát chém
 *   trúng nhiều zombie hay súng nhiều viên trúng 1 zombie.
 * - Hết cửa sổ gộp (hoặc kỹ năng khác) thì thêm dòng mới.
 * - Dòng đã quá lifetime (1,5s) thì cắt khỏi danh sách.
 * Trả về danh sách mới + entry vừa chạm + cờ merged.
 */
export function pushXpFloat(
  active: XpFloatState[],
  skill: XpFloatSkill,
  label: string,
  amount: number,
  now: number,
): { list: XpFloatState[]; entry: XpFloatState; merged: boolean } {
  const list = active.filter((s) => now - s.startedAt < XPFB_LIFETIME_MS);
  const existing = list.find((s) => s.skill === skill && now - s.startedAt <= XPFB_MERGE_WINDOW_MS);
  if (existing) {
    existing.amount += amount;
    existing.startedAt = now;
    return { list, entry: existing, merged: true };
  }
  const entry: XpFloatState = { skill, label, amount, startedAt: now };
  list.push(entry);
  return { list, entry, merged: false };
}
