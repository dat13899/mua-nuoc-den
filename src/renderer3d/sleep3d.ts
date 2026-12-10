// Ngủ sâu 3D (loop7-sleep) — Project Zomboid B41/B42, thu gọn cho
// nhịp 3D. Pure TypeScript (no DOM, no three.js) so node checks can
// bundle it through esbuild.
//
// Vanilla grounding (PZWiki "Sleep" B42.20.4 + pzfans B42.19 "How to
// Get a Good Night's Sleep", như GĐ58 src/sleep.ts đã trích):
//   - Giường được chấm theo chất lượng: giường tốt −1h độ dài giấc
//     tính toán, giường thường không đổi, giường tệ / ghế xe +1h,
//     sàn/đất ×0.7 độ dài. Game này không dùng giấc tính toán mà ngủ
//     theo giờ người chơi chọn (4/6/8h), nên các hệ số B42 được áp
//     thành tốc độ hồi mệt/máu theo giờ (cùng tỉ lệ, cùng kết quả
//     "dậy chưa hồi hẳn" trên sàn — xem bảng SLEEP_SPOT3D).
//   - Ngủ sàn/giường tệ "có thể đau cổ khi dậy" (sore neck) — tỉ lệ
//     + số đêm sàn liên tiếp lấy nguyên từ GĐ58 (soreChanceFor /
//     roughNightsAfterWake trong src/sleep.ts, 1 nguồn duy nhất).
//   - Rượu: vanilla B41 — alcohol giúp dễ ngủ (giảm thời gian vào
//     giấc) nhưng làm giấc ngủ chập chờn, kém chất lượng: ở đây giấc
//     sau khi uống bia/rượu trong 6 giờ game hồi ×0.75 (số tự chọn,
//     ghi rõ — vanilla không công bố hệ số).
//   - Ác mộng: vanilla B41 có nightmare khi panic cao — tỉnh dậy
//     giữa đêm, mệt chỉ hồi một nửa. Đợt 15 đã có state panic thật
//     (panic3d.ts): panic 100 cộng +0,30 vào tỉ lệ (trần nâng 40%
//     → 50% để panic còn thấy được khi các proxy khác đã đầy);
//     các proxy cũ (Knox / vết thương / mệt ≥90 / đập cửa) giữ
//     nguyên. "Hoảng sợ" sau ác mộng thể hiện bằng thể lực chỉ
//     còn 50 khi dậy; ngủ thường xả panic một nửa (xem main3d,
//     panicAfterSleep).
//   - Bị đánh thức: zombie đập cửa/kính là state bangDoor/bangWindow
//     của zombieAi3d.ts (ZAI.bangInterval 1.1s, bangNoise 25m) —
//     giấc ngủ 3D nhảy đồng hồ tức thời nên không chạy được frame AI
//     trong lúc ngủ; mỗi giờ ngủ roll 1 lần: mỗi zombie sống trong
//     30m quanh nhà/xe có 12%/giờ mò tới cửa và đập (số tự chọn,
//     ghi rõ). Bị đánh thức thì zombie gây ra vụ đó được đặt ngay
//     ngoài cửa (scene làm, dùng DoorInfo.mid + outward normal).
//   - Ngủ trong xe: B42 ghế xe là bề mặt ngủ tệ (+1h độ dài) — ở
//     đây hồi ~70% giường (mệt −70 / +25 Máu sau 8h — đợt 6, tăng
//     từ 50/12 cũ: ghế xe chật nhưng có mái che, không tệ bằng ngủ
//     sàn ngoài trời), lạnh hơn trong nhà (cold tính ngoài trời,
//     trừ khi có chăn — xem carsleep3d.ts), và zombie SÁT xe (trong
//     8m) có roll đập cửa riêng (25%/giờ/con — xem carsleep3d.ts
//     rollCarBangHour3D, caller roll trước rồi truyền giờ vào qua
//     ctx.carBangHour; cùng giờ thì đập xe thắng ác mộng).
//   - Báo thức: dùng alarmWakeAt trong ./alarm3d.ts (dời từ
//     src/press.ts GĐ62, B42.22: báo thức 04:00–10:00, ngủ tối
//     thiểu 3h, tối đa 16h; tiếng chuông là noise 15m — zombie
//     nghe thấy, scene emitNoise khi chuông reo).
//   - Y tế trong lúc ngủ: scene vẫn gọi advanceMedical(sleptMinutes)
//     như cũ (chia nhỏ từng giờ game) — Knox/vết thương tiến triển
//     đúng như ngủ 4h cũ; module này không đụng tới y tế.

