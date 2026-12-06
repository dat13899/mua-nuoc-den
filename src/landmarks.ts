// GĐ19 (2/2) — Địa danh & Loot đặc trưng Hà Nội 1993 quanh Hồ Hoàng Cầu.
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap } from './mapData';
import type { LootTable } from './items';
import { polyBBox, polyCentroid } from './iso';

export type LandmarkKind = 'market' | 'khu_tap_the' | 'clinic' | 'police' | 'school' | 'bike_shop';

export interface HanoiLandmark {
  bIdx: number;
  kind: LandmarkKind;
  name: string;
  x: number;
  y: number;
}

export const LANDMARK_KIND_NAME: Record<LandmarkKind, string> = {
  market: 'Chợ dân sinh',
  khu_tap_the: 'Khu tập thể',
  clinic: 'Trạm y tế / Hiệu thuốc',
  police: 'Đồn công an',
  school: 'Trường học',
  bike_shop: 'Tiệm sửa xe máy',
};

/**
 * Classifies authentic Hanoi 1993 landmarks from the real OSM map data
 * (public/maps/hoang-cau.json) by matching POI proximity & building shape/type.
 */
export function classifyHanoiLandmarks(map: GameMap): HanoiLandmark[] {
  const byBuilding = new Map<number, HanoiLandmark>();

  const nearestBuilding = (px: number, py: number, maxDistM = 35): number => {
    let best = -1;
    let bestD = maxDistM;
    for (let i = 0; i < map.buildings.length; i++) {
      const c = polyCentroid(map.buildings[i].poly);
      const d = Math.hypot(c.x - px, c.y - py);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };

  for (const poi of map.pois) {
    const k = (poi.kind || '').toLowerCase();
    const nm = (poi.name || '').toLowerCase();
    let kind: LandmarkKind | null = null;
    if (k.includes('police') || nm.includes('công an')) kind = 'police';
    else if (k.includes('hospital') || k.includes('clinic') || k.includes('pharmacy') || nm.includes('thuốc') || nm.includes('y tế') || nm.includes('bệnh viện')) kind = 'clinic';
    else if (k.includes('market') || k.includes('supermarket') || nm.includes('chợ')) kind = 'market';
    else if (k.includes('school') || k.includes('university') || nm.includes('trường')) kind = 'school';
    else if (k.includes('bicycle') || k.includes('motorcycle') || k.includes('car_repair') || nm.includes('sửa xe')) kind = 'bike_shop';
    if (!kind) continue;

    const bIdx = nearestBuilding(poi.x, poi.y);
    if (bIdx < 0 || byBuilding.has(bIdx)) continue;
    const c = polyCentroid(map.buildings[bIdx].poly);
    byBuilding.set(bIdx, {
      bIdx,
      kind,
      name: poi.name || LANDMARK_KIND_NAME[kind],
      x: c.x,
      y: c.y,
    });
  }

  // Classify multi-story apartment blocks as iconic Hanoi "Khu tập thể" and schools from building cat
  for (let i = 0; i < map.buildings.length; i++) {
    if (byBuilding.has(i)) continue;
    const b = map.buildings[i];
    const bb = polyBBox(b.poly);
    const area = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (b.cat === 'apartments' && b.h >= 10 && area >= 120) {
      const c = polyCentroid(b.poly);
      byBuilding.set(i, {
        bIdx: i,
        kind: 'khu_tap_the',
        name: 'Khu tập thể cũ',
        x: c.x,
        y: c.y,
      });
    } else if (b.cat === 'school') {
      const c = polyCentroid(b.poly);
      byBuilding.set(i, {
        bIdx: i,
        kind: 'school',
        name: 'Trường học',
        x: c.x,
        y: c.y,
      });
    }
  }

  return [...byBuilding.values()];
}

export const HANOI_MARKET_LOOT: LootTable = {
  countMin: 1,
  countMax: 3,
  emptyChance: 0.1,
  entries: [
    { id: 'mi_miliket', w: 5, min: 1, max: 3 },
    { id: 'rice', w: 4, min: 1, max: 2 },
    { id: 'vegetables', w: 4, min: 1, max: 2 },
    { id: 'phich_rang_dong', w: 2, min: 1, max: 1 },
    { id: 'ao_mua', w: 2, min: 1, max: 1 },
    { id: 'knife', w: 2, min: 1, max: 1 },
    { id: 'canned_food', w: 2, min: 1, max: 1 },
    // GĐ65: chợ bán rượu — bia hơi là mặt hàng chợ phổ biến nhất,
    // rượu nếp + rượu thuốc cũng có (hàng rượu ở chợ Hà Nội 1993)
    { id: 'beer', w: 3, min: 1, max: 2 },
    { id: 'liquor', w: 2, min: 1, max: 1 },
    { id: 'ruou_thuoc', w: 1, min: 1, max: 1 },
  ],
};

export const HANOI_CLINIC_LOOT: LootTable = {
  countMin: 1,
  countMax: 3,
  emptyChance: 0.08,
  entries: [
    { id: 'bandage', w: 5, min: 1, max: 3 },
    { id: 'cao_sao_vang', w: 4, min: 1, max: 2 },
    { id: 'alcohol', w: 3, min: 1, max: 1 },
    { id: 'antibiotics', w: 2, min: 1, max: 1 },
    { id: 'painkillers', w: 3, min: 1, max: 2 },
    // GĐ63: psychiatric medicines — clinics / pharmacies are their
    // real home in Zomboid (medical boxes, medicine cabinets)
    { id: 'betablockers', w: 1.5, min: 1, max: 1 },
    { id: 'sleeping_pills', w: 1.5, min: 1, max: 1 },
    { id: 'antidepressants', w: 1.5, min: 1, max: 1 },
    { id: 'suture', w: 2, min: 1, max: 1 },
  ],
};

export const HANOI_BIKESHOP_LOOT: LootTable = {
  countMin: 1,
  countMax: 3,
  emptyChance: 0.12,
  entries: [
    { id: 'car_parts', w: 4, min: 1, max: 2 },
    { id: 'scrap_metal', w: 4, min: 1, max: 2 },
    { id: 'gasoline', w: 2, min: 1, max: 1 },
    { id: 'ao_mua', w: 2, min: 1, max: 1 },
    { id: 'hammer', w: 2, min: 1, max: 1 },
    { id: 'screwdriver', w: 2, min: 1, max: 1 },
    { id: 'pipe', w: 1, min: 1, max: 1 },
  ],
};

export function landmarkLootTable(kind: LandmarkKind): LootTable | null {
  if (kind === 'market') return HANOI_MARKET_LOOT;
  if (kind === 'clinic') return HANOI_CLINIC_LOOT;
  if (kind === 'bike_shop') return HANOI_BIKESHOP_LOOT;
  return null;
}
