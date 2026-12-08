// Đợt 5 — Chợ đen ban đêm ở Ga Hà Nội (3D).
// Ý TƯỞNG MỚI, theo đúng tinh thần Zomboid (chợ đen là nơi mua
// hàng hiếm có rủi ro, không phải shop an toàn): mỗi đêm
// 22:00–04:00, khu Ga Hà Nội có chợ đen — thương nhân chợ đen bán
// đồ hiếm/cấm (đạn, thuốc, phụ tùng, súng nguyên khẩu, molotov)
// giá ĐẮT hơn thương nhân thường 1,5×, có hàng độc quyền thương
// nhân thường không bán. Ban ngày thì vắng — không quầy, không [E],
// không dấu map.
//
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_blackmarket3d.mjs.
//
// Thiết kế (theo mẫu trader3d / market3d — mọi thứ xác định theo
// đêm bằng hash, không Math.random tại chỗ):
// - Lịch: chợ mở MỌI đêm 22:00–04:00. Đêm chợ (nightKey) = ngày
//   bắt đầu lúc 22:00 (giờ 0–3 thuộc đêm hôm trước). Kho hàng roll
//   theo đêm — bán hết trong đêm thì hết tới đêm sau mới restock.
// - Điểm chợ: CỐ ĐỊNH ở bãi xe sau Ga Hà Nội (POI thật kind
//   'parking' gần nhà ga nhất trong 150 m — cách điểm thương nhân
//   Ga Hà Nội ~40 m, đủ xa để không tranh prompt [E]). Fallback:
//   điểm đường gần nhất với tâm ga lệch (−45, −45); không có thì
//   null (chợ không mở).
// - Hàng chợ: đạn 9mm, đạn shotgun, kháng sinh, thuốc giảm đau,
//   vitamin, băng gạc, can xăng, molotov, thuốc lá, phế liệu — cộng
//   hàng ĐỘC QUYỀN: súng lục + súng shotgun nguyên khẩu (thương
//   nhân thường chỉ bán đạn, không bán súng). KHÔNG có huyết thanh
//   Knox (độc quyền thương nhân lang thang — giữ thương nhân vẫn
//   đặc biệt, đúng luật đã có).
// - Giá: blackMarketValue = bảng giá chợ riêng (traderValue × 1,5
//   làm tròn lên cho món có sẵn, món độc quyền định giá riêng);
//   phía TRẢ vẫn tính đủ traderValue nên đắt là thật (đổi 3 đồ hộp
//   45 điểm lấy 1 đạn 9mm giá chợ 45 điểm, ngang giá; trả ít hơn
//   thì checkTrade từ chối như thương nhân). Mua bán dùng đúng
//   checkTrade của trader3d (cùng thang điểm, cùng dung sai ±20%,
//   cùng đồ trả chấp nhận được) — chỉ thêm opts { buyValueOf,
//   payValueOf, seller, soldOut }.
// - Chặn đòi đồ (shakedown): ~40% đêm có kẻ lạ chặn đường (hash
//   theo đêm). Lần [E] đầu tiên trong đêm đó: đòi 2 thuốc lá nếu
//   có đủ, không thì 1 đồ hộp nếu có, không có gì thì từ chối.
//   Trả thì tự động trừ đồ + mọi NPC +5 tin cậy (tiếng tốt lan xa,
//   cùng noteQuestCompleted của barter3d); từ chối thì mọi NPC −5
//   tin cậy (noteQuestExpired) + kẻ chặn hét lên kéo zombie trong
//   40 m + [E] lần đó không mở modal (lần sau mới mở được). Tối đa
//   1 lần chặn/đêm (shakedownNight).
// - Rủi ro zombie: mỗi giờ chợ mở, block giờ phát 1 nhịp ồn tại
//   điểm chợ (bán kính 25 m) — "tiếng ồn ào của chợ đen" kéo zombie
//   ở gần tới, đúng kiểu Zomboid (nơi tụ tập = nơi nguy hiểm).
// - Save field `blackmarket` riêng (S8, optional — save cũ không
//   có thì chợ đêm đó chưa mở, không bump version).

import { mulberry32 } from '../iso';
import { checkTrade, traderValue, type TraderStockEntry } from './trader3d';
import { hashDay } from './radio3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';
import { onHour } from './clock3d';