import { alarmWakeAt } from './alarm3d';
import { roughNightsAfterWake, soreChanceFor } from '../sleep';
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Chỗ ngủ 3D: giường khách sạn (tốt) / giường thường / sàn nhà / ghế xe. */
export type SleepSpot3D = 'goodBed' | 'bed' | 'floor' | 'vehicle';

/** Giờ ngủ người chơi được chọn trong modal. */
export const SLEEP_HOURS_3D = [4, 6, 8] as const;
/** Giờ ngủ chuẩn để tính bảng hồi (đêm đủ giấc vanilla ~7–8h). */
export const SLEEP_FULL_NIGHT_HOURS = 8;
/** Cửa nhà: zombie gần hơn thì không ngủ được (gate cũ, giữ nguyên). */
export const SLEEP_HOUSE_GATE_M = 12;
/** Trong xe: zombie gần hơn thì không ngủ được (chặt hơn trong nhà
 *  vì xe không có tường/ván chắn). */
export const SLEEP_VEHICLE_GATE_M = 8;
/** Phải đứng trong tầm này của giường mới tính là ngủ giường. */
export const SLEEP_BED_REACH_M = 2.5;
/** Phải đứng trong tầm này của xe đỗ mới tính là ngủ trong xe. */
export const SLEEP_VEHICLE_REACH_M = 3;
/** Bán kính tính zombie "quanh nhà/xe" cho roll bị đánh thức. */
export const SLEEP_WOKEN_RADIUS_M = 30;
/** Mỗi zombie trong 30m có từng này khả năng mỗi giờ ngủ mò tới
 *  cửa và đập (số tự chọn cho nhịp 3D — 1 zombie ≈ 12%/giờ, 3
 *  zombie ≈ 32%/giờ, 5 zombie ≈ 47%/giờ). */
export const SLEEP_WOKEN_PER_ZOMBIE_PER_HOUR = 0.12;
/** Uống bia/rượu trong từng này phút game trước khi ngủ thì giấc
 *  kém (×0.75 hồi). */
export const SLEEP_DRUNK_WINDOW_MIN = 360;
/** Mệt từ mức này thì ngủ sâu: hồi ×1.15 (vanilla: mệt càng cao
 *  càng dễ ngủ sâu; hệ số tự chọn, ghi rõ). */
export const SLEEP_DEEP_FATIGUE = 80;
export const SLEEP_DEEP_MULT = 1.15;
/** Giấc sau rượu hồi ×0.75 (số tự chọn — vanilla không công bố). */
export const SLEEP_DRUNK_MULT = 0.75;
/** Đau cổ vì ngủ sàn/xe: mệt + thêm từng này khi dậy (3D không có
 *  chỉ số Đau như 2D GĐ58, nên đau cổ thể hiện bằng mệt tồn — số
 *  tự chọn, ghi rõ). */
export const SLEEP_SORE_FATIGUE = 10;

export interface SleepSpotDef3D {
  label: string;
  detail: string;
  /** Mệt hồi sau 1 đêm đủ 8h trên chỗ này. */
  fatigue8h: number;
  /** Máu hồi sau 1 đêm đủ 8h trên chỗ này. */
  hp8h: number;
  /** Tỉ lệ đau cổ khi dậy (gốc GĐ58 — giường = 0). */
  soreChance: number;
}

