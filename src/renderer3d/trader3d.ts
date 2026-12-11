// loop5-trader — Thương nhân lang thang (wandering trader), Ý TƯỞNG MỚI
// (không có trong Zomboid/2D).
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_trader3d.mjs.
//
// Thiết kế:
// - Mỗi ngày game thương nhân đứng ở 1 trong 4 điểm cố định (mỗi quận
//   1 điểm, gần landmark thật trong map): lịch đổi chỗ là hash theo
//   ngày (hashDay như lịch trực thăng/mưa đợt 2) — cùng ngày thì cùng
//   chỗ, khác ngày thì đổi chỗ; radio không dự báo được vị trí này.
// - Bán đồ HIẾM khó lục được: đạn, kháng sinh, huyết thanh Knox (tối
//   đa 1 liều/ngày, chỉ ~2/3 ngày có hàng), pin, bật lửa, cà-phê.
//   Stock giới hạn mỗi ngày, hết là hết, hôm sau restock + đổi chỗ.
// - Mua bằng đồ barter (3D không có tiền): đồ hộp, thuốc lá, bia,
//   phế liệu, mì, gạo. Giá tính theo điểm barter (1 Đồ hộp = 15) —
//   traderValue() dùng bảng riêng cho id 3D rồi fallback sang
//   barterValue() dưới (thang 2D GĐ32 dời sang đây, xem dưới).
// - Giao dịch phải ĐỔI NGANG GIÁ trong ±20% (isFairTrade): chênh hơn
//   thì thương nhân từ chối — đúng tinh thần barter NPC GĐ32.
// - AN TOÀN: thương nhân KHÔNG bị zombie cắn — zombie 3D chỉ nhắm
//   người chơi (zombieAi3d.step chỉ nhận playerX/playerZ; NPC chiêu
//   mộ sẵn có cũng không bị zombie nhắm). Không cần code bảo vệ riêng.
//
// Số liệu (neo theo game hiện có, không bịa thêm):
// - Huyết thanh = 150 điểm = 10 đồ hộp (đắt nhất); đạn 9mm = 30
//   điểm/viên = 2 đồ hộp/viên (đúng đề bài); kháng sinh 45 = 3 hộp.
// - Đạn bán theo hộp: ammo9 5–15 viên (1–3 hộp × 5), shells 2–6
//   viên; các món khác 1–3 cái/ngày (serum tối đa 1 liều).
// - Tầm tương tác 4.5m như NPC chiêu mộ / hầm trú / radio đồn.

import { hashDay } from './radio3d';
import { mulberry32 } from '../iso';
import { rollSkillBookId, skillBookTraderValue } from './skillbooks3d';
import type { ZoneId } from '../zones';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Hằng số thương nhân. */
export const TRADER3D = {
  /** Tầm tương tác [E] — như NPC chiêu mộ / hầm trú. */
  reach: 4.5,
  /** Giao dịch phải ngang giá trong ±20%, không thì bị từ chối. */
  fairTolerance: 0.2,
  /** Huyết thanh tối đa 1 liều mỗi ngày có hàng. */
  serumMaxPerDay: 1,
  /** Muối hash: đổi chỗ theo ngày / ngày có serum hay không. */
  saltSpot: 21,
  saltSerum: 31,
  /** Serum chỉ có hàng ~2/3 số ngày (đủ hiếm để phải săn). */
  serumDayChance: 2 / 3,
} as const;

/** 4 điểm đứng — mỗi quận 1 cái, gần landmark thật trong map OSM. */
export interface TraderSpotSpec {
  zone: ZoneId;
  zoneSlug: string;
  label: string;
  traderName: string;
  /** Anchor POI (kind + tên thật trong map.pois). */
  poiKind?: string;
  poiName?: string;
  /** Anchor nhà (tên thật trong map.buildings) — đứng ở điểm đường
   *  gần nhất với tâm nhà, không đứng trong nhà. */
  buildingName?: string;
}

