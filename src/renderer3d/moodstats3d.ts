// Chỉ số cảm xúc kiểu Project Zomboid B41/B42 — đợt 16.
// Trước đợt này 3D không có stat buồn bã/chán/stress nào (grep
// `boredom|unhappy|sadness|stress` chỉ trúng comment + file 2D legacy
// src/items.ts:236-237, src/press.ts:7-11); thuốc chống trầm cảm chỉ
// là ánh xạ tạm sang hoảng loạn −10 (main3d.ts:542, panic3d.ts:62);
// không có lý do gameplay để đọc sách/báo/xem TV ngoài XP sách,
// không có cơ chế "ở một mình lâu thì chán → buồn → làm việc kém".
//
// Vanilla grounding (PZWiki "Unhappiness" + "Boredom" + "Stress"
// B41/B42 — vanilla không công bố hệ số nên số tăng/giảm theo phút
// game dưới đây là tự chọn, ghi rõ):
//   - Buồn bã (Unhappiness): tăng khi ở trong nhà lâu không làm
//     gì, trời mưa dài, đói/khát kéo dài, chán cao đẩy lên; giảm khi
//     đọc sách/báo, nghe radio, uống rượu, hút thuốc, ngủ. Buồn cao
//     thì hồi máu chậm + nhận XP ít hơn.
//   - Chán (Boredom): tăng khi không làm gì / không đổi hoạt động
//     (đứng yên một chỗ), trong nhà chán nhanh hơn ngoài trời; giảm
//     khi đọc sách/báo, xem TV, nghe radio, làm việc (di chuyển /
//     dùng đồ / tương tác). Chán ≥ 50 đẩy Buồn bã lên.
//   - Stress: tăng khi zombie gần / bị vây / máu thấp / ban đêm —
//     nối với panic đã có nhưng là stat riêng; giảm khi an toàn,
//     ngủ, uống rượu, hút thuốc. Stress cao thì bắn kém chính xác
//     (tay run như panic) + đẩy panic lên khi ≥ 50.
//   - Thuốc chống trầm cảm (antidepressants): vanilla xả Buồn bã —
//     nay giảm Buồn bã thật −25, không còn ánh xạ sang panic.
//   - TV: nội thất kind 'tv' đã có từ GĐ8 (Life and Living) — xem
//     được khi có điện (lưới quận hoặc máy phát gần nhà), 30 phút
//     game 1 chương trình, xong +15 XP kỹ năng theo chương trình.
//   - Smoker: trait chưa có trong 3D (chỉ có ở skills.ts 2D) nên
//     hút thuốc giảm stress nhẹ cho mọi người, ghi rõ là đơn giản
//     hóa — không bịa trait.
// Số liệu theo phút game. Module thuần, không THREE/DOM (mẫu
// panic3d.ts / moodles3d.ts). Save qua fragment 'moodstats' (field
// optional, không bump v5 — save cũ không có thì 0).
import { registerInteract, type InteractCtx } from './interact3d';
import { absoluteGameMinutes } from './medical3d';
import type { MoodleSev } from './moodles3d';
import { registerSaveFragment, type SaveCtx, type SaveFragment } from './save3d';
import type { SkillKey } from './survival3d';

