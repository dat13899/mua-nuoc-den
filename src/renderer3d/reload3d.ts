// Đợt 15 — Băng đạn + nạp đạn súng kiểu Project Zomboid thật.
// Thuần (không THREE/DOM, không Math.random mặc định — rng bơm từ
// ngoài để node-check stub được, như combat3d.ts làm với bite).
//
// Luật Zomboid đã chốt (port từ data 2D đã chết trong src/items.ts —
// magSize/reloadTime/wearPerShot chỉ định nghĩa ở đó, không module
// 3D nào đọc; catalog 3D riêng trong main3d.ts nay mang 3 field này):
// - Bắn tiêu hao đạn TRONG BĂNG (inst.ammo), không trừ thẳng túi.
//   Hết băng thì không bắn được ("Hết đạn trong băng — [R] nạp đạn").
// - Nạp đạn tốn reloadTime của từng súng; kỹ năng Nạp đạn giảm thời
//   gian −5%/cấp (sàn 50%). Nạp = đạn thừa trong băng trả về túi rồi
//   nạp đầy tới magSize (đúng vanilla — về số học tương đương nạp bù
//   từ túi lên tới magSize, xem ammoToLoad).
// - Kẹt súng: mỗi phát có tỉ lệ kẹt theo wearPerShot (súng càng mòn
//   càng dễ kẹt); viên gây kẹt vẫn bắn bình thường, súng kẹt từ phát
//   SAU; [R] gỡ kẹt trước rồi mới nạp.
// - Súng vào túi lần đầu (loot / khởi đầu / nhặt lại sau khi đã vứt
//   hết): roll như rollLoot 2D — một nửa số lần nạp sẵn 1..magSize
//   viên, một nửa rỗng (đúng vanilla "súng nhặt được đôi khi đã nạp").
// - Trạng thái băng đạn theo từng LOẠI súng (Record<gunId, ...>):
//   túi 3D gộp stack theo id nên 1 trạng thái / 1 loại súng là nhất
//   quán với kiến trúc hiện tại; súng rời túi hẳn thì xóa state để
//   lần nhặt sau roll lại từ đầu.
// - Không đổi sát thương/XP súng, không đổi logic xe/xăng.
import { registerSaveFragment, type SaveCtx } from './save3d';

// Re-export registry cho node-check (check_reload3d.mjs bundle module
// này để test fragment save/restore qua registry thật).
export { assembleSave, restoreSave, saveFragmentIds, saveFragmentKeys } from './save3d';

/** Trạng thái băng đạn của 1 loại súng (lưu save, field optional). */
export interface GunMagState {
  /** đạn đang nạp trong băng (0..magSize) */
  ammo: number;
  /** súng kẹt — không bắn được cho tới khi gỡ kẹt */
  jammed: boolean;
  /** độ bền 0..100 — trừ wearPerShot mỗi phát, càng mòn càng dễ kẹt */
  condition: number;
}

/** Nạp đạn đang chạy (transient, không lưu save — load lại thì hủy). */
export interface ReloadState {
  gunId: string;
  totalSec: number;
  leftSec: number;
}

/** XP Nạp đạn: nạp xong +12, gỡ kẹt +6. */
export const RELOAD_XP = 12;
export const UNJAM_XP = 6;

/** Súng vào túi lần đầu: 50% rỗng, 50% nạp sẵn 1..magSize viên. */
export function freshGunMag(magSize: number, rng: () => number = Math.random): GunMagState {
  const loaded = rng() < 0.5;
  return {
    ammo: loaded ? 1 + Math.floor(rng() * magSize) : 0,
    jammed: false,
    condition: 100,
  };
}

/** Băng ĐẦY (đợt 34): chỉ dùng cho súng khởi đầu — bộ đồ chung là đồ
 *  CHO SẴN, không phải súng loot. 2D GĐ82 gốc đã là "nạp sẵn 15 viên
 *  + 15 viên rời": nhân vật mới luôn có súng dùng được ngay thay vì
 *  50% mở game ra súng rỗng. Súng loot vẫn roll freshGunMag (đúng
 *  vanilla — súng nhặt được có thể rỗng). */