export const TRADER_SPOTS: TraderSpotSpec[] = [
  { zone: 'hoang_cau', zoneSlug: 'hoang-cau', label: 'Chợ Thái Hà', traderName: 'Bác Tư Thái Hà', poiKind: 'marketplace', poiName: 'Chợ Thái Hà' },
  { zone: 'pho_co', zoneSlug: 'pho-co', label: 'Chợ Đồng Xuân', traderName: 'Cô Sáu Đồng Xuân', poiKind: 'marketplace', poiName: 'Chợ Đồng Xuân' },
  { zone: 'ga_hanoi', zoneSlug: 'ga-hanoi', label: 'Ga Hà Nội', traderName: 'Anh Ba Ga Hà Nội', buildingName: 'Ga Hà Nội' },
  { zone: 'bach_mai', zoneSlug: 'bach-mai', label: 'Trạm xăng dầu số 1', traderName: 'Chú Bảy Bách Khoa', poiKind: 'fuel', poiName: 'Trạm xăng dầu số 1' },
];

/** Điểm đứng của ngày `day` — hash ổn định: cùng ngày thì cùng chỗ. */
export function traderSpotIndexForDay(day: number): number {
  return Math.floor(hashDay(day, TRADER3D.saltSpot) * TRADER_SPOTS.length) % TRADER_SPOTS.length;
}

/** Quy tắc stock mỗi ngày: min–max–bước (đạn tính theo hộp). */
export const TRADER_STOCK_RULES: Record<string, { min: number; max: number; step: number }> = {
  knox_serum: { min: 0, max: 1, step: 1 },
  ammo9: { min: 5, max: 15, step: 5 },
  shells: { min: 2, max: 6, step: 2 },
  antibiotic: { min: 1, max: 2, step: 1 },
  battery: { min: 1, max: 3, step: 1 },
  lighter: { min: 1, max: 2, step: 1 },
  coffee: { min: 1, max: 3, step: 1 },
  // feat-hanoifood: hàng chợ — thương nhân đứng ở chợ (Thái Hà /
  // Đồng Xuân) nên bán thêm bánh mì tươi + bánh phở khô, nguồn
  // nguyên liệu món Hà Nội khi bếp nhà dân đã lục hết.
  bread: { min: 1, max: 2, step: 1 },
  rice_noodles: { min: 1, max: 2, step: 1 },
  // Đợt 5-preserve: muối — ướp thịt/cá [C] trước khi phơi khô.
  salt: { min: 1, max: 3, step: 1 },
  // Đợt 5-chicken: gà sống — thương nhân thỉnh thoảng mang theo 1
  // con gà sống để bán (cách lấy gà mái/trống nhanh nhất nếu không
  // thuần được gà hoang); trứng thì chợ phiên bán (market3d).
  live_chicken: { min: 0, max: 1, step: 1 },
  // Đợt 6-herbal: thuốc thảo dược — thương nhân bán ít (0–2), trà
  // hạ sốt + thuốc độc chỉ người chơi tự chế (không bán).
  herbal_painkiller: { min: 0, max: 2, step: 1 },
  herbal_bandage: { min: 0, max: 2, step: 1 },
};

export interface TraderStockEntry {
  id: string;
  qty: number;
}

/** Roll stock của (ngày, điểm) — xác định, không Math.random: cùng
 *  ngày load lại vẫn cùng stock, hôm sau mới restock. */
