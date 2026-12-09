// saveio3d.ts — Xuất/nhập save + báo lỗi khi ghi save, kiểu Project
// Zomboid (UI đợt 10). Module thuần: không three, không document,
// không window, không chạm storage (main3d giữ phần đọc/ghi/tải file).
//
// - Xuất: tải file JSON của 1 ô save (payload v5 nguyên vẹn, không
//   serialize lại) — tên file có tên nhân vật + ngày game.
// - Nhập: đọc file JSON, validate đúng luật như readSaveSlot (v5 +
//   mapFp + có state), hợp lệ thì ghi vào ô trống đầu tiên.
// - Lỗi ghi: saveGame không còn catch im lặng nữa (main3d toast).

import { checkMapFp } from '../mapFingerprint';
import type { SaveSlotMeta } from './saveload3d';

/** Kết quả validate file save nhập vào. */
export type SaveFileValidation =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; reason: string };

/** Validate text file nhập vào, đúng luật như readSaveSlot trong
 *  main3d.ts (v5 + mapFp), cộng thêm: payload phải là object và có
 *  `state` là object (đủ để saveSlotMeta rút tên/ngày). Lý do lỗi
 *  bằng tiếng Việt để toast thẳng cho người chơi. */
export function validateSaveFileText(text: string): SaveFileValidation {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'File không phải JSON hợp lệ.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'File không phải file save của game.' };
  }
  const p = parsed as Record<string, unknown>;
  if (p.v !== 5) {
    return { ok: false, reason: `File save phiên bản ${typeof p.v === 'number' ? p.v : 'không rõ'} — game này chỉ nhập save v5.` };
  }
  if (!checkMapFp(p.mapFp, p.savedAt)) {
    return { ok: false, reason: 'File save thuộc bản đồ cũ, không dùng được với bản đồ hiện tại.' };
  }
  if (!p.state || typeof p.state !== 'object' || Array.isArray(p.state)) {
    return { ok: false, reason: 'File save thiếu thông tin nhân vật (state).' };
  }
  return { ok: true, payload: p };
}

/** Tên nhân vật → phần tên file an toàn: bỏ dấu tiếng Việt, chỉ giữ
 *  chữ/số/gạch, kẹp tối đa 30 ký tự; tên rỗng/toàn ký tự lạ thì về
 *  'nhan-vat'. */
export function sanitizeSaveFileNamePart(charName: string): string {
  const flat = charName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30)
    .replace(/-+$/g, '');
  return flat || 'nhan-vat';
}

/** Tên file xuất save: `hanoi-zomboid-<tên>-ngay<ngày>.json`.
 *  Ngày kẹp về >= 1. */
export function saveExportFileName(charName: string, day: number): string {
  const d = Number.isFinite(day) ? Math.max(1, Math.floor(day)) : 1;
  return `hanoi-zomboid-${sanitizeSaveFileNamePart(charName)}-ngay${d}.json`;
}

/** Ô trống đầu tiên trong danh sách meta (null = trống), null khi
 *  cả 3 ô đều đầy. */
export function firstEmptySlot(metas: readonly (SaveSlotMeta | null)[]): number | null {
  for (let i = 0; i < metas.length; i++) {
    if (!metas[i]) return i + 1;
  }
  return null;
}
