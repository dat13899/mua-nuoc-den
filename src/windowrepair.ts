// GĐ73 — Lắp kính xe mới (kiểu Project Zomboid).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.
//
// AUDIT — xe đã có gì trước GĐ73 (xem src/vehicles.ts + src/carwindows.ts):
//   CÓ: kính xe 40 HP (GĐ72) — đập kính vào xe khóa (ồn 25m, tay không
//   25% trầy), zombie đập kính (shambler 4 cú, runner 4, crawler 5) rồi
//   cắn người trong xe, kính vỡ thì mưa hắt vào 1/2; sửa xe (R), thay
//   ắc-quy / má phanh / lốp (GĐ57), tua vít đã có sẵn trong game.
//   CHƯA CÓ: tháo kính ở xe khác đem lắp vào xe mình — GĐ72 ghi rõ
//   "lắp kính mới để phase sau". Kính vỡ thì ở nguyên trạng thái vỡ.
//
// Zomboid thật (căn cứ trong comment từng hằng số — eso-ui wiki,
// trang Front Window, B42):
// - Tháo / lắp kính xe cần TUA VÍT + Cơ khí 3 (bảng "Install Tools /
//   Install Skill / Remove Tools / Remove Skill": Screwdriver /
//   Mechanics 3 cho cả hai chiều; kèm kiến thức "Basic Mechanics").
//   Quy tắc B41-era lỏng hơn (wotpack: tháo kính cần tua vít + Cơ khí
//   1 trở lên; tháo luôn được khi đã mở được 1 cửa, hay trượt khi xe
//   khóa hẳn) — game này theo bảng B42 (cổng cứng Cơ khí 3) như các
//   cổng sửa xe khác (thay ắc-quy Cơ khí 1 + Điện 1, má phanh Cơ khí 2).
// - Kiến thức "Basic Mechanics" (đọc sách hướng dẫn xe theo loại xe)
//   KHÔNG được mô hình hóa trong game này — game không có hệ sách
//   hướng dẫn xe, nên cổng chỉ là Cơ khí 3 + tua vít (ghi rõ).
// - Kính xe nặng 3 kg (wiki: Weight 3).
// - "A broken window stays broken until you fit a new one" — kính vỡ
//   không tự lành, chỉ lắp kính mới mới hết vỡ.
// - Tháo kính cẩn thận thì KHÔNG ồn (đó là điểm khác với đập kính —
//   đập thì ồn 25m, tháo thì lặng lẽ) và không đứt tay.
//
// Số liệu chốt (ghi rõ chỗ nào tự chốt — không có số vanilla công bố):
// - XE NGUỒN (donor): xe hỏng (thân 0) HOẶC xe không lái được (hết
//   xăng / động cơ 0 / ắc-quy 0) HOẶC xe nát (thân < 50). Xe còn tốt
//   (lái được + thân ≥ 50) thì KHÔNG tháo được — để dành mà lái.
//   Spawn: thân 40–100, động cơ 30–100, xăng 0–80% bình (xem
//   spawnCars) nên ~1/6 xe đỗ sẵn đã là xe nát (thân < 50) + mọi xe
//   bị phá trong lúc chơi; luôn có xe nguồn để tháo.
// - Tháo / lắp là timed action 15 giây thật × hệ số Cơ khí (cùng cỡ
//   thay lốp 15s — công việc vặn vít tương đương; tự chốt).
// - Tháo / lắp xong cho 8 XP Cơ khí (bằng câu dây thành công — công
//   việc tương đương; xem SKILL_XP.mechanicsWindow).
// - Kính xe là 1 loại chung cho mọi xe 4 bánh (đơn giản hóa — vanilla
//   chia FrontWindow1/2/3 theo loại xe; game này không có loại kính
//   theo xe). Xe 2 bánh không có kính nên không áp dụng.
// - Kính xe CHỈ lấy được bằng cách tháo ở xe hỏng — không loot trong
//   container. Vanilla cũng loot được kính ở garage, nhưng game này
//   không có container garage riêng; thêm loot sẽ làm vòng lặp tháo
//   xe vô nghĩa nên không thêm (ghi rõ).
// - Tháo kính ở xe KHÓA vẫn được (đơn giản hóa — game không có trạng
//   thái khóa từng cửa; khóa xe hỏng coi như đã hỏng theo xe).
// - Lắp kính vào xe hỏng (thân 0) vẫn được — kính là đồ rời, không
//   phải sửa chữa; Zomboid cũng cho lắp đồ vào xe hỏng (xe chỉ không
//   lái được thôi).
import { CAR_WINDOW_HP, breakCarWindow, windowBroken } from './carwindows';

