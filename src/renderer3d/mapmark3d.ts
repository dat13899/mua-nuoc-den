// Đánh dấu bản đồ 3D — waypoint/marker do người chơi đặt trên map [M]
// (đợt 6 — ý tưởng mới, không có đối chiếu vanilla Zomboid: Zomboid
// B42 có "map annotations" vẽ tay trên bản đồ giấy, còn đây là marker
// chấm + la bàn kiểu game sinh tồn hiện đại, cân bằng cho game này).
// Pure TypeScript (no three.js, no DOM) so node checks can bundle it
// directly — same pattern as chicken3d.ts. Live state lives in
// main3d.ts's plain `mapMarks` array (NOT worldMgr: clearAll() on
// every loadZone would wipe them, exactly like dogs/cats/chickens).
// Markers are zone-scoped: the map [M] only shows the current zone,
// so a marker only renders in its own zone; the save keeps all zones
// in one array.
//
// Số liệu đã chốt (ghi rõ để đợt sau khỏi nhầm là "sai vanilla"):
// - Tối đa 8 marker (mọi quận cộng lại) — đủ đánh dấu nhà/loot/điểm
//   hẹn mà không làm map thành bãi chấm.
// - 4 loại: 🏠 Nhà (xanh lá #2ecc71 — cùng màu dấu NPC), 📦 Loot
//   (vàng #f7d117 — cùng màu thùng tiếp tế), ⚠️ Nguy hiểm (đỏ
//   #e74c3c), 🤝 Gặp mặt (xanh dương #3498db). Màu + hình khác hẳn
//   chấm đỏ zombie / chấm vàng thùng / thoi xanh NPC / vuông cam
//   thương nhân nên nhìn là phân biệt ngay.
// - Tên mặc định: tên đường gần nhất (nearestStreetName) — không có
//   đường có tên thì tên quận; tên do người chơi gõ tối đa 24 ký tự,
//   rỗng thì giữ tên cũ / tên mặc định.
// - Tên marker chỉ hiện khi zoom gần (cam.dist ≤ 200) để map xa
//   không rối chữ; chấm emoji thì luôn hiện.
// - La bàn mini ở HUD: chỉ marker đích đang chọn (mặc định = marker
//   gần nhất trong quận hiện tại), bấm la bàn để đổi đích (xoay vòng
//   theo thứ tự khoảng cách tăng dần). Hướng tính theo trục thế giới:
//   0° = Bắc (−z), 90° = Đông (+x) — mũi tên 8 hướng + nhãn B/ĐB/Đ/
//   ĐN/N/TN/T/TB + khoảng cách mét, làm tròn.
// - Marker KHÔNG kéo zombie, KHÔNG teleport, KHÔNG đổi logic game
//   nào khác — chỉ là dấu hiển thị + la bàn.

import { registerSaveFragment, type SaveCtx } from './save3d';

/** One map marker as plain data. */
export interface MapMark3D {
  id: number;
  name: string;
  kind: MapMarkKind;
  x: number;
  z: number;
  /** zone slug the marker belongs to ('hoang-cau' | 'pho-co' |
   *  'ga-hanoi' | 'bach-mai') — only renders in its own zone. */
  zone: string;
}

/** The 4 marker kinds (colour + icon match the map-dot CSS). */
export type MapMarkKind = 'home' | 'loot' | 'danger' | 'meet';

/** Display info per kind — icon + colour + Vietnamese label. */
export const MAPMARK_KINDS: Record<MapMarkKind, { icon: string; color: string; label: string }> = {
  home: { icon: '🏠', color: '#2ecc71', label: 'Nhà' },
  loot: { icon: '📦', color: '#f7d117', label: 'Loot' },
  danger: { icon: '⚠️', color: '#e74c3c', label: 'Nguy hiểm' },
  meet: { icon: '🤝', color: '#3498db', label: 'Gặp mặt' },
} as const;

/** All kinds in UI order (add-modal radio row). */
export const MAPMARK_KIND_ORDER: MapMarkKind[] = ['home', 'loot', 'danger', 'meet'];

export const MAPMARK3D = {
  /** hard cap on markers (all zones together) */
  maxMarks: 8,
  /** player-typed names are trimmed to this many chars */
  nameMaxLen: 24,
  /** nearestStreetName's fallback when no named road is near —
   *  defaultName falls back to the zone display name then. */
  unnamedStreet: 'Phố nội đô Hà Nội',
  /** marker names show on the map only this close (cam.dist) —
   *  far out the map would drown in text. */
  labelZoomDist: 200,
  /** compass bearing: 0° = North = −z, 90° = East = +x. */
  northDeg: 0,
} as const;