/** Mọi hằng số moodstats — 1 chỗ quyết, check node assert từng số. */
export const MOODSTATS3D = {
  /** Ngưỡng 4 mức moodle (0–100) — giống panic cho đồng nhất. */
  mildAt: 25,
  moderateAt: 50,
  severeAt: 75,
  extremeAt: 90,
  /** Bán kính tính stress: gần ≤ 8m, xa 8–20m, an toàn = không con
   *  nào trong 25m (đúng tầm panic — xem panic3d.ts). */
  closeRadiusM: 8,
  farRadiusM: 20,
  safeRadiusM: 25,
  /** Chán / phút game: đứng yên trong nhà +0,5, ngoài trời +0,2;
   *  đang làm gì thì −0,5. */
  boredomIdleIndoorPerMin: 0.5,
  boredomIdleOutdoorPerMin: 0.2,
  boredomActiveDecayPerMin: 0.5,
  /** Chán ≥ 50 đẩy Buồn bã +0,2/phút. */
  boredomPushUnhappyAt: 50,
  boredomPushUnhappyPerMin: 0.2,
  /** Buồn bã / phút game: đứng yên trong nhà +0,15, mưa ngoài
   *  trời +0,15, đói (< 30) +0,1, khát (< 30) +0,1; không có
   *  nguồn tăng nào thì −0,2. */
  unhappyIdleIndoorPerMin: 0.15,
  unhappyRainPerMin: 0.15,
  unhappyHungryPerMin: 0.1,
  unhappyThirstyPerMin: 0.1,
  unhappyDecayPerMin: 0.2,
  hungryAt: 30,
  thirstyAt: 30,
  /** Stress / phút game: mỗi con gần +1,5, mỗi con xa +0,5, trần
   *  +6; máu < 25 +0,5; đêm +0,2. An toàn tuyệt đối −2, chỉ còn
   *  zombie xa (20–25m) thì −0,5. */
  stressClosePerMin: 1.5,
  stressMidPerMin: 0.5,
  stressRiseCapPerMin: 6,
  stressLowHpAt: 25,
  stressLowHpPerMin: 0.5,
  stressNightPerMin: 0.2,
  stressDecaySafePerMin: 2.0,
  stressDecayNearPerMin: 0.5,
  /** Stress ≥ 50 đẩy panic +0,5/phút (xem tick ở main3d). */
  stressPanicPushAt: 50,
  stressPanicPushPerMin: 0.5,
  /** Giảm ngay khi uống rượu: stress −5, buồn −5 (vanilla: alcohol
   *  giảm cả panic lẫn stress). */
  alcoholStressDrop: 5,
  alcoholUnhappyDrop: 5,
  /** Hút 1 điếu: stress −5, buồn −2, chán −2. */
  cigaretteStressDrop: 5,
  cigaretteUnhappyDrop: 2,
  cigaretteBoredomDrop: 2,
  /** Thuốc chống trầm cảm: buồn −25 ngay (vanilla xả Unhappy). */
  antidepressantUnhappyDrop: 25,
  /** Đọc sách kỹ năng 1 buổi: chán −0,25/phút đọc (≈ −15/buổi
   *  60 phút), buồn −0,13/phút (≈ −8/buổi). Sách thường đọc lướt
   *  tính 30 phút. */
  readBoredomPerMin: 0.25,
  readUnhappyPerMin: 0.13,
  readGenericMinutes: 30,
  /** Đọc báo/tạp chí (tốn 1 tờ): chán −15, buồn −10. */
  pressBoredomDrop: 15,
  pressUnhappyDrop: 10,
  /** Nghe radio / phút game: chán −0,3, buồn −0,1. */
  radioBoredomPerMin: 0.3,
  radioUnhappyPerMin: 0.1,
  /** Xem TV / phút game: chán −0,8, buồn −0,3; 1 chương trình
   *  30 phút game, xong +15 XP kỹ năng theo chương trình. */
  tvBoredomPerMin: 0.8,
  tvUnhappyPerMin: 0.3,
  tvShowMinutes: 30,
  tvShowXp: 15,
  /** Ngủ dậy: stress còn một nửa, buồn −10. */
  sleepStressKeep: 0.5,
  sleepUnhappyDrop: 10,
  /** Phạt gameplay tối đa ở 100: XP ×0,75 (buồn), hồi máu ×0,5
   *  (buồn), bắn ×0,70 (stress — cùng cỡ phạt bắn của panic). */
  xpPenaltyMax: 0.25,
  healPenaltyMax: 0.5,
  aimPenaltyMax: 0.3,
  /** [E] xem TV: priority 94 (trống — forage 95, electric-fence
   *  93), group 'shelter', bán kính 2,8m (như tủ). */
  tvPriority: 94,
  tvReachM: 2.8,
  /** Rời khỏi TV quá 2,5m thì dừng xem (như câu cá). */
  tvLeaveDistM: 2.5,
} as const;