/** Bảng hồi 1 đêm đủ giấc (8h) — số task brief chốt theo vanilla:
 *  giường mệt −100 / +35 Máu; sàn mệt −60 / +15 Máu (kém hơn hẳn,
 *  đúng B42 ×0.7 độ dài); ghế xe ~70% giường (mệt −70 / +25 Máu —
 *  đợt 6 tăng từ 50/12: có mái che nên không tệ bằng sàn ngoài
 *  trời); giường khách sạn tốt nhất (mệt −100 / +40 Máu). */
export const SLEEP_SPOT3D: Record<SleepSpot3D, SleepSpotDef3D> = {
  goodBed: { label: 'Giường khách sạn', detail: 'giường êm, ngủ ngon nhất', fatigue8h: 100, hp8h: 40, soreChance: 0 },
  bed: { label: 'Giường', detail: 'giường thường, ngủ bình thường', fatigue8h: 100, hp8h: 35, soreChance: 0 },
  floor: { label: 'Sàn nhà', detail: 'sàn cứng — hồi mệt chậm, có thể đau cổ khi dậy', fatigue8h: 60, hp8h: 15, soreChance: 0.25 },
  vehicle: { label: 'Ghế xe', detail: 'ghế xe chật — hồi ~70% giường, lạnh hơn trong nhà', fatigue8h: 70, hp8h: 25, soreChance: 0.15 },
};

/** Tỉ lệ ác mộng theo từng yếu tố (cộng dồn, trần 50% — số tự
 *  chọn, ghi rõ; vanilla B41 chỉ nói panic cao thì hay ác mộng,
 *  không công bố tỉ lệ). */
export const NIGHTMARE3D = {
  knox: 0.25,
  wound: 0.15, // chảy máu hoặc nhiễm trùng
  exhausted: 0.1, // mệt >= 90
  heardBang: 0.15, // vừa nghe đập cửa gần đây
  panic: 0.3, // panic 100 -> +0,30 (tỉ lệ với panic/100)
  cap: 0.5,
} as const;

/** Tỉ lệ ác mộng (0..1) từ panic thật + các proxy stress khác.
 *  `panic` optional để caller cũ không truyền vẫn chạy (mặc định 0). */
export function nightmareChance3D(ctx: {
  knox: boolean;
  bleeding: boolean;
  infectedWound: boolean;
  fatigue: number;
  heardBangRecently: boolean;
  panic?: number;
}): number {
  let p = 0;
  if (ctx.knox) p += NIGHTMARE3D.knox;
  if (ctx.bleeding || ctx.infectedWound) p += NIGHTMARE3D.wound;
  if (ctx.fatigue >= 90) p += NIGHTMARE3D.exhausted;
  if (ctx.heardBangRecently) p += NIGHTMARE3D.heardBang;
  if (ctx.panic) p += NIGHTMARE3D.panic * (Math.max(0, Math.min(100, ctx.panic)) / 100);
  return Math.min(NIGHTMARE3D.cap, p);
}

/** Hồi mệt/máu cho `hours` giờ trên `spot` (chưa tính ác mộng —
 *  ác mộng cắt một nửa mệt hồi ở resolveSleep3D). */
export function sleepRestoreFor3D(
  spot: SleepSpot3D,
  hours: number,
  fatigue: number,
  drunk: boolean,
): { fatigueRestore: number; hpRestore: number; qualityMult: number; deepSleep: boolean } {
  const def = SLEEP_SPOT3D[spot];
  const deepSleep = fatigue >= SLEEP_DEEP_FATIGUE;
  const qualityMult = (deepSleep ? SLEEP_DEEP_MULT : 1) * (drunk ? SLEEP_DRUNK_MULT : 1);
  const scale = Math.max(0, hours) / SLEEP_FULL_NIGHT_HOURS;
  return {
    // Không hồi quá số mệt đang có.
    fatigueRestore: Math.min(fatigue, def.fatigue8h * scale * qualityMult),
    hpRestore: def.hp8h * scale * qualityMult,
    qualityMult,
    deepSleep,
  };
}

