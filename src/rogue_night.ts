// GĐ5: sự kiện đêm roguelite + phước/nguyền đầu đêm + cấp hiểm + khó dần theo đêm.
// Logic thuần (không chạm DOM/canvas/Game) để check Node import được. Game
// (game.ts, night_omens.ts, spawner.ts) gọi các hàm này; mọi số theo kế hoạch
// mục 3.2/3.3, trừ chỗ ghi rõ là giữ thang cũ của game.
// LƯU Ý: NightEvent 'DEM_YEN' (đêm yên) là sự kiện mới của GĐ5 — 6 sự kiện cũ
// (SUONG/TRANG_MAU/TRIEU_CUONG/GIONG/KHONG_TRANG/TRANG_RAM) giữ nguyên trong
// night_omens.ts, chỉ thêm hiệu quả roguelite còn thiếu, không viết lại hệ quẻ cũ.
import type { NightEvent } from './night_omens';
import { TACTICAL_ICONS } from './icons';

/** Hiệu quả roguelite của 1 sự kiện đêm (nhân vào số lượng/Hồn/tầm nhìn...). */
export interface NightEventEffects {
  /** Nhân số quái đêm đó (1 = không đổi). */
  countMult: number;
  /** Nhân Hồn rơi đêm đó. */
  honMult: number;
  /** Nhân tầm nhìn đêm của người chơi (ánh đèn). */
  visionMult: number;
  /** Tầm quái nhìn thấy bạn (m) — dùng cho hasLOS / spitter / boss. */
  sightRange: number;
  /** Nhân tốc độ quái đang lội nước (triều cường: quái bơi nhanh hơn). */
  swimSpeedMult: number;
}

// Audit 2.4: GIONG/KHONG_TRANG/TRANG_RAM giu he so nhan = 1 vi hieu qua cua
// chung khong phai he so — xem game.ts: GIONG set danh 1 quai ngau nhien moi
// 20s (stormStrikeT), KHONG_TRANG ma troi dan duong thu 2 (+1 ruong/dem),
// TRANG_RAM hoa dang hoi so nhanh gap doi (updateFear).
export const NIGHT_EVENT_EFFECTS: Record<NightEvent, NightEventEffects> = {
  NONE: { countMult: 1, honMult: 1, visionMult: 1, sightRange: 440, swimSpeedMult: 1 },
  SUONG: { countMult: 1, honMult: 1, visionMult: 0.7, sightRange: 300, swimSpeedMult: 1 },
  TRANG_MAU: { countMult: 1.5, honMult: 2, visionMult: 1, sightRange: 440, swimSpeedMult: 1 },
  TRIEU_CUONG: { countMult: 1, honMult: 1, visionMult: 1, sightRange: 440, swimSpeedMult: 1.15 },
  GIONG: { countMult: 1, honMult: 1, visionMult: 1, sightRange: 440, swimSpeedMult: 1 },
  KHONG_TRANG: { countMult: 1, honMult: 1, visionMult: 1, sightRange: 440, swimSpeedMult: 1 },
  TRANG_RAM: { countMult: 1, honMult: 1, visionMult: 1, sightRange: 440, swimSpeedMult: 1 },
  DEM_YEN: { countMult: 0.7, honMult: 1, visionMult: 1, sightRange: 440, swimSpeedMult: 1 },
};

// ------------------------------------------------------------------ Phước / nguyền đầu đêm
// Mỗi đêm chọn 1 trong 3: có lợi + có hại, chỉ áp dụng cho đêm đó, sáng ra hết.
// Chỉ dùng các cần gạt game đã có (sát thương, tốc bắn, tốc chạy, máu tối đa,
// tầm nhìn, sợ, số quái, sát thương quái, tốc quái, máu quái, Hồn, sát thương nhận).

