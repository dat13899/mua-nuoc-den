// GĐ44 — 60 FPS Chunked Textured Terrain Renderer (Project Zomboid Quality).
// Bakes 512x512 world-aligned CanvasTextures lazily around the camera (max 2/frame, LRU cache),
// filling real OSM sidewalks, alleys, lakes & asphalt roads with real painted PNG textures
// via Canvas2D patterns so ZERO flat untextured terrain polygons remain while reducing per-frame CPU draw work.
// fix-nograss (2026-12-07): grass is FLAT color again — tex-grass.png removed (tiled grid was too visible);
// base ground is COVER_BASE_GRASS #6a8f4f, parks are flat #3a6030.

import Phaser from 'phaser';
import type { GameMap } from './mapData';
import type { WorldCover, DrawnCoverType } from './worldcover';
import { roadJointRadii } from './render';
import type { HanoiMapDetailCache } from './mapDetails';
import { polyBBox, screenToWorld, worldToScreen } from './iso';
import { roadCurbStyle } from './zomboidTextures';

export const TERRAIN_CHUNK_PX = 512;
export const MAX_TERRAIN_CHUNKS = 24;
export const MAX_CHUNK_BAKES_PER_FRAME = 2;

export const ZOMBOID_MAT_TEXTURES = {
  // fix-nograss: no grass entry — tex-grass.png deleted, ground is flat color again.
  asphalt: { key: 'zmat_asphalt', path: 'assets/textures/tex-asphalt.png' },
  sidewalk: { key: 'zmat_sidewalk', path: 'assets/textures/tex-sidewalk.png' },
  water: { key: 'zmat_water', path: 'assets/textures/tex-water.png' },
  roofTile: { key: 'zmat_roof_tile', path: 'assets/textures/tex-roof-tile.png' },
  roofConcrete: { key: 'zmat_roof_concrete', path: 'assets/textures/tex-roof-concrete.png' },
  wallPlaster: { key: 'zmat_wall_plaster', path: 'assets/textures/tex-wall-plaster.png' },
  floorBong: { key: 'zmat_floor_bong', path: 'assets/textures/tex-floor-bong.png' },
} as const;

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
  private patternsReady = false;
  private frameSeq = 0;
  private instanceId = Math.floor(Math.random() * 1e6);

  constructor(private readonly scene: Phaser.Scene) {}

  isReady(): boolean {
    if (this.patternsReady) return true;
    const keys: (keyof typeof ZOMBOID_MAT_TEXTURES)[] = ['asphalt', 'sidewalk', 'water'];
    for (const k of keys) {
      const tk = ZOMBOID_MAT_TEXTURES[k].key;
      if (!this.scene.textures.exists(tk)) return false;
      const src = this.scene.textures.get(tk).getSourceImage() as CanvasImageSource | null;
      if (!src) return false;
    }
    this.patternsReady = true;
    return true;
  }

  private getPattern(
    ctx: CanvasRenderingContext2D,
    name: keyof typeof ZOMBOID_MAT_TEXTURES,
    scale = 0.55,
  ): CanvasPattern | null {
    const tk = ZOMBOID_MAT_TEXTURES[name].key;
    if (!this.scene.textures.exists(tk)) return null;
    const src = this.scene.textures.get(tk).getSourceImage() as CanvasImageSource | null;
    if (!src) return null;
    const pat = ctx.createPattern(src, 'repeat');
    if (pat && typeof DOMMatrix !== 'undefined' && typeof pat.setTransform === 'function') {
      pat.setTransform(new DOMMatrix().scale(scale, scale));
    }
    return pat;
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

    // fix-nograss: no grassPat — ground is flat color, no tiled tex-grass.png pattern.
    const sidewalkPat = this.getPattern(ctx, 'sidewalk', 0.45);
    const asphaltPat = this.getPattern(ctx, 'asphalt', 0.52);
    const waterPat = this.getPattern(ctx, 'water', 0.65);

    const fillWorldAligned = (pat: CanvasPattern | null, fallback: string): void => {
      ctx.save();
      ctx.translate(-ox, -oy);
      ctx.fillStyle = pat ?? fallback;
      ctx.fill();
      ctx.restore();
    };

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
    // tex-grass.png removed; world-aligned so chunks have ZERO seams)
    ctx.save();
    ctx.translate(-ox, -oy);
    ctx.fillStyle = '#6a8f4f';
    ctx.fillRect(ox, oy, TERRAIN_CHUNK_PX, TERRAIN_CHUNK_PX);
    ctx.restore();

    // 2) WorldCover: sidewalks, alleys, courtyards, parks, markets, construction sites
    if (src.worldCover) {
      const tintByKind: Record<DrawnCoverType, { pat: CanvasPattern | null; glaze: string; flat?: string }> = {
        sidewalk: { pat: sidewalkPat, glaze: 'rgba(130,126,114,0.14)' },
        alley: { pat: sidewalkPat, glaze: 'rgba(54,54,50,0.36)' },
        yard: { pat: sidewalkPat, glaze: 'rgba(136,102,72,0.28)' },
        // fix-nograss: park is flat old green #3a6030 (worldcover.ts) — no grass pattern, no dark glaze.
        park: { pat: null, glaze: '', flat: '#3a6030' },
        market: { pat: sidewalkPat, glaze: 'rgba(134,114,80,0.30)' },
        site: { pat: sidewalkPat, glaze: 'rgba(128,108,74,0.36)' },
      };
      for (const z of src.worldCover.zones) {
        if (z.bb.maxX < wMinX || z.bb.minX > wMaxX || z.bb.maxY < wMinY || z.bb.minY > wMaxY) continue;
        const spec = tintByKind[z.type];
        if (z.kind === 'poly') {
          traceWorldPoly(z.poly);
        } else {
          const p = worldToScreen(z.x, z.y, 0);
          const { rx, ry } = roadJointRadii(z.r);
          ctx.beginPath();
          ctx.ellipse(p.x - ox, p.y - oy, rx, ry, 0, 0, Math.PI * 2);
        }
        if (spec.flat) {
          // fix-nograss: flat color fill (park) — no pattern, no glaze.
          ctx.fillStyle = spec.flat;
          ctx.fill();
        } else {
          fillWorldAligned(spec.pat, '#6d6b62');
          ctx.fillStyle = spec.glaze;
          ctx.fill();
        }
      }
    }

    // 3) Water (lakes & river) with real painted murky lake texture + concrete embankment
    const waters = src.mapDetails ? src.mapDetails.clippedWater : src.map.water;
    for (const w of waters) {
      const bb = polyBBox(w.poly);
      if (bb.maxX < wMinX || bb.minX > wMaxX || bb.maxY < wMinY || bb.minY > wMaxY) continue;
      traceWorldPoly(w.poly);
      fillWorldAligned(waterPat, '#254a5c');
      // Soft dark shoreline inner depth + stone curb rim
      ctx.strokeStyle = 'rgba(14,28,34,0.55)';
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(104,112,102,0.82)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 4) Roads with real painted weathered Hanoi asphalt + concrete curbs + lane markings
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
        fillWorldAligned(sidewalkPat, '#76756d');
        ctx.fillStyle = 'rgba(136,134,122,0.22)';
        ctx.fill();
      }
    }

    // Pass 4b: Paved textured asphalt segments + rounded joints
    for (const key of segs) {
      const [ri, si] = key.split(':').map(Number);
      const r = src.map.roads[ri];
      const [ax, ay] = r.pts[si];
      const [bx, by] = r.pts[si + 1];
      const isFoot = r.type === 'footway' || r.type === 'path' || r.type === 'cycleway' || r.type === 'steps';
      const isDirt = r.type === 'construction';
      const pat = isFoot || isDirt ? sidewalkPat : asphaltPat;
      if (traceRoadQuad(ax, ay, bx, by, r.w * 0.5)) {
        fillWorldAligned(pat, isFoot ? '#848074' : '#35373b');
        if (isDirt) {
          ctx.fillStyle = 'rgba(116,92,62,0.45)';
          ctx.fill();
        } else if (!isFoot) {
          ctx.fillStyle = 'rgba(26,28,32,0.18)';
          ctx.fill();
        }
      }
      // Cap vertex joints smoothly with asphalt ellipse so corners never show gaps
      for (const [jx, jy] of [r.pts[si], r.pts[si + 1]] as [number, number][]) {
        const sp = worldToScreen(jx, jy, 0);
        const { rx, ry } = roadJointRadii(r.w);
        ctx.beginPath();
        ctx.ellipse(sp.x - ox, sp.y - oy, rx, ry, 0, 0, Math.PI * 2);
        fillWorldAligned(pat, isFoot ? '#848074' : '#35373b');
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

    // Pass 4d: Crosswalks baked directly onto textured road asphalt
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
