// Trụ cột 2 đợt 12 (loop12-pillar2) — loot xác zombie + báo động nhà +
// leo cửa sổ / mảnh kính vỡ, 3D.
//
// File thuần (không THREE/DOM) để node-check được từ
// scripts/check_pillar2_3d.mjs; phần lái game (spawn xác khi zombie
// chết, prompt/handler [E], visual xác, còi hú kéo zombie, leo qua
// tường) nằm trong main3d.ts.
//
// THIẾT KẾ MỚI, KHÔNG PHẢI VANILLA — ghi rõ từng chỗ:
//  - Vanilla B41/B42 KHÔNG có loot xác zombie (xác chỉ là vật trang
//    trí), KHÔNG có báo động nhà (chỉ có báo động xe), và leo cửa sổ
//    trong vanilla là đi qua cửa sổ mở KHÔNG cần đập kính. Cả 3 hệ
//    dưới đây đều là mở rộng có chủ ý cho game này, số liệu tự đặt
//    theo cảm giác Zomboid (ghi rõ trong hằng + check).
//  - Xác thối theo ngày và mùi thu hút zombie là mở rộng (vanilla
//    không có mùi xác); tỉ lệ báo động theo quận/khu cũng vậy.

import type { LootStack } from './loot3d';
import { registerInteract, type InteractCtx } from './interact3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Nghề của zombie lúc còn sống — quyết định bảng loot xác. */
export type CorpseRole = 'police' | 'medic' | 'civilian' | 'worker';

/** Một xác zombie có thể lục được (plain data, per-zone như thùng
 *  tiếp tế / chó: sống qua đổi quận, lưu save field `corpses`
 *  optional, không bump v5). */
export interface Corpse3D {
  id: number;
  zone: string;
  x: number;
  z: number;
  /** Ngày game zombie chết (state.day). */
  dayDied: number;
  role: CorpseRole;
  /** Đồ còn trên xác — mở modal lục trừ thẳng khỏi mảng này (cùng
   *  tham chiếu với presetLoot của openLootModal, như thùng tiếp tế). */
  loot: LootStack[];
}

/** Một nhà có báo động đang hú (plain data, per-zone, save field
 *  `alarms` optional, không bump v5). Nhà có/không có báo động thì
 *  quyết định ngay từ lúc vào quận (houseHasAlarm, hash xác định),
 *  chỉ nhà NÀO ĐÃ HÚ mới có entry ở đây. */
export interface HouseAlarm3D {
  zone: string;
  bIdx: number;
  /** Phút tuyệt đối (absoluteGameMinutes) lúc còi tắt, null = chưa hú. */
  ringingUntilAbsMin: number | null;
  /** Đã tắt bằng tay ở bảng điều khiển trong nhà. */
  silenced: boolean;
  /** Phút tuyệt đối lần kéo zombie gần nhất (hú lại mỗi 10 phút game). */
  lastPullAbsMin: number;
}

export const CORPSE3D = {
  /** Tầm lục xác bằng [E] (m). */
  reach: 2.2,
  /** Xác biến mất sau N ngày game (dọn xác, không tồn đọng mãi). */
  expireDays: 3,
  /** Mùi xác kéo zombie trong bán kính này (m) lúc xác mới xuất hiện. */
  smellRadius: 25,
  /** Từ ngày thứ 2 trở đi đồ ăn trên xác đã ôi — loot bỏ hết đồ ăn. */
  foodRotDay: 1,
  /** Từ ngày thứ 3 trở đi đồ còn lại chỉ còn một nửa (làm tròn lên, tối thiểu 1). */
  halveDay: 2,
} as const;

export const ALARM3D = {
  /** Tỉ lệ nhà có báo động theo quận — khu phố cổ / nhà giàu cao hơn. */
  rateByZone: {
    'pho-co': 0.35,
    'hoang-cau': 0.2,
    'ga-hanoi': 0.25,
    'bach-mai': 0.22,
  } as Record<string, number>,
  /** Tỉ lệ mặc định cho quận lạ. */
  defaultRate: 0.2,
  /** Nhà cao >= 9m (~3 tầng trở lên, nhà giàu) cộng thêm. */
  richHeightBonus: 0.15,
  /** Nhà thương mại / công sở / bệnh viện cộng thêm. */
  richCatBonus: 0.1,
  /** Trần tỉ lệ sau cộng. */
  maxRate: 0.5,
  /** Còi hú trong X phút game (~15 giây thật ở tốc độ 1x: 1 giờ game / 10 giây thật). */
  ringMinutes: 90,
  /** Còi hú kéo zombie trong bán kính này (m), hú lại mỗi 10 phút game. */
  pullRadius: 60,
  reEmitMinutes: 10,
} as const;

