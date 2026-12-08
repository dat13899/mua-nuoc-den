// Đợt 4 — Chợ phiên cuối tuần ở Hồ Gươm (Phố Cổ, 3D).
// Ý TƯỞNG MỚI, theo đúng tinh thần Zomboid (chợ là nơi tụ tập sinh
// tồn, không phải shop vô hạn): thứ Bảy + Chủ nhật, khu vực Hồ Gươm
// có chợ phiên — thương nhân + bà con tụ lại ở Chợ Đêm Hàng Đào,
// bán đồ nấu sẵn, sách kỹ năng, nguyên liệu món Hà Nội và đồ hiếm,
// giá rẻ hơn ngày thường 10%. Ngoài giờ / ngoài cuối tuần thì vắng.
//
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_market3d.mjs.
//
// Thiết kế (theo mẫu trader3d / survivor3d — mọi thứ xác định theo
// tuần bằng hash, không Math.random tại chỗ):
// - Lịch: ngày 1 = thứ Năm 1/1/2026 nên cuối tuần là day%7==3 (thứ
//   Bảy) hoặc day%7==4 (Chủ nhật). Mở cửa 07:00–17:00. Tuần chợ
//   (weekKey) = floor((day-3)/7): thứ Bảy + Chủ nhật cùng tuần
//   chung 1 kho hàng — bán hết thứ Bảy thì Chủ nhật cũng hết, cuối
//   tuần sau restock (đúng kiểu Zomboid: hàng chợ có hạn).
// - Điểm chợ: CỐ ĐỊNH ở Chợ Đêm Hàng Đào – Đồng Xuân (POI thật
//   kind 'marketplace' ở Phố Cổ — đúng chợ phiên cuối tuần thật của
//   Hà Nội, phố đi bộ Hàng Đào ra Hồ Gươm). Fallback: marketplace
//   POI đầu tiên ở Phố Cổ; không có thì null (chợ không mở).
// - Hàng chợ: món nấu sẵn CHỈ chợ mới có (phở gà / bún chả / canh
//   chua — quầy ăn), sách kỹ năng (quầy sách), nguyên liệu món Hà
//   Nội (bánh mì / bánh phở / bún / thảo mộc), đồ hiếm (kháng sinh,
//   đạn, cà-phê, pin). KHÔNG có huyết thanh Knox (độc quyền thương
//   nhân lang thang — giữ thương nhân vẫn đặc biệt).
// - Giá: marketValue = floor(traderValue × 0,9) — rẻ hơn 10% phía
//   MUA; phía TRẢ vẫn tính đủ traderValue nên chiết khấu là thật
//   (đổi 1 Mì lấy 1 Bánh mì: mua 7 điểm, trả 8 điểm, chênh 12,5%
//   trong ±20%). Mua bán dùng đúng checkTrade của trader3d (cùng
//   thang điểm, cùng dung sai ±20%, cùng đồ trả chấp nhận được) —
//   chỉ thêm opts { buyValueOf, payValueOf, seller, soldOut }.
// - Nhiệm vụ chợ: mỗi tuần chợ, Bà Hai cần 1 món (roll theo tuần)
//   — mang đủ tới chợ trong cuối tuần đổi lấy đồ giá trị cao hơn
//   (~1.5–2.3× theo thang traderValue, như nhiệm vụ radio). Giao
//   xong thì mọi NPC +5 tin cậy (cùng noteQuestCompleted của
//   barter3d) + đánh dấu questDoneWeek (1 lần/tuần). Đài dự báo
//   06:00/18:00 nhắc chợ + nhiệm vụ (qua marketForecastLine, nối
//   vào bản tin 'forecast' như ctx.questText/escapeText).
// - Save field `market` riêng (S8, optional — save cũ không có thì
//   chợ tuần đó chưa mở, không bump version).

import { mulberry32 } from '../iso';
import { checkTrade, traderValue, type TraderStockEntry } from './trader3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';

