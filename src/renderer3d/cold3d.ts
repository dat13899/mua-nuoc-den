// Cảm lạnh vì ướt + lạnh 3D (đợt 2 — vòng lặp tính năng) — pure
// module, không THREE/DOM, để node-check được như power3d.ts.
//
// Theo LOGIC THẬT của Project Zomboid (B41/B42): người chơi ướt
// (đi mưa, lội nước) + lạnh (nhiệt độ cảm giác thấp, mặc không đủ
// ấm) thì có nguy cơ cảm lạnh. Cảm lạnh thì ho/hắt hơi — tiếng ho
// kéo zombie tới như tiếng ồn nhỏ (vanilla: ho/hắt hơi làm ồn,
// zombie nghe thấy); ốm thì yếu đi (hồi thể lực chậm, sốt nhẹ
// rút máu). Cảm không chữa + vẫn lạnh/ướt thì nặng thành viêm
// phổi — cần kháng sinh + nghỉ ngơi mới khỏi (vanilla: cảm khỏi
// khi giữ ấm + nghỉ ngơi; kháng sinh chữa viêm phổi là mở rộng
// của đợt này, ghi rõ — kháng sinh vốn đã chữa nhiễm trùng vết
// thương trong game).
//
// Cơ chế (số liệu cân bằng riêng cho 3D, ghi rõ từng số):
// - "Phơi nhiễm" (exposure 0..100): tích khi lạnh/ướt, giảm khi
//   ấm/khô. Đủ 100 thì mắc cảm lạnh.
// - Tích/giờ: ướt (≥50) + cảm giác <20°C: +6; ướt + cảm giác
//   <24°C: +3; thân nhiệt <36,5°C (kể cả khô): +3; thân nhiệt
//   <35,5°C (hạ thân nhiệt — survival đã rút máu dưới 35,3°C):
//   +10. Gần lửa/máy phát đang chạy: tích chậm một nửa; đang
//   ngủ: tích chậm một nửa (ngủ trong nhà/xe, xem confirmSleep).
// - Giảm/giờ (khi không tích): gần lửa 8, trong nhà 5, ngoài
//   trời khô 3; đang ngủ: giảm nhanh gấp đôi (nghỉ ngơi chữa cảm).
// - Cảm lạnh: ho 55%/giờ (ồn 12m), sốt rút 0,5 máu/giờ, hồi thể
//   lực ×0,7. Khỏi khi exposure về 0 (giữ ấm + khô + nghỉ).
// - Viêm phổi: cảm lạnh ≥24 giờ MÀ exposure vẫn ≥80 (vẫn lạnh/
//   ướt, không chữa) → viêm phổi. Ho 85%/giờ (ồn 18m), rút 1,5
//   máu/giờ, hồi thể lực ×0,4. Khỏi nhờ kháng sinh đang có tác
//   dụng (1 nhịp giờ) → lùi về cảm lạnh (exposure 50, đếm lại
//   giờ ốm từ 0); rồi khỏi hẳn như cảm thường.
// - Thuốc giảm đau: nén ho 4 giờ (không chữa bệnh, chỉ đỡ ồn —
//   như vanilla: giảm đau chỉ giảm triệu chứng).
//
// Nhiệt độ cảm giác (thật, không phải dự báo): trung bình tháng
// Hà Nội (seasonal3d) + dao động xác định ±2°C theo ngày, mưa
// −3°C, bão −2°C — cùng công thức radio3d forecast dùng, nhưng
// đây là ĐIỀU KIỆN THẬT lúc tick (mưa/bão thật), không phải tin
// dự báo (tin có thể sai 15% với mưa).
//
// Tick: block giờ 'cold' trong clock registry (sau 'power',
// trước 'zombiepop'; block 'carparts' đứng sau zombiepop). Ngủ không chạy
// runHourlyTick nên confirmSleep gọi advanceColdForSleep riêng
// theo số giờ ngủ THỰC (ngủ ấm/khô = đường chữa chính).
//
// Save: field optional `cold` qua save registry S8, không bump
// v5; save cũ thiếu field thì khỏe mạnh mặc định.

import { onHour, type HourlyCtx } from './clock3d';
import { ambientCForMonth, gameDateForDay } from './seasonal3d';
import { registerSaveFragment, type SaveCtx } from './save3d';

export type ColdStage = 'none' | 'cold' | 'pneumonia';

export const COLD_STAGE_NAME: Record<ColdStage, string> = {
  none: 'Khỏe mạnh',
  cold: 'Cảm lạnh',
  pneumonia: 'Viêm phổi',
};