export function rollTraderStock(day: number, spotIdx: number): TraderStockEntry[] {
  const rng = mulberry32(((Math.floor(day) * 7919 + spotIdx * 131 + 0x7e57) >>> 0));
  const out: TraderStockEntry[] = [];
  for (const [id, rule] of Object.entries(TRADER_STOCK_RULES)) {
    // Serum không phải ngày nào cũng có (~2/3 ngày), và tối đa 1 liều.
    if (id === 'knox_serum' && hashDay(day, TRADER3D.saltSerum) >= TRADER3D.serumDayChance) continue;
    const steps = Math.floor(rng() * (Math.floor((rule.max - rule.min) / rule.step) + 1));
    out.push({ id, qty: rule.min + steps * rule.step });
  }
  // Đợt 4 — sách kỹ năng: thương nhân bán thêm 1–2 quyển/ngày
  // (kỹ năng + cấp ngẫu nhiên, tier hiếm dần — xem rollSkillBookId).
  // Không vào TRADER_STOCK_RULES (40 id sẽ phình stock mỗi ngày):
  // roll riêng xác định theo ngày + điểm, mỗi quyển 1 cái.
  out.push(...rollTraderBooks(day, spotIdx));
  return out;
}

/** Roll 1–2 quyển sách kỹ năng thương nhân bán trong ngày (xác
 *  định theo ngày + điểm — cùng ngày load lại vẫn cùng sách). */
export function rollTraderBooks(day: number, spotIdx: number): TraderStockEntry[] {
  const rng = mulberry32(((Math.floor(day) * 104729 + spotIdx * 257 + 0x5b00) >>> 0));
  const n = 1 + Math.floor(rng() * 2);
  const out: TraderStockEntry[] = [];
  for (let i = 0; i < n; i++) out.push({ id: rollSkillBookId(rng), qty: 1 });
  return out;
}

/** Bảng giá barter (điểm) — cùng thang barterValue dưới: 1 Đồ hộp
 *  = 15. Huyết thanh 150 = 10 đồ hộp, đắt nhất; đạn 9mm 30/viên =
 *  2 đồ hộp/viên. */
export const TRADER_VALUE: Record<string, number> = {
  knox_serum: 150,
  ammo9: 30,
  shells: 45,
  antibiotic: 45,
  battery: 15,
  lighter: 15,
  coffee: 10,
  // feat-hanoifood: hàng chợ theo thang đồ khô (mì 8, gạo 10).
  bread: 8,
  rice_noodles: 8,
  // Đợt 5-preserve: muối rẻ như gia vị; đồ muối giữ giá thịt/cá
  // tươi; đồ khô đắt hơn nhờ không hỏng (thịt khô 20 ~ đồ hộp 15
  // + phí bảo quản). Thương nhân KHÔNG bán đồ khô (chỉ người chơi
  // làm ra) — giá này để đổi chác/NPC/nhiệm vụ tính điểm.
  salt: 4,
  salted_meat: 12,
  salted_fish: 12,
  dried_meat: 20,
  dried_fish: 20,
  dried_veg: 10,
  dried_berries: 8,
  dried_mushroom: 10,
  // Đợt 5-chicken: gà sống là tài sản đẻ trứng (40 ≈ 3 đồ hộp —
  // đắt vì mua 1 lần đẻ cả năm); trứng rẻ (6, ngang rau củ).
  egg: 6,
  live_chicken: 40,
  // Đợt 6-herbal: thuốc thảo dược rẻ hơn thuốc tây một nửa (đúng
  // hiệu quả: giảm đau thảo dược 10 ~ nửa thuốc tây; băng thảo dược
  // 8; trà hạ sốt 8; thuốc độc 3 — chỉ để đổi chác, không ai mua
  // thuốc độc giá cao).
  herbal_painkiller: 10,
  herbal_bandage: 8,
  fever_tea: 8,
  herbal_poison: 3,
  // Đợt 6-traps2: hố gai rẻ (12, ngang đồ hộp — chỉ là gỗ + đinh
  // đã chế sẵn); rào điện đắt (25, vì ắc-quy xe khan + cần điện).
  spike_pit: 12,
  electric_fence: 25,
  // Hàng thương nhân nhận làm tiền barter:
  canned_food: 15,
  beer: 10,
  scrap: 12,
  noodles: 8,
  rice: 10,
  cigarettes: 12,
};

