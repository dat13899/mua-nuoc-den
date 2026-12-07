// GĐ44 — 60 FPS Chunked Terrain Renderer (Project Zomboid Quality).
// Bakes 512x512 world-aligned CanvasTextures lazily around the camera (max 2/frame, LRU cache),
// filling real OSM sidewalks, alleys, lakes & asphalt roads with FLAT old colors (pre-GĐ44)
// so ZERO untextured terrain polygons remain while reducing per-frame CPU draw work.
// fix-nograss (2026-12-07): grass is FLAT color again — the grass texture was removed
// (tiled grid was too visible); base ground is COVER_BASE_GRASS #6a8f4f, parks are flat #3a6030.
// fix-notextures (2026-12-07): ALL remaining painted textures removed — ground + buildings
// are flat old colors again (only the pattern layer is gone; chunk system + glazes kept).

import Phaser from 'phaser';
import type { GameMap } from './mapData';
import type { WorldCover, DrawnCoverType } from './worldcover';
import { roadJointRadii } from './render';
import type { HanoiMapDetailCache } from './mapDetails';
import { polyBBox, screenToWorld, worldToScreen } from './iso';
import { roadCurbStyle } from './zomboidTextures';

export const TERRAIN_CHUNK_PX = 512;
export const MAX_TERRAIN_CHUNKS = 24;
export const MAX_CHUNK_BAKES_PER_FRAME = 6;

// fix-notextures (2026-12-07): ALL painted material textures removed — the loader is
// empty on purpose (MapScene preloads Object.values(...) so nothing loads anymore).
// Typed as an empty record so Object.values(...) still type-checks (no unknown[]).
export const ZOMBOID_MAT_TEXTURES: Record<string, { key: string; path: string }> = {};

interface ChunkEntry {
  key: string;
  cx: number;
  cy: number;
  texKey: string;
  img: Phaser.GameObjects.Image;
  lastUsedFrame: number;
}

export interface TerrainBakeSource {
  map: GameMap;
  worldCover: WorldCover | null;
  mapDetails: HanoiMapDetailCache | null;
  roadGrid: Map<string, { road: number; seg: number }[]>;
  cellSize: number;
}

/** Pure chunk coordinate helper (exported for automated testing). */
export function visibleChunkCoords(
  left: number,
  top: number,
  right: number,
  bottom: number,
  chunkPx = TERRAIN_CHUNK_PX,
): { cx: number; cy: number }[] {
  const cMinX = Math.floor(left / chunkPx);
  const cMaxX = Math.floor(right / chunkPx);
  const cMinY = Math.floor(top / chunkPx);
  const cMaxY = Math.floor(bottom / chunkPx);
  const out: { cx: number; cy: number }[] = [];
  for (let cy = cMinY; cy <= cMaxY; cy++) {
    for (let cx = cMinX; cx <= cMaxX; cx++) {
      out.push({ cx, cy });
    }
  }
  return out;
}

export class TerrainChunkManager {
  private chunks = new Map<string, ChunkEntry>();
  private frameSeq = 0;
  private instanceId = Math.floor(Math.random() * 1e6);

  constructor(private readonly scene: Phaser.Scene) {}

  isReady(): boolean {
    // fix-notextures: no textures to wait for — chunks bake flat colors, always ready.
    return true;
  }

