// Trao đổi đồ (barter) với NPC đồng hành — bản 3D (loop5-barter).
// Pure module, no DOM, no three.js, so node checks can bundle it
// directly (same pattern as forage3d.ts / cooking3d.ts).
//
// Số liệu theo Zomboid vanilla (B41/B42) + mirror 2D, ghi rõ chỗ
// nào khác:
// - Định giá (2D src/npcs.ts barterValue): xăng 30, kháng sinh 28,
//   đạn 9mm 24, đồ hộp 15, mì 12, băng 10, nước 10 — 2D định giá
//   theo món, KHÔNG phân biệt đạn/thuốc. 3D đổi thứ tự hạng mục
//   theo yêu cầu tính năng (đạn > thuốc > đồ ăn > phế liệu) vì
//   trong kinh tế hậu tận thế đạn là tiền tệ khan hiếm nhất: đạn
//   9mm 20/viên, đạn shotgun 30/viên, kháng sinh 16, giảm đau 12,
//   băng 9, đồ hộp 13, nước 10, phế liệu 4. Cộng thêm +2/kg cân
//   nặng (đồ nặng khó mang đi thì NPC trả cao hơn một chút).
//   Súng (lục 90, shotgun 120, katana 90) đắt nhất nhưng KHÔNG
//   nằm trong túi NPC thường — chỉ mở khóa ở trust cao, xem dưới.
// - Đổi ngang giá: chênh lệch |A-B| / max(A,B) <= 20% mới đổi
//   được (vanilla tinh thần: NPC không chịu thiệt quá nhiều;
//   2D không có luật chênh lệch nào — 3D mới, có chủ ý).
// - Tin cậy (trust 0-100, bắt đầu 20 khi chiêu mộ): mỗi lần đổi
//   thành công +5 (cap 100). Trust >= 60 mở khóa đồ hiếm trong
//   túi NPC (đạn shotgun thêm, kháng sinh thêm, sách kỹ năng 1
//   cuốn — thêm 1 lần duy nhất, không farm được vô hạn).
// - Ép giá: mỗi lần bấm "Trao đổi" khi chênh lệch > 20% tính 1
//   lần ép giá; đủ 3 lần thì trust -10 và NPC từ chối đổi tới
//   hết ngày game hôm sau (refusedUntilDay = ngày ép giá + 1;
//   ngày refusedUntilDay vẫn bị từ chối, ngày sau đó được đổi
//   lại). Đếm lại từ 0 sau mỗi lần bị từ chối.
// - Túi NPC theo nghề/tính cách (3 NPC 3D cố định trong
//   world3d.ts spawnForMap): Anh Minh cựu chiến binh (đạn +
//   đồ hộp), Chị Lan y tá Bạch Mai (thuốc + nước), Hùng thợ máy
//   Đống Đa (phế liệu + xăng + ván). Số lượng roll bằng rand
//   truyền vào để check xác định được (seeded) — game truyền
//   Math.random.
// - Lưu save: trust + refusedUntilDay + túi NPC lưu per-NPC
//   (index 0-2, khớp recruitedNpcs); save cũ không có thì mặc
//   định trust 20 + túi roll mới — không bump version (v5 giữ).

import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import type { AllyNPC3D } from './world3d';

export type NpcBarterRole = 'veteran' | 'medic' | 'mechanic';

export interface BarterStack {
  id: string;
  qty: number;
}

export interface NpcBarterState {
  trust: number;
  refusedUntilDay: number;
  unfairAttempts: number;
  rareGiven: boolean;
  stock: BarterStack[];
}