/** Chỉ những món này mới trả được cho thương nhân. */
export const TRADER_ACCEPTED_PAYMENT = ['canned_food', 'beer', 'scrap', 'noodles', 'rice', 'cigarettes'] as const;

/** Bảng giá cố định (thang chung với traderValue: 1 Đồ hộp = 15).
 *  Dời y nguyên từ src/npcs.ts barterValue (GĐ32) sang đây để
 *  bundle 3D không còn kéo npcs.ts (và qua đó items.ts / ITEM_DEFS)
 *  vào nữa — traderValue() là nơi duy nhất dùng hàm này. Thang giá
 *  giữ nguyên 100%: check_deadcode3d đối chiếu toàn bộ catalog 3D
 *  với hàm cũ trong npcs.ts làm oracle. */
const BARTER_TABLE: Record<string, number> = {
  gasoline: 30,
  antibiotics: 28,
  annotated_map: 26,
  ammo_9mm: 24,
  car_parts: 24,
  canned_food: 15,
  mi_miliket: 12,
  alcohol: 14,
  bandage: 10,
  water: 10,
  painkillers: 14,
  cao_sao_vang: 12,
  chips: 8,
  pen: 8,
};

/**
 * Giá trị cũ giữ nguyên cho các id mà quy tắc theo kind 3D cho số
 * khác với fallback cũ (tra theo 2D ITEM_DEFS):
 * - 'pistol'/'shotgun'/'bow'/'wrench'/'crowbar' + 'antibiotic'/
 *   'herbal_*'/'fever_tea'/'vitamins': 2D defs KHÔNG có các id này
 *   (2D dùng 'pistol_9mm'/'shotgun_12g'/'antibiotics'...) nên cũ
 *   trả 5 — kể cả pistol/shotgun (súng lục giá 5 điểm là quirk do
 *   lệch id 2D/3D, ghi chú để quyết sau, KHÔNG tự sửa ở đây vì đó
 *   là đổi luật giá).
 * - 'lemongrass'/'screwdriver'/'saw': 2D xếp kind khác 3D nên cũ
 *   trả 10, không phải 16/25 theo kind 3D.
 * - 'flashlight': 2D xếp kind 'weapon' nên cũ trả 25, không phải 10
 *   theo kind 'mat' của 3D.
 */
const BARTER_LEGACY: Record<string, number> = {
  pistol: 5,
  shotgun: 5,
  bow: 5,
  wrench: 5,
  crowbar: 5,
  antibiotic: 5,
  herbal_painkiller: 5,
  herbal_bandage: 5,
  fever_tea: 5,
  herbal_poison: 5,
  vitamins: 5,
  lemongrass: 10,
  screwdriver: 10,
  saw: 10,
  flashlight: 25,
};

/** Súng trong catalog 3D (id có magSize — chỉ 2 khẩu này). */
const BARTER_GUNS = new Set(['pistol', 'shotgun']);

/** Id kind 'weapon' trong catalog 3D (main3d.ts ITEMS). */
const BARTER_WEAPONS = new Set([
  'bat', 'axe', 'pistol', 'shotgun', 'bow', 'bone_knife', 'katana',
  'hammer', 'screwdriver', 'saw', 'wrench', 'crowbar', 'spear', 'torch',
]);

/** Id kind 'med' trong catalog 3D (main3d.ts ITEMS). */
const BARTER_MEDICAL = new Set([
  'lemongrass', 'bandage', 'alcohol', 'antibiotic', 'betablockers',
  'sleeping_pills', 'antidepressants', 'painkillers', 'herbal_painkiller',
  'herbal_bandage', 'fever_tea', 'herbal_poison', 'vitamins',
]);