  /**
   * Ensures all screen-space 512x512 chunks covering `view` are visible (baking at most 2/frame).
   * Returns true if ALL visible chunks are baked and displayed (so caller can skip flat terrain pass).
   */
  update(view: Phaser.Geom.Rectangle, src: TerrainBakeSource): boolean {
    if (!this.isReady()) return false;
    this.frameSeq++;
    const needed = visibleChunkCoords(view.left - 64, view.top - 64, view.right + 64, view.bottom + 64);
    const neededSet = new Set<string>();
    let bakedThisFrame = 0;
    let allReady = true;

    for (const { cx, cy } of needed) {
      const k = `${cx},${cy}`;
      neededSet.add(k);
      const existing = this.chunks.get(k);
      if (existing) {
        existing.lastUsedFrame = this.frameSeq;
        existing.img.setVisible(true);
      } else if (bakedThisFrame < MAX_CHUNK_BAKES_PER_FRAME) {
        this.bakeChunk(cx, cy, src);
        bakedThisFrame++;
      } else {
        allReady = false;
      }
    }

    for (const [k, entry] of this.chunks) {
      if (!neededSet.has(k)) entry.img.setVisible(false);
    }

    // Evict oldest LRU chunks beyond cap
    if (this.chunks.size > MAX_TERRAIN_CHUNKS) {
      const sorted = [...this.chunks.values()].sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
      while (this.chunks.size > MAX_TERRAIN_CHUNKS && sorted.length > 0) {
        const victim = sorted.shift()!;
        if (neededSet.has(victim.key)) continue;
        victim.img.destroy();
        if (this.scene.textures.exists(victim.texKey)) this.scene.textures.remove(victim.texKey);
        this.chunks.delete(victim.key);
      }
    }
    return allReady;
  }