export const BARTER3D = {
  /** Chênh lệch tối đa cho phép giữa 2 bên (tỉ lệ trên phía lớn hơn). */
  fairTolerance: 0.2,
  /** Trust khởi điểm của NPC vừa chiêu mộ. */
  startTrust: 20,
  /** Trust tăng mỗi lần đổi thành công. */
  trustGainPerTrade: 5,
  trustMax: 100,
  /** Trust mở khóa đồ hiếm trong túi NPC. */
  rareUnlockTrust: 60,
  /** Số lần ép giá liên tiếp trước khi NPC từ chối. */
  unfairAttemptsToRefuse: 3,
  /** Trust trừ khi NPC từ chối vì bị ép giá. */
  trustLossOnRefuse: 10,
  /** Số ngày game NPC từ chối (tính từ ngày ép giá). */
  refuseDays: 1,
  /** Tầm [E] mở barter — khớp tầm chiêu mộ NPC trong main3d.ts. */
  interactReach: 4.5,
} as const;

/** Giá trị 1 đơn vị món, theo hạng: đạn > thuốc > đồ ăn > phế liệu.
 *  `kind`/`weight` lấy từ ITEMS của main3d.ts (truyền vào, module
 *  này không import main3d để tránh kéo DOM/three vào check). */
export function barterUnitValue(id: string, kind: string, weight: number): number {
  const table: Record<string, number> = {
    // Đạn — đắt nhất (tiền tệ khan hiếm nhất).
    ammo9: 20,
    shells: 30,
    // Thuốc.
    antibiotic: 16,
    painkillers: 12,
    vitamins: 12,
    bandage: 9,
    lemongrass: 6,
    // Đồ ăn / nước.
    cooked_food: 15,
    canned_food: 13,
    rice: 12,
    soup: 12,
    stew: 14,
    noodles: 10,
    fish: 9,
    raw_meat: 8,
    cabbage: 8,
    carrot: 7,
    potato: 7,
    tomato: 7,
    berries: 6,
    mushroom: 6,
    herbs: 5,
    water_bottle: 10,
    coffee: 8,
    beer: 8,
    // Nhiên liệu / vật liệu đắt.
    fuel: 25,
    molotov: 22,
    skill_book: 20,
    // loop7-seasonal: đồ Tết + áo mưa — bánh chưng là món ăn Tết
    // no lâu (12, ngang gạo), mứt Tết là đồ ăn nhẹ (8), lì xì
    // đổi được như hàng Tết (10), áo mưa là đồ dùng mùa mưa (14).
    banh_chung: 12,
    mut_tet: 8,
    li_xi: 10,
    raincoat: 14,
    // Vũ khí (chỉ xuất hiện qua đồ hiếm / đồ người chơi đưa).
    pistol: 90,
    shotgun: 120,
    katana: 90,
    axe: 40,
    spear: 35,
    hammer: 25,
    crowbar: 25,
    saw: 20,
    wrench: 18,
    screwdriver: 15,
    bat: 20,
    torch: 12,
    // Vật liệu rẻ.
    scrap: 4,
    plank: 6,
    cloth: 5,
    nails: 3,
    rope: 6,
    tape: 5,
    thread: 4,
    stone: 2,
    branch: 2,
    feather: 2,
    rabbit_pelt: 5,
    seed_cabbage: 3,
    seed_carrot: 3,
    seed_potato: 3,
    seed_tomato: 3,
    worm: 2,
    lighter: 8,
    flashlight: 10,
    radio: 15,
    battery: 6,
  };
  const base = table[id];
  if (base !== undefined) return base + Math.round(weight * 2);
  // Món lạ chưa có trong bảng: theo hạng + cân nặng.
  if (kind === 'ammo') return 20 + Math.round(weight * 2);
  if (kind === 'med') return 16 + Math.round(weight * 2);
  if (kind === 'food' || kind === 'water') return 10 + Math.round(weight * 2);
  if (kind === 'weapon') return 25 + Math.round(weight * 2);
  if (kind === 'throwable') return 20 + Math.round(weight * 2);
  if (kind === 'book') return 15 + Math.round(weight * 2);
  return 4 + Math.round(weight * 2);
}

export function barterStackValue(stacks: BarterStack[], valueOf: (id: string) => number): number {
  let total = 0;
  for (const s of stacks) total += valueOf(s.id) * Math.max(0, s.qty);
  return total;
}