/**
 * Id 3D có trong 2D ITEM_DEFS với kind không phải weapon/medical và
 * không isGun — fallback cũ trả 10 cho chúng (còn id 3D không có
 * trong 2D defs thì cũ trả 5). Liệt kê tường minh để không phải kéo
 * ITEM_DEFS vào bundle; check_deadcode3d đối chiếu toàn catalog.
 */
const BARTER_KNOWN_MISC = new Set([
  'canned_food', 'worm', 'berries', 'mushroom', 'herbs', 'lemongrass',
  'deer_hide', 'sheet_rope', 'cabbage', 'carrot', 'potato', 'tomato',
  'plank', 'car_battery', 'brake_pads', 'cloth', 'molotov', 'screwdriver',
  'saw', 'nails', 'rope', 'thread', 'lighter', 'rice', 'bread', 'beer',
  'raincoat', 'newspaper', 'alarm_clock', 'bulb',
]);

/** Giá barter của 1 món theo thang 2D GĐ32 — fallback của
 *  traderValue() cho id ngoài bảng TRADER_VALUE (xem header). */
export function barterValue(defId: string): number {
  if (BARTER_TABLE[defId] !== undefined) return BARTER_TABLE[defId];
  if (BARTER_LEGACY[defId] !== undefined) return BARTER_LEGACY[defId];
  if (BARTER_GUNS.has(defId)) return 80;
  if (BARTER_WEAPONS.has(defId)) return 25;
  if (BARTER_MEDICAL.has(defId)) return 16;
  if (BARTER_KNOWN_MISC.has(defId)) return 10;
  return 5;
}

/** Giá barter của 1 món: bảng trader trước, rồi fallback sang
 *  barterValue() dưới (thang 2D GĐ32, vd xăng = 30). */
export function traderValue(defId: string): number {
  if (TRADER_VALUE[defId] !== undefined) return TRADER_VALUE[defId];
  // Đợt 4 — sách kỹ năng: giá theo tier (20/30/45/65/90), không
  // dùng giá chung của kind 'book' (16) kẻo sách Bậc thầy rẻ
  // bằng sách Sơ cấp.
  if (defId.startsWith('book_')) return skillBookTraderValue(defId);
  return barterValue(defId);
}

/** Đổi ngang giá trong ±20% thì công bằng. */
export function isFairTrade(giveValue: number, wantValue: number): boolean {
  if (giveValue <= 0 || wantValue <= 0) return false;
  return Math.abs(giveValue - wantValue) <= TRADER3D.fairTolerance * Math.max(giveValue, wantValue);
}

export interface TradeLine {
  id: string;
  qty: number;
}

export interface TradeCheck {
  ok: boolean;
  reason: string;
  giveValue: number;
  wantValue: number;
}

/** Tùy chọn giá/lời thoại cho checkTrade — mặc định là thương
 *  nhân lang thang (giữ nguyên mọi chuỗi cũ, byte-identical).
 *  Chợ phiên (market3d) truyền giá mua đã giảm 10% (buyValueOf)
 *  trong khi phía trả vẫn đủ giá (payValueOf) + lời thoại của chợ. */
export interface TradeValueOpts {
  /** Giá phía mua (mặc định traderValue). */
  buyValueOf?: (id: string) => number;
  /** Giá phía trả (mặc định traderValue). */
  payValueOf?: (id: string) => number;
  /** Tên người bán ở đầu câu (mặc định 'Thương nhân'). */
  sellerCap?: string;
  /** Tên người bán giữa câu (mặc định 'thương nhân'). */
  sellerLow?: string;
  /** Thông báo hết hàng (mặc định hết hôm nay, mai quay lại). */
  soldOut?: string;
}

/** Kiểm tra 1 giao dịch: đủ hàng, đủ đồ trả, chỉ trả bằng đồ barter
 *  chấp nhận được, và ngang giá ±20%. Pure — main3d dùng chung hàm
 *  này cho cả modal lẫn check script, không copy-paste logic. */
