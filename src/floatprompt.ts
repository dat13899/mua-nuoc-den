// FLOAT PROMPT — gợi ý tương tác nổi NGAY CẠNH VẬT trong thế giới
// (user lệnh 2026-12-07 13:27: "hiển thị chỗ gợi ý tương tác ngay cạnh
// vật đó ý, không để thành dạng nút cố định nữa").
//
// Trước đây gợi ý tương tác là nút CỐ ĐỊNH dưới màn hình: nút tròn
// "Tương tác" (cảm ứng, nhãn đổi theo món gần nhất) + 2–3 pill cố định
// của fix-interact-loot (W3) + phím E trên PC. Giờ nhãn nổi bám theo
// vật: món gần nhất hiện nhãn chính, trên cảm ứng thêm nhãn nhỏ cho
// món gần thứ 2–3 (tối đa 3 nhãn); PC chỉ 1 nhãn (món khác xem bằng
// menu chuột phải, đã có từ fix-interact-loot).
//
// Định vị: nhãn là Text scrollFactor(0) ở screen-space. Mỗi frame
// MapScene.updateFloatPrompts() chiếu điểm neo của vật (world, mét)
// -> iso worldToScreen -> screen px ((p - camTarget) * zoom + W/2,
// đúng công thức camera centerOn) -> screenToUiPoint + scale 1/zoom
// (cùng mẫu của context menu). Nhãn lệch lên trên vật
// FLOAT_PROMPT_DY_PRIMARY px màn hình để không che vật, kẹp trong
// mép màn hình, ẩn khi vật ngoài màn hình / panel mở / lái xe / ngủ.
// Vùng chạm tối thiểu 44px (chuẩn chạm 44pt Apple / 48dp Android):
// nhãn nhỏ thì hit rect vô hình rộng hơn nhãn.
//
// Module này thuần (không kéo Phaser runtime) để check_floatprompt
// kiểm chứng được bằng node; phần bám theo vật + hit test nằm ở
// MapScene (updateFloatPrompts / tapFloatPrompt / interactAnchor).
import { shortInteractLabel } from './touch';

/** Tối đa 3 nhãn nổi cùng lúc (1 chính + 2 phụ trên cảm ứng). */
export const FLOAT_PROMPT_MAX = 3;
/** Vùng chạm tối thiểu của nhãn (px màn hình). */
export const FLOAT_PROMPT_MIN_TOUCH_PX = 44;
/** Nhãn chính lệch lên trên vật bao nhiêu px màn hình. */
export const FLOAT_PROMPT_DY_PRIMARY = -46;
/** Nhãn phụ (món gần thứ 2–3) lệch lên trên vật bao nhiêu px. */
export const FLOAT_PROMPT_DY_SECONDARY = -34;
/** Nhãn kẹp cách mép màn hình bao nhiêu px (không bao giờ tràn ra). */
export const FLOAT_PROMPT_EDGE_MARGIN = 8;

/** 1 mục tương tác đủ để xếp slot nhãn nổi (khớp Interactable). */
export interface FloatPromptTarget {
  kind: string;
  label: string;
  dist: number;
}

export interface FloatPromptSlot extends FloatPromptTarget {
  /** true = nhãn chính (món gần nhất), false = nhãn phụ nhỏ hơn. */
  primary: boolean;
}

/**
 * Chọn slot nhãn nổi từ danh sách tương tác gần (đã xếp theo dist
 * tăng dần). PC chỉ 1 nhãn chính — món khác xem bằng menu chuột
 * phải; cảm ứng thêm nhãn phụ cho món gần thứ 2–3. Generic để giữ
 * nguyên kiểu mục (Interactable) qua lời gọi.
 */
export function floatPromptSlots<T extends FloatPromptTarget>(
  targets: readonly T[],
  isTouch: boolean,
): (T & { primary: boolean })[] {
  if (targets.length === 0) return [];
  const n = isTouch ? Math.min(FLOAT_PROMPT_MAX, targets.length) : 1;
  return targets.slice(0, n).map((t, i) => ({ ...t, primary: i === 0 }));
}

