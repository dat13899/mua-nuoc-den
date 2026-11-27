// Vũ khí cận chiến: what the right mouse button swings on the river maps. Each has its own reach,
// arc, speed and trick; bought and sharpened at the trader's boat (B), one carried at a time.

export type MeleeId = 'DAO_RUA' | 'MA_TAU' | 'GIAO' | 'BUA' | 'LIEM' | 'GAY';

export interface MeleeDef {
  name: string;
  desc: string;
  cost: number;
  dmg: number;
  /** half-angle of the sweep (radians); PI = all around */
  arc: number;
  reach: number;
  cd: number;
  knock: number;
  /** stun on hit (seconds) */
  stun: number;
  /** blade, handle and trail colours */
  blade: string;
  trail: string;
  /** THRUST: a straight jab that runs through a line; SPIN: whirl all around; SWEEP: an arc */
  shape: 'SWEEP' | 'THRUST' | 'SPIN';
  trick: string;
}

export const MELEE: Record<MeleeId, MeleeDef> = {
  DAO_RUA: { name: 'Dao rựa', desc: 'Con dao phát cỏ của nhà. Gọn, êm, chém xong là phát luôn cỏ.', cost: 0, dmg: 45, arc: 1.0, reach: 58, cd: 0.45, knock: 140, stun: 0, blade: '#c8d4dc', trail: '#e8f0f4', shape: 'SWEEP', trick: 'Con nào đang bị giữ, bị choáng thì chém gấp đôi.' },
  MA_TAU: { name: 'Mã tấu', desc: 'Lưỡi dài cong, nặng tay. Chém liền ba nhát thì nhát thứ ba bổ xuống gấp đôi.', cost: 120, dmg: 58, arc: 1.15, reach: 68, cd: 0.5, knock: 170, stun: 0, blade: '#dce4e8', trail: '#ffffff', shape: 'SWEEP', trick: 'Chuỗi 3 nhát: nhát cuối ×2.' },
  GIAO: { name: 'Tầm vông vạt nhọn', desc: 'Cây tầm vông vót nhọn đầu. Đâm xa, xuyên qua cả hàng Người Chìm.', cost: 90, dmg: 52, arc: 0.22, reach: 128, cd: 0.6, knock: 220, stun: 0.2, blade: '#d8c070', trail: '#f0e0a0', shape: 'THRUST', trick: 'Xuyên hết mọi con trên đường đâm.' },
  BUA: { name: 'Búa tạ', desc: 'Búa đập cọc. Vung chậm, mà trúng là choáng váng, đất rung.', cost: 160, dmg: 110, arc: 1.3, reach: 62, cd: 1.1, knock: 300, stun: 1.2, blade: '#8a8a90', trail: '#c8b890', shape: 'SWEEP', trick: 'Choáng 1.2 giây, hất văng.' },
  LIEM: { name: 'Liềm gặt', desc: 'Liềm cắt lúa. Nhẹ, lẹ, cong như trăng non.', cost: 70, dmg: 30, arc: 1.5, reach: 54, cd: 0.28, knock: 80, stun: 0, blade: '#e0e8ec', trail: '#d0f0c0', shape: 'SWEEP', trick: 'Con nào đang bị giữ, bị choáng thì chém gấp ba.' },
  GAY: { name: 'Gậy tre võ', desc: 'Cây gậy tre của ông thầy võ làng. Múa một vòng quanh người, ai sát bên cũng văng ra.', cost: 110, dmg: 28, arc: Math.PI, reach: 76, cd: 0.7, knock: 320, stun: 0.6, blade: '#b8a050', trail: '#e8d890', shape: 'SPIN', trick: 'Quét trọn một vòng, hất văng, choáng nhẹ.' },
};
export const MELEE_ORDER = Object.keys(MELEE) as MeleeId[];
export const MELEE_MAX_LV = 5;

export function meleeCost(id: MeleeId, lv: number) {
  return 40 + lv * 40 + Math.round(MELEE[id].cost * 0.2);
}

/** The swing as it plays out: a crescent, a jab line or a full whirl in the weapon's colours */
export function renderSwing(ctx: CanvasRenderingContext2D, id: MeleeId, x: number, y: number, ang: number, k: number) {
  const m = MELEE[id];
  const snap = (q: number) => Math.round(q / 2) * 2;
  ctx.globalAlpha = 0.9 * (1 - k * 0.6);
  if (m.shape === 'THRUST') {
    const len = m.reach * Math.min(1, k * 2.2);
    for (let r = 10; r <= len; r += 3) {
      ctx.fillStyle = r > len - 10 ? m.trail : '#6a5028';
      ctx.fillRect(snap(x + Math.cos(ang) * r), snap(y - 18 + Math.sin(ang) * r * 0.8), 2, 2);
    }
    ctx.fillStyle = m.blade;
    ctx.fillRect(snap(x + Math.cos(ang) * len) - 2, snap(y - 18 + Math.sin(ang) * len * 0.8) - 2, 4, 4);
  } else {
    const steps = m.shape === 'SPIN' ? 24 : 10;
    const r0 = m.reach - 18;
    for (let i = 0; i <= steps; i++) {
      const a = ang - m.arc + (2 * m.arc * i * Math.min(1, k * 1.6)) / steps;
      for (let rr = r0; rr <= m.reach - 4; rr += 4) {
        ctx.fillStyle = rr >= m.reach - 6 ? m.trail : m.blade;
        ctx.fillRect(snap(x + Math.cos(a) * rr), snap(y - 18 + Math.sin(a) * rr * 0.8), id === 'BUA' ? 4 : 2, id === 'BUA' ? 4 : 2);
      }
    }
  }
  ctx.globalAlpha = 1;
}