export function checkTrade(
  buy: TradeLine[],
  pay: TradeLine[],
  stock: TraderStockEntry[],
  invCount: (id: string) => number,
  opts: TradeValueOpts = {},
): TradeCheck {
  const buyValueOf = opts.buyValueOf ?? traderValue;
  const payValueOf = opts.payValueOf ?? traderValue;
  const sellerCap = opts.sellerCap ?? 'Thương nhân';
  const sellerLow = opts.sellerLow ?? 'thương nhân';
  const soldOutMsg = opts.soldOut ?? 'Món đó đã hết hàng hôm nay — mai quay lại.';
  const bad = (reason: string, giveValue = 0, wantValue = 0): TradeCheck => ({ ok: false, reason, giveValue, wantValue });
  const buyLines = buy.filter((l) => l.qty > 0);
  const payLines = pay.filter((l) => l.qty > 0);
  if (buyLines.length === 0) return bad('Chọn món muốn mua đã.');
  if (payLines.length === 0) return bad(`Chọn đồ trả cho ${sellerLow} đã.`);
  for (const p of payLines) {
    if (!(TRADER_ACCEPTED_PAYMENT as readonly string[]).includes(p.id)) return bad(`${sellerCap} chỉ nhận đồ hộp, thuốc lá, bia, phế liệu, mì, gạo.`);
    if (invCount(p.id) < p.qty) return bad('Không đủ đồ trả trong túi.');
  }
  let wantValue = 0;
  for (const b of buyLines) {
    const st = stock.find((s) => s.id === b.id);
    if (!st || st.qty < b.qty) return bad(soldOutMsg);
    wantValue += buyValueOf(b.id) * b.qty;
  }
  let giveValue = 0;
  for (const p of payLines) giveValue += payValueOf(p.id) * p.qty;
  if (!isFairTrade(giveValue, wantValue)) {
    const pct = Math.round((Math.abs(giveValue - wantValue) / Math.max(giveValue, wantValue)) * 100);
    return giveValue < wantValue
      ? bad(`Thiếu ${pct}% giá trị — ${sellerLow} không đổi lỗ. Thêm đồ trả vào.`, giveValue, wantValue)
      : bad(`Thừa ${pct}% giá trị — ${sellerLow} không đổi lãi. Bớt đồ trả ra.`, giveValue, wantValue);
  }
  return { ok: true, reason: '', giveValue, wantValue };
}

/** Trừ hàng đã bán khỏi stock (giữ entry qty 0 = "Hết hàng" để modal
 *  hiện đúng, và để ensureTraderForDay không roll lại trong ngày). */
export function applyTradeToStock(stock: TraderStockEntry[], buy: TradeLine[]): TraderStockEntry[] {
  return stock.map((s) => {
    const line = buy.find((b) => b.id === s.id);
    return line ? { id: s.id, qty: Math.max(0, s.qty - line.qty) } : { ...s };
  });
}

/** Trạng thái thương nhân — lưu save ở field `trader`. */
export interface TraderState3D {
  /** Ngày game của stock/điểm hiện tại (0 = chưa roll). */
  day: number;
  spotIdx: number;
  stock: TraderStockEntry[];
}

export function freshTrader3d(): TraderState3D {
  return { day: 0, spotIdx: 0, stock: [] };
}

/** Đảm bảo state đúng ngày hiện tại: khác ngày thì đổi chỗ + restock.
 *  Lười (lazy) nên nhảy ngày bằng debug / ngủ / hái lượm đều đúng. */
export function ensureTraderForDay(s: TraderState3D, day: number): TraderState3D {
  if (s.day === day) return s;
  const spotIdx = traderSpotIndexForDay(day);
  return { day, spotIdx, stock: rollTraderStock(day, spotIdx) };
}

export function serializeTrader(s: TraderState3D): { day: number; spotIdx: number; stock: TraderStockEntry[] } {
  return { day: s.day, spotIdx: s.spotIdx, stock: s.stock.map((e) => ({ id: e.id, qty: e.qty })) };
}