export const WINDOWCLIMB3D = {
  /** Tỉ lệ cứa tay khi leo qua kính vỡ chưa dọn (vết cắt nhẹ: scratch). */
  cutChance: 0.35,
  /** Dọn mảnh kính tốn X phút game (Shift+[E]). */
  clearMinutes: 5,
  /** Đập vỡ kính gây ồn (m) — bằng ZAI.windowSmashNoise (28m). */
  smashNoise: 28,
  /** Leo qua cửa sổ gây ồn nhỏ (m). */
  climbNoise: 6,
  /** Đứng sát tường trong khoảng này (m) mới được đập kính từ ngoài
   *  vào — đi dọc phố cách tường 2,5m thì không hiện prompt đập kính. */
  smashReach: 1.2,
  /** Item găng tay (A3, worker khác): có trong túi thì leo kính vỡ không cứa tay. */
  glovesId: 'gloves',
} as const;

/** Hash xác định [0,1) từ chuỗi — tỉ lệ báo động / loot theo nhà phải
 *  ổn định giữa các lần vào quận, không roll lại mỗi lần load. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** Roll nghề zombie lúc chết: dân thường 55%, công nhân 20%, công an 15%, y tế 10%. */
export function rollZombieRole(rnd: () => number = Math.random): CorpseRole {
  const r = rnd();
  if (r < 0.15) return 'police';
  if (r < 0.25) return 'medic';
  if (r < 0.45) return 'worker';
  return 'civilian';
}

function qty(rnd: () => number, lo: number, hi: number): number {
  return lo + Math.floor(rnd() * (hi - lo + 1));
}

/** Bảng loot xác theo nghề. Xác cảnh sát có đạn/áo giáp (leather_vest
 *  là giáp da thô có sẵn trong catalog — KHÔNG phải giáp chống đạn
 *  mới), xác y tế có thuốc/băng, xác dân thường có đồ ăn/vải, xác
 *  công nhân có phế liệu/đinh/ván. Luôn >= 1 stack (không có xác trống). */
export function rollCorpseLoot(role: CorpseRole, rnd: () => number = Math.random): LootStack[] {
  const out: LootStack[] = [];
  const push = (id: string, n: number): void => {
    const ex = out.find((x) => x.id === id);
    if (ex) ex.qty += n;
    else out.push({ id, qty: n });
  };
  const hit = (p: number): boolean => rnd() < p;
  if (role === 'police') {
    if (hit(0.75)) push('ammo9', qty(rnd, 3, 8));
    if (hit(0.25)) push('shells', qty(rnd, 2, 4));
    if (hit(0.5)) push('bandage', qty(rnd, 1, 2));
    if (hit(0.08)) push('pistol', 1);
    if (hit(0.6)) push('cloth', qty(rnd, 1, 2));
    if (hit(0.3)) push('scrap', 1);
  } else if (role === 'medic') {
    if (hit(0.8)) push('bandage', qty(rnd, 2, 3));
    if (hit(0.5)) push('antibiotic', 1);
    if (hit(0.6)) push('painkillers', qty(rnd, 1, 2));
    if (hit(0.5)) push('cloth', 1);
    if (hit(0.3)) push('water_bottle', 1);
  } else if (role === 'worker') {
    if (hit(0.7)) push('scrap', qty(rnd, 1, 2));
    if (hit(0.5)) push('nails', qty(rnd, 2, 4));
    if (hit(0.3)) push('plank', 1);
    if (hit(0.4)) push('cloth', 1);
    if (hit(0.25)) push('tape', 1);
  } else {
    if (hit(0.5)) push('canned_food', 1);
    if (hit(0.4)) push('water_bottle', 1);
    if (hit(0.6)) push('cloth', qty(rnd, 1, 2));
    if (hit(0.3)) push(rnd() < 0.5 ? 'rice' : 'noodles', 1);
    if (hit(0.2)) push('scrap', 1);
    if (hit(0.25)) push('bandage', 1);
  }
  if (out.length === 0) push('cloth', 1);
  return out;
}

/** Số ngày đã qua kể từ lúc zombie chết (âm thì kẹp 0 — debug lùi ngày). */
export function corpseAgeDays(dayDied: number, today: number): number {
  return Math.max(0, today - dayDied);
}