/** Cơ khí cần để tháo kính xe (B42 wiki: Mechanics 3). */
export const WINDOW_REMOVE_MECHANICS = 3;
/** Cơ khí cần để lắp kính xe (B42 wiki: Mechanics 3). */
export const WINDOW_INSTALL_MECHANICS = 3;
/** Thân xe dưới mức này thì xe coi là xe nát — tháo kính được. */
export const WINDOW_DONOR_BODY_MAX = 50;
/** Thời gian tháo / lắp kính (giây thật, × hệ số Cơ khí như sửa xe). */
export const WINDOW_WORK_TIME_SEC = 15;

/** Trạng thái xe tối thiểu mà các hàm dưới đây cần. */
export interface WindowCarState {
  /** 0-100 thân xe (0 = hỏng hoàn toàn). */
  body: number;
  /** 0-100 động cơ. */
  engine: number;
  /** Xăng còn trong bình. */
  fuel: number;
  /** % sạc ắc-quy (undefined = 100, như carCanDrive). */
  battery?: number;
  /** HP kính (undefined = xe cũ: còn nguyên). */
  windowHp?: number;
}

/**
 * Xe này có tháo kính được không — xe hỏng (thân 0), xe không lái được
 * (hết xăng / động cơ chết / ắc-quy cạn), hoặc xe nát (thân < 50).
 * Gương đúng carWrecked / carCanDrive trong vehicles.ts (check
 * windowrepair assert gương này trên xe spawn thật).
 */
export function isWindowDonor(car: WindowCarState): boolean {
  if (car.body <= 0) return true; // hỏng hoàn toàn
  const canDrive =
    car.fuel > 0 && car.engine > 0 && car.body > 0 && (car.battery ?? 100) > 0;
  if (!canDrive) return true; // xe chết máy / hết xăng / ắc-quy cạn
  return car.body < WINDOW_DONOR_BODY_MAX; // xe nát
}

export type WindowGate = { ok: true } | { ok: false; reason: string };

/** Tháo kính được không — kính còn nguyên + xe nguồn + Cơ khí 3 + tua vít. */
export function canRemoveWindow(
  car: WindowCarState,
  mechanicsLevel: number,
  hasScrewdriver: boolean,
): WindowGate {
  if (windowBroken(car)) return { ok: false, reason: 'broken' };
  if (!isWindowDonor(car)) return { ok: false, reason: 'notDonor' };
  if (mechanicsLevel < WINDOW_REMOVE_MECHANICS) return { ok: false, reason: 'skill' };
  if (!hasScrewdriver) return { ok: false, reason: 'tool' };
  return { ok: true };
}

/** Lắp kính được không — kính đang vỡ + Cơ khí 3 + tua vít + có kính trong túi. */
export function canInstallWindow(
  car: WindowCarState,
  mechanicsLevel: number,
  hasScrewdriver: boolean,
  hasPane: boolean,
): WindowGate {
  if (!windowBroken(car)) return { ok: false, reason: 'intact' };
  if (mechanicsLevel < WINDOW_INSTALL_MECHANICS) return { ok: false, reason: 'skill' };
  if (!hasScrewdriver) return { ok: false, reason: 'tool' };
  if (!hasPane) return { ok: false, reason: 'pane' };
  return { ok: true };
}

/** Tháo kính: xe nguồn mất kính (HP về 0). */
export function removeWindow(car: WindowCarState): void {
  breakCarWindow(car);
}

/** Lắp kính: kính về nguyên vẹn (HP đầy 40). */
export function installWindow(car: WindowCarState): void {
  car.windowHp = CAR_WINDOW_HP;
}
