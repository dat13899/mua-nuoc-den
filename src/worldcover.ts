// GĐ16 (2/3) — Phủ kín map (lớp 1 của hướng "thế giới chi tiết").
//
// Vấn đề: map hiện tại vẽ nền cỏ đồng nhất (C.grass) cho toàn bộ
// mapBBox — mọi khoảng đất giữa nhà và đường đều là cỏ phẳng, không
// có ý nghĩa ("vùng chết"). Module này suy ra các vùng mặt đất từ dữ
// liệu map thật (đường, nhà, nước, POI) để mọi mét vuông đất đều thuộc
// về một loại mặt đất: vỉa hè / ngõ / sân / công viên / chợ / công
// trường / cỏ.
//
// Phân loại một điểm đất (coverAt, thứ tự ưu tiên — cái nào khớp trước
// thì thắng; các lớp vẽ sau trong MapScene — nước, đường, nhà — đè lên
// vùng phủ nên vùng phủ không bao giờ hiện lên trên nhà/nước/đường):
//   1. trong nhà / trong nước  -> null (không phải đất)
//   2. trên mặt đường         -> 'road' (MapScene đã vẽ đường)
//   3. gần POI chợ            -> 'market' (đất nện)
//   4. ven hồ (< 12m)         -> 'park' (cỏ công viên đậm)
//   5. dọc đường lớn          -> 'sidewalk' (vỉa hè xám)
//   6. dọc đường nhỏ          -> 'alley' (bê tông ngõ)
//   7. sát nhà (< 4m)         -> 'yard' (sân gạch)
//   8. trong cụm đất trống    -> 'site' (đất cát công trường)
//   9. còn lại                -> 'grass' (cỏ nền)
//
// 'site' (công trường) chỉ tính các khoảng trống THẬT trong lòng phố:
// cụm đất trống phải nằm trong bao lồi (convex hull) của các nhà và có
// diện tích 500–20.000 m². Vùng rìa map (ngoài bao lồi, hoặc cụm quá
// lớn) là đất ngoại ô chưa map, không phải công trường — đo được: 150
// cụm trống thì 15 cụm lớn nhất đều ngoài bao lồi, chỉ 23 cụm trong
// bao lồi đủ điều kiện (tổng ~40.000 m²).
//
// Module thuần (không kéo Phaser runtime) để check được từ node.
// MapScene KHÔNG được sửa trong nhánh này — parent nối lời gọi lúc
// merge (xem hướng dẫn ở cuối file).

import { distToSegment, pointInPoly, polyArea, polyBBox, worldToScreen } from './iso';
import type { GameMap } from './mapData';
import { roadJointRadii } from './render';

export type CoverType =
  | 'sidewalk' | 'alley' | 'yard' | 'park' | 'market' | 'site'
  | 'grass' | 'road';

/** Các loại mặt đất mà lớp phủ vẽ ra (grass là nền có sẵn, road do MapScene vẽ). */
export type DrawnCoverType = 'sidewalk' | 'alley' | 'yard' | 'park' | 'market' | 'site';

/** Thứ tự vẽ trong lớp phủ: vẽ sau đè lên vẽ trước, khớp đúng thứ tự
 * ưu tiên của coverAt (ưu tiên thấp vẽ trước). */
export const DRAW_ORDER: DrawnCoverType[] = ['yard', 'alley', 'sidewalk', 'park', 'market', 'site'];
/** Hạng ưu tiên (số càng lớn càng thắng khi chồng lấn). */
export const COVER_RANK: Record<DrawnCoverType, number> = {
  yard: 0, alley: 1, sidewalk: 2, park: 3, market: 4, site: 5,
};

/** Màu từng loại mặt đất — trầm thật kiểu Zomboid, phân biệt rõ nhau
 * và phân biệt với cỏ nền (0x6a8f4f), đường (0x3a3a3e), nước
 * (0x2f6a8a), vỉa đường footway (0x8a8578). Không kênh nào > 0xe0
 * (luật "muted" của GĐ10 — check_worldcover kiểm tra). */
