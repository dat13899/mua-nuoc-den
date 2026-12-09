// Quần áo & giáp chống cắn 3D (loop12-A3) — pure module, no DOM,
// no three.js, no Math.random, để node-check được như loot3d.ts /
// hidecraft3d.ts.
//
// VANILLA vs MỚI (Project Zomboid B41/B42 — ghi rõ từng món):
//  - Ý TƯỞNG theo vanilla: Zomboid có quần áo mặc theo slot
//    (đầu/thân/tay/chân) với kháng cắn/xước (bite/scratch defense)
//    theo vùng, giữ ấm (insulation) và chống ướt (water resistance);
//    mặc đồ dày thì ấm nhưng nặng — đúng luật đó.
//  - MỞ RỘNG CỦA ĐỢT NÀY (không phải vanilla): 3D trước đợt này
//    CHỈ có đồ thụ động trong túi (áo mưa chặn ướt 70%, áo da thô
//    giảm cắn 30% — xem hidecraft3d.ts); mặc lên model theo slot,
//    roll đỡ đòn theo vùng, độ bền từng món + vá (+35) đều là thiết
//    kế mới của đợt 12-A3. Số liệu dưới là cân bằng riêng cho 3D,
//    không lấy từ bảng vanilla (vanilla dùng % kháng theo từng món
//    lẻ, không có một con số chung để copy).
//
// Luật chơi (đợt 12-A3):
//  - 4 slot: head / torso / hands / feet. Mỗi slot mặc tối đa 1
//    món; mặc món mới thì món cũ về túi (không mất). Đồ mặc vẫn nằm
//    trong túi (như vũ khí đang cầm — state.equippedId), vẫn tính
//    cân nặng; vứt món đang mặc thì tự tháo ra.
//  - Roll đỡ đòn theo vùng (vết thương ở medical3d.ts roll
//    torso|armL|armR|legL|legR): torso → món Thân; tay → món Thân
//    (tay áo khoác che tay) nếu không có thì Găng tay; chân → Ủng.
//    Mũ bảo hiểm che đầu — medical3d không có vùng đầu nên mũ cho
//    1 roll phụ 15% với MỌI vùng (đại diện cho cú vả vào đầu/cổ bị
//    mũ chặn; ghi rõ là xấp xỉ, không phải vùng thật).
//  - Đỡ được thì KHÔNG mất máu / không vết thương / không Knox;
//    chỉ trừ độ bền món đã đỡ (cắn 20, rách 12, trầy 6). Độ bền về
//    0 thì món RÁCH HỎNG (mất khỏi túi + tháo khỏi slot).
//  - Vá: +35 độ bền (không quá max), tốn 1 Vải + 1 Chỉ; chỉ vá
//    được món đang mặc và chưa đầy độ bền.
//  - Giữ ấm: cộng dồn °C của đồ đang mặc vào nhiệt độ mục tiêu của
//    cơ thể (tickDeepSurvival — tham số warmBonusC). Chống ướt:
//    lấy MAX % chống ướt của đồ đang mặc, gộp với áo mưa trong túi
//    (70%) bằng max — mặc 2 lớp không cộng dồn (như bao da).
//  - Save: field optional `clothing` (không bump save v5 — save cũ
//    không có thì mặc trống); parse kẹp/chặn id lạ, slot sai, độ
//    bền ngoài [1, max].

import { registerSaveFragment, type SaveCtx } from './save3d';

export type ClothingSlot = 'head' | 'torso' | 'hands' | 'feet';

export const CLOTHING_SLOT_NAME: Record<ClothingSlot, string> = {
  head: 'Đầu',
  torso: 'Thân',
  hands: 'Tay',
  feet: 'Chân',
};

/** 4 slot theo đúng thứ tự hiển thị trong bảng đồ đang mặc (panel [K]). */
export const CLOTHING_SLOTS: ClothingSlot[] = ['head', 'torso', 'hands', 'feet'];

/** 1 hàng của bảng "Đồ đang mặc" trong panel nhân vật [K] (UI đợt 11). */
export interface WornPanelRow {
  slot: ClothingSlot;
  /** id món đang mặc, null = slot trống. */
  id: string | null;
  durability: number;
  durabilityMax: number;
  /** Vá chỉ hiện khi hao độ bền VÀ túi có đủ Vải + Chỉ. */
  canRepair: boolean;
}

/** Bảng đồ đang mặc: đủ 4 slot, slot trống có id null.
 *  canRepair theo đúng luật repairClothing: hao độ bền + đủ vật liệu. */
export function wornPanelRows(worn: ClothingWorn, hasCloth: boolean, hasThread: boolean): WornPanelRow[] {
  return CLOTHING_SLOTS.map((slot) => {
    const w = worn[slot];
    const def = w ? CLOTHING3D[w.id] : undefined;
    return {
      slot,
      id: w?.id ?? null,
      durability: w?.durability ?? 0,
      durabilityMax: def?.durabilityMax ?? 0,
      canRepair: !!w && !!def && w.durability < def.durabilityMax && hasCloth && hasThread,
    };
  });
}