/** State 3 chỉ số cảm xúc sống trong main3d (như panicSave). */
export interface MoodStatsSave3D {
  /** 0–100: Buồn bã. */
  unhappy: number;
  /** 0–100: Chán. */
  boredom: number;
  /** 0–100: Stress. */
  stress: number;
}

export function freshMoodStatsSave3D(): MoodStatsSave3D {
  return { unhappy: 0, boredom: 0, stress: 0 };
}

/** Kẹp 0–100 (dùng cho tick theo phút game + mọi điểm ghi mood). */
export function clampMood(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

/** Đọc save cũ: thiếu/sai thì 0 — không bao giờ crash load. */
export function moodStatsSaveFromSave(v: unknown): MoodStatsSave3D {
  const o = (v ?? {}) as Partial<MoodStatsSave3D>;
  return {
    unhappy: clampMood(Number(o.unhappy) || 0),
    boredom: clampMood(Number(o.boredom) || 0),
    stress: clampMood(Number(o.stress) || 0),
  };
}

export type MoodKind = 'unhappy' | 'bored' | 'stressed';
export type MoodLevel = 'none' | 'mild' | 'moderate' | 'severe' | 'extreme';

/** Mức cảm xúc theo ngưỡng MOODSTATS3D (giống panic). */
export function moodLevelOf(v: number): MoodLevel {
  if (v >= MOODSTATS3D.extremeAt) return 'extreme';
  if (v >= MOODSTATS3D.severeAt) return 'severe';
  if (v >= MOODSTATS3D.moderateAt) return 'moderate';
  if (v >= MOODSTATS3D.mildAt) return 'mild';
  return 'none';
}

export function moodLevelNameVi(kind: MoodKind, level: MoodLevel): string {
  switch (kind) {
    case 'unhappy':
      switch (level) {
        case 'mild': return 'Buồn nhẹ';
        case 'moderate': return 'Buồn bã';
        case 'severe': return 'Buồn nặng';
        case 'extreme': return 'Trầm cảm';
        default: return 'Vui vẻ';
      }
    case 'bored':
      switch (level) {
        case 'mild': return 'Chán nhẹ';
        case 'moderate': return 'Chán';
        case 'severe': return 'Chán nặng';
        case 'extreme': return 'Chán cực độ';
        default: return 'Hứng thú';
      }
    case 'stressed':
      switch (level) {
        case 'mild': return 'Căng thẳng nhẹ';
        case 'moderate': return 'Căng thẳng';
        case 'severe': return 'Căng thẳng nặng';
        case 'extreme': return 'Căng thẳng cực độ';
        default: return 'Thư giãn';
      }
  }
}

/** Đợt 17 — icon theo mức cảm xúc (mỗi stat 1 bộ riêng, mức độ đọc
 *  được ngay trên ô, không cần hover tooltip):
 *  Buồn bã 😞/😟/😢/😭, Chán 🥱/😑/😪/😴, Căng thẳng 😬/😓/😰/🤯. */
export function moodIconForLevel(kind: MoodKind, level: MoodLevel): string {
  switch (kind) {
    case 'unhappy':
      switch (level) {
        case 'mild': return '😞';
        case 'moderate': return '😟';
        case 'severe': return '😢';
        case 'extreme': return '😭';
        default: return '😞';
      }
    case 'bored':
      switch (level) {
        case 'mild': return '🥱';
        case 'moderate': return '😑';
        case 'severe': return '😪';
        case 'extreme': return '😴';
        default: return '🥱';
      }
    case 'stressed':
      switch (level) {
        case 'mild': return '😬';
        case 'moderate': return '😓';
        case 'severe': return '😰';
        case 'extreme': return '🤯';
        default: return '😬';
      }
  }
}

/** Mức moodle: nhẹ/vừa vàng, nặng/cực độ đỏ (như panic). */
export function moodSev(v: number): MoodleSev | null {
  const level = moodLevelOf(v);
  if (level === 'none') return null;
  if (level === 'mild' || level === 'moderate') return 'warn';
  return 'bad';
}

/** Chỉ cực độ mới nhấp nháy (critical) như panic/knox-terminal. */
export function moodCritical(v: number): boolean {
  return moodLevelOf(v) === 'extreme';
}

export interface MoodTickInput {
  /** Không hoạt động gì trong phút này (đứng yên — không di
   *  chuyển, không dùng đồ, không [E]). */
  idle: boolean;
  /** Đang trong nhà (currentBuilding >= 0). */
  indoors: boolean;
  /** Đang mưa. */
  raining: boolean;
  /** Đói hiện tại (0–100). */
  food: number;
  /** Khát hiện tại (0–100). */
  water: number;
  /** Chán hiện tại (để biết có đẩy Buồn bã không). */
  boredom: number;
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
  /** Đang nghe radio (radio.listening). */
  listeningRadio: boolean;
  /** Đang xem TV (phiên xem đang chạy). */
  watchingTv: boolean;
}

export interface MoodTickDelta {
  unhappy: number;
  boredom: number;
  stress: number;
}

/** Delta 3 chỉ số / 1 phút game (âm = giảm). Chán: đứng yên trong
 *  nhà +0,5 / ngoài trời +0,2, làm gì thì −0,5; nghe radio −0,3,
 *  xem TV −0,8 thêm. Buồn: đứng yên trong nhà +0,15, mưa ngoài
 *  trời +0,15, đói/khát kéo dài +0,1 mỗi cái, chán ≥ 50 +0,2; không
 *  có nguồn tăng nào thì −0,2; nghe radio −0,1, xem TV −0,3 thêm.
 *  Stress: như panic thu nhỏ (gần +1,5/con, xa +0,5/con, trần +6,
 *  máu thấp +0,5, đêm +0,2; an toàn −2, chỉ còn zombie xa −0,5). */
export function moodTickPerMin(input: MoodTickInput): MoodTickDelta {
  let boredom: number;
  if (input.idle) {
    boredom = input.indoors ? MOODSTATS3D.boredomIdleIndoorPerMin : MOODSTATS3D.boredomIdleOutdoorPerMin;
  } else {
    boredom = -MOODSTATS3D.boredomActiveDecayPerMin;
  }
  if (input.listeningRadio) boredom -= MOODSTATS3D.radioBoredomPerMin;
  if (input.watchingTv) boredom -= MOODSTATS3D.tvBoredomPerMin;

  let unhappy = 0;
  if (input.idle && input.indoors) unhappy += MOODSTATS3D.unhappyIdleIndoorPerMin;
  if (input.raining && !input.indoors) unhappy += MOODSTATS3D.unhappyRainPerMin;
  if (input.food < MOODSTATS3D.hungryAt) unhappy += MOODSTATS3D.unhappyHungryPerMin;
  if (input.water < MOODSTATS3D.thirstyAt) unhappy += MOODSTATS3D.unhappyThirstyPerMin;
  if (input.boredom >= MOODSTATS3D.boredomPushUnhappyAt) unhappy += MOODSTATS3D.boredomPushUnhappyPerMin;
  if (unhappy === 0) unhappy = -MOODSTATS3D.unhappyDecayPerMin;
  if (input.listeningRadio) unhappy -= MOODSTATS3D.radioUnhappyPerMin;
  if (input.watchingTv) unhappy -= MOODSTATS3D.tvUnhappyPerMin;

  let stress: number;
  if (input.near <= 0) {
    stress = -MOODSTATS3D.stressDecaySafePerMin;
  } else if (input.close <= 0 && input.mid <= 0) {
    stress = -MOODSTATS3D.stressDecayNearPerMin;
  } else {
    stress = Math.min(
      MOODSTATS3D.stressRiseCapPerMin,
      input.close * MOODSTATS3D.stressClosePerMin + input.mid * MOODSTATS3D.stressMidPerMin,
    );
    if (input.hp < MOODSTATS3D.stressLowHpAt) stress += MOODSTATS3D.stressLowHpPerMin;
    if (input.night) stress += MOODSTATS3D.stressNightPerMin;
  }
  return { unhappy, boredom, stress };
}

/** Hệ số XP nhận được theo Buồn bã (1 = không phạt, 0,75 ở 100). */
export function unhappyXpMult(unhappy: number): number {
  return 1 - MOODSTATS3D.xpPenaltyMax * (clampMood(unhappy) / 100);
}

/** Hệ số hồi máu theo Buồn bã (1 = không phạt, 0,5 ở 100) — chỉ
 *  nhân vào regen HP/giờ, không nhân lành vết thương. */
export function unhappyHealMult(unhappy: number): number {
  return 1 - MOODSTATS3D.healPenaltyMax * (clampMood(unhappy) / 100);
}

/** Hệ số chính xác bắn súng theo Stress (1 = không phạt, 0,7 ở
 *  100 — cùng cỡ phạt bắn của panic, tay run). */
export function stressAimMult(stress: number): number {
  return 1 - MOODSTATS3D.aimPenaltyMax * (clampMood(stress) / 100);
}

/** Uống bia/rượu: stress −5, buồn −5 (panic −8 đã có ở panic3d). */
export function moodAfterAlcohol(m: MoodStatsSave3D): MoodStatsSave3D {
  return {
    unhappy: clampMood(m.unhappy - MOODSTATS3D.alcoholUnhappyDrop),
    boredom: m.boredom,
    stress: clampMood(m.stress - MOODSTATS3D.alcoholStressDrop),
  };
}

/** Hút 1 điếu thuốc lá: stress −5, buồn −2, chán −2. */
export function moodAfterCigarette(m: MoodStatsSave3D): MoodStatsSave3D {
  return {
    unhappy: clampMood(m.unhappy - MOODSTATS3D.cigaretteUnhappyDrop),
    boredom: clampMood(m.boredom - MOODSTATS3D.cigaretteBoredomDrop),
    stress: clampMood(m.stress - MOODSTATS3D.cigaretteStressDrop),
  };
}

/** Uống thuốc chống trầm cảm: buồn −25 ngay (vanilla xả Unhappy).
 *  Không còn động panic — ánh xạ tạm đợt 15 đã bỏ (xem main3d). */
export function moodAfterAntidepressant(m: MoodStatsSave3D): MoodStatsSave3D {
  return {
    unhappy: clampMood(m.unhappy - MOODSTATS3D.antidepressantUnhappyDrop),
    boredom: m.boredom,
    stress: m.stress,
  };
}

/** Đọc sách `minutes` phút: chán −0,25/phút, buồn −0,13/phút. */
export function moodAfterReading(m: MoodStatsSave3D, minutes: number): MoodStatsSave3D {
  return {
    unhappy: clampMood(m.unhappy - MOODSTATS3D.readUnhappyPerMin * minutes),
    boredom: clampMood(m.boredom - MOODSTATS3D.readBoredomPerMin * minutes),
    stress: m.stress,
  };
}

/** Đọc báo/tạp chí: chán −15, buồn −10. */
export function moodAfterPress(m: MoodStatsSave3D): MoodStatsSave3D {
  return {
    unhappy: clampMood(m.unhappy - MOODSTATS3D.pressUnhappyDrop),
    boredom: clampMood(m.boredom - MOODSTATS3D.pressBoredomDrop),
    stress: m.stress,
  };
}

/** Ngủ dậy: stress còn một nửa, buồn −10 (chán giữ nguyên — ngủ
 *  không chữa chán, như vanilla). */
export function moodAfterSleep(m: MoodStatsSave3D): MoodStatsSave3D {
  return {
    unhappy: clampMood(m.unhappy - MOODSTATS3D.sleepUnhappyDrop),
    boredom: m.boredom,
    stress: clampMood(m.stress * MOODSTATS3D.sleepStressKeep),
  };
}

// --- Xem TV (Life and Living) ------------------------------------------------

/** Chương trình theo giờ trong ngày (giờ game 0–23). */
export interface TvShow {
  name: string;
  /** Kỹ năng +XP khi xem hết chương trình; null = chỉ giải trí. */
  skill: SkillKey | null;
}

export function tvShowForHour(hour: number): TvShow {
  if (hour >= 6 && hour < 12) return { name: 'Bản tin sáng', skill: 'survival' };
  if (hour >= 12 && hour < 18) return { name: 'Dạy nấu ăn Hà Nội', skill: 'cooking' };
  if (hour >= 18 && hour < 22) return { name: 'Thời sự tối', skill: 'survival' };
  return { name: 'Phim khuya', skill: null };
}

/** Phiên xem TV đang chạy (state sống trong main3d). */
export interface TvSession {
  /** Vị trí TV đang xem (để hủy khi rời xa). */
  x: number;
  z: number;
  /** Mốc tuyệt đối (phút game) chương trình kết thúc. */
  untilAbsMin: number;
  showName: string;
  skill: SkillKey | null;
}

/** Host [E] 'tv' (moodstats3d.ts) — chỉ entry này dùng. */
export interface TvInteractHost {
  /** TV gần nhất trong 2,8m (kèm có điện không), null nếu không có. */
  nearestTv(): { dist: number; label: string; powered: boolean; x: number; z: number } | null;
  /** Phiên xem đang chạy, null nếu không xem. */
  watchingTv(): TvSession | null;
  /** Bắt đầu xem TV này (host main3d ghi phiên 30 phút game). */
  startWatching(tv: { x: number; z: number; label: string }): void;
  /** Dừng xem (toggle [E] / rời xa / mất điện). */
  stopWatching(): void;
}

/** Đăng ký entry 'tv' vào registry [E] (gọi 1 lần ở boot trong
 *  main3d.ts). Priority 94, radius 2,8, group 'shelter' — TV chỉ
 *  có trong nhà; cần điện (lưới quận hoặc máy phát gần nhà) mới
 *  xem được, không thì prompt báo rõ lý do. */
export function registerTvInteracts(): void {
  registerInteract({
    id: 'tv', priority: MOODSTATS3D.tvPriority, group: 'shelter', radius: MOODSTATS3D.tvReachM,
    find: (ctx: InteractCtx) => {
      const tv = ctx.tv?.nearestTv();
      if (!tv) return null;
      return { id: `tv:${tv.x.toFixed(0)}:${tv.z.toFixed(0)}`, dist: tv.dist, data: tv };
    },
    prompt: (_t, ctx: InteractCtx) => {
      const host = ctx.tv;
      if (!host) return null;
      const tv = host.nearestTv();
      if (!tv) return null;
      const w = host.watchingTv();
      if (w) {
        // UI đợt 18 — hiện số phút còn lại của chương trình (mốc kết
        // thúc tuyệt đối trừ thời gian hiện tại; kẹp >= 0).
        const leftMin = Math.max(0, Math.ceil(w.untilAbsMin - absoluteGameMinutes(ctx.day, ctx.gameMinutes)));
        return `📺 Đang xem ${w.showName} — còn ${leftMin} phút — [E] để dừng`;
      }
      if (!tv.powered) return `📺 ${tv.label} (mất điện — cần lưới điện hoặc máy phát gần nhà)`;
      const hour = Math.floor(ctx.gameMinutes / 60);
      return `📺 [E] Xem TV: ${tvShowForHour(hour).name}`;
    },
    canAct: (_t, ctx: InteractCtx) => {
      const host = ctx.tv;
      if (!host) return false;
      if (host.watchingTv()) return true;
      const tv = host.nearestTv();
      return !!tv && tv.powered;
    },
    act: (_t, ctx: InteractCtx) => {
      const host = ctx.tv;
      if (!host) return;
      if (host.watchingTv()) { host.stopWatching(); return; }
      const tv = host.nearestTv();
      if (!tv || !tv.powered) return;
      host.startWatching(tv);
    },
  });
}

/** Host save cho main3d (mẫu PanicSaveHost). */
export interface MoodStatsSaveHost {
  state(): MoodStatsSave3D;
  setState(s: MoodStatsSave3D): void;
}

export function createMoodStatsSaveFragment(): SaveFragment {
  return {
    id: 'moodstats', keys: ['moodstats'], phase: 'main',
    save: (ctx: SaveCtx) => ({ moodstats: { ...ctx.moodstats!.state() } }),
    restore: (data, ctx) => {
      ctx.moodstats!.setState(moodStatsSaveFromSave(data.moodstats));
    },
  };
}

export function registerMoodStatsSave(): void {
  registerSaveFragment(createMoodStatsSaveFragment());
}