export const COVER_COLORS: Record<DrawnCoverType, number> = {
  sidewalk: 0x9a9484, // vỉa hè: bê tông xám nhạt, đã mòn
  alley: 0x7a7568, // ngõ: bê tông xám đậm hơn (ngõ Hà Nội tối, ẩm)
  yard: 0x9a6a48, // sân: gạch nung đỏ-nâu (sân nhà ống)
  park: 0x3a6030, // công viên: cỏ đậm, được chăm — GĐ16-visibility: was
  // 0x4a7038, only slightly darker than base grass (0x6a8f4f), easy to
  // miss at a glance; this is darker + more saturated (dist 126 vs 86)
  market: 0xb59a68, // chợ: đất nện bụi, vàng nhạt
  site: 0x7a6a4e, // công trường: đất cát thô, sẫm
};
/** Màu cỏ nền — phải khớp C.grass trong MapScene. */
export const COVER_BASE_GRASS = 0x6a8f4f;

// --- tham số phân loại (đơn vị: mét) ---------------------------------------
/** Vỉa hè: dải từ mép đường lớn ra ngoài. */
export const SIDEWALK_BAND = 3;
/** Ngõ: dải từ mép đường nhỏ ra ngoài. */
export const ALLEY_BAND = 2.5;
/** Sân: điểm đất cách chân nhà < 4m. */
export const YARD_DIST = 4;
/** Sân vẽ ra hẹp hơn phân loại 1m (3m) để vành đai vẽ nằm trọn trong
 * vùng phân loại, tránh lấn sang loại khác ở góc footprint. */
export const YARD_DRAW = 3;
/** Công viên: dải ven hồ. */
export const PARK_BAND = 12;
/** Chợ: bán kính quanh POI theo loại (chợ thật > siêu thị > cửa hàng tiện lợi). */
export const MARKET_RADIUS: Record<string, number> = {
  marketplace: 25, supermarket: 18, convenience: 15,
};
/** Công trường: cách nhà >= 30m và cách đường >= 20m. */
export const SITE_DIST_BUILDING = 30;
export const SITE_DIST_ROAD = 20;
/** Cụm đất trống chỉ tính khi diện tích trong khoảng này (m²). */
export const SITE_MIN_AREA = 500;
export const SITE_MAX_AREA = 20000;
/** Lưới quét tìm cụm đất trống (m). */
export const SITE_CELL = 8;
/** Lề mapBBox (m) — khớp công thức MapScene (buildings+roads bbox + 60). */
export const COVER_MARGIN = 60;

export interface BBox { minX: number; minY: number; maxX: number; maxY: number; }

export type CoverZone =
  | { type: DrawnCoverType; kind: 'poly'; poly: [number, number][]; bb: BBox }
  | { type: 'market'; kind: 'disc'; x: number; y: number; r: number; bb: BBox };

export interface WorldCover {
  /** Miền phủ = mapBBox (buildings+roads bbox + 60m), khớp MapScene. */
  domain: BBox;
  /** Các vùng vẽ, đã xếp theo DRAW_ORDER (vẽ sau đè vẽ trước). */
  zones: CoverZone[];
  /** Diện tích hình học từng loại (tổng polyArea; đĩa = πr²). Chồng
   * lấn giữa các vùng được tính 2 lần — diện tích NHÌN THẤY (sau khi
   * các lớp ưu tiên cao hơn đè lên) lấy từ sampleCoverAreas. */
  geomArea: Record<DrawnCoverType, number>;
  /** Diện tích cụm công trường giữ lại (m²). */
  siteArea: number;
  /** Số cụm đất trống giữ lại. */
  siteClusters: number;
  // --- chỉ số không gian (xây 1 lần, dùng cho coverAt) ---
  map: GameMap;
  roadGrid: Map<string, RoadSeg[]>;
  bldGrid: Map<string, number[]>;
  waterBoxes: { poly: [number, number][]; bb: BBox }[];
  markets: { x: number; y: number; r: number }[];
  hull: [number, number][];
  siteCells: Set<string>;
}

