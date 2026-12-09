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

// - Danh tiếng (reputation, đợt 2 vòng lặp): `trust` (0-100) CHÍNH
//   là điểm danh tiếng với NPC đó — không thêm field điểm riêng,
//   save cũ giữ nguyên (field `npcBarter` đã lưu trust). Bậc theo
//   trust: <10 Thù địch (NPC từ chối đổi đồ — chỉ làm nhiệm vụ
//   radio mới lấy lại lòng tin), 10-39 Xa lạ, 40-59 Quen,
//   60-79 Tin cậy, 80+ Thân thiết. Giá barter theo bậc: khi trả
//   THIẾU, dung sai chênh lệch nới từ 20% lên 25% / 30% / 35%
//   (NPC chịu thiệt vì tin bạn); trả thừa vẫn 20% như cũ. Đổi hào
//   hạn -5 cho mọi NPC (tiếng tốt/xấu lan xa); NPC Thân thiết
//   thì nhiệm vụ được thêm quà cảm ơn + xả đạn cứu khi người chơi
//   bị ≥3 zombie vây trong 10m (cooldown 1 giờ game, lưu save
//   ở key `repRescueAt` trong fragment npcBarter).

/** Hằng số danh tiếng (đợt 2). */
export const REP3D = {
  /** Trust để đạt bậc Thân thiết (mở cứu viện + quà nhiệm vụ). */
  closeTrust: 80,
  /** Trust để đạt bậc Tin cậy. */
  trustedTrust: 60,
  /** Trust để đạt bậc Quen. */
  acquaintanceTrust: 40,
  /** Dưới ngưỡng này là Thù địch (NPC từ chối đổi đồ). */
  hostileTrust: 10,
  /** Trust + khi hoàn thành 1 nhiệm vụ radio (mọi NPC). */
  questGain: 5,
  /** Trust - khi 1 nhiệm vụ radio quá hạn (mọi NPC). */
  questLoss: 5,
  /** Đưa hơn giá trị nhận bao nhiêu thì tính là hào phóng. */
  generousOverpayRatio: 0.1,
  /** Trust + thêm khi đổi hào phóng. */
  generousBonus: 3,
  /** Cứu viện: cần ít nhất từng này zombie trong bán kính. */
  rescueMinZombies: 3,
  /** Cứu viện: bán kính tính zombie vây quanh người chơi (m). */
  rescueRadius: 10,
  /** Cứu viện: cooldown giữa 2 lần xả đạn cứu (phút game). */
  rescueCooldownMin: 60,
  /** Cứu viện: sát thương 1 phát (bằng phát bắn thường của NPC). */
  rescueDamage: 32,
} as const;

export type RepTierId = 'hostile' | 'stranger' | 'acquaintance' | 'trusted' | 'close';

export interface RepTier {
  id: RepTierId;
  label: string;
  /** Hệ số nhân giá trị đồ NPC khi tính ngang giá (cao = rẻ hơn). */
  priceFactor: number;
  /** Gợi ý ngắn cho người chơi (hiện trong modal trao đổi). */
  hint: string;
}

export const REP_TIERS: RepTier[] = [
  { id: 'hostile', label: 'Thù địch', priceFactor: 1, hint: 'NPC từ chối đổi đồ — làm nhiệm vụ radio để lấy lại lòng tin.' },
  { id: 'stranger', label: 'Xa lạ', priceFactor: 1, hint: 'Đổi công bằng để tăng tin cậy.' },
  { id: 'acquaintance', label: 'Quen', priceFactor: 1.05, hint: 'Đồ NPC rẻ hơn 5% — lên Tin cậy (60) để được 10%.' },
  { id: 'trusted', label: 'Tin cậy', priceFactor: 1.1, hint: 'Đồ NPC rẻ hơn 10% — lên Thân thiết (80) để được 15% + NPC xả đạn cứu khi bị vây.' },
  { id: 'close', label: 'Thân thiết', priceFactor: 1.15, hint: 'Đồ NPC rẻ hơn 15% — NPC xả đạn cứu bạn khi bị zombie vây, nhiệm vụ có thêm quà cảm ơn.' },
];

/** Bậc danh tiếng theo trust (0-100). */
export function repTierForTrust(trust: number): RepTier {
  const t = Math.max(0, Math.min(100, Math.floor(trust)));
  if (t < REP3D.hostileTrust) return REP_TIERS[0]!;
  if (t < REP3D.acquaintanceTrust) return REP_TIERS[1]!;
  if (t < REP3D.trustedTrust) return REP_TIERS[2]!;
  if (t < REP3D.closeTrust) return REP_TIERS[3]!;
  return REP_TIERS[4]!;
}

/** Hệ số giá barter theo trust (1.00 / 1.05 / 1.10 / 1.15). */
export function repPriceFactor(trust: number): number {
  return repTierForTrust(trust).priceFactor;
}

/** NPC có đang thù địch (từ chối đổi đồ) không. */
export function isNpcHostile(state: NpcBarterState): boolean {
  return repTierForTrust(state.trust).id === 'hostile';
}

