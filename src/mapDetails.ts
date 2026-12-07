// GĐ27 — Chi tiết bản đồ & Phố phường Hà Nội 1993 (Map Details & Streetscape).
// Pure TypeScript (no Phaser) so it can be unit-checked from node.

import type { GameMap, MapPoi, MapWater } from './mapData';
import { polyBBox, polyCentroid, pointInPoly } from './iso';

export interface WorldBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface BridgeSeg {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  w: number;
}

export interface CrosswalkSpot {
  x: number;
  y: number;
  angle: number;
  w: number;
}

export interface HanoiStreetProp {
  x: number;
  y: number;
  kind: 'bench' | 'tea_stall' | 'market_tarp' | 'manhole' | 'traffic_light' | 'transformer' | 'shrine_gate';
  color: number;
  angle: number;
}

export interface MapLandmarkPin {
  x: number;
  y: number;
  name: string;
  category: 'hospital' | 'police' | 'worship' | 'market' | 'cinema' | 'fuel' | 'school' | 'post';
  icon: string;
  color: string;
}

export interface MapStreetLabel {
  x: number;
  y: number;
  name: string;
}

export interface MapWaterLabel {
  x: number;
  y: number;
  name: string;
}

export interface HanoiMapDetailCache {
  clippedWater: { poly: [number, number][]; name: string; holes?: [number, number][][] }[];
  waterLabels: MapWaterLabel[];
  bridges: BridgeSeg[];
  crosswalks: CrosswalkSpot[];
  props: HanoiStreetProp[];
  powerSpans: { ax: number; ay: number; bx: number; by: number }[];
  landmarkPins: MapLandmarkPin[];
  streetLabels: MapStreetLabel[];
}

/**
 * Cap extreme 2024 skyscraper heights (31–93m in OSM) to a Hanoi 1993 / iso-readable
 * ceiling (22m) while preserving relative height differences for 1–7 story buildings.
 */
export function visualBuildingHeight(rawH: number): number {
  if (rawH <= 14) return rawH;
  return Math.min(22, 14 + (rawH - 14) * 0.25);
}

/** Canonical Vietnamese water body name for Hoàng Cầu area. */
export function canonicalWaterName(w: MapWater, polyIdx: number): string {
  if (w.name === 'Hố Đống Đa') return 'Hồ Hoàng Cầu';
  if (w.name) return w.name;
  const bb = polyBBox(w.poly);
  const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY);
  if (span > 1200) return 'Sông Tô Lịch';
  return polyIdx === 4 ? 'Ao nhỏ' : '';
}

/**
 * Sutherland–Hodgman polygon clip against an axis-aligned world bbox.
 * Prevents the 10 km Tô Lịch river polygon from overflowing the map & Paper Map.
 */
export function clipPolyToBox(poly: [number, number][], box: WorldBox): [number, number][] {
  if (poly.length < 3) return [];
  const clipEdge = (
    pts: [number, number][],
    inside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number],
  ): [number, number][] => {
    const out: [number, number][] = [];
    for (let i = 0; i < pts.length; i++) {
      const curr = pts[i];
      const prev = pts[(i + pts.length - 1) % pts.length];
      const currIn = inside(curr);
      const prevIn = inside(prev);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
    }
    return out;
  };

  let pts = poly.slice();
  pts = clipEdge(pts, (p) => p[0] >= box.minX, (a, b) => {
    const t = (box.minX - a[0]) / ((b[0] - a[0]) || 1e-6);
    return [box.minX, a[1] + t * (b[1] - a[1])];
  });
  pts = clipEdge(pts, (p) => p[0] <= box.maxX, (a, b) => {
    const t = (box.maxX - a[0]) / ((b[0] - a[0]) || 1e-6);
    return [box.maxX, a[1] + t * (b[1] - a[1])];
  });
  pts = clipEdge(pts, (p) => p[1] >= box.minY, (a, b) => {
    const t = (box.minY - a[1]) / ((b[1] - a[1]) || 1e-6);
    return [a[0] + t * (b[0] - a[0]), box.minY];
  });
  pts = clipEdge(pts, (p) => p[1] <= box.maxY, (a, b) => {
    const t = (box.maxY - a[1]) / ((b[1] - a[1]) || 1e-6);
    return [a[0] + t * (b[0] - a[0]), box.maxY];
  });
  return pts;
}