/** Fresh marker (id assigned by the caller from nextMarkId). */
export function newMapMark3D(id: number, x: number, z: number, zone: string, name: string, kind: MapMarkKind): MapMark3D {
  return { id, name: sanitizeMarkName3D(name, '📍 Marker'), kind, x: +x.toFixed(2), z: +z.toFixed(2), zone };
}

/** Trim a player-typed name to the cap; empty/blank → fallback. */
export function sanitizeMarkName3D(name: string, fallback: string): string {
  const t = (name ?? '').trim().replace(/\s+/g, ' ');
  if (!t) return fallback;
  return t.length > MAPMARK3D.nameMaxLen ? t.slice(0, MAPMARK3D.nameMaxLen) : t;
}

/** Default name for a fresh marker: nearest named street, else the
 *  zone display name (never the 'unnamed street' fallback). */
export function defaultMarkName3D(streetName: string, zoneName: string): string {
  const s = (streetName ?? '').trim();
  if (s && s !== MAPMARK3D.unnamedStreet) return sanitizeMarkName3D(s, zoneName);
  return sanitizeMarkName3D(zoneName, '📍 Marker');
}

/** Add a marker; fails (ok: false) when the 8-marker cap is hit. */
export function addMapMark3D(marks: MapMark3D[], mark: MapMark3D): { ok: boolean; reason?: string } {
  if (marks.length >= MAPMARK3D.maxMarks) return { ok: false, reason: `Đã đủ ${MAPMARK3D.maxMarks} marker — xóa bớt 1 cái rồi đặt lại!` };
  if (marks.some((m) => m.id === mark.id)) return { ok: false, reason: 'Marker đã có (trùng id).' };
  marks.push(mark);
  return { ok: true };
}

/** Rename a marker; false when the id is unknown. Empty name keeps
 *  the old name (the modal pre-fills it, so blank = "không đổi"). */
export function renameMapMark3D(marks: MapMark3D[], id: number, name: string): boolean {
  const m = marks.find((x) => x.id === id);
  if (!m) return false;
  const t = (name ?? '').trim().replace(/\s+/g, ' ');
  if (t) m.name = t.length > MAPMARK3D.nameMaxLen ? t.slice(0, MAPMARK3D.nameMaxLen) : t;
  return true;
}

/** Change a marker's kind; false when the id is unknown or the kind
 *  is not one of the 4 (defensive — save merges already filter). */
export function setMarkKind3D(marks: MapMark3D[], id: number, kind: string): boolean {
  const m = marks.find((x) => x.id === id);
  if (!m) return false;
  if (kind !== 'home' && kind !== 'loot' && kind !== 'danger' && kind !== 'meet') return false;
  m.kind = kind;
  return true;
}

/** Delete a marker; false when the id is unknown. */
export function deleteMapMark3D(marks: MapMark3D[], id: number): boolean {
  const i = marks.findIndex((x) => x.id === id);
  if (i < 0) return false;
  marks.splice(i, 1);
  return true;
}

/** Markers in one zone, in creation order (id ascending). */
export function marksInZone3D(marks: MapMark3D[], zone: string): MapMark3D[] {
  return marks.filter((m) => m.zone === zone).sort((a, b) => a.id - b.id);
}

/** Nearest marker in a zone to (x, z) — null when the zone has none. */
export function nearestMark3D(marks: MapMark3D[], zone: string, x: number, z: number): { mark: MapMark3D; dist: number } | null {
  let best: MapMark3D | null = null;
  let bestD = Infinity;
  for (const m of marks) {
    if (m.zone !== zone) continue;
    const d = Math.hypot(m.x - x, m.z - z);
    if (d < bestD) { bestD = d; best = m; }
  }
  return best ? { mark: best, dist: bestD } : null;
}

/** 8-way compass arrow for a bearing in degrees (0° = North). */
export function compassArrow3D(bearingDeg: number): string {
  const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
  const i = Math.round((((bearingDeg % 360) + 360) % 360) / 45) % 8;
  return arrows[i];
}

/** Short Vietnamese direction label for a bearing (0° = Bắc). */
export function compassDirLabel3D(bearingDeg: number): string {
  const labels = ['B', 'ĐB', 'Đ', 'ĐN', 'N', 'TN', 'T', 'TB'];
  const i = Math.round((((bearingDeg % 360) + 360) % 360) / 45) % 8;
  return labels[i];
}

