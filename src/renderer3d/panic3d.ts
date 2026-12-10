// Hoảng loạn (panic) kiểu Project Zomboid B41/B42 — đợt 15.
// Lệch chuẩn lớn nhất còn lại của game 3D: trước đợt này không hề có
// state panic (chỉ 1 comment ở main3d "3D không có thanh panic"), thuốc
// chẹn beta chỉ tồn tại trong catalog 2D cũ, comment skills.ts khẳng
// định "+30 panic khi băng bó" nhưng không có panic để cộng, ác mộng
// sau ngủ dùng proxy Knox/mệt/đập cửa thay cho panic cao.
//
// Vanilla grounding (PZWiki "Panic" + "Beta Blockers" B41/B42, như
// src/skills.ts đã trích — nay nối thật, không còn là comment treo):
//   - Zombie đuổi theo ở gần làm panic tăng; panic yếu đi sát thương
//     cận chiến (và bắn — vanilla: panic làm tay run, giảm chính xác).
//     An toàn thì panic tự xả dần. Brave giảm một nửa cả tốc độ tăng
//     lẫn phạt; Cowardly tăng gấp rưỡi cả hai.
//   - Beta blockers: giảm panic ngay + xả nhanh trong 4 giờ game.
//   - Rượu: bớt hoảng loạn ngay một ít. Ngủ: xả một nửa.
//   - Hemophobic: hoảng sợ khi tự chữa vết thương (+30) và khi bị
//     thương mới (+15) — B42 +5 điểm (xem skills.ts GĐ60).
//   - Panic cao trước khi ngủ thì hay ác mộng (sleep3d dùng panic
//     thật, giữ các proxy cũ).
// Số liệu tăng/giảm theo phút game: tự chọn, ghi rõ — vanilla không
// công bố hệ số. Module thuần, không THREE/DOM (mẫu moodles3d.ts /
// lowhp3d.ts). Save qua fragment 'panic' (field optional, không bump
// v5 — save cũ không có thì panic 0).
import { registerSaveFragment, type SaveCtx, type SaveFragment } from './save3d';
import type { MoodleSev } from './moodles3d';

/** Mọi hằng số panic — 1 chỗ quyết, check node assert từng số. */
export const PANIC3D = {
  /** Ngưỡng 4 mức moodle (0–100). */
  mildAt: 25,
  moderateAt: 50,
  severeAt: 75,
  extremeAt: 90,
  /** Bán kính tính tăng: gần ≤ 8m, xa 8–20m, an toàn = không con nào
   *  trong 25m (đúng tầm nghe zombie gần — xem zombieAi3d). */
  closeRadiusM: 8,
  farRadiusM: 20,
  safeRadiusM: 25,
  /** Tăng / phút game: mỗi con gần +2,0, mỗi con xa +0,8, trần +6. */
  riseClosePerMin: 2.0,
  riseFarPerMin: 0.8,
  riseCapPerMin: 6,
  /** Máu < 25: +1/phút (hoảng vì sắp chết). */
  lowHpAt: 25,
  riseLowHpPerMin: 1.0,
  /** Đêm: +0,5/phút (tối thì sợ hơn — đúng vanilla: panic tăng
   *  nhanh hơn trong bóng tối). */
  riseNightPerMin: 0.5,
  /** Bị vây (≥ 5 con trong 20m): +1/phút. */
  surroundedMin: 5,
  riseSurroundedPerMin: 1.0,
  /** Giảm / phút game: an toàn tuyệt đối −4, chỉ còn zombie xa
   *  (20–25m) thì −0,5 (vẫn căng vì nghe tiếng). */
  decaySafePerMin: 4.0,
  decayNearPerMin: 0.5,
  /** Thuốc chẹn beta: giảm ngay −20, rồi xả thêm −6/phút trong
   *  4 giờ game (240 phút). */
  betaImmediateDrop: 20,
  betaDrainPerMin: 6.0,
  betaDurationMin: 240,
  /** Bia/rượu: −8 ngay. Thuốc chống trầm cảm: −10 ngay (vanilla
   *  xả Buồn bã — 3D chưa có chỉ số đó nên ánh xạ sang hoảng loạn,
   *  ghi rõ, không bịa thành thuốc khác). */
  alcoholDrop: 8,
  antidepressantDrop: 10,
  /** Ngủ dậy: panic còn một nửa. */
  sleepKeep: 0.5,
  /** Sợ máu (Hemophobic): tự chữa thương +30, bị thương mới +15. */
  hemoSelfTreatSpike: 30,
  hemoWoundedSpike: 15,
  /** Phạt gameplay tối đa ở panic 100: cận chiến −40%, bắn −30%. */
  meleePenaltyMax: 0.4,
  aimPenaltyMax: 0.3,
  /** Brave: tăng ×0,5 + phạt ×0,5. Cowardly: tăng ×1,5 + phạt ×1,5. */
  braveRiseMult: 0.5,
  cowardlyRiseMult: 1.5,
  bravePenaltyMult: 0.5,
  cowardlyPenaltyMult: 1.5,
} as const;