export interface BarterVerdict {
  ok: boolean;
  playerValue: number;
  npcValue: number;
  /** |A-B| / max(A,B), 0 khi cả 2 bên đều 0 (nhưng ok=false). */
  diffRatio: number;
  reason: string;
}

/** Chênh lệch trong ±20% (tính trên phía lớn hơn) thì đổi được;
 *  cả 2 bên đều phải có ít nhất 1 món. */
export function barterVerdict(
  playerOffer: BarterStack[],
  npcOffer: BarterStack[],
  valueOf: (id: string) => number,
): BarterVerdict {
  const playerValue = barterStackValue(playerOffer, valueOf);
  const npcValue = barterStackValue(npcOffer, valueOf);
  if (playerValue <= 0 || npcValue <= 0) {
    return { ok: false, playerValue, npcValue, diffRatio: 1, reason: 'empty' };
  }
  const diffRatio = Math.abs(playerValue - npcValue) / Math.max(playerValue, npcValue);
  if (diffRatio > BARTER3D.fairTolerance) {
    return { ok: false, playerValue, npcValue, diffRatio, reason: 'unfair' };
  }
  return { ok: true, playerValue, npcValue, diffRatio, reason: 'fair' };
}

/** NPC có đang từ chối đổi không (ngày hiện tại <= ngày hết từ chối). */
export function isNpcRefusing(state: NpcBarterState, day: number): boolean {
  return day <= state.refusedUntilDay;
}

/** Ghi 1 lần ép giá (bấm Trao đổi khi chênh > 20%). Đủ 3 lần:
 *  trust -10, từ chối tới hết ngày mai, đếm lại từ 0. Trả về
 *  true nếu lần này vừa chạm ngưỡng từ chối. */
export function noteUnfairAttempt(state: NpcBarterState, day: number): boolean {
  state.unfairAttempts += 1;
  if (state.unfairAttempts < BARTER3D.unfairAttemptsToRefuse) return false;
  state.unfairAttempts = 0;
  state.trust = Math.max(0, state.trust - BARTER3D.trustLossOnRefuse);
  state.refusedUntilDay = day + BARTER3D.refuseDays;
  return true;
}

function rollQty(rand: () => number, min: number, max: number): number {
  return min + Math.floor(rand() * (max - min + 1));
}

/** Túi NPC theo nghề — roll số lượng, dùng rand truyền vào. */
export function rollNpcStock3D(role: NpcBarterRole, rand: () => number): BarterStack[] {
  if (role === 'veteran') {
    return [
      { id: 'ammo9', qty: rollQty(rand, 6, 12) },
      { id: 'shells', qty: rollQty(rand, 2, 4) },
      { id: 'canned_food', qty: rollQty(rand, 1, 3) },
      { id: 'bandage', qty: rollQty(rand, 1, 2) },
      { id: 'scrap', qty: rollQty(rand, 2, 4) },
    ];
  }
  if (role === 'medic') {
    return [
      { id: 'antibiotic', qty: rollQty(rand, 1, 2) },
      { id: 'bandage', qty: rollQty(rand, 2, 4) },
      { id: 'painkillers', qty: rollQty(rand, 1, 2) },
      { id: 'water_bottle', qty: rollQty(rand, 1, 3) },
      { id: 'canned_food', qty: rollQty(rand, 1, 2) },
    ];
  }
  // mechanic
  return [
    { id: 'scrap', qty: rollQty(rand, 4, 6) },
    { id: 'fuel', qty: 1 },
    { id: 'plank', qty: rollQty(rand, 1, 3) },
    { id: 'nails', qty: rollQty(rand, 2, 4) },
    { id: 'canned_food', qty: rollQty(rand, 1, 2) },
  ];
}