/** Hoàn thành 1 nhiệm vụ radio: tiếng tốt lan xa, +trust cho NPC. */
export function noteQuestCompleted(state: NpcBarterState): void {
  state.trust = Math.min(BARTER3D.trustMax, state.trust + REP3D.questGain);
}

/** 1 nhiệm vụ radio quá hạn (bỏ mặc): tiếng xấu lan xa, -trust. */
export function noteQuestExpired(state: NpcBarterState): void {
  state.trust = Math.max(0, state.trust - REP3D.questLoss);
}

/** Quà cảm ơn khi làm nhiệm vụ mà có NPC Thân thiết đã chiêu mộ. */
export const REP_QUEST_BONUS: { id: string; qty: number }[] = [
  { id: 'ammo9', qty: 2 },
  { id: 'canned_food', qty: 1 },
];

/** Có NPC nào đã chiêu mộ mà đạt bậc Thân thiết không (đủ điều
 *  kiện nhận quà cảm ơn nhiệm vụ). */
export function repQuestBonusEligible(entries: { trust: number; recruited: boolean }[]): boolean {
  return entries.some((e) => e.recruited && e.trust >= REP3D.closeTrust);
}

/** Quyết định cứu viện: trả về index NPC sẽ xả đạn cứu, hoặc -1.
 *  Điều kiện: có NPC đã chiêu mộ đạt Thân thiết, ≥3 zombie sống
 *  trong 10m quanh người chơi, đã qua cooldown 1 giờ game kể từ
 *  lần cứu trước. Ưu tiên NPC Thân thiết đầu tiên trong danh sách. */
export function shouldRepRescue(
  entries: { trust: number; recruited: boolean }[],
  zombiesNear: number,
  nowAbsMin: number,
  lastRescueAbsMin: number,
): number {
  if (zombiesNear < REP3D.rescueMinZombies) return -1;
  if (nowAbsMin - lastRescueAbsMin < REP3D.rescueCooldownMin) return -1;
  return entries.findIndex((e) => e.recruited && e.trust >= REP3D.closeTrust);
}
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
    // UI đợt 6 — bông cồn khử trùng: rẻ hơn băng (dùng 1 lần, không cầm máu).
    alcohol: 8,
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
    // Đợt 5-chicken: trứng rẻ (6, ngang rau củ); gà sống là tài sản
    // đẻ trứng nên đắt (40 ≈ 3 đồ hộp).
    egg: 6,
    live_chicken: 40,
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
  /** Dung sai chênh lệch đã áp dụng cho lần này (0.20 mặc định,
   *  nới ra khi danh tiếng cao và người chơi trả thiếu). */
  allowedDiff: number;
  reason: string;
}

/** Chênh lệch trong ±20% (tính trên phía lớn hơn) thì đổi được;
 *  cả 2 bên đều phải có ít nhất 1 món. `repFactor` là hệ số giá
 *  theo danh tiếng (repPriceFactor: 1.00 / 1.05 / 1.10 / 1.15):
 *  khi người chơi TRẢ THIẾU (đồ mình rẻ hơn đồ NPC), dung sai
 *  nới thêm (repFactor - 1) — NPC Thân thiết chịu thiệt tới 35%
 *  vì tin bạn. Khi người chơi TRẢ THỪA thì dung sai vẫn 20% như
 *  cũ (không cho hào phóng quá đà). Mặc định repFactor = 1, hành
 *  vi cũ giữ nguyên. Giá trị hiển thị luôn là giá trị GỐC. */
export function barterVerdict(
  playerOffer: BarterStack[],
  npcOffer: BarterStack[],
  valueOf: (id: string) => number,
  repFactor = 1,
): BarterVerdict {
  const playerValue = barterStackValue(playerOffer, valueOf);
  const npcValue = barterStackValue(npcOffer, valueOf);
  if (playerValue <= 0 || npcValue <= 0) {
    return { ok: false, playerValue, npcValue, diffRatio: 1, allowedDiff: BARTER3D.fairTolerance, reason: 'empty' };
  }
  const diffRatio = Math.abs(playerValue - npcValue) / Math.max(playerValue, npcValue);
  // Làm tròn 2 chữ số để tránh nhiễu float (0.2 + 0.05 phải ra
  // đúng 0.25, modal hiện % sạch và check so sánh chính xác).
  const allowedDiff = Math.round((playerValue < npcValue
    ? BARTER3D.fairTolerance + Math.max(0, repFactor - 1)
    : BARTER3D.fairTolerance) * 100) / 100;
  if (diffRatio > allowedDiff) {
    return { ok: false, playerValue, npcValue, diffRatio, allowedDiff, reason: 'unfair' };
  }
  return { ok: true, playerValue, npcValue, diffRatio, allowedDiff, reason: 'fair' };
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
  /** true khi lần đổi này được tính là hào phóng (đưa hơn giá trị
   *  nhận ≥10% — trust +3 thêm). Luôn có mặt để main3d báo toast. */
  generous: boolean;
}