/** Hằng số chợ phiên. */
export const MARKET3D = {
  /** Mở cửa 07:00, đóng cửa 17:00 (giờ game). */
  openHour: 7,
  closeHour: 17,
  /** Giá bán ở chợ rẻ hơn ngày thường 10%. */
  discount: 0.9,
  /** Tầm bấm [E] ở chợ — như thương nhân / nhiệm vụ. */
  reach: 4.5,
  /** Muối roll: kho hàng / nhiệm vụ theo tuần. */
  saltStock: 91,
  saltQuest: 97,
} as const;

/** Điểm chợ cố định — Chợ Đêm Hàng Đào (phố đi bộ cuối tuần ra
 *  Hồ Gươm), POI thật trong map Phố Cổ. */
export const MARKET_SPOT = {
  zone: 'pho_co',
  zoneSlug: 'pho-co',
  label: 'Chợ phiên Hồ Gươm',
  vendorName: 'Bà Hai Hàng Đào',
  poiKind: 'marketplace',
  poiName: 'Chợ Đêm Hàng Đào – Đồng Xuân',
} as const;

/** Ngày `day` có phải cuối tuần (thứ Bảy / Chủ nhật) không — ngày
 *  1 = thứ Năm 1/1/2026 nên thứ Bảy là day%7==3, Chủ nhật là 4. */
export function isMarketDay(day: number): boolean {
  const r = ((Math.floor(day) % 7) + 7) % 7;
  return r === 3 || r === 4;
}

/** Tên thứ của ngày chợ (null khi không phải cuối tuần). */
export function marketWeekdayName(day: number): 'Thứ Bảy' | 'Chủ nhật' | null {
  const r = ((Math.floor(day) % 7) + 7) % 7;
  if (r === 3) return 'Thứ Bảy';
  if (r === 4) return 'Chủ nhật';
  return null;
}

/** Khóa tuần chợ của ngày `day` — thứ Bảy + Chủ nhật cùng tuần
 *  chung 1 khóa (ngày 3–4 → 0, ngày 10–11 → 1, ...). */
export function weekKeyForDay(day: number): number {
  return Math.floor((Math.floor(day) - 3) / 7);
}

/** Chợ có đang mở cửa không (cuối tuần + 07:00–17:00). */
export function isMarketOpen(day: number, hour: number): boolean {
  return isMarketDay(day) && hour >= MARKET3D.openHour && hour < MARKET3D.closeHour;
}

/** Quy tắc kho hàng mỗi tuần: min–max–bước. */
export const MARKET_STOCK_RULES: Record<string, { min: number; max: number; step: number }> = {
  // Món nấu sẵn — CHỈ chợ mới có (quầy ăn, không cần tự nấu [K]).
  pho_ga: { min: 2, max: 4, step: 1 },
  bun_cha: { min: 2, max: 4, step: 1 },
  canh_chua: { min: 1, max: 3, step: 1 },
  // Sách kỹ năng — CHỈ chợ mới có (quầy sách).
  skill_book: { min: 1, max: 2, step: 1 },
  // Nguyên liệu món Hà Nội.
  bread: { min: 2, max: 4, step: 1 },
  rice_noodles: { min: 2, max: 3, step: 1 },
  rice_vermicelli: { min: 2, max: 3, step: 1 },
  herbs: { min: 2, max: 4, step: 1 },
  // Đợt 5-preserve: muối — ướp thịt/cá [C] trước khi phơi khô.
  salt: { min: 2, max: 4, step: 1 },
  // Đồ hiếm.
  antibiotic: { min: 1, max: 2, step: 1 },
  ammo9: { min: 5, max: 10, step: 5 },
  coffee: { min: 2, max: 4, step: 1 },
  battery: { min: 1, max: 3, step: 1 },
  // Đợt 5-chicken: chợ phiên bán trứng tươi + thỉnh thoảng 1 con
  // gà sống (nguồn gà thứ ba, sau thuần gà hoang + thương nhân).
  egg: { min: 2, max: 6, step: 1 },
  live_chicken: { min: 0, max: 1, step: 1 },
};

/** Roll kho hàng của tuần chợ `weekKey` — xác định, không
 *  Math.random: cùng tuần load lại vẫn cùng kho, tuần sau mới
 *  restock. */