/**
 * Nhãn nổi hiển thị: động từ ngắn (vd 'Mở cửa', 'Lục xác') + gợi ý
 * phím '[E]' trên PC bàn phím; cảm ứng không có phím E nên chỉ hiện
 * động từ (chạm vào nhãn là làm).
 */
export function floatPromptText(kind: string, label: string, showKey: boolean): string {
  const verb = shortInteractLabel(kind, label);
  return showKey ? `${verb} [E]` : verb;
}

export interface FloatPromptRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Kẹp tâm nhãn (cx, cy) sao cho rect w×h không tràn khỏi viewport. */
export function clampPromptPos(
  cx: number,
  cy: number,
  w: number,
  h: number,
  vw: number,
  vh: number,
  margin: number = FLOAT_PROMPT_EDGE_MARGIN,
): { x: number; y: number } {
  return {
    x: Math.min(Math.max(cx, margin + w / 2), vw - margin - w / 2),
    y: Math.min(Math.max(cy, margin + h / 2), vh - margin - h / 2),
  };
}

/**
 * Hit rect của nhãn: rect nhìn thấy mở rộng tới tối thiểu
 * FLOAT_PROMPT_MIN_TOUCH_PX mỗi chiều, căn giữa tâm nhãn.
 */
export function promptHitRect(
  cx: number,
  cy: number,
  w: number,
  h: number,
  minPx: number = FLOAT_PROMPT_MIN_TOUCH_PX,
): FloatPromptRect {
  const hw = Math.max(w, minPx) / 2;
  const hh = Math.max(h, minPx) / 2;
  return { x: cx - hw, y: cy - hh, w: hw * 2, h: hh * 2 };
}

export function pointInPromptRect(x: number, y: number, r: FloatPromptRect): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// --- Menu chuột phải: hành động của cửa (sửa lỗi kiểm mắt 13:26) -------
// Trước đây menu chỉ liệt kê nearInteracts nên cửa chỉ có 1 mục
// 'Mở cửa' — mà còn bị trùng 2 lần (xem dedupe ở consider, MapScene).
// Giờ menu bổ sung đủ hành động hợp lệ của cửa theo trạng thái.
// LƯU Ý: game KHÔNG có hành động "phá cửa" cho người chơi (chỉ zombie
// đập cửa; F là phá ĐỒ nội thất) nên menu không bịa thêm mục phá cửa.

export type DoorMenuAction = 'barricadeDoor' | 'weldDoor' | 'unbarricadeDoor' | 'unweldDoor';

export const DOOR_MENU_ACTION_LABEL: Record<DoorMenuAction, string> = {
  barricadeDoor: 'Chắn cửa (đóng ván)',
  unbarricadeDoor: 'Gỡ ván chắn cửa',
  weldDoor: 'Hàn tấm thép lên cửa',
  unweldDoor: 'Gỡ tấm thép khỏi cửa',
};

export interface DoorMenuState {
  /** Cửa đã hỏng (doorHp <= 0) thì không làm gì được nữa. */
  broken: boolean;
  planks: number;
  metal: number;
  maxPlanks: number;
  maxMetal: number;
}

/**
 * Hành động của cửa hiện trong menu chuột phải, theo trạng thái thật
 * của cửa (chỉ gate theo trạng thái cửa, KHÔNG gate theo túi đồ /
 * kỹ năng — bấm vào mà thiếu búa/ván/mỏ hàn thì tryBarricade* báo
 * lý do bằng notice, giống hành vi pill cũ).
 */
export function doorMenuActions(s: DoorMenuState): DoorMenuAction[] {
  if (s.broken) return [];
  const out: DoorMenuAction[] = [];
  if (s.planks < s.maxPlanks) out.push('barricadeDoor');
  if (s.planks > 0 && s.metal === 0) out.push('unbarricadeDoor');
  if (s.metal < s.maxMetal) out.push('weldDoor');
  if (s.metal > 0) out.push('unweldDoor');
  return out;
}