/** Đồ hiếm mở khóa 1 lần khi trust >= 60. Trả về true nếu vừa mở khóa. */
export function maybeUnlockRare3D(state: NpcBarterState, role: NpcBarterRole, rand: () => number): boolean {
  if (state.rareGiven || state.trust < BARTER3D.rareUnlockTrust) return false;
  state.rareGiven = true;
  const add = (id: string, qty: number): void => {
    const ex = state.stock.find((s) => s.id === id);
    if (ex) ex.qty += qty;
    else state.stock.push({ id, qty });
  };
  if (role === 'veteran') {
    add('shells', rollQty(rand, 4, 6));
    add('antibiotic', 1);
  } else if (role === 'medic') {
    add('antibiotic', 1);
    add('vitamins', rollQty(rand, 1, 2));
  } else {
    add('fuel', 1);
    add('tape', rollQty(rand, 1, 2));
  }
  add('skill_book', 1);
  return true;
}

export function freshNpcBarter3D(role: NpcBarterRole, rand: () => number): NpcBarterState {
  return {
    trust: BARTER3D.startTrust,
    refusedUntilDay: 0,
    unfairAttempts: 0,
    rareGiven: false,
    stock: rollNpcStock3D(role, rand),
  };
}

/** Nghề barter của NPC 3D theo thứ tự spawn trong world3d.ts:
 *  0 Anh Minh (Cựu chiến binh), 1 Chị Lan (Y tá Bạch Mai),
 *  2 Hùng (Thợ máy Đống Đa). */
export function npcBarterRoleForIndex(index: number): NpcBarterRole {
  return index === 1 ? 'medic' : index === 2 ? 'mechanic' : 'veteran';
}

function takeFrom(stacks: BarterStack[], id: string, qty: number): boolean {
  const st = stacks.find((s) => s.id === id);
  if (!st || st.qty < qty) return false;
  st.qty -= qty;
  if (st.qty <= 0) stacks.splice(stacks.indexOf(st), 1);
  return true;
}

function giveTo(stacks: BarterStack[], id: string, qty: number): void {
  const ex = stacks.find((s) => s.id === id);
  if (ex) ex.qty += qty;
  else stacks.push({ id, qty });
}

export interface BarterTradeResult {
  ok: boolean;
  reason: string;
}

/** Thực hiện 1 lần trao đổi (đã kiểm tra fair ở ngoài bằng
 *  barterVerdict): trừ đồ 2 bên, cộng đồ đổi được vào túi đối
 *  phương, trust +5. Không đụng tới cân nặng túi người chơi —
 *  main3d kiểm tra trước khi gọi (vì module này không biết
 *  maxWeight). Trả về ok=false + reason khi thiếu đồ / đang bị
 *  từ chối / chênh giá (và ghi luôn 1 lần ép giá nếu chênh). */
export function executeBarter3D(
  playerInv: BarterStack[],
  npc: NpcBarterState,
  playerOffer: BarterStack[],
  npcOffer: BarterStack[],
  day: number,
  valueOf: (id: string) => number,
): BarterTradeResult {
  if (isNpcRefusing(npc, day)) return { ok: false, reason: 'refused' };
  const verdict = barterVerdict(playerOffer, npcOffer, valueOf);
  if (!verdict.ok) {
    if (verdict.reason === 'unfair') noteUnfairAttempt(npc, day);
    return { ok: false, reason: verdict.reason };
  }
  for (const o of playerOffer) {
    const st = playerInv.find((s) => s.id === o.id);
    if (!st || st.qty < o.qty) return { ok: false, reason: 'missing-player-item' };
  }
  for (const o of npcOffer) {
    const st = npc.stock.find((s) => s.id === o.id);
    if (!st || st.qty < o.qty) return { ok: false, reason: 'missing-npc-item' };
  }
  for (const o of playerOffer) {
    takeFrom(playerInv, o.id, o.qty);
    giveTo(npc.stock, o.id, o.qty);
  }
  for (const o of npcOffer) {
    takeFrom(npc.stock, o.id, o.qty);
    giveTo(playerInv, o.id, o.qty);
  }
  npc.trust = Math.min(BARTER3D.trustMax, npc.trust + BARTER3D.trustGainPerTrade);
  return { ok: true, reason: 'fair' };
}

// --- Save / Load -----------------------------------------------------------

