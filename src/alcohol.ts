// GĐ65 — Rượu bia kiểu Project Zomboid (thang say 0..100).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// Audit trước GĐ65: game đã có item `liquor` (Rượu mạnh) từ GĐ14
// nhưng nó là đồ uống TRƠ — uống vào chỉ +10 khát như nước lọc, và
// chỉ dùng làm nhiên liệu molotov (crafting.ts). Không có tác dụng
// cồn nào, không có bia, không có say xỉn. GĐ65 nối nốt nửa còn
// thiếu đó: uống rượu giải stress / buồn bã / buồn chán / hoảng sợ,
// say theo thang 0..100, và rượu mạnh khử trùng vết thương được.
//
// Căn cứ B42 (ghi rõ số nào tra được, số nào tự chốt):
// - Drunk moodle 4 nấc (Fandom Moodles — B41-era, vẫn là tham chiếu
//   cho Drunk): A Bit Tipsy ("Downed some booze."), Inebriated
//   ("Coordination slightly impaired."), Plastered ("Coordination
//   impaired."), Utterly Shit-Faced ("'Iss you an' me' 'gainst the
//   wurld..."). "Higher levels of drunkenness increase fatigue
//   speed, and reduce body temperature. Overtime, drunkenness will
//   decrease."
// - projectzom medicines B42.22: "Alcohol | Cut stress and boredom;
//   causes the Drunk moodle | Varies by drink | Liquor stores, bars,
//   kitchens". "Strong spirits such as whiskey and vodka also
//   sterilize bandages and rags."
// - pzfans B42.20.4 (unhappiness guide): "Many alcoholic drinks
//   −10 or −20" unhappiness — "Alcohol is a valid short unhappiness
//   dump with coordination risk".
// - thegamer (B42 moodles): Panic reduced by drinking alcohol;
//   Drunk: "Drink too much bourbon? ... to the point that your
//   character falls asleep on the floor" — say rất nặng thì ngất
//   ngủ gục tại chỗ; say còn giúp ngủ khi đang stress / hoảng sợ /
//   bị thương.
// - lootlore (nguồn yếu — chỉ dùng làm căn cứ tốc độ tan): "The
//   Drunk moodle persists for ~4 in-game hours per beer and stacks".
// - TỰ CHỐT (ghi rõ): ngưỡng nấc 25/50/75/90 (cùng hình với ngưỡng
//   Stress 25/50/75/90 trong moodles.ts); điểm say mỗi lần uống
//   (bia +15, rượu mạnh +35 — tỉ lệ theo độ cồn ~4% vs ~40%);
//   tốc độ tan 4 điểm/giờ game (~4 giờ hết 1 cốc bia, theo
//   lootlore); uống lúc đói (hunger < 30) say nhanh ×1,5; các hệ
//   số phạt theo nấc (tốc độ −5%/nấc, sát thương cận chiến −5%/nấc,
//   bắn súng −5%/nấc, mệt nhanh hơn +15%/nấc, thân nhiệt −0,05°C/
//   giờ/nấc); nôn ở nấc ≥3 với tỉ lệ của FP (Sick 25%/giờ,
//   Fever 40%/giờ — foodpoison.ts); khử trùng bằng rượu mạnh chỉ
//   sạch 80% nhiễm trùng đang có (bông cồn y tế sạch 100% — xem
//   MED.alcoholDisinfectEffectiveness trong medical.ts).
// - Rượu thuốc là THÊM VÀO kiểu Hà Nội 1993 (Zomboid không có) —
//   cùng số liệu với rượu mạnh (cùng là rượu ~40%); vị thuốc chỉ
//   là tên gọi, không có tác dụng chữa bệnh thêm.
// - Cố ý KHÔNG làm: badge moodle Drunk riêng (14 moodle đã có, cap
//   hiển thị 6 — mức say hiện 1 dòng trong panel Sức khỏe + notice
//   khi uống là đủ); nôn lúc đang ngủ (chỉ nôn khi thức); say làm
//   hỏng lái xe (xe chạy bằng số riêng — say chỉ phạt đi bộ /
//   đánh / bắn, ghi rõ); cai rượu / nghiện rượu (Zomboid không có
//   trait nghiện rượu; uống nhiều chỉ say chứ không nghiện).

import { FP } from './foodpoison';
import type { MoodState } from './moodles';