/** Roll giờ bị đánh thức (1-based, tính từ giờ ngủ đầu tiên):
 *  null = ngủ trọn tới giờ dậy dự định. Mỗi giờ, mỗi zombie trong
 *  30m có SLEEP_WOKEN_PER_ZOMBIE_PER_HOUR khả năng mò tới cửa. */
export function rollWokenHour3D(
  plannedHours: number,
  zombiesNear: number,
  rng: () => number = Math.random,
): number | null {
  if (zombiesNear <= 0 || plannedHours <= 0) return null;
  const perHour = 1 - Math.pow(1 - SLEEP_WOKEN_PER_ZOMBIE_PER_HOUR, Math.min(zombiesNear, 5));
  for (let h = 1; h <= plannedHours; h++) {
    if (rng() < perHour) return h;
  }
  return null;
}

export interface SleepCtx3D {
  spot: SleepSpot3D;
  plannedHours: number; // 4 | 6 | 8 (giờ người chơi chọn)
  startAbsMin: number; // phút game tuyệt đối lúc đi ngủ
  fatigue: number; // 0..100 lúc đi ngủ
  drunk: boolean; // uống bia/rượu trong 6 giờ game trước khi ngủ
  knox: boolean;
  bleeding: boolean;
  infectedWound: boolean;
  heardBangRecently: boolean;
  /** Hoảng loạn lúc đi ngủ (0–100, đợt 15 — panic thật từ
   *  panic3d; optional để caller cũ không truyền vẫn chạy). */
  panic?: number;
  zombiesNear: number; // zombie sống trong 30m quanh nhà/xe
  /** Giờ bị zombie SÁT xe đập tỉnh (1-based, đã roll trước ở
   *  caller qua carsleep3d.rollCarBangHour3D) — chỉ có nghĩa khi
   *  spot === 'vehicle'; null/undefined = không bị đập tỉnh. */
  carBangHour?: number | null;
  alarmHour: number | null; // giờ báo thức đã chọn (04–10), null = không báo thức
  roughNights: number; // số đêm sàn/xe liên tiếp trước đó
}

export interface SleepResult3D {
  sleptMinutes: number;
  sleptHours: number;
  wakeAbsMin: number;
  fatigueRestore: number;
  hpRestore: number;
  nightmare: boolean;
  woken: boolean;
  wokenHour: number | null;
  /** Bị đánh thức bởi gì: đập cửa/kính nhà ('door') hay đập cửa
   *  xe ('carBang'); null = không bị đánh thức. */
  wokenBy: 'door' | 'carBang' | null;
  alarmRang: boolean;
  sore: boolean;
  roughNightsAfter: number;
  qualityMult: number;
  deepSleep: boolean;
  drunk: boolean;
}

/** Giải 1 giấc ngủ: báo thức cắt giờ dậy trước, rồi ác mộng / bị
 *  đánh thức cắt sớm hơn nữa (sự kiện nào tới trước thì thắng;
 *  cùng giờ thì tiếng đập cửa thắng ác mộng; đập xe và đập cửa
 *  cùng giờ thì đập xe thắng — zombie đã ở sát xe). Mệt chỉ hồi
 *  theo số giờ ngủ THỰC, ác mộng cắt một nửa mệt hồi. */