interface RoadSeg {
  x1: number; y1: number; x2: number; y2: number;
  w: number; type: string;
}

/** Đường lớn = có vỉa hè (theo OSM highway, không theo bề rộng). */
const MAJOR_ROADS = new Set([
  'primary', 'secondary', 'tertiary',
  'primary_link', 'secondary_link', 'tertiary_link',
]);

const ROAD_GRID_CELL = 50;
const BLD_GRID_CELL = 25;

function gridKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

/** Miền phủ: bbox của nhà + đường, cộng lề — đúng công thức
 * MapScene.buildGrids (mapBBox). */
export function coverDomain(map: GameMap): BBox {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const eat = (x: number, y: number): void => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const b of map.buildings) for (const [x, y] of b.poly) eat(x, y);
  for (const r of map.roads) for (const [x, y] of r.pts) eat(x, y);
  return {
    minX: minX - COVER_MARGIN, minY: minY - COVER_MARGIN,
    maxX: maxX + COVER_MARGIN, maxY: maxY + COVER_MARGIN,
  };
}

/** Bao lồi (Andrew monotone chain) của các điểm — dùng cho 'site':
 * chỉ đất trống trong bao lồi của các nhà mới là đất trống trong lòng
 * phố, ngoài bao lồi là rìa map. */
function convexHull(points: [number, number][]): [number, number][] {
  const pts = [...new Set(points.map(([x, y]) => `${x},${y}`))]
    .map((s) => s.split(',').map(Number) as [number, number])
    .sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  if (pts.length < 3) return pts;
  const cross = (o: [number, number], a: [number, number], b: [number, number]): number =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

/** Dải (band) dọc mỗi cạnh của một polygon, hướng ra ngoài: mỗi cạnh
 * cho 1 tứ giác [p1, p2, p2+n*w, p1+n*w]. Hướng ngoài xác định bằng
 * pointInPoly (điểm giữa + pháp tuyến 0,5m: phía nào ngoài polygon thì
 * đó là hướng ngoài) — đúng với cả polygon lõm. Dùng cho sân (quanh
 * footprint nhà) và công viên (quanh hồ). */
function edgeBandQuads(poly: [number, number][], width: number): [number, number][][] {
  const out: [number, number][][] = [];
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i];
    const [x2, y2] = poly[(i + 1) % poly.length];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    // 2 pháp tuyến đơn vị; chọn phía ngoài polygon
    const nx = -dy / len;
    const ny = dx / len;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const outside = !pointInPoly(mx + nx * 0.5, my + ny * 0.5, poly);
    const ox = outside ? nx : -nx;
    const oy = outside ? ny : -ny;
    out.push([
      [x1, y1], [x2, y2],
      [x2 + ox * width, y2 + oy * width],
      [x1 + ox * width, y1 + oy * width],
    ]);
  }
  return out;
}

/** Dải 2 bên một đoạn đường: 2 tứ giác từ mép đường (w/2) ra tới
 * w/2+band, đầu đoạn kéo dài 0,3m để khớp nối ở góc cua không hở. */
function roadStripQuads(
  x1: number, y1: number, x2: number, y2: number, w: number, band: number,
): [number, number][][] {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return [];
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const ext = 0.3;
  const ax = x1 - ux * ext;
  const ay = y1 - uy * ext;
  const bx = x2 + ux * ext;
  const by = y2 + uy * ext;
  const in0 = w / 2;
  const out0 = w / 2 + band;
  return [
    [
      [ax + nx * in0, ay + ny * in0], [bx + nx * in0, by + ny * in0],
      [bx + nx * out0, by + ny * out0], [ax + nx * out0, ay + ny * out0],
    ],
    [
      [ax - nx * in0, ay - ny * in0], [bx - nx * in0, by - ny * in0],
      [bx - nx * out0, by - ny * out0], [ax - nx * out0, ay - ny * out0],
    ],
  ];
}

function zoneBBox(poly: [number, number][]): BBox {
  const bb = polyBBox(poly);
  return bb;
}

