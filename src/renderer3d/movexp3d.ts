// XP sống thật cho 3 kỹ năng nhanh nhẹn (đợt 16 — tách kỹ năng
// theo vanilla B41). Pure TypeScript, không THREE/DOM, để node-check
// được như stealth3d.ts / exercise3d.ts.
//
// Theo LOGIC THẬT của Project Zomboid B41 (tự quyết theo chuẩn
// Zomboid, không hỏi lại):
// - Lén lút (Sneaking): tăng khi di chuyển LÉN gần zombie mà
//   zombie KHÔNG phát hiện ra mình — zombie "không thấy" khi nó
//   ở ngoài tầm nhìn lén (sightRange3d: ngày 15,4m / đêm 8,8m)
//   nhưng vẫn trong bán kính gần 20m. (Vanilla tính cả nón nhìn
//   120° + vật cản; game này dùng proxy khoảng cách — bảo thủ:
//   chỉ từ chối XP khi zombie chắc chắn thấy, không cho XP oan.)
// - Chạy nhanh (Sprinting): tăng khi CHẠY (Shift) + đang di
//   chuyển — không cần zombie gần.
// - Bước nhẹ (Lightfooted): tăng khi di chuyển (đi thường hoặc
//   lén, KHÔNG chạy) gần zombie mà zombie KHÔNG NGHE thấy bước
//   chân — ngoài bán kính ồn bước chân (đi thường 8m / lén 3m,
//   footstepNoiseRadius3d) nhưng trong 20m. Lén gần zombie mà
//   không bị thấy thì đồng thời luyện cả Lén lút + Bước nhẹ.
//
// Số liệu: mỗi 10 giây đủ điều kiện cho 5 XP Lén lút / 5 XP Chạy
// nhanh / 3 XP Bước nhẹ. Thang XP chung 80 + 60×cấp nên Lv.1→2
// (140 XP) cần ~4,7 phút chạy/lén đủ điều kiện liên tục — vừa
// phải cho game sinh tồn, không cày cuốc vô nghĩa.
// Tích lũy theo giây thực (dt render, cap 0,05/frame như animate)
// — đóng băng sim (pause/modal/chết) thì không tích vì khối di
// chuyển không chạy. Tích lũy dở giữ theo phiên, không lưu save
// (chỉ là phần lẻ của 1 chunk 10 giây, mất khi load lại cũng
// không đáng kể — như các accumulator phiên khác).

import { footstepNoiseRadius3d, sightRange3d } from './stealth3d';
import type { SkillKey } from './survival3d';

/** Toàn bộ hệ số XP di chuyển — 1 chỗ duy nhất để đổi số. */
export const MOVEXP3D = {
  /** Zombie trong bán kính này mới tính là "gần" (m). */
  nearRadiusM: 20,
  /** Giây đủ điều kiện để nhận 1 lần XP. */
  intervalSec: 10,
  /** XP Lén lút mỗi chunk 10 giây. */
  sneakingXp: 5,
  /** XP Chạy nhanh mỗi chunk 10 giây. */
  sprintingXp: 5,
  /** XP Bước nhẹ mỗi chunk 10 giây. */
  lightfootedXp: 3,
} as const;

/** Tích lũy giây đủ điều kiện theo từng kỹ năng (phiên chơi). */
export interface MoveXpState {
  sneak: number;
  sprint: number;
  light: number;
}

export function freshMoveXp(): MoveXpState {
  return { sneak: 0, sprint: 0, light: 0 };
}

export interface MoveXpInput {
  /** Người chơi có đang di chuyển thật không (đã đổi vị trí). */
  moving: boolean;
  /** Đang lén lút [Ctrl]. */
  sneaking: boolean;
  /** Đang chạy nước rút (Shift + có hướng di chuyển). */
  sprinting: boolean;
  /** Khoảng cách zombie sống gần nhất (m), Infinity khi không có. */
  nearestZombieDistM: number;
  /** Ban đêm (tầm nhìn zombie ngắn hơn). */
  night: boolean;
}

/** 1 nhịp XP di chuyển: cộng dồn dt vào các accumulator đủ điều
 *  kiện, trả về danh sách XP cần grant (có thể rỗng, hoặc nhiều
 *  hơn 1 khi dt lớn / lag frame). Không grant gì khi đứng yên. */
export function tickMoveXp(
  s: MoveXpState,
  dt: number,
  o: MoveXpInput,
): { key: SkillKey; amt: number }[] {
  if (!o.moving || dt <= 0) return [];
  const grants: { key: SkillKey; amt: number }[] = [];
  const drain = (acc: 'sneak' | 'sprint' | 'light', key: SkillKey, amt: number): void => {
    while (s[acc] >= MOVEXP3D.intervalSec) {
      s[acc] -= MOVEXP3D.intervalSec;
      grants.push({ key, amt });
    }
  };
  if (o.sprinting) {
    // Chạy nhanh: chỉ cần đang chạy, không cần zombie gần.
    s.sprint += dt;
    drain('sprint', 'sprinting', MOVEXP3D.sprintingXp);
    return grants;
  }
  // Đi thường / lén: chỉ luyện khi có zombie sống trong 20m.
  if (o.nearestZombieDistM > MOVEXP3D.nearRadiusM) return grants;
  if (o.sneaking && o.nearestZombieDistM > sightRange3d(o.night, true)) {
    // Lén + zombie ngoài tầm nhìn lén → không bị thấy: +Lén lút.
    s.sneak += dt;
    drain('sneak', 'sneaking', MOVEXP3D.sneakingXp);
  }
  if (o.nearestZombieDistM > footstepNoiseRadius3d(8, o.sneaking)) {
    // Zombie ngoài bán kính nghe bước chân → không bị nghe: +Bước nhẹ.
    s.light += dt;
    drain('light', 'lightfooted', MOVEXP3D.lightfootedXp);
  }
  return grants;
}