/** Hằng số chợ đen. */
export const BLACKMARKET3D = {
  /** Mở cửa 22:00, đóng cửa 04:00 (giờ game). */
  openHour: 22,
  closeHour: 4,
  /** Giá mua ở chợ đen đắt hơn thương nhân 1,5×. */
  markup: 1.5,
  /** Tầm bấm [E] ở chợ — như thương nhân / chợ phiên. */
  reach: 4.5,
  /** Bán kính nhịp ồn mỗi giờ chợ mở (kéo zombie tới). */
  crowdNoiseRadius: 25,
  /** Bán kính tiếng hét khi từ chối nộp đồ cho kẻ chặn đường. */
  shoutRadius: 40,
  /** Tỉ lệ đêm có kẻ chặn đường đòi đồ (~40%). */
  shakedownChance: 0.4,
  /** Muối roll: kho hàng / chặn đường theo đêm. */
  saltStock: 113,
  saltShakedown: 131,
} as const;

/** Điểm chợ đen — bãi xe sau Ga Hà Nội. */
export const BLACKMARKET_SPOT = {
  label: 'Chợ đen Ga Hà Nội',
  vendorName: 'Lão Mười Ga Hà Nội',
  buildingName: 'Ga Hà Nội',
  poiKind: 'parking',
  zoneSlug: 'ga-hanoi',
  zone: 'ga_hanoi',
} as const;

/** Kho hàng theo đêm: min/max/bước (roll xác định bằng hash đêm). */
export const BLACKMARKET_STOCK_RULES: Record<string, { min: number; max: number; step: number }> = {
  ammo9: { min: 5, max: 15, step: 5 },
  shells: { min: 2, max: 6, step: 2 },
  antibiotic: { min: 1, max: 2, step: 1 },
  painkillers: { min: 1, max: 3, step: 1 },
  vitamins: { min: 1, max: 2, step: 1 },
  bandage: { min: 2, max: 4, step: 1 },
  fuel: { min: 1, max: 2, step: 1 },
  molotov: { min: 1, max: 2, step: 1 },
  cigarettes: { min: 2, max: 4, step: 1 },
  scrap: { min: 2, max: 5, step: 1 },
  pistol: { min: 0, max: 1, step: 1 },
  shotgun: { min: 0, max: 1, step: 1 },
};

/** Giá chợ đen (điểm/barter) — traderValue × 1,5 làm tròn lên cho
 *  món có sẵn; món độc quyền (súng nguyên khẩu, molotov, can xăng)
 *  định giá riêng vì thang barter fallback quá rẻ cho hàng cấm. */
export const BLACKMARKET_VALUE: Record<string, number> = {
  ammo9: 45,
  shells: 68,
  antibiotic: 68,
  painkillers: 21,
  vitamins: 24,
  bandage: 15,
  fuel: 45,
  molotov: 45,
  cigarettes: 18,
  scrap: 18,
  pistol: 120,
  shotgun: 150,
};

/** Giá mua ở chợ đen: bảng giá chợ riêng, món lạ thì
 *  ceil(traderValue × 1,5). Phía trả vẫn tính đủ traderValue nên
 *  đắt là thật. */
export function blackMarketValue(id: string): number {
  if (BLACKMARKET_VALUE[id] !== undefined) return BLACKMARKET_VALUE[id];
  return Math.max(1, Math.ceil(traderValue(id) * BLACKMARKET3D.markup));
}

/** Đêm chợ có mở không (22:00–04:00, mọi đêm). */
export function isBlackMarketNight(hour: number): boolean {
  return hour >= BLACKMARKET3D.openHour || hour < BLACKMARKET3D.closeHour;
}

/** Khóa đêm: đêm bắt đầu 22:00 ngày N kéo tới 04:00 ngày N+1 nên
 *  giờ 0–3 thuộc đêm hôm trước (nightKey = ngày bắt đầu đêm). */
export function nightKeyForHour(day: number, hour: number): number {
  return hour >= BLACKMARKET3D.openHour ? day : day - 1;
}

export function isBlackMarketOpen(_day: number, hour: number): boolean {
  return isBlackMarketNight(hour);
}