/** Xây lưới đường (CELL 50m) cho truy vấn "đường gần nhất". */
function buildRoadGrid(map: GameMap): Map<string, RoadSeg[]> {
  const grid = new Map<string, RoadSeg[]>();
  for (const r of map.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x1, y1] = r.pts[i];
      const [x2, y2] = r.pts[i + 1];
      const seg: RoadSeg = { x1, y1, x2, y2, w: r.w, type: r.type };
      const loX = Math.floor(Math.min(x1, x2) / ROAD_GRID_CELL);
      const hiX = Math.floor(Math.max(x1, x2) / ROAD_GRID_CELL);
      const loY = Math.floor(Math.min(y1, y2) / ROAD_GRID_CELL);
      const hiY = Math.floor(Math.max(y1, y2) / ROAD_GRID_CELL);
      for (let cx = loX; cx <= hiX; cx++) {
        for (let cy = loY; cy <= hiY; cy++) {
          const k = gridKey(cx, cy);
          const l = grid.get(k);
          if (l) l.push(seg);
          else grid.set(k, [seg]);
        }
      }
    }
  }
  return grid;
}

/** Xây lưới nhà (CELL 25m) theo bbox footprint. */
function buildBuildingGrid(map: GameMap): Map<string, number[]> {
  const grid = new Map<string, number[]>();
  for (let i = 0; i < map.buildings.length; i++) {
    const bb = polyBBox(map.buildings[i].poly);
    for (let cx = Math.floor(bb.minX / BLD_GRID_CELL); cx <= Math.floor(bb.maxX / BLD_GRID_CELL); cx++) {
      for (let cy = Math.floor(bb.minY / BLD_GRID_CELL); cy <= Math.floor(bb.maxY / BLD_GRID_CELL); cy++) {
        const k = gridKey(cx, cy);
        const l = grid.get(k);
        if (l) l.push(i);
        else grid.set(k, [i]);
      }
    }
  }
  return grid;
}

/** Các đoạn đường gần (x, y) (bbox trong `radius` mét), kèm khoảng
 * cách chính xác tới từng đoạn. Dùng cho coverAt: một điểm thuộc vỉa
 * hè/ngõ khi nó nằm trong dải của BẤT KỲ đường nào gần đó — không chỉ
 * đường gần nhất (ở ngã tư, đường nhỏ cắt ngang vỉa hè đường lớn, mà
 * chỉ xét đường gần nhất thì điểm vỉa hè lại bị đọc thành ngõ/cỏ).
 * Trả [] khi không có đoạn nào trong radius. */
function roadsNear(
  cover: WorldCover, x: number, y: number, radius: number,
): { dist: number; w: number; type: string }[] {
  const out: { dist: number; w: number; type: string }[] = [];
  const cx = Math.floor(x / ROAD_GRID_CELL);
  const cy = Math.floor(y / ROAD_GRID_CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) {
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (const s of cover.roadGrid.get(gridKey(gx, gy)) ?? []) {
        const dx = Math.max(Math.min(s.x1, s.x2) - x, 0, x - Math.max(s.x1, s.x2));
        const dy = Math.max(Math.min(s.y1, s.y2) - y, 0, y - Math.max(s.y1, s.y2));
        if (Math.hypot(dx, dy) >= radius) continue;
        const d = distToSegment(x, y, s.x1, s.y1, s.x2, s.y2);
        if (d < radius) out.push({ dist: d, w: s.w, type: s.type });
      }
    }
  }
  return out;
}

/** Khoảng cách tới tim đường gần nhất (chỉ cần biết có < limit không
 * — dùng cho quét công trường). Trả `limit` khi không có đoạn nào
 * trong limit (nghĩa là ">= limit"). */
function minRoadDist(cover: WorldCover, x: number, y: number, limit: number): number {
  let best = Infinity;
  const cx = Math.floor(x / ROAD_GRID_CELL);
  const cy = Math.floor(y / ROAD_GRID_CELL);
  for (let gx = cx - 1; gx <= cx + 1; gx++) {
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (const s of cover.roadGrid.get(gridKey(gx, gy)) ?? []) {
        const dx = Math.max(Math.min(s.x1, s.x2) - x, 0, x - Math.max(s.x1, s.x2));
        const dy = Math.max(Math.min(s.y1, s.y2) - y, 0, y - Math.max(s.y1, s.y2));
        if (Math.hypot(dx, dy) >= limit) continue;
        const d = distToSegment(x, y, s.x1, s.y1, s.x2, s.y2);
        if (d < best) best = d;
      }
    }
  }
  return best === Infinity ? limit : best;
}