/** State hoảng loạn sống trong main3d (như sleepSave). */
export interface PanicSave3D {
  /** 0–100. */
  panic: number;
  /** Mốc tuyệt đối (phút game) thuốc chẹn beta hết tác dụng; null =
   *  không uống. */
  betaUntilAbsMin: number | null;
}

export function freshPanicSave3D(): PanicSave3D {
  return { panic: 0, betaUntilAbsMin: null };
}

/** Kẹp 0–100 (dùng cho tick theo phút game + mọi điểm ghi panic). */
export function clampPanic(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

/** Đọc save cũ: thiếu/sai thì 0 — không bao giờ crash load. */
export function panicSaveFromSave(v: unknown): PanicSave3D {
  const o = (v ?? {}) as Partial<PanicSave3D>;
  const beta = Number(o.betaUntilAbsMin);
  return {
    panic: clampPanic(Number(o.panic) || 0),
    betaUntilAbsMin: Number.isFinite(beta) ? beta : null,
  };
}

export type PanicLevel = 'none' | 'mild' | 'moderate' | 'severe' | 'extreme';

/** Mức hoảng loạn theo ngưỡng PANIC3D. */
export function panicLevelOf(panic: number): PanicLevel {
  if (panic >= PANIC3D.extremeAt) return 'extreme';
  if (panic >= PANIC3D.severeAt) return 'severe';
  if (panic >= PANIC3D.moderateAt) return 'moderate';
  if (panic >= PANIC3D.mildAt) return 'mild';
  return 'none';
}

export function panicLevelNameVi(level: PanicLevel): string {
  switch (level) {
    case 'mild': return 'Hoảng sợ nhẹ';
    case 'moderate': return 'Hoảng sợ';
    case 'severe': return 'Hoảng loạn nặng';
    case 'extreme': return 'Hoảng loạn cực độ';
    default: return 'Bình tĩnh';
  }
}

/** Đợt 17 — icon theo mức hoảng loạn (mức độ đọc được ngay trên ô,
 *  không cần hover tooltip): nhẹ 😨, vừa 😰, nặng 😱, cực độ 🥵. */
export function panicIconForLevel(level: PanicLevel): string {
  switch (level) {
    case 'mild': return '😨';
    case 'moderate': return '😰';
    case 'severe': return '😱';
    case 'extreme': return '🥵';
    default: return '😨';
  }
}

/** Mức moodle: nhẹ/vừa vàng, nặng/cực độ đỏ (như hunger/thirst). */
export function panicSev(panic: number): MoodleSev | null {
  const level = panicLevelOf(panic);
  if (level === 'none') return null;
  if (level === 'mild' || level === 'moderate') return 'warn';
  return 'bad';
}

/** Chỉ cực độ mới nhấp nháy (critical) như knox-terminal/low-hp. */
export function panicCritical(panic: number): boolean {
  return panicLevelOf(panic) === 'extreme';
}

/** Hệ số tăng panic theo trait (Brave ×0,5, Cowardly ×1,5). */
export function panicRiseMult(traits: readonly string[]): number {
  if (traits.includes('cowardly')) return PANIC3D.cowardlyRiseMult;
  if (traits.includes('brave')) return PANIC3D.braveRiseMult;
  return 1;
}

/** Hệ số phạt sát thương theo trait (Brave ×0,5, Cowardly ×1,5). */
export function panicPenaltyMult(traits: readonly string[]): number {
  if (traits.includes('cowardly')) return PANIC3D.cowardlyPenaltyMult;
  if (traits.includes('brave')) return PANIC3D.bravePenaltyMult;
  return 1;
}

export interface PanicTickInput {
  /** Zombie sống trong 8m. */
  close: number;
  /** Zombie sống trong 8–20m. */
  mid: number;
  /** Zombie sống trong 25m (để biết có an toàn tuyệt đối không). */
  near: number;
  /** Máu hiện tại (0–100). */
  hp: number;
  /** Đang là đêm. */
  night: boolean;
  /** Thuốc chẹn beta còn tác dụng. */
  betaActive: boolean;
  brave: boolean;
  cowardly: boolean;
}

/** Delta panic / 1 phút game (âm = giảm). An toàn tuyệt đối thì xả
 *  nhanh −4; chỉ còn zombie xa (20–25m) thì xả chậm −0,5; có zombie
 *  trong 20m thì tăng theo số lượng + khoảng cách, trần +6/phút,
 *  cộng máu thấp / đêm / bị vây; beta đang chạy thì trừ thêm −6
 *  (kể cả lúc an toàn — thuốc vẫn xả). */
export function panicTickPerMin(input: PanicTickInput): number {
  const traits = input.cowardly ? ['cowardly'] : input.brave ? ['brave'] : [];
  let delta: number;
  if (input.near <= 0) {
    delta = -PANIC3D.decaySafePerMin;
  } else if (input.close <= 0 && input.mid <= 0) {
    delta = -PANIC3D.decayNearPerMin;
  } else {
    const rise = Math.min(
      PANIC3D.riseCapPerMin,
      input.close * PANIC3D.riseClosePerMin + input.mid * PANIC3D.riseFarPerMin,
    ) * panicRiseMult(traits);
    delta = rise;
    if (input.hp < PANIC3D.lowHpAt) delta += PANIC3D.riseLowHpPerMin;
    if (input.night) delta += PANIC3D.riseNightPerMin;
    if (input.close + input.mid >= PANIC3D.surroundedMin) delta += PANIC3D.riseSurroundedPerMin;
  }
  if (input.betaActive) delta -= PANIC3D.betaDrainPerMin;
  return delta;
}

/** Hệ số sát thương cận chiến theo panic (1 = không phạt). */
export function panicMeleeMult(panic: number, traits: readonly string[]): number {
  return 1 - PANIC3D.meleePenaltyMax * (clampPanic(panic) / 100) * panicPenaltyMult(traits);
}

/** Hệ số sát thương/chính xác bắn súng theo panic (1 = không phạt). */
export function panicAimMult(panic: number, traits: readonly string[]): number {
  return 1 - PANIC3D.aimPenaltyMax * (clampPanic(panic) / 100) * panicPenaltyMult(traits);
}

/** Uống thuốc chẹn beta: giảm ngay −20 (phần xả dần theo giờ nằm ở
 *  panicTickPerMin qua betaActive — xem main3d). */
export function panicAfterBeta(panic: number): number {
  return clampPanic(panic - PANIC3D.betaImmediateDrop);
}

/** Uống bia/rượu: bớt hoảng loạn −8 ngay. */
export function panicAfterAlcohol(panic: number): number {
  return clampPanic(panic - PANIC3D.alcoholDrop);
}

/** Uống thuốc chống trầm cảm: bớt căng thẳng −10 ngay. */
export function panicAfterAntidepressant(panic: number): number {
  return clampPanic(panic - PANIC3D.antidepressantDrop);
}

/** Ngủ dậy: panic còn một nửa. */
export function panicAfterSleep(panic: number): number {
  return clampPanic(panic * PANIC3D.sleepKeep);
}

/** Tự băng bó / khử trùng vết thương: Sợ máu thì +30, không thì 0. */
export function panicAfterSelfTreatment(panic: number, hemophobic: boolean): number {
  return hemophobic ? clampPanic(panic + PANIC3D.hemoSelfTreatSpike) : clampPanic(panic);
}

/** Bị thương mới (thêm vết thương): Sợ máu thì +15, không thì 0. */
export function panicAfterWounded(panic: number, hemophobic: boolean): number {
  return hemophobic ? clampPanic(panic + PANIC3D.hemoWoundedSpike) : clampPanic(panic);
}

/** Host save cho main3d (mẫu SleepSaveHost). */
export interface PanicSaveHost {
  state(): PanicSave3D;
  setState(s: PanicSave3D): void;
}

export function createPanicSaveFragment(): SaveFragment {
  return {
    id: 'panic', keys: ['panic'], phase: 'main',
    save: (ctx: SaveCtx) => ({ panic: { ...ctx.panic!.state() } }),
    restore: (data, ctx) => {
      ctx.panic!.setState(panicSaveFromSave(data.panic));
    },
  };
}

export function registerPanicSave(): void {
  registerSaveFragment(createPanicSaveFragment());
}