/** Roll kho hàng theo đêm — xác định, đêm khác thì khác kho. */
export function rollBlackMarketStock(nightKey: number): TraderStockEntry[] {
  const rng = mulberry32(((Math.floor(nightKey) * 104729 + BLACKMARKET3D.saltStock * 7919 + 0x62314d) >>> 0));
  const out: TraderStockEntry[] = [];
  for (const [id, rule] of Object.entries(BLACKMARKET_STOCK_RULES)) {
    const steps = Math.floor(rng() * (Math.floor((rule.max - rule.min) / rule.step) + 1));
    out.push({ id, qty: rule.min + steps * rule.step });
  }
  return out;
}

/** Đêm này có kẻ chặn đường đòi đồ không (~40% đêm, hash theo
 *  đêm — đêm nào cũng cố định, không đổi khi load lại). */
export function ambushNight(nightKey: number): boolean {
  return hashDay(nightKey, BLACKMARKET3D.saltShakedown) < BLACKMARKET3D.shakedownChance;
}

/** Đồ kẻ chặn đòi: 2 thuốc lá nếu có đủ, không thì 1 đồ hộp nếu
 *  có, không có gì thì null (từ chối tay không). */
export function shakedownDemand(countItem: (id: string) => number): { id: string; qty: number } | null {
  if (countItem('cigarettes') >= 2) return { id: 'cigarettes', qty: 2 };
  if (countItem('canned_food') >= 1) return { id: 'canned_food', qty: 1 };
  return null;
}

/** Mua bán ở chợ đen qua đúng checkTrade của trader (giá mua chợ
 *  đen đắt 1,5×, phía trả đủ giá traderValue). */
export function checkBlackMarketTrade(
  buy: { id: string; qty: number }[],
  pay: { id: string; qty: number }[],
  stock: TraderStockEntry[],
  countItem: (id: string) => number,
): { ok: boolean; reason: string; wantValue: number; giveValue: number } {
  return checkTrade(buy, pay, stock, countItem, {
    buyValueOf: blackMarketValue,
    payValueOf: traderValue,
    sellerCap: 'Chợ đen',
    sellerLow: 'chợ đen',
    soldOut: 'đã hết hàng đêm nay',
  });
}

// --- State + save (S8) ------------------------------------------------------

export interface BlackMarketState3D {
  /** Đêm chợ hiện tại (nightKey) — kho hàng thuộc đêm này. */
  nightKey: number;
  stock: TraderStockEntry[];
  /** Đêm đã xử lý chặn đường (tối đa 1 lần/đêm, −1 = chưa có). */
  shakedownNight: number;
}

export function freshBlackMarket3d(): BlackMarketState3D {
  return { nightKey: -1, stock: [], shakedownNight: -1 };
}

/** Đảm bảo state đúng đêm hiện tại: khác đêm thì restock kho đêm
 *  mới (đêm cũ hết hạn theo đêm mới). Lười (lazy) nên nhảy ngày
 *  bằng debug / ngủ đều đúng. */
export function ensureBlackMarketForNight(s: BlackMarketState3D, nightKey: number): BlackMarketState3D {
  if (s.nightKey === nightKey) return s;
  return { nightKey, stock: rollBlackMarketStock(nightKey), shakedownNight: s.shakedownNight };
}

export function serializeBlackMarket(s: BlackMarketState3D): Record<string, unknown> {
  return {
    nightKey: s.nightKey,
    stock: s.stock.map((e) => ({ id: e.id, qty: e.qty })),
    shakedownNight: s.shakedownNight,
  };
}

/** Save cũ không có `blackmarket` (hoặc hỏng) thì về fresh — đêm
 *  sau roll lại, không bump version save (mẫu radio/quest/market). */
export function deserializeBlackMarket(raw: unknown): BlackMarketState3D {
  const s = freshBlackMarket3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (typeof r.nightKey === 'number' && Number.isFinite(r.nightKey)) s.nightKey = Math.floor(r.nightKey);
  if (typeof r.shakedownNight === 'number' && Number.isFinite(r.shakedownNight)) s.shakedownNight = Math.floor(r.shakedownNight);
  if (Array.isArray(r.stock)) {
    s.stock = (r.stock as Partial<TraderStockEntry>[])
      .filter((e): e is TraderStockEntry =>
        !!e && typeof e.id === 'string' && typeof e.qty === 'number' &&
        BLACKMARKET_STOCK_RULES[e.id] !== undefined && e.qty >= 0 && e.qty <= BLACKMARKET_STOCK_RULES[e.id].max)
      .map((e) => ({ id: e.id, qty: Math.floor(e.qty) }));
  }
  return s;
}

