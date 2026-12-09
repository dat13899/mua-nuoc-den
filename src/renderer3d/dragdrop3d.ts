// Kéo-thả đồ giữa 2 pane inventory [I] kiểu Project Zomboid (UI đợt 9)
// — pure, node-checkable như containercap3d.ts: không THREE, không DOM.
// main3d.ts giữ state + wiring (pointer events, ghost, highlight),
// module này chỉ chứa luật thuần: đích thả hợp lệ, text ghost,
// trích nguồn kéo từ dữ liệu hàng (không đọc DOM).
//
// Luật:
//   - Kéo từ pane túi sang pane container = cất (store), ngược lại
//     = lấy (take); kéo trong cùng pane hoặc thả ngoài 2 pane = hủy.
//   - Số lượng kéo mặc định là cả stack (như nút "Lấy tất cả" /
//     "Cất tất cả" trong menu chuột phải); giới hạn cân container +
//     trần túi vẫn do storeItemIntoContainer / takeLootItemFrom
//     kiểm (kéo vào tủ đầy thì chặn + toast như nút Cất).
//   - Cảm ứng: kéo bằng pointer events cần di chuyển ngang (kéo dọc
//     thì danh sách cuộn như cũ); fallback là chế độ "cầm trên tay"
//     qua menu chuột phải (✋ Cầm lên) rồi chạm pane đích để thả —
//     long-press đã bị menu chuột phải chiếm nên không dùng giữ-chạm.

/** 1 trong 2 pane của modal [I]. */
export type DragPane = 'player' | 'loot';

/** Nguồn kéo: 1 stack đồ ở 1 pane. `id` = id món (cả 2 pane);
// `idx` = vị trí trong cache tủ (chỉ pane loot, player pane = -1). */
export interface DragSource {
  pane: DragPane;
  id: string;
  idx: number;
  name: string;
  qty: number;
  /** Tổng cân của cả stack (kg). */
  weightKg: number;
}

/** Ngưỡng di chuyển (px) để 1 lần bấm thành kéo — dưới ngưỡng thì
 *  vẫn là click bình thường (nút trong hàng, double-click cất/lấy,
 *  long-press mở menu chuột phải không bị phá). */
export const DRAG_START_DIST_PX = 8;

/** Hành động khi thả: cất vào container / lấy vào túi / không làm gì. */
export type DragDropAction = 'store' | 'take' | 'none';

/** Đích thả hợp lệ cho nguồn kéo: pane còn lại thì cất/lấy, cùng
 *  pane hoặc ngoài 2 pane (null) thì hủy. */
export function resolveDragDrop(sourcePane: DragPane, targetPane: DragPane | null): DragDropAction {
  if (!targetPane || targetPane === sourcePane) return 'none';
  return sourcePane === 'player' ? 'store' : 'take';
}

/** Text hiện trên ghost khi kéo / "cầm trên tay". */
export function dragGhostText(name: string, qty: number, weightKg: number): string {
  return `${name} ×${qty} · ${weightKg.toFixed(1)} kg`;
}

/** Nguồn kéo từ 1 hàng túi (player pane): id + số lượng stack +
 *  tên/cân từ ITEMS. Hết/không có thì null (không bắt đầu kéo). */
export function dragSourceFromPlayerRow(
  id: string,
  qty: number,
  name: string,
  weightEach: number,
): DragSource | null {
  if (!id || qty <= 0) return null;
  return { pane: 'player', id, idx: -1, name, qty, weightKg: weightEach * qty };
}

/** Nguồn kéo từ 1 hàng container (loot pane): idx trong cache tủ +
 *  stack + tên/cân từ ITEMS. idx âm / stack rỗng thì null. */
export function dragSourceFromLootRow(
  idx: number,
  stack: { id: string; qty: number } | null | undefined,
  def: { name: string; weight: number } | null | undefined,
): DragSource | null {
  if (idx < 0 || !stack || stack.qty <= 0) return null;
  return {
    pane: 'loot', id: stack.id, idx,
    name: def?.name ?? stack.id, qty: stack.qty,
    weightKg: (def?.weight ?? 0) * stack.qty,
  };
}
