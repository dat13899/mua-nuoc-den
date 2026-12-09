// Health panel tương tác kiểu Project Zomboid (UI đợt 6) — bấm bộ
// phận trên sơ đồ cơ thể để lọc vết thương + khử trùng bằng bông cồn.
//
// Module THUẦN (không THREE/DOM): mọi quyết định hiển thị sống ở
// đây để check node kiểm được; main3d.ts chỉ render HTML theo nó.
// Logic y tế gốc vẫn ở medical3d.ts (disinfectWound bật cờ
// `disinfected`, tickMedical3d đã nhân ×1,5 từ trước) — module này
// không đổi số liệu y tế nào, chỉ chọn/lọc vết thương để hiện.

import { HEALTH_BODY_PARTS, woundPartOf, type HealthPartId } from './healthpanel3d';
import type { Wound3D } from './medical3d';

/** Bộ phận đang chọn trong panel [H]: 'all' = xem tất cả vết thương. */
export type HealthPartSelection = HealthPartId | 'all';

export const HEALTH_SELECT_ALL: HealthPartSelection = 'all';

/** Bấm 1 ô bộ phận: bấm ô đang chọn thì về 'all', bấm ô khác thì chọn ô đó. */
export function togglePartSelection(
  current: HealthPartSelection,
  clicked: HealthPartId,
): HealthPartSelection {
  return current === clicked ? 'all' : clicked;
}

/** Vết thương hiện ở chế độ chọn hiện tại: 'all' = tất cả; chọn 1 bộ
 *  phận = chỉ vết ở đó; chọn Đầu = rỗng (game không roll vết ở đầu). */
export function woundsForSelection(
  wounds: readonly Wound3D[],
  sel: HealthPartSelection,
): Wound3D[] {
  if (sel === 'all') return [...wounds];
  const def = HEALTH_BODY_PARTS.find((p) => p.id === sel);
  if (!def || !def.woundPart) return [];
  return wounds.filter((w) => woundPartOf(w) === def.woundPart);
}

/** Tên hiện ở tiêu đề danh sách vết thương khi đang lọc theo bộ phận. */
export function selectionLabel(sel: HealthPartSelection): string {
  if (sel === 'all') return 'Tất cả';
  return HEALTH_BODY_PARTS.find((p) => p.id === sel)?.name ?? 'Tất cả';
}

/** Nút "Khử trùng" có hiện trên 1 vết thương không: vết chưa khử
 *  trùng VÀ trong túi còn bông cồn (không hiện khi hết cồn). */
export function canDisinfect(wound: Wound3D | null | undefined, alcoholCount: number): boolean {
  return !!wound && !wound.disinfected && alcoholCount > 0;
}