export function resolveSleep3D(ctx: SleepCtx3D, rng: () => number = Math.random): SleepResult3D {
  let cappedHours = Math.max(1, Math.min(16, Math.floor(ctx.plannedHours)));
  let alarmRang = false;
  if (ctx.alarmHour !== null) {
    const wakeAt = alarmWakeAt(ctx.startAbsMin, ctx.alarmHour);
    const alarmHours = (wakeAt - ctx.startAbsMin) / 60;
    if (alarmHours <= cappedHours) {
      cappedHours = Math.max(1, Math.floor(alarmHours));
      alarmRang = true;
    }
  }
  const nightmareChance = nightmareChance3D(ctx);
  const nightmare = rng() < nightmareChance;
  // Ác mộng: tỉnh dậy ở nửa giấc (ít nhất 1 giờ sau khi ngủ).
  const nightmareHour = nightmare ? Math.max(1, Math.floor(cappedHours / 2)) : null;
  const wokenHour = rollWokenHour3D(cappedHours, ctx.zombiesNear, rng);
  // Đợt 6-carsleep: đập cửa xe (chỉ khi ngủ trong xe) — giờ đã roll
  // trước ở caller, lấy giờ sớm hơn trong hai loại đập cửa.
  const carBangHour = ctx.spot === 'vehicle' ? (ctx.carBangHour ?? null) : null;
  const bangHour = carBangHour !== null && (wokenHour === null || carBangHour <= wokenHour) ? carBangHour : wokenHour;
  const bangBy: 'door' | 'carBang' | null = bangHour === null ? null
    : carBangHour !== null && carBangHour <= (wokenHour ?? Infinity) ? 'carBang' : 'door';
  let sleptHours = cappedHours;
  let woken = false;
  let wokeByNightmare = false;
  if (bangHour !== null && (nightmareHour === null || bangHour <= nightmareHour)) {
    sleptHours = bangHour;
    woken = true;
  } else if (nightmareHour !== null) {
    sleptHours = nightmareHour;
    wokeByNightmare = true;
  }
  // Ngủ trọn tới báo thức mới tính là chuông reo (dậy sớm hơn thì
  // chuông chưa tới giờ).
  if (sleptHours < cappedHours) alarmRang = false;
  const restore = sleepRestoreFor3D(ctx.spot, sleptHours, ctx.fatigue, ctx.drunk);
  const fatigueRestore = wokeByNightmare ? restore.fatigueRestore / 2 : restore.fatigueRestore;
  // Đau cổ: roll theo GĐ58 (sàn 25% + 5%/đêm sàn liên tiếp, trần
  // +15%); ghế xe tính là đêm sàn (bề mặt tệ — lệch nhỏ so với
  // sleep.ts, ghi rõ: roughNightsAfterWake chỉ biết floor/ground).
  const soreBase = ctx.spot === 'floor' || ctx.spot === 'vehicle'
    ? soreChanceFor(ctx.spot === 'floor' ? 'floor' : 'ground', ctx.roughNights)
    : 0;
  const sore = soreBase > 0 && rng() < soreBase;
  const roughNightsAfter = ctx.spot === 'floor' || ctx.spot === 'vehicle'
    ? roughNightsAfterWake('floor', ctx.roughNights)
    : roughNightsAfterWake('bed', ctx.roughNights);
  return {
    sleptMinutes: sleptHours * 60,
    sleptHours,
    wakeAbsMin: ctx.startAbsMin + sleptHours * 60,
    fatigueRestore,
    hpRestore: restore.hpRestore,
    nightmare: wokeByNightmare,
    woken,
    wokenHour: woken ? bangHour : null,
    wokenBy: woken ? bangBy : null,
    alarmRang,
    sore,
    roughNightsAfter,
    qualityMult: restore.qualityMult,
    deepSleep: restore.deepSleep,
    drunk: ctx.drunk,
  };
}

// --- save ------------------------------------------------------------------
/** Cảnh báo khi báo thức nằm ngoài giấc đã chọn (đợt 24 smallfixes):
 *  báo thức đó sẽ bị loại lặng trong resolveSleep3D (alarmHours >
 *  cappedHours) nên người chơi dậy mà không hiểu vì sao chuông
 *  không reo. Chỉ cảnh báo, KHÔNG đổi luật ngủ: giấc vẫn dài như
 *  đã chọn, báo thức vẫn không reo. Trả null khi báo thức reo được
 *  (nằm trong giấc) hoặc không đặt báo thức. */
