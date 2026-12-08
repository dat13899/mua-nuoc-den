// Đợt 7 loop7-siege — Đêm công thành + Siêu bão Bắc Bộ (3D).
// Pure TypeScript (không THREE, không DOM) để node-check được từ
// scripts/check_siege3d.mjs — cùng pattern radio3d.ts / supplydrop3d.ts.
//
// Ý tưởng từ 2D (README GĐ37–GĐ40: Mùa Bão Bắc Bộ + Đêm Công Thành
// 7 ngày, 21:00–05:00), nhưng implement lại theo code 3D hiện tại,
// không copy code 2D:
// - 2D: công thành cố định mỗi 7 ngày (7, 14, 21...), còi hú gọi đợt
//   thẳng vào Thành trì. 3D KHÔNG có Thành trì / còi báo động, nên
//   bầy công thành kéo về NHÀ NGƯỜI CHƠI ĐANG TRÚ (hoặc về phía
//   người chơi nếu đang ngoài trời), dùng đúng cơ chế đập cửa +
//   nghe tiếng của zombieAi3d (emitNoise kéo bầy về điểm người
//   chơi), không spawn xuyên tường trong nhà.
// - 2D: bão có ngập úng theo vùng trũng + xe chết máy. 3D chưa có
//   ngập / mực nước động, nên bão 3D chỉ làm: mưa xối xả cả ngày,
//   gió át tiếng (zombie nghe giảm một nửa), sấm sét (chớp + sét
//   đánh gần làm zombie hoảng loạn bỏ chạy), thùng mưa hứng gấp đôi.
//
// Lịch hash theo ngày (cùng cách trực thăng/mưa làm: hashDay(day,
// salt) — cùng ngày cùng lịch, đài dự báo trước được 1 ngày).
// Số liệu CHỌN CHO NHỊP 3D (ghi rõ — không phải vanilla, vì vanilla
// không có 2 sự kiện này): tần suất công thành ~1/8 ngày, bão
// ~8%/ngày trong mùa bão ngày 30–120 (mùa bão Bắc Bộ ngoài đời
// ~tháng 6–10; trong game quy ra ngày 30–120 cho kịp gặp trong
// 1 run).

import { hashDay, supplyDropWillHappen } from './radio3d';
import { erosionStageForDay3D } from './forage3d';
import { onHour } from './clock3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Hằng số đêm công thành + siêu bão. */
export const SIEGE3D = {
  /** Đêm công thành chỉ từ ngày 3 (2 ngày đầu cho người chơi ổn định). */
  minDay: 3,
  /** Muối hash lịch công thành (riêng, không đụng muối 7/13/21 của đài). */
  siegeSalt: 31,
  /** Xác suất 1 đêm công thành mỗi ngày: 20% — nhưng 2 đêm công
   *  thành cách nhau tối thiểu 5 ngày (minGapDays), nên nhịp thật
   *  ≈ 1 đêm / 10 ngày (trong khoảng 7–10 ngày game theo spec). */
  siegeChance: 0.2,
  /** Khoảng cách tối thiểu giữa 2 đêm công thành (ngày) — tránh
   *  2 đêm liên tiếp / dồn nhau mà hash thuần có thể cho ra. */
  minGapDays: 5,
  /** Bầy tới lúc 22:00, tan sau 05:00 sáng hôm sau. */
  startHour: 22,
  endHour: 5,
  /** Quân số bầy: 15 + 2 mỗi stage xói mòn, trần 40. */
  baseSize: 15,
  perErosionStage: 2,
  maxSize: 40,
  /** Bầy spawn ngoài trời, vòng quanh người chơi 60–110m (ngoài
   *  tầm nhìn đêm 16m nhưng trong tầm kéo tiếng 200m). */
  spawnRingMin: 60,
  spawnRingMax: 110,
  /** Số lần thử tìm điểm trống cho 1 zombie trước khi bỏ qua nó. */
  spawnTries: 40,
  /** Bán kính tiếng kéo bầy về phía người chơi lúc 22:00. */
  alertRadius: 200,
  /** Bầy tan: điểm điều tra cách người chơi 250m (đi xa dần). */
  disperseDist: 250,
} as const;

