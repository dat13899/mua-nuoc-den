// GĐ35 — Hà Nội đa quận: registry vùng, cổng chuyển vùng trên đường thật & khóa lưu trạng thái.
// Pure TypeScript (no Phaser). Vùng mới CHỈ bật khi file JSON của nó đã có trong
// public/maps/zones.json (manifest) — chưa có dữ liệu thì game chạy y như cũ.

import type { GameMap } from './mapData';

export type ZoneId = 'hoang_cau' | 'pho_co' | 'ga_hanoi' | 'bach_mai';
export type ZoneSide = 'east' | 'south' | 'west' | 'north';

export interface ZoneDef {
  id: ZoneId;
  name: string;
  file: string;
  blurb: string;
}

export const ZONES: Record<ZoneId, ZoneDef> = {
  hoang_cau: { id: 'hoang_cau', name: 'Hoàng Cầu – Đống Đa', file: 'maps/hoang-cau.json', blurb: 'Khu khởi đầu cân bằng.' },
  pho_co: { id: 'pho_co', name: 'Phố Cổ – Hồ Gươm', file: 'maps/pho-co.json', blurb: 'Ngõ hẹp, nhà ống dày, zombie đông, loot hiếm.' },
  ga_hanoi: { id: 'ga_hanoi', name: 'Ga Hà Nội – Lê Duẩn', file: 'maps/ga-hanoi.json', blurb: 'Kho hàng, đồn công an, nhiều xe tải.' },
  bach_mai: { id: 'bach_mai', name: 'Bệnh viện Bạch Mai', file: 'maps/bach-mai.json', blurb: 'Kho y tế khổng lồ nhưng cực nguy hiểm.' },
};

/** Which edge of the Hoàng Cầu map leads to each neighbouring zone (real geography). */
export const HOANG_CAU_EXITS: { to: ZoneId; side: ZoneSide }[] = [
  { to: 'ga_hanoi', side: 'east' },
  { to: 'pho_co', side: 'north' },
  { to: 'bach_mai', side: 'south' },
];

/** Real-geography exits from every Hanoi zone so players can travel freely and return. */
export const ZONE_EXITS: Record<ZoneId, { to: ZoneId; side: ZoneSide }[]> = {
  hoang_cau: HOANG_CAU_EXITS,
  pho_co: [
    { to: 'hoang_cau', side: 'west' },
    { to: 'ga_hanoi', side: 'south' },
  ],
  ga_hanoi: [
    { to: 'hoang_cau', side: 'west' },
    { to: 'pho_co', side: 'north' },
    { to: 'bach_mai', side: 'south' },
  ],
  bach_mai: [
    { to: 'hoang_cau', side: 'north' },
    { to: 'ga_hanoi', side: 'east' },
  ],
};

export interface ZoneManifest {
  zones: ZoneId[];
}

export interface ZonePortal {
  to: ZoneId;
  x: number;
  y: number;
  label: string;
}

export function parseManifest(raw: unknown): ZoneManifest {
  const ids = new Set(Object.keys(ZONES));
  const arr = (raw as { zones?: unknown } | null)?.zones;
  const zones = Array.isArray(arr) ? (arr.filter((z) => typeof z === 'string' && ids.has(z)) as ZoneId[]) : [];
  if (!zones.includes('hoang_cau')) zones.unshift('hoang_cau');
  return { zones };
}

export function zoneAvailable(manifest: ZoneManifest, id: ZoneId): boolean {
  return manifest.zones.includes(id);
}

const ROAD_RANK: Record<string, number> = {
  primary: 5, primary_link: 4, secondary: 4, secondary_link: 3, tertiary: 3, tertiary_link: 2, residential: 1,
};

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/** Same rule as MapScene.mapBBox: building extent + 60 m. (Road data from OSM
 *  runs far outside this — e.g. the Tô Lịch avenues — so roads must NOT define it.) */
export function playableBounds(map: GameMap): Bounds {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const b of map.buildings) {
    for (const [x, y] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minX: minX - 60, minY: minY - 60, maxX: maxX + 60, maxY: maxY + 60 };
}

/**
 * Finds one portal per available neighbour: the best (widest) road vertex that is
 * INSIDE the playable area and closest to the edge facing that zone.
 */
export function findZonePortals(map: GameMap, manifest: ZoneManifest, from: ZoneId = 'hoang_cau'): ZonePortal[] {
  const bb = playableBounds(map);
  const inside = (x: number, y: number): boolean => x >= bb.minX && x <= bb.maxX && y >= bb.minY && y <= bb.maxY;
  const edgeDist = (x: number, y: number, side: ZoneSide): number =>
    side === 'east' ? bb.maxX - x : side === 'west' ? x - bb.minX : side === 'south' ? bb.maxY - y : y - bb.minY;

  const out: ZonePortal[] = [];
  const exits = ZONE_EXITS[from] ?? HOANG_CAU_EXITS;
  for (const ex of exits) {
    if (!zoneAvailable(manifest, ex.to)) continue;
    let best: { x: number; y: number; score: number } | null = null;
    for (const r of map.roads) {
      const rank = ROAD_RANK[r.type] ?? 0;
      if (rank < 3) continue; // only real streets, not alleys/footways
      for (const [x, y] of r.pts) {
        if (!inside(x, y)) continue;
        const d = edgeDist(x, y, ex.side);
        if (d > 105) continue;
        const score = rank * 100 - d;
        if (!best || score > best.score) best = { x, y, score };
      }
    }
    if (best) out.push({ to: ex.to, x: best.x, y: best.y, label: `Sang ${ZONES[ex.to].name}` });
  }
  return out;
}

export function portalAt(portals: ZonePortal[], x: number, y: number, radiusM = 12): ZonePortal | null {
  let best: ZonePortal | null = null;
  let bd = radiusM;
  for (const p of portals) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

/** Storage key for one zone's saved state within a run (kept apart from the main save). */
export function zoneStateKey(runSeed: number, id: ZoneId): string {
  return `zomboid-hanoi-zone-v1:${runSeed}:${id}`;
}