// --- Vị trí chợ -----------------------------------------------------------

/** Input tối thiểu để giải vị trí chợ — GameMap thật thỏa kiểu này. */
export interface BlackMarketAnchorInput {
  buildings?: { name?: string; poly: [number, number][] }[];
  roads?: { pts: [number, number][] }[];
  pois: { kind: string; name?: string; x: number; y: number }[];
}

export interface BlackMarketAnchor {
  x: number;
  z: number;
  label: string;
  vendorName: string;
  zone: string;
  zoneSlug: string;
}

/** Điểm chợ đen: bãi đỗ xe (kind 'parking') gần nhà ga nhất trong
 *  150 m; fallback: điểm đường gần nhất với tâm ga lệch (−45, −45)
 *  về phía bãi xe; không có thì null (chợ không mở). */
export function resolveBlackMarketAnchor(map: BlackMarketAnchorInput): BlackMarketAnchor | null {
  const anchor = (x: number, z: number): BlackMarketAnchor => ({
    x, z,
    label: BLACKMARKET_SPOT.label,
    vendorName: BLACKMARKET_SPOT.vendorName,
    zone: BLACKMARKET_SPOT.zone,
    zoneSlug: BLACKMARKET_SPOT.zoneSlug,
  });
  const station = (map.buildings ?? []).find((b) => b.name === BLACKMARKET_SPOT.buildingName);
  if (!station || station.poly.length === 0) return null;
  const cx = station.poly.reduce((s, p) => s + p[0], 0) / station.poly.length;
  const cy = station.poly.reduce((s, p) => s + p[1], 0) / station.poly.length;
  let bestPoi: { x: number; y: number } | null = null;
  let bestD = 150;
  for (const p of map.pois) {
    if (p.kind !== BLACKMARKET_SPOT.poiKind) continue;
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d < bestD) { bestD = d; bestPoi = p; }
  }
  if (bestPoi) return anchor(bestPoi.x, bestPoi.y);
  // Fallback: điểm đường gần nhất với tâm ga lệch về phía bãi xe.
  const tx = cx - 45, tz = cy - 45;
  let bestRoad: [number, number] | null = null;
  let bestRd = Infinity;
  for (const r of map.roads ?? []) {
    for (const pt of r.pts) {
      const d = Math.hypot(pt[0] - tx, pt[1] - tz);
      if (d < bestRd) { bestRd = d; bestRoad = pt; }
    }
  }
  if (!bestRoad) return null;
  return anchor(bestRoad[0], bestRoad[1]);
}

// --- Block giờ (clock3d) ----------------------------------------------------

/** Những gì block giờ chợ đen cần từ thế giới game. */
export interface BlackMarketHourlyHost {
  /** Làm mới visual + anchor (mở/đóng chợ). */
  refresh(): void;
  /** Nhịp ồn của chợ (kéo zombie tới điểm chợ). */
  crowdNoise(): void;
}

export function registerBlackMarketHourly(): void {
  onHour((ctx) => {
    const h = ctx.blackmarket; if (!h) return;
    const curHr = ctx.hour;
    if (curHr === BLACKMARKET3D.openHour) {
      h.refresh();
      ctx.toast('🌑 Chợ đen Ga Hà Nội đã MỞ (22:00–04:00) — đạn, thuốc, súng nguyên khẩu, hàng cấm… giá đắt gấp rưỡi, cẩn thận tay anh chị lẫn zombie!');
    } else if (curHr === BLACKMARKET3D.closeHour) {
      h.refresh();
      ctx.toast('🌑 Chợ đen Ga Hà Nội đã đóng cửa — trời sáng rồi, về thôi.');
    }
    // Mỗi giờ chợ mở: tiếng ồn ào của chợ kéo zombie ở gần tới.
    if (isBlackMarketNight(curHr)) h.crowdNoise();
  }, { id: 'blackmarket' });
}

// --- [E] ở chợ (S6) ---------------------------------------------------------

/** Những gì logic chợ đen cần từ thế giới game — main3d bind 1 lần
 *  ở boot (blackMarketHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryBlackMarketInteract3D mà không cần browser. */