/** Save cũ không có `trader` (hoặc hỏng) thì về fresh — mai roll lại,
 *  không bump version save (mẫu radio/forage). */
export function deserializeTrader(raw: unknown): TraderState3D {
  const r = raw as Partial<TraderState3D> | null;
  if (!r || typeof r.day !== 'number' || typeof r.spotIdx !== 'number' || !Array.isArray(r.stock)) return freshTrader3d();
  const spotIdx = Math.floor(r.spotIdx);
  if (spotIdx < 0 || spotIdx >= TRADER_SPOTS.length) return freshTrader3d();
  const stock = (r.stock as Partial<TraderStockEntry>[]).filter(
    (e): e is TraderStockEntry =>
      !!e && typeof e.id === 'string' && typeof e.qty === 'number' &&
      TRADER_STOCK_RULES[e.id] !== undefined && e.qty >= 0 && e.qty <= TRADER_STOCK_RULES[e.id].max,
  ).map((e) => ({ id: e.id, qty: Math.floor(e.qty) }));
  return { day: Math.floor(r.day), spotIdx, stock };
}

/** Input tối thiểu để giải vị trí đứng — GameMap thật thỏa kiểu này. */
export interface TraderAnchorInput {
  pois: { kind: string; name?: string; x: number; y: number }[];
  buildings: { name?: string; poly: [number, number][] }[];
  roads: { pts: [number, number][] }[];
}

export interface TraderAnchor {
  x: number;
  z: number;
  label: string;
  traderName: string;
  zone: ZoneId;
  zoneSlug: string;
}

/** Vị trí đứng của điểm `spotIdx` trên map thật: POI thì lấy đúng tọa
 *  độ POI (ngoài đường như policeRadioSpot); nhà ga thì lấy điểm
 *  đường gần nhất với tâm nhà (không đứng trong nhà). Null khi map
 *  thiếu landmark đó (quận chưa có dữ liệu). */
export function resolveTraderAnchor(map: TraderAnchorInput, spotIdx: number): TraderAnchor | null {
  const spec = TRADER_SPOTS[spotIdx];
  if (!spec) return null;
  const base = { label: spec.label, traderName: spec.traderName, zone: spec.zone, zoneSlug: spec.zoneSlug };
  if (spec.poiKind) {
    const poi = map.pois.find((p) => p.kind === spec.poiKind && (!spec.poiName || p.name === spec.poiName))
      ?? map.pois.find((p) => p.kind === spec.poiKind);
    if (!poi) return null;
    return { ...base, x: poi.x, z: poi.y };
  }
  const b = map.buildings.find((bb) => bb.name === spec.buildingName);
  if (!b || b.poly.length === 0) return null;
  const cx = b.poly.reduce((s, p) => s + p[0], 0) / b.poly.length;
  const cy = b.poly.reduce((s, p) => s + p[1], 0) / b.poly.length;
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (const r of map.roads) {
    for (const pt of r.pts) {
      const d = Math.hypot(pt[0] - cx, pt[1] - cy);
      if (d < bestD) { bestD = d; best = pt; }
    }
  }
  if (!best || bestD > 150) return { ...base, x: cx, z: cy };
  return { ...base, x: best[0], z: best[1] };
}

/** Item mới của đợt này — merge vào ITEMS như RADIO_ITEMS (không sửa
 *  literal ITEMS): thuốc lá chỉ để barter + loot trong kho trader
 *  (hiệu ứng hút thuốc nằm ở moodAfterCigarette trong moodstats3d.ts
 *  — xem nhánh 'cigarettes' trong useInventoryItem của main3d.ts;
 *  không có file smoking.ts nào trong repo, cũng không có trait
 *  Smoker ở 3D). Huyết thanh chỉ là định nghĩa hiển thị cho modal
 *  deep.serum (0–3, như hầm trú), KHÔNG addItem vào túi (tránh item
 *  chết không dùng được). */