  private bakeChunk(cx: number, cy: number, src: TerrainBakeSource): void {
    const ox = cx * TERRAIN_CHUNK_PX;
    const oy = cy * TERRAIN_CHUNK_PX;
    const texKey = `tchunk_${this.instanceId}_${cx}_${cy}`;
    if (this.scene.textures.exists(texKey)) this.scene.textures.remove(texKey);
    const ct = this.scene.textures.createCanvas(texKey, TERRAIN_CHUNK_PX, TERRAIN_CHUNK_PX);
    if (!ct) return;
    const ctx = ct.getContext();

    // World bounding box overlapping this 512x512 isometric screen chunk (with padding for road widths)
    const pad = 48;
    const w1 = screenToWorld(ox - pad, oy - pad);
    const w2 = screenToWorld(ox + TERRAIN_CHUNK_PX + pad, oy - pad);
    const w3 = screenToWorld(ox - pad, oy + TERRAIN_CHUNK_PX + pad);
    const w4 = screenToWorld(ox + TERRAIN_CHUNK_PX + pad, oy + TERRAIN_CHUNK_PX + pad);
    const wMinX = Math.min(w1.x, w2.x, w3.x, w4.x);
    const wMaxX = Math.max(w1.x, w2.x, w3.x, w4.x);
    const wMinY = Math.min(w1.y, w2.y, w3.y, w4.y);
    const wMaxY = Math.max(w1.y, w2.y, w3.y, w4.y);

    const traceWorldPoly = (poly: [number, number][]): void => {
      ctx.beginPath();
      for (let i = 0; i < poly.length; i++) {
        const sp = worldToScreen(poly[i][0], poly[i][1], 0);
        if (i === 0) ctx.moveTo(sp.x - ox, sp.y - oy);
        else ctx.lineTo(sp.x - ox, sp.y - oy);
      }
      ctx.closePath();
    };

    // 1) Base ground: flat old grass color COVER_BASE_GRASS #6a8f4f (fix-nograss —
    // the grass texture was removed; world-aligned so chunks have ZERO seams)
    ctx.save();
    ctx.translate(-ox, -oy);
    ctx.fillStyle = '#6a8f4f';
    ctx.fillRect(ox, oy, TERRAIN_CHUNK_PX, TERRAIN_CHUNK_PX);
    ctx.restore();

    // 1b) Real OSM landuse polygons UNDER worldCover so yards, sidewalks & alleys always stay visible on top
    if (src.map.landuse && src.map.landuse.length > 0) {
      const luColor: Record<string, string> = {
        park: '#466e3a',
        grass: '#587e44',
        pitch: '#48763c',
        parking: '#6e6c66',
        cemetery: '#546648',
        plaza: '#a49d8c',
        construction: '#847054',
      };
      for (const lu of src.map.landuse) {
        const bb = polyBBox(lu.poly);
        if (bb.maxX < wMinX || bb.minX > wMaxX || bb.maxY < wMinY || bb.minY > wMaxY) continue;
        traceWorldPoly(lu.poly);
        ctx.fillStyle = luColor[lu.kind] ?? '#587e44';
        ctx.fill();
        if (lu.kind === 'pitch') {
          // F4map-style football pitch markings: crisp white border, halfway line & center circle
          ctx.strokeStyle = 'rgba(232,238,224,0.68)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          if (lu.poly.length >= 4) {
            const p0 = lu.poly[0], p1 = lu.poly[1], p2 = lu.poly[2], p3 = lu.poly[3];
            const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
            const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
            const mA = d01 >= d12
              ? [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5]
              : [(p1[0] + p2[0]) * 0.5, (p1[1] + p2[1]) * 0.5];
            const mB = d01 >= d12
              ? [(p2[0] + p3[0]) * 0.5, (p2[1] + p3[1]) * 0.5]
              : [(p3[0] + p0[0]) * 0.5, (p3[1] + p0[1]) * 0.5];
            const sA = worldToScreen(mA[0], mA[1], 0);
            const sB = worldToScreen(mB[0], mB[1], 0);
            ctx.beginPath();
            ctx.moveTo(sA.x - ox, sA.y - oy);
            ctx.lineTo(sB.x - ox, sB.y - oy);
            ctx.stroke();
            const mc = worldToScreen((mA[0] + mB[0]) * 0.5, (mA[1] + mB[1]) * 0.5, 0);
            const rM = Math.min(d01, d12) * 0.16;
            const { rx, ry } = roadJointRadii(rM * 2);
            ctx.beginPath();
            ctx.ellipse(mc.x - ox, mc.y - oy, rx, ry, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else if (lu.kind === 'parking' || lu.kind === 'plaza') {
          ctx.strokeStyle = 'rgba(54,54,50,0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }

    // 2) WorldCover: sidewalks, alleys, courtyards, parks, markets, construction sites
    // fix-notextures: FLAT old colors — literals match COVER_COLORS in worldcover.ts
    // (sidewalk 0x9a9484, alley 0x7a7568, yard 0x9a6a48, park 0x3a6030, market 0xb59a68,
    // site 0x7a6a4e). No patterns, no dark tint glazes — the flat color IS the cover color.
    if (src.worldCover) {
      const flatByKind: Record<DrawnCoverType, string> = {
        sidewalk: '#9a9484',
        alley: '#7a7568',
        yard: '#9a6a48',
        park: '#3a6030',
        market: '#b59a68',
        site: '#7a6a4e',
      };
      for (const z of src.worldCover.zones) {
        if (z.bb.maxX < wMinX || z.bb.minX > wMaxX || z.bb.maxY < wMinY || z.bb.minY > wMaxY) continue;
        if (z.kind === 'poly') {
          traceWorldPoly(z.poly);
        } else {
          const p = worldToScreen(z.x, z.y, 0);
          const { rx, ry } = roadJointRadii(z.r);
          ctx.beginPath();
          ctx.ellipse(p.x - ox, p.y - oy, rx, ry, 0, 0, Math.PI * 2);
        }
        ctx.fillStyle = flatByKind[z.type];
        ctx.fill();
      }
    }

    // 3) Water (lakes & river) with inner island holes (Hồ Hoàng Cầu island, Đảo Ngọc) + subtle wave ripples
    const waters = src.mapDetails ? src.mapDetails.clippedWater : src.map.water;
    for (const w of waters) {
      const bb = polyBBox(w.poly);
      if (bb.maxX < wMinX || bb.minX > wMaxX || bb.maxY < wMinY || bb.minY > wMaxY) continue;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < w.poly.length; i++) {
        const sp = worldToScreen(w.poly[i][0], w.poly[i][1], 0);
        if (i === 0) ctx.moveTo(sp.x - ox, sp.y - oy);
        else ctx.lineTo(sp.x - ox, sp.y - oy);
      }
      ctx.closePath();
      if (w.holes) {
        for (const hole of w.holes) {
          for (let i = 0; i < hole.length; i++) {
            const sp = worldToScreen(hole[i][0], hole[i][1], 0);
            if (i === 0) ctx.moveTo(sp.x - ox, sp.y - oy);
            else ctx.lineTo(sp.x - ox, sp.y - oy);
          }
          ctx.closePath();
        }
      }
      ctx.fillStyle = '#367494';
      ctx.fill('evenodd');
      // Subtle F4map-style water wave ripples clipped inside the lake
      ctx.clip('evenodd');
      ctx.strokeStyle = 'rgba(190,224,238,0.16)';
      ctx.lineWidth = 1;
      for (let wy = 8; wy < TERRAIN_CHUNK_PX; wy += 16) {
        const shift = ((wy * 7) % 24);
        for (let wx = shift; wx < TERRAIN_CHUNK_PX; wx += 36) {
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + 16, wy + 2);
          ctx.stroke();
        }
      }
      ctx.restore();

      // Soft dark shoreline inner depth + stone curb rim
      traceWorldPoly(w.poly);
      ctx.strokeStyle = 'rgba(14,28,34,0.48)';
      ctx.lineWidth = 4.5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(120,126,118,0.86)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Render grassy islands inside water holes (e.g. Hồ Hoàng Cầu round island)
      if (w.holes) {
        for (const hole of w.holes) {
          traceWorldPoly(hole);
          ctx.fillStyle = '#689248';
          ctx.fill();
          ctx.strokeStyle = 'rgba(124,130,120,0.9)';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      }
    }

    // 4) Roads with flat old colors + concrete curbs + lane markings
    const segs = new Set<string>();
    const rx0 = Math.floor(wMinX / src.cellSize);
    const rx1 = Math.floor(wMaxX / src.cellSize);
    const ry0 = Math.floor(wMinY / src.cellSize);
    const ry1 = Math.floor(wMaxY / src.cellSize);
    for (let gx = rx0; gx <= rx1; gx++) {
      for (let gy = ry0; gy <= ry1; gy++) {
        const list = src.roadGrid.get(`${gx},${gy}`);
        if (!list) continue;
        for (const s of list) segs.add(`${s.road}:${s.seg}`);
      }
    }

    const traceRoadQuad = (ax: number, ay: number, bx: number, by: number, halfW: number): boolean => {
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy);
      if (len < 0.01) return false;
      const nx = (-dy / len) * halfW;
      const ny = (dx / len) * halfW;
      const p1 = worldToScreen(ax + nx, ay + ny, 0);
      const p2 = worldToScreen(bx + nx, by + ny, 0);
      const p3 = worldToScreen(bx - nx, by - ny, 0);
      const p4 = worldToScreen(ax - nx, ay - ny, 0);
      ctx.beginPath();
      ctx.moveTo(p1.x - ox, p1.y - oy);
      ctx.lineTo(p2.x - ox, p2.y - oy);
      ctx.lineTo(p3.x - ox, p3.y - oy);
      ctx.lineTo(p4.x - ox, p4.y - oy);
      ctx.closePath();
      return true;
    };

    // Pass 4a: Outer soft grime shoulder + concrete curbs
    // fix-notextures: curb is FLAT per-type curbColor from roadCurbStyle (zomboidTextures.ts)
    // — no sidewalk pattern, no light glaze on top (the glaze only tinted the pattern).
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = src.map.roads[ri];
      const curb = roadCurbStyle(r.type);
      if (!curb.hasCurb) continue;
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      if (traceRoadQuad(ax, ay, bx, by, r.w * 0.5 + curb.curbWidthM + 0.35)) {
        ctx.fillStyle = 'rgba(20,24,18,0.22)';
        ctx.fill();
      }
      if (traceRoadQuad(ax, ay, bx, by, r.w * 0.5 + curb.curbWidthM)) {
        ctx.fillStyle = '#' + curb.curbColor.toString(16).padStart(6, '0');
        ctx.fill();
      }
    }

    // Pass 4b: Flat old road colors + rounded joints
    // fix-notextures: FLAT colors — same values as MapScene roadColor() (the pre-GĐ44
    // flat renderer): construction dirt #7a6850, steps #848278, footway/path/cycleway
    // #8a8578, service #44443e, asphalt #3a3a3e. No patterns, no dark dirt/asphalt
    // glazes — those only darkened the textures.
    const roadFlat = (t: string): string =>
      t === 'construction'
        ? '#7a6850'
        : t === 'steps'
          ? '#848278'
          : t === 'footway' || t === 'path' || t === 'cycleway'
            ? '#8a8578'
            : t === 'service'
              ? '#44443e'
              : '#3a3a3e';
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = src.map.roads[ri];
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      const flat = roadFlat(r.type);
      if (traceRoadQuad(ax, ay, bx, by, r.w * 0.5)) {
        ctx.fillStyle = flat;
        ctx.fill();
      }
      // Cap vertex joints smoothly with flat ellipse so corners never show gaps
      for (const [jx, jy] of [r.pts[si], r.pts[si + 1]] as [number, number][]) {
        const sp = worldToScreen(jx, jy, 0);
        const { rx, ry } = roadJointRadii(r.w);
        ctx.beginPath();
        ctx.ellipse(sp.x - ox, sp.y - oy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = flat;
        ctx.fill();
      }
    }

    // Pass 4c: Worn Zomboid dashed yellow centre lines on major roads
    ctx.strokeStyle = 'rgba(202,184,96,0.68)';
    ctx.lineWidth = 1.5;
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = src.map.roads[ri];
      if (r.type !== 'primary' && r.type !== 'secondary' && r.type !== 'tertiary') continue;
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      const s1 = worldToScreen(ax + (bx - ax) * 0.22, ay + (by - ay) * 0.22, 0);
      const s2 = worldToScreen(ax + (bx - ax) * 0.78, ay + (by - ay) * 0.78, 0);
      ctx.beginPath();
      ctx.moveTo(s1.x - ox, s1.y - oy);
      ctx.lineTo(s2.x - ox, s2.y - oy);
      ctx.stroke();
    }

    // Pass 4d: Real OSM railways (surface rail + elevated Metro viaducts like Cat Linh - Ha Dong)
    if (src.map.railways && src.map.railways.length > 0) {
      for (const rw of src.map.railways) {
        const pts = rw.pts;
        const elev = Boolean(rw.elevated);
        for (let i = 0; i < pts.length - 1; i++) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[i + 1];
          if (Math.max(ax, bx) < wMinX - 8 || Math.min(ax, bx) > wMaxX + 8 ||
              Math.max(ay, by) < wMinY - 8 || Math.min(ay, by) > wMaxY + 8) continue;
          const dx = bx - ax;
          const dy = by - ay;
          const len = Math.hypot(dx, dy);
          if (len < 0.2) continue;
          const nx = -dy / len;
          const ny = dx / len;
          if (elev) {
            // Ground drop shadow under elevated metro viaduct
            if (traceRoadQuad(ax + 4.5, ay + 4.5, bx + 4.5, by + 4.5, 2.3)) {
              ctx.fillStyle = 'rgba(12,16,20,0.28)';
              ctx.fill();
            }
            // Elevated concrete viaduct deck (offset up by z = 6m)
            const halfW = 2.2;
            const zM = 5.5;
            const p1 = worldToScreen(ax + nx * halfW, ay + ny * halfW, zM);
            const p2 = worldToScreen(bx + nx * halfW, by + ny * halfW, zM);
            const p3 = worldToScreen(bx - nx * halfW, by - ny * halfW, zM);
            const p4 = worldToScreen(ax - nx * halfW, ay - ny * halfW, zM);
            ctx.beginPath();
            ctx.moveTo(p1.x - ox, p1.y - oy);
            ctx.lineTo(p2.x - ox, p2.y - oy);
            ctx.lineTo(p3.x - ox, p3.y - oy);
            ctx.lineTo(p4.x - ox, p4.y - oy);
            ctx.closePath();
            ctx.fillStyle = '#aeb2b0';
            ctx.fill();
            // Parapet edges
            ctx.strokeStyle = '#686e70';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(p1.x - ox, p1.y - oy);
            ctx.lineTo(p2.x - ox, p2.y - oy);
            ctx.moveTo(p4.x - ox, p4.y - oy);
            ctx.lineTo(p3.x - ox, p3.y - oy);
            ctx.stroke();
            // Twin metro rails on viaduct
            ctx.strokeStyle = '#4a4e52';
            ctx.lineWidth = 1.2;
            for (const off of [-0.7, 0.7]) {
              const r1 = worldToScreen(ax + nx * off, ay + ny * off, zM);
              const r2 = worldToScreen(bx + nx * off, by + ny * off, zM);
              ctx.beginPath();
              ctx.moveTo(r1.x - ox, r1.y - oy);
              ctx.lineTo(r2.x - ox, r2.y - oy);
              ctx.stroke();
            }
            continue;
          }
          // Surface rail: gravel ballast bed + wooden sleepers + twin steel rails
          if (traceRoadQuad(ax, ay, bx, by, 1.8)) {
            ctx.fillStyle = '#5c554b';
            ctx.fill();
          }
          const steps = Math.max(1, Math.floor(len / 1.1));
          ctx.strokeStyle = '#3c3024';
          ctx.lineWidth = 2;
          for (let s = 0; s <= steps; s++) {
            const t = s / steps;
            const mx = ax + dx * t;
            const my = ay + dy * t;
            const p1 = worldToScreen(mx + nx * 1.15, my + ny * 1.15, 0);
            const p2 = worldToScreen(mx - nx * 1.15, my - ny * 1.15, 0);
            ctx.beginPath();
            ctx.moveTo(p1.x - ox, p1.y - oy);
            ctx.lineTo(p2.x - ox, p2.y - oy);
            ctx.stroke();
          }
          ctx.strokeStyle = '#9a9c9e';
          ctx.lineWidth = 1.4;
          for (const off of [-0.62, 0.62]) {
            const p1 = worldToScreen(ax + nx * off, ay + ny * off, 0);
            const p2 = worldToScreen(bx + nx * off, by + ny * off, 0);
            ctx.beginPath();
            ctx.moveTo(p1.x - ox, p1.y - oy);
            ctx.lineTo(p2.x - ox, p2.y - oy);
            ctx.stroke();
          }
        }
      }
    }

    // Pass 4d: Crosswalks baked directly onto flat road asphalt
    if (src.mapDetails) {
      ctx.strokeStyle = 'rgba(218,214,198,0.58)';
      ctx.lineWidth = 2;
      for (const cw of src.mapDetails.crosswalks) {
        if (cw.x < wMinX - 8 || cw.x > wMaxX + 8 || cw.y < wMinY - 8 || cw.y > wMaxY + 8) continue;
        const dx = Math.cos(cw.angle);
        const dy = Math.sin(cw.angle);
        const nx = -dy;
        const ny = dx;
        for (let s = -2; s <= 2; s++) {
          const px = cw.x + nx * (s * (cw.w * 0.18));
          const py = cw.y + ny * (s * (cw.w * 0.18));
          const p1 = worldToScreen(px - dx * 1.3, py - dy * 1.3, 0);
          const p2 = worldToScreen(px + dx * 1.3, py + dy * 1.3, 0);
          ctx.beginPath();
          ctx.moveTo(p1.x - ox, p1.y - oy);
          ctx.lineTo(p2.x - ox, p2.y - oy);
          ctx.stroke();
        }
      }
    }

    ct.refresh();
    const img = this.scene.add
      .image(ox, oy, texKey)
      .setOrigin(0, 0)
      .setDepth(-2)
      .setVisible(true);

    this.chunks.set(`${cx},${cy}`, {
      key: `${cx},${cy}`,
      cx,
      cy,
      texKey,
      img,
      lastUsedFrame: this.frameSeq,
    });
  }

  destroy(): void {
    for (const entry of this.chunks.values()) {
      entry.img.destroy();
      if (this.scene.textures.exists(entry.texKey)) this.scene.textures.remove(entry.texKey);
    }
    this.chunks.clear();
  }
}