export const STORM3D = {
  /** Mùa bão theo ngày game: ngày 30–120 (ngoài mùa thì không bão). */
  seasonStartDay: 30,
  seasonEndDay: 120,
  /** Muối hash lịch bão (riêng). */
  stormSalt: 37,
  /** Xác suất bão mỗi ngày trong mùa: 8% (~1 cơn / 12–13 ngày mùa). */
  stormChance: 0.08,
  /** Muối hash sấm sét theo (ngày, giờ). */
  lightningSalt: 41,
  /** Xác suất có 1 cú sét trong 1 giờ bão: 35%. */
  lightningChancePerHour: 0.35,
  /** Sét đánh cách người chơi 40–90m. */
  lightningDistMin: 40,
  lightningDistMax: 90,
  /** Muối hash sét đánh gần theo (ngày, giờ) — riêng với muối sét
   *  (muối 45: đúng ~8% số giờ sét trong mùa, 5/64 giờ). */
  lightningCloseSalt: 45,
  /** Xác suất 1 cú sét là sét đánh GẦN (6–15m quanh người chơi
   *  thay vì 40–90m — sét gần mới đe dọa được người chơi ngoài
   *  trời, xem lightningfire3d). */
  lightningCloseChance: 0.08,
  /** Sét đánh gần: cách người chơi 6–15m. */
  lightningCloseDistMin: 6,
  lightningCloseDistMax: 15,
  /** Zombie trong 25m quanh điểm sét thì hoảng loạn bỏ chạy. */
  lightningPanicRadius: 25,
  /** Điểm bỏ chạy: 60m từ zombie, hướng ra xa điểm sét. */
  lightningFleeDist: 60,
  /** Gió bão át tiếng: bán kính nghe của zombie giảm một nửa. */
  hearingMult: 0.5,
  /** Thùng mưa hứng nhanh gấp đôi trong bão (+8/giờ thay vì +4). */
  barrelFillMult: 2,
} as const;

/** Đêm nay (ngày `day`, bắt đầu 22:00) có công thành không?
 *  KHÔNG trùng đêm trực thăng thả hàng: ngày có supplydrop thì
 *  bỏ qua công thành (tránh 2 sự kiện lớn cùng đêm — dùng chung
 *  lịch hash để loại trừ). Hai đêm công thành cách nhau tối thiểu
 *  5 ngày — khoảng cách tính theo đêm ĐÃ CHỐT (cache dưới), vì
 *  tính theo roll hash thuần thì 1 roll trúng lại chặn 5 ngày tiếp
 *  dù chính nó cũng bị chặn, làm nhịp thưa tới ~18 ngày. */
export function siegeWillHappen(day: number): boolean {
  if (day < SIEGE3D.minDay) return false;
  return siegeDayConfirmed(day);
}

/** Lịch công thành đã chốt theo ngày — điền cache từ ngày 3 tới
 *  ngày hỏi (hash vẫn xác định theo ngày nên đài dự báo được).
 *  Roll trúng (20%) + không trùng supplydrop + cách đêm chốt
 *  trước đó > 5 ngày mới thành đêm công thành. */
const siegeDayCache: boolean[] = [];
function siegeDayConfirmed(day: number): boolean {
  for (let d = SIEGE3D.minDay; d <= day; d++) {
    if (siegeDayCache[d] !== undefined) continue;
    let ok = hashDay(d, SIEGE3D.siegeSalt) < SIEGE3D.siegeChance && !supplyDropWillHappen(d);
    if (ok) {
      for (let p = 1; p <= SIEGE3D.minGapDays; p++) {
        if (siegeDayCache[d - p]) { ok = false; break; }
      }
    }
    siegeDayCache[d] = ok;
  }
  return siegeDayCache[day] ?? false;
}

/** Quân số bầy công thành ngày `day`: 15 + 2×stage xói mòn, trần 40
 *  (stage 0–4 theo erosionStageForDay3D: ngày 1 → 15, ngày 31 → 17,
 *  ngày 241 → 23; trần 40 không bao giờ chạm tới với công thức này
 *  nhưng giữ để nhịp 3D không vỡ nếu stage tăng sau này). */
export function siegeSize(day: number): number {
  return Math.min(
    SIEGE3D.maxSize,
    SIEGE3D.baseSize + SIEGE3D.perErosionStage * erosionStageForDay3D(day),
  );
}

/** Ngày `day` có siêu bão không — chỉ trong mùa bão ngày 30–120,
 *  ~8%/ngày. Ngoài mùa thì không bao giờ có bão. */
export function stormWillHappen(day: number): boolean {
  if (day < STORM3D.seasonStartDay || day > STORM3D.seasonEndDay) return false;
  return hashDay(day, STORM3D.stormSalt) < STORM3D.stormChance;
}

/** Ngày bão thì mưa xối xả CẢ NGÀY (ghi đè mưa thường 25%: mưa
 *  thường quyết lúc 06:00 theo rainWillFall, bão thì chắc chắn mưa
 *  từ 06:00 tới hết ngày — main3d dùng `rainWillFall(day) ||
 *  stormWillHappen(day)`). */
