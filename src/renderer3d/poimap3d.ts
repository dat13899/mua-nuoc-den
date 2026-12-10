// POI lên bản đồ [M] (đợt 19, bước 1): hiện dấu POI cho các kind
// hữu ích nhất khi tìm đồ/chỗ trú — bệnh viện, hiệu thuốc, quán ăn,
// cà phê, ATM, siêu thị, trường học, công an, bãi đỗ xe. Trước đây
// map [M] chỉ có 3 dấu POI (⛽ trạm xăng, 🛒 chợ phiên, 🌑 chợ đen)
// trong khi map JSON có 4.590 POI / 156 kind, 4.487 POI thuộc 152
// kind không có gameplay nào.
//
// Chỉ là dấu hiển thị — KHÔNG teleport tới, KHÔNG đổi loot/gameplay
// (nối loot theo POI gần nhất là bước riêng sau). Dấu chỉ tính từ
// map quận hiện tại, cap mỗi kind để bản đồ vẫn đọc được: Phố Cổ có
// tới 470 quán ăn / 361 quán cà phê / 260 ATM nên không thể hiện
// hết — chọn lan tỏa xác định theo hash (không phải N POI đầu trong
// JSON, tránh dồn 1 góc quận). Kind đã có dấu riêng thì không lặp
// lại: 'fuel' giữ dấu ⛽ cũ, 'marketplace' giữ dấu 🛒 chợ phiên
// (chỉ hiện khi chợ mở), 'parking' của chợ đen vẫn là anchor 🌑.
//
// File thuần (không THREE/DOM) để node-check được từ
// scripts/check_poimap3d.mjs; dấu DOM + legend sống trong main3d.ts
// / index.html. Map [M] là overlay DOM 2D nên không thêm draw call
// 3D nào.
import { hash01 } from './pillar2_3d';

/** Một kind POI được hiện dấu trên map [M]: icon + nhãn tiếng Việt
 *  (khớp dòng legend trong index.html) + cap tối đa dấu/quận. */
export interface PoiMapKindDef {
  kind: string;
  icon: string;
  label: string;
  /** Tối đa dấu/quận cho kind này. */
  cap: number;
}

export const POI_MAP_KINDS: readonly PoiMapKindDef[] = [
  { kind: 'hospital', icon: '🏥', label: 'Bệnh viện', cap: 12 },
  { kind: 'pharmacy', icon: '💊', label: 'Hiệu thuốc', cap: 12 },
  { kind: 'restaurant', icon: '🍜', label: 'Quán ăn', cap: 12 },
  { kind: 'cafe', icon: '☕', label: 'Quán cà phê', cap: 12 },
  { kind: 'atm', icon: '🏧', label: 'ATM', cap: 10 },
  { kind: 'supermarket', icon: '🏪', label: 'Siêu thị', cap: 12 },
  { kind: 'school', icon: '🏫', label: 'Trường học', cap: 12 },
  { kind: 'police', icon: '🚓', label: 'Công an', cap: 12 },
  { kind: 'parking', icon: '🅿️', label: 'Bãi đỗ xe', cap: 8 },
] as const;

/** Tổng số dấu POI tối đa/quận = tổng cap = 102 — cũng là số div
 *  trong pool #poi-dots ở main3d.ts. */
export const POI_MAP_MAX_DOTS = POI_MAP_KINDS.reduce((n, k) => n + k.cap, 0);

/** Một dấu POI đã chọn để vẽ: icon + tên để hover (title). `z` là
 *  world z (map y -> world z, như fuelStationsForZone). */
export interface PoiMapDot {
  kind: string;
  icon: string;
  x: number;
  z: number;
  name: string;
}

/** Chọn dấu POI cho 1 quận từ `map.pois`: mỗi kind lấy tối đa `cap`
 *  POI, chọn lan tỏa xác định theo hash của (kind, tên, tọa độ) rồi
 *  sắp theo thứ tự POI_MAP_KINDS. Trả về rỗng khi map không có POI.
 *  Đếm thật trên map hiện tại (cap đã kẹp): Hoàng Cầu 67, Phố Cổ
 *  96, Ga Hà Nội 97, Bạch Mai 80. */
export function poisForMap(
  pois: readonly { x: number; y: number; kind: string; name?: string }[] | null | undefined,
): PoiMapDot[] {
  if (!pois || !Array.isArray(pois)) return [];
  const out: PoiMapDot[] = [];
  for (const def of POI_MAP_KINDS) {
    const picked = pois
      .filter((p) => p.kind === def.kind)
      .map((p) => ({ p, h: hash01(`poi:${def.kind}:${p.name ?? ''}:${p.x}:${p.y}`) }))
      .sort((a, b) => a.h - b.h)
      .slice(0, def.cap);
    for (const { p } of picked) {
      // Tên POI rỗng thì dùng nhãn kind (nhiều POI trong JSON không
      // có tên) để title hover luôn có chữ.
      out.push({ kind: def.kind, icon: def.icon, x: p.x, z: p.y, name: p.name ? p.name : def.label });
    }
  }
  return out;
}