export function rollMarketStock(weekKey: number): TraderStockEntry[] {
  const rng = mulberry32(((Math.floor(weekKey) * 104729 + MARKET3D.saltStock * 7919 + 0x6d61726b) >>> 0));
  const out: TraderStockEntry[] = [];
  for (const [id, rule] of Object.entries(MARKET_STOCK_RULES)) {
    const steps = Math.floor(rng() * (Math.floor((rule.max - rule.min) / rule.step) + 1));
    out.push({ id, qty: rule.min + steps * rule.step });
  }
  return out;
}

/** Giá bán ở chợ: rẻ hơn traderValue 10% (làm tròn xuống, tối
 *  thiểu 1 điểm). Phía trả vẫn tính đủ traderValue nên chiết khấu
 *  là thật. */
export function marketValue(defId: string): number {
  return Math.max(1, Math.floor(traderValue(defId) * MARKET3D.discount));
}

/** Kiểm tra 1 giao dịch ở chợ — dùng đúng checkTrade của trader
 *  (cùng thang điểm, ±20%, cùng đồ trả) với giá mua đã giảm 10%
 *  và lời thoại của chợ. */
export function checkMarketTrade(
  buy: { id: string; qty: number }[],
  pay: { id: string; qty: number }[],
  stock: TraderStockEntry[],
  invCount: (id: string) => number,
) {
  return checkTrade(buy, pay, stock, invCount, {
    buyValueOf: marketValue,
    payValueOf: traderValue,
    sellerCap: 'Chợ phiên',
    sellerLow: 'chợ phiên',
    soldOut: 'Món đó đã hết hàng tuần này — cuối tuần sau quay lại nhé.',
  });
}

// --- Nhiệm vụ chợ --------------------------------------------------------

/** Cặp nhiệm vụ chợ: chợ cần `want`, đổi lại `offer` (giá trị
 *  offer luôn cao hơn want ~1.5–2.3× theo thang traderValue —
 *  hào phóng như nhiệm vụ radio). */
export interface MarketQuestPair {
  want: { id: string; qty: number };
  offer: { id: string; qty: number }[];
}
export const MARKET_QUEST_PAIRS: MarketQuestPair[] = [
  { want: { id: 'canned_food', qty: 3 }, offer: [{ id: 'antibiotic', qty: 1 }, { id: 'ammo9', qty: 2 }] },
  { want: { id: 'rice', qty: 4 }, offer: [{ id: 'shells', qty: 2 }] },
  { want: { id: 'coffee', qty: 2 }, offer: [{ id: 'skill_book', qty: 2 }, { id: 'ammo9', qty: 1 }] },
  { want: { id: 'scrap', qty: 5 }, offer: [{ id: 'shells', qty: 2 }] },
  { want: { id: 'herbs', qty: 2 }, offer: [{ id: 'pho_ga', qty: 1 }, { id: 'bun_cha', qty: 2 }, { id: 'ammo9', qty: 1 }] },
  { want: { id: 'noodles', qty: 4 }, offer: [{ id: 'bandage', qty: 2 }, { id: 'ammo9', qty: 1 }] },
  { want: { id: 'cigarettes', qty: 2 }, offer: [{ id: 'shells', qty: 1 }] },
  { want: { id: 'beer', qty: 2 }, offer: [{ id: 'antibiotic', qty: 1 }] },
];

/** Giá trị barter của 1 món × số lượng (thang traderValue). */
export function marketQuestValue(id: string, qty: number): number {
  return traderValue(id) * Math.max(0, qty);
}

/** Nhiệm vụ chợ của tuần `weekKey` — xác định, không Math.random. */
export function rollMarketQuest(weekKey: number): MarketQuestPair {
  const rng = mulberry32(((Math.floor(weekKey) * 104729 + MARKET3D.saltQuest * 7919 + 0x71756573) >>> 0));
  const pair = MARKET_QUEST_PAIRS[Math.floor(rng() * MARKET_QUEST_PAIRS.length)];
  return { want: { ...pair.want }, offer: pair.offer.map((o) => ({ ...o })) };
}

/** Câu nhắc chợ gắn vào bản tin dự báo 'forecast' (slot 06:00 /
 *  18:00) — main3d đưa qua ctx.marketLine như ctx.questText.
 *  `questDoneWeek` là tuần đã giao nhiệm vụ xong (-1 = chưa giao
 *  tuần nào); `itemName` là tên hiển thị của món. Trả null khi
 *  không có gì để nhắc (không phải tối thứ Sáu / sáng-chiều cuối
 *  tuần). */
