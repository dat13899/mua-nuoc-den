// UI đợt 8 — lọc "chỉ hiện chế được" + favorite công thức + XP preview
// trong modal Chế tạo [C], kiểu Project Zomboid. Pure, node-checkable
// như craftsearch3d.ts / invpolish3d.ts. Không THREE, không DOM —
// main3d giữ state + wiring, module này chỉ chứa logic thuần +
// fragment save (mẫu invpolish3d.ts).
//
// XP preview: số XP lấy ĐÚNG từ handler chế tạo trong main3d.ts
// (craftXp/addXp) và data HERBAL_RECIPES / HIDE_CRAFT_RECIPES —
// module này KHÔNG giữ bảng XP riêng, chỉ giữ nhãn kỹ năng + kiểu
// hàng. Chú ý XP không đồng nhất 1 kỹ năng: băng gạc / thuốc thảo
// dược cho Y tế, bẫy thỏ/chim cho Sinh tồn, đồ gỗ cho Mộc, ướp
// muối cho Nấu ăn, băng vải khâu cho Sơ cứu, còn lại đa số Chế tạo.
// Preview hiện XP GỐC (trait Khéo tay ×1,5 lúc chế thật thì không
// hiện trong preview, như modal [K] hiện r.xp gốc).
import { craftRecipeMatch } from './craftsearch3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Kỹ năng nhận XP khi chế xong 1 công thức [C]. Đợt 16 — tách
 *  theo vanilla B41: đồ gỗ → Mộc, ướp muối → Nấu ăn, băng gạc →
 *  Sơ cứu; còn lại giữ Chế tạo/Y tế/Sinh tồn. */
export type CraftXpSkill = 'crafting' | 'medical' | 'survival' | 'carpentry' | 'cooking' | 'firstAid';
/** Nhãn tiếng Việt hiện trong preview, khớp tên kỹ năng trong game. */
export const CRAFT_XP_SKILL_LABEL: Record<CraftXpSkill, string> = {
  crafting: 'Chế tạo',
  medical: 'Y tế',
  survival: 'Sinh tồn',
  carpentry: 'Mộc',
  cooking: 'Nấu ăn',
  firstAid: 'Sơ cứu',
};

/** 1 hàng công thức [C] sau khi renderCraftModal tính xong ok/blocker. */
export interface CraftFilterRow {
  id: string;
  name: string;
  req: string;
  ok: boolean;
  /** Lý do ĐÚNG khiến nút không sáng (null = chế được). */
  blocker: string | null;
  /** XP gốc khi chế xong (xem ghi chú đầu file về trait Khéo tay). */
  xp: number;
  xpSkill: CraftXpSkill;
}

/** Chuỗi preview XP hiện cạnh "Cần: ..." — cùng mẫu modal [K]
 *  (`+N XP Sinh tồn`): vd `+25 XP Y tế`, `+15 XP Sinh tồn`. */
export function craftXpLabel(xp: number, skill: CraftXpSkill): string {
  return `+${xp} XP ${CRAFT_XP_SKILL_LABEL[skill]}`;
}

/** 38 id công thức [C] — thứ tự = thứ tự hiện trong modal. Dùng
 *  làm allowlist khi restore favorite từ save (id lạ / công thức đã
 *  bỏ thì loại, không throw). Khớp danh sách trong renderCraftModal
 *  (25 inline + 4 herbal + 9 hidecraft); check_craftfilter3d.mjs
 *  soi đủ 38 id này có mặt trong main3d/herbal3d/hidecraft3d. */
export const CRAFT_RECIPE_IDS: readonly string[] = [
  'bandage', 'molotov', 'wall', 'generator', 'campfire', 'upgrade',
  'spear', 'torch', 'hammer', 'crowbar', 'screwdriver', 'saw', 'wrench',
  'nailboard', 'tape_bandage', 'thread_bandage', 'trap_snare', 'trap_bird',
  'rain_barrel', 'drying_rack', 'salted_meat', 'salted_fish',
  'chicken_coop', 'spike_pit', 'electric_fence',
  'herbal_painkiller', 'herbal_bandage', 'fever_tea', 'herbal_poison',
  'bowstring', 'bow', 'arrow', 'bone_glue', 'bone_knife',
  'leather_pouch', 'leather_vest', 'hide_armor', 'sheet_rope',
];
export const KNOWN_CRAFT_RECIPE_IDS: ReadonlySet<string> = new Set(CRAFT_RECIPE_IDS);

/** Lọc danh sách công thức: tìm kiếm + tab nhóm (dùng lại
 *  craftRecipeMatch đợt 4) rồi — nếu bật toggle — chỉ giữ hàng
 *  chế được (`r.ok`). Không đổi mảng gốc. */
export function filterCraftRecipes(
  rows: readonly CraftFilterRow[],
  q: string,
  cat: string,
  onlyOk: boolean,
): CraftFilterRow[] {
  return rows.filter((r) =>
    (!onlyOk || r.ok) && craftRecipeMatch(r, q, cat));
}

/** Xếp favorite lên đầu, giữ nguyên thứ tự gốc trong từng nhóm
 *  (stable): công thức đã ★ hiện trước, còn lại giữ đúng thứ tự
 *  trong modal. Không đổi mảng gốc. */
export function sortCraftRecipesFavFirst(
  rows: readonly CraftFilterRow[],
  favIds: readonly string[],
): CraftFilterRow[] {
  const fav = new Set(favIds);
  const starred = rows.filter((r) => fav.has(r.id));
  const rest = rows.filter((r) => !fav.has(r.id));
  return [...starred, ...rest];
}

/** Làm sạch danh sách favorite đọc từ save: chỉ mảng, chỉ chuỗi,
 *  chỉ id công thức đã biết, bỏ trùng (giữ thứ tự đầu tiên). Save
 *  cũ không có / sai kiểu → rỗng, không throw. */
export function sanitizeRecipeFavorites(raw: unknown, isKnown: (id: string) => boolean): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string' || !isKnown(v) || out.includes(v)) continue;
    out.push(v);
  }
  return out;
}

/** Bật/tắt ★ cho 1 công thức — trả mảng mới, không đổi mảng gốc. */
export function toggleRecipeFavorite(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

// --- Save fragment ---------------------------------------------------------
export interface CraftfilterSaveHost {
  favorites(): string[];
  setFavorites(ids: string[]): void;
  isKnownRecipe(id: string): boolean;
}

/** Fragment save `craftfilter` — key `favRecipes` (mảng id công thức
 *  đã ★). Field optional, không bump v5: save cũ không có thì không
 *  công thức nào ★; restore lọc id lạ. Đăng ký cuối cùng (sau
 *  invpolish) trong registerAllSaveFragments. */
export function registerCraftfilterSave(): void {
  registerSaveFragment({
    id: 'craftfilter', keys: ['favRecipes'], phase: 'main',
    save: (ctx: SaveCtx) => {
      const h = ctx.craftfilter!;
      return { favRecipes: sanitizeRecipeFavorites(h.favorites(), (id) => h.isKnownRecipe(id)) };
    },
    restore: (data, ctx) => {
      const h = ctx.craftfilter!;
      h.setFavorites(sanitizeRecipeFavorites(data.favRecipes, (id) => h.isKnownRecipe(id)));
    },
  });
}