export function stormRainsAllDay(day: number): boolean {
  return stormWillHappen(day);
}

/** Giờ `hour` ngày `day` có 1 cú sét không (chỉ trong ngày bão,
 *  35%/giờ — hash theo (ngày, giờ) nên cùng giờ cùng lịch). */
export function lightningStrikesThisHour(day: number, hour: number): boolean {
  if (!stormWillHappen(day)) return false;
  return hashDay(day * 24 + hour, STORM3D.lightningSalt) < STORM3D.lightningChancePerHour;
}

/** Cú sét giờ `hour` ngày `day` có phải sét đánh GẦN (6–15m quanh
 *  người chơi) không — hash riêng theo (ngày, giờ), 8% số cú sét.
 *  Chỉ có ý nghĩa khi lightningStrikesThisHour cùng giờ là true. */
export function lightningIsCloseStrike(day: number, hour: number): boolean {
  return hashDay(day * 24 + hour, STORM3D.lightningCloseSalt) < STORM3D.lightningCloseChance;
}

/** Bán kính nghe của zombie trong bão: giảm một nửa (gió + tiếng
 *  mưa át tiếng động — main3d áp cho cả bước chân (hearingMult
 *  trong AiWorld) lẫn tiếng ồn (alertZombies chia nửa)). */
export function stormHearingRadius(radius: number): number {
  return radius * STORM3D.hearingMult;
}

/** Hệ số hứng thùng mưa: gấp đôi trong bão (+8/giờ thay vì +4). */
export function stormBarrelFillMult(inStorm: boolean): number {
  return inStorm ? STORM3D.barrelFillMult : 1;
}

// --- Trạng thái đêm công thành (lưu save, field `siege`) -----------

/** Trạng thái 1 đêm công thành đang diễn ra (hoặc đã qua).
 *  `day` = ngày bắt đầu đêm công thành (-1 = chưa có đêm nào);
 *  `spawned` = bầy đã spawn lúc 22:00; `dispersed` = bầy đã tan
 *  sau 05:00. Save cũ không có field này -> fresh (không đêm nào). */
export interface SiegeState3D {
  day: number;
  spawned: boolean;
  dispersed: boolean;
}

export function freshSiege3d(): SiegeState3D {
  return { day: -1, spawned: false, dispersed: true };
}

export function serializeSiege(s: SiegeState3D): Record<string, unknown> {
  return { day: s.day, spawned: s.spawned, dispersed: s.dispersed };
}

export function deserializeSiege(raw: unknown): SiegeState3D {
  const s = freshSiege3d();
  if (!raw || typeof raw !== 'object') return s;
  const r = raw as Record<string, unknown>;
  if (typeof r.day === 'number' && Number.isFinite(r.day)) s.day = Math.floor(r.day);
  if (typeof r.spawned === 'boolean') s.spawned = r.spawned;
  if (typeof r.dispersed === 'boolean') s.dispersed = r.dispersed;
  return s;
}

/** Đêm công thành bắt đầu ngày `siegeDay` còn đang diễn ra không
 *  (22:00 ngày đó tới 05:00 sáng hôm sau)? */
export function siegeNightOngoing(siegeDay: number, day: number, hour: number): boolean {
  if (siegeDay < 0) return false;
  if (day === siegeDay) return hour >= SIEGE3D.startHour;
  if (day === siegeDay + 1) return hour < SIEGE3D.endHour;
  return false;
}

/** Đã tới lúc bầy tan chưa (sau 05:00 sáng hôm sau)? */
export function siegeShouldDisperse(siegeDay: number, day: number, hour: number): boolean {
  if (siegeDay < 0) return false;
  if (day <= siegeDay) return false;
  if (day > siegeDay + 1) return true;
  return hour >= SIEGE3D.endHour;
}

// --- Điểm spawn bầy công thành (ngoài trời, quanh người chơi) ------

/** 1 điểm spawn ngoài trời trong vòng 60–110m quanh người chơi
 *  (không trong nhà, không trên nước — dùng đúng hàm kiểm tra
 *  ngoài trời sẵn có của main3d). null khi thử 40 lần không được
 *  điểm trống (bản đồ chật / toàn nước). */
export function pickSiegeSpot(
  rng: () => number,
  playerX: number,
  playerZ: number,
  isInsideBuilding: (x: number, z: number) => boolean,
  isWater: (x: number, z: number) => boolean,
): { x: number; z: number } | null {
  for (let t = 0; t < SIEGE3D.spawnTries; t++) {
    const a = rng() * Math.PI * 2;
    const r = SIEGE3D.spawnRingMin + rng() * (SIEGE3D.spawnRingMax - SIEGE3D.spawnRingMin);
    const x = playerX + Math.cos(a) * r;
    const z = playerZ + Math.sin(a) * r;
    if (isInsideBuilding(x, z) || isWater(x, z)) continue;
    return { x, z };
  }
  return null;
}