/** Xác hết hạn (dọn xác) sau CORPSE3D.expireDays ngày. */
export function isCorpseExpired(dayDied: number, today: number): boolean {
  return corpseAgeDays(dayDied, today) >= CORPSE3D.expireDays;
}

const FOOD_IDS = new Set(['canned_food', 'water_bottle', 'raw_meat', 'cooked_food', 'fish', 'rice', 'noodles', 'berries', 'mushroom', 'herbs']);

/** Loot xác theo tuổi xác: ngày 2+ bỏ hết đồ ăn (đã ôi), ngày 3+
 *  (trước khi hết hạn) đồ còn lại chỉ còn một nửa, làm tròn lên.
 *  Trả về mảng MỚI — caller gán lại vào corpse.loot trước khi mở modal. */
export function corpseLootForAge(loot: LootStack[], ageDays: number): LootStack[] {
  let out = ageDays >= CORPSE3D.foodRotDay ? loot.filter((s) => !FOOD_IDS.has(s.id)) : [...loot];
  if (ageDays >= CORPSE3D.halveDay) {
    out = out.map((s) => ({ ...s, qty: Math.max(1, Math.ceil(s.qty / 2)) }));
  }
  // Xác không bao giờ trống vì thối: còn ít nhất 1 Vải (quần áo xác).
  if (out.length === 0) out = [{ id: 'cloth', qty: 1 }];
  return out;
}

/** Xác trong quận hiện tại, chưa hết hạn. */
export function corpsesForZone(list: Corpse3D[], zone: string, today: number): Corpse3D[] {
  return list.filter((c) => c.zone === zone && !isCorpseExpired(c.dayDied, today));
}

/** Xác gần nhất trong tầm lục (còn đồ). */
export function nearestCorpse(list: Corpse3D[], zone: string, x: number, z: number, today: number, maxD: number = CORPSE3D.reach): Corpse3D | null {
  let best: Corpse3D | null = null;
  let bestD = Infinity;
  for (const c of list) {
    if (c.zone !== zone || isCorpseExpired(c.dayDied, today) || c.loot.length === 0) continue;
    const d = Math.hypot(c.x - x, c.z - z);
    if (d < maxD && d < bestD) { best = c; bestD = d; }
  }
  return best;
}

/** Dọn xác hết hạn khỏi store (chạy lazy khi đổi ngày, như trader). */
export function purgeExpiredCorpses(list: Corpse3D[], today: number): Corpse3D[] {
  return list.filter((c) => !isCorpseExpired(c.dayDied, today));
}

/** Tỉ lệ nhà có báo động: theo quận + nhà cao (>= 9m) / loại nhà giàu. */
export function houseAlarmChance(zone: string, b: { h: number; cat: string }): number {
  let rate = ALARM3D.rateByZone[zone] ?? ALARM3D.defaultRate;
  if (b.h >= 9) rate += ALARM3D.richHeightBonus;
  if (b.cat === 'commercial' || b.cat === 'government' || b.cat === 'hospital') rate += ALARM3D.richCatBonus;
  return Math.min(ALARM3D.maxRate, rate);
}

/** Nhà này có báo động không — hash xác định theo (quận, bIdx) nên
 *  vào/ra quận không roll lại. */
export function houseHasAlarm(zone: string, bIdx: number, b: { h: number; cat: string }): boolean {
  return hash01(`${zone}:${bIdx}`) < houseAlarmChance(zone, b);
}

/** Còi còn hú không (phút tuyệt đối). */
export function alarmIsRinging(a: HouseAlarm3D, nowAbsMin: number): boolean {
  return !a.silenced && a.ringingUntilAbsMin !== null && nowAbsMin < a.ringingUntilAbsMin;
}

/** Tới lượt hú lại (mỗi ALARM3D.reEmitMinutes phút game) chưa. */
export function alarmShouldReEmit(a: HouseAlarm3D, nowAbsMin: number): boolean {
  return alarmIsRinging(a, nowAbsMin) && nowAbsMin - a.lastPullAbsMin >= ALARM3D.reEmitMinutes;
}

/** Báo động đang hú của nhà này trong quận (nếu có). */
export function ringingAlarmForHouse(list: HouseAlarm3D[], zone: string, bIdx: number, nowAbsMin: number): HouseAlarm3D | null {
  const a = list.find((x) => x.zone === zone && x.bIdx === bIdx);
  return a && alarmIsRinging(a, nowAbsMin) ? a : null;
}