const MAJOR_ROAD_TYPES = new Set(['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link']);

function classifyPoiPin(poi: MapPoi): MapLandmarkPin | null {
  if (!poi.name) return null;
  const k = poi.kind || '';
  if (k === 'hospital') return { x: poi.x, y: poi.y, name: poi.name, category: 'hospital', icon: '✚', color: '#ff7070' };
  if (k === 'police') return { x: poi.x, y: poi.y, name: poi.name, category: 'police', icon: '★', color: '#78b8ff' };
  if (k === 'place_of_worship') return { x: poi.x, y: poi.y, name: poi.name, category: 'worship', icon: '⛩', color: '#f0c468' };
  if (k === 'marketplace') return { x: poi.x, y: poi.y, name: poi.name, category: 'market', icon: '⚑', color: '#ffaa58' };
  if (k === 'cinema') return { x: poi.x, y: poi.y, name: poi.name, category: 'cinema', icon: '★', color: '#e898e8' };
  if (k === 'fuel') return { x: poi.x, y: poi.y, name: poi.name, category: 'fuel', icon: '⛽', color: '#f09050' };
  if (k === 'post_office') return { x: poi.x, y: poi.y, name: poi.name, category: 'post', icon: '✉', color: '#e8d878' };
  if (k === 'school' || k === 'university') return { x: poi.x, y: poi.y, name: poi.name, category: 'school', icon: '⚑', color: '#8cd890' };
  return null;
}

/**
 * Builds the complete deterministic Hanoi 1993 streetscape & map detail cache once
 * per map load: clipped lakes/rivers, bridges, crosswalks, lakeside benches,
 * sidewalk tea stalls, market tarps, shrine gates, manholes, overhead power lines,
 * landmark pins, and major street labels.
 */