export function fullGunMag(magSize: number): GunMagState {
  return { ammo: magSize, jammed: false, condition: 100 };
}

/** Thời gian nạp thực tế: reloadTime × (1 − 5% × (cấp Nạp đạn − 1)),
 *  sàn 50% (cap kỹ năng 10 → tối thiểu ×0,55 nên sàn chỉ là lưới an toàn). */
export function reloadTimeFor(baseSec: number, reloadingLevel: number): number {
  return baseSec * Math.max(0.5, 1 - 0.05 * (Math.max(1, reloadingLevel) - 1));
}

/** Tỉ lệ kẹt mỗi phát: wearPerShot × 2% × (1 + (100 − condition)/50).
 *  Lục 9mm mới (wear 0,4, condition 100) ≈ 0,8%/phát; mòn hẳn ≈ 2,4%.
 *  Săn 12 ly (wear 0,6): 1,2% → 3,6%. */
export function jamChancePerShot(wearPerShot: number, condition: number): number {
  return wearPerShot * 0.02 * (1 + (100 - Math.max(0, Math.min(100, condition))) / 50);
}

/** Số đạn nạp được khi bấm [R]: min(chỗ trống trong băng, đạn trong túi).
 *  Tương đương vanilla (đạn thừa trong băng trả về túi rồi nạp đầy):
 *  nạp = min(magSize − ammoTrongBăng, đạnTúi + đạnThừaTrongBăng) −
 *  đạnThừaTrongBăng = min(magSize − ammoTrongBăng, đạnTúi). */
export function ammoToLoad(magAmmo: number, magSize: number, bagAmmo: number): number {
  return Math.max(0, Math.min(magSize - magAmmo, bagAmmo));
}

/** Bắt đầu nạp đạn (đã qua gate: có súng, chưa kẹt, băng chưa đầy,
 *  túi còn đạn tương thích). */
export function startReload(gunId: string, baseSec: number, reloadingLevel: number): ReloadState {
  const totalSec = reloadTimeFor(baseSec, reloadingLevel);
  return { gunId, totalSec, leftSec: totalSec };
}

/** Tick nạp đạn theo dt (chỉ khi sim chạy). Trả true khi nạp xong. */
export function tickReload(r: ReloadState, dt: number): boolean {
  r.leftSec -= dt;
  return r.leftSec <= 0;
}

/** Làm sạch gunMags khi load save: chỉ giữ súng còn có magSize, kẹp
 *  ammo 0..magSize, condition 0..100, jammed ép boolean. */
export function sanitizeGunMags(
  raw: unknown,
  magSizeOf: (id: string) => number | undefined,
): Record<string, GunMagState> {
  const out: Record<string, GunMagState> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const magSize = magSizeOf(id);
    if (magSize === undefined || !v || typeof v !== 'object') continue;
    const m = v as { ammo?: unknown; jammed?: unknown; condition?: unknown };
    out[id] = {
      ammo: Math.max(0, Math.min(magSize, Math.floor(Number(m.ammo) || 0))),
      jammed: m.jammed === true,
      condition: Math.max(0, Math.min(100, Number(m.condition) || 0)),
    };
  }
  return out;
}

export interface ReloadSaveHost {
  getGunMags(): Record<string, GunMagState>;
  setGunMags(m: Record<string, GunMagState>): void;
  magSizeOf(id: string): number | undefined;
}

/** Fragment save 'reload' (field optional `gunMags`, không bump v5 —
 *  save cũ thiếu thì restore về {} rồi main3d backfill súng trong túi).
 *  Host đọc qua ctx.reload (pattern hotbar) — register không đối số. */
export function registerReloadSave(): void {
  registerSaveFragment({
    id: 'reload', keys: ['gunMags'], phase: 'main',
    save: (ctx: SaveCtx) => ({ gunMags: { ...ctx.reload!.getGunMags() } }),
    restore: (data, ctx) => {
      const h = ctx.reload!;
      h.setGunMags(sanitizeGunMags(data.gunMags, h.magSizeOf));
    },
  });
}