/** Điểm trên biên nhà gần người chơi nhất + pháp tuyến hướng RA NGOÀI
 *  nhà — để leo cửa sổ: từ trong thì đích = điểm + pháp tuyến, từ
 *  ngoài thì đích = điểm − pháp tuyến. */
export function closestBoundaryPoint(
  poly: [number, number][],
  x: number,
  z: number,
): { x: number; z: number; nx: number; nz: number; dist: number } {
  let best = { x: poly[0][0], z: poly[0][1], nx: 1, nz: 0, dist: Infinity };
  const inside = (px: number, pz: number): boolean => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (((yi > pz) !== (yj > pz)) && (px < ((xj - xi) * (pz - yi)) / (yj - yi) + xi)) c = !c;
    }
    return c;
  };
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i];
    const [bx, by] = poly[(i + 1) % poly.length];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 === 0 ? 0 : ((x - ax) * dx + (z - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = ax + dx * t, pz = ay + dy * t;
    const d = Math.hypot(x - px, z - pz);
    if (d >= best.dist) continue;
    // Pháp tuyến cạnh, chọn chiều hướng ra ngoài (điểm + pháp tuyến phải ở ngoài nhà).
    let nx = dy, nz = -dx;
    const nl = Math.hypot(nx, nz) || 1;
    nx /= nl; nz /= nl;
    if (inside(px + nx * 0.1, pz + nz * 0.1)) { nx = -nx; nz = -nz; }
    best = { x: px, z: pz, nx, nz, dist: d };
  }
  return best;
}

/** Leo qua kính vỡ chưa dọn có cứa tay không (35%) — có găng tay trong túi thì không. */
export function windowClimbCut(rnd: () => number = Math.random, hasGloves = false): boolean {
  return !hasGloves && rnd() < WINDOWCLIMB3D.cutChance;
}

/** Cộng phút game, tràn sang ngày sau (mẫu forage/sleep trong main3d). */
export function advanceGameClock(day: number, gameMinutes: number, addMin: number): { day: number; gameMinutes: number } {
  let d = day, m = gameMinutes + addMin;
  while (m >= 24 * 60) { m -= 24 * 60; d++; }
  return { day: d, gameMinutes: m };
}

/** Merge save field `corpses` (save cũ thiếu -> giữ store; entry xấu
 *  / trùng id / hết hạn thì bỏ). */