export type NightBlessingId =
  | 'TAY_NHANH'
  | 'DA_DAY'
  | 'MAT_TINH'
  | 'CHAN_NHE'
  | 'TAY_CHAC'
  | 'LONG_GAN'
  | 'TIM_THEP'
  | 'MAT_SANG'
  | 'SAN_HON'
  | 'DA_SAT'
  | 'MAU_LIEU'
  | 'LONG_SAT';

export interface BlessingEffects {
  damageMult: number;
  fireRateMult: number;
  moveSpeedMult: number;
  /** Cộng thẳng vào máu tối đa (âm = trừ). */
  maxHpBonus: number;
  /** Nhân máu tối đa (áp sau maxHpBonus). */
  maxHpMult: number;
  visionMult: number;
  /** Nhân tốc độ sợ tăng. */
  fearMult: number;
  zombieCountMult: number;
  zombieDmgMult: number;
  zombieSpeedMult: number;
  zombieHpMult: number;
  honMult: number;
  /** Nhân sát thương người chơi nhận. */
  dmgTakenMult: number;
}

export const BLESSING_EFFECTS_DEFAULT: BlessingEffects = {
  damageMult: 1,
  fireRateMult: 1,
  moveSpeedMult: 1,
  maxHpBonus: 0,
  maxHpMult: 1,
  visionMult: 1,
  fearMult: 1,
  zombieCountMult: 1,
  zombieDmgMult: 1,
  zombieSpeedMult: 1,
  zombieHpMult: 1,
  honMult: 1,
  dmgTakenMult: 1,
};

/** H7 3.6: phuoc duoc hien 100 Hon manh hon 25% — chi khuech dai PHAN LOI
 * (truong nam o phia co loi so voi mac dinh), phan hai giu nguyen:
 * - Mult loi khi >1 (damage/fireRate/vision/moveSpeed/hon): 1 + (v-1)*1.25
 * - Mult loi khi <1 (fear/dmgTaken): 1 - (1-v)*1.25
 * - Bonus mau toi da: v*1.25 (chi khi duong)
 * - maxHpMult/zombie* (hai) khong doi. */
export function boostBlessingEffects(e: BlessingEffects): BlessingEffects {
  const up = (v: number) => (v > 1 ? 1 + (v - 1) * 1.25 : v);
  const down = (v: number) => (v < 1 ? 1 - (1 - v) * 1.25 : v);
  return {
    ...e,
    damageMult: up(e.damageMult),
    fireRateMult: up(e.fireRateMult),
    moveSpeedMult: up(e.moveSpeedMult),
    visionMult: up(e.visionMult),
    honMult: up(e.honMult),
    fearMult: down(e.fearMult),
    dmgTakenMult: down(e.dmgTakenMult),
    maxHpBonus: e.maxHpBonus > 0 ? e.maxHpBonus * 1.25 : e.maxHpBonus,
  };
}

export interface NightBlessingDef {
  id: NightBlessingId;
  name: string;
  tag: string;
  desc: string;
  /** Audit 4.10: icon SVG rieng cua phuoc (hien tren the chon phuoc). */
  icon: string;
  effects: BlessingEffects;
}

function def(
  id: NightBlessingId,
  name: string,
  tag: string,
  desc: string,
  effects: Partial<BlessingEffects>,
  icon: string
): NightBlessingDef {
  return { id, name, tag, desc, icon, effects: { ...BLESSING_EFFECTS_DEFAULT, ...effects } };
}

export const NIGHT_BLESSING_IDS: NightBlessingId[] = [
  'TAY_NHANH',
  'DA_DAY',
  'MAT_TINH',
  'CHAN_NHE',
  'TAY_CHAC',
  'LONG_GAN',
  'TIM_THEP',
  'MAT_SANG',
  'SAN_HON',
  'DA_SAT',
  'MAU_LIEU',
  'LONG_SAT',
];