export interface ClothingDef {
  id: string;
  slot: ClothingSlot;
  /** Xác suất đỡ trọn 1 vết thương ở vùng món này che (0..1). */
  block: number;
  /** °C cộng vào nhiệt độ mục tiêu khi đang mặc. */
  warmC: number;
  /** % tốc độ ướt bị chặn khi đang mặc (0..1). */
  wetBlock: number;
  /** Độ bền tối đa (mới). */
  durabilityMax: number;
  /** Tỉ lệ roll trong tủ quần áo (wardrobe); 0 = chỉ chế được. */
  lootRate: number;
}

/** 7 món đợt 12-A3 — số liệu cân bằng riêng cho 3D (xem header). */
export const CLOTHING3D: Record<string, ClothingDef> = {
  moto_helmet: { id: 'moto_helmet', slot: 'head', block: 0.15, warmC: 1, wetBlock: 0.1, durabilityMax: 100, lootRate: 0.12 },
  winter_beanie: { id: 'winter_beanie', slot: 'head', block: 0, warmC: 2, wetBlock: 0, durabilityMax: 60, lootRate: 0.15 },
  winter_jacket: { id: 'winter_jacket', slot: 'torso', block: 0.25, warmC: 4, wetBlock: 0.2, durabilityMax: 80, lootRate: 0.15 },
  leather_jacket: { id: 'leather_jacket', slot: 'torso', block: 0.35, warmC: 2, wetBlock: 0.3, durabilityMax: 100, lootRate: 0.12 },
  hide_armor: { id: 'hide_armor', slot: 'torso', block: 0.55, warmC: 2, wetBlock: 0.1, durabilityMax: 120, lootRate: 0 },
  work_gloves: { id: 'work_gloves', slot: 'hands', block: 0.2, warmC: 1, wetBlock: 0.1, durabilityMax: 60, lootRate: 0.1 },
  military_boots: { id: 'military_boots', slot: 'feet', block: 0.3, warmC: 1, wetBlock: 0.3, durabilityMax: 100, lootRate: 0.1 },
};

/** Độ bền trừ khi đỡ được 1 đòn, theo loại vết thương đã chặn. */
export const CLOTHING_BLOCK_WEAR: Record<'scratch' | 'laceration' | 'bite', number> = {
  scratch: 6,
  laceration: 12,
  bite: 20,
};

/** Vá: +35 độ bền, tốn 1 Vải + 1 Chỉ (xem repairClothingItem). */
export const CLOTHING_REPAIR_AMOUNT = 35;
export const CLOTHING_REPAIR_CLOTH = 1;
export const CLOTHING_REPAIR_THREAD = 1;

/** Mũ bảo hiểm: roll phụ với mọi vùng (medical3d không có vùng đầu). */
export const HELMET_FLAT_BLOCK = 0.15;

export interface WornClothingItem {
  id: string;
  durability: number;
}

export type ClothingWorn = Record<ClothingSlot, WornClothingItem | null>;

export function freshClothing(): ClothingWorn {
  return { head: null, torso: null, hands: null, feet: null };
}

export function clothingSlotOf(id: string): ClothingSlot | null {
  return CLOTHING3D[id]?.slot ?? null;
}

export function isClothingId(id: string): boolean {
  return id in CLOTHING3D;
}

/** Mặc món (phải có trong túi — caller kiểm countItem). Trả về id
 *  món cũ ở slot đó (null khi slot trống) để caller báo "thay". */
export function wearClothing(worn: ClothingWorn, id: string): string | null {
  const def = CLOTHING3D[id];
  if (!def) return null;
  const prev = worn[def.slot]?.id ?? null;
  worn[def.slot] = { id, durability: def.durabilityMax };
  return prev;
}

/** Tháo món ở slot. Trả về món vừa tháo (null khi slot trống). */
export function unwearClothing(worn: ClothingWorn, slot: ClothingSlot): WornClothingItem | null {
  const prev = worn[slot];
  worn[slot] = null;
  return prev;
}

/** °C giữ ấm cộng dồn của đồ đang mặc. */
export function clothingWarmBonusC(worn: ClothingWorn): number {
  let sum = 0;
  for (const slot of ['head', 'torso', 'hands', 'feet'] as const) {
    const w = worn[slot];
    if (w) sum += CLOTHING3D[w.id].warmC;
  }
  return sum;
}

/** % chống ướt của đồ đang mặc (lấy max, không cộng dồn). */
export function clothingWetBlock(worn: ClothingWorn): number {
  let best = 0;
  for (const slot of ['head', 'torso', 'hands', 'feet'] as const) {
    const w = worn[slot];
    if (w) best = Math.max(best, CLOTHING3D[w.id].wetBlock);
  }
  return best;
}

export interface ClothingBlockResult {
  blocked: boolean;
  /** Slot của món đã đỡ (null khi không đỡ được). */
  slot: ClothingSlot | null;
  itemId: string | null;
  /** Xác suất đỡ đã roll (0 khi không có món che vùng đó). */
  chance: number;
}