export function marketForecastLine(
  day: number,
  hour: number,
  questDoneWeek: number,
  itemName: (id: string) => string,
): string | null {
  const targetDay = hour === 6 ? day : day + 1;
  if (!isMarketDay(targetDay)) return null;
  if (hour !== 6 && hour !== 18) return null;
  const weekKey = weekKeyForDay(targetDay);
  const when = targetDay === day
    ? 'Hôm nay'
    : 'Ngày mai';
  let line = `🛒 ${when} có CHỢ PHIÊN cuối tuần ở Hồ Gươm (Phố Cổ) — mở cửa 07:00–17:00, có phở/bún chả nấu sẵn, sách kỹ năng và đồ hiếm, giá rẻ hơn ngày thường 10%.`;
  if (questDoneWeek !== weekKey) {
    const q = rollMarketQuest(weekKey);
    const offerText = q.offer.map((o) => `${o.qty}× ${itemName(o.id)}`).join(' + ');
    line += ` ${MARKET_SPOT.vendorName} ở chợ cần ${q.want.qty}× ${itemName(q.want.id)} — mang đủ tới chợ trong cuối tuần này đổi lấy ${offerText}.`;
  }
  return line;
}

// --- Trạng thái chợ (save) -----------------------------------------------

/** Trạng thái chợ — lưu save ở field `market`. */
export interface MarketState3D {
  /** Tuần chợ của kho hàng hiện tại (-1 = chưa mở tuần nào). */
  weekKey: number;
  stock: TraderStockEntry[];
  /** Tuần đã giao nhiệm vụ chợ xong (-1 = chưa giao tuần nào). */
  questDoneWeek: number;
}

export function freshMarket3d(): MarketState3D {
  return { weekKey: -1, stock: [], questDoneWeek: -1 };
}

/** Đảm bảo state đúng tuần hiện tại: khác tuần thì restock kho
 *  tuần mới (quest tuần cũ hết hạn theo tuần mới). Lười (lazy)
 *  nên nhảy ngày bằng debug / ngủ đều đúng. */
export function ensureMarketForWeek(s: MarketState3D, day: number): MarketState3D {
  const wk = weekKeyForDay(day);
  if (s.weekKey === wk) return s;
  return { weekKey: wk, stock: rollMarketStock(wk), questDoneWeek: s.questDoneWeek };
}

export function serializeMarket(s: MarketState3D): Record<string, unknown> {
  return {
    weekKey: s.weekKey,
    stock: s.stock.map((e) => ({ id: e.id, qty: e.qty })),
    questDoneWeek: s.questDoneWeek,
  };
}

/** Save cũ không có `market` (hoặc hỏng) thì về fresh — tuần sau
 *  roll lại, không bump version save (mẫu radio/quest). */
export function deserializeMarket(raw: unknown): MarketState3D {
  const s = freshMarket3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (typeof r.weekKey === 'number' && Number.isFinite(r.weekKey)) s.weekKey = Math.floor(r.weekKey);
  if (typeof r.questDoneWeek === 'number' && Number.isFinite(r.questDoneWeek)) s.questDoneWeek = Math.floor(r.questDoneWeek);
  if (Array.isArray(r.stock)) {
    s.stock = (r.stock as Partial<TraderStockEntry>[])
      .filter((e): e is TraderStockEntry =>
        !!e && typeof e.id === 'string' && typeof e.qty === 'number' &&
        MARKET_STOCK_RULES[e.id] !== undefined && e.qty >= 0 && e.qty <= MARKET_STOCK_RULES[e.id].max)
      .map((e) => ({ id: e.id, qty: Math.floor(e.qty) }));
  }
  return s;
}

// --- Vị trí chợ -----------------------------------------------------------

/** Input tối thiểu để giải vị trí chợ — GameMap thật thỏa kiểu này. */
export interface MarketAnchorInput {
  pois: { kind: string; name?: string; x: number; y: number }[];
}

