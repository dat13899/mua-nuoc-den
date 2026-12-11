// Chế tạo từ da / gân / xương thú 3D (loop9-hidecraft) — pure module,
// no DOM, no three.js, no Math.random, để node-check được như
// loot3d.ts / seasonal3d.ts.
//
// BỐI CẢNH: thú hoang đợt 6 (animals3d.ts) xẻ thịt [E] 8c cho thịt /
// da thỏ / da hươu / gân / xương, nhưng da hươu + gân + xương vẫn là
// vật liệu dự trữ CHƯA CÓ công thức dùng. Module này định nghĩa công
// thức chế tạo dùng đúng 3 vật liệu đó (+ vật liệu thường đã có).
//
// VANILLA vs MỚI (Project Zomboid B41/B42 — ghi rõ từng món):
//  - Cung gỗ + tên gỗ: THEO VANILLA B42 — cung tên chế được (cung
//    từ ván + dây, tên từ cành + đá + lông); số liệu tự cân bằng cho
//    3D (30 DMG — yếu hơn súng lục 44 nhưng im lặng, tầm 26m).
//  - Dây cung từ gân: MỚI, lấy cảm hứng vanilla — B42 dùng gân làm
//    chỉ/dây; dây cung bằng gân là cách làm cung thật ngoài đời.
//  - Dao xương: MỚI, theo tinh thần vanilla — B42 có dao tự chế
//    nguyên thủy (dao đá); dao xương là biến thể cùng họ, và nó dùng
//    được làm dao xẻ thịt (BUTCHER_TOOL_IDS_3D).
//  - Keo xương: MỚI — keo động vật nấu từ xương là keo thật trong
//    lịch sử; trong game là nguyên liệu trung gian cho áo da.
//  - Bao da: MỚI, theo logic vanilla — Zomboid có ba lô da tăng
//    sức chứa; bao da là bản nhỏ (+4 kg khi mang trong túi).
//  - Áo da thô: MỚI, theo logic vanilla — quần áo da trong Zomboid
//    có kháng cắn/xước (bite/scratch defense); áo da giảm 30% sát
//    thương cắn của zombie khi mang trong túi.
//
// Mỗi công thức: nguyên liệu rõ, yêu cầu Chế tạo, XP, thành phẩm có
// tác dụng thật (xem main3d.ts: cung bắn được, bao da +sức chứa,
// dao xương xẻ thịt được, áo da giảm sát thương cắn). Không món nào
// chỉ để trưng. Da/gân/xương CHỈ kiếm bằng xẻ thịt thú đợt 6 —
// không thêm đường kiếm khác.

/** Một nhóm nguyên liệu: đủ MỘT nhóm trong `alts` là được (dùng cho
 *  bao da: 1 da hươu HOẶC 2 da thỏ). Nhóm thường chỉ có 1 phần tử. */
export interface HideCraftIngredient {
  id: string;
  qty: number;
}

export interface HideCraftRecipe {
  id: string;
  /** Tên hiển thị trong modal chế tạo [C]. */
  name: string;
  /** Chuỗi "Cần: ..." hiển thị (ghi tay cho gọn, khớp ingredients). */
  req: string;
  /** Mỗi nhóm là một lựa chọn thay thế; cần đủ 1 nhóm + mọi nhóm đơn. */
  ingredients: HideCraftIngredient[][];
  /** Cấp Chế tạo tối thiểu (kỹ năng 'crafting', Lv.1 từ đầu). */
  skillLevel: number;
  /** XP Chế tạo nhận khi chế xong (trait Khéo tay ×1.5 ở main3d). */
  xp: number;
  output: { id: string; qty: number };
  /** Ghi chú vanilla/mới, hiện trong báo cáo + check. */
  vanilla: string;
}

/** 9 công thức da/gân/xương/vải (19 -> 28 công thức trong [C] — món
 *  thứ 8 là giáp da thú loop12-A3, xem clothing3d.ts; món thứ 9 là
 *  dây thừng ga — xem sheetrope3d.ts). */