export const NIGHT_BLESSING_DEFS: Record<NightBlessingId, NightBlessingDef> = {
  TAY_NHANH: def('TAY_NHANH', 'Tay nhanh', 'Tốc bắn +20%', 'Bắn nhanh hơn hẳn, mà đạn nhẹ đi: tốc bắn +20%, sát thương -10%.', {
    fireRateMult: 1.2,
    damageMult: 0.9,
  }, TACTICAL_ICONS.ult),
  DA_DAY: def('DA_DAY', 'Da dày', 'Máu tối đa +20', 'Da dày thịt chắc, đi hơi chậm: máu tối đa +20, tốc chạy -10%.', {
    maxHpBonus: 20,
    moveSpeedMult: 0.9,
  }, TACTICAL_ICONS.shield),
  MAT_TINH: def('MAT_TINH', 'Mắt tinh', 'Tầm nhìn +20%', 'Mắt tinh như cú vọ, mà chúng nghe mùi kéo lên đông hơn: tầm nhìn +20%, quái đông hơn 10%.', {
    visionMult: 1.2,
    zombieCountMult: 1.1,
  }, TACTICAL_ICONS.eye),
  CHAN_NHE: def('CHAN_NHE', 'Chân nhẹ', 'Tốc chạy +15%', 'Chân nhẹ như không, mà người mỏng đi: tốc chạy +15%, máu tối đa -10%.', {
    moveSpeedMult: 1.15,
    maxHpMult: 0.9,
  }, TACTICAL_ICONS.boot),
  TAY_CHAC: def('TAY_CHAC', 'Tay chắc', 'Sát thương +20%', 'Tay chắc như kìm, mà bắn chậm lại: sát thương +20%, tốc bắn -10%.', {
    damageMult: 1.2,
    fireRateMult: 0.9,
  }, TACTICAL_ICONS.hand),
  LONG_GAN: def('LONG_GAN', 'Lòng gan', 'Sợ tăng chậm 30%', 'Gan lì không biết sợ, mà chúng đánh đau hơn: sợ tăng -30%, quái mạnh hơn 10%.', {
    fearMult: 0.7,
    zombieDmgMult: 1.1,
  }, TACTICAL_ICONS.medal),
  TIM_THEP: def('TIM_THEP', 'Tim thép', 'Máu tối đa +15', 'Tim thép đập đều, mà người nặng nề: máu tối đa +15, tốc chạy -5%.', {
    maxHpBonus: 15,
    moveSpeedMult: 0.95,
  }, TACTICAL_ICONS.heart),
  MAT_SANG: def('MAT_SANG', 'Mắt sáng', 'Tầm nhìn +30%', 'Mắt sáng rực trong đêm, mà chúng cũng nhanh chân hơn: tầm nhìn +30%, quái nhanh hơn 5%.', {
    visionMult: 1.3,
    zombieSpeedMult: 1.05,
  }, TACTICAL_ICONS.light),
  SAN_HON: def('SAN_HON', 'Săn hồn', 'Hồn rơi +25%', 'Hồn tụ về nhiều hơn, mà bầy kéo lên đông hơn: Hồn rơi +25%, quái đông hơn 10%.', {
    honMult: 1.25,
    zombieCountMult: 1.1,
  }, TACTICAL_ICONS.skull),
  DA_SAT: def('DA_SAT', 'Da sắt', 'Sát thương nhận -15%', 'Da cứng như sắt, mà người nặng nề: sát thương nhận -15%, tốc chạy -10%.', {
    dmgTakenMult: 0.85,
    moveSpeedMult: 0.9,
  }, TACTICAL_ICONS.anvil),
  MAU_LIEU: def('MAU_LIEU', 'Máu liều', 'Sát thương +20%', 'Liều mạng thì đạn mới đau: sát thương +20%, sát thương nhận +15%.', {
    damageMult: 1.2,
    dmgTakenMult: 1.15,
  }, TACTICAL_ICONS.grenade),
  LONG_SAT: def('LONG_SAT', 'Lòng sắt', 'Sợ tăng chậm 20%', 'Lòng sắt không run, mà da chúng dày hơn: sợ tăng -20%, quái cứng hơn 10%.', {
    fearMult: 0.8,
    zombieHpMult: 1.1,
  }, TACTICAL_ICONS.moon),
};