export interface NpcBarterSave {
  trust: number;
  refusedUntilDay: number;
  unfairAttempts: number;
  rareGiven: boolean;
  stock: BarterStack[];
}

export function serializeNpcBarter3D(states: NpcBarterState[]): NpcBarterSave[] {
  return states.map((s) => ({
    trust: s.trust,
    refusedUntilDay: s.refusedUntilDay,
    unfairAttempts: s.unfairAttempts,
    rareGiven: s.rareGiven,
    stock: s.stock.map((st) => ({ id: st.id, qty: st.qty })),
  }));
}

const KNOWN_BARTER_IDS = new Set([
  'ammo9', 'shells', 'antibiotic', 'painkillers', 'vitamins', 'bandage',
  'lemongrass', 'cooked_food', 'canned_food', 'rice', 'soup', 'stew',
  'noodles', 'fish', 'raw_meat', 'cabbage', 'carrot', 'potato', 'tomato',
  'berries', 'mushroom', 'herbs', 'water_bottle', 'coffee', 'beer',
  'fuel', 'molotov', 'skill_book', 'pistol', 'shotgun', 'katana', 'axe',
  'spear', 'hammer', 'crowbar', 'saw', 'wrench', 'screwdriver', 'bat',
  'torch', 'scrap', 'plank', 'cloth', 'nails', 'rope', 'tape', 'thread',
  'stone', 'branch', 'feather', 'rabbit_pelt', 'seed_cabbage', 'seed_carrot',
  'seed_potato', 'seed_tomato', 'worm', 'lighter', 'flashlight', 'radio',
  'battery',
]);

/** Khôi phục từ save; mục nào thiếu/hỏng thì roll túi mới + trust
 *  mặc định (save cũ không có field này vẫn chơi được). `count`
 *  là số NPC hiện tại (3) — save cũ có ít hơn thì bù mới. */
export function deserializeNpcBarter3D(raw: unknown, count: number, rand: () => number): NpcBarterState[] {
  const out: NpcBarterState[] = [];
  const arr = Array.isArray(raw) ? raw : [];
  for (let i = 0; i < count; i++) {
    const role = npcBarterRoleForIndex(i);
    const e = arr[i] as Partial<NpcBarterSave> | undefined;
    const stock = Array.isArray(e?.stock)
      ? (e.stock as Partial<BarterStack>[]).filter(
          (s): s is BarterStack =>
            !!s && typeof s.id === 'string' && KNOWN_BARTER_IDS.has(s.id) &&
            typeof s.qty === 'number' && s.qty > 0,
        ).map((s) => ({ id: s.id, qty: Math.floor(s.qty) }))
      : null;
    out.push({
      trust: typeof e?.trust === 'number' ? Math.max(0, Math.min(BARTER3D.trustMax, Math.floor(e.trust))) : BARTER3D.startTrust,
      refusedUntilDay: typeof e?.refusedUntilDay === 'number' && e.refusedUntilDay > 0 ? Math.floor(e.refusedUntilDay) : 0,
      unfairAttempts: typeof e?.unfairAttempts === 'number' ? Math.max(0, Math.min(2, Math.floor(e.unfairAttempts))) : 0,
      rareGiven: e?.rareGiven === true,
      stock: stock && stock.length > 0 ? stock : rollNpcStock3D(role, rand),
    });
  }
  return out;
}

// --- NPC [E] entry (S6b) ------------------------------------------------------
// S6b: entry 'npc' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerNpcInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryNpcInteract() cũ ở main3d.ts.
// Logic giữ nguyên từng nhánh: chưa chiêu mộ thì chiêu mộ, đã
// chiêu mộ mà đang giận (ép giá) thì toast từ chối, còn lại mở
// modal trao đổi. Mọi thứ main3d sở hữu (NPC trong quận, trạng
// thái barter, modal) đi qua NpcInteractHost gắn trên
// InteractCtx — module này vẫn thuần, không import main3d,
// không chạm DOM/THREE.

