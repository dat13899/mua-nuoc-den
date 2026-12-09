// Tùy chọn đồ họa / fullscreen kiểu Project Zomboid (UI đợt 11) —
// CHỈ đổi cách hiển thị, không đổi logic game: 3 mức đồ họa (Cao /
// Trung bình / Thấp) + nút toàn màn hình. Mức đồ họa đổi 2 thứ duy
// nhất: pixelRatio cap và bật/tắt shadow map; độ phân giải render
// mặc định (khi chưa chỉnh) giữ nguyên mức Cao như cũ. Không THREE,
// không DOM — dùng được trong node check.
export type GraphicsQuality = 'high' | 'medium' | 'low';

export const GRAPHICS_QUALITIES: readonly GraphicsQuality[] = ['high', 'medium', 'low'] as const;

export interface GraphicsPreset {
  /** Nhãn tiếng Việt hiện trong Cài đặt. */
  label: string;
  /** Trần pixelRatio: Cao 1.25 (như cũ) / Trung bình 1.0 / Thấp 0.75. */
  pixelRatioCap: number;
  /** Bật shadow map (PCFSoft) hay tắt hẳn. */
  shadows: boolean;
}

export const GRAPHICS_PRESETS: Record<GraphicsQuality, GraphicsPreset> = {
  high: { label: 'Cao', pixelRatioCap: 1.25, shadows: true },
  medium: { label: 'Trung bình', pixelRatioCap: 1.0, shadows: true },
  low: { label: 'Thấp', pixelRatioCap: 0.75, shadows: false },
};

export const DEFAULT_GRAPHICS_QUALITY: GraphicsQuality = 'high';

/** Giá trị rác / thiếu / sai kiểu thì về 'high' (mặc định cũ). */
export function sanitizeGraphicsQuality(v: unknown): GraphicsQuality {
  return v === 'medium' || v === 'low' ? v : 'high';
}

export function graphicsPixelRatioCap(q: GraphicsQuality): number {
  return GRAPHICS_PRESETS[sanitizeGraphicsQuality(q)].pixelRatioCap;
}

export function graphicsShadowsEnabled(q: GraphicsQuality): boolean {
  return GRAPHICS_PRESETS[sanitizeGraphicsQuality(q)].shadows;
}

export function graphicsQualityLabel(q: GraphicsQuality): string {
  return GRAPHICS_PRESETS[sanitizeGraphicsQuality(q)].label;
}
