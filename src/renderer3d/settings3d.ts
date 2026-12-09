// Menu Cài đặt kiểu Project Zomboid (UI đợt 4) — module thuần, không
// THREE/DOM: chỉ giữ dữ liệu cài đặt + validate + load/save qua
// storage được tiêm vào (dễ test bằng node: check truyền fake storage
// thay vì chạm localStorage thật).

import { DEFAULT_KEYMAP, sanitizeKeymap, type Keymap } from './keybind3d';
import { DEFAULT_GRAPHICS_QUALITY, sanitizeGraphicsQuality, type GraphicsQuality } from './graphics3d';

export interface GameSettings {
  /** Tắt hẳn âm thanh (master gain về 0). */
  sfxMuted: boolean;
  /** Âm lượng hiệu ứng 0..100 (%). */
  sfxVolume: number;
  /** UI đợt 9 — bật nhạc nền procedural (mặc định bật). */
  musicOn: boolean;
  /** UI đợt 12 — mixer: âm lượng nhạc nền 0..100 (%), mặc định 100
   *  (= đúng mức cũ: gain nhạc 0,06). */
  musicVolume: number;
  /** UI đợt 9 — bật ambient mưa/gió/zombie rên (mặc định bật). */
  ambientOn: boolean;
  /** UI đợt 12 — mixer: âm lượng ambient 0..100 (%), mặc định 100
   *  (= đúng mức cũ: gain ambient 1, mưa/gió/rên nhân chung qua
   *  node ambient). */
  ambientVolume: number;
  /** Độ nhạy xoay camera bằng kéo chuột phải 50..200 (%). */
  mouseSens: number;
  /** Tốc độ zoom bằng con lăn 50..200 (%). */
  zoomSpeed: number;
  /** Hiện dòng FPS · DC ở HUD top-right. */
  showFps: boolean;
  /** Hiện dòng tên đường ở HUD top-left. */
  showStreet: boolean;
  /** UI đợt 11 — mức đồ họa: 'high' (như cũ: pixelRatio cap 1.25 +
   *  shadow PCFSoft bật) / 'medium' (cap 1.0 + shadow bật) / 'low'
   *  (cap 0.75 + shadow tắt). Lưu cùng cài đặt, KHÔNG động tới save
   *  game, không bump v5. */
  graphicsQuality: GraphicsQuality;
  /** UI đợt 7 — keymap đổi phím tắt: hành động -> e.code (28 phím,
   *  mặc định = phím hiện tại của game). Lưu cùng cài đặt, KHÔNG
   *  động tới save game, không bump v5. */
  keymap: Keymap;
}

export const SETTINGS_KEY = 'hanoi_2026_3d_settings_v1';

export const DEFAULT_SETTINGS: GameSettings = {
  sfxMuted: false,
  sfxVolume: 80,
  musicOn: true,
  musicVolume: 100,
  ambientOn: true,
  ambientVolume: 100,
  mouseSens: 100,
  zoomSpeed: 100,
  showFps: true,
  showStreet: true,
  graphicsQuality: DEFAULT_GRAPHICS_QUALITY,
  keymap: { ...DEFAULT_KEYMAP },
};

function asBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function asClampedInt(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, Math.round(v)));
}

/** Validate dữ liệu thô (JSON từ localStorage có thể bị sửa tay / lỗi
 *  thời) về 1 GameSettings hợp lệ — sai kiểu thì về mặc định từng
 *  mục, không throw, không bịa giá trị ngoài biên cho phép. */
export function sanitizeSettings(raw: unknown): GameSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...DEFAULT_SETTINGS };
  const o = raw as Record<string, unknown>;
  return {
    sfxMuted: asBool(o.sfxMuted, DEFAULT_SETTINGS.sfxMuted),
    sfxVolume: asClampedInt(o.sfxVolume, 0, 100, DEFAULT_SETTINGS.sfxVolume),
    musicOn: asBool(o.musicOn, DEFAULT_SETTINGS.musicOn),
    musicVolume: asClampedInt(o.musicVolume, 0, 100, DEFAULT_SETTINGS.musicVolume),
    ambientOn: asBool(o.ambientOn, DEFAULT_SETTINGS.ambientOn),
    ambientVolume: asClampedInt(o.ambientVolume, 0, 100, DEFAULT_SETTINGS.ambientVolume),
    mouseSens: asClampedInt(o.mouseSens, 50, 200, DEFAULT_SETTINGS.mouseSens),
    zoomSpeed: asClampedInt(o.zoomSpeed, 50, 200, DEFAULT_SETTINGS.zoomSpeed),
    showFps: asBool(o.showFps, DEFAULT_SETTINGS.showFps),
    showStreet: asBool(o.showStreet, DEFAULT_SETTINGS.showStreet),
    graphicsQuality: sanitizeGraphicsQuality(o.graphicsQuality),
    keymap: sanitizeKeymap(o.keymap),
  };
}

/** Đọc cài đặt đã lưu (get = localStorage.getItem); chưa lưu / JSON
 *  hỏng / sai kiểu thì về mặc định — không throw. */
export function loadSettings(get: (key: string) => string | null): GameSettings {
  let raw: string | null = null;
  try {
    raw = get(SETTINGS_KEY);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
  if (raw === null) return { ...DEFAULT_SETTINGS };
  try {
    return sanitizeSettings(JSON.parse(raw) as unknown);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Ghi cài đặt (set = localStorage.setItem); storage lỗi thì lặng. */
export function saveSettings(set: (key: string, value: string) => void, s: GameSettings): void {
  try {
    set(SETTINGS_KEY, JSON.stringify(sanitizeSettings(s)));
  } catch {
    // localStorage đầy / bị chặn: cài đặt vẫn áp dụng cho phiên này.
  }
}
