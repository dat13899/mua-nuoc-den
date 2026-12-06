// GĐ20 (2/3) — Survivor Safehouses & Bản đồ ghi chú viết tay (Annotated Maps).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap } from './mapData';
import type { LootTable } from './items';
import type { MapNote } from './worldmap';
import { mulberry32, polyCentroid } from './iso';

export interface Safehouse {
  id: number;
  bIdx: number;
  x: number;
  y: number;
  title: string;
  diaryEntry: string;
  revealed: boolean;
  cleared: boolean;
}

export const HANOI_DIARY_ENTRIES: { title: string; diaryEntry: string }[] = [
  {
    title: 'Căn nhà đóng ván ngõ Hào Nam',
    diaryEntry: '11/7/1993 — Đã đóng 4 lớp ván ở ngõ Hào Nam. Điện phố cắt từ đêm qua, ai tới sau lấy hộp đạn và mì Miliket dưới gầm giường.',
  },
  {
    title: 'Tập thể cũ ven Hồ Thành Công',
    diaryEntry: '13/7/1993 — Trực thăng bay quần phía đường Láng làm bầy xác sống kéo kín chân cầu thang. Tụi mình rút lên tầng 3 bằng dây vải.',
  },
  {
    title: 'Kho hàng bí mật Đê La Thành',
    diaryEntry: '15/7/1993 — Gom được mấy can xăng và đồ hàn ở tiệm cơ khí La Thành. Nếu tôi không quay lại, cứ dùng chìa khóa xe trên bàn.',
  },
  {
    title: 'Trạm trú ẩn phố Hoàng Cầu',
    diaryEntry: '17/7/1993 — Nước máy đã cạn. Nhớ đun sôi nước mưa bằng phích Rạng Đông trước khi uống. Đừng mở rèm cửa sổ sau 6 giờ tối.',
  },
  {
    title: 'Nhà an toàn gần Tây Sơn',
    diaryEntry: '19/7/1993 — Chiếc Super Cub dựng sát ngõ vẫn còn nửa bình xăng. Để lại hộp băng gạc, kháng sinh và sách sửa xe cho người đến sau.',
  },
];

export const SAFEHOUSE_LOOT: LootTable = {
  countMin: 2,
  countMax: 4,
  emptyChance: 0.0,
  entries: [
    { id: 'canned_food', w: 5, min: 1, max: 3 },
    { id: 'mi_miliket', w: 4, min: 2, max: 4 },
    { id: 'bandage', w: 4, min: 2, max: 4 },
    { id: 'antibiotics', w: 2, min: 1, max: 2 },
    { id: 'pistol_9mm', w: 2, min: 1, max: 1 },
    { id: 'ammo_9mm', w: 3, min: 6, max: 14 },
    { id: 'sheet_rope', w: 2, min: 1, max: 1 },
    { id: 'ao_mua', w: 2, min: 1, max: 1 },
    { id: 'cao_sao_vang', w: 2, min: 1, max: 1 },
    { id: 'nails', w: 3, min: 4, max: 8 },
    { id: 'gasoline', w: 2, min: 1, max: 1 },
  ],
};

/**
 * Picks deterministic, well-spaced Survivor Safehouses (>= 180m apart, >= 70m from spawn)
 * across the real Hoàng Cầu buildings.
 */
export function pickSafehouses(map: GameMap, seed: number, count = 5): Safehouse[] {
  const rng = mulberry32(((seed ^ 0x5afe1993) >>> 0));
  const candidates: { bIdx: number; x: number; y: number; sortKey: number }[] = [];
  for (let i = 0; i < map.buildings.length; i++) {
    const b = map.buildings[i];
    if (b.cat !== 'house' && b.cat !== 'apartments') continue;
    const c = polyCentroid(b.poly);
    if (Math.hypot(c.x, c.y) < 70) continue;
    candidates.push({ bIdx: i, x: c.x, y: c.y, sortKey: rng() });
  }
  candidates.sort((a, b) => a.sortKey - b.sortKey);

  const picked: Safehouse[] = [];
  for (const cand of candidates) {
    if (picked.length >= count) break;
    if (picked.some((p) => Math.hypot(p.x - cand.x, p.y - cand.y) < 180)) continue;
    const idx = picked.length;
    const lore = HANOI_DIARY_ENTRIES[idx % HANOI_DIARY_ENTRIES.length];
    picked.push({
      id: idx + 1,
      bIdx: cand.bIdx,
      x: cand.x,
      y: cand.y,
      title: lore.title,
      diaryEntry: lore.diaryEntry,
      revealed: false,
      cleared: false,
    });
  }
  return picked;
}

/**
 * Reading an `annotated_map` reveals the next undiscovered Safehouse and pins it
 * onto the player's paper map notes automatically.
 */
export function revealNextSafehouse(
  safehouses: Safehouse[],
  mapNotes: MapNote[],
  nextNoteId: number,
): { safehouse: Safehouse | null; note: MapNote | null } {
  const target = safehouses.find((s) => !s.revealed);
  if (!target) return { safehouse: null, note: null };
  target.revealed = true;
  const note: MapNote = {
    id: nextNoteId,
    x: target.x,
    y: target.y,
    icon: 'safehouse',
    label: target.title.slice(0, 32),
  };
  mapNotes.push(note);
  return { safehouse: target, note };
}