export interface MarketAnchor {
  x: number;
  z: number;
  label: string;
  vendorName: string;
  zone: string;
  zoneSlug: string;
}

/** Vị trí chợ trên map thật: POI Chợ Đêm Hàng Đào – Đồng Xuân
 *  (phố đi bộ cuối tuần ra Hồ Gươm); fallback marketplace POI đầu
 *  tiên ở Phố Cổ; không có thì null (chợ không mở). */
export function resolveMarketAnchor(map: MarketAnchorInput): MarketAnchor | null {
  const base = { label: MARKET_SPOT.label, vendorName: MARKET_SPOT.vendorName, zone: MARKET_SPOT.zone, zoneSlug: MARKET_SPOT.zoneSlug };
  const poi = map.pois.find((p) => p.kind === MARKET_SPOT.poiKind && p.name === MARKET_SPOT.poiName)
    ?? map.pois.find((p) => p.kind === MARKET_SPOT.poiKind);
  if (!poi) return null;
  return { ...base, x: poi.x, z: poi.y };
}

// --- Kiểm tra nhiệm vụ chợ -------------------------------------------------

export interface MarketQuestCheck {
  ok: boolean;
  reason: string;
}

/** Kiểm tra giao nhiệm vụ chợ: đúng cuối tuần + đúng tuần kho
 *  hiện tại + chưa giao tuần này + túi đủ số lượng chợ cần.
 *  Pure — main3d dùng chung cho entry [E] lẫn check script. */
export function checkMarketQuest(
  s: MarketState3D,
  day: number,
  invCount: (id: string) => number,
): MarketQuestCheck {
  if (!isMarketDay(day)) return { ok: false, reason: 'Chợ phiên chỉ mở cuối tuần (thứ Bảy, Chủ nhật).' };
  if (s.weekKey !== weekKeyForDay(day)) return { ok: false, reason: 'Chợ tuần này chưa mở kho — quay lại sau.' };
  if (s.questDoneWeek === weekKeyForDay(day)) return { ok: false, reason: 'Tuần này bạn đã giao nhiệm vụ chợ rồi — cuối tuần sau quay lại nhé.' };
  const q = rollMarketQuest(weekKeyForDay(day));
  const have = invCount(q.want.id);
  if (have < q.want.qty) {
    return { ok: false, reason: `Thiếu đồ: chợ cần ${q.want.qty}×, bạn chỉ có ${have}× — tìm đủ rồi quay lại chợ.` };
  }
  return { ok: true, reason: '' };
}

// --- Hourly (S7): mở/đóng chợ --------------------------------------------
// Block giờ riêng (id 'market', sau 'fire'): 07:00 mở cửa + toast,
// 17:00 đóng cửa + toast. Chỉ chạy vào cuối tuần; các giờ khác
// không làm gì (visual + [E] + dấu map tính live theo giờ hiện
// tại nên nhảy giờ debug vẫn đúng).
export interface MarketHourlyHost {
  /** Vẽ lại visual chợ (refreshMarketVisual ở main3d). */
  refresh(): void;
}

export function registerMarketHourly(): void {
  onHour((ctx) => {
    const h = ctx.market; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (!isMarketDay(day)) return;
    if (curHr === MARKET3D.openHour) {
      h.refresh();
      ctx.toast('🛒 Chợ phiên cuối tuần ở Hồ Gươm đã MỞ CỬA (07:00–17:00) — phở/bún chả nấu sẵn, sách kỹ năng, đồ hiếm, giá rẻ hơn ngày thường 10%!');
    } else if (curHr === MARKET3D.closeHour) {
      h.refresh();
      ctx.toast('🛒 Chợ phiên Hồ Gươm đã đóng cửa — hẹn cuối tuần sau nhé.');
    }
  }, { id: 'market' });
}

