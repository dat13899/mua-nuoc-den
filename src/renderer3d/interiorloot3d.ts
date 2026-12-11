// 3D loot đồ nhỏ trong nhà (đợt 23 — interiorloot).
//
// Đồ nhỏ (interiorprops3d.ts: sách / bát đĩa / đèn bàn / chậu cây /
// cốc) bày trên mặt đồ kê đã có từ đợt 16 nhưng CHỈ trang trí —
// nhìn được mà không lấy được. Sau loot POI (đợt 20) + loot cốp xe
// (đợt 22), đây là khoảng trống "nhìn được mà không lấy được" rõ
// nhất trong nhà. Việc này nối đồ nhỏ vào luật loot: entry [E] mới
// tìm đồ nhỏ gần nhất theo khoảng cách (cả nhà gộp 1 mesh
// 'interior-props' nên không click từng món được — theo mẫu
// trunkloot) + lấy thẳng vào túi (1 món/đồ, không modal, như xẻ
// thịt/hái lượm) + rebuild lại mesh của riêng nhà đó (plan trừ món
// đã lấy) + save món đã lấy theo nhà (fragment 'lootedProps' riêng,
// key tag zone như lootedContainers).
//
// Bảng kind→item — CHỈ dùng id thật trong catalog 3D (main3d.ts
// ITEMS), không bịa item mới:
//   books  -> sách kỹ năng (roll 60% sách theo kỹ năng / 40% sách
//             thường — cùng tỉ lệ nhánh sách của tủ kệ trong
//             rollContainerLoot 'shelf').
//   plant  -> 'seed_herbs' (hạt giống thảo mộc — chậu cây trong nhà
//             lấy hạt đem gieo, như hạt trong tủ).
//   mug    -> 'coffee' (cốc cà-phê còn dở trên bàn — món uống duy
//             nhất trong catalog hợp với cái cốc).
//   dishes -> roll 50/50 'bowl' / 'plate' (đợt 26 thêm mới vào
//             catalog 3D — bát/đĩa là đồ gia dụng thường).
//   lamp   -> 'bulb' (đợt 26 port 1 dòng từ catalog 2D cũ
//             items.ts:346, GĐ14 electrical — khác 'headlight_bulb'
//             phụ tùng xe và 'flashlight' đèn pin cầm tay).
// 5/5 loại loot được (đợt 26 lấp nốt 40% roll loại dishes/lamp) —
// nhà trung bình ~5-7 món loot được trong tối đa 12 đồ.
import { mulberry32 } from '../iso';
import { registerInteract, type InteractCtx } from './interact3d';
import { rollSkillBookId } from './skillbooks3d';
import { hashString32 } from './trunkloot3d';
import type { InteriorPropKind } from './interiorprops3d';

/** Priority [E] của đồ nhỏ: 47 — TRONG band container/thùng/cửa
 *  (40–50: container 40, supply-crate 45, interiorprop 47, door
 *  50; 46/47/48/49 đều trống). Band phải liền nhau trong bảng
 *  priority (resolveInteract gom các entry tieBreak liên tiếp —
 *  fuel-pump 51 đứng ngay sau band sẽ đóng band lại, nên 52 cũ
 *  không bao giờ vào band được dù có tieBreak). Đợt 24 đưa đồ nhỏ
 *  vào band với luật "gần nhất thắng" (pickBandWinner): tủ/cửa
 *  vẫn thắng khi gần hơn, đồ nhỏ thắng khi gần hơn — xem
 *  interact3d.ts. */
export const INTERIOR_PROP_LOOT_PRIORITY = 47;
/** Tầm lấy đồ nhỏ (m, tính từ tâm đồ — đồ nằm trên mặt đồ kê, người
 *  chơi đứng sát mép đồ kê là trong tầm; tủ là 2,8m). */
export const INTERIOR_PROP_LOOT_REACH_M = 2.5;

/** Các loại đồ nhỏ loot được (có item thật trong catalog). Đợt 26:
 *  5/5 loại (dishes/lamp vào sau khi catalog có bowl/plate/bulb). */
export const INTERIOR_PROP_LOOTABLE_KINDS: InteriorPropKind[] = ['books', 'plant', 'mug', 'dishes', 'lamp'];
/** Các loại đồ nhỏ CHỈ trang trí (không có item phù hợp trong
 *  catalog). Đợt 26: rỗng — 5/5 loại đã loot được; giữ hằng để code
 *  cũ/check cũ còn tham chiếu không vỡ. */
export const INTERIOR_PROP_DECOR_ONLY_KINDS: InteriorPropKind[] = [];

export function isLootablePropKind(kind: InteriorPropKind): boolean {
  return (INTERIOR_PROP_LOOTABLE_KINDS as InteriorPropKind[]).includes(kind);
}

/** Key đồ đã lấy: zone + nhà + tầng + chỉ số đồ trong plan (plan
 *  deterministic theo seed nên cùng nhà + cùng tầng thì cùng chỉ số
 *  mọi lần load — như key tủ `${zone}:${bIdx}:${fIdx}`). */
export function interiorPropKey(zone: string, bIdx: number, floor: number, propIdx: number): string {
  return `${zone}:prop:${bIdx}:${floor}:${propIdx}`;
}