export const HIDE_CRAFT_RECIPES: HideCraftRecipe[] = [
  {
    id: 'bowstring',
    name: '🧵 Dây cung',
    req: '2 Gân thú',
    ingredients: [[{ id: 'sinew', qty: 2 }]],
    skillLevel: 1,
    xp: 15,
    output: { id: 'bowstring', qty: 1 },
    vanilla: 'MỚI (cảm hứng vanilla: gân làm dây; dây cung gân là cách làm thật)',
  },
  {
    id: 'bow',
    name: '🏹 Cung gỗ',
    req: '1 Ván gỗ + 1 Dây cung · Cần Chế tạo 2',
    ingredients: [[{ id: 'plank', qty: 1 }], [{ id: 'bowstring', qty: 1 }]],
    skillLevel: 2,
    xp: 40,
    output: { id: 'bow', qty: 1 },
    vanilla: 'VANILLA B42 (cung chế được từ ván + dây)',
  },
  {
    id: 'arrow',
    name: '🏹 Tên gỗ (×3)',
    req: '1 Cành cây + 1 Lông chim + 1 Đá',
    ingredients: [[{ id: 'branch', qty: 1 }], [{ id: 'feather', qty: 1 }], [{ id: 'stone', qty: 1 }]],
    skillLevel: 1,
    xp: 15,
    output: { id: 'arrow', qty: 3 },
    vanilla: 'VANILLA B42 (tên chế từ cành + đá + lông)',
  },
  {
    id: 'bone_glue',
    name: '🧴 Keo xương',
    req: '2 Xương thú + 1 Chai nước suối',
    ingredients: [[{ id: 'bone', qty: 2 }], [{ id: 'water_bottle', qty: 1 }]],
    skillLevel: 1,
    xp: 15,
    output: { id: 'bone_glue', qty: 1 },
    vanilla: 'MỚI (keo động vật nấu từ xương; nguyên liệu cho áo da)',
  },
  {
    id: 'bone_knife',
    name: '🦴 Dao xương',
    req: '1 Xương thú + 1 Vải (quấn cán)',
    ingredients: [[{ id: 'bone', qty: 1 }], [{ id: 'cloth', qty: 1 }]],
    skillLevel: 1,
    xp: 20,
    output: { id: 'bone_knife', qty: 1 },
    vanilla: 'MỚI theo tinh thần vanilla (dao tự chế nguyên thủy như dao đá B42)',
  },
  {
    id: 'leather_pouch',
    name: '🎒 Bao da',
    req: '1 Da hươu (hoặc 2 Da thỏ) + 2 Chỉ · Cần Chế tạo 2',
    ingredients: [[{ id: 'deer_hide', qty: 1 }, { id: 'rabbit_pelt', qty: 2 }], [{ id: 'thread', qty: 2 }]],
    skillLevel: 2,
    xp: 30,
    output: { id: 'leather_pouch', qty: 1 },
    vanilla: 'MỚI theo logic vanilla (ba lô da tăng sức chứa)',
  },
  {
    id: 'leather_vest',
    name: '🦺 Áo da thô',
    req: '2 Da hươu + 1 Keo xương + 2 Chỉ · Cần Chế tạo 3',
    ingredients: [[{ id: 'deer_hide', qty: 2 }], [{ id: 'bone_glue', qty: 1 }], [{ id: 'thread', qty: 2 }]],
    skillLevel: 3,
    xp: 50,
    output: { id: 'leather_vest', qty: 1 },
    vanilla: 'MỚI theo logic vanilla (quần áo da kháng cắn/xước)',
  },
  {
    id: 'hide_armor',
    name: '🛡️ Giáp da thú',
    req: '2 Da hươu + 2 Gân thú + 1 Chỉ · Cần Chế tạo 3',
    ingredients: [[{ id: 'deer_hide', qty: 2 }], [{ id: 'sinew', qty: 2 }], [{ id: 'thread', qty: 1 }]],
    skillLevel: 3,
    xp: 50,
    output: { id: 'hide_armor', qty: 1 },
    vanilla: 'MỚI (loop12-A3: giáp mặc slot Thân, đỡ cắn 55% — xem clothing3d.ts)',
  },
  {
    id: 'sheet_rope',
    name: '🧶 Dây thừng ga',
    req: '1 Vải',
    ingredients: [[{ id: 'cloth', qty: 1 }]],
    skillLevel: 1,
    xp: 15,
    output: { id: 'sheet_rope', qty: 1 },
    vanilla: 'VANILLA B42 (1 Sheet -> 1 Sheet Rope, không cần dụng cụ; game này không có Sheet nên dùng 1 Vải — xem sheetrope3d.ts)',
  },
];

