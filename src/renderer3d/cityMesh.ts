// WebGL 3D Batched City Mesh Builder (F4map-style) for Hanoi OSM + MS AI maps.
// Merges thousands of buildings, roads, landuse & railways into a handful
// of GPU draw calls with hardware Z-buffer, vertex-color AO, animated water
// shader, and 3D metro viaducts. Windows + static door recesses are baked
// into the building mesh (so the interior cutaway hides them with the
// building); night-lit windows live in one extra mesh whose opacity
// follows the day/night cycle. Trees come from park/grass landuse plus a
// deterministic street scatter (same rules as the 2D scatterTrees).

import * as THREE from 'three';
import type { GameMap, MapBuilding } from '../mapData';
import { distToSegment, mulberry32, pointInPoly, polyBBox, polyCentroid } from '../iso';
import { insideAnyWater } from '../zombies';
import { computeDoor, type DoorInfo } from '../interior';
import { roofColorFor, wallColorFor } from '../render';
import { buildStreetSigns, type StreetSign } from './streetsigns3d';

export interface City3DBuildResult {
  group: THREE.Group;
  waterUniforms: { uTime: { value: number }; uSunDir: { value: THREE.Vector3 }; uNight: { value: number } };
  landmarks: { name: string; x: number; y: number; z: number; priority: number }[];
  lakeCenter: { x: number; z: number };
  stats: { buildings: number; triangles: number; drawCallsEst: number };
  /** Instantly hides/restores building bIdx in the batched GPU mesh for 3D interior cutaway. */
  setCutawayBuilding: (bIdx: number | null) => void;
  /** Night-lit window glow: 0 = day (hidden), 1 = full night glow. Driven by applySkyLighting. */
  setNightFactor: (f: number) => void;
  /** Biển tên đường Hà Nội (loop8-streetsigns): cột ở nút giao 2 đường có tên. */
  streetSigns: StreetSign[];
  /** Giải phóng CanvasTexture của biển (gọi khi loadZone dỡ group cũ). */
  disposeStreetSigns: () => void;
}

class GeomBuilder {
  pos: number[] = [];
  norm: number[] = [];
  col: number[] = [];
  uv: number[] = [];

  /** Planar UV by dominant normal (~0.35/m, stucco tile repeats every
   * ~2.9m): walls map (along-wall, up), roofs map (x, z). Every vertex
   * gets one, so a material with `map` never hits a missing attribute. */
  private pushUv(x: number, y: number, z: number, nx: number, ny: number, nz: number): void {
    const s = 0.35;
    if (Math.abs(ny) > 0.5) this.uv.push(x * s, z * s);
    else if (Math.abs(nx) > Math.abs(nz)) this.uv.push(z * s, y * s);
    else this.uv.push(x * s, y * s);
  }

  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    r: number, g: number, b: number,
    ra = r, ga = g, ba = b,
    rb = r, gb = g, bb = b,
    rc = r, gc = g, bc = b,
  ): void {
    this.pos.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    this.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.col.push(ra, ga, ba, rb, gb, bb, rc, gc, bc);
    this.pushUv(ax, ay, az, nx, ny, nz);
    this.pushUv(bx, by, bz, nx, ny, nz);
    this.pushUv(cx, cy, cz, nx, ny, nz);
  }

  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    rBot: number, gBot: number, bBot: number,
    rTop = rBot, gTop = gBot, bTop = bBot,
  ): void {
    // a,b = bottom; c,d = top (CCW)
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, 0, 0, 0, rBot, gBot, bBot, rBot, gBot, bBot, rTop, gTop, bTop);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, 0, 0, 0, rBot, gBot, bBot, rTop, gTop, bTop, rTop, gTop, bTop);
  }

  toGeometry(): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geom.computeBoundingSphere();
    return geom;
  }
}

