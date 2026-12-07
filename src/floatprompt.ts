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

/** Kind KHÔNG có vật trong thế giới — KHÔNG BAO GIỜ có nhãn nổi.
 *  Sửa lỗi kiểm mắt 14:16: nhãn "Tập" hiện nổi trên đầu nhân vật lúc
 *  mới spawn (trông như tên nhân vật) vì tập thể dục / ngủ sàn neo ở
 *  vị trí người chơi mà không gắn vật nào. Chỉ 2 kind này bị loại —
 *  cỏ dại (forage, vật ở ngay dưới chân), cây (leaves), sông/hồ
 *  (fish/fill/wash nước) đều có vật thật nên GIỮ nhãn (xem
 *  interactAnchor trong MapScene). Hành động vẫn dùng được: E / menu
 *  chuột phải trên PC, phím 3 cho tập thể dục (GĐ53); ngủ thì qua
 *  giường (nhãn "Ngủ" ở giường giữ nguyên). */
export const FLOAT_PROMPT_NO_LABEL_KINDS: readonly string[] = ['exercise', 'sleepFloor'];

/** Kind này có được hiện nhãn nổi không. */
export function floatPromptHasLabel(kind: string): boolean {
  return !FLOAT_PROMPT_NO_LABEL_KINDS.includes(kind);
}

/**
 * Chọn slot nhãn nổi từ danh sách tương tác gần (đã xếp theo dist
 * tăng dần). PC chỉ 1 nhãn chính — món khác xem bằng menu chuột
 * phải; cảm ứng thêm nhãn phụ cho món gần thứ 2–3. Generic để giữ
 * nguyên kiểu mục (Interactable) qua lời gọi. Kind không có vật
 * (tập/ngủ sàn) bị lọc ra trước — chúng không bao giờ chiếm slot.
 */
export function floatPromptSlots<T extends FloatPromptTarget>(
  targets: readonly T[],
  isTouch: boolean,
): (T & { primary: boolean })[] {
  const labeled = targets.filter((t) => floatPromptHasLabel(t.kind));
  if (labeled.length === 0) return [];
  const n = isTouch ? Math.min(FLOAT_PROMPT_MAX, labeled.length) : 1;
  return labeled.slice(0, n).map((t, i) => ({ ...t, primary: i === 0 }));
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

// --- Đặt nhãn tránh đè nhân vật / zombie (sửa lỗi kiểm mắt 14:16) ---------
// Nhãn "Cửa sổ" hơi đè lên đỉnh đầu nhân vật khi 2 nhãn cùng hiện.
// Lỗi thật ở code cũ: test giao nhau trong updateFloatPrompts kiểm tra
// dải 36px DƯỚI chân nhân vật (osy .. osy+36) thay vì thân người
// (osy-36 .. osy) — nhãn đè lên đầu/người không bao giờ bị đẩy đi.
// Thêm nữa, sau vòng đẩy lên tối đa 3 lần, clampPromptPos có thể kéo
// nhãn về lại đúng chỗ nhân vật mà không kiểm lại.

/** Rect màn hình (px) của 1 nhân vật/zombie mà nhãn không được giao. */
export interface FloatPromptBlocker {
  x: number;
  y: number;
  w: number;
  h: number;
}

function rectsOverlap(a: FloatPromptRect, b: FloatPromptBlocker): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Vị trí ứng viên có vừa trong viewport (kèm mép) VÀ không giao blocker nào không. */
function promptPosFits(
  cx: number,
  cy: number,
  w: number,
  h: number,
  vw: number,
  vh: number,
  blockers: readonly FloatPromptBlocker[],
  margin: number = FLOAT_PROMPT_EDGE_MARGIN,
): boolean {
  const r = { x: cx - w / 2, y: cy - h / 2, w, h };
  if (r.x < margin || r.y < margin || r.x + r.w > vw - margin || r.y + r.h > vh - margin) {
    return false;
  }
  return !blockers.some((b) => rectsOverlap(r, b));
}

/**
 * Đặt nhãn nổi cho vật ở (ax, ay) màn hình: thử các vị trí ứng viên
 * theo thứ tự ưu tiên — lên trên vật từng nấc, lệch sang trái/phải
 * (gần trước, xa sau), xuống dưới vật — chỉ nhận vị trí vừa trong
 * viewport VÀ không giao blocker nào (người chơi, zombie gần đó).
 * Không có ứng viên nào thì về vị trí mặc định đã kẹp mép (luôn hiện
 * nhãn, kể cả khi vẫn đè — còn hơn mất hẳn gợi ý tương tác).
 * `dy` là độ lệch mặc định lên trên vật (âm: FLOAT_PROMPT_DY_*).
 */
export function placeFloatPrompt(
  ax: number,
  ay: number,
  w: number,
  h: number,
  vw: number,
  vh: number,
  blockers: readonly FloatPromptBlocker[],
  dy: number,
): { x: number; y: number } {
  const step = h + 6;
  const cands: [number, number][] = [];
  for (let k = 0; k <= 3; k++) cands.push([ax, ay + dy - k * step]);
  // lệch ngang: gần trước (vừa qua mép blocker) rồi xa sau (qua hẳn
  // cột vật), trái trước phải sau, ở 2 mức cao (mức gốc + lên 1 nấc).
  for (const off of [w / 2 + 24, w + 8]) {
    for (const side of [-1, 1]) {
      cands.push([ax + side * off, ay + dy]);
      cands.push([ax + side * off, ay + dy - step]);
    }
  }
  cands.push([ax, ay - dy]); // xuống dưới vật — đường cùng
  for (const [cx, cy] of cands) {
    if (promptPosFits(cx, cy, w, h, vw, vh, blockers)) return { x: cx, y: cy };
  }
  return clampPromptPos(ax, ay + dy, w, h, vw, vh);
}

/**
 * Điểm gần nhất trên biên các đa giác (vd mép nước) tính từ (x, y).
 * Dùng để neo nhãn câu cá / đổ bình / rửa máu ở sông-hồ vào mép nước
 * thật thay vì neo ở người chơi. Trả null khi không có đa giác nào.
 */
export function nearestPointOnPolys(
  x: number,
  y: number,
  polys: readonly (readonly (readonly [number, number])[])[],
): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((x - x1) * dx + (y - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const px = x1 + t * dx;
      const py = y1 + t * dy;
      const d = Math.hypot(x - px, y - py);
      if (d < bestD) {
        bestD = d;
        best = { x: px, y: py };
      }
    }
  }
  return best;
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