/** Roll đỡ 1 vết thương ở `part` (medical3d BodyPart3D) loại
 *  `type`. Torso → món Thân; tay → Thân (tay áo) rồi Găng tay;
 *  chân → Ủng; mũ bảo hiểm roll phụ 15% mọi vùng (xem header).
 *  `rng` bơm từ ngoài để node-check / autotest stub được. */
export function resolveClothingBlock(
  worn: ClothingWorn,
  part: 'torso' | 'armL' | 'armR' | 'legL' | 'legR',
  _type: 'scratch' | 'laceration' | 'bite',
  rng: () => number = Math.random,
): ClothingBlockResult {
  // Mũ bảo hiểm roll trước (mọi vùng, 15%).
  const helmet = worn.head;
  if (helmet && helmet.id === 'moto_helmet' && rng() < HELMET_FLAT_BLOCK) {
    return { blocked: true, slot: 'head', itemId: helmet.id, chance: HELMET_FLAT_BLOCK };
  }
  let slot: ClothingSlot | null = null;
  if (part === 'torso') slot = 'torso';
  else if (part === 'armL' || part === 'armR') slot = worn.torso ? 'torso' : 'hands';
  else slot = 'feet';
  const item = slot ? worn[slot] : null;
  if (!item) return { blocked: false, slot: null, itemId: null, chance: 0 };
  const chance = CLOTHING3D[item.id].block;
  if (chance <= 0) return { blocked: false, slot, itemId: item.id, chance };
  if (rng() < chance) return { blocked: true, slot, itemId: item.id, chance };
  return { blocked: false, slot, itemId: item.id, chance };
}

/** Trừ độ bền món ở slot sau khi đỡ được 1 đòn. Trả về 'ok' |
 *  'broke' (broke = độ bền về 0, món đã rách hỏng và bị tháo). */
export function damageClothingItem(
  worn: ClothingWorn,
  slot: ClothingSlot,
  type: 'scratch' | 'laceration' | 'bite',
): 'ok' | 'broke' {
  const item = worn[slot];
  if (!item) return 'ok';
  item.durability -= CLOTHING_BLOCK_WEAR[type];
  if (item.durability <= 0) {
    worn[slot] = null;
    return 'broke';
  }
  return 'ok';
}

/** Vá món đang mặc ở slot: +35 độ bền (kẹp max). Trả về độ bền mới,
 *  hoặc null khi slot trống / món đã đầy độ bền (không tốn đồ). */
export function repairClothingItem(worn: ClothingWorn, slot: ClothingSlot): number | null {
  const item = worn[slot];
  if (!item) return null;
  const max = CLOTHING3D[item.id].durabilityMax;
  if (item.durability >= max) return null;
  item.durability = Math.min(max, item.durability + CLOTHING_REPAIR_AMOUNT);
  return item.durability;
}

/** Serialise để save (field `clothing`, optional, không bump v5). */
export function serializeClothingSave(worn: ClothingWorn): Record<string, { id: string; durability: number }> {
  const out: Record<string, { id: string; durability: number }> = {};
  for (const slot of ['head', 'torso', 'hands', 'feet'] as const) {
    const w = worn[slot];
    if (w) out[slot] = { id: w.id, durability: w.durability };
  }
  return out;
}

/** Parse field `clothing` của save cũ/mới: id lạ, slot sai món,
 *  độ bền ngoài [1, max] đều bị chặn/bỏ (save cũ thiếu field thì
 *  mặc trống — không bump version). */
export function parseClothingSave(value: unknown): ClothingWorn {
  const out = freshClothing();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  for (const slot of ['head', 'torso', 'hands', 'feet'] as const) {
    const e = (value as Record<string, unknown>)[slot];
    if (!e || typeof e !== 'object' || Array.isArray(e)) continue;
    const { id, durability } = e as { id?: unknown; durability?: unknown };
    if (typeof id !== 'string' || !CLOTHING3D[id] || CLOTHING3D[id].slot !== slot) continue;
    if (typeof durability !== 'number' || !Number.isFinite(durability)) continue;
    out[slot] = {
      id,
      durability: Math.max(1, Math.min(CLOTHING3D[id].durabilityMax, Math.floor(durability))),
    };
  }
  return out;
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `clothing` (đồ đang mặc theo slot) sống ở đây, đăng ký ở
// boot trong main3d.ts (registerClothingSave) — thay cho payload
// inline trong saveGame + khối restore trong loadZone. Save cũ thiếu
// thì mặc trống; parse chặn id lạ / slot sai / độ bền ngoài [1, max].
export interface ClothingSaveHost {
  worn(): ClothingWorn;
  setWorn(w: ClothingWorn): void;
  /** Vẽ lại model nhân vật theo đồ đang mặc. */
  refreshClothing(): void;
}
export function registerClothingSave(): void {
  registerSaveFragment({
    id: 'clothing', keys: ['clothing'], phase: 'main',
    save: (ctx: SaveCtx) => ({ clothing: serializeClothingSave(ctx.clothing!.worn()) }),
    restore: (data, ctx) => {
      const h = ctx.clothing!;
      h.setWorn(parseClothingSave(data.clothing));
      h.refreshClothing();
    },
  });
}
