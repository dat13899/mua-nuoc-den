// GĐ20 (1/3) — Bản đồ giấy Hoàng Cầu & Ghi chú bút chì (In-game World Map Annotation).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

export type MapMarkerIcon = 'base' | 'looted' | 'danger' | 'fuel' | 'med' | 'safehouse';

export const MAP_MARKER_IDS: MapMarkerIcon[] = ['base', 'looted', 'danger', 'fuel', 'med', 'safehouse'];

export const MAP_MARKER_LABEL: Record<MapMarkerIcon, string> = {
  base: 'Căn cứ',
  looted: 'Đã lục',
  danger: 'Nguy hiểm',
  fuel: 'Xăng / Xe',
  med: 'Y tế',
  safehouse: 'Nhà trú ẩn',
};

export const MAP_MARKER_SYMBOL: Record<MapMarkerIcon, string> = {
  base: '★',
  looted: '✓',
  danger: '!',
  fuel: 'F',
  med: '+',
  safehouse: 'H',
};

export const MAP_MARKER_COLOR: Record<MapMarkerIcon, number> = {
  base: 0x62c478,
  looted: 0x9aa4b0,
  danger: 0xd85848,
  fuel: 0xd8a848,
  med: 0x58b8d8,
  safehouse: 0xe0c050,
};

export interface MapNote {
  id: number;
  x: number;
  y: number;
  icon: MapMarkerIcon;
  label: string;
}

export interface WorldBBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface MapPanelRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const MAX_MAP_NOTES = 120;

export function addMapNote(
  notes: MapNote[],
  nextId: number,
  x: number,
  y: number,
  icon: MapMarkerIcon,
  label: string,
  hasPen: boolean,
): { ok: boolean; note?: MapNote; reason?: 'no_pen' | 'full' } {
  if (!hasPen) return { ok: false, reason: 'no_pen' };
  if (notes.length >= MAX_MAP_NOTES) return { ok: false, reason: 'full' };
  const clean = (label || MAP_MARKER_LABEL[icon]).trim().slice(0, 32);
  const note: MapNote = { id: nextId, x, y, icon, label: clean };
  notes.push(note);
  return { ok: true, note };
}

export function removeNearestMapNote(
  notes: MapNote[],
  x: number,
  y: number,
  radiusM: number,
  hasEraser: boolean,
): { ok: boolean; removed?: MapNote; reason?: 'no_eraser' | 'none_nearby' } {
  if (!hasEraser) return { ok: false, reason: 'no_eraser' };
  let bestIdx = -1;
  let bestD = radiusM;
  for (let i = 0; i < notes.length; i++) {
    const d = Math.hypot(notes[i].x - x, notes[i].y - y);
    if (d <= bestD) {
      bestD = d;
      bestIdx = i;
    }
  }
  if (bestIdx < 0) return { ok: false, reason: 'none_nearby' };
  const [removed] = notes.splice(bestIdx, 1);
  return { ok: true, removed };
}

export function worldToMapPixel(
  wx: number,
  wy: number,
  bbox: WorldBBox,
  rect: MapPanelRect,
): { px: number; py: number } {
  const spanX = Math.max(1, bbox.maxX - bbox.minX);
  const spanY = Math.max(1, bbox.maxY - bbox.minY);
  return {
    px: rect.x + ((wx - bbox.minX) / spanX) * rect.w,
    py: rect.y + ((wy - bbox.minY) / spanY) * rect.h,
  };
}

export function mapPixelToWorld(
  px: number,
  py: number,
  bbox: WorldBBox,
  rect: MapPanelRect,
): { wx: number; wy: number } {
  const fx = (px - rect.x) / Math.max(1, rect.w);
  const fy = (py - rect.y) / Math.max(1, rect.h);
  return {
    wx: bbox.minX + fx * (bbox.maxX - bbox.minX),
    wy: bbox.minY + fy * (bbox.maxY - bbox.minY),
  };
}