/** Bao da tăng bao nhiêu kg sức chứa khi mang trong túi. */
export const LEATHER_POUCH_BONUS_KG = 4;
/** Áo da thô giảm bao nhiêu % sát thương cắn zombie (10 -> 7,
 *  brute 20 -> 14). */
export const LEATHER_VEST_BITE_REDUCTION = 0.3;

export function findHideCraftRecipe(id: string): HideCraftRecipe | undefined {
  return HIDE_CRAFT_RECIPES.find((r) => r.id === id);
}

/** Nhóm nguyên liệu đã chọn cho một công thức (nhóm đầu tiên đủ đồ,
 *  hoặc null khi thiếu). Trả về chỉ số nhóm trong ingredients[i]
 *  cho mỗi vị trí i. */
export function pickHideCraftGroups(
  recipe: HideCraftRecipe,
  count: (id: string) => number,
): number[] | null {
  const picks: number[] = [];
  for (const group of recipe.ingredients) {
    let pick = -1;
    for (let g = 0; g < group.length; g++) {
      if (count(group[g].id) >= group[g].qty) { pick = g; break; }
    }
    if (pick < 0) return null;
    picks.push(pick);
  }
  return picks;
}

export interface HideCraftCheck {
  ok: boolean;
  /** 'skill' | 'missing' khi không chế được. */
  reason: 'skill' | 'missing' | null;
  /** Nhóm nguyên liệu sẽ trừ (chỉ có khi ok). */
  picks: number[] | null;
}

/** Chế được không: đủ cấp Chế tạo + đủ nguyên liệu (1 nhóm thay thế). */
export function canCraftHideRecipe(
  recipe: HideCraftRecipe,
  count: (id: string) => number,
  craftingLevel: number,
): HideCraftCheck {
  if (craftingLevel < recipe.skillLevel) return { ok: false, reason: 'skill', picks: null };
  const picks = pickHideCraftGroups(recipe, count);
  if (!picks) return { ok: false, reason: 'missing', picks: null };
  return { ok: true, reason: null, picks };
}

/** Áp nguyên liệu + thành phẩm lên một túi đồ thuần (Record id ->
 *  qty, dùng cho node-check). Trả về túi mới; trả null khi không
 *  chế được (thiếu cấp / thiếu đồ). */
export function applyHideCraft(
  recipe: HideCraftRecipe,
  inv: Record<string, number>,
  craftingLevel: number,
): Record<string, number> | null {
  const count = (id: string) => inv[id] ?? 0;
  const chk = canCraftHideRecipe(recipe, count, craftingLevel);
  if (!chk.ok || !chk.picks) return null;
  const next: Record<string, number> = { ...inv };
  recipe.ingredients.forEach((group, i) => {
    const ing = group[chk.picks![i]];
    next[ing.id] = (next[ing.id] ?? 0) - ing.qty;
    if (next[ing.id] <= 0) delete next[ing.id];
  });
  next[recipe.output.id] = (next[recipe.output.id] ?? 0) + recipe.output.qty;
  return next;
}

/** Sức chứa tối đa hiệu dụng: cơ bản 12 kg + trait Khỏe mạnh +4 /
 *  Thể trạng yếu −2 + bao da +4 (chỉ 1 bao có tác dụng — đeo 2 bao
 *  không cộng dồn, như mặc 2 áo giáp không chặn gấp đôi) + Sức mạnh
 *  (đợt 3 — tập thể dục: +1 kg / cấp trên 1, Lv.10: +9 kg). */
export function effMaxWeightKg(
  hasStrong: boolean,
  hasWeak: boolean,
  hasLeatherPouch: boolean,
  strengthLevel = 1,
): number {
  return 12.0 + (hasStrong ? 4 : 0) - (hasWeak ? 2 : 0)
    + (hasLeatherPouch ? LEATHER_POUCH_BONUS_KG : 0)
    + Math.max(0, Math.floor(strengthLevel) - 1);
}

/** Sát thương cắn zombie sau khi áo da thô giảm (làm tròn, tối
 *  thiểu 1). */
export function biteDamageWithVest(baseDmg: number, hasLeatherVest: boolean): number {
  if (!hasLeatherVest) return baseDmg;
  return Math.max(1, Math.round(baseDmg * (1 - LEATHER_VEST_BITE_REDUCTION)));
}