export const ALC = {
  /** Ngưỡng 4 nấc say (tự chốt — cùng hình với ngưỡng Stress). */
  tipsyAt: 25,
  drunkAt: 50,
  plasteredAt: 75,
  shitfacedAt: 90,
  /** Thang say tan dần: điểm / giờ game (tự chốt — ~4 giờ hết 1
   * cốc bia, theo lootlore). */
  decayPerHour: 4,
  /** Uống lúc đói (hunger < 30) thì say nhanh hơn (tự chốt ×1,5 —
   * Zomboid: uống khi bụng rỗng say nhanh hơn). */
  emptyStomachBelow: 30,
  emptyStomachMult: 1.5,
  /** Thân nhiệt hạ dần khi say: °C / giờ game / nấc (tự chốt —
   * Fandom: Drunk reduces body temperature, không công bố số). */
  tempDropPerHourPerLevel: 0.05,
} as const;

/** Tác dụng của một lần uống (1 chai / 1 cốc = 1 item). */
export interface AlcoholDrinkDef {
  /** Điểm say cộng vào thang 0..100. */
  points: number;
  /** Giảm Căng thẳng / Buồn bã / Buồn chán / Hoảng sợ. */
  stressRelief: number;
  unhappyRelief: number;
  boredomRelief: number;
  panicRelief: number;
  /** Rượu mạnh (~40%) — khử trùng vết thương được (B42). Bia thì không. */
  spirit: boolean;
}

/**
 * Bảng đồ uống có cồn, theo defId (items.ts). Bia hơi ~4% cồn,
 * rượu nếp / rượu thuốc ~40% — điểm say tỉ lệ theo độ cồn.
 * Giảm buồn bã −10 (bia) / −20 (rượu mạnh) là số ĐÃ TRA ĐƯỢC
 * (pzfans B42.20.4: "Many alcoholic drinks −10 or −20"); giảm
 * căng thẳng / buồn chán / hoảng sợ cùng cỡ là tự chốt theo
 * projectzom "Cut stress and boredom" + thegamer "Panic reduced
 * by drinking alcohol".
 */
export const ALCOHOL_DRINKS: Record<string, AlcoholDrinkDef> = {
  beer: { points: 15, stressRelief: 10, unhappyRelief: 10, boredomRelief: 5, panicRelief: 5, spirit: false },
  liquor: { points: 35, stressRelief: 20, unhappyRelief: 20, boredomRelief: 10, panicRelief: 10, spirit: true },
  ruou_thuoc: { points: 35, stressRelief: 20, unhappyRelief: 20, boredomRelief: 10, panicRelief: 10, spirit: true },
};

/** True khi defId là một đồ uống có cồn. */
export function isAlcoholDrink(defId: string): boolean {
  return ALCOHOL_DRINKS[defId] !== undefined;
}

/** True khi defId là rượu mạnh (khử trùng được). Bia thì không. */
export function isSpirit(defId: string): boolean {
  return ALCOHOL_DRINKS[defId]?.spirit === true;
}

/** Trạng thái say của nhân vật (live shape). */
export interface AlcoholState {
  /** Mức say 0..100. */
  level: number;
}

/** JSON shape trong save file (RunSave.alcohol). */
export interface AlcoholSave {
  level: number;
}

export function freshAlcoholState(): AlcoholState {
  return { level: 0 };
}

/** Nấc say 0 (tỉnh) .. 4 (say bí tỉ) — ngưỡng ALC (tự chốt). */
export function drunkLevel(v: number): 0 | 1 | 2 | 3 | 4 {
  const x = Math.max(0, Math.min(100, v || 0));
  if (x >= ALC.shitfacedAt) return 4;
  if (x >= ALC.plasteredAt) return 3;
  if (x >= ALC.drunkAt) return 2;
  if (x >= ALC.tipsyAt) return 1;
  return 0;
}

export const DRUNK_LEVEL_NAME: Record<number, string> = {
  0: 'Tỉnh',
  1: 'Hơi say',
  2: 'Say',
  3: 'Say nặng',
  4: 'Say bí tỉ',
};

/** Một dòng trạng thái cho panel Sức khỏe ('' khi tỉnh). */
export function drunkLine(v: number): string {
  const lv = drunkLevel(v);
  if (lv === 0) return '';
  return `Say: ${DRUNK_LEVEL_NAME[lv]} (${Math.round(Math.max(0, Math.min(100, v || 0)))}%)`;
}

/**
 * Uống một đồ có cồn: cộng điểm say (uống lúc đói ×1,5), kẹp
 * 0..100. Trả cả điểm đã cộng và cờ uống-lúc-đói để scene làm
 * notice. Đồ không có trong bảng (defId lạ) thì không cộng gì.
 */
export function drinkAlcohol(
  state: AlcoholState,
  defId: string,
  hunger: number,
): { state: AlcoholState; points: number; emptyStomach: boolean } {
  const d = ALCOHOL_DRINKS[defId];
  if (!d) return { state, points: 0, emptyStomach: false };
  const emptyStomach = hunger < ALC.emptyStomachBelow;
  const points = Math.round(d.points * (emptyStomach ? ALC.emptyStomachMult : 1));
  return {
    state: { level: Math.max(0, Math.min(100, (state.level || 0) + points)) },
    points,
    emptyStomach,
  };
}