function hash01(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function hex01(hex: number): [number, number, number] {
  return [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
}

function mix01(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [a[0] * t + b[0] * (1 - t), a[1] * t + b[1] * (1 - t), a[2] * t + b[2] * (1 - t)];
}

const WHITE01: [number, number, number] = [1, 1, 1];

/**
 * 3D building colours (B1 — bảng màu Hà Nội nhìn thấy được, kiểu
 * F4map): tường trộn 85% về trắng, mái trộn 55% về trắng — không
 * vàng Pháp cổ riêng, không kính xanh cao ốc. Towers + hospitals
 * keep the near-white glass palette.
 */
export function buildingColors3D(b: MapBuilding, idx: number): { wall: [number, number, number]; roof: [number, number, number] } {
  const u = hash01(idx);
  // Crisp F4map architectural white palette (bright clean white roofs & walls, subtle glass tint on towers)
  if (b.h >= 20 || (b.cat === 'commercial' && b.h >= 14)) {
    return {
      wall: [0.88, 0.96, 0.97],
      roof: [0.92, 0.97, 0.98],
    };
  }
  if (b.cat === 'hospital') {
    return {
      wall: [0.94, 0.98, 0.96],
      roof: [0.90, 0.95, 0.96],
    };
  }
  const v = 0.96 + u * 0.04;
  const roof = mix01(hex01(roofColorFor(b.cat, idx)), WHITE01, 0.45);
  const wallBase = mix01(hex01(wallColorFor(b.cat, idx, 'E')), WHITE01, 0.15);
  return {
    wall: [wallBase[0] * v, wallBase[1] * v, wallBase[2] * v],
    roof,
  };
}

/** Stucco / bê-tông cho tường nhà: procedural canvas texture (không
 * tải ảnh ngoài) — hạt speckle + vết loang thạch cao nhạt trên nền
 * gần trắng, nhân với vertexColors nên bảng màu tường giữ nguyên.
 * Trả null khi không có document (node check) — material map lúc đó
 * để trống, UV vẫn được bake sẵn trong geometry. */
function makeStuccoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#fbfaf7';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {
    const g = 200 + Math.floor(Math.random() * 55);
    ctx.fillStyle = `rgba(${g},${g},${g - 6},${0.05 + Math.random() * 0.09})`;
    ctx.fillRect(Math.random() * S, Math.random() * S, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6);
  }
  for (let i = 0; i < 14; i++) {
    const r = 6 + Math.random() * 16;
    const cx = Math.random() * S, cy = Math.random() * S;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, 'rgba(178,172,160,0.10)');
    grad.addColorStop(1, 'rgba(178,172,160,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- city detail planning (pure data, no THREE objects) ---------------------
// planCityDetails computes windows, static door recesses and trees for one
// map, deterministically (hash/seed per building, never Math.random), so a
// house looks the same on every load. buildCity3D turns the plan into
// geometry; the check script asserts on the plan directly.

export interface CityWindow {
  bIdx: number;
  /** quad centre (world x, height y, world z) */
  x: number; y: number; z: number;
  /** outward wall normal */
  nx: number; nz: number;
  /** along-wall unit vector */
  ux: number; uz: number;
  w: number; h: number;
  lit: boolean;
  streetFacing: boolean;
  edgeLen: number;
  /** window row (0 = ground floor — only these get a frame quad). */
  floor: number;
}

export interface CityDoorQuad {
  bIdx: number;
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; h: number;
  edgeLen: number;
  /** distance from the door edge midpoint to the nearest road (m) */
  roadDist: number;
}

export interface CityTreeSpot {
  x: number; z: number;
  scale: number;
  color: number;
  source: 'park' | 'scatter';
}

/** B1 — ban công tầng trên (mặt tiền phố): sàn nhô ra + lan can. */
export interface CityBalcony {
  bIdx: number;
  /** slab centre (world x, height y, world z) — slab top at y */
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; depth: number;
  floor: number;
}

/** B1 — mái hiên di động tầng trệt (mặt tiền phố): tấm nghiêng + diềm. */
export interface CityAwning {
  bIdx: number;
  /** inner top edge centre (at the wall, y ~ 2.95) */
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number;
  color: [number, number, number];
}

/** B1 — biển hiệu tầng 1, treo trên cửa chính. */
export interface CitySign {
  bIdx: number;
  x: number; y: number; z: number;
  nx: number; nz: number;
  ux: number; uz: number;
  w: number; h: number;
  color: [number, number, number];
}

/** B1 — khối trên mái: tum cầu thang / bồn nước inox / khối HVAC. */
export interface CityRoofBox {
  bIdx: number;
  kind: 'tum' | 'tank' | 'hvac';
  /** box centre (world x, roof height y, world z) */
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  color: [number, number, number];
}

export interface CityDetails {
  windows: CityWindow[];
  litWindows: CityWindow[];
  doors: CityDoorQuad[];
  trees: CityTreeSpot[];
  balconies: CityBalcony[];
  awnings: CityAwning[];
  signs: CitySign[];
  /** bIdx of low flat-roof houses that get a parapet rim. */
  parapets: number[];
  /** bIdx of rectangular low houses that get a gable roof. */
  slopedRoofs: number[];
  roofBoxes: CityRoofBox[];
}

/** Window geometry (m). */
export const CITY_WIN_W = 0.95;
export const CITY_WIN_H = 1.25;
export const CITY_WIN_FRAME = 0.24;
/** Fraction of windows that glow warm at night (deterministic hash). */
export const CITY_LIT_FRAC = 0.28;
/** Static door recess (m) — dark opening the hinged panel covers when closed. */
export const CITY_DOOR_W = 1.7;
export const CITY_DOOR_H = 2.5;
/** B1 — balcony slab depth (m). */
export const CITY_BALCONY_DEPTH = 0.9;
/** B1 — parapet rim height above the flat roof (m). */
export const CITY_PARAPET_H = 0.45;
/** B1 — gable roof ridge rise above the flat roofline (m). */
export const CITY_SLOPE_RISE = 0.9;
/** B1 — mái hiên di động Hà Nội: xanh lá / đỏ / xanh dương / vàng. */
export const AWNING_COLORS: [number, number, number][] = [
  [0.18, 0.49, 0.31],
  [0.69, 0.23, 0.18],
  [0.18, 0.37, 0.64],
  [0.85, 0.66, 0.13],
];
/** B1 — biển hiệu tầng 1: đỏ / vàng / xanh dương / trắng. */
export const SIGN_COLORS: [number, number, number][] = [
  [0.78, 0.16, 0.12],
  [0.92, 0.72, 0.10],
  [0.12, 0.32, 0.62],
  [0.94, 0.93, 0.88],
];
/** B1 — đèn cửa sổ ban đêm: đèn tuýp trắng xen vàng (2 trắng + 2 ấm). */
export const LIT_COLORS_3D: [number, number, number][] = [
  [0.93, 0.96, 1.0],
  [0.98, 0.78, 0.45],
  [1.0, 0.97, 0.88],
  [1.0, 0.85, 0.60],
];

/** Target scattered (street) trees for a Hoang-Cau-sized zone (~2.9 km2);
 * scales with the map extent so tree density stays ~2D-like everywhere. */
export function cityScatterTarget(map: GameMap): number {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const b of map.buildings) {
    for (const [x, y] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  const extentKm2 = ((maxX - minX) * (maxY - minY)) / 1e6;
  return Math.min(300, Math.max(150, Math.round((180 * extentKm2) / 2.93)));
}

/** Coarse spatial grid over road segments: nearest-road queries in O(nearby). */
class RoadGrid {
  private readonly cell = 25;
  // Numeric cell keys (cells stay within +-512 of the origin) — string
  // keys showed up hot in profiling (millions of lookups per zone load).
  private readonly grid = new Map<number, { x1: number; z1: number; x2: number; z2: number; w: number }[]>();
  private key(cx: number, cy: number): number { return (cx + 512) * 1024 + (cy + 512); }

  constructor(roads: GameMap['roads']) {
    for (const r of roads) {
      for (let i = 0; i < r.pts.length - 1; i++) {
        const seg = { x1: r.pts[i][0], z1: r.pts[i][1], x2: r.pts[i + 1][0], z2: r.pts[i + 1][1], w: r.w };
        const loX = Math.floor(Math.min(seg.x1, seg.x2) / this.cell);
        const hiX = Math.floor(Math.max(seg.x1, seg.x2) / this.cell);
        const loY = Math.floor(Math.min(seg.z1, seg.z2) / this.cell);
        const hiY = Math.floor(Math.max(seg.z1, seg.z2) / this.cell);
        for (let cx = loX; cx <= hiX; cx++) {
          for (let cy = loY; cy <= hiY; cy++) {
            const k = this.key(cx, cy);
            const list = this.grid.get(k);
            if (list) list.push(seg);
            else this.grid.set(k, [seg]);
          }
        }
      }
    }
  }

  private cellSegs(cx: number, cy: number): { x1: number; z1: number; x2: number; z2: number; w: number }[] {
    return this.grid.get(this.key(cx, cy)) ?? [];
  }

  /** Distance to the nearest road segment; rings expand until the best
   * distance is provably exact (no unsearched segment can beat it). */
  nearestDist(x: number, z: number): number {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    let best = Infinity;
    for (let r = 0; ; r++) {
      for (let gx = cx - r; gx <= cx + r; gx++) {
        for (let gy = cy - r; gy <= cy + r; gy++) {
          if (r > 0 && Math.abs(gx - cx) < r && Math.abs(gy - cy) < r) continue;
          for (const s of this.cellSegs(gx, gy)) {
            const d = distToSegment(x, z, s.x1, s.z1, s.x2, s.z2);
            if (d < best) best = d;
          }
        }
      }
      if (best <= r * this.cell) break;
    }
    return best;
  }

  /** Closest point on any road segment within 20m (3x3 cells cover it), or null. */
  nearestPoint(x: number, z: number): { x: number; z: number; d: number } | null {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    let best: { x: number; z: number; d: number } | null = null;
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const s of this.cellSegs(gx, gy)) {
          const dx = s.x2 - s.x1, dz = s.z2 - s.z1;
          const len2 = dx * dx + dz * dz || 1;
          const t = Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / len2));
          const px = s.x1 + dx * t, pz = s.z1 + dz * t;
          const d = Math.hypot(x - px, z - pz);
          if (!best || d < best.d) best = { x: px, z: pz, d };
        }
      }
    }
    return best;
  }

  /** True when (x, z) is on/near a road (half-width + 2.5m clearance, 2D rule). */
  nearRoad(x: number, z: number): boolean {
    const cx = Math.floor(x / this.cell), cy = Math.floor(z / this.cell);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const s of this.cellSegs(gx, gy)) {
          if (distToSegment(x, z, s.x1, s.z1, s.x2, s.z2) < s.w / 2 + 2.5) return true;
        }
      }
    }
    return false;
  }
}

/** Coarse spatial grid over building footprints (same idea as BLD_CELL). */
class BuildingGrid {
  private readonly cell = 25;
  private readonly grid = new Map<number, number[]>();
  private key(cx: number, cy: number): number { return (cx + 512) * 1024 + (cy + 512); }

  constructor(private readonly map: GameMap) {
    for (let i = 0; i < map.buildings.length; i++) {
      const bb = polyBBox(map.buildings[i].poly);
      for (let gx = Math.floor(bb.minX / this.cell); gx <= Math.floor(bb.maxX / this.cell); gx++) {
        for (let gy = Math.floor(bb.minY / this.cell); gy <= Math.floor(bb.maxY / this.cell); gy++) {
          const k = this.key(gx, gy);
          const list = this.grid.get(k);
          if (list) list.push(i);
          else this.grid.set(k, [i]);
        }
      }
    }
  }

  insideAny(x: number, z: number): boolean {
    const list = this.grid.get(this.key(Math.floor(x / this.cell), Math.floor(z / this.cell)));
    if (!list) return false;
    for (const i of list) {
      if (pointInPoly(x, z, this.map.buildings[i].poly)) return true;
    }
    return false;
  }
}

const CANOPY_COLORS = [0x4a6a3a, 0x3f5f33, 0x55703f, 0x46663a];