// --- Market [E] entry (S6) ------------------------------------------------
// Entry 'market' sống ở đây, đăng ký ở boot trong main3d.ts
// (registerMarketInteracts). Priority 1, radius MARKET3D.reach,
// group 'outdoor-spot' — NGAY SAU thương nhân (0), trước nhiệm vụ
// radio (5). Chỉ hiện khi chợ đang mở cửa ở đúng quận (Phố Cổ).
// Bấm [E]: giao nhiệm vụ chợ trước (nếu đủ đồ — 1 lần/tuần, có
// lợi hơn mua bán nên ưu tiên giao), không thì mở modal chợ (dùng
// chung modal trader, marketMode). Mọi thứ main3d sở hữu (anchor,
// state, mở modal, giao nhiệm vụ, tên món) đi qua
// MarketInteractHost gắn trên InteractCtx — module này vẫn thuần.

/** Những gì logic chợ cần từ thế giới game — main3d bind 1 lần ở
 *  boot (marketHost) và gắn vào InteractCtx; check node dùng mock
 *  host để chạy tryMarketInteract3D mà không cần browser. */
export interface MarketInteractHost {
  /** Anchor chợ (null khi ở quận khác / map thiếu POI chợ). */
  anchor(): MarketAnchor | null;
  /** State chợ hiện tại (MarketState3D ở main3d). */
  market(): MarketState3D;
  /** Nhiệm vụ tuần này giao được ngay không (đủ đồ + chưa giao). */
  questDeliverable(): boolean;
  /** Giao nhiệm vụ chợ (deliverMarketQuest ở main3d). */
  deliverQuest(): void;
  /** Mở modal chợ (openMarketModal ở main3d). */
  openMarket(): void;
  /** Tên hiển thị của món (ITEMS[id]?.name). */
  itemName(id: string): string;
}

/** Hành động [E] ở chợ — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi giao nhiệm vụ / mở
 *  modal chợ; false khi chợ không mở ở đây. */
export function tryMarketInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.market;
  if (!host) return false;
  const a = host.anchor();
  if (!a) return false;
  if (!isMarketOpen(ctx.day, Math.floor(ctx.gameMinutes / 60))) return false;
  if (Math.hypot(a.x - ctx.px, a.z - ctx.pz) >= MARKET3D.reach) return false;
  if (host.questDeliverable()) host.deliverQuest();
  else host.openMarket();
  return true;
}

/** Đăng ký entry 'market' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts). Priority 1, radius MARKET3D.reach, group
 *  'outdoor-spot'. */
export function registerMarketInteracts(): void {
  registerInteract({
    id: 'market', priority: 1, group: 'outdoor-spot', radius: MARKET3D.reach,
    find: (ctx) => {
      const host = ctx.market;
      if (!host) return null;
      if (!isMarketOpen(ctx.day, Math.floor(ctx.gameMinutes / 60))) return null;
      const a = host.anchor();
      if (!a) return null;
      const d = Math.hypot(a.x - ctx.px, a.z - ctx.pz);
      return d < MARKET3D.reach ? { id: 'market', dist: d, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const host = ctx.market;
      if (!host) return null;
      const a = host.anchor();
      if (!a) return null;
      if (!isMarketOpen(ctx.day, Math.floor(ctx.gameMinutes / 60))) return null;
      if (host.questDeliverable()) {
        const q = rollMarketQuest(weekKeyForDay(ctx.day));
        const offerText = q.offer.map((o) => `${o.qty}× ${host.itemName(o.id)}`).join(' + ');
        return `🛒 [E] Giao ${q.want.qty}× ${host.itemName(q.want.id)} cho ${a.vendorName} — nhận ${offerText} (nhiệm vụ chợ, chỉ cuối tuần này)`;
      }
      return `🛒 [E] Chợ phiên Hồ Gươm — ${a.vendorName} · mở 07:00–17:00 · giảm 10% giá chợ`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryMarketInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `market` (tuần chợ + kho hàng + tuần đã giao nhiệm vụ)
// sống ở đây, đăng ký ở boot trong main3d.ts (registerMarketSave).
// Save cũ thiếu thì chợ tuần đó chưa mở.
export interface MarketSaveHost {
  state(): MarketState3D;
  setState(s: MarketState3D): void;
}
export function registerMarketSave(): void {
  registerSaveFragment({
    id: 'market', keys: ['market'], phase: 'main',
    save: (ctx: SaveCtx) => ({ market: serializeMarket(ctx.market!.state()) }),
    restore: (data, ctx) => { ctx.market!.setState(deserializeMarket(data.market)); },
  });
}