/** Thang say tan dần theo giờ game (B42: say tự hết theo thời gian). */
export function decayAlcohol(state: AlcoholState, hours: number): AlcoholState {
  if (hours <= 0) return state;
  return { level: Math.max(0, (state.level || 0) - ALC.decayPerHour * hours) };
}

/** Tốc độ di chuyển khi say: −5% mỗi nấc (tự chốt — B42 Drunk:
 * "Coordination impaired", không công bố số). */
export function drunkSpeedMult(level: number): number {
  const lv = Math.max(0, Math.min(4, level));
  return 1 - 0.05 * lv;
}

/**
 * Sát thương cận chiến khi say: −5% mỗi nấc (tự chốt). Đánh cận
 * chiến trong game này không có tung xúc xắc trúng/trượt — mọi đòn
 * trong vòng cung đều trúng — nên "đánh trượt nhiều hơn" khi say
 * được thể hiện bằng đòn yếu đi (cùng hình với phạt Stress lên
 * sát thương cận chiến ở GĐ55); bắn súng thì trừ thẳng tỉ lệ
 * trúng (xem drunkGunPenalty).
 */
export function drunkMeleeMult(level: number): number {
  const lv = Math.max(0, Math.min(4, level));
  return 1 - 0.05 * lv;
}

/** Phạt tỉ lệ trúng súng khi say: −5% mỗi nấc (tự chốt — cùng
 * hình với stressGunPenalty trong moodles.ts). */
export function drunkGunPenalty(level: number): number {
  const lv = Math.max(0, Math.min(4, level));
  return 0.05 * lv;
}

/** Mệt nhanh hơn khi say: +15% mỗi nấc (tự chốt — Fandom: Drunk
 * increases fatigue speed, không công bố số). */
export function drunkFatigueMult(level: number): number {
  const lv = Math.max(0, Math.min(4, level));
  return 1 + 0.15 * lv;
}

/**
 * Tỉ lệ nôn trong một khoảng `hours` giờ game ở nấc say hiện tại
 * (chỉ nấc ≥3 mới nôn — tự chốt, dùng đúng tỉ lệ nôn của FP:
 * Sick 25%/giờ ở nấc 3, Fever 40%/giờ ở nấc 4 — foodpoison.ts).
 */
export function alcoholVomitChance(hours: number, level: number): number {
  if (hours <= 0) return 0;
  const perHour = level >= 4 ? FP.vomitChancePerHour.fever : level === 3 ? FP.vomitChancePerHour.sick : 0;
  if (perHour <= 0) return 0;
  return 1 - Math.pow(1 - perHour, hours);
}

/**
 * Ngất vì say: chỉ khi vừa LEO lên nấc 4 (từ nấc thấp hơn) —
 * B42: "to the point that your character falls asleep on the
 * floor" (thegamer). Say sẵn ở nấc 4 rồi uống thêm thì không
 * ngất lần nữa (đã ngất / đã dậy thì mức say cũng đã tụt).
 */
export function shouldPassOut(prevLevel: number, newLevel: number): boolean {
  return prevLevel < 4 && newLevel >= 4;
}

/**
 * Giảm Căng thẳng / Buồn bã / Buồn chán / Hoảng sợ khi uống
 * (B42 — xem bảng ALCOHOL_DRINKS). Trả state mới (kẹp 0..100)
 * — scene gán lại mood + panic. Đồ không có trong bảng thì
 * không đổi gì.
 */
export function applyDrinkRelief(
  mood: MoodState,
  panic: number,
  defId: string,
): { mood: MoodState; panic: number } {
  const d = ALCOHOL_DRINKS[defId];
  if (!d) return { mood, panic };
  const clamp = (v: number): number => Math.max(0, Math.min(100, v));
  return {
    mood: {
      boredom: clamp(mood.boredom - d.boredomRelief),
      unhappiness: clamp(mood.unhappiness - d.unhappyRelief),
      stress: clamp(mood.stress - d.stressRelief),
      discomfort: mood.discomfort,
    },
    panic: clamp(panic - d.panicRelief),
  };
}

/** Sanitize một save blob đã load thành trạng thái hợp lệ (save cũ
 * không có field → tỉnh ở 0, như bloodFromSave). */
export function alcoholFromSave(v: unknown): AlcoholState {
  const out = freshAlcoholState();
  if (!v || typeof v !== 'object') return out;
  const o = v as { level?: unknown };
  if (typeof o.level === 'number' && Number.isFinite(o.level)) {
    out.level = Math.max(0, Math.min(100, o.level));
  }
  return out;
}
