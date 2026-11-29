// Chất lượng đồ họa (Thấp / Vừa / Cao) — công tắc chung cho cả pass nâng cấp đồ họa đột phá.
// Máy yếu chọn Thấp vẫn chơi mượt: hiệu ứng nặng chỉ bật ở Vừa/Cao, Thấp giữ lại đúng
// những gì cần để chơi (ánh sáng cơ bản, bóng đổ tối giản, mưa thẳng, phản chiếu bước 2).

export type GraphicsQuality = 'THAP' | 'VUA' | 'CAO';

export const GRAPHICS_QUALITY_LABELS: Record<GraphicsQuality, string> = {
  THAP: 'Thấp (máy yếu, mượt nhất)',
  VUA: 'Vừa (mặc định)',
  CAO: 'Cao (đẹp nhất, máy khỏe)',
};

export interface QualityGates {
  /** Bloom hậu kỳ (WebGL) / quầng sáng additive mạnh: 0 = tắt, 0.6 = vừa, 1 = đủ */
  bloom: number;
  /** Bóng đổ đầy đủ (cây, dân làng, Mực, trâu, bẫy): Thấp chỉ nhà + người chơi + Người Chìm */
  fullShadows: boolean;
  /** Phản chiếu nước mềm: vẽ thêm lượt mờ lệch sóng; Thấp dùng bước scanline 2 */
  softReflections: boolean;
  /** Mưa nghiêng theo gió + vòng gợn trên nước dày hơn */
  slantedRain: boolean;
  /** Lá rụng bay theo gió, đom đóm/sương dày hơn */
  fallingLeaves: boolean;
  /** Khói bếp bay theo gió */
  kitchenSmoke: boolean;
  /** Sao băng dày hơn đêm không trăng, cầu vồng đôi sau mưa */
  extraSky: boolean;
  /** Tia lửa + khói khi đánh trúng / hạ địch */
  combatSparks: boolean;
  /** Viền đen điện ảnh lúc chuyển ngày/đêm + vignette khi không có WebGL */
  cinema: boolean;
}

export const QUALITY_GATES: Record<GraphicsQuality, QualityGates> = {
  THAP: { bloom: 0, fullShadows: false, softReflections: false, slantedRain: false, fallingLeaves: false, kitchenSmoke: false, extraSky: false, combatSparks: false, cinema: false },
  VUA: { bloom: 0.6, fullShadows: true, softReflections: true, slantedRain: true, fallingLeaves: true, kitchenSmoke: true, extraSky: false, combatSparks: true, cinema: true },
  CAO: { bloom: 1, fullShadows: true, softReflections: true, slantedRain: true, fallingLeaves: true, kitchenSmoke: true, extraSky: true, combatSparks: true, cinema: true },
};

export function qualityGates(q: GraphicsQuality): QualityGates {
  return QUALITY_GATES[q] ?? QUALITY_GATES.VUA;
}

/** Số lá rụng / đom đóm theo mức: Thấp tắt, Vừa đủ, Cao dày hơn */
export function leafCountFor(q: GraphicsQuality, base: number): number {
  return q === 'THAP' ? 0 : q === 'CAO' ? Math.round(base * 1.6) : base;
}