export interface Cold3DState {
  /** 0..100 — tích khi lạnh/ướt, giảm khi ấm/khô. */
  exposure: number;
  stage: ColdStage;
  /** phút game tuyệt đối lúc vào giai đoạn hiện tại */
  stageStartMin: number;
  /** số giờ đã ốm (cảm lạnh hoặc viêm phổi) */
  sickHours: number;
  /** phút game tuyệt đối tới lúc hết nén ho (thuốc giảm đau) */
  coughSuppressUntilMin: number;
}

export function freshCold3d(): Cold3DState {
  return { exposure: 0, stage: 'none', stageStartMin: 0, sickHours: 0, coughSuppressUntilMin: 0 };
}

export const COLD3D = {
  /** exposure đủ ngưỡng này thì mắc cảm lạnh. */
  catchAt: 100,
  /** exposure lúc vừa mắc cảm (còn ướt nên chưa khỏi ngay). */
  catchExposure: 60,
  /** exposure lúc viêm phổi lùi về cảm nhờ kháng sinh. */
  pneumoniaCuredExposure: 50,
  /** ướt từ ngưỡng này mới tính là "ướt" để tích phơi nhiễm. */
  wetThreshold: 50,
  /** cảm giác dưới ngưỡng này + ướt = lạnh (tích nhanh). */
  coldFeelsLikeC: 20,
  /** cảm giác dưới ngưỡng này + ướt = mát lạnh (tích chậm). */
  coolFeelsLikeC: 24,
  /** thân nhiệt dưới ngưỡng này = đang rét (tích cả khi khô). */
  chilledTempC: 36.5,
  /** thân nhiệt dưới ngưỡng này = hạ thân nhiệt (tích rất nhanh). */
  hypothermiaTempC: 35.5,
  /** Tích/giờ: ướt + lạnh. */
  buildWetCold: 6,
  /** Tích/giờ: ướt + mát lạnh. */
  buildWetCool: 3,
  /** Tích/giờ: thân nhiệt thấp (kể cả khô). */
  buildChilled: 3,
  /** Tích/giờ: hạ thân nhiệt. */
  buildHypothermia: 10,
  /** Gần lửa/máy phát: tích chậm bấy nhiêu lần. */
  nearHeatBuildMult: 0.5,
  /** Đang ngủ: tích chậm bấy nhiêu lần. */
  sleepingBuildMult: 0.5,
  /** Giảm/giờ khi không tích: gần lửa. */
  decayNearHeat: 8,
  /** Giảm/giờ khi không tích: trong nhà (khô). */
  decayIndoors: 5,
  /** Giảm/giờ khi không tích: ngoài trời khô. */
  decayOutdoors: 3,
  /** Đang ngủ: giảm nhanh bấy nhiêu lần (nghỉ ngơi chữa cảm). */
  sleepingDecayMult: 2,
  /** Cảm lạnh: số giờ ốm + exposure cao thì thành viêm phổi. */
  pneumoniaSickHours: 24,
  pneumoniaExposureAt: 80,
  /** Ho: xác suất /giờ (cảm lạnh / viêm phổi). */
  coughChance: { cold: 0.55, pneumonia: 0.85 } as Record<'cold' | 'pneumonia', number>,
  /** Ho: bán kính ồn (m) — zombie nghe thấy (combat.alert). */
  coughRadius: { cold: 12, pneumonia: 18 } as Record<'cold' | 'pneumonia', number>,
  /** Sốt: máu rút /giờ. */
  hpDrainPerHour: { cold: 0.5, pneumonia: 1.5 } as Record<'cold' | 'pneumonia', number>,
  /** Hồi thể lực nhân với hệ số này khi ốm (main3d áp ở 2 chỗ hồi). */
  staminaRegenMult: { none: 1, cold: 0.7, pneumonia: 0.4 } as Record<ColdStage, number>,
  /** Thuốc giảm đau nén ho bấy nhiêu phút game. */
  painkillerSuppressMin: 4 * 60,
} as const;

/** Nhiệt độ cảm giác THẬT (°C) của ngày `day`: trung bình tháng Hà
 *  Nội + dao động xác định ±2°C theo ngày, mưa −3°C, bão −2°C.
 *  Dao động hash ngày: ((day × 2654435761) % 5) − 2 — xác định,
 *  không Math.random (save/load + check lặp lại được). */