/** RNG gieo theo key đồ — mulberry32 từ hash key (như
 *  trunkRngForKey): cùng đồ thì cùng dãy roll, đồ khác thì dãy
 *  khác — sách trên cùng 1 chồng luôn là cùng 1 quyển, không cần
 *  lưu roll vào save. */
export function propRngForKey(key: string): () => number {
  return mulberry32(hashString32(key));
}

/** Item của 1 đồ nhỏ. `rnd` gieo theo key đồ nên kết quả
 *  deterministic theo đồ, không phụ thuộc thứ tự lấy. Đợt 26: 5/5
 *  loại đều có item (không còn loại nào trả null). */
export function propItemId(kind: InteriorPropKind, rnd: () => number): string | null {
  switch (kind) {
    case 'books':
      // Cùng tỉ lệ nhánh sách của tủ kệ (loot3d 'shelf'): 60% sách
      // theo kỹ năng, 40% sách thường.
      return rnd() < 0.6 ? rollSkillBookId(rnd) : 'skill_book';
    case 'plant':
      return 'seed_herbs';
    case 'mug':
      return 'coffee';
    case 'dishes':
      // Đợt 26: bát/đĩa 50/50 (cùng 1 chồng bát đĩa trên bàn).
      return rnd() < 0.5 ? 'bowl' : 'plate';
    case 'lamp':
      // Đợt 26: bóng đèn gia dụng (port từ catalog 2D cũ).
      return 'bulb';
  }
}

/** Nhãn prompt [E] theo loại đồ (hiện tên món sẽ lấy, không hiện
 *  tên loại nội bộ). */
export function propPromptLabel(kind: InteriorPropKind): string | null {
  switch (kind) {
    case 'books':
      return '📖 [E] Lấy sách';
    case 'plant':
      return '🌱 [E] Lấy hạt giống';
    case 'mug':
      return '☕ [E] Lấy cốc cà-phê';
    case 'dishes':
      return '🍽️ [E] Lấy bát đĩa';
    case 'lamp':
      return '💡 [E] Lấy bóng đèn';
  }
}

/** 1 đồ nhỏ trong tầm [E] (host ở main3d tìm từ interior đang
 *  active — vị trí lấy từ part đầu tiên của đồ, mọi part cùng tâm
 *  x/z). */
export interface NearestInteriorProp {
  bIdx: number;
  floor: number;
  /** Chỉ số đồ trong plan của nhà+tầng (ổn định qua các lần load). */
  propIdx: number;
  kind: InteriorPropKind;
  x: number;
  z: number;
  /** Khoảng cách thật (m) từ người chơi. */
  d: number;
}

/** Những gì logic đồ nhỏ cần từ thế giới game — main3d bind 1 lần
 *  ở boot (propHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryInteriorPropInteract3D mà không cần browser. */
export interface InteriorPropInteractHost {
  /** Đồ nhỏ loot được gần nhất trong tầm (findNearestInteriorProp
   *  ở main3d), null nếu không có (ngoài nhà, không đồ trong tầm,
   *  hoặc đồ trong tầm đều đã lấy / chỉ trang trí). */
  nearestProp(): NearestInteriorProp | null;
  /** Key save của đồ (interiorPropKey: zone + nhà + tầng + chỉ số). */
  propKey(bIdx: number, floor: number, propIdx: number): string;
  /** Đồ đã lấy chưa (đọc từ interiorMgr.lootedProps). */
  isPropLooted(key: string): boolean;
  /** Lấy đồ: cho item vào túi (addItem — túi đầy thì trả null, đồ
   *  ở nguyên chỗ), đánh dấu đã lấy + rebuild mesh nhà đó + toast.
   *  Trả { itemId } khi lấy được, null khi không lấy được. */
  takeProp(prop: NearestInteriorProp): { itemId: string } | null;
}

/** Hành động [E] của đồ nhỏ — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã lấy được đồ; false
 *  khi không có đồ ở đây / túi đầy / đồ đã lấy. */
export function tryInteriorPropInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.prop;
  if (!host) return false;
  const prop = host.nearestProp();
  if (!prop) return false;
  return host.takeProp(prop) !== null;
}

/** Đăng ký entry 'interiorprop' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts, ngay sau registerSupplyCrateInteracts). Priority
 *  47, radius 2.5, group 'container' (cùng họ loot trong nhà với
 *  tủ), tieBreak 'nearest' — TRONG band container/door
 *  (pickBandWinner so đồ nhỏ với tủ/cửa/thùng bằng khoảng cách
 *  thật; đợt 24). */
export function registerInteriorPropInteracts(): void {
  registerInteract({
    id: 'interiorprop', priority: INTERIOR_PROP_LOOT_PRIORITY, group: 'container', radius: INTERIOR_PROP_LOOT_REACH_M, tieBreak: 'nearest',
    find: (ctx) => {
      const p = ctx.prop?.nearestProp();
      if (!p) return null;
      return { id: `interiorprop:${p.bIdx}:${p.floor}:${p.propIdx}`, dist: p.d, data: p };
    },
    prompt: (_t, ctx) => {
      const p = ctx.prop?.nearestProp();
      if (!p) return null;
      return propPromptLabel(p.kind);
    },
    canAct: () => true,
    act: (_t, ctx) => { tryInteriorPropInteract3D(ctx); },
  });
}