/**
 * Audit 2.10: DPS ròng của 1 phước = dmg x tốc bắn. Phước nào hứa sát thương
 * mà DPS ròng < 1 là bẫy (TAY_CHAC cũ 1,15x0,85 = 0,9775) — đã sửa thành >= 1.
 */
export function blessingDpsMult(id: NightBlessingId): number {
  const e = NIGHT_BLESSING_DEFS[id].effects;
  return e.damageMult * e.fireRateMult;
}

/** Chọn n phước khác nhau, ngẫu nhiên (truyền rand để test được). */
export function pickBlessings(count: number, rand: () => number = Math.random): NightBlessingId[] {
  const ids = [...NIGHT_BLESSING_IDS];
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const t = ids[i];
    ids[i] = ids[j];
    ids[j] = t;
  }
  return ids.slice(0, Math.max(0, Math.min(count, ids.length)));
}

// ------------------------------------------------------------------ Khó dần trong 1 lần chơi
// Tuyến tính theo số đêm (wave = đêm trong run; vô tận wave cứ tăng) để không nổ
// hàm mũ: đêm 1 hệ số 1, mỗi đêm sau cộng thêm.

// V1 (sim_vo_tan): sau wave 10, toc do tang cua 2 he so dem chi con 15% —
// neu khong, rieng 2 he so nay da tao ~+12-13% pool/wave, (a)+(b)+(c) khong du
// de dat M1/M3 (sim toi da: gioi w15 0,91, pool +19,4%/wave). Dem 1-10 giu nguyen.
/** Wave bat dau giam toc do leo thang (vo tan). */
export const LATE_WAVE_START = 10;
/** Sau wave 10, toc do tang cua he so dem chi con bao nhieu lan. */
export const LATE_WAVE_GROWTH = 0.15;

/** Số quái mỗi đêm: +25%/đêm (kế hoạch mục 3.3). */
export function nightCountMult(wave: number): number {
  const full = 1 + 0.25 * Math.max(0, wave - 1);
  if (wave <= LATE_WAVE_START) return full;
  const at10 = 1 + 0.25 * (LATE_WAVE_START - 1);
  return at10 + (full - at10) * LATE_WAVE_GROWTH;
}

/** Máu quái mỗi đêm: +15%/đêm. */
export function nightHpMult(wave: number): number {
  const full = 1 + 0.15 * Math.max(0, wave - 1);
  if (wave <= LATE_WAVE_START) return full;
  const at10 = 1 + 0.15 * (LATE_WAVE_START - 1);
  return at10 + (full - at10) * LATE_WAVE_GROWTH;
}

/** Wave bat dau ham toc do tang cua he so toc (R-A#1): ham tu wave 5 thay
 * vi wave 10 — dem 6-10 giu toc cu se de Ke Chay vuot toc nguoi choi
 * (250) ngay tu dem 8 (202 x 1,35 = 273). Dem 1-5 giu nguyen. */
export const SPEED_BRAKE_START = 5;

/** Tốc quái mỗi đêm: +5%/đêm đến wave 5, sau đó chỉ còn 15% tốc tăng
 * (R-A#1, dùng chung LATE_WAVE_GROWTH): dem 8 he so 1,2225 → Ke Chay
 * 202 x 1,2225 = 247 < 250 (toc chay co ban nguoi choi); dem 10 he so
 * 1,2375 → 250 (vua duoi 250); dem 20 he so 1,3125 → 265 thay vi 308 cu.
 * Ke Chay van vuot toc co ban o dem 20, nhung cua so tha dieu keo dai tu
 * dem 8 sang dem 11, va nguoi choi +Nhanh nhe (toi +45% → 363) van chay
 * duoc. Ke Boi duoi nuoc dem 20: 246,5 x 1,3125 = 324 (cu 376) — van
 * nhanh hon nguoi choi duoi nuoc, KHONG sua o day: Ke Boi la quai phuc
 * kich duoi nuoc, cach khac che la dung de no keo len bo chu khong phai
 * chay dua duoi nuoc. */
