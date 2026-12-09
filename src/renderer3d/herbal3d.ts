// Thuốc thảo dược 3D — đợt 6 vòng lặp tính năng.
// Hái thảo mộc/sả chanh/nấm về chế thuốc ở [C]: thuốc giảm đau thảo
// dược, băng thảo dược, trà hạ sốt, thuốc độc thảo dược. Theo chuẩn
// Project Zomboid B42: tạp chí Herbalist dạy phân biệt cây thuốc/cây
// độc; sả chanh (lemongrass) là thuốc chữa ngộ độc trong B42 (đã có
// sẵn ở 3D: dùng sả -12 ngộ độc); thuốc thảo dược YẾU HƠN thuốc tây
// (đúng vanilla — thuốc tự chế không bằng thuốc nhà thuốc).
//
// Hiệu ứng đã chốt (một nửa thuốc tây):
// - Thuốc giảm đau thảo dược: +10 Máu, +5 Thể lực (thuốc tây +20/+10),
//   nén ho 2 giờ (thuốc tây 4 giờ).
// - Băng thảo dược: băng vết chảy máu, hồi bằng một nửa băng gạc
//   theo nghề (thường +20 thay vì +40; bác sĩ +37 thay vì +75,
//   y tá +27 thay vì +55).
// - Trà hạ sốt: chữa KHỎI cảm lạnh (stage 'cold' -> 'none'); viêm
//   phổi KHÔNG chữa được — chỉ nén ho 2 giờ (đúng vanilla: viêm phổi
//   cần kháng sinh). Đang khỏe thì không uống (giữ trà lại).
// - Thuốc độc thảo dược: 2 nấm độc chế thành — UỐNG VÀO +40 ngộ độc
//   (bẫy tò mò / nhầm lẫn: mô tả item cảnh báo rõ; không có công
//   dụng chữa bệnh nào).
//
// Gate: Y tế 1 mở thuốc giảm đau/băng/thuốc độc, Y tế 2 mở trà hạ
// sốt. Sách Y tế (skillbooks, 17 kỹ năng × 5 cấp) cho XP Y tế nên
// đọc sách là đường mở công thức — không cần cờ riêng. Chế thuốc
// cho XP Y tế (không cho XP Chế tạo).
//
// Loot: tủ thuốc nhà dân (loot chung, tỉ lệ thấp 6% × mMeds cho
// thuốc giảm đau/băng thảo dược); thương nhân bán 0–2 thuốc giảm
// đau/băng thảo dược mỗi ngày. Trà hạ sốt + thuốc độc chỉ người
// chơi tự chế (thương nhân không bán).
//
// Thuần (không THREE/DOM). Mẫu: preserve3d.ts (bảng hằng số +
// canCraft/blocker thuần + save qua registry S8).
import { registerSaveFragment, type SaveCtx } from './save3d';

export const HERBAL3D = {
  /** Y tế cần để chế thuốc giảm đau / băng / thuốc độc. */
  painkillerLevel: 1,
  /** Y tế cần để chế trà hạ sốt. */
  teaLevel: 2,
  /** XP Y tế mỗi lần chế thuốc giảm đau / băng thảo dược. */
  craftXp: 20,
  /** XP Y tế mỗi lần chế trà hạ sốt. */
  teaCraftXp: 25,
  /** XP Y tế mỗi lần chế thuốc độc (biết cây độc cũng là kiến thức). */
  poisonCraftXp: 10,
  /** Thuốc giảm đau thảo dược: +10 Máu (thuốc tây +20). */
  painkillerHp: 10,
  /** Thuốc giảm đau thảo dược: +5 Thể lực (thuốc tây +10). */
  painkillerStamina: 5,
  /** Thuốc giảm đau thảo dược: nén ho 2 giờ = 120 phút (thuốc tây 4 giờ). */
  painkillerSuppressMin: 120,
  /** XP Y tế mỗi lần UỐNG thuốc giảm đau thảo dược (thuốc tây 15). */
  painkillerUseXp: 15,
  /** Băng thảo dược: hồi bằng một nửa băng gạc theo nghề (thường 20). */
  bandageHealDivisor: 2,
  /** XP Y tế mỗi lần DÙNG băng thảo dược (băng gạc 25). */
  bandageUseXp: 25,
  /** Trà hạ sốt: nén ho 2 giờ khi đang viêm phổi (không chữa được). */
  teaSuppressMin: 120,
  /** XP Y tế mỗi lần uống trà hạ sốt chữa khỏi cảm lạnh. */
  teaUseXp: 25,
  /** Thuốc độc thảo dược: uống vào +40 ngộ độc. */
  poisonAmount: 40,
} as const;

