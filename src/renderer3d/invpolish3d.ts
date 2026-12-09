// Inventory polish kiểu Project Zomboid (UI đợt 5) — pure,
// node-checkable như craftsearch3d.ts. 4 mục nhỏ cùng phạm vi
// túi/loot, không đổi logic game:
//   1. Sort 2 pane [I]: Tên / Cân nặng / Loại (áp sau lọc tìm/tab).
//   2. Lấy/cất theo số lượng: 1 / một nửa / tất cả (qua menu chuột
//      phải trên hàng; nút Lấy/Cất + double-click giữ hành vi cũ).
//   3. Favorite (star): món đã star không bị Vứt nhầm (chặn + báo)
//      và không bị "Lấy tất cả" từ container cuốn đi; lưu save.
//   4. Modal loot [E] thống nhất với pane [I]: ô tìm kiếm + tab lọc
//      nhóm + cân nặng từng món (dùng lại class .inv2-search/tab).
// Không THREE, không DOM — main3d giữ state + wiring, module này
// chỉ chứa logic thuần + fragment save (mẫu traps23d.ts).
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Định nghĩa món tối thiểu sort/favorite cần: tên + cân + loại.
 *  ITEMS trong main3d.ts thỏa interface này. */
export interface InvPolishItemDef {
  name: string;
  weight: number;
  kind?: string;
}

/** 1 stack tối thiểu sort cần (InvStack có đủ 2 field). */
export interface InvPolishStack {
  id: string;
  qty: number;
}

export type InvSortId = 'added' | 'name' | 'weight' | 'kind';
/** Dropdown Sắp xếp trong 2 pane [I] — thứ tự hiển thị. Mặc định
 *  "Thứ tự nhặt" = giữ nguyên thứ tự cũ (thứ tự nhặt vào túi /
 *  roll loot), sort chỉ đổi cách hiển thị, không đổi dữ liệu. */
export const INV_SORTS: readonly { id: InvSortId; label: string }[] = [
  { id: 'added', label: 'Thứ tự nhặt' },
  { id: 'name', label: 'Tên A–Z' },
  { id: 'weight', label: 'Nặng nhất' },
  { id: 'kind', label: 'Loại' },
];

/** Thứ tự loại khi sort theo Loại — cùng thứ tự tab lọc INV2_CATS
 *  (Vũ khí/Đồ ăn/Nước/Thuốc/Đạn/Sách/Vật liệu/Khác). */
export const INV_KIND_ORDER: readonly string[] = [
  'weapon', 'food', 'water', 'med', 'ammo', 'book', 'mat', 'other',
];
function kindRank(kind: string | undefined): number {
  const i = INV_KIND_ORDER.indexOf(kind ?? 'other');
  return i < 0 ? INV_KIND_ORDER.length - 1 : i;
}

/** Sort 1 mảng stack theo `sortId`, KHÔNG đổi mảng gốc (trả mảng
 *  mới). Thứ tự nhặt: giữ nguyên thứ tự mảng; Tên: so theo tên
 *  tiếng Việt; Nặng nhất: tổng cân của stack giảm dần; Loại: theo
 *  thứ tự loại, cùng loại thì tên A–Z. Món lạ (không có trong defs)
 *  xếp cuối tên rỗng / cân 0,2. */
/** Comparator cho 2 stack theo `sortId` (dùng chung cho sort mảng
 *  stack và sort wrapper { st, idx } ở pane loot — idx gốc phải giữ
 *  nguyên để Lấy đúng món trong cache tủ). */
export function compareInvStacks(
  a: InvPolishStack,
  b: InvPolishStack,
  sortId: InvSortId,
  defs: Record<string, InvPolishItemDef>,
): number {
  const nameOf = (st: InvPolishStack): string => defs[st.id]?.name ?? '';
  const totalW = (st: InvPolishStack): number => (defs[st.id]?.weight ?? 0.2) * st.qty;
  const byName = nameOf(a).localeCompare(nameOf(b), 'vi');
  if (sortId === 'weight') return totalW(b) - totalW(a) || byName;
  if (sortId === 'kind') return kindRank(defs[a.id]?.kind) - kindRank(defs[b.id]?.kind) || byName;
  return byName;
}

export function sortInvStacks(
  stacks: readonly InvPolishStack[],
  sortId: InvSortId,
  defs: Record<string, InvPolishItemDef>,
): InvPolishStack[] {
  if (sortId === 'added') return [...stacks];
  return [...stacks].sort((a, b) => compareInvStacks(a, b, sortId, defs));
}

/** Chế độ lấy/cất theo số lượng (menu chuột phải trên hàng). */
export type QtyMode = 'one' | 'half' | 'all';
/** Số lượng thật di chuyển từ stack `qty` cái: 1 / một nửa làm
 *  tròn lên (1 → 1, 3 → 2, 4 → 2) / tất cả. qty <= 0 → 0. */
export function splitQty(qty: number, mode: QtyMode): number {
  if (qty <= 0) return 0;
  if (mode === 'one') return 1;
  if (mode === 'half') return Math.ceil(qty / 2);
  return qty;
}

// --- Favorite (star) -------------------------------------------------------
/** Làm sạch danh sách favorite đọc từ save: chỉ mảng, chỉ chuỗi,
 *  chỉ id món đã biết, bỏ trùng (giữ thứ tự đầu tiên). Save cũ
 *  không có / sai kiểu → rỗng, không throw. */
export function sanitizeFavorites(raw: unknown, isKnown: (id: string) => boolean): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string' || !isKnown(v) || out.includes(v)) continue;
    out.push(v);
  }
  return out;
}

/** Bật/tắt star cho 1 id — trả mảng mới, không đổi mảng gốc. */
export function toggleFavoriteIn(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export function isFavoriteIn(list: readonly string[], id: string): boolean {
  return list.includes(id);
}

// --- Save fragment ---------------------------------------------------------
export interface InvpolishSaveHost {
  favorites(): string[];
  setFavorites(ids: string[]): void;
  isKnownItem(id: string): boolean;
}

/** Fragment save `invpolish` — key `favorites` (mảng id món đã
 *  star). Field optional, không bump v5: save cũ không có thì túi
 *  không có món nào star; restore lọc id lạ. Đăng ký cuối cùng
 *  (sau traps2) trong registerAllSaveFragments. */
export function registerInvpolishSave(): void {
  registerSaveFragment({
    id: 'invpolish', keys: ['favorites'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.invpolish!;
      return { favorites: sanitizeFavorites(h.favorites(), (id) => h.isKnownItem(id)) };
    },
    restore: (data, ctx) => {
      const h = ctx.invpolish!;
      h.setFavorites(sanitizeFavorites(data.favorites, (id) => h.isKnownItem(id)));
    },
  });
}
