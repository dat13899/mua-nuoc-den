// UI đợt 4 — tìm kiếm + lọc trong modal Chế tạo [C] và Nấu ăn [K],
// kiểu Zomboid (pure, node-checkable như itemtip3d.ts). Túi đồ [I]
// đã có tìm kiếm + tab lọc từ UI đợt 1 nhưng [C] (38 công thức) và
// [K] (12 món) vẫn là danh sách dài cuộn tay. Module này chỉ chứa
// logic thuần: chuẩn hoá chuỗi tiếng Việt (không dấu, không phân biệt
// hoa thường), bảng phân nhóm công thức theo id, và hàm khớp bộ lọc.
// Không đổi logic chế tạo/nấu, không đổi danh sách công thức.

/** Chuẩn hoá để tìm kiếm tiếng Việt: bỏ dấu (đ → d), thường hoá. */
export function normSearchVi(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export type CraftCatId = 'all' | 'weapon' | 'build' | 'med' | 'tool' | 'other';
/** Tab lọc modal Chế tạo — dùng lại class .inv2-tab của [I]. */
export const CRAFT_CATS: readonly { id: CraftCatId; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'weapon', label: 'Vũ khí' },
  { id: 'build', label: 'Xây dựng' },
  { id: 'med', label: 'Y tế' },
  { id: 'tool', label: 'Dụng cụ' },
  { id: 'other', label: 'Khác' },
];
/** Phân nhóm 38 công thức [C] theo id. Id lạ / công thức thêm sau
 *  mà chưa có trong bảng → 'other' (vẫn thấy ở tab Tất cả + Khác). */
const CRAFT_CAT_OF: Record<string, Exclude<CraftCatId, 'all'>> = {
  // Vũ khí (7): molotov, giáo, mài sắc + cung/tên/dây cung/dao xương.
  molotov: 'weapon', spear: 'weapon', upgrade: 'weapon',
  bow: 'weapon', arrow: 'weapon', bowstring: 'weapon', bone_knife: 'weapon',
  // Xây dựng (9): tường, máy phát, lửa trại, thùng mưa, giá phơi,
  // chuồng gà, hố gai, rào điện, bảng đinh chắn cửa.
  wall: 'build', generator: 'build', campfire: 'build', rain_barrel: 'build',
  drying_rack: 'build', chicken_coop: 'build', spike_pit: 'build',
  electric_fence: 'build', nailboard: 'build',
  // Y tế (7): băng gạc + 4 thuốc thảo dược.
  bandage: 'med', tape_bandage: 'med', thread_bandage: 'med',
  herbal_painkiller: 'med', herbal_bandage: 'med', fever_tea: 'med', herbal_poison: 'med',
  // Dụng cụ (6): búa, xà-beng, tua-vít, cưa, cờ-lê, đuốc.
  hammer: 'tool', crowbar: 'tool', screwdriver: 'tool', saw: 'tool', wrench: 'tool', torch: 'tool',
};
export function craftCatOf(id: string): Exclude<CraftCatId, 'all'> {
  return CRAFT_CAT_OF[id] ?? 'other';
}

export type CookCatId = 'all' | 'main' | 'drink' | 'other';
/** Tab lọc modal Nấu ăn — dùng lại class .inv2-tab của [I]. */
export const COOK_CATS: readonly { id: CookCatId; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'main', label: 'Món chính' },
  { id: 'drink', label: 'Đồ uống' },
  { id: 'other', label: 'Khác' },
];
/** Phân nhóm 12 món [K] theo id. Món chính (8), đồ uống (1: đun sôi
 *  nước), còn lại (súp, trứng luộc, nấm nướng) + id lạ → 'other'. */
const COOK_CAT_OF: Record<string, Exclude<CookCatId, 'all'>> = {
  grilled_meat: 'main', grilled_fish: 'main', stew: 'main',
  pho_ga: 'main', bun_cha: 'main', banh_mi: 'main', com_rang: 'main', canh_chua: 'main',
  boil_water: 'drink',
};
export function cookCatOf(id: string): Exclude<CookCatId, 'all'> {
  return COOK_CAT_OF[id] ?? 'other';
}

/** 1 công thức [C] có khớp bộ lọc không — tìm theo tên công thức +
 *  chuỗi nguyên liệu (req đã ghi tên món cần), không phân biệt hoa
 *  thường / có dấu hay không. */
export function craftRecipeMatch(
  r: { id: string; name: string; req: string },
  q: string,
  cat: string,
): boolean {
  if (cat !== 'all' && craftCatOf(r.id) !== cat) return false;
  const nq = normSearchVi(q.trim());
  if (!nq) return true;
  return normSearchVi(`${r.name} ${r.req}`).includes(nq);
}

/** 1 món [K] có khớp bộ lọc không — tìm theo tên món + nguyên liệu
 *  (needsText đã ghi tên món cần) + tên món thành phẩm. */
export function cookRecipeMatch(
  r: { id: string; name: string; needsText: string; makesName: string },
  q: string,
  cat: string,
): boolean {
  if (cat !== 'all' && cookCatOf(r.id) !== cat) return false;
  const nq = normSearchVi(q.trim());
  if (!nq) return true;
  return normSearchVi(`${r.name} ${r.needsText} ${r.makesName}`).includes(nq);
}

/** Sắp xếp modal Chế tạo [C] / Nấu ăn [K] (UI đợt 18): 'default' =
 *  thứ tự gốc trong modal, 'name' = Tên A–Z, 'xp' = XP cao → thấp.
 *  Sort chỉ đổi hiển thị, không đổi thứ tự gốc hay logic chế/nấu. */
export type CraftSortId = 'default' | 'name' | 'xp';
export const CRAFT_SORTS: readonly { id: CraftSortId; label: string }[] = [
  { id: 'default', label: 'Mặc định' },
  { id: 'name', label: 'Tên A–Z' },
  { id: 'xp', label: 'XP cao → thấp' },
];

/** Khóa sắp xếp theo tên: bỏ dấu (như tìm kiếm) + bỏ emoji/ký tự
 *  đầu không phải chữ/số (tên món bắt đầu bằng emoji, vd '🩹 Băng
 *  gạc' → 'bang gac'). */
export function craftSortNameKey(name: string): string {
  return normSearchVi(name).replace(/^[^a-z0-9]+/, '');
}

/** So sánh chuỗi đã chuẩn hóa (dùng `<`/`>` thay localeCompare để
 *  kết quả ổn định như nhau ở node + browser). */
function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Sắp xếp hàng công thức/món theo lựa chọn — 'default' trả bản
 *  copy giữ đúng thứ tự gốc; 'name' theo tên A–Z (hòa thì XP cao
 *  trước); 'xp' theo XP cao → thấp (hòa thì tên A–Z). Không đổi
 *  mảng gốc (sort trên bản copy). */
export function sortRecipeRows<T extends { name: string; xp: number }>(
  rows: readonly T[],
  sort: CraftSortId,
): T[] {
  if (sort === 'default') return [...rows];
  if (sort === 'name') {
    return [...rows].sort((a, b) => cmpStr(craftSortNameKey(a.name), craftSortNameKey(b.name)) || b.xp - a.xp);
  }
  return [...rows].sort((a, b) => b.xp - a.xp || cmpStr(craftSortNameKey(a.name), craftSortNameKey(b.name)));
}