/** Những gì logic NPC cần từ thế giới game — main3d bind 1 lần ở
 *  boot (npcHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryNpcInteract3D mà không cần browser. */
export interface NpcInteractHost {
  /** NPC đồng hành đầu tiên trong tầm BARTER3D.interactReach
   *  (theo thứ tự spawn, như find cũ), kèm index trong danh sách. */
  npcInReach(x: number, z: number): { npc: AllyNPC3D; index: number } | null;
  /** Trạng thái barter của NPC thứ index (undefined nếu chưa có). */
  barterState(index: number): NpcBarterState | undefined;
  /** Mở modal trao đổi với NPC thứ index (openBarterModal ở main3d). */
  openBarter(index: number): void;
  chime(): void;
  toast(msg: string): void;
  syncHud(): void;
}

/** Hành động [E] của NPC — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi đã chiêu mộ / báo
 *  từ chối / mở modal barter; false khi không có NPC ở đây. */
export function tryNpcInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.npc;
  if (!host) return false;
  const found = host.npcInReach(ctx.px, ctx.pz);
  if (!found) return false;
  const { npc: n, index: ni } = found;
  if (!n.recruited) {
    n.recruited = true;
    host.chime();
    host.toast(`🤝 Đã chiêu mộ ${n.name}!`);
    host.syncHud();
    return true;
  }
  const bs = host.barterState(ni);
  if (bs && isNpcRefusing(bs, ctx.day)) {
    host.toast(`😤 ${n.name} vẫn giận vụ ép giá hôm trước — quay lại ngày ${bs.refusedUntilDay + 1} nhé.`);
    return true;
  }
  host.openBarter(ni);
  return true;
}

/** Đăng ký entry 'npc' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 10, radius BARTER3D.interactReach, group 'companion'
 *  — giữ nguyên thứ tự thật (sau trader/radioquest/escape, trước
 *  dog 15). */
export function registerNpcInteracts(): void {
  registerInteract({
    id: 'npc', priority: 10, group: 'companion', radius: BARTER3D.interactReach,
    find: (ctx) => {
      const host = ctx.npc;
      if (!host) return null;
      const found = host.npcInReach(ctx.px, ctx.pz);
      if (!found) return null;
      return { id: `npc:${found.index}`, dist: Math.hypot(found.npc.x - ctx.px, found.npc.z - ctx.pz), data: found };
    },
    prompt: (_t, ctx) => {
      const host = ctx.npc;
      if (!host) return null;
      const found = host.npcInReach(ctx.px, ctx.pz);
      if (!found) return null;
      const { npc: n, index: ni } = found;
      const bs = host.barterState(ni);
      return n.recruited
        ? (bs && isNpcRefusing(bs, ctx.day)
          ? `😤 ${n.name} đang từ chối đổi đồ (ép giá) — quay lại ngày ${bs.refusedUntilDay + 1}`
          : `🤝 [E] Trao đổi với ${n.name}${bs ? ` (Tin cậy ${bs.trust})` : ''}`)
        : `🤝 [E] Chiêu mộ ${n.name}`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryNpcInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `npcBarter` (trust + túi NPC) sống ở đây, đăng ký ở boot
// trong main3d.ts (registerNpcBarterSave) — thay cho payload inline
// trong saveGame + khối restore trong loadZone. Save cũ không có thì
// giữ bản roll mới (loadZone roll trước khi restore chạy).
export interface NpcBarterSaveHost {
  states(): NpcBarterState[];
  setStates(s: NpcBarterState[]): void;
  npcCount(): number;
}
export function registerNpcBarterSave(): void {
  registerSaveFragment({
    id: 'npcBarter', keys: ['npcBarter'], phase: 'main',
    save: (ctx: SaveCtx) => ({ npcBarter: serializeNpcBarter3D(ctx.npcBarter!.states()) }),
    restore: (data, ctx) => {
      const h = ctx.npcBarter!;
      if (data.npcBarter !== undefined) h.setStates(deserializeNpcBarter3D(data.npcBarter, h.npcCount(), Math.random));
    },
  });
}
