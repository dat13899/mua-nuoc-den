// GĐ39 — Hầm Trú Ẩn Thời Chiến (1972), Cống Ngầm Thoát Hiểm & Kho Hóa Nghiệm Bạch Mai (Huyết thanh Knox).
// Pure TypeScript (no Phaser) so it can be unit-checked from Node.

import type { GameMap } from './mapData';
import type { MedicalState } from './medical';
import { mulberry32, polyCentroid } from './iso';
import { insideAnyWater, nearestRoadPoint } from './zombies';

export type BunkerKind = 'b52_shelter' | 'sewer_hatch' | 'biolab_vault';

export interface WartimeBunker {
  id: number;
  x: number;
  y: number;
  kind: BunkerKind;
  name: string;
  /** For sewer_hatch: paired exit bunker id across the district. */
  linkedId: number | null;
  looted: boolean;
}

export const BUNKER_KIND_LABEL: Record<BunkerKind, string> = {
  b52_shelter: 'Hầm trú ẩn B52 (1972)',
  sewer_hatch: 'Nắp cống ngầm thoát hiểm',
  biolab_vault: 'Kho hóa nghiệm Dịch tễ',
};

/**
 * Spawns deterministic wartime B52 shelters (near schools / apartment blocks),
 * a paired underground storm-drain tunnel linking opposite sides of the district,
 * and a Bio-Lab Epidemiology Vault near a hospital/clinic POI.
 */
export function spawnHanoiBunkers(map: GameMap, runSeed: number): WartimeBunker[] {
  const rng = mulberry32((runSeed ^ 0x19721218) >>> 0);
  const out: WartimeBunker[] = [];
  let nextId = 1;

  const snapWalkable = (x: number, y: number): { x: number; y: number } => {
    const rp = nearestRoadPoint(map, x, y);
    if (!insideAnyWater(map, rp.x, rp.y)) return rp;
    return { x, y };
  };

  // 1) 3 Wartime 1972 B52 shelters near schools / residential apartment yards
  const shelterCandidates = map.buildings
    .map((b, idx) => ({ b, idx, c: polyCentroid(b.poly) }))
    .filter((it) => it.b.cat === 'school' || it.b.cat === 'apartments' || it.b.cat === 'residential');
  const shelterNames = [
    'Hầm B52 Sân Khu Tập Thể',
    'Hầm Trú Ẩn Trường Học 1972',
    'Hầm Bê Tông Khâm Thiên – Đống Đa',
  ];
  for (let i = 0; i < 3 && shelterCandidates.length > 0; i++) {
    const pick = shelterCandidates[Math.floor(rng() * shelterCandidates.length)];
    const pt = snapWalkable(pick.c.x + 8, pick.c.y + 8);
    if (out.some((o) => Math.hypot(o.x - pt.x, o.y - pt.y) < 120)) continue;
    out.push({
      id: nextId++,
      x: pt.x,
      y: pt.y,
      kind: 'b52_shelter',
      name: shelterNames[i] ?? `Hầm B52 số ${i + 1}`,
      linkedId: null,
      looted: false,
    });
  }

  // 2) Paired underground sewer hatches on opposite sides (NW <-> SE) for escaping overrun streets
  const roads = map.roads.filter((r) => r.pts.length >= 2);
  let nwPt = { x: -320, y: -260 };
  let sePt = { x: 320, y: 260 };
  if (roads.length > 0) {
    nwPt = snapWalkable(-340, -280);
    sePt = snapWalkable(340, 280);
  }
  const hatchAId = nextId++;
  const hatchBId = nextId++;
  out.push({
    id: hatchAId,
    x: nwPt.x,
    y: nwPt.y,
    kind: 'sewer_hatch',
    name: 'Cống ngầm Bắc → Nam (Thoát hiểm)',
    linkedId: hatchBId,
    looted: false,
  });
  out.push({
    id: hatchBId,
    x: sePt.x,
    y: sePt.y,
    kind: 'sewer_hatch',
    name: 'Cống ngầm Nam → Bắc (Thoát hiểm)',
    linkedId: hatchAId,
    looted: false,
  });

  // 3) Epidemiology Bio-Lab Vault (Bạch Mai / Hospital clinic POI) holding Knox Serum + Rubber Boat
  const medPoi = map.pois.find((p) => p.kind === 'hospital' || p.kind === 'clinic' || p.kind === 'pharmacy');
  const bioPt = medPoi ? snapWalkable(medPoi.x, medPoi.y) : snapWalkable(180, -140);
  out.push({
    id: nextId++,
    x: bioPt.x,
    y: bioPt.y,
    kind: 'biolab_vault',
    name: medPoi?.name ? `Kho Dịch Tễ (${medPoi.name})` : 'Kho Hóa Nghiệm Bạch Mai',
    linkedId: null,
    looted: false,
  });

  return out;
}

export function nearestBunker(bunkers: WartimeBunker[], x: number, y: number, radiusM = 3.5): WartimeBunker | null {
  let best: WartimeBunker | null = null;
  let bestD = radiusM;
  for (const b of bunkers) {
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

export function linkedSewerExit(bunkers: WartimeBunker[], hatch: WartimeBunker): WartimeBunker | null {
  if (hatch.kind !== 'sewer_hatch' || hatch.linkedId === null) return null;
  return bunkers.find((b) => b.id === hatch.linkedId) ?? null;
}

export interface SerumResult {
  cured: boolean;
  extendedHours: number;
  healHp: number;
  message: string;
}

/**
 * Injects the Bach Mai Knox Suppressant Serum:
 * - If bitten/infected within the golden 6 game-hour window (360 min): CURES Knox completely!
 * - If injected later: suppresses virus progression and extends survival by +36 game-hours.
 * - If not infected: restores +30 HP and clears normal wound infections.
 */
export function applyKnoxSerum(med: MedicalState, clockMin: number): SerumResult {
  for (const w of med.wounds) {
    w.infection = 0;
    w.disinfected = true;
  }
  if (!med.knox) {
    return {
      cured: false,
      extendedHours: 0,
      healHp: 30,
      message: 'Đã tiêm Huyết thanh Bạch Mai (+30 Máu, khử trùng toàn bộ vết thương).',
    };
  }
  const elapsedMin = Math.max(0, clockMin - med.knox.startMin);
  if (elapsedMin <= 360) {
    med.knox = null;
    return {
      cured: true,
      extendedHours: 0,
      healHp: 35,
      message: 'KỲ TÍCH! Huyết thanh Bạch Mai tiêm kịp trong 6 giờ vàng — đã trung hòa virus Knox!',
    };
  }
  med.knox.deathMin += 36 * 60;
  return {
    cured: false,
    extendedHours: 36,
    healHp: 25,
    message: 'Huyết thanh Bạch Mai đã kìm hãm virus Knox — kéo dài thời gian sống thêm 36 giờ!',
  };
}