export function feelsLikeCForDay(day: number, raining: boolean, storm: boolean): number {
  const gd = gameDateForDay(day);
  const hashVar = ((Math.max(1, Math.floor(day)) * 2654435761) % 5) - 2;
  return ambientCForMonth(gd.month) + hashVar - (raining ? 3 : 0) - (storm ? 2 : 0);
}

/** Hệ số hồi thể lực theo giai đoạn ốm (main3d áp ở 2 chỗ hồi). */
export function staminaRegenMultForStage(stage: ColdStage): number {
  return COLD3D.staminaRegenMult[stage];
}

/** Text HUD cho trạng thái cảm (syncHud gắn vào dòng môi trường). */
export function coldHudText(s: Cold3DState): string {
  if (s.stage === 'pneumonia') return '🫁 Viêm phổi!';
  if (s.stage === 'cold') return '🤧 Cảm lạnh';
  if (s.exposure >= 60) return '🥶 Đang rét';
  return '';
}

export type ColdEvent = 'caught' | 'recovered' | 'pneumonia' | 'pneumoniaCured';

/** Toast cho từng sự kiện chuyển giai đoạn (wording pin ở check). */
export function coldEventToast(e: ColdEvent): string {
  switch (e) {
    case 'caught':
      return '🤧 Bạn đã bị cảm lạnh! Ho sẽ kéo zombie tới — giữ ấm, ở gần lửa và nghỉ ngơi để khỏi.';
    case 'recovered':
      return '😊 Đã khỏi cảm lạnh! Cơ thể ấm lại rồi.';
    case 'pneumonia':
      return '🫁 Cảm lạnh đã thành VIÊM PHỔI! Ho dữ dội, rút máu nhanh — uống KHÁNG SINH + nghỉ ngơi ngay!';
    case 'pneumoniaCured':
      return '💊 Kháng sinh đang phát huy tác dụng — viêm phổi đỡ dần, còn cảm lạnh nhẹ.';
  }
}

/** Toast khi ho (chỉ toast khi ho thật sự xảy ra, tối đa 1 lần/giờ). */
export function coldCoughToast(stage: ColdStage): string {
  return stage === 'pneumonia'
    ? '🤧🤧 Bạn ho dữ dội… zombie gần đó nghe thấy!'
    : '🤧 Bạn ho sù sụ… tiếng ho có thể kéo zombie tới!';
}

export interface ColdEnv {
  /** độ ướt 0..100 (deep.wetness) */
  wetness: number;
  /** thân nhiệt °C (deep.tempC) */
  bodyTempC: number;
  /** nhiệt độ cảm giác thật °C (feelsLikeCForDay) */
  feelsLikeC: number;
  /** gần lửa trại / lửa / máy phát đang chạy */
  nearHeat: boolean;
  /** đang trong nhà (currentBuilding >= 0) */
  indoors: boolean;
  /** đang ngủ (chỉ đường ngủ gọi) */
  sleeping: boolean;
  /** kháng sinh còn tác dụng lúc mốc phút đó không */
  onAntibiotics: (nowMin: number) => boolean;
  /** phút game tuyệt đối lúc bắt đầu nhịp */
  nowMin: number;
}

export interface ColdTickResult {
  /** máu thay đổi trong nhịp (âm = sốt rút máu) */
  hpDelta: number;
  /** true = đã ho trong nhịp này (host phát tiếng ồn) */
  coughed: boolean;
  /** bán kính ồn của cơn ho (chỉ có nghĩa khi coughed) */
  coughRadius: number;
  /** sự kiện chuyển giai đoạn trong nhịp (caller toast từng cái) */
  events: ColdEvent[];
}

/** Tích phơi nhiễm 1 giờ: trả số điểm tích (>0) hoặc 0 khi điều
 *  kiện không đủ lạnh/ướt để tích. Gần lửa / đang ngủ làm chậm. */
export function coldExposureBuildPerHour(env: ColdEnv): number {
  const wet = env.wetness >= COLD3D.wetThreshold;
  let build = 0;
  if (env.bodyTempC < COLD3D.hypothermiaTempC) build = Math.max(build, COLD3D.buildHypothermia);
  else if (env.bodyTempC < COLD3D.chilledTempC) build = Math.max(build, COLD3D.buildChilled);
  if (wet && env.feelsLikeC < COLD3D.coldFeelsLikeC) build = Math.max(build, COLD3D.buildWetCold);
  else if (wet && env.feelsLikeC < COLD3D.coolFeelsLikeC) build = Math.max(build, COLD3D.buildWetCool);
  if (build <= 0) return 0;
  if (env.nearHeat) build *= COLD3D.nearHeatBuildMult;
  if (env.sleeping) build *= COLD3D.sleepingBuildMult;
  return build;
}

