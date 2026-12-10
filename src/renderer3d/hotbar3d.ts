// Hotbar vũ khí/vật phẩm [1–5] kiểu Project Zomboid (UI đợt 5) —
// logic thuần, không THREE/DOM: 5 ô, mỗi ô giữ 1 item id (hoặc
// null). Gán qua menu chuột phải trong túi [I]; phím 1–5 / bấm ô
// dùng ngay: vũ khí thì cầm/cất (toggle như nút Trang bị), đồ ăn /
// nước / thuốc / đồ ném thì dùng ngay (gọi đúng useInventoryItem
// sẵn có). Món khác (sách, quần áo, radio, nguyên liệu, đạn...)
// không có hành động dùng ngay nên không gán được. Slot lưu save
// qua fragment 'hotbar' (field optional `hotbar`, không bump v5 —
// save cũ không có thì 5 ô trống).
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Số ô nhanh — khớp phím 1–5. */
export const HOTBAR_SIZE = 5;

/** 5 ô nhanh: item id hoặc null (ô trống). */
export type HotbarSlots = (string | null)[];

/** Kind có hành động dùng ngay trong túi → gán được vào ô nhanh. */
export const HOTBAR_ASSIGNABLE_KINDS = ['weapon', 'food', 'water', 'med', 'throwable'] as const;

export function isHotbarAssignableKind(kind: string | undefined): boolean {
  return (HOTBAR_ASSIGNABLE_KINDS as readonly string[]).includes(kind ?? '');
}

/** 5 ô trống. */
export function emptyHotbar(): HotbarSlots {
  return [null, null, null, null, null];
}

function isSlot(n: number): boolean {
  return Number.isInteger(n) && n >= 0 && n < HOTBAR_SIZE;
}

/** Đợt 17 — nhãn đạn trong băng cho ô hotbar súng: "(X/Y)" hoặc ''
 *  khi không phải súng (không có magSize). */
export function hotbarAmmoLabel(magSize: number | undefined, ammo: number | undefined): string {
  if (magSize === undefined) return '';
  return `(${ammo ?? 0}/${magSize})`;
}

/** Ô đang giữ món id (−1 nếu chưa gán). */
export function hotbarSlotOf(slots: HotbarSlots, itemId: string): number {
  return slots.indexOf(itemId);
}

/** Gán món vào ô (trả mảng mới; món đã ở ô khác thì dời sang ô này).
 *  Ô ngoài 0–4 hoặc id rỗng thì trả nguyên mảng cũ. */
export function assignHotbarSlot(slots: HotbarSlots, slot: number, itemId: string): HotbarSlots {
  if (!isSlot(slot) || !itemId) return slots;
  const next = [...slots];
  const old = next.indexOf(itemId);
  if (old >= 0) next[old] = null;
  next[slot] = itemId;
  return next;
}

/** Xóa 1 ô (trả mảng mới; ô ngoài 0–4 thì trả nguyên mảng cũ). */
export function clearHotbarSlot(slots: HotbarSlots, slot: number): HotbarSlots {
  if (!isSlot(slot)) return slots;
  const next = [...slots];
  next[slot] = null;
  return next;
}

/** Gỡ món khỏi mọi ô đang giữ nó (trả mảng mới). */
export function unassignHotbarItem(slots: HotbarSlots, itemId: string): HotbarSlots {
  if (!slots.includes(itemId)) return slots;
  return slots.map((s) => (s === itemId ? null : s));
}

/** Bỏ các ô giữ món không còn trong túi (vd đã ăn/vứt hết). */
export function pruneHotbar(slots: HotbarSlots, owned: Set<string>): HotbarSlots {
  if (slots.every((s) => s === null || owned.has(s))) return slots;
  return slots.map((s) => (s !== null && !owned.has(s) ? null : s));
}

/** Validate mảng hotbar từ save: đúng 5 ô, mỗi ô null hoặc id món
 *  đã biết + gán được; trùng id thì giữ lần đầu, lần sau thành null.
 *  Save cũ/thiếu/hỏng thì 5 ô trống. */
export function sanitizeHotbarSave(
  raw: unknown,
  isKnownAssignable: (id: string) => boolean,
): HotbarSlots {
  const out = emptyHotbar();
  if (!Array.isArray(raw)) return out;
  const seen = new Set<string>();
  for (let i = 0; i < HOTBAR_SIZE; i++) {
    const v = raw[i];
    if (typeof v === 'string' && v && !seen.has(v) && isKnownAssignable(v)) {
      out[i] = v;
      seen.add(v);
    }
  }
  return out;
}

/** Save host (main3d.ts binds mảng hotbar + ITEMS). */
export interface HotbarSaveHost {
  hotbar(): HotbarSlots;
  setHotbar(s: HotbarSlots): void;
  /** true khi id là món đã biết + gán được vào ô nhanh. */
  isKnownAssignable(id: string): boolean;
}

export function registerHotbarSave(): void {
  registerSaveFragment({
    id: 'hotbar', keys: ['hotbar'], phase: 'main',
    save: (ctx: SaveCtx) => ({ hotbar: ctx.hotbar!.hotbar() }),
    restore: (data, ctx) => {
      const h = ctx.hotbar!;
      h.setHotbar(sanitizeHotbarSave(data.hotbar, (id) => h.isKnownAssignable(id)));
    },
  });
}