/** Khoảng cách tới footprint nhà gần nhất; 0 = trong nhà. Chỉ đo
 * chính xác các nhà có bbox trong `limit` mét (lý do như
 * nearestRoad). Ngoài limit trả `limit` (nghĩa là ">= limit").
 * coverAt chỉ cần tới 4m (sân), quét công trường cần tới 30m. */
function distToBuilding(cover: WorldCover, x: number, y: number, limit = 4): number {
  const cx = Math.floor(x / BLD_GRID_CELL);
  const cy = Math.floor(y / BLD_GRID_CELL);
  let best = Infinity;
  for (let gx = cx - 2; gx <= cx + 2; gx++) {
    for (let gy = cy - 2; gy <= cy + 2; gy++) {
      for (const i of cover.bldGrid.get(gridKey(gx, gy)) ?? []) {
        const bb = polyBBox(cover.map.buildings[i].poly);
        const dx = Math.max(bb.minX - x, 0, x - bb.maxX);
        const dy = Math.max(bb.minY - y, 0, y - bb.maxY);
        if (Math.hypot(dx, dy) >= limit) continue;
        const poly = cover.map.buildings[i].poly;
        if (pointInPoly(x, y, poly)) return 0;
        for (let e = 0; e < poly.length; e++) {
          const d = distToSegment(x, y, poly[e][0], poly[e][1], poly[(e + 1) % poly.length][0], poly[(e + 1) % poly.length][1]);
          if (d < best) best = d;
        }
      }
    }
  }
  return best === Infinity ? limit : best;
}

/** Khoảng cách tới mép nước gần nhất; 0 = trong nước. Chỉ đo các hồ
 * có bbox trong vòng 30m (công viên chỉ cần < 12m). */
