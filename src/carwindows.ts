// GĐ72 — Cửa sổ xe (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// AUDIT — xe đã có gì trước GĐ72 (xem src/vehicles.ts + src/carparts.ts):
//   CÓ: khóa xe / chìa khóa (đánh lửa / hộc găng / không có) / câu dây
//   (Cơ khí 1 hoặc Điện 1, phím M), cốp, đèn pha, động cơ / thân / xăng /
//   ắc-quy / gai lốp / phanh (GĐ57), sửa xe (R), lốp xì, kẹt xe vào nhà
//   khi xuống xe đã sửa (GĐ48).
//   CHƯA CÓ: cửa sổ xe — xe trong game không có kính vỡ riêng
//   (carparts.ts ghi rõ là KHÔNG làm ở GĐ57). Zombie cắn xe lúc lái chỉ
//   trừ thân xe (zombieAttackCar); người trong xe không bao giờ bị cắn;
//   xe khóa không chìa thì chỉ còn câu dây — không có đập kính.
//   Cửa sổ NHÀ thì đã có (GĐ17 windows.ts + GĐ29 combat.ts:
//   zombieAttackWindow đập kính nhà 1 cú ở dmg 12, ồn 28m; người chơi
//   đập kính nhà ồn 25m — WINDOW_SMASH_NOISE_M).
//
// Zomboid thật (căn cứ trong comment từng hằng số):
// - Xe khóa không chìa: đập kính cửa sổ để vào (wotpack.ru vehicle
//   guide: V → "Smash Window"; pzfans B42.21: "smash that door's
//   window... it can be unlocked"; projectzom hotwiring B42.22: "smash
//   a window, then get in through that door... Breaking glass is loud").
// - Đập bằng tay không có thể bị đứt tay ("Make sure you are holding a
//   weapon, or you may get cut" — wotpack; gamerempire: "you should
//   equip any weapon in advance to avoid injuries").
// - Kính vỡ thì zombie cắn được người trong xe (gamerempire: "Breaking
//   the rear windows is recommended to prevent the zombies from biting
//   you while driving"; projectzom hotwiring: "a zombie reaching
//   through an open frame is least dangerous when it is not next to
//   your seat" — khuyên đập kính ghế sau / ghế phụ, không đập kính ghế lái).
// - Kính vỡ không sửa lại được trong phase này (Zomboid: "A broken
//   window stays broken until you fit a new one" — lắp kính mới cần
//   Cơ khí + kính dự phòng, để phase sau).
// - Mưa hắt qua kính vỡ: không có số công bố — tự chốt kính vỡ để lọt
//   1/2 lượng mưa (ghi rõ).
//
// Số liệu chốt:
// - Kính xe có 40 HP; mỗi cú zombie đập trừ đúng sát thương cắn của
//   zombie đó (shambler 10 → 4 cú, runner 12 → 4 cú, crawler 8 → 5 cú —
//   trong khoảng 3–5 cú của brief; sát thương đã nhân hệ số độ khó như
//   mọi cú cắn khác, nên ở độ Dễ kính bền hơn một chút).
// - Đập kính (người chơi) là timed action 3 giây thật; ồn 25m — BẰNG
//   kính nhà trong game (WINDOW_SMASH_NOISE_M), KHÔNG phải 15m như ví
//   dụ trong brief (15m không khớp hằng số kính nhà đã có).
// - Đập tay không: 25% trầy 1 tay (scratch — KHÔNG lăn Knox, như vết
//   cắt do trèo kính vỡ nhà ở GĐ17: kính không phải zombie); cầm vũ
//   khí thì 0%.
// - Kính vỡ: mưa hắt vào xe lúc lái (1/2 lượng mưa); xe kính còn
//   nguyên thì lúc lái khô ráo như trong nhà (trước GĐ72 lái xe dưới
//   mưa ướt như đi bộ — xe không che mưa, nay kính nguyên mới che).
// - Zombie đập kính: cú đập vẫn trừ thân xe như cũ (zombieAttackCar
//   giữ nguyên) + trừ HP kính; kính vỡ thì các cú sau cắn THẲNG người
//   trong xe (zombieHit — đúng như zombie ngoài xe, kèm lăn vết thương).

/** HP của kính xe (một xe chỉ có 1 trạng thái kính chung, không chia từng cửa). */
export const CAR_WINDOW_HP = 40;
/** Thời gian đập kính xe (timed action, giây thật). */
export const CAR_WINDOW_SMASH_TIME_SEC = 3;
/** Tiếng kính xe vỡ vang xa (m) — bằng kính cửa sổ nhà trong game. */
export const CAR_WINDOW_SMASH_NOISE_M = 25;
/** Đập kính bằng tay không: xác suất trầy 1 tay. */
export const CAR_WINDOW_BARE_HAND_CUT_CHANCE = 0.25;
/** Kính vỡ để lọt 1/2 lượng mưa vào xe lúc lái. */
export const CAR_WINDOW_RAIN_LEAK = 0.5;

/** Trạng thái kính tối thiểu mà mọi hàm dưới đây cần (tránh cycle import CarState). */
export interface CarWindowState {
  /** HP kính còn lại (undefined = xe cũ / save cũ: kính còn nguyên). */
  windowHp?: number;
}

/** HP kính hiện tại (xe cũ / save cũ không có field → nguyên vẹn). */
export function windowHpOf(car: CarWindowState): number {
  return car.windowHp ?? CAR_WINDOW_HP;
}

/** True khi kính xe đã vỡ (HP <= 0). */
export function windowBroken(car: CarWindowState): boolean {
  return windowHpOf(car) <= 0;
}

/** Đập vỡ hẳn kính xe (người chơi đập / zombie đập nát). */
export function breakCarWindow(car: CarWindowState): void {
  car.windowHp = 0;
}

/**
 * Zombie đập kính: trừ `dmg` HP kính. Trả về true khi cú này vừa làm
 * kính vỡ (đang nguyên → 0); false khi kính vẫn còn hoặc đã vỡ từ trước.
 */
export function damageCarWindow(car: CarWindowState, dmg: number): boolean {
  if (windowBroken(car)) return false;
  const hp = Math.max(0, windowHpOf(car) - dmg);
  car.windowHp = hp;
  return hp <= 0;
}

/** Đập kính bằng tay không có bị trầy không (cầm vũ khí thì không bao giờ). */
export function rollSmashCut(hasWeapon: boolean, rng: () => number): boolean {
  return !hasWeapon && rng() < CAR_WINDOW_BARE_HAND_CUT_CHANCE;
}

/** Tay nào bị trầy khi đập kính tay không (trái / phải 50-50). */
export function smashCutPart(rng: () => number): 'armL' | 'armR' {
  return rng() < 0.5 ? 'armL' : 'armR';
}

/** Điền HP kính cho xe chưa có (spawn cũ / save cũ) — kính còn nguyên. */
export function migrateCarWindow<T extends CarWindowState>(car: T): T {
  if (car.windowHp === undefined) car.windowHp = CAR_WINDOW_HP;
  return car;
}