/** Điểm spawn cho cả bầy (tối đa `n` điểm; điểm nào không tìm được
 *  thì bỏ qua — bầy spawn thiếu quân còn hơn spawn trong nhà). */
export function pickSiegeSpots(
  n: number,
  rng: () => number,
  playerX: number,
  playerZ: number,
  isInsideBuilding: (x: number, z: number) => boolean,
  isWater: (x: number, z: number) => boolean,
): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  for (let i = 0; i < n; i++) {
    const spot = pickSiegeSpot(rng, playerX, playerZ, isInsideBuilding, isWater);
    if (spot) out.push(spot);
  }
  return out;
}

/** Điểm bỏ chạy của 1 zombie hoảng loạn vì sét: 60m từ zombie,
 *  hướng ra xa điểm sét (AI không có trạng thái "chạy trốn" riêng
 *  — cho nó điều tra điểm xa sét là đủ: nó bỏ điểm sét mà đi). */
export function lightningFleeTarget(
  strikeX: number, strikeZ: number, zombieX: number, zombieZ: number,
): { x: number; z: number } {
  const dx = zombieX - strikeX;
  const dz = zombieZ - strikeZ;
  const d = Math.hypot(dx, dz) || 1;
  return {
    x: zombieX + (dx / d) * STORM3D.lightningFleeDist,
    z: zombieZ + (dz / d) * STORM3D.lightningFleeDist,
  };
}

// --- Hourly (S7): đêm công thành — block 3 của runHourlyTick --------
// 21:00 cảnh báo lần cuối, 22:00 bầy tới (quân số theo ngày +
// stage xói mòn), sau 05:00 sáng hôm sau bầy tan dần.
export interface SiegeHourlyHost {
  /** State công thành sống trong main3d (getter đọc lúc gọi). */
  siege(): SiegeState3D;
  setSiege(s: SiegeState3D): void;
  spawnHorde(): number;
  disperseHorde(): void;
}

export function registerSiegeHourly(): void {
  onHour((ctx) => {
    const h = ctx.siege; if (!h) return;
    const day = ctx.day, curHr = ctx.hour;
    if (curHr === 21 && siegeWillHappen(day)) {
      ctx.toast('🧟 ĐÊM NAY CÓ CÔNG THÀNH! Một bầy zombie lớn sẽ kéo tới lúc 22:00 — gia cố cửa bằng ván, chuẩn bị vũ khí, đừng ra ngoài sau 22:00!');
    }
    if (curHr === 22 && siegeWillHappen(day) && h.siege().day !== day) {
      h.setSiege({ day, spawned: true, dispersed: false });
      const n = h.spawnHorde();
      ctx.toast(n > 0
        ? `🧟 ĐÊM CÔNG THÀNH! ${n} zombie đang kéo về phía bạn — chúng sẽ đập cửa nhà bạn đang trú! Giữ cửa, đừng để chúng tràn vào!`
        : '🧟 ĐÊM CÔNG THÀNH! Bầy zombie đang kéo về phía bạn!');
      ctx.save();
    }
    if (h.siege().day >= 0 && !h.siege().dispersed && siegeShouldDisperse(h.siege().day, day, curHr)) {
      const s = h.siege(); s.dispersed = true; h.setSiege(s);
      h.disperseHorde();
      ctx.toast('🌅 Bầy công thành tan dần khi trời sáng — chúng tản đi như bầy di cư thường. Bạn đã sống qua đêm công thành!');
      ctx.save();
    }
  }, { id: 'siege' });
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `siege` (trạng thái đêm công thành đang diễn ra) sống ở
// đây, đăng ký ở boot trong main3d.ts (registerSiegeSave) — thay cho
// payload inline trong saveGame + khối restore trong loadZone. Save
// cũ thiếu thì không đêm nào; load giữa đêm thì spawn lại bầy ở cuối
// loadZone (chỉ số zombie cũ vô nghĩa vì loadZone spawn mới).
export interface SiegeSaveHost {
  state(): SiegeState3D;
  setState(s: SiegeState3D): void;
}
export function registerSiegeSave(): void {
  registerSaveFragment({
    id: 'siege', keys: ['siege'], phase: 'main',
    save: (ctx: SaveCtx) => ({ siege: serializeSiege(ctx.siege!.state()) }),
    restore: (data, ctx) => { ctx.siege!.setState(deserializeSiege(data.siege)); },
  });
}
