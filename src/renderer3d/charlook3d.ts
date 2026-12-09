// Ngoại hình nhân vật chính — dân thường Hà Nội kiểu Project
// Zomboid (charlook): màu da/tóc/áo/quần chọn ở màn tạo nhân vật
// (nút swatch), mặc định giữ đúng màu rig cũ nên nhân vật cũ không
// đổi mặt; vũ khí cận chiến đeo sau lưng khi không cầm (ưu tiên
// katana). Module thuần, không THREE/DOM. Lưu save qua fragment
// 'appearance' (field optional `appearance`, không bump v5 — save
// cũ không có thì mặc định cũ).
import { registerSaveFragment, type SaveCtx } from './save3d';

/** Màu ngoại hình (mã màu hex) — 4 trường chọn ở màn tạo nhân vật. */
export interface Appearance {
  skin: number;
  hair: number;
  shirt: number;
  pants: number;
}

/** Màu mặc định = đúng màu rig cũ (da 0xf2cfa8, tóc 0x1e1a16, áo
 *  xanh dương 0x2f68a8, quần xám đậm 0x3a3f4a). */
export const APPEARANCE_DEFAULTS: Appearance = {
  skin: 0xf2cfa8,
  hair: 0x1e1a16,
  shirt: 0x2f68a8,
  pants: 0x3a3f4a,
};

/** Nhãn tiếng Việt từng trường ngoại hình. */
export const APPEARANCE_LABELS: Record<keyof Appearance, string> = {
  skin: 'Màu da',
  hair: 'Màu tóc',
  shirt: 'Màu áo',
  pants: 'Màu quần',
};

/** 1 lựa chọn trong hàng swatch: nhãn + mã màu. */
export interface AppearanceOption {
  label: string;
  value: number;
}

/** Các lựa chọn từng trường (dân thường Hà Nội, màu đọc được từ
 *  trên cao trên nền đường/cỏ; đỏ là màu nổi nhất, trắng/xám nhạt
 *  nhất — vẫn phân biệt được nhờ vòng vàng + ba lô + bóng). */
export const APPEARANCE_OPTIONS: Record<keyof Appearance, AppearanceOption[]> = {
  skin: [
    { label: 'Sáng', value: 0xf7d7b0 },
    { label: 'Trung bình', value: 0xf2cfa8 },
    { label: 'Ngăm', value: 0xc68e5e },
  ],
  hair: [
    { label: 'Đen', value: 0x1e1a16 },
    { label: 'Nâu', value: 0x6b4423 },
    { label: 'Bạc', value: 0xb8b8b8 },
  ],
  shirt: [
    { label: 'Xanh dương', value: 0x2f68a8 },
    { label: 'Đỏ', value: 0xa83232 },
    { label: 'Xanh lá', value: 0x3a7d44 },
    { label: 'Xám', value: 0x6e6e6e },
    { label: 'Trắng', value: 0xe8e4da },
  ],
  pants: [
    { label: 'Xám đậm', value: 0x3a3f4a },
    { label: 'Xanh jeans', value: 0x2e4a6b },
    { label: 'Đen', value: 0x1c1c1c },
    { label: 'Nâu', value: 0x6b4a2f },
  ],
};

/** Validate ngoại hình từ save: mỗi trường phải là 1 mã màu trong
 *  danh sách lựa chọn của trường đó, sai/thiếu thì về mặc định.
 *  Save cũ (không có field) và save hỏng đều về mặc định cũ. */
export function sanitizeAppearance(raw: unknown): Appearance {
  const out: Appearance = { ...APPEARANCE_DEFAULTS };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const field of ['skin', 'hair', 'shirt', 'pants'] as const) {
    const v = (raw as Record<string, unknown>)[field];
    if (typeof v === 'number' && Number.isInteger(v) && APPEARANCE_OPTIONS[field].some((o) => o.value === v)) {
      out[field] = v;
    }
  }
  return out;
}

/** Vũ khí đeo sau lưng: ưu tiên katana nếu có trong túi, không thì
 *  vũ khí cận chiến đầu tiên trong túi (theo thứ tự túi). Vũ khí
 *  đang cầm không tính (đang ở tay, lưng phải trống). Hết vũ khí
 *  cận chiến thì lưng trống. */
export function pickBackWeaponId(ownedMeleeIds: readonly string[], equippedId: string | null): string | null {
  const pool = ownedMeleeIds.filter((id) => id !== equippedId);
  if (pool.includes('katana')) return 'katana';
  return pool.length > 0 ? pool[0] : null;
}

/** Save host (main3d.ts binds appearance hiện tại + apply). */
export interface AppearanceSaveHost {
  appearance(): Appearance;
  setAppearance(a: Appearance): void;
  /** Vẽ lại màu rig + vũ khí đeo lưng theo appearance hiện tại. */
  applyAppearance(): void;
}

export function registerAppearanceSave(): void {
  registerSaveFragment({
    id: 'appearance', keys: ['appearance'], phase: 'main',
    save: (ctx: SaveCtx) => ({ appearance: { ...ctx.appearance!.appearance() } }),
    restore: (data, ctx) => {
      const h = ctx.appearance!;
      h.setAppearance(sanitizeAppearance(data.appearance));
      h.applyAppearance();
    },
  });
}