/** Compass reading from (px, pz) toward (tx, tz): distance in metres
 *  (rounded) + bearing (0° = Bắc/−z, 90° = Đông/+x) + arrow + label.
 *  Same point → bearing 0, arrow ↑, dist 0. */
export function compassFor3D(px: number, pz: number, tx: number, tz: number): { dist: number; bearingDeg: number; arrow: string; dir: string } {
  const dx = tx - px;
  const dz = tz - pz;
  const dist = Math.round(Math.hypot(dx, dz));
  const bearingDeg = dist === 0 ? 0 : (Math.atan2(dx, -dz) * 180) / Math.PI;
  const norm = ((bearingDeg % 360) + 360) % 360;
  return { dist, bearingDeg: Math.round(norm * 10) / 10, arrow: compassArrow3D(norm), dir: compassDirLabel3D(norm) };
}

/** Next target when the player taps the compass: cycle through the
 *  zone's markers in distance order (nearest first), wrapping around.
 *  `curId` null / unknown / last → first (nearest). Null when the
 *  zone has no markers at all. */
export function cycleTarget3D(marks: MapMark3D[], zone: string, curId: number | null, px: number, pz: number): number | null {
  const inZone = marks
    .filter((m) => m.zone === zone)
    .map((m) => ({ m, d: Math.hypot(m.x - px, m.z - pz) }))
    .sort((a, b) => a.d - b.d || a.m.id - b.m.id);
  if (inZone.length === 0) return null;
  const i = inZone.findIndex((e) => e.m.id === curId);
  if (i < 0 || i === inZone.length - 1) return inZone[0].m.id;
  return inZone[i + 1].m.id;
}

/** The compass target: the selected marker when it still exists in
 *  this zone, else the nearest marker in this zone, else null. */
export function compassTarget3D(marks: MapMark3D[], zone: string, targetId: number | null, px: number, pz: number): MapMark3D | null {
  if (targetId !== null) {
    const t = marks.find((m) => m.id === targetId && m.zone === zone);
    if (t) return t;
  }
  return nearestMark3D(marks, zone, px, pz)?.mark ?? null;
}

/** Validate + merge a saved `mapMarks` array: drop non-objects /
 *  bad coords / unknown kinds (→ 'home'), dedupe by id (first wins),
 *  cap at 8. Old saves (no field) → []. */
export function mergeMapMarkSave(saved: unknown, fallbackZone: string): MapMark3D[] {
  if (!Array.isArray(saved)) return [];
  const out: MapMark3D[] = [];
  const seen = new Set<number>();
  for (const raw of saved) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const id = typeof r.id === 'number' && Number.isFinite(r.id) ? Math.floor(r.id) : -1;
    const x = typeof r.x === 'number' && Number.isFinite(r.x) ? r.x : NaN;
    const z = typeof r.z === 'number' && Number.isFinite(r.z) ? r.z : NaN;
    if (id < 0 || !Number.isFinite(x) || !Number.isFinite(z) || seen.has(id)) continue;
    seen.add(id);
    const kind = r.kind === 'home' || r.kind === 'loot' || r.kind === 'danger' || r.kind === 'meet' ? r.kind : 'home';
    const zone = typeof r.zone === 'string' && r.zone ? r.zone : fallbackZone;
    out.push({
      id,
      name: sanitizeMarkName3D(typeof r.name === 'string' ? r.name : '', '📍 Marker'),
      kind,
      x: +x.toFixed(2),
      z: +z.toFixed(2),
      zone,
    });
    if (out.length >= MAPMARK3D.maxMarks) break;
  }
  return out;
}

/** Save host (main3d.ts binds the live array + id counter). */
export interface MapMarkSaveHost {
  mapMarks(): MapMark3D[];
  setMapMarks(m: MapMark3D[]): void;
  setNextMarkId(n: number): void;
}

export function registerMapMarkSave(): void {
  registerSaveFragment({
    id: 'mapmarks', keys: ['mapMarks'], phase: 'main',
    save: (ctx: SaveCtx) => ({ mapMarks: ctx.mapMarks!.mapMarks() }),
    restore: (data, ctx) => {
      const h = ctx.mapMarks!;
      h.setMapMarks(mergeMapMarkSave(data.mapMarks, ctx.saveZone));
      h.setNextMarkId(h.mapMarks().reduce((m, x) => Math.max(m, x.id), 0) + 1);
    },
  });
}
