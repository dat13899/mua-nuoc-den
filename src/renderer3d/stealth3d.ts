// Lén lút + rig số liệu 3D (pillar A1, phase 2) — pure TypeScript
// (không THREE, không DOM) để node-check được, như zombieAi3d.ts /
// dog3d.ts. Phần mesh + phím bấm + autotest sống trong main3d.ts.
//
// Số liệu (plan phase 2, KHÔNG phải vanilla — vanilla B41/B42 không
// có lén lút kiểu này cho bản 3D rút gọn, ghi rõ để đợt sau khỏi
// nhầm là "sai vanilla"):
// - Lén lút [Ctrl] là TOGGLE (bấm 1 lần bật, bấm nữa tắt — giữ phím
//   suốt lúc di chuyển mỏi tay mà không thêm được gì; Shift chạy /
//   lên xe tự đứng dậy).
// - Tốc lén = tốc thường ×0.56 (đi 7.8 → 4.37 m/s; chạy bị khóa
//   khi đang lén — chạy là đứng dậy rồi mới chạy).
// - Bước chân lén ồn 8m → 3m: hệ số 3/8 = 0.375 nhân vào bán kính
//   nghe bước chân của zombie (hearWalk/hearRun trong ZAI).
// - Tầm nhìn zombie ×0.55 khi người chơi lén (ngày 28 → 15.4m,
//   đêm 16 → 8.8m); nhìn sau lưng 4m (rearSight) KHÔNG đổi.
// - Đánh lén sau lưng ×1.6: zombie quay lưng về phía người chơi
//   (hướng mặt zombie lấy từ vận tốc — zombie không lưu hướng nhìn
//   riêng, xem zombieAi3d.ts) thì đòn cận chiến ×1.6.
// - UI đợt 9 — quá tải: tỉ lệ túi/trần >= 80% thì chậm 10%,
//   >= 100% thì chậm 25% (xem overload3d.ts); weightRatio là tham
//   số tùy chọn — không truyền thì không phạt (giữ nguyên mọi
//   call site + unit test cũ).
import { overloadSpeedMult } from './overload3d';

/** Toàn bộ hệ số lén lút A1 — 1 chỗ duy nhất để đổi số. */
export const STEALTH3D = {
  /** Tốc độ khi lén = tốc thường × hệ số này. */
  speedMult: 0.56,
  /** Bán kính nghe bước chân khi lén: 8m → 3m (3/8). */
  footstepNoiseMult: 3 / 8,
  /** Bước chân lén gây ồn 3m (8 × 0.375) — số tròn để HUD/test đọc. */
  footstepNoiseRadius: 3,
  /** Bước chân đi thường gây ồn 8m (khớp ZAI.hearWalk.walker). */
  footstepNoiseRadiusWalk: 8,
  /** Tầm nhìn zombie × hệ số này khi người chơi đang lén. */
  sightMult: 0.55,
  /** Đánh lén sau lưng × hệ số này (chỉ cận chiến). */
  backstabMult: 1.6,
  /** Tốc đi thường / chạy nước rút (m/s) — khớp main3d.ts. */
  walkSpeed: 7.8,
  runSpeed: 13,
} as const;

/** Tốc độ di chuyển (m/s) của người chơi: chạy Shift × lén × trait
 *  × quá tải (weightRatio = túi/trần hiệu dụng; >= 0,8 chậm 10%,
 *  >= 1 chậm 25% — xem overload3d.ts).
 *  Đang lén thì KHÔNG chạy được (Shift đứng dậy trước — xem
 *  toggleSneak / animate trong main3d.ts), nên sprinting + sneaking
 *  cùng lúc tính như đi thường lén. */
export function moveSpeed3d(opts: { sneaking: boolean; sprinting: boolean; runnerTrait: boolean; weightRatio?: number }): number {
  const base = opts.sprinting && !opts.sneaking ? STEALTH3D.runSpeed : STEALTH3D.walkSpeed;
  const trait = opts.runnerTrait ? 1.15 : 1.0;
  const sneak = opts.sneaking ? STEALTH3D.speedMult : 1;
  const load = overloadSpeedMult(opts.weightRatio ?? 0);
  return base * trait * sneak * load;
}

/** Bán kính nghe bước chân (m) của 1 zombie khi người chơi di
 *  chuyển: lén thì 8m → 3m, thường giữ nguyên bán kính gốc. */
export function footstepNoiseRadius3d(baseRadius: number, sneaking: boolean): number {
  return sneaking ? baseRadius * STEALTH3D.footstepNoiseMult : baseRadius;
}

/** Tầm nhìn (m) của zombie theo ngày/đêm + người chơi có lén không. */
export function sightRange3d(night: boolean, sneaking: boolean): number {
  const base = night ? 16 : 28; // khớp ZAI.sightDay/sightNight
  return sneaking ? base * STEALTH3D.sightMult : base;
}

/** Người chơi có đang đứng SAU LƯNG zombie không — đòn cận chiến
 *  từ sau lưng được ×1.6. Hướng mặt zombie = hướng vận tốc
 *  (vx, vz); (dx, dz) = vector zombie → người chơi. Sau lưng khi
 *  góc giữa hướng mặt và hướng tới người chơi > 90° (dot < 0).
 *  Zombie đứng yên (vận tốc ~0) thì không xác định được hướng mặt
 *  → không tính là sau lưng. */
export function isAttackFromBehind3d(zbVx: number, zbVz: number, dx: number, dz: number): boolean {
  const vLen = Math.hypot(zbVx, zbVz);
  const dLen = Math.hypot(dx, dz);
  if (vLen < 0.01 || dLen < 0.01) return false;
  const dot = (dx * zbVx + dz * zbVz) / (dLen * vLen);
  return dot < 0;
}

/** Sát thương cận chiến sau khi tính đánh lén sau lưng (làm tròn
 *  như damageZombie trong main3d.ts). */
export function meleeDamageWithBackstab3d(baseDmg: number, fromBehind: boolean): number {
  return Math.round(baseDmg * (fromBehind ? STEALTH3D.backstabMult : 1));
}