/** Giảm phơi nhiễm 1 giờ khi không tích: gần lửa > trong nhà >
 *  ngoài trời; đang ngủ giảm nhanh gấp đôi. */
export function coldExposureDecayPerHour(env: ColdEnv): number {
  const base = env.nearHeat ? COLD3D.decayNearHeat : env.indoors ? COLD3D.decayIndoors : COLD3D.decayOutdoors;
  return base * (env.sleeping ? COLD3D.sleepingDecayMult : 1);
}

/** Tiến thời gian cảm lạnh thêm `hours` giờ game (chia nhỏ từng
 *  giờ để roll ho / đổi giai đoạn đúng nhịp như advanceMedical).
 *  `env.nowMin` là mốc đầu nhịp; kháng sinh kiểm theo từng giờ. */
export function tickCold3d(
  s: Cold3DState,
  hours: number,
  env: ColdEnv,
  rng: () => number = Math.random,
): ColdTickResult {
  const result: ColdTickResult = { hpDelta: 0, coughed: false, coughRadius: 0, events: [] };
  let remaining = Math.max(0, hours);
  let nowMin = env.nowMin;
  while (remaining > 0) {
    const step = Math.min(1, remaining);
    const hourEnv: ColdEnv = { ...env, nowMin };
    // --- kháng sinh chữa viêm phổi: 1 nhịp giờ có tác dụng là đỡ ---
    if (s.stage === 'pneumonia' && env.onAntibiotics(nowMin)) {
      s.stage = 'cold';
      s.stageStartMin = nowMin;
      s.exposure = COLD3D.pneumoniaCuredExposure;
      s.sickHours = 0;
      result.events.push('pneumoniaCured');
    }
    // --- phơi nhiễm: tích hoặc giảm ---
    const build = coldExposureBuildPerHour(hourEnv) * step;
    if (build > 0) {
      s.exposure = Math.min(100, s.exposure + build);
    } else {
      s.exposure = Math.max(0, s.exposure - coldExposureDecayPerHour(hourEnv) * step);
    }
    // --- mắc cảm lạnh ---
    if (s.stage === 'none' && s.exposure >= COLD3D.catchAt) {
      s.stage = 'cold';
      s.stageStartMin = nowMin;
      s.sickHours = 0;
      s.exposure = COLD3D.catchExposure;
      result.events.push('caught');
    }
    // --- đang ốm: đếm giờ ốm, ho, sốt ---
    if (s.stage !== 'none') {
      s.sickHours += step;
      result.hpDelta -= COLD3D.hpDrainPerHour[s.stage] * step;
      // Ho: roll theo giờ (nhân với step khi nhịp lẻ); thuốc giảm
      // đau nén ho tới coughSuppressUntilMin thì không ho.
      const suppressed = nowMin < s.coughSuppressUntilMin;
      if (!suppressed && rng() < COLD3D.coughChance[s.stage] * step) {
        result.coughed = true;
        result.coughRadius = COLD3D.coughRadius[s.stage];
      }
      // Viêm phổi: cảm ≥24h mà exposure vẫn ≥80 (không chữa, vẫn
      // lạnh/ướt) thì nặng lên.
      if (
        s.stage === 'cold' &&
        s.sickHours >= COLD3D.pneumoniaSickHours &&
        s.exposure >= COLD3D.pneumoniaExposureAt
      ) {
        s.stage = 'pneumonia';
        s.stageStartMin = nowMin;
        result.events.push('pneumonia');
      }
      // Khỏi hẳn: exposure về 0 (giữ ấm + khô + nghỉ đủ).
      if (s.stage === 'cold' && s.exposure <= 0) {
        s.stage = 'none';
        s.stageStartMin = nowMin;
        s.sickHours = 0;
        result.events.push('recovered');
      }
    }
    nowMin += step * 60;
    remaining -= step;
  }
  return result;
}

/** Ngủ: tiến cảm lạnh theo số giờ ngủ THỰC (confirmSleep gọi —
 *  ngủ không chạy runHourlyTick nên tick riêng; ngủ ấm/khô là
 *  đường chữa chính: tích chậm một nửa, giảm nhanh gấp đôi). */