export function nightSpeedMult(wave: number): number {
  const full = 1 + 0.05 * Math.max(0, wave - 1);
  if (wave <= SPEED_BRAKE_START) return full;
  const atBrake = 1 + 0.05 * (SPEED_BRAKE_START - 1);
  return atBrake + (full - atBrake) * LATE_WAVE_GROWTH;
}

// ------------------------------------------------------------------ Cấp hiểm (meta, qua các lần chơi)
// Mỗi lần hoàn thành 1 chương (qua 3 đêm) cấp hiểm +1.

/** Máu quái theo cấp hiểm: +5%/cấp.
 * A#9: sau wave 10, bonus mau cua danger giam 10%/wave, san 50% — danger la
 * thuong meta (nguoi choi gioi, endlessBest cao) nen phan thue mau cua no
 * khong duoc cong don mai voi leo thang vo tan; bonus Hon (dangerHonMult)
 * giu nguyen nen danger van la thuong rong o dem sau (them Hon -> them lan
 * ren vinh vien). Khong truyen wave (hoac wave <= 0): giu nguyen 1+5%/cap.
 * R-A#2: thue mau danger TANG DAN theo wave (dat day o wave 15) thay vi
 * bat ngay +50% tu dem 1 — danger 10 mo tuong o wave 10 cho ca kha (0,79)
 * lan gioi (0,91) trong khi danger 0 kha khong co tuong toi wave 20.
 * Voi ramp: danger 10 wave 10 chi +33% (1,333), wave 12 +32% (1,32),
 * wave 15 tro di san 50% nhu cu (1,25). */
export function dangerHpMult(danger: number, wave: number = 0): number {
  const bonus = 0.05 * Math.max(0, danger);
  if (wave <= 0) return 1 + bonus;
  const ramp = Math.min(1, wave / 15);
  if (wave > LATE_WAVE_START) {
    const factor = Math.max(0.5, 1 - 0.1 * (wave - LATE_WAVE_START));
    return 1 + bonus * ramp * factor;
  }
  return 1 + bonus * ramp;
}

/** Sát thương quái theo cấp hiểm: +5%/cấp. */
export function dangerDmgMult(danger: number): number {
  return 1 + 0.05 * Math.max(0, danger);
}

/** Hồn rơi theo cấp hiểm: +5%/cấp (audit 2.13) — dong bo voi mau/sat thuong quai
 * (+5%/cap) de ti le thuong/kho khong tang theo cap, cang ve sau cang de farm Hon. */
export function dangerHonMult(danger: number): number {
  return 1 + 0.05 * Math.max(0, danger);
}

/** Hồn rơi khi hạ 1 quái: gốc × cấp hiểm × trăng máu (gấp đôi) × phước săn hồn. */
export function honForKill(base: number, danger: number, bloodMoon: boolean, honMult: number = 1): number {
  return Math.max(1, Math.round(base * dangerHonMult(danger) * (bloodMoon ? 2 : 1) * honMult));
}

/** Sát thương quái gây ra: gốc × cấp hiểm × phước (quái mạnh hơn) × phước (chịu đòn). */
export function rogueZombieDamage(
  base: number,
  danger: number,
  zombieDmgMult: number = 1,
  dmgTakenMult: number = 1
): number {
  return Math.max(1, Math.round(base * dangerDmgMult(danger) * zombieDmgMult * dmgTakenMult));
}