export function mergeCorpseSave(store: Corpse3D[], list: unknown, fallbackZone: string, today: number): Corpse3D[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  const seen = new Set(out.map((c) => c.id));
  for (const e of list as { id?: unknown; zone?: unknown; x?: unknown; z?: unknown; dayDied?: unknown; role?: unknown; loot?: unknown }[]) {
    if (!e || !Number.isFinite(e.id) || seen.has(e.id as number)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    const dayDied = Number.isFinite(e.dayDied) ? Math.floor(e.dayDied as number) : today;
    if (isCorpseExpired(dayDied, today)) continue;
    if (!Number.isFinite(e.x) || !Number.isFinite(e.z)) continue;
    const role: CorpseRole = e.role === 'police' || e.role === 'medic' || e.role === 'worker' || e.role === 'civilian' ? e.role : 'civilian';
    const loot = Array.isArray(e.loot)
      ? (e.loot as { id?: unknown; qty?: unknown }[]).filter((s) => typeof s.id === 'string' && Number.isFinite(s.qty) && (s.qty as number) > 0).map((s) => ({ id: s.id as string, qty: Math.floor(s.qty as number) }))
      : [];
    if (loot.length === 0) continue;
    seen.add(e.id as number);
    out.push({ id: e.id as number, zone, x: e.x as number, z: e.z as number, dayDied, role, loot });
  }
  return out;
}

/** Merge save field `alarms` (save cũ thiếu -> giữ store; nhà đã tắt
 *  / hết hú thì bỏ — chỉ nhà đang hú mới cần giữ). */
export function mergeAlarmSave(store: HouseAlarm3D[], list: unknown, fallbackZone: string, nowAbsMin: number): HouseAlarm3D[] {
  if (!Array.isArray(list)) return store;
  const out = [...store];
  for (const e of list as { zone?: unknown; bIdx?: unknown; ringingUntilAbsMin?: unknown; silenced?: unknown; lastPullAbsMin?: unknown }[]) {
    if (!e || !Number.isFinite(e.bIdx)) continue;
    const zone = typeof e.zone === 'string' && e.zone ? e.zone : fallbackZone;
    if (out.some((a) => a.zone === zone && a.bIdx === (e.bIdx as number))) continue;
    const ringingUntilAbsMin = Number.isFinite(e.ringingUntilAbsMin) ? (e.ringingUntilAbsMin as number) : null;
    if (e.silenced === true || ringingUntilAbsMin === null || nowAbsMin >= ringingUntilAbsMin) continue;
    out.push({
      zone, bIdx: Math.floor(e.bIdx as number), ringingUntilAbsMin,
      silenced: false,
      lastPullAbsMin: Number.isFinite(e.lastPullAbsMin) ? (e.lastPullAbsMin as number) : nowAbsMin,
    });
  }
  return out;
}

// --- Corpse + alarm [E] entries (S6c2) ---------------------------------------
// S6c2: entry 'corpse' + 'alarm' sống ở đây, đăng ký ở boot trong
// main3d.ts (registerCorpseInteracts / registerAlarmInteracts) —
// thay cho 2 entry inline trong registerAllInteracts() +
// tryCorpseInteract() / trySilenceAlarm() cũ ở main3d.ts. Logic giữ
// nguyên từng nhánh: lục xác (loot roll theo tuổi xác, mở modal
// loot 1 lần như tủ) / tắt báo động đang hú ở bảng điều khiển.
// Mọi thứ main3d sở hữu (xác/báo động trong quận, modal loot,
// tên nhà) đi qua CorpseInteractHost / AlarmInteractHost gắn trên
// InteractCtx — module này vẫn thuần, không import main3d, không
// chạm DOM/THREE.

/** Tên nghề tiếng Việt cho prompt lục xác. */
export function corpseRoleLabel3D(role: CorpseRole): string {
  return role === 'police' ? 'Công an' : role === 'medic' ? 'Y tế' : role === 'worker' ? 'Công nhân' : 'Dân thường';
}

/** Những gì logic lục xác cần từ thế giới game — main3d bind 1
 *  lần ở boot (corpseHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy tryCorpseInteract3D mà không cần browser. */
export interface CorpseInteractHost {
  /** Xác zombie trong quận hiện tại (đã lọc hết hạn). */
  corpses(): Corpse3D[];
  /** Slug quận hiện tại. */
  zoneSlug(): string;
  /** Mở modal loot của xác (openLootModal ở main3d). */
  openCorpse(c: Corpse3D): void;
  /** [E] bị chặn hẳn: chưa có map. */
  blocked(): boolean;
}

/** Hành động [E] lục xác zombie — dùng chung cho entry registry và
 *  autotest (đường chạy thật). Trả true khi mở modal xác; false
 *  khi không có xác nào trong tầm. */
export function tryCorpseInteract3D(ctx: InteractCtx): boolean {
  const host = ctx.corpse;
  if (!host || host.blocked()) return false;
  const c = nearestCorpse(host.corpses(), host.zoneSlug(), ctx.px, ctx.pz, ctx.day);
  if (!c) return false;
  c.loot = corpseLootForAge(c.loot, corpseAgeDays(c.dayDied, ctx.day));
  host.openCorpse(c);
  return true;
}

/** Đăng ký entry 'corpse' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 96, radius CORPSE3D.reach, group 'container' — SAU
 *  nông trại/hái lượm (90/95), TRƯỚC quăng cần (100). */
export function registerCorpseInteracts(): void {
  registerInteract({
    id: 'corpse', priority: 96, group: 'container', radius: CORPSE3D.reach,
    find: (ctx) => {
      const host = ctx.corpse;
      if (!host) return null;
      const c = nearestCorpse(host.corpses(), host.zoneSlug(), ctx.px, ctx.pz, ctx.day);
      if (!c) return null;
      return { id: `corpse:${c.id}`, dist: Math.hypot(c.x - ctx.px, c.z - ctx.pz), data: c };
    },
    prompt: (_t, ctx) => {
      const host = ctx.corpse;
      if (!host) return null;
      const c = nearestCorpse(host.corpses(), host.zoneSlug(), ctx.px, ctx.pz, ctx.day);
      if (!c) return null;
      const age = corpseAgeDays(c.dayDied, ctx.day);
      const roleVi = corpseRoleLabel3D(c.role);
      return `🧟 [E] Lục xác zombie (${roleVi} · chết ${age === 0 ? 'hôm nay' : `${age} ngày trước`}${age >= CORPSE3D.foodRotDay ? ' · đồ ăn đã ôi' : ''})`;
    },
    canAct: () => true,
    act: (_t, ctx) => { tryCorpseInteract3D(ctx); },
  });
}

/** Những gì logic tắt báo động cần từ thế giới game — main3d bind
 *  1 lần ở boot (alarmHost) và gắn vào InteractCtx; check node dùng
 *  mock host để chạy trySilenceAlarm3D mà không cần browser. */
export interface AlarmInteractHost {
  /** Báo động đang hú trong nhà người chơi đang đứng, null nếu không có. */
  ringingAlarm(): HouseAlarm3D | null;
  /** Tên hiển thị của nhà đang đứng (cho toast đã tắt). */
  buildingName(): string;
  chime(): void;
  toast(msg: string): void;
  /** syncHud + saveGame(true) sau khi tắt. */
  persist(): void;
}

/** Tắt báo động ở bảng điều khiển trong nhà đang hú — dùng chung
 *  cho entry registry và autotest (đường chạy thật). Trả true khi
 *  tắt được 1 báo động; false khi không có báo động nào đang hú. */
export function trySilenceAlarm3D(ctx: InteractCtx): boolean {
  const host = ctx.alarm;
  if (!host) return false;
  const a = host.ringingAlarm();
  if (!a) return false;
  a.silenced = true;
  a.ringingUntilAbsMin = null;
  host.toast(`🔕 Đã tắt báo động ${host.buildingName()} ở bảng điều khiển.`);
  host.chime();
  host.persist();
  return true;
}

/** Đăng ký entry 'alarm' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts, thay cho entry inline cũ trong registerAllInteracts).
 *  Priority 97, radius 0, group 'shelter' — ngay sau xác (96),
 *  trước quăng cần (100). */
export function registerAlarmInteracts(): void {
  registerInteract({
    id: 'alarm', priority: 97, group: 'shelter', radius: 0,
    find: (ctx) => {
      const host = ctx.alarm;
      if (!host) return null;
      const a = host.ringingAlarm();
      return a ? { id: 'alarm', dist: 0, data: a } : null;
    },
    prompt: (_t, ctx) => {
      const host = ctx.alarm;
      if (!host) return null;
      if (!host.ringingAlarm()) return null;
      return `🚨 [E] Tắt báo động ${host.buildingName()} (đang hú — zombie đang kéo về!)`;
    },
    canAct: () => true,
    act: (_t, ctx) => { trySilenceAlarm3D(ctx); },
  });
}

// --- Save fragments (S8) ----------------------------------------------------
// S8: field `corpses` (xác zombie lục được per-zone) + `alarms` (nhà
// đang hú còi) sống ở đây, đăng ký ở boot trong main3d.ts
// (registerPillar2Save) — thay cho payload inline trong saveGame +
// khối restore trong loadZone. Save cũ thiếu thì không xác / không
// còi nào; xác hết hạn 3 ngày bị bỏ lúc merge.
export interface CorpseSaveHost {
  corpses(): Corpse3D[];
  setCorpses(c: Corpse3D[]): void;
  setNextCorpseId(n: number): void;
}
export interface AlarmSaveHost {
  alarms(): HouseAlarm3D[];
  setAlarms(a: HouseAlarm3D[]): void;
}
export function registerPillar2Save(): void {
  registerSaveFragment({
    id: 'corpses', keys: ['corpses'], phase: 'main',
    save: (ctx: SaveCtx) => ({ corpses: ctx.corpses!.corpses() }),
    restore: (data, ctx) => {
      const h = ctx.corpses!;
      if (Array.isArray(data.corpses)) {
        h.setCorpses(mergeCorpseSave([], data.corpses, ctx.saveZone, ctx.day));
        h.setNextCorpseId(h.corpses().reduce((m, c) => Math.max(m, c.id), 0) + 1);
      }
    },
  });
  registerSaveFragment({
    id: 'alarms', keys: ['alarms'], phase: 'main',
    save: (ctx: SaveCtx) => ({
      alarms: ctx.alarms!.alarms().filter((a) => !a.silenced && a.ringingUntilAbsMin !== null),
    }),
    restore: (data, ctx) => {
      const h = ctx.alarms!;
      if (Array.isArray(data.alarms)) h.setAlarms(mergeAlarmSave([], data.alarms, ctx.saveZone, ctx.nowAbsMin));
    },
  });
}
