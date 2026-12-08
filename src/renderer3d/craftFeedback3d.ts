// loop10-feedback: text PHẢN HỒI CHÍNH XÁC cho nút chế / toast /
// cảnh báo nặng túi — gom 4 bug nhỏ từ kiểm mắt đợt 6. Pure
// (không DOM, không THREE) để node-check chạy được; main3d.ts chỉ
// gọi các hàm này rồi hiện text trả về.
//
// (a) Nút chế / toast chế đồ phải nói ĐÚNG lý do kẹt: thiếu món
//     nào (kèm số còn thiếu + số đang có) hay thiếu cấp kỹ năng
//     nào (kèm cấp hiện tại → cấp cần) — không còn "Thiếu đồ" /
//     "Không đủ nguyên liệu" chung chung khi kẹt thật là cấp.
// (c) Cảnh báo nặng túi phải hiện SỐ KG SẼ CÓ sau khi nhặt (vượt
//     trần thật) thay vì số kg hiện tại — "8.6/12.0 kg" nhìn như
//     chưa quá giới hạn trong khi nhặt thêm mới là quá.
// (d) Debug "Cho đồ" quá nặng phải báo rõ: món nào + nặng bao
//     nhiêu + túi còn trống bao nhiêu.
import type { HideCraftRecipe } from './hidecraft3d';
import { RAINBARREL3D } from './rainbarrel3d';

export interface CraftNeed {
  id: string;
  qty: number;
}

/** Dung sai cân nặng (tránh lỗi float khi vừa đúng giới hạn). */
export const WEIGHT_EPS = 0.01;

/** "Thiếu Ván gỗ ×2 (có 2/4) + Đinh ×4 (có 0/4)" — null khi đủ đồ.
 *  Liệt kê MỌI món thiếu, món nào cũng kèm số còn thiếu. */
export function missingItemsBlocker(
  needs: CraftNeed[],
  count: (id: string) => number,
  itemName: (id: string) => string,
): string | null {
  const missing: string[] = [];
  for (const n of needs) {
    const have = count(n.id);
    if (have < n.qty) missing.push(`${itemName(n.id)} ×${n.qty - have} (có ${have}/${n.qty})`);
  }
  return missing.length > 0 ? `Thiếu ${missing.join(' + ')}` : null;
}

/** "Cần Chế tạo 3 (đang 0)" — null khi đủ cấp. */
export function skillBlocker(skillName: string, reqLevel: number, curLevel: number): string | null {
  const cur = Math.floor(curLevel);
  return cur < reqLevel ? `Cần ${skillName} ${reqLevel} (đang ${cur})` : null;
}

/** Blocker cho công thức da/gân/xương (hidecraft3d): cấp trước,
 *  rồi nhóm nguyên liệu thiếu — nhóm có phương án thay thế thì
 *  liệt kê các phương án bằng "hoặc" (vd "1 Da hươu hoặc 2 Da thỏ"). */
export function hideCraftBlocker(
  recipe: HideCraftRecipe,
  count: (id: string) => number,
  craftingLevel: number,
  itemName: (id: string) => string,
): string | null {
  const skill = skillBlocker('Chế tạo', recipe.skillLevel, craftingLevel);
  if (skill) return skill;
  for (const group of recipe.ingredients) {
    if (group.some((g) => count(g.id) >= g.qty)) continue;
    const alts = group
      .map((g) => `${itemName(g.id)} ×${g.qty - count(g.id)} (có ${count(g.id)}/${g.qty})`)
      .join(' hoặc ');
    return `Thiếu ${alts}`;
  }
  return null;
}

/** Blocker thùng mưa (loop6-rainbarrel): cấp Chế tạo trước, rồi
 *  thiếu đồ — số lượng/cấp lấy từ RAINBARREL3D, không hardcode. */
export function rainBarrelBlocker(
  planks: number,
  nails: number,
  cloth: number,
  craftingLevel: number,
): string | null {
  const skill = skillBlocker('Chế tạo', RAINBARREL3D.minCrafting, craftingLevel);
  if (skill) return skill;
  return missingItemsBlocker(
    [
      { id: 'plank', qty: RAINBARREL3D.craftPlanks },
      { id: 'nails', qty: RAINBARREL3D.craftNails },
      { id: 'cloth', qty: RAINBARREL3D.craftCloth },
    ],
    (id) => (id === 'plank' ? planks : id === 'nails' ? nails : cloth),
    (id) => (id === 'plank' ? 'Ván gỗ' : id === 'nails' ? 'Đinh' : 'Vải'),
  );
}

/** Rút gọn blocker để vừa nút bấm nhỏ: chỉ lấy món thiếu đầu tiên
 *  ("Thiếu Ván gỗ ×2 (có 2/4) + Đinh …" → "Thiếu Ván gỗ ×2 (có 2/4)";
 *  "Thiếu Da hươu … hoặc Da thỏ …" → "Thiếu Da hươu …"). Toast
 *  khi bấm vẫn hiện đủ bản dài. */
export function shortBlocker(blocker: string): string {
  return blocker.split(' + ')[0].split(' hoặc ')[0];
}

/** (c) Nhặt thêm vừa đúng giới hạn thì ĐƯỢC (<= cap + eps) — chỉ
 *  vượt trần thật mới bị chặn. */
export function fitsWeight(currentWeight: number, addWeight: number, cap: number): boolean {
  return currentWeight + addWeight <= cap + WEIGHT_EPS;
}

/** (c) Toast khi addItem() bị chặn vì quá nặng: số kg HIỆN LÀ SỐ
 *  SẼ CÓ sau khi nhặt món đó — con số này vượt trần thật nên
 *  cảnh báo không còn "hiện cả khi chưa quá giới hạn". */
export function overweightAddText(
  itemName: string,
  qty: number,
  itemWeight: number,
  currentWeight: number,
  cap: number,
): string {
  const after = currentWeight + itemWeight * qty;
  return `⚠️ Túi quá nặng (${after.toFixed(1)}/${cap.toFixed(1)} kg) — không nhặt thêm được ${itemName}!`;
}

/** (d) Toast chi tiết khi debug cho đồ vượt sức chứa: món nào +
 *  nặng bao nhiêu + túi còn trống bao nhiêu. */
export function debugGiveOverweightText(
  itemName: string,
  qty: number,
  itemWeight: number,
  currentWeight: number,
  cap: number,
): string {
  const need = itemWeight * qty;
  const free = Math.max(0, cap - currentWeight);
  return `⚠️ Debug: ${itemName} ×${qty} nặng ${need.toFixed(1)} kg — túi chỉ còn trống ${free.toFixed(1)} kg (đang ${currentWeight.toFixed(1)}/${cap.toFixed(1)} kg)!`;
}
