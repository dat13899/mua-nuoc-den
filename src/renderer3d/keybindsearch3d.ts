// UI đợt 14 — tìm kiếm trong bảng đổi phím (Cài đặt), kiểu Zomboid:
// module thuần, không THREE/DOM: khớp 1 hành động phím với chuỗi
// tìm. Tái dùng normSearchVi của craftsearch (không phân biệt hoa
// thường / có dấu hay không) — cùng mẫu tìm kiếm công thức [C]/[K]
// đợt 4 (inv2Match chỉ thường hoá, không bỏ dấu — không đủ cho tên
// hành động toàn tiếng Việt). Không đổi logic đổi phím, không đổi
// keymap; tìm kiếm chỉ lọc cách hiển thị, nhớ theo phiên.

import { normSearchVi } from './craftsearch3d';
import type { KeyAction } from './keybind3d';

/** 1 hành động có khớp chuỗi tìm không — tìm theo tên hành động +
 *  tên nhóm (vd "di chuyển" khớp cả 4 phím đi + 3 phím nhóm "Chiến
 *  đấu & di chuyển") + id hành động (vd "map" khớp Bản đồ); chuỗi
 *  rỗng khớp tất cả. Dòng thông tin "Chó tha đồ / Múc nước" (không
 *  phải 1 hành động gán được) thì khớp theo tên, không có id. */
export function keybindSearchMatch(
  a: { label: string; group: string; id?: KeyAction },
  q: string,
): boolean {
  const nq = normSearchVi(q.trim());
  if (!nq) return true;
  const hay = a.id ? `${a.label} ${a.group} ${a.id}` : `${a.label} ${a.group}`;
  return normSearchVi(hay).includes(nq);
}

/** Lọc danh sách hành động theo chuỗi tìm, giữ nguyên thứ tự. */
export function filterKeybindActions(
  actions: readonly { id: KeyAction; label: string; group: string }[],
  q: string,
): { id: KeyAction; label: string; group: string }[] {
  return actions.filter((a) => keybindSearchMatch(a, q));
}