/** Thực hiện 1 lần trao đổi (đã kiểm tra fair ở ngoài bằng
 *  barterVerdict): trừ đồ 2 bên, cộng đồ đổi được vào túi đối
 *  phương, trust +5 (+3 nữa nếu hào phóng). NPC Thù địch thì từ
 *  chối thẳng (reason 'hostile'). `repFactor` là hệ số giá theo
 *  danh tiếng (repPriceFactor của NPC này) — mặc định 1. Không
 *  đụng tới cân nặng túi người chơi — main3d kiểm tra trước khi
 *  gọi (vì module này không biết maxWeight). Trả về ok=false +
 *  reason khi thiếu đồ / đang bị từ chối / chênh giá (và ghi luôn
 *  1 lần ép giá nếu chênh). */
export function executeBarter3D(
  playerInv: BarterStack[],
  npc: NpcBarterState,
  playerOffer: BarterStack[],
  npcOffer: BarterStack[],
  day: number,
  valueOf: (id: string) => number,
  repFactor = 1,
): BarterTradeResult {
  if (isNpcRefusing(npc, day)) return { ok: false, reason: 'refused', generous: false };
  if (isNpcHostile(npc)) return { ok: false, reason: 'hostile', generous: false };
  const verdict = barterVerdict(playerOffer, npcOffer, valueOf, repFactor);
  if (!verdict.ok) {
    if (verdict.reason === 'unfair') noteUnfairAttempt(npc, day);
    return { ok: false, reason: verdict.reason, generous: false };
  }
  for (const o of playerOffer) {
    const st = playerInv.find((s) => s.id === o.id);
    if (!st || st.qty < o.qty) return { ok: false, reason: 'missing-player-item', generous: false };
  }
  for (const o of npcOffer) {
    const st = npc.stock.find((s) => s.id === o.id);
    if (!st || st.qty < o.qty) return { ok: false, reason: 'missing-npc-item', generous: false };
  }
  for (const o of playerOffer) {
    takeFrom(playerInv, o.id, o.qty);
    giveTo(npc.stock, o.id, o.qty);
  }
  for (const o of npcOffer) {
    takeFrom(npc.stock, o.id, o.qty);
    giveTo(playerInv, o.id, o.qty);
  }
  // Hào phóng: đưa hơn giá trị nhận được ≥10% thì +3 trust thêm
  // (tính trên giá trị GỐC — dung sai trả thừa không đổi theo
  // danh tiếng nên bonus này chạm được ở mọi bậc).
  const generous = verdict.playerValue >= verdict.npcValue * (1 + REP3D.generousOverpayRatio);
  npc.trust = Math.min(
    BARTER3D.trustMax,
    npc.trust + BARTER3D.trustGainPerTrade + (generous ? REP3D.generousBonus : 0),
  );
  return { ok: true, reason: 'fair', generous };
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
  if (bs && isNpcHostile(bs)) {
    host.toast(`😠 ${n.name} coi bạn là kẻ thù — không đời nào đổi đồ với bạn. Làm nhiệm vụ radio giúp người khác để lấy lại lòng tin.`);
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
      if (!n.recruited) return `🤝 [E] Chiêu mộ ${n.name}`;
      if (bs && isNpcRefusing(bs, ctx.day)) return `😤 ${n.name} đang từ chối đổi đồ (ép giá) — quay lại ngày ${bs.refusedUntilDay + 1}`;
      if (bs && isNpcHostile(bs)) return `😠 ${n.name} thù địch — không đổi đồ (làm nhiệm vụ radio để lấy lại lòng tin)`;
      return `🤝 [E] Trao đổi với ${n.name}${bs ? ` (${repTierForTrust(bs.trust).label} · Tin cậy ${bs.trust})` : ''}`;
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
  /** Mốc phút game của lần NPC xả đạn cứu gần nhất (0 = chưa cứu
   *  bao giờ) — cooldown cứu viện 1 giờ game, lưu để load lại
   *  không reset cooldown. */
  rescueAt(): number;
  setRescueAt(v: number): void;
}
export function registerNpcBarterSave(): void {
  registerSaveFragment({
    id: 'npcBarter', keys: ['npcBarter', 'repRescueAt'], phase: 'main',
    save: (ctx: SaveCtx) => ({ npcBarter: serializeNpcBarter3D(ctx.npcBarter!.states()), repRescueAt: ctx.npcBarter!.rescueAt() }),
    restore: (data, ctx) => {
      const h = ctx.npcBarter!;
      if (data.npcBarter !== undefined) h.setStates(deserializeNpcBarter3D(data.npcBarter, h.npcCount(), Math.random));
      if (typeof data.repRescueAt === 'number' && Number.isFinite(data.repRescueAt) && data.repRescueAt > 0) {
        h.setRescueAt(Math.floor(data.repRescueAt));
      }
    },
  });
}