export function alarmWarning3D(startAbsMin: number, alarmHour: number | null, plannedHours: number): string | null {
  if (alarmHour === null) return null;
  const wakeAt = alarmWakeAt(startAbsMin, alarmHour);
  const capped = Math.max(1, Math.min(16, Math.floor(plannedHours)));
  if ((wakeAt - startAbsMin) / 60 <= capped) return null;
  // gameMinutes là số thực (đồng hồ trôi theo frame) nên startAbsMin
  // có phần lẻ — làm tròn trước khi tách giờ/phút, kẻo hiện
  // "10:1.3999999999999773" trong modal (bắt bằng mắt 2026-12-11).
  const wakeMin = Math.round(startAbsMin) + capped * 60;
  const hh = String(Math.floor((wakeMin % 1440) / 60)).padStart(2, '0');
  const mm = String(wakeMin % 60).padStart(2, '0');
  return `⚠️ Báo thức ${String(alarmHour).padStart(2, '0')}:00 nằm ngoài giấc ${capped} tiếng — sẽ không reo, dậy ${hh}:${mm}.`;
}

// --- save ------------------------------------------------------------------
/** loop7-sleep save: số đêm sàn/xe liên tiếp (đau cổ), mốc uống
 *  bia/rượu gần nhất (phút game tuyệt đối, null = chưa uống), giờ
 *  báo thức nhớ lần trước (04–10, null = chưa đặt), số đêm đã ngủ
 *  trong xe (đợt 6-carsleep — thống kê, hiện trong modal ngủ xe).
 *  Optional — save cũ không có thì chơi bình thường, KHÔNG bump version. */
export interface SleepSave3D {
  roughNights: number;
  drunkAtAbsMin: number | null;
  alarmHour: number | null;
  carNights: number;
}

export function freshSleepSave3D(): SleepSave3D {
  return { roughNights: 0, drunkAtAbsMin: null, alarmHour: null, carNights: 0 };
}

/** Sanitize a loaded save (old saves have no `sleep` field → fresh;
 *  số âm / giờ báo thức ngoài 04–10 thì bỏ). */
export function sleepSaveFromSave(v: SleepSave3D | undefined): SleepSave3D {
  if (!v || typeof v !== 'object') return freshSleepSave3D();
  const rn = Math.floor(v.roughNights);
  const drunk = typeof v.drunkAtAbsMin === 'number' && Number.isFinite(v.drunkAtAbsMin)
    ? Math.floor(v.drunkAtAbsMin)
    : null;
  const ah = v.alarmHour;
  const cn = Math.floor(v.carNights);
  return {
    roughNights: Number.isFinite(rn) && rn >= 0 ? rn : 0,
    drunkAtAbsMin: drunk,
    alarmHour: typeof ah === 'number' && Number.isInteger(ah) && ah >= 4 && ah <= 10 ? ah : null,
    carNights: Number.isFinite(cn) && cn >= 0 ? cn : 0,
  };
}

// --- Save fragment (S8) -----------------------------------------------------
// S8: field `sleep` (đêm sàn/xe liên tiếp + mốc uống rượu + giờ báo
// thức) sống ở đây, đăng ký ở boot trong main3d.ts (registerSleepSave)
// — thay cho payload inline trong saveGame + khối restore trong
// loadZone. Save cũ thiếu thì fresh (sanitize trong sleepSaveFromSave).
export interface SleepSaveHost {
  state(): SleepSave3D;
  setState(s: SleepSave3D): void;
}
export function registerSleepSave(): void {
  registerSaveFragment({
    id: 'sleep', keys: ['sleep'], phase: 'main',
    save: (ctx: SaveCtx) => ({ sleep: ctx.sleep!.state() }),
    restore: (data, ctx) => { ctx.sleep!.setState(sleepSaveFromSave(data.sleep as SleepSave3D | undefined)); },
  });
}