export function buildHanoiMapDetails(
  map: GameMap,
  box: WorldBox,
  poles: { x: number; y: number }[] = [],
): HanoiMapDetailCache {
  // 1. Clipped water polygons + inner island holes + labels
  const clippedWater: { poly: [number, number][]; name: string; holes?: [number, number][][] }[] = [];
  const waterLabels: MapWaterLabel[] = [];
  for (let i = 0; i < map.water.length; i++) {
    const w = map.water[i];
    const name = canonicalWaterName(w, i);
    const clipped = clipPolyToBox(w.poly, box);
    if (clipped.length >= 3) {
      const clippedHoles = w.holes
        ? w.holes.map((h) => clipPolyToBox(h, box)).filter((h) => h.length >= 3)
        : undefined;
      clippedWater.push({ poly: clipped, name, holes: clippedHoles && clippedHoles.length > 0 ? clippedHoles : undefined });
      if (name) {
        const c = polyCentroid(clipped);
        waterLabels.push({ x: c.x, y: c.y, name });
      }
    }
  }

  // 2. Bridges (road segments whose midpoint lies inside a water body, excluding islands)
  const bridges: BridgeSeg[] = [];
  const insideWater = (x: number, y: number): boolean =>
    clippedWater.some((w) => pointInPoly(x, y, w.poly) && !(w.holes && w.holes.some((h) => pointInPoly(x, y, h))));

  for (const r of map.roads) {
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, ay] = r.pts[i];
      const [bx, by] = r.pts[i + 1];
      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      if (insideWater(mx, my)) {
        bridges.push({ ax, ay, bx, by, w: Math.max(r.w, 4) });
      }
    }
  }

  // 3. Crosswalks & traffic lights at major intersections (vertices shared by >= 2 major roads)
  const nodeMap = new Map<string, { x: number; y: number; count: number; angle: number; w: number }>();
  for (const r of map.roads) {
    if (!MAJOR_ROAD_TYPES.has(r.type)) continue;
    for (let i = 0; i < r.pts.length; i++) {
      const [px, py] = r.pts[i];
      if (px < box.minX || px > box.maxX || py < box.minY || py > box.maxY) continue;
      const key = `${Math.round(px / 4)},${Math.round(py / 4)}`;
      const next = r.pts[Math.min(r.pts.length - 1, i + 1)];
      const prev = r.pts[Math.max(0, i - 1)];
      const ang = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
      const cur = nodeMap.get(key);
      if (cur) cur.count++;
      else nodeMap.set(key, { x: px, y: py, count: 1, angle: ang, w: r.w });
    }
  }
  const crosswalks: CrosswalkSpot[] = [];
  const props: HanoiStreetProp[] = [];
  for (const n of nodeMap.values()) {
    if (n.count < 3) continue;
    if (crosswalks.some((c) => Math.hypot(c.x - n.x, c.y - n.y) < 35)) continue;
    crosswalks.push({ x: n.x, y: n.y, angle: n.angle, w: Math.min(10, Math.max(5, n.w)) });
    // Traffic light on corner of major intersection
    const sideX = -Math.sin(n.angle) * (n.w * 0.65);
    const sideY = Math.cos(n.angle) * (n.w * 0.65);
    props.push({ x: n.x + sideX, y: n.y + sideY, kind: 'traffic_light', color: 0x3a4044, angle: n.angle });
  }

  // 4. Manhole covers & transformer boxes along major roads
  for (let ri = 0; ri < map.roads.length; ri++) {
    const r = map.roads[ri];
    if (!MAJOR_ROAD_TYPES.has(r.type) && r.type !== 'residential') continue;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, ay] = r.pts[i];
      const [bx, by] = r.pts[i + 1];
      const len = Math.hypot(bx - ax, by - ay);
      if (len < 22) continue;
      const mx = (ax + bx) * 0.5;
      const my = (ay + by) * 0.5;
      if (mx < box.minX || mx > box.maxX || my < box.minY || my > box.maxY) continue;
      if (insideWater(mx, my)) continue;
      const h = Math.abs((ri * 31 + i * 17) % 10);
      if (h === 0 || h === 5) {
        props.push({ x: mx, y: my, kind: 'manhole', color: 0x3b3d3e, angle: 0 });
      } else if (h === 2) {
        const ang = Math.atan2(by - ay, bx - ax);
        props.push({
          x: mx - Math.sin(ang) * (r.w * 0.68),
          y: my + Math.cos(ang) * (r.w * 0.68),
          kind: 'transformer',
          color: 0x5c6860,
          angle: ang,
        });
      }
    }
  }

  // 5. Lakeside stone benches along Hồ Hoàng Cầu & Hồ Thành Công shorelines
  for (const w of clippedWater) {
    if (w.name !== 'Hồ Hoàng Cầu' && w.name !== 'Hồ Thành Công') continue;
    const c = polyCentroid(w.poly);
    let acc = 0;
    for (let i = 0; i < w.poly.length; i++) {
      const [ax, ay] = w.poly[i];
      const [bx, by] = w.poly[(i + 1) % w.poly.length];
      const len = Math.hypot(bx - ax, by - ay);
      acc += len;
      if (acc >= 26) {
        acc = 0;
        const mx = (ax + bx) * 0.5;
        const my = (ay + by) * 0.5;
        const ox = mx - c.x;
        const oy = my - c.y;
        const ol = Math.hypot(ox, oy) || 1;
        // Place bench 3.2m outside shoreline on the promenade
        const bx2 = mx + (ox / ol) * 3.2;
        const by2 = my + (oy / ol) * 3.2;
        if (!insideWater(bx2, by2)) {
          props.push({ x: bx2, y: by2, kind: 'bench', color: 0xb6b2a6, angle: Math.atan2(by - ay, bx - ax) });
        }
      }
    }
  }

  // 6. Authentic Hanoi POI street props (trà đá vỉa hè, sạp chợ bạt xanh/đỏ, cổng đình chùa) & Landmark pins
  const landmarkPins: MapLandmarkPin[] = [];
  for (const poi of map.pois) {
    if (poi.x < box.minX || poi.x > box.maxX || poi.y < box.minY || poi.y > box.maxY) continue;
    const pin = classifyPoiPin(poi);
    if (pin && !landmarkPins.some((p) => p.name === pin.name && Math.hypot(p.x - pin.x, p.y - pin.y) < 40)) {
      landmarkPins.push(pin);
    }
    if (poi.kind === 'cafe' || poi.kind === 'fast_food' || poi.kind === 'restaurant') {
      if (!props.some((p) => p.kind === 'tea_stall' && Math.hypot(p.x - poi.x, p.y - poi.y) < 28)) {
        props.push({ x: poi.x + 1.8, y: poi.y + 1.5, kind: 'tea_stall', color: 0x3b78a8, angle: 0 });
      }
    } else if (poi.kind === 'marketplace' || poi.kind === 'supermarket') {
      const colors = [0x2f68a8, 0xb84238, 0x3a8252];
      for (let k = 0; k < 3; k++) {
        props.push({
          x: poi.x + (k - 1) * 4.2,
          y: poi.y + 2.4,
          kind: 'market_tarp',
          color: colors[k],
          angle: 0,
        });
      }
    } else if (poi.kind === 'place_of_worship') {
      props.push({ x: poi.x, y: poi.y + 2.5, kind: 'shrine_gate', color: 0x9c3224, angle: 0 });
    }
  }

  // 6b. Named major landmark buildings (PeakView Tower, Geleximco, CT2/CT3, Ga Thái Hà, Bệnh viện...)
  for (const b of map.buildings) {
    if (!b.name) continue;
    const bb = polyBBox(b.poly);
    const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY);
    if (span < 18 && b.cat === 'house') continue;
    const c = polyCentroid(b.poly);
    if (c.x < box.minX || c.x > box.maxX || c.y < box.minY || c.y > box.maxY) continue;
    if (landmarkPins.some((p) => p.name === b.name || Math.hypot(p.x - c.x, p.y - c.y) < 55)) continue;
    const cat: MapLandmarkPin['category'] =
      b.cat === 'hospital' ? 'hospital'
      : b.cat === 'school' ? 'school'
      : b.cat === 'religious' ? 'worship'
      : b.cat === 'government' ? 'police'
      : 'market';
    const icon = cat === 'hospital' ? '✚' : cat === 'school' ? '⚑' : cat === 'worship' ? '⛩' : cat === 'police' ? '★' : '◆';
    const color = cat === 'hospital' ? '#d94b4b' : cat === 'school' ? '#4a90d9' : cat === 'worship' ? '#d49a3a' : cat === 'police' ? '#5a78c8' : '#d8c27a';
    landmarkPins.push({ x: c.x, y: c.y, name: b.name, category: cat, icon, color });
  }

  // 7. Overhead power lines connecting nearby utility poles (iconic Hanoi skyline!)
  const powerSpans: { ax: number; ay: number; bx: number; by: number }[] = [];
  for (let i = 0; i < poles.length; i++) {
    let bestJ = -1;
    let bestD = 34;
    for (let j = i + 1; j < poles.length; j++) {
      const d = Math.hypot(poles[j].x - poles[i].x, poles[j].y - poles[i].y);
      if (d > 7 && d < bestD) {
        bestD = d;
        bestJ = j;
      }
    }
    if (bestJ >= 0) {
      powerSpans.push({ ax: poles[i].x, ay: poles[i].y, bx: poles[bestJ].x, by: poles[bestJ].y });
    }
  }

  // 8. Major street labels for the Paper Map (P) — deduplicated by street name
  const byStreet = new Map<string, { sx: number; sy: number; n: number; score: number }>();
  for (const r of map.roads) {
    if (!r.name || !MAJOR_ROAD_TYPES.has(r.type)) continue;
    const mid = r.pts[Math.floor(r.pts.length / 2)];
    if (mid[0] < box.minX + 60 || mid[0] > box.maxX - 60 || mid[1] < box.minY + 60 || mid[1] > box.maxY - 60) continue;
    const cur = byStreet.get(r.name);
    const wScore = r.type === 'primary' ? 3 : r.type === 'secondary' ? 2 : 1;
    if (cur) {
      cur.sx += mid[0];
      cur.sy += mid[1];
      cur.n++;
      cur.score += wScore;
    } else {
      byStreet.set(r.name, { sx: mid[0], sy: mid[1], n: 1, score: wScore });
    }
  }
  const rankedStreets = [...byStreet.entries()]
    .map(([name, v]) => ({ name, x: v.sx / v.n, y: v.sy / v.n, score: v.score }))
    .sort((a, b) => b.score - a.score);
  const streetLabels: MapStreetLabel[] = [];
  for (const st of rankedStreets) {
    if (streetLabels.length >= 12) break;
    if (streetLabels.some((o) => Math.hypot(o.x - st.x, o.y - st.y) < 160)) continue;
    streetLabels.push({ x: st.x, y: st.y, name: st.name });
  }

  return {
    clippedWater,
    waterLabels,
    bridges,
    crosswalks,
    props,
    powerSpans,
    landmarkPins,
    streetLabels,
  };
}