/** Một công thức thuốc thảo dược [C]. */
export interface HerbalRecipe3D {
  id: string;
  /** Tên hiện trong modal [C]. */
  name: string;
  /** Chuỗi "Cần: ..." hiện trong modal [C]. */
  req: string;
  /** Nguyên liệu: [itemId, số lượng]. */
  ingredients: readonly (readonly [string, number])[];
  /** Cấp Y tế tối thiểu. */
  level: number;
  /** XP Y tế khi chế xong. */
  xp: number;
  /** Có tính vào số thuốc đã chế (lưu save) không — thuốc độc không tính. */
  countsAsRemedy: boolean;
}

/** 4 công thức thuốc thảo dược — thứ tự này cũng là thứ tự hiện trong modal [C]. */
export const HERBAL_RECIPES: readonly HerbalRecipe3D[] = [
  {
    id: 'herbal_painkiller',
    name: '🌿 Thuốc giảm đau thảo dược',
    req: '2 Thảo mộc + 1 Sả chanh · Cần Y tế 1',
    ingredients: [['herbs', 2], ['lemongrass', 1]],
    level: HERBAL3D.painkillerLevel, xp: HERBAL3D.craftXp, countsAsRemedy: true,
  },
  {
    id: 'herbal_bandage',
    name: '🌿 Băng thảo dược',
    req: '1 Vải + 2 Thảo mộc · Cần Y tế 1',
    ingredients: [['cloth', 1], ['herbs', 2]],
    level: HERBAL3D.painkillerLevel, xp: HERBAL3D.craftXp, countsAsRemedy: true,
  },
  {
    id: 'fever_tea',
    name: '🍵 Trà hạ sốt',
    req: '2 Sả chanh + 1 Nước suối · Cần Y tế 2',
    ingredients: [['lemongrass', 2], ['water_bottle', 1]],
    level: HERBAL3D.teaLevel, xp: HERBAL3D.teaCraftXp, countsAsRemedy: true,
  },
  {
    id: 'herbal_poison',
    name: '☠️ Thuốc độc thảo dược',
    req: '2 Nấm độc · Cần Y tế 1',
    ingredients: [['mushroom_toxic', 2]],
    level: HERBAL3D.painkillerLevel, xp: HERBAL3D.poisonCraftXp, countsAsRemedy: false,
  },
];

export function herbalRecipeById(id: string): HerbalRecipe3D | undefined {
  return HERBAL_RECIPES.find((r) => r.id === id);
}

/** Kết quả kiểm tra có chế được không. */
export interface HerbalCraftCheck {
  ok: boolean;
  /** true khi kẹt ở cấp Y tế (ưu tiên báo cấp trước, như thùng mưa). */
  levelShort: boolean;
  /** Nguyên liệu còn thiếu: [itemId, số lượng còn thiếu]. */
  missing: readonly (readonly [string, number])[];
}

/** Kiểm tra công thức: đủ cấp Y tế + đủ nguyên liệu trong túi. */
export function canCraftHerbalRecipe(
  recipe: HerbalRecipe3D,
  count: (id: string) => number,
  medicalLevel: number,
): HerbalCraftCheck {
  const missing: [string, number][] = [];
  for (const [id, qty] of recipe.ingredients) {
    const have = count(id);
    if (have < qty) missing.push([id, qty - have]);
  }
  return { ok: medicalLevel >= recipe.level && missing.length === 0, levelShort: medicalLevel < recipe.level, missing };
}

/** Câu blocker ngắn cho nút [C] đang kẹt: cấp trước, rồi mới tới đồ thiếu. */
export function herbalCraftBlocker(
  recipe: HerbalRecipe3D,
  count: (id: string) => number,
  medicalLevel: number,
  itemName: (id: string) => string,
): string {
  if (medicalLevel < recipe.level) return `Cần Y tế ${recipe.level} (đang ${medicalLevel})`;
  const chk = canCraftHerbalRecipe(recipe, count, medicalLevel);
  if (chk.missing.length === 0) return '';
  return `Thiếu ${chk.missing.map(([id, n]) => `${n} ${itemName(id)}`).join(', ')}`;
}

// --- Save: số thuốc thảo dược đã chế (không tính thuốc độc) -------------
let remediesCrafted = 0;

export function getHerbalRemediesCrafted(): number {
  return remediesCrafted;
}

export function setHerbalRemediesCrafted(n: number): void {
  remediesCrafted = Math.max(0, Math.floor(n));
}

export function bumpHerbalRemediesCrafted(): void {
  remediesCrafted += 1;
}

/** Host save cho main3d (buildSaveCtx cung cấp). */
export interface HerbalSaveHost {
  remediesCrafted: () => number;
  setRemediesCrafted: (n: number) => void;
}

export function registerHerbalSave(): void {
  registerSaveFragment({
    id: 'herbal', keys: ['remediesCrafted'], phase: 'main',
    save: (ctx: SaveCtx) => ({ remediesCrafted: ctx.herbal!.remediesCrafted() }),
    restore: (data, ctx) => { ctx.herbal!.setRemediesCrafted(typeof data.remediesCrafted === 'number' ? data.remediesCrafted : 0); },
  });
}