export interface BlackMarketInteractHost {
  /** Anchor chợ (null khi ở quận khác / map thiếu bãi xe). */
  anchor(): BlackMarketAnchor | null;
  /** State chợ hiện tại (BlackMarketState3D ở main3d). */
  blackmarket(): BlackMarketState3D;
  /** Đêm nay có kẻ chặn đường mà chưa xử lý không. */
  shakedownDue(): boolean;
  /** Đồ kẻ chặn đang đòi (null = tay không, từ chối). */
  demand(): { id: string; qty: number } | null;
  /** Trả đồ cho kẻ chặn (trừ đồ + mọi NPC +5 tin cậy). */
  payDemand(d: { id: string; qty: number }): void;
  /** Từ chối kẻ chặn (mọi NPC −5 tin cậy + hét kéo zombie). */
  refuseShakedown(): void;
  /** Mở modal chợ đen (openBlackMarketModal ở main3d). */
  openBlackMarket(): void;
  /** Tên hiển thị của món (ITEMS[id]?.name). */
  itemName(id: string): string;
}

/** Hành động [E] ở chợ đen — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi xử lý chặn đường /
 *  mở modal chợ; false khi chợ không mở ở đây. Trả đồ cho kẻ
 *  chặn thì mở modal luôn trong cùng lần [E]; từ chối thì lần
 *  [E] đó không mở modal (lần sau mới mở được). */
export function tryBlackMarketInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.blackmarket;
  if (!host) return false;
  const a = host.anchor();
  if (!a) return false;
  if (!isBlackMarketOpen(ctx.day, Math.floor(ctx.gameMinutes / 60))) return false;
  if (Math.hypot(a.x - ctx.px, a.z - ctx.pz) >= BLACKMARKET3D.reach) return false;
  if (host.shakedownDue()) {
    const d = host.demand();
    if (d) {
      host.payDemand(d);
      host.openBlackMarket();
    } else {
      host.refuseShakedown();
    }
    return true;
  }
  host.openBlackMarket();
  return true;
}

/** Đăng ký entry 'blackmarket' vào registry [E] (gọi 1 lần ở boot
 *  trong main3d.ts). Priority 2, radius BLACKMARKET3D.reach, group
 *  'outdoor-spot' — NGAY SAU chợ phiên (1), trước nhiệm vụ radio (5). */
export function registerBlackMarketInteracts(): void {
  registerInteract({
    id: 'blackmarket', priority: 2, group: 'outdoor-spot', radius: BLACKMARKET3D.reach,
    find: (ctx) => {
      const host = ctx.blackmarket;
      if (!host) return null;
      if (!isBlackMarketOpen(ctx.day, Math.floor(ctx.gameMinutes / 60))) return null;
      const a = host.anchor();
      if (!a) return null;
      const d = Math.hypot(a.x - ctx.px, a.z - ctx.pz);
      return d < BLACKMARKET3D.reach ? { id: 'blackmarket', dist: d, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const host = ctx.blackmarket;
      if (!host) return null;
      const a = host.anchor();
      if (!a) return null;
      if (!isBlackMarketOpen(ctx.day, Math.floor(ctx.gameMinutes / 60))) return null;
      if (host.shakedownDue()) {
        return `🌑 [E] Chợ đen Ga Hà Nội — có kẻ chặn đường đòi đồ!`;
      }
      return `🌑 [E] Chợ đen Ga Hà Nội — ${a.vendorName} · hàng hiếm, giá đắt · mở 22:00–04:00`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryBlackMarketInteract3D(ctx); },
  });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `blackmarket` (đêm chợ + kho hàng + đêm đã chặn đường)
// sống ở đây, đăng ký ở boot trong main3d.ts (registerBlackMarketSave).
// Save cũ thiếu thì chợ đêm đó chưa mở.
export interface BlackMarketSaveHost {
  state(): BlackMarketState3D;
  setState(s: BlackMarketState3D): void;
}
export function registerBlackMarketSave(): void {
  registerSaveFragment({
    id: 'blackmarket', keys: ['blackmarket'], phase: 'main',
    save: (ctx: SaveCtx) => ({ blackmarket: serializeBlackMarket(ctx.blackmarket!.state()) }),
    restore: (data, ctx) => { ctx.blackmarket!.setState(deserializeBlackMarket(data.blackmarket)); },
  });
}
