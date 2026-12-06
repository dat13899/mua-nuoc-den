// GĐ22 — Cài đặt chất lượng đồ họa & phong cách nhân vật (pure, no Phaser).
// Lưu trong localStorage (tách riêng khỏi save run nên không đổi SAVE_VERSION).

export type GraphicsQuality = 'low' | 'medium' | 'high';
export type PlayerVisualStyle = 'survivor1993' | 'ninja';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  playerStyle: PlayerVisualStyle;
}

export interface GraphicsPreset {
  lightmap: boolean;
  lightmapScale: number;
  sunShadows: boolean;
  waterRipples: boolean;
  decalsMax: number;
  particlesMax: number;
  vignette: boolean;
  worldSprites: boolean;
}

export const GFX_STORAGE_KEY = 'zomboid-hanoi-gfx-v1';

export const DEFAULT_GFX_SETTINGS: GraphicsSettings = {
  quality: 'high',
  playerStyle: 'survivor1993',
};

export function defaultGraphicsSettings(isTouch = false): GraphicsSettings {
  return {
    quality: isTouch ? 'medium' : 'high',
    playerStyle: 'survivor1993',
  };
}

export function graphicsPreset(q: GraphicsQuality): GraphicsPreset {
  if (q === 'low') {
    return {
      lightmap: false,
      lightmapScale: 0.25,
      sunShadows: false,
      waterRipples: false,
      decalsMax: 30,
      particlesMax: 24,
      vignette: false,
      worldSprites: true,
    };
  }
  if (q === 'medium') {
    return {
      lightmap: true,
      lightmapScale: 0.5,
      sunShadows: true,
      waterRipples: true,
      decalsMax: 70,
      particlesMax: 60,
      vignette: true,
      worldSprites: true,
    };
  }
  return {
    lightmap: true,
    lightmapScale: 0.5,
    sunShadows: true,
    waterRipples: true,
    decalsMax: 120,
    particlesMax: 120,
    vignette: true,
    worldSprites: true,
  };
}

export function graphicsQualityLabel(q: GraphicsQuality): string {
  if (q === 'low') return 'Thấp';
  if (q === 'medium') return 'Trung bình';
  return 'Cao';
}

export function nextGraphicsQuality(q: GraphicsQuality): GraphicsQuality {
  if (q === 'low') return 'medium';
  if (q === 'medium') return 'high';
  return 'low';
}

export function playerStyleLabel(style: PlayerVisualStyle): string {
  return style === 'ninja' ? 'Ninja' : 'Hà Nội 1993';
}

export function loadGraphicsSettings(isTouch = false): GraphicsSettings {
  const def = defaultGraphicsSettings(isTouch);
  try {
    const raw = localStorage.getItem(GFX_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const quality: GraphicsQuality =
      parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high'
        ? parsed.quality
        : def.quality;
    const playerStyle: PlayerVisualStyle =
      parsed.playerStyle === 'ninja' || parsed.playerStyle === 'survivor1993'
        ? parsed.playerStyle
        : def.playerStyle;
    return { quality, playerStyle };
  } catch {
    return def;
  }
}

export function saveGraphicsSettings(s: GraphicsSettings): void {
  try {
    localStorage.setItem(GFX_STORAGE_KEY, JSON.stringify(s));
  } catch {
    // localStorage có thể bị chặn (private mode)
  }
}