export const TRADER_ITEMS: Record<string, {
  id: string; name: string; weight: number; kind: 'mat' | 'med'; desc: string;
}> = {
  cigarettes: {
    id: 'cigarettes', name: '🚬 Gói thuốc lá', weight: 0.05, kind: 'mat',
    desc: 'Hàng barter giá trị — thương nhân lang thang rất thích',
  },
  knox_serum: {
    id: 'knox_serum', name: '🧪 Huyết thanh Knox', weight: 0.3, kind: 'med',
    desc: 'Chữa nhiễm Knox — mua xong đếm vào 3/3 cứu Hà Nội (tiêm trong [H])',
  },
};

// --- Trader [E] entry (S6c1) -------------------------------------------------
// S6c1: entry 'trader' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerTraderInteracts) — thay cho entry inline trong
// registerAllInteracts() + tryTraderInteract() cũ ở main3d.ts.
// Logic giữ nguyên: anchor trong tầm TRADER3D.reach thì [E] mở
// modal giao dịch. Mọi thứ main3d sở hữu (anchor hôm nay, modal)
// đi qua TraderInteractHost gắn trên InteractCtx — module này vẫn
// thuần, không import main3d, không chạm DOM/THREE.

/** Những gì logic thương nhân cần từ thế giới game — main3d bind
 *  1 lần ở boot (traderHost) và gắn vào InteractCtx; check node
 *  dùng mock host để chạy tryTraderInteract3D mà không cần browser. */
export interface TraderInteractHost {
  /** Anchor hôm nay của thương nhân (null khi ở quận khác). */
  anchor(): TraderAnchor | null;
  /** Mở modal giao dịch (openTraderModal ở main3d). */
  openTrader(): void;
}

/** Hành động [E] của thương nhân — dùng chung cho entry registry
 *  và autotest (đường chạy thật). Trả true khi mở modal giao
 *  dịch; false khi thương nhân không ở đây. */
export function tryTraderInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.trader;
  if (!host) return false;
  const a = host.anchor();
  if (!a) return false;
  if (Math.hypot(a.x - ctx.px, a.z - ctx.pz) >= TRADER3D.reach) return false;
  host.openTrader();
  return true;
}

/** Đăng ký entry 'trader' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 0, radius TRADER3D.reach, group 'outdoor-spot' — BƯỚC
 *  ĐẦU TIÊN, giữ nguyên thứ tự thật. */
export function registerTraderInteracts(): void {
  registerInteract({
    id: 'trader', priority: 0, group: 'outdoor-spot', radius: TRADER3D.reach,
    find: (ctx) => {
      const host = ctx.trader;
      if (!host) return null;
      const a = host.anchor();
      if (!a) return null;
      const d = Math.hypot(a.x - ctx.px, a.z - ctx.pz);
      return d < TRADER3D.reach ? { id: 'trader', dist: d, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const a = ctx.trader?.anchor();
      return a ? `💰 [E] Giao dịch với ${a.traderName} (${a.label})` : null;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryTraderInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `trader` (vị trí hôm nay + stock) sống ở đây, đăng ký ở
// boot trong main3d.ts (registerTraderSave) — thay cho payload inline
// trong saveGame + khối restore trong loadZone. Save cũ thiếu thì
// fresh; ngày lệch thì tickTrader roll lại ngay sau loadZone.
export interface TraderSaveHost {
  state(): TraderState3D;
  setState(s: TraderState3D): void;
}
export function registerTraderSave(): void {
  registerSaveFragment({
    id: 'trader', keys: ['trader'], phase: 'main',
    save: (ctx: SaveCtx) => ({ trader: serializeTrader(ctx.trader!.state()) }),
    restore: (data, ctx) => { ctx.trader!.setState(deserializeTrader(data.trader)); },
  });
}