export function planCityDetails(map: GameMap): CityDetails {
  const windows: CityWindow[] = [];
  const litWindows: CityWindow[] = [];
  const doors: CityDoorQuad[] = [];
  const balconies: CityBalcony[] = [];
  const awnings: CityAwning[] = [];
  const signs: CitySign[] = [];
  const parapets: number[] = [];
  const slopedRoofs: number[] = [];
  const roofBoxes: CityRoofBox[] = [];
  const roadGrid = new RoadGrid(map.roads);
  const nearestRoadDist = (x: number, y: number): number => roadGrid.nearestDist(x, y);

  for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
    const b = map.buildings[bIdx];
    const raw = b.poly;
    const ring = raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]
      ? raw.slice(0, -1)
      : raw;
    if (ring.length < 3) continue;
    const h = Math.max(3.0, Math.min(55.0, b.h));
    const door: DoorInfo = computeDoor(b, nearestRoadDist);
    doors.push({
      bIdx,
      x: door.mid.x, y: 1.25, z: door.mid.y,
      nx: door.nx, nz: door.ny, ux: door.ux, uz: door.uy,
      w: Math.min(CITY_DOOR_W, (Math.hypot(door.edge[2] - door.edge[0], door.edge[3] - door.edge[1]) || 1.7) * 0.85),
      h: CITY_DOOR_H,
      edgeLen: Math.hypot(door.edge[2] - door.edge[0], door.edge[3] - door.edge[1]),
      roadDist: nearestRoadDist(door.mid.x, door.mid.y),
    });

    // Window floors: one row per ~3.2m of height, capped at 3 (towers keep
    // windows only on their lower floors — upper floors fade in fog).
    // Per-building cap (16) keeps the triangle budget sane on big
    // apartments: street-facing rows first, then lower floors.
    const floors = Math.max(1, Math.min(3, Math.round(h / 3.2)));
    const bWins: CityWindow[] = [];
    // Outward normal convention — SAME as the wall builder in buildCity3D:
    // signed area gives the winding, and outward is (wSign*uz, -wSign*ux).
    // (The polygon centroid is NOT a safe interior reference: for concave
    // L-shaped houses it can sit outside the house and flip the normal
    // inward, which would make those windows invisible — FrontSide.)
    let signedArea = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      signedArea += x1 * z2 - x2 * z1;
    }
    const wSign = signedArea >= 0 ? 1 : -1;
    const streetEdges: { mx: number; mz: number; ux: number; uz: number; nx: number; nz: number; len: number; e: number }[] = [];
    for (let e = 0; e < ring.length; e++) {
      const [x1, z1] = ring[e];
      const [x2, z2] = ring[(e + 1) % ring.length];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 2.2) continue;
      const ux = dx / len, uz = dz / len;
      const mx = (x1 + x2) * 0.5, mz = (z1 + z2) * 0.5;
      // Outward normal (wall-builder convention).
      const nx = wSign * uz, nz = -wSign * ux;
      // Street-facing: a road within 20m roughly in front of the wall.
      const rp = roadGrid.nearestPoint(mx, mz);
      const streetFacing = Boolean(
        rp && rp.d < 20 &&
        ((rp.x - mx) * nx + (rp.z - mz) * nz) / (rp.d || 1) > 0.25,
      );
      if (streetFacing) streetEdges.push({ mx, mz, ux, uz, nx, nz, len, e });
      const spacing = streetFacing ? 3.0 : 5.5;
      const nWin = Math.floor((len - 0.6) / spacing);
      if (nWin < 1) continue;
      for (let f = 0; f < floors; f++) {
        const yc = 1.9 + f * 3.0;
        if (yc + CITY_WIN_H / 2 > h - 0.3) break;
        for (let k = 0; k < nWin; k++) {
          const s = -((nWin - 1) * spacing) / 2 + k * spacing;
          const lit = hash01(bIdx * 7 + e * 13 + f * 29 + k * 3 + 1) < CITY_LIT_FRAC;
          bWins.push({
            bIdx,
            x: mx + ux * s, y: yc, z: mz + uz * s,
            nx, nz, ux, uz,
            w: CITY_WIN_W, h: CITY_WIN_H,
            lit, streetFacing, edgeLen: len, floor: f,
          });
        }
      }
    }
    bWins.sort((a, b) => (a.streetFacing === b.streetFacing ? a.floor - b.floor : a.streetFacing ? -1 : 1));
    for (const win of bWins.slice(0, 16)) {
      windows.push(win);
      if (win.lit) litWindows.push(win);
    }

    // --- B1: ban công / mái hiên / biển hiệu / parapet / mái dốc / khối mái ---
    // Balcony: first street edge >= 3.5m, floor 1 (needs h >= ~5.8m so
    // the slab sits under a 2nd-floor window), at most one per house.
    if (h >= 5.8) {
      for (const se of streetEdges) {
        if (se.len < 3.5) continue;
        if (hash01(bIdx * 31 + se.e * 7) >= 0.45) continue;
        balconies.push({
          bIdx,
          x: se.mx, y: 1.9 + 3.0 - CITY_WIN_H / 2 - 0.05, z: se.mz,
          nx: se.nx, nz: se.nz, ux: se.ux, uz: se.uz,
          w: Math.min(2.4, se.len * 0.55), depth: CITY_BALCONY_DEPTH,
          floor: 1,
        });
        break;
      }
    }
    // Awning: first street edge >= 2.6m, ground floor just above the
    // door / ground-floor window tops (y ~ 2.95), one per house.
    for (const se of streetEdges) {
      if (se.len < 2.6) continue;
      if (hash01(bIdx * 37 + se.e * 11 + 3) >= 0.5) continue;
      awnings.push({
        bIdx,
        x: se.mx, y: 2.95, z: se.mz,
        nx: se.nx, nz: se.nz, ux: se.ux, uz: se.uz,
        w: Math.min(2.6, se.len * 0.6),
        color: AWNING_COLORS[Math.floor(hash01(bIdx * 41 + se.e * 5) * AWNING_COLORS.length)],
      });
      break;
    }
    // Shop sign above the front door (ground floor).
    if (hash01(bIdx * 43 + 9) < 0.55) {
      signs.push({
        bIdx,
        x: door.mid.x, y: 3.05, z: door.mid.y,
        nx: door.nx, nz: door.ny, ux: door.ux, uz: door.uy,
        w: Math.min(CITY_DOOR_W + 1.2, Math.max(1.0, doors[doors.length - 1].edgeLen * 0.8)),
        h: 0.75,
        color: SIGN_COLORS[Math.floor(hash01(bIdx * 47 + 4) * SIGN_COLORS.length)],
      });
    }
    // Sloped (gable) roof: rectangular low houses only; parapet is the
    // flat-roof counterpart and never coexists with a gable.
    const area = Math.abs(signedArea) / 2;
    if (ring.length === 4 && h <= 10 && hash01(bIdx * 13 + 5) < 0.55) {
      slopedRoofs.push(bIdx);
    } else if (h <= 12 && area >= 25 && hash01(bIdx * 43 + 2) < 0.8) {
      parapets.push(bIdx);
    }
    // Roof boxes (tum / bồn inox / HVAC) on roofs >= 6m: around the
    // footprint centroid (falling back to the longest edge midpoint
    // inset 1.5m when the centroid of a concave house sits outside).
    if (h >= 6) {
      const c = polyCentroid(ring);
      let bx = c.x, bz = c.y;
      if (!pointInPoly(bx, bz, ring)) {
        let bestLen = -1, bestMx = bx, bestMz = bz, bestNx = 0, bestNz = 0;
        for (let e = 0; e < ring.length; e++) {
          const [x1, z1] = ring[e];
          const [x2, z2] = ring[(e + 1) % ring.length];
          const el = Math.hypot(x2 - x1, z2 - z1);
          if (el > bestLen) {
            bestLen = el;
            bestMx = (x1 + x2) / 2; bestMz = (z1 + z2) / 2;
            const eux = (x2 - x1) / (el || 1), euz = (z2 - z1) / (el || 1);
            bestNx = -wSign * euz; bestNz = wSign * eux;
          }
        }
        bx = bestMx + bestNx * 1.5;
        bz = bestMz + bestNz * 1.5;
      }
      const { wall } = buildingColors3D(b, bIdx);
      const boxAt = (seed: number, kind: 'tum' | 'tank' | 'hvac', w: number, d: number, hh: number, col: [number, number, number]): void => {
        const ox = (hash01(bIdx * 53 + seed) - 0.5) * 2.4;
        const oz = (hash01(bIdx * 59 + seed) - 0.5) * 2.4;
        const x = bx + ox, z = bz + oz;
        if (!pointInPoly(x, z, ring)) return;
        roofBoxes.push({ bIdx, kind, x, y: h, z, w, d, h: hh, color: col });
      };
      if (hash01(bIdx * 47 + 1) < 0.35) boxAt(1, 'tum', 1.8, 1.5, 1.4, [wall[0] * 0.85, wall[1] * 0.85, wall[2] * 0.85]);
      if (hash01(bIdx * 47 + 2) < 0.35) boxAt(2, 'tank', 1.3, 1.3, 1.1, [0.78, 0.80, 0.83]);
      if (hash01(bIdx * 47 + 3) < 0.3) boxAt(3, 'hvac', 1.0, 0.6, 0.6, [0.55, 0.58, 0.60]);
    }
  }

  // Trees: park/grass clusters (existing rule) + deterministic street
  // scatter (2D scatterTrees rules: not in a building/water, not near a
  // road, >= 6m apart, clear of the spawn centre).
  const trees: CityTreeSpot[] = [];
  for (const lu of map.landuse ?? []) {
    if (lu.kind !== 'park' && lu.kind !== 'grass') continue;
    const bb = polyBBox(lu.poly);
    const ccx = (bb.minX + bb.maxX) * 0.5;
    const ccz = (bb.minY + bb.maxY) * 0.5;
    const count = Math.min(18, Math.max(2, Math.floor(((bb.maxX - bb.minX) * (bb.maxY - bb.minY)) / 420)));
    for (let k = 0; k < count && trees.length < 450; k++) {
      const tx = ccx + (hash01(trees.length * 3 + 1) - 0.5) * (bb.maxX - bb.minX) * 0.72;
      const tz = ccz + (hash01(trees.length * 3 + 2) - 0.5) * (bb.maxY - bb.minY) * 0.72;
      if (insideAnyWater(map, tx, tz)) continue;
      const scale = 0.75 + hash01(trees.length * 3 + 3) * 0.65;
      trees.push({ x: tx, z: tz, scale, color: CANOPY_COLORS[Math.floor(hash01(trees.length * 5 + 7) * CANOPY_COLORS.length)], source: 'park' });
    }
  }
  // Street scatter (grid-accelerated so zone load stays fast: the naive
  // 2D scatterTrees costs 0.6-2.7s here because insideAnyBuilding is O(n)
  // per probe; the building/road grids make each probe O(nearby)).
  {
    const bGrid = new BuildingGrid(map);
    const rnd = mulberry32(20261210);
    const xs = map.buildings.flatMap((b) => b.poly.map((p) => p[0]));
    const ys = map.buildings.flatMap((b) => b.poly.map((p) => p[1]));
    const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40;
    const minY = Math.min(...ys) - 40, maxY = Math.max(...ys) + 40;
    let ccx = 0, ccy = 0, cn = 0;
    for (const b of map.buildings) for (const [px, py] of b.poly) { ccx += px; ccy += py; cn++; }
    ccx /= cn; ccy /= cn;
    const target = cityScatterTarget(map);
    const placed = new Map<number, [number, number][]>();
    const pkey = (gx: number, gy: number): number => (gx + 1024) * 2048 + (gy + 1024);
    // Seed the spacing grid with the park trees so a scattered tree never
    // lands on top of a park canopy.
    for (const t of trees) {
      const gx = Math.floor(t.x / 6), gy = Math.floor(t.z / 6);
      const list = placed.get(pkey(gx, gy));
      if (list) list.push([t.x, t.z]);
      else placed.set(pkey(gx, gy), [[t.x, t.z]]);
    }
    const nearPlaced = (x: number, z: number, d: number): boolean => {
      const gx = Math.floor(x / 6), gy = Math.floor(z / 6);
      for (let ax = gx - 1; ax <= gx + 1; ax++) {
        for (let ay = gy - 1; ay <= gy + 1; ay++) {
          for (const [px, pz] of placed.get(pkey(ax, ay)) ?? []) {
            if (Math.hypot(px - x, pz - z) < d) return true;
          }
        }
      }
      return false;
    };
    let tries = 0;
    let scattered = 0;
    while (scattered < target && tries < target * 40) {
      tries++;
      const x = minX + rnd() * (maxX - minX);
      const y = minY + rnd() * (maxY - minY);
      if (Math.hypot(x - ccx, y - ccy) < 20) continue;
      if (bGrid.insideAny(x, y) || insideAnyWater(map, x, y)) continue;
      if (roadGrid.nearRoad(x, y)) continue;
      if (nearPlaced(x, y, 6)) continue;
      const gx = Math.floor(x / 6), gy = Math.floor(y / 6);
      const list = placed.get(pkey(gx, gy));
      if (list) list.push([x, y]);
      else placed.set(pkey(gx, gy), [[x, y]]);
      scattered++;
      trees.push({
        x, z: y,
        scale: 0.75 + rnd() * 0.65,
        color: CANOPY_COLORS[Math.floor(rnd() * CANOPY_COLORS.length)],
        source: 'scatter',
      });
    }
  }

  return { windows, litWindows, doors, trees, balconies, awnings, signs, parapets, slopedRoofs, roofBoxes };
}