function distToWater(cover: WorldCover, x: number, y: number): number {
  let best = Infinity;
  for (const w of cover.waterBoxes) {
    if (x < w.bb.minX - 30 || x > w.bb.maxX + 30 || y < w.bb.minY - 30 || y > w.bb.maxY + 30) continue;
    if (pointInPoly(x, y, w.poly)) return 0;
    for (let e = 0; e < w.poly.length; e++) {
      const d = distToSegment(x, y, w.poly[e][0], w.poly[e][1], w.poly[(e + 1) % w.poly.length][0], w.poly[(e + 1) % w.poly.length][1]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** Loại mặt đất tại một điểm (x, y) mét. null = trong nhà / trong
 * nước (không phải đất). 'road' = trên mặt đường. Còn lại là 1 trong
 * 7 loại mặt đất (xem đầu file). */
export function coverAt(cover: WorldCover, x: number, y: number): CoverType | null {
  const db = distToBuilding(cover, x, y);
  if (db === 0) return null;
  const dw = distToWater(cover, x, y);
  if (dw === 0) return null;
  // Dải đường xét theo MỌI đoạn gần đó (không chỉ đoạn gần nhất):
  // ở ngã tư, vỉa hè đường lớn vẫn là vỉa hè dù đường nhỏ cắt ngang
  // nằm gần điểm hơn. Bán kính 10m bao hết dải rộng nhất (12/2+3=9m).
  const near = roadsNear(cover, x, y, 10);
  if (near.some((s) => s.dist < s.w / 2)) return 'road';
  for (const m of cover.markets) {
    if (Math.hypot(x - m.x, y - m.y) < m.r) return 'market';
  }
  if (dw < PARK_BAND) return 'park';
  if (near.some((s) => MAJOR_ROADS.has(s.type) && s.w >= 5 && s.dist < s.w / 2 + SIDEWALK_BAND)) return 'sidewalk';
  if (near.some((s) => s.dist < s.w / 2 + ALLEY_BAND)) return 'alley';
  if (db < YARD_DIST) return 'yard';
  if (cover.siteCells.has(`${Math.floor(x / SITE_CELL)},${Math.floor(y / SITE_CELL)}`)) return 'site';
  return 'grass';
}

/** Xây toàn bộ lớp phủ từ dữ liệu map. Chạy 1 lần lúc load
 * (MapScene.create) — gồm cả quét lưới 8m tìm cụm đất trống (chỉ
 * trong bbox của bao lồi nhà để rẻ). */
export function buildWorldCover(map: GameMap): WorldCover {
  const domain = coverDomain(map);
  const roadGrid = buildRoadGrid(map);
  const bldGrid = buildBuildingGrid(map);
  const waterBoxes = map.water.map((w) => ({ poly: w.poly, bb: polyBBox(w.poly) }));
  const markets = map.pois
    .filter((p) => MARKET_RADIUS[p.kind] !== undefined)
    .map((p) => ({ x: p.x, y: p.y, r: MARKET_RADIUS[p.kind] }));
  const centroids: [number, number][] = map.buildings.map((b) => {
    let sx = 0;
    let sy = 0;
    for (const [x, y] of b.poly) {
      sx += x;
      sy += y;
    }
    return [sx / b.poly.length, sy / b.poly.length];
  });
  const hull = convexHull(centroids);
  const cover: WorldCover = {
    domain,
    zones: [],
    geomArea: { sidewalk: 0, alley: 0, yard: 0, park: 0, market: 0, site: 0 },
    siteArea: 0,
    siteClusters: 0,
    map,
    roadGrid,
    bldGrid,
    waterBoxes,
    markets,
    hull,
    siteCells: new Set<string>(),
  };

  const zones: CoverZone[] = [];
  const addPoly = (type: DrawnCoverType, poly: [number, number][]): void => {
    const bb = zoneBBox(poly);
    zones.push({ type, kind: 'poly', poly, bb });
  };

  // --- sân: dải 3m quanh mỗi footprint nhà ------------------------------
  for (const b of map.buildings) {
    for (const q of edgeBandQuads(b.poly, YARD_DRAW)) addPoly('yard', q);
  }
  // --- ngõ / vỉa hè: dải 2 bên mỗi đoạn đường ----------------------------
  for (const r of map.roads) {
    const isMajor = MAJOR_ROADS.has(r.type) && r.w >= 5;
    const band = isMajor ? SIDEWALK_BAND : ALLEY_BAND;
    const type: DrawnCoverType = isMajor ? 'sidewalk' : 'alley';
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [x1, y1] = r.pts[i];
      const [x2, y2] = r.pts[i + 1];
      for (const q of roadStripQuads(x1, y1, x2, y2, r.w, band)) addPoly(type, q);
    }
  }
  // --- công viên: dải 12m quanh mỗi hồ -----------------------------------
  for (const w of map.water) {
    for (const q of edgeBandQuads(w.poly, PARK_BAND)) addPoly('park', q);
  }
  // --- chợ: đĩa quanh POI chợ --------------------------------------------
  for (const m of markets) {
    zones.push({
      type: 'market', kind: 'disc', x: m.x, y: m.y, r: m.r,
      bb: { minX: m.x - m.r, minY: m.y - m.r, maxX: m.x + m.r, maxY: m.y + m.r },
    });
  }

  // --- công trường: quét lưới 8m, cụm đất trống trong bao lồi -----------
  const hullBb = polyBBox(hull);
  const siteKey = (ix: number, iy: number): string => `${ix},${iy}`;
  const cand = new Set<string>();
  const x0 = Math.floor(hullBb.minX / SITE_CELL);
  const x1 = Math.floor(hullBb.maxX / SITE_CELL);
  const y0 = Math.floor(hullBb.minY / SITE_CELL);
  const y1 = Math.floor(hullBb.maxY / SITE_CELL);
  for (let iy = y0; iy <= y1; iy++) {
    for (let ix = x0; ix <= x1; ix++) {
      const x = ix * SITE_CELL + SITE_CELL / 2;
      const y = iy * SITE_CELL + SITE_CELL / 2;
      if (!pointInPoly(x, y, hull)) continue;
      if (distToBuilding(cover, x, y, SITE_DIST_BUILDING) < SITE_DIST_BUILDING) continue;
      if (minRoadDist(cover, x, y, SITE_DIST_ROAD) < SITE_DIST_ROAD) continue;
      if (distToWater(cover, x, y) < PARK_BAND) continue;
      let nearMarket = false;
      for (const m of markets) {
        if (Math.hypot(x - m.x, y - m.y) < m.r) {
          nearMarket = true;
          break;
        }
      }
      if (nearMarket) continue;
      cand.add(siteKey(ix, iy));
    }
  }
  // cụm 4-liên thông; chỉ giữ cụm 500–20.000 m²
  const seen = new Set<string>();
  const kept: Set<string> = new Set();
  for (const k of cand) {
    if (seen.has(k)) continue;
    const stack = [k];
    seen.add(k);
    const cells: string[] = [];
    while (stack.length > 0) {
      const cur = stack.pop() as string;
      cells.push(cur);
      const [cx, cy] = cur.split(',').map(Number);
      for (const nb of [siteKey(cx + 1, cy), siteKey(cx - 1, cy), siteKey(cx, cy + 1), siteKey(cx, cy - 1)]) {
        if (cand.has(nb) && !seen.has(nb)) {
          seen.add(nb);
          stack.push(nb);
        }
      }
    }
    const area = cells.length * SITE_CELL * SITE_CELL;
    if (area >= SITE_MIN_AREA && area <= SITE_MAX_AREA) {
      cover.siteClusters++;
      cover.siteArea += area;
      for (const c of cells) kept.add(c);
    }
  }
  cover.siteCells = kept;
  // gộp cụm thành hình chữ nhật theo hàng (row-run) để vẽ
  const byRow = new Map<number, number[]>();
  for (const k of kept) {
    const [ix, iy] = k.split(',').map(Number);
    const row = byRow.get(iy);
    if (row) row.push(ix);
    else byRow.set(iy, [ix]);
  }
  for (const [iy, ixs] of byRow) {
    ixs.sort((a, b) => a - b);
    let start = ixs[0];
    let prev = ixs[0];
    const flush = (a: number, b: number): void => {
      const poly: [number, number][] = [
        [a * SITE_CELL, iy * SITE_CELL],
        [(b + 1) * SITE_CELL, iy * SITE_CELL],
        [(b + 1) * SITE_CELL, (iy + 1) * SITE_CELL],
        [a * SITE_CELL, (iy + 1) * SITE_CELL],
      ];
      addPoly('site', poly);
    };
    for (let i = 1; i < ixs.length; i++) {
      if (ixs[i] === prev + 1) {
        prev = ixs[i];
      } else {
        flush(start, prev);
        start = ixs[i];
        prev = ixs[i];
      }
    }
    flush(start, prev);
  }

  // Chỉ giữ vùng giao với miền (MapScene chỉ vẽ cỏ nền trong mapBBox;
  // ngoài miền là nền tối, vùng phủ ở đó sẽ nổi lơ lửng không có cỏ
  // dưới chân). Điển hình: sông Tô Lịch (poly nước không tên, 218
  // điểm, kéo tới y=-3260..7032, xa ngoài miền) — 192 dải công viên
  // quanh nó bị loại ở đây.
  const inDomain = (bb: BBox): boolean =>
    bb.maxX >= domain.minX && bb.minX <= domain.maxX && bb.maxY >= domain.minY && bb.minY <= domain.maxY;
  cover.zones = zones.filter((z) => inDomain(z.bb));
  for (const z of cover.zones) {
    cover.geomArea[z.type] += z.kind === 'poly' ? Math.abs(polyArea(z.poly)) : Math.PI * z.r * z.r;
  }

  // Xếp vùng theo thứ tự vẽ (ưu tiên thấp trước — vẽ sau đè vẽ trước).
  const rank = (z: CoverZone): number => COVER_RANK[z.type];
  cover.zones.sort((a, b) => rank(a) - rank(b));
  return cover;
}

/** Diện tích NHÌN THẤY từng loại (sau khi các lớp ưu tiên cao hơn đè
 * lên): phân loại tâm mỗi ô lưới `cell` mét trên toàn miền. Dùng cho
 * check + bảng số liệu. */
export function sampleCoverAreas(
  cover: WorldCover, cell = 5,
): { area: Record<CoverType, number>; total: number; cells: number } {
  const area: Record<CoverType, number> = {
    sidewalk: 0, alley: 0, yard: 0, park: 0, market: 0, site: 0, grass: 0, road: 0,
  };
  let total = 0;
  let cells = 0;
  const { minX, minY, maxX, maxY } = cover.domain;
  for (let y = minY + cell / 2; y < maxY; y += cell) {
    for (let x = minX + cell / 2; x < maxX; x += cell) {
      const t = coverAt(cover, x, y);
      cells++;
      if (t === null) continue; // trong nhà / trong nước — không phải đất
      area[t] += cell * cell;
      total += cell * cell;
    }
  }
  return { area, total, cells };
}

// --- vẽ ----------------------------------------------------------------------

/** Giao diện Graphics tối thiểu mà drawWorldCover cần — Phaser
 * Graphics thỏa mãn về mặt cấu trúc (fillStyle / fillPoints /
 * fillEllipse), check dùng mock cùng giao diện. */
export interface CoverGraphics {
  fillStyle(color: number, alpha: number): void;
  fillPoints(points: { x: number; y: number }[], closeShape: boolean): void;
  fillEllipse(x: number, y: number, width: number, height: number): void;
}

/** Vẽ lớp phủ mặt đất lên Graphics `gfx`, chỉ các vùng giao với khung
 * nhìn `view` (tọa độ thế giới, mét — MapScene đã tính wMinX..wMaxY).
 * Vẽ theo thứ tự zones (ưu tiên thấp trước) nên chỗ chồng lấn loại
 * ưu tiên cao hơn thắng, khớp coverAt. */
export function drawWorldCover(
  gfx: CoverGraphics, cover: WorldCover, view: BBox,
): void {
  for (const z of cover.zones) {
    if (z.bb.maxX < view.minX || z.bb.minX > view.maxX || z.bb.maxY < view.minY || z.bb.minY > view.maxY) continue;
    gfx.fillStyle(COVER_COLORS[z.type], 1);
    if (z.kind === 'poly') {
      gfx.fillPoints(z.poly.map(([x, y]) => worldToScreen(x, y, 0)), true);
    } else {
      const p = worldToScreen(z.x, z.y, 0);
      const { rx, ry } = roadJointRadii(z.r);
      gfx.fillEllipse(p.x, p.y, rx * 2, ry * 2);
    }
  }
}

// --- HƯỚNG DẪN NỐI VÀO MapScene (parent làm lúc merge — nhánh này
// KHÔNG sửa src/scenes/MapScene.ts) ----------------------------------------
// 1. import: `import { buildWorldCover, drawWorldCover, type WorldCover } from '../worldcover';`
// 2. field mới trong MapScene: `private worldCover: WorldCover | null = null;`
// 3. trong create(), sau khi buildGrids() xong (this.map đã load):
//      `this.worldCover = buildWorldCover(this.map);`
// 4. trong drawWorld() (hàm vẽ mỗi frame), NGAY SAU khối "ground: grass
//    base over the whole map bbox" + "grass patches in view", và TRƯỚC
//    khối "// water":
//      `if (this.worldCover) drawWorldCover(g, this.worldCover,
//        { minX: wMinX, minY: wMinY, maxX: wMaxX, maxY: wMaxY });`
//    Vị trí này đảm bảo: lớp phủ nằm TRÊN cỏ nền, DƯỚI nước/đường/nhà
//    (các lớp vẽ sau đè lên) nên vùng phủ không bao giờ hiện lên trên
//    nhà, nước hay mặt đường.