export function advanceColdForSleep(
  s: Cold3DState,
  hours: number,
  env: Omit<ColdEnv, 'sleeping'>,
  rng: () => number = Math.random,
): ColdTickResult {
  return tickCold3d(s, hours, { ...env, sleeping: true }, rng);
}

// --- Hourly (S7): block 'cold' — sau 'power', trước 'zombiepop' --------

/** Những gì block giờ cảm lạnh cần từ thế giới game. */
export interface ColdHourlyHost {
  /** trạng thái cảm sống (đối tượng giữ tham chiếu, tick sửa tại chỗ) */
  cold(): Cold3DState;
  wetness(): number;
  bodyTempC(): number;
  raining(): boolean;
  stormToday(): boolean;
  nearHeat(): boolean;
  indoors(): boolean;
  onAntibiotics(nowMin: number): boolean;
  /** phát tiếng ho (combat.alert) để zombie nghe thấy */
  cough(radius: number): void;
  /** áp máu thay đổi (sốt rút máu) */
  addHp(delta: number): void;
  /** cập nhật hệ số hồi thể lực theo giai đoạn ốm */
  setStaminaMult(m: number): void;
}

/** Đăng ký block giờ 'cold': 1 nhịp/giờ game. Ho thì phát ồn qua
 *  host + toast; chuyển giai đoạn thì toast wording của module. */
export function registerColdHourly(): void {
  onHour((ctx: HourlyCtx) => {
    const h = ctx.cold;
    if (!h) return;
    const s = h.cold();
    const r = tickCold3d(s, 1, {
      wetness: h.wetness(),
      bodyTempC: h.bodyTempC(),
      feelsLikeC: feelsLikeCForDay(ctx.day, h.raining(), h.stormToday()),
      nearHeat: h.nearHeat(),
      indoors: h.indoors(),
      sleeping: false,
      onAntibiotics: (m) => h.onAntibiotics(m),
      nowMin: ctx.nowAbsMin,
    });
    if (r.hpDelta !== 0) h.addHp(r.hpDelta);
    h.setStaminaMult(staminaRegenMultForStage(s.stage));
    for (const e of r.events) ctx.toast(coldEventToast(e));
    if (r.coughed) {
      h.cough(r.coughRadius);
      ctx.toast(coldCoughToast(s.stage));
    }
  }, { id: 'cold' });
}

// --- Save fragment (S8) -----------------------------------------------------

/** Serialise để save (field `cold`, optional, không bump v5). */
export function serializeColdSave(s: Cold3DState): Cold3DState {
  return {
    exposure: s.exposure,
    stage: s.stage,
    stageStartMin: s.stageStartMin,
    sickHours: s.sickHours,
    coughSuppressUntilMin: s.coughSuppressUntilMin,
  };
}

/** Parse field `cold` của save cũ/mới: số kẹp trong khoảng, stage
 *  lạ → khỏe mạnh; save cũ thiếu field thì khỏe mạnh mặc định. */
export function parseColdSave(value: unknown): Cold3DState {
  const fresh = freshCold3d();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fresh;
  const v = value as Partial<Cold3DState>;
  fresh.exposure = typeof v.exposure === 'number' && Number.isFinite(v.exposure)
    ? Math.min(100, Math.max(0, v.exposure)) : 0;
  fresh.stage = v.stage === 'cold' || v.stage === 'pneumonia' ? v.stage : 'none';
  fresh.stageStartMin = typeof v.stageStartMin === 'number' && Number.isFinite(v.stageStartMin)
    ? Math.max(0, Math.floor(v.stageStartMin)) : 0;
  fresh.sickHours = typeof v.sickHours === 'number' && Number.isFinite(v.sickHours)
    ? Math.max(0, v.sickHours) : 0;
  fresh.coughSuppressUntilMin = typeof v.coughSuppressUntilMin === 'number' && Number.isFinite(v.coughSuppressUntilMin)
    ? Math.max(0, Math.floor(v.coughSuppressUntilMin)) : 0;
  if (fresh.stage === 'none') fresh.sickHours = 0;
  return fresh;
}

export interface ColdSaveHost {
  cold(): Cold3DState;
  setCold(s: Cold3DState): void;
}

export function registerColdSave(): void {
  registerSaveFragment({
    id: 'cold', keys: ['cold'], phase: 'main',
    save: (ctx: SaveCtx) => ({ cold: serializeColdSave(ctx.cold!.cold()) }),
    restore: (data, ctx) => {
      const h = ctx.cold!;
      h.setCold(parseColdSave(data.cold));
    },
  });
}