function makeWaterShader(uniforms: City3DBuildResult['waterUniforms']): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform float uNight;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      float microWave(vec2 p, float t) {
        float n1 = vnoise(p * 0.42 + vec2(t * 0.35, -t * 0.22));
        float n2 = vnoise(p * 0.95 + vec2(-t * 0.28, t * 0.41));
        float n3 = vnoise(p * 2.1 + vec2(t * 0.5, t * 0.3));
        return n1 * 0.5 + n2 * 0.33 + n3 * 0.17;
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float h = microWave(p, uTime);
        float hx = microWave(p + vec2(0.25, 0.0), uTime) - h;
        float hz = microWave(p + vec2(0.0, 0.25), uTime) - h;
        vec3 n = normalize(vec3(-hx * 1.4, 1.0, -hz * 1.4));

        // Exact F4map slate-teal lake water tone
        vec3 dayDeep = vec3(0.32, 0.54, 0.64);
        vec3 dayLight = vec3(0.42, 0.64, 0.74);
        vec3 nightDeep = vec3(0.06, 0.13, 0.21);
        vec3 base = mix(mix(dayDeep, dayLight, h), nightDeep, uNight);

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(normalize(uSunDir) + viewDir);
        float spec = pow(max(dot(n, halfVec), 0.0), 36.0) * (1.0 - uNight * 0.75);
        vec3 col = base + vec3(0.85, 0.94, 1.0) * (spec * 0.36);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function buildCity3D(map: GameMap): City3DBuildResult {
  const group = new THREE.Group();
  const landmarks: City3DBuildResult['landmarks'] = [];
  let totalTris = 0;

  // Windows / doors / trees, planned once and deterministically.
  const details = planCityDetails(map);

  // 1) Base ground plane (clean F4map light warm stone-grey ground)
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const b of map.buildings) {
    for (const [x, y] of b.poly) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minZ) minZ = y;
      if (y > maxZ) maxZ = y;
    }
  }
  const pad = 350;
  const gw = maxX - minX + pad * 2;
  const gh = maxZ - minZ + pad * 2;
  const groundGeo = new THREE.PlaneGeometry(gw, gh);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshLambertMaterial({ color: 0xf4f2eb });
  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.position.set((minX + maxX) * 0.5, 0, (minZ + maxZ) * 0.5);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // 2) Batched Landuse polygons (parks, grass, football pitches with white markings, plazas)
  const luBuilder = new GeomBuilder();
  const pitchLineBuilder = new GeomBuilder();
  const luColors: Record<string, [number, number, number]> = {
    park: [0.58, 0.74, 0.38],
    grass: [0.64, 0.78, 0.44],
    pitch: [0.39, 0.57, 0.24],
    parking: [0.84, 0.83, 0.80],
    cemetery: [0.62, 0.72, 0.52],
    plaza: [0.90, 0.89, 0.85],
    construction: [0.84, 0.80, 0.72],
  };
  const addLineQuad = (
    builder: GeomBuilder,
    ax: number, az: number, bx: number, bz: number,
    halfW: number, y: number, r: number, g: number, b: number,
  ): void => {
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;
    const nx = (-dz / len) * halfW, nz = (dx / len) * halfW;
    builder.pushQuad(
      ax + nx, y, az + nz,
      bx + nx, y, bz + nz,
      bx - nx, y, bz - nz,
      ax - nx, y, az - nz,
      0, 1, 0,
      r, g, b,
    );
  };

  for (const lu of map.landuse ?? []) {
    const pts = lu.poly;
    if (pts.length < 3) continue;
    const ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
      ? pts.slice(0, -1)
      : pts;
    if (ring.length < 3) continue;
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, -y));
    const tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const [r, g, b] = luColors[lu.kind] ?? [0.62, 0.78, 0.46];
    const y = lu.kind === 'pitch' ? 0.045 : 0.03;
    for (const [i0, i1, i2] of tris) {
      const a = ring[i0], b2 = ring[i1], c = ring[i2];
      luBuilder.pushTri(a[0], y, a[1], b2[0], y, b2[1], c[0], y, c[1], 0, 1, 0, r, g, b);
    }
    if (lu.kind === 'pitch' && ring.length >= 4) {
      for (let i = 0; i < ring.length; i++) {
        const p1 = ring[i], p2 = ring[(i + 1) % ring.length];
        addLineQuad(pitchLineBuilder, p1[0], p1[1], p2[0], p2[1], 0.22, 0.07, 0.94, 0.96, 0.92);
      }
      const p0 = ring[0], p1 = ring[1], p2 = ring[2], p3 = ring[3];
      const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const mA = d01 >= d12 ? [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5] : [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
      const mB = d01 >= d12 ? [(p2[0] + p3[0]) * 0.5, (p2[1] + p3[1]) * 0.5] : [(p3[0] + p0[0]) * 0.5, (p3[1] + p0[1]) * 0.5];
      addLineQuad(pitchLineBuilder, mA[0], mA[1], mB[0], mB[1], 0.22, 0.07, 0.94, 0.96, 0.92);
      // Center circle
      const cx = (mA[0] + mB[0]) * 0.5, cz = (mA[1] + mB[1]) * 0.5;
      const rad = Math.min(d01, d12) * 0.16;
      const segs = 20;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        addLineQuad(
          pitchLineBuilder,
          cx + Math.cos(a0) * rad, cz + Math.sin(a0) * rad,
          cx + Math.cos(a1) * rad, cz + Math.sin(a1) * rad,
          0.2, 0.07, 0.94, 0.96, 0.92,
        );
      }
    }
  }
  if (luBuilder.pos.length > 0) {
    const m = new THREE.Mesh(
      luBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    m.receiveShadow = true;
    group.add(m);
    totalTris += luBuilder.pos.length / 9;
  }
  if (pitchLineBuilder.pos.length > 0) {
    const m = new THREE.Mesh(
      pitchLineBuilder.toGeometry(),
      new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    group.add(m);
  }

  // 3) Batched Roads (separated casing, asphalt & dashes with polygonOffset = ZERO Z-fighting!)
  const casingBuilder = new GeomBuilder();
  const roadBuilder = new GeomBuilder();
  const dashBuilder = new GeomBuilder();
  for (const r of map.roads) {
    const isMajor = r.type === 'primary' || r.type === 'secondary' || r.type === 'trunk' || r.type === 'tertiary';
    const isPath = r.type === 'footway' || r.type === 'path' || r.type === 'steps' || r.type === 'cycleway';
    const c = isPath ? 0.58 : isMajor ? 0.36 : 0.46;
    const halfW = Math.max(0.9, r.w * 0.5);
    const y = isMajor ? 0.16 : isPath ? 0.10 : 0.13;
    for (let i = 0; i < r.pts.length - 1; i++) {
      const [ax, az] = r.pts[i];
      const [bx, bz] = r.pts[i + 1];
      if (!isPath) {
        addLineQuad(casingBuilder, ax, az, bx, bz, halfW + 0.75, 0.07, 0.98, 0.98, 0.97);
      }
      addLineQuad(roadBuilder, ax, az, bx, bz, halfW, y, c, c + 0.015, c + 0.03);
      if (isMajor) {
        const dx = bx - ax, dz = bz - az;
        const len = Math.hypot(dx, dz);
        if (len > 4) {
          const steps = Math.max(1, Math.floor(len / 7));
          for (let s = 0; s < steps; s++) {
            const t0 = (s + 0.2) / steps;
            const t1 = (s + 0.65) / steps;
            addLineQuad(dashBuilder, ax + dx * t0, az + dz * t0, ax + dx * t1, az + dz * t1, 0.14, y + 0.05, 0.98, 0.98, 0.96);
          }
        }
      }
    }
    // Joint cap discs (placed 1.5cm below road quad with upward CCW winding)
    const yDisc = y - 0.015;
    for (let i = 0; i < r.pts.length; i++) {
      const [jx, jz] = r.pts[i];
      const segs = 8;
      for (let s = 0; s < segs; s++) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        roadBuilder.pushTri(
          jx, yDisc, jz,
          jx + Math.cos(a1) * halfW, yDisc, jz + Math.sin(a1) * halfW,
          jx + Math.cos(a0) * halfW, yDisc, jz + Math.sin(a0) * halfW,
          0, 1, 0,
          c, c + 0.015, c + 0.03,
        );
      }
    }
  }
  if (casingBuilder.pos.length > 0) {
    const casingMesh = new THREE.Mesh(
      casingBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: 2,
        polygonOffsetUnits: 2,
      }),
    );
    casingMesh.receiveShadow = true;
    group.add(casingMesh);
  }
  if (roadBuilder.pos.length > 0) {
    const roadMesh = new THREE.Mesh(
      roadBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    roadMesh.receiveShadow = true;
    group.add(roadMesh);
    totalTris += roadBuilder.pos.length / 9;
  }
  if (dashBuilder.pos.length > 0) {
    const dashMesh = new THREE.Mesh(
      dashBuilder.toGeometry(),
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
      }),
    );
    group.add(dashMesh);
  }

  // 4) Animated WebGL Water Shader + 3D Grassy Islands inside water holes!
  const waterUniforms: City3DBuildResult['waterUniforms'] = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(0.55, 0.72, 0.42).normalize() },
    uNight: { value: 0 },
  };
  const waterMat = makeWaterShader(waterUniforms);
  const islandBuilder = new GeomBuilder();
  let lakeCenter = { x: 0, z: 0 };
  let biggestWaterArea = 0;

  for (const w of map.water) {
    const pts = w.poly;
    if (pts.length < 3) continue;
    const ring = pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]
      ? pts.slice(0, -1)
      : pts;
    if (ring.length < 3) continue;
    const bb = polyBBox(ring);
    const approxArea = (bb.maxX - bb.minX) * (bb.maxY - bb.minY);
    if (approxArea > biggestWaterArea && approxArea < 600000) {
      biggestWaterArea = approxArea;
      const c = polyCentroid(ring);
      lakeCenter = { x: c.x, z: c.y };
    }
    const shape = new THREE.Shape(ring.map(([x, y]) => new THREE.Vector2(x, -y)));
    if (w.holes) {
      for (const hPoly of w.holes) {
        const hr = hPoly[0][0] === hPoly[hPoly.length - 1][0] && hPoly[0][1] === hPoly[hPoly.length - 1][1]
          ? hPoly.slice(0, -1)
          : hPoly;
        if (hr.length < 3) continue;
        shape.holes.push(new THREE.Path(hr.map(([x, y]) => new THREE.Vector2(x, -y))));
        // Build lush 3D island with concrete embankment
        const hc = hr.map(([x, y]) => new THREE.Vector2(x, -y));
        const hTris = THREE.ShapeUtils.triangulateShape(hc, []);
        for (const [i0, i1, i2] of hTris) {
          const a = hr[i0], b2 = hr[i1], c = hr[i2];
          islandBuilder.pushTri(a[0], 0.45, a[1], b2[0], 0.45, b2[1], c[0], 0.45, c[1], 0, 1, 0, 0.56, 0.72, 0.38);
        }
        for (let i = 0; i < hr.length; i++) {
          const [x1, z1] = hr[i];
          const [x2, z2] = hr[(i + 1) % hr.length];
          const dx = x2 - x1, dz = z2 - z1;
          const len = Math.hypot(dx, dz) || 1;
          islandBuilder.pushQuad(x1, 0.0, z1, x2, 0.0, z2, x2, 0.45, z2, x1, 0.45, z1, dz / len, 0, -dx / len, 0.62, 0.64, 0.62, 0.74, 0.75, 0.72);
        }
      }
    }
    const wGeo = new THREE.ShapeGeometry(shape);
    wGeo.rotateX(-Math.PI / 2);
    const wMesh = new THREE.Mesh(wGeo, waterMat);
    wMesh.position.y = 0.06;
    group.add(wMesh);
    if (w.name) {
      const c = polyCentroid(ring);
      landmarks.push({ name: w.name === 'Hố Đống Đa' ? 'Hồ Hoàng Cầu' : w.name, x: c.x, y: 2.0, z: c.y, priority: 100 });
    }
  }
  if (islandBuilder.pos.length > 0) {
    const islandMesh = new THREE.Mesh(
      islandBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    islandMesh.receiveShadow = true;
    group.add(islandMesh);
  }

  // 5) Batched 3D Buildings (1 single GPU mesh for ALL 3,000–11,000 buildings!)
  const bldBuilder = new GeomBuilder();
  const litBuilder = new GeomBuilder();
  const bldRanges = new Map<number, { start: number; count: number }>();
  const litRanges = new Map<number, { start: number; count: number }>();
  const seenNames = new Set<string>();
  let winPtr = 0, litPtr = 0, doorPtr = 0;
  let balPtr = 0, awnPtr = 0, signPtr = 0, boxPtr = 0;
  const parapetSet = new Set(details.parapets);
  const slopedSet = new Set(details.slopedRoofs);

  // Push one quad lying in a wall plane: (cx, yc, cz) is the quad centre,
  // (ux, uz) the along-wall unit vector, (nx, nz) the outward normal.
  // The winding matches the wall builder so the quad faces outward
  // (the building material is FrontSide — wrong winding = invisible).
  const pushWallQuad = (
    builder: GeomBuilder,
    cx: number, yc: number, cz: number,
    ux: number, uz: number, nx: number, nz: number,
    wSign: number, w: number, h: number, off: number,
    col: [number, number, number],
  ): void => {
    const hw = w / 2, hh = h / 2;
    const ax = cx - ux * hw + nx * off, az = cz - uz * hw + nz * off;
    const bx = cx + ux * hw + nx * off, bz = cz + uz * hw + nz * off;
    const yBot = yc - hh, yTop = yc + hh;
    if (wSign > 0) {
      builder.pushQuad(bx, yBot, bz, ax, yBot, az, ax, yTop, az, bx, yTop, bz, nx, 0, nz, col[0], col[1], col[2]);
    } else {
      builder.pushQuad(ax, yBot, az, bx, yBot, bz, bx, yTop, bz, ax, yTop, az, nx, 0, nz, col[0], col[1], col[2]);
    }
  };
  const LIT_COLORS = LIT_COLORS_3D;
  // Push a triangle / quad, flipping the winding so its geometric
  // normal faces the desired direction — used for sloped roofs,
  // awning slopes and slab tops, where the wall wSign convention
  // does not apply.
  const pushTriOriented = (
    builder: GeomBuilder,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    nx: number, ny: number, nz: number,
    col: [number, number, number],
  ): void => {
    const ux = bx - ax, uy = by - ay, uz = bz - az;
    const vx = cx - ax, vy = cy - ay, vz = cz - az;
    const cxn = uy * vz - uz * vy, cyn = uz * vx - ux * vz, czn = ux * vy - uy * vx;
    if (cxn * nx + cyn * ny + czn * nz >= 0) {
      builder.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, col[0], col[1], col[2]);
    } else {
      builder.pushTri(ax, ay, az, cx, cy, cz, bx, by, bz, nx, ny, nz, col[0], col[1], col[2]);
    }
  };
  const pushQuadOriented = (
    builder: GeomBuilder,
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    nx: number, ny: number, nz: number,
    col: [number, number, number],
  ): void => {
    pushTriOriented(builder, ax, ay, az, bx, by, bz, cx, cy, cz, nx, ny, nz, col);
    pushTriOriented(builder, ax, ay, az, cx, cy, cz, dx, dy, dz, nx, ny, nz, col);
  };
  /** Small roof box (tum / tank / HVAC): top + 4 sides, 10 tris. */
  const pushBox = (
    builder: GeomBuilder,
    cx: number, yBase: number, cz: number,
    w: number, d: number, h: number,
    col: [number, number, number],
  ): void => {
    const hw = w / 2, hd = d / 2, yT = yBase + h;
    const side: [number, number, number] = [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82];
    pushQuadOriented(builder, cx - hw, yT, cz - hd, cx + hw, yT, cz - hd, cx + hw, yT, cz + hd, cx - hw, yT, cz + hd, 0, 1, 0, col);
    pushQuadOriented(builder, cx + hw, yBase, cz - hd, cx + hw, yBase, cz + hd, cx + hw, yT, cz + hd, cx + hw, yT, cz - hd, 1, 0, 0, side);
    pushQuadOriented(builder, cx - hw, yBase, cz + hd, cx - hw, yBase, cz - hd, cx - hw, yT, cz - hd, cx - hw, yT, cz + hd, -1, 0, 0, side);
    pushQuadOriented(builder, cx - hw, yBase, cz + hd, cx + hw, yBase, cz + hd, cx + hw, yT, cz + hd, cx - hw, yT, cz + hd, 0, 0, 1, side);
    pushQuadOriented(builder, cx + hw, yBase, cz - hd, cx - hw, yBase, cz - hd, cx - hw, yT, cz - hd, cx + hw, yT, cz - hd, 0, 0, -1, side);
  };
  for (let bIdx = 0; bIdx < map.buildings.length; bIdx++) {
    const b = map.buildings[bIdx];
    const raw = b.poly;
    const ring = raw.length > 1 && raw[0][0] === raw[raw.length - 1][0] && raw[0][1] === raw[raw.length - 1][1]
      ? raw.slice(0, -1)
      : raw;
    if (ring.length < 3) continue;
    const startVert = bldBuilder.pos.length / 3;

    // Real 3D height! Cap extreme outliers at 55m so skyscrapers look majestic without clipping camera
    const h = Math.max(3.0, Math.min(55.0, b.h));
    const { wall, roof } = buildingColors3D(b, bIdx);

    // Compute winding for exact outward wall normals
    let signedArea = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      signedArea += x1 * z2 - x2 * z1;
    }
    const wSign = signedArea >= 0 ? 1 : -1;

    // Extrude walls with subtle vertical AO (darker near ground, crisp white near roof)
    const ao = 0.88;
    const hasParapet = parapetSet.has(bIdx);
    const parapetCol: [number, number, number] = [wall[0] * 0.72, wall[1] * 0.72, wall[2] * 0.72];
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i];
      const [x2, z2] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      if (len < 0.05) continue;
      const nx = (wSign * dz) / len;
      const nz = (-wSign * dx) / len;
      // CCW outward winding: (x2->x1) x (+Y) = (+dz, 0, -dx) matches outward normal for wSign > 0
      if (wSign > 0) {
        bldBuilder.pushQuad(
          x2, 0, z2, x1, 0, z1, x1, h, z1, x2, h, z2,
          nx, 0, nz,
          wall[0] * ao, wall[1] * ao, wall[2] * ao,
          wall[0], wall[1], wall[2],
        );
        if (hasParapet) {
          bldBuilder.pushQuad(
            x2, h, z2, x1, h, z1, x1, h + CITY_PARAPET_H, z1, x2, h + CITY_PARAPET_H, z2,
            nx, 0, nz,
            parapetCol[0], parapetCol[1], parapetCol[2],
          );
        }
      } else {
        bldBuilder.pushQuad(
          x1, 0, z1, x2, 0, z2, x2, h, z2, x1, h, z1,
          nx, 0, nz,
          wall[0] * ao, wall[1] * ao, wall[2] * ao,
          wall[0], wall[1], wall[2],
        );
        if (hasParapet) {
          bldBuilder.pushQuad(
            x1, h, z1, x2, h, z2, x2, h + CITY_PARAPET_H, z2, x1, h + CITY_PARAPET_H, z1,
            nx, 0, nz,
            parapetCol[0], parapetCol[1], parapetCol[2],
          );
        }
      }
    }

    // Windows (frame + dark glass) + static door recess, baked into the
    // building mesh so the interior cutaway hides them with the walls.
    // The recess is a dark opening the hinged door panel covers when
    // closed — from afar it reads as a visible front door.
    while (winPtr < details.windows.length && details.windows[winPtr].bIdx < bIdx) winPtr++;
    let wCount = 0;
    while (winPtr < details.windows.length && details.windows[winPtr].bIdx === bIdx) {
      const win = details.windows[winPtr++];
      const gv = 0.9 + hash01(bIdx * 101 + wCount++) * 0.2;
      // Frame quad only on the ground floor — upper rows read fine as
      // glass alone and this saves ~40% of window triangles.
      if (win.floor === 0) {
        pushWallQuad(bldBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w + CITY_WIN_FRAME, win.h + CITY_WIN_FRAME, 0.02, [0.32, 0.27, 0.22]);
      }
      pushWallQuad(bldBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w, win.h, 0.045, [0.16 * gv, 0.22 * gv, 0.28 * gv]);
    }
    while (doorPtr < details.doors.length && details.doors[doorPtr].bIdx < bIdx) doorPtr++;
    if (doorPtr < details.doors.length && details.doors[doorPtr].bIdx === bIdx) {
      const dq = details.doors[doorPtr++];
      pushWallQuad(bldBuilder, dq.x, dq.y, dq.z, dq.ux, dq.uz, dq.nx, dq.nz, wSign, dq.w, dq.h, 0.02, [0.20, 0.14, 0.09]);
    }
    // B1 — balcony (slab + front + railing), awning (sloped sheet +
    // valance) and shop sign — all baked into the building mesh so
    // the interior cutaway hides them with the walls.
    while (balPtr < details.balconies.length && details.balconies[balPtr].bIdx < bIdx) balPtr++;
    if (balPtr < details.balconies.length && details.balconies[balPtr].bIdx === bIdx) {
      const bc = details.balconies[balPtr++];
      const hw = bc.w / 2, hd = bc.depth / 2;
      const ocx = bc.x + bc.nx * hd, ocz = bc.z + bc.nz * hd;
      const slabCol: [number, number, number] = [wall[0] * 0.9, wall[1] * 0.9, wall[2] * 0.9];
      // Slab top (horizontal, y = bc.y).
      pushQuadOriented(bldBuilder,
        ocx - bc.ux * hw - bc.nx * hd, bc.y, ocz - bc.uz * hw - bc.nz * hd,
        ocx + bc.ux * hw - bc.nx * hd, bc.y, ocz + bc.uz * hw - bc.nz * hd,
        ocx + bc.ux * hw + bc.nx * hd, bc.y, ocz + bc.uz * hw + bc.nz * hd,
        ocx - bc.ux * hw + bc.nx * hd, bc.y, ocz - bc.uz * hw + bc.nz * hd,
        0, 1, 0, slabCol);
      // Slab front face + railing (dark metal) on the outer edge.
      pushWallQuad(bldBuilder, bc.x + bc.nx * bc.depth, bc.y - 0.06, bc.z + bc.nz * bc.depth, bc.ux, bc.uz, bc.nx, bc.nz, wSign, bc.w, 0.12, 0, slabCol);
      pushWallQuad(bldBuilder, bc.x + bc.nx * bc.depth, bc.y + 0.45, bc.z + bc.nz * bc.depth, bc.ux, bc.uz, bc.nx, bc.nz, wSign, bc.w, 0.9, 0, [0.22, 0.24, 0.27]);
      // Railing side faces.
      const railCol: [number, number, number] = [0.22, 0.24, 0.27];
      pushQuadOriented(bldBuilder,
        bc.x - bc.ux * hw, bc.y, bc.z - bc.uz * hw,
        bc.x - bc.ux * hw + bc.nx * bc.depth, bc.y, bc.z - bc.uz * hw + bc.nz * bc.depth,
        bc.x - bc.ux * hw + bc.nx * bc.depth, bc.y + 0.9, bc.z - bc.uz * hw + bc.nz * bc.depth,
        bc.x - bc.ux * hw, bc.y + 0.9, bc.z - bc.uz * hw,
        -bc.ux, 0, -bc.uz, railCol);
      pushQuadOriented(bldBuilder,
        bc.x + bc.ux * hw + bc.nx * bc.depth, bc.y, bc.z + bc.uz * hw + bc.nz * bc.depth,
        bc.x + bc.ux * hw, bc.y, bc.z + bc.uz * hw,
        bc.x + bc.ux * hw, bc.y + 0.9, bc.z + bc.uz * hw,
        bc.x + bc.ux * hw + bc.nx * bc.depth, bc.y + 0.9, bc.z + bc.uz * hw + bc.nz * bc.depth,
        bc.ux, 0, bc.uz, railCol);
    }
    while (awnPtr < details.awnings.length && details.awnings[awnPtr].bIdx < bIdx) awnPtr++;
    if (awnPtr < details.awnings.length && details.awnings[awnPtr].bIdx === bIdx) {
      const aw = details.awnings[awnPtr++];
      const hw = aw.w / 2, d = 0.9;
      const yIn = aw.y + 0.22, yOut = aw.y - 0.12;
      const nLen = Math.hypot(aw.nx * 0.35, 1, aw.nz * 0.35);
      const snx = (aw.nx * 0.35) / nLen, sny = 1 / nLen, snz = (aw.nz * 0.35) / nLen;
      // Sloped sheet: inner edge at the wall, outer edge lower + out.
      pushQuadOriented(bldBuilder,
        aw.x - aw.ux * hw, yIn, aw.z - aw.uz * hw,
        aw.x + aw.ux * hw, yIn, aw.z + aw.uz * hw,
        aw.x + aw.ux * hw + aw.nx * d, yOut, aw.z + aw.uz * hw + aw.nz * d,
        aw.x - aw.ux * hw + aw.nx * d, yOut, aw.z - aw.uz * hw + aw.nz * d,
        snx, sny, snz, aw.color);
      // Front valance (darker shade of the awning colour).
      pushWallQuad(bldBuilder, aw.x + aw.nx * d, yOut - 0.09, aw.z + aw.nz * d, aw.ux, aw.uz, aw.nx, aw.nz, wSign, aw.w, 0.18, 0, [aw.color[0] * 0.7, aw.color[1] * 0.7, aw.color[2] * 0.7]);
    }
    while (signPtr < details.signs.length && details.signs[signPtr].bIdx < bIdx) signPtr++;
    if (signPtr < details.signs.length && details.signs[signPtr].bIdx === bIdx) {
      const sg = details.signs[signPtr++];
      pushWallQuad(bldBuilder, sg.x, sg.y, sg.z, sg.ux, sg.uz, sg.nx, sg.nz, wSign, sg.w + 0.14, sg.h + 0.14, 0.02, [0.16, 0.14, 0.12]);
      pushWallQuad(bldBuilder, sg.x, sg.y, sg.z, sg.ux, sg.uz, sg.nx, sg.nz, wSign, sg.w, sg.h, 0.05, sg.color);
    }
    // Night-lit window glow (separate mesh — its material opacity follows
    // the day/night cycle; same cutaway ranges as the building mesh).
    const litStart = litBuilder.pos.length / 3;
    while (litPtr < details.litWindows.length && details.litWindows[litPtr].bIdx < bIdx) litPtr++;
    let lCount = 0;
    while (litPtr < details.litWindows.length && details.litWindows[litPtr].bIdx === bIdx) {
      const win = details.litWindows[litPtr++];
      const warm = LIT_COLORS[Math.floor(hash01(bIdx * 57 + lCount++) * LIT_COLORS.length)];
      pushWallQuad(litBuilder, win.x, win.y, win.z, win.ux, win.uz, win.nx, win.nz, wSign, win.w, win.h, 0.07, warm);
    }
    const litEnd = litBuilder.pos.length / 3;
    if (litEnd > litStart) litRanges.set(bIdx, { start: litStart, count: litEnd - litStart });

    // Triangulate roof (handles concave / L-shaped / U-shaped complexes perfectly)
    // — or a B1 gable roof on rectangular low houses.
    if (slopedSet.has(bIdx)) {
      const c = polyCentroid(ring);
      const e0x = ring[1][0] - ring[0][0], e0z = ring[1][1] - ring[0][1];
      const e1x = ring[2][0] - ring[1][0], e1z = ring[2][1] - ring[1][1];
      const l0 = Math.hypot(e0x, e0z), l1 = Math.hypot(e1x, e1z);
      let ux: number, uz: number;
      if (l0 >= l1) { ux = e0x / (l0 || 1); uz = e0z / (l0 || 1); }
      else { ux = e1x / (l1 || 1); uz = e1z / (l1 || 1); }
      const vx = -uz, vz = ux;
      let hu = 0, hv = 0;
      for (const [px, pz] of ring) {
        const du = (px - c.x) * ux + (pz - c.y) * uz;
        const dv = (px - c.x) * vx + (pz - c.y) * vz;
        hu = Math.max(hu, Math.abs(du));
        hv = Math.max(hv, Math.abs(dv));
      }
      const ridgeY = h + CITY_SLOPE_RISE;
      const P = (du: number, dv: number, y: number): [number, number, number] => [c.x + ux * du + vx * dv, y, c.y + uz * du + vz * dv];
      const slopeLen = Math.hypot(CITY_SLOPE_RISE, hv) || 1;
      const sUp = CITY_SLOPE_RISE / slopeLen, sOut = hv / slopeLen;
      // Two slopes (+v / -v sides), ridge along the longer axis.
      const pA = P(-hu, hv, h), pB = P(hu, hv, h), pC = P(hu, 0, ridgeY), pD = P(-hu, 0, ridgeY);
      pushQuadOriented(bldBuilder, pA[0], pA[1], pA[2], pB[0], pB[1], pB[2], pC[0], pC[1], pC[2], pD[0], pD[1], pD[2], vx * sUp, sOut, vz * sUp, roof);
      const qA = P(hu, -hv, h), qB = P(-hu, -hv, h), qC = P(-hu, 0, ridgeY), qD = P(hu, 0, ridgeY);
      pushQuadOriented(bldBuilder, qA[0], qA[1], qA[2], qB[0], qB[1], qB[2], qC[0], qC[1], qC[2], qD[0], qD[1], qD[2], -vx * sUp, sOut, -vz * sUp, roof);
      // Gable-end triangles (wall colour) at both ridge ends.
      const g1a = P(hu, -hv, h), g1b = P(hu, hv, h), g1c = P(hu, 0, ridgeY);
      pushTriOriented(bldBuilder, g1a[0], g1a[1], g1a[2], g1b[0], g1b[1], g1b[2], g1c[0], g1c[1], g1c[2], ux, 0, uz, wall);
      const g2a = P(-hu, hv, h), g2b = P(-hu, -hv, h), g2c = P(-hu, 0, ridgeY);
      pushTriOriented(bldBuilder, g2a[0], g2a[1], g2a[2], g2b[0], g2b[1], g2b[2], g2c[0], g2c[1], g2c[2], -ux, 0, -uz, wall);
    } else {
      const contour = ring.map(([x, y]) => new THREE.Vector2(x, -y));
      const tris = THREE.ShapeUtils.triangulateShape(contour, []);
      for (const [i0, i1, i2] of tris) {
        const p0 = ring[i0], p1 = ring[i1], p2 = ring[i2];
        // Ensure upward-facing winding (+Y)
        const ux = p1[0] - p0[0], uz = p1[1] - p0[1];
        const vx = p2[0] - p0[0], vz = p2[1] - p0[1];
        const crossY = uz * vx - ux * vz;
        if (crossY >= 0) {
          bldBuilder.pushTri(p0[0], h, p0[1], p1[0], h, p1[1], p2[0], h, p2[1], 0, 1, 0, roof[0], roof[1], roof[2]);
        } else {
          bldBuilder.pushTri(p0[0], h, p0[1], p2[0], h, p2[1], p1[0], h, p1[1], 0, 1, 0, roof[0], roof[1], roof[2]);
        }
      }
    }

    // B1 — roof boxes (tum cầu thang / bồn nước inox / HVAC).
    while (boxPtr < details.roofBoxes.length && details.roofBoxes[boxPtr].bIdx < bIdx) boxPtr++;
    while (boxPtr < details.roofBoxes.length && details.roofBoxes[boxPtr].bIdx === bIdx) {
      const rb = details.roofBoxes[boxPtr++];
      pushBox(bldBuilder, rb.x, rb.y, rb.z, rb.w, rb.d, rb.h, rb.color);
    }

    // Record vertex slice for instant O(1) 3D interior cutaway
    const endVert = bldBuilder.pos.length / 3;
    bldRanges.set(bIdx, { start: startVert, count: endVert - startVert });

    // Collect named landmark labels (PeakView Tower, Geleximco, CT2/CT3, Ga Thái Hà, Bệnh viện...)
    if (b.name && !seenNames.has(b.name)) {
      const bb = polyBBox(ring);
      const span = Math.max(bb.maxX - bb.minX, bb.maxY - bb.minY);
      if (span >= 14 || h >= 12 || b.cat !== 'house') {
        seenNames.add(b.name);
        const c = polyCentroid(ring);
        landmarks.push({ name: b.name, x: c.x, y: h + 3.0, z: c.y, priority: h + span * 0.4 });
      }
    }
  }

  const bldGeo = bldBuilder.toGeometry();
  const bldPosAttr = bldGeo.getAttribute('position') as THREE.BufferAttribute;
  const origPosArr = new Float32Array(bldPosAttr.array as Float32Array);
  const litGeo = litBuilder.toGeometry();
  const litPosAttr = litGeo.getAttribute('position') as THREE.BufferAttribute;
  const origLitArr = new Float32Array(litPosAttr.array as Float32Array);
  let activeCutaway: number | null = null;

  const collapseRange = (
    arr: Float32Array, orig: Float32Array,
    ranges: Map<number, { start: number; count: number }>,
    idx: number | null, restore: boolean,
  ): void => {
    if (idx === null) return;
    const r = ranges.get(idx);
    if (!r) return;
    const s = r.start * 3;
    const e = (r.start + r.count) * 3;
    if (restore) {
      for (let i = s; i < e; i++) arr[i] = orig[i];
    } else {
      for (let i = s; i < e; i += 3) arr[i + 1] = -2.0;
    }
  };

  const setCutawayBuilding = (bIdx: number | null): void => {
    if (bIdx === activeCutaway) return;
    const arr = bldPosAttr.array as Float32Array;
    const litArr = litPosAttr.array as Float32Array;
    if (activeCutaway !== null) {
      collapseRange(arr, origPosArr, bldRanges, activeCutaway, true);
      collapseRange(litArr, origLitArr, litRanges, activeCutaway, true);
    }
    activeCutaway = bIdx;
    if (activeCutaway !== null) {
      // Collapse exterior vertices slightly below ground so interior cutaway is 100% unobstructed
      collapseRange(arr, origPosArr, bldRanges, activeCutaway, false);
      collapseRange(litArr, origLitArr, litRanges, activeCutaway, false);
    }
    bldPosAttr.needsUpdate = true;
    litPosAttr.needsUpdate = true;
  };

  const stuccoTex = makeStuccoTexture();
  const bldMesh = new THREE.Mesh(
    bldGeo,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      // B1 stucco/bê-tông: procedural canvas texture (null in node —
      // document guard inside makeStuccoTexture).
      ...(stuccoTex ? { map: stuccoTex } : {}),
    }),
  );
  bldMesh.castShadow = true;
  bldMesh.receiveShadow = true;
  group.add(bldMesh);
  totalTris += bldBuilder.pos.length / 9;

  // Night-lit windows: unlit warm quads, opacity driven by the day/night
  // cycle (hidden in daylight). Shares the building cutaway ranges.
  const litMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const litMesh = new THREE.Mesh(litGeo, litMat);
  litMesh.visible = false;
  group.add(litMesh);
  totalTris += litBuilder.pos.length / 9;

  const setNightFactor = (f: number): void => {
    const v = Math.max(0, Math.min(1, f));
    litMat.opacity = v * 0.95;
    litMesh.visible = v > 0.02;
  };

  // 6) 3D Elevated Metro Viaducts (Cát Linh – Hà Đông!) + Surface Railways
  const railBuilder = new GeomBuilder();
  const pierPositions: [number, number][] = [];
  for (const rw of map.railways ?? []) {
    const elev = Boolean(rw.elevated);
    const yBot = elev ? 5.6 : 0.12;
    const yTop = elev ? 6.6 : 0.22;
    const halfW = elev ? 2.4 : 1.5;
    let distAcc = 0;
    for (let i = 0; i < rw.pts.length - 1; i++) {
      const [ax, az] = rw.pts[i];
      const [bx, bz] = rw.pts[i + 1];
      const dx = bx - ax, dz = bz - az;
      const len = Math.hypot(dx, dz);
      if (len < 0.2) continue;
      const nx = -dz / len, nz = dx / len;
      const lx1 = ax + nx * halfW, lz1 = az + nz * halfW;
      const rx1 = ax - nx * halfW, rz1 = az - nz * halfW;
      const lx2 = bx + nx * halfW, lz2 = bz + nz * halfW;
      const rx2 = bx - nx * halfW, rz2 = bz - nz * halfW;

      const cTop = elev ? 0.78 : 0.42;
      const cSide = elev ? 0.64 : 0.34;
      // Deck top
      railBuilder.pushQuad(lx1, yTop, lz1, lx2, yTop, lz2, rx2, yTop, rz2, rx1, yTop, rz1, 0, 1, 0, cTop, cTop + 0.01, cTop + 0.02);
      if (elev) {
        // Viaduct side walls
        railBuilder.pushQuad(lx1, yBot, lz1, lx2, yBot, lz2, lx2, yTop + 0.6, lz2, lx1, yTop + 0.6, lz1, nx, 0, nz, cSide, cSide, cSide + 0.02);
        railBuilder.pushQuad(rx2, yBot, rz2, rx1, yBot, rz1, rx1, yTop + 0.6, rz1, rx2, yTop + 0.6, rz2, -nx, 0, -nz, cSide, cSide, cSide + 0.02);
        // Support piers every 26m
        distAcc += len;
        if (distAcc >= 26) {
          distAcc = 0;
          pierPositions.push([(ax + bx) * 0.5, (az + bz) * 0.5]);
        }
      }
      // Twin dark steel rails on top
      for (const off of [-0.72, 0.72]) {
        addLineQuad(
          railBuilder,
          ax + nx * off, az + nz * off,
          bx + nx * off, bz + nz * off,
          0.12, yTop + 0.06, 0.26, 0.28, 0.32,
        );
      }
    }
  }
  if (railBuilder.pos.length > 0) {
    const railMesh = new THREE.Mesh(
      railBuilder.toGeometry(),
      new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    );
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    group.add(railMesh);
    totalTris += railBuilder.pos.length / 9;
  }
  if (pierPositions.length > 0) {
    const pierGeo = new THREE.BoxGeometry(1.6, 5.8, 1.6);
    const pierMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a2 });
    const piers = new THREE.InstancedMesh(pierGeo, pierMat, pierPositions.length);
    piers.castShadow = true;
    const dummy = new THREE.Object3D();
    pierPositions.forEach(([px, pz], i) => {
      dummy.position.set(px, 2.9, pz);
      dummy.updateMatrix();
      piers.setMatrixAt(i, dummy.matrix);
    });
    group.add(piers);
  }

  // 7) Instanced 3D Trees: park/grass clusters + deterministic street
  // scatter (planCityDetails — same rules as the 2D scatterTrees, so
  // trees spread along streets instead of hiding only inside parks).
  // 2 draw calls total; canopy colour varies per instance.
  const treeSpots = details.trees;
  if (treeSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 5);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b513c });
    const canopyGeo = new THREE.DodecahedronGeometry(2.1, 0);
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeSpots.length);
    canopies.castShadow = true;
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    treeSpots.forEach((t, i) => {
      const sc = t.scale;
      dummy.position.set(t.x, 1.3 * sc, t.z);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(t.x, 3.6 * sc, t.z);
      dummy.scale.set(sc, sc * 0.85, sc);
      dummy.updateMatrix();
      canopies.setMatrixAt(i, dummy.matrix);
      canopies.setColorAt(i, tmpColor.setHex(t.color));
    });
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    group.add(trunks, canopies);
  }

  // Sort landmarks by prominence
  landmarks.sort((a, b) => b.priority - a.priority);

  // 8) Biển tên đường Hà Nội (loop8-streetsigns): cột đỏ-trắng ở nút
  // giao 2 đường có tên, biển xanh chữ trắng render bằng canvas
  // texture (1 texture / tên đường). Chỉ trang trí — không va chạm,
  // không tương tác; rebuild lại mỗi lần loadZone từ dữ liệu map.
  const streetSignsBuilt = buildStreetSigns(map);
  group.add(streetSignsBuilt.group);

  return {
    group,
    waterUniforms,
    landmarks: landmarks.slice(0, 28),
    lakeCenter,
    stats: {
      buildings: map.buildings.length,
      triangles: Math.round(totalTris),
      drawCallsEst: group.children.length,
    },
    setCutawayBuilding,
    setNightFactor,
    streetSigns: streetSignsBuilt.signs,
    disposeStreetSigns: streetSignsBuilt.dispose,
  };
}
