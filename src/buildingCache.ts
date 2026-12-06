// GĐ44 (2/2) — 60 FPS LRU Per-Building Painted Texture Cache (Project Zomboid Quality).
// Bakes each visible OSM building ONCE onto a tight CanvasTexture using real painted
// plaster wall textures (with vertical damp-moss & eaves gradients, shutters, balconies,
// shopfront signs) and real painted terracotta-tile / stained-concrete rooftop textures.
// Zero per-frame polygon tessellation -> 1 GPU Image draw per building with exact Y-sorting!

import Phaser from 'phaser';
import type { MapBuilding } from './mapData';
import { polyBBox, polyCentroid, worldToScreen } from './iso';
import { houseDetailFor, rectCorners, roofColorFor, wallColorFor } from './render';
import { visualBuildingHeight } from './mapDetails';
import { buildingZomboidDetail } from './zomboidTextures';
import { ZOMBOID_MAT_TEXTURES } from './terrainChunks';

export const MAX_BUILDING_CACHE = 96;
export const MAX_BUILDING_BAKES_PER_FRAME = 3;
export const MAX_BUILDING_CANVAS_PX = 420;

interface CachedBuilding {
  bIdx: number;
  texKey: string;
  img: Phaser.GameObjects.Image;
  lastUsedFrame: number;
}

function hexToRgba(hex: number, a: number): string {
  const r = (hex >> 16) & 0xff;
  const g = (hex >> 8) & 0xff;
  const b = hex & 0xff;
  return `rgba(${r},${g},${b},${a})`;
}

export class BuildingTextureCache {
  private cache = new Map<number, CachedBuilding>();
  private frameSeq = 0;
  private bakesThisFrame = 0;
  private usedThisFrame = new Set<number>();
  private instanceId = Math.floor(Math.random() * 1e6);

  constructor(private readonly scene: Phaser.Scene) {}

  isReady(): boolean {
    return (
      this.scene.textures.exists(ZOMBOID_MAT_TEXTURES.wallPlaster.key) &&
      this.scene.textures.exists(ZOMBOID_MAT_TEXTURES.roofTile.key) &&
      this.scene.textures.exists(ZOMBOID_MAT_TEXTURES.roofConcrete.key)
    );
  }

  beginFrame(): void {
    this.frameSeq++;
    this.bakesThisFrame = 0;
    this.usedThisFrame.clear();
  }

  /**
   * Attempts to render building `bIdx` via its cached painted GPU Image at exact sorted `depth`.
   * Returns true if rendered; false when giant (>420px) or awaiting bake (caller draws vector fallback).
   */
  drawCached(
    b: MapBuilding,
    bIdx: number,
    shopKind: 'shop' | 'hospital' | null,
    alpha: number,
    hideRoof: boolean,
    depth: number,
  ): boolean {
    if (hideRoof || !this.isReady()) return false;
    let entry = this.cache.get(bIdx);
    if (!entry) {
      if (this.bakesThisFrame >= MAX_BUILDING_BAKES_PER_FRAME) return false;
      const baked = this.bakeBuilding(b, bIdx, shopKind);
      if (!baked) return false;
      entry = baked;
      this.bakesThisFrame++;
      this.cache.set(bIdx, entry);
    }
    entry.lastUsedFrame = this.frameSeq;
    this.usedThisFrame.add(bIdx);
    entry.img.setDepth(depth).setAlpha(alpha).setVisible(true);
    return true;
  }

  endFrame(): void {
    for (const [bIdx, entry] of this.cache) {
      if (!this.usedThisFrame.has(bIdx)) entry.img.setVisible(false);
    }
    if (this.cache.size > MAX_BUILDING_CACHE) {
      const sorted = [...this.cache.values()].sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
      while (this.cache.size > MAX_BUILDING_CACHE && sorted.length > 0) {
        const victim = sorted.shift()!;
        if (this.usedThisFrame.has(victim.bIdx)) continue;
        victim.img.destroy();
        if (this.scene.textures.exists(victim.texKey)) this.scene.textures.remove(victim.texKey);
        this.cache.delete(victim.bIdx);
      }
    }
  }

  private getPattern(ctx: CanvasRenderingContext2D, key: string, scale = 0.42): CanvasPattern | null {
    if (!this.scene.textures.exists(key)) return null;
    const src = this.scene.textures.get(key).getSourceImage() as CanvasImageSource | null;
    if (!src) return null;
    const pat = ctx.createPattern(src, 'repeat');
    if (pat && typeof DOMMatrix !== 'undefined' && typeof pat.setTransform === 'function') {
      pat.setTransform(new DOMMatrix().scale(scale, scale));
    }
    return pat;
  }

  private bakeBuilding(
    b: MapBuilding,
    bIdx: number,
    shopKind: 'shop' | 'hospital' | null,
  ): CachedBuilding | null {
    const h = visualBuildingHeight(b.h);
    const c = polyCentroid(b.poly);
    const detail = houseDetailFor(bIdx, b, shopKind);
    const zSpec = buildingZomboidDetail(bIdx, b.cat, h);

    // Compute exact screen-space bounding box covering AO apron, walls, gable roof & water tank
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const addPt = (x: number, y: number): void => {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };
    const extraH = detail.roofStyle === 'gable' ? h + 3.2 : h + 1.8;
    for (const [wx, wy] of b.poly) {
      const g0 = worldToScreen(wx, wy, 0);
      const gt = worldToScreen(wx, wy, extraH);
      addPt(g0.x, g0.y);
      addPt(gt.x, gt.y);
    }
    const pad = 16;
    const ox = Math.floor(minX - pad);
    const oy = Math.floor(minY - pad);
    const cw = Math.ceil(maxX - minX + pad * 2);
    const ch = Math.ceil(maxY - minY + pad * 2);
    if (cw <= 4 || ch <= 4 || cw > MAX_BUILDING_CANVAS_PX || ch > MAX_BUILDING_CANVAS_PX) return null;

    const texKey = `bldg_${this.instanceId}_${bIdx}`;
    if (this.scene.textures.exists(texKey)) this.scene.textures.remove(texKey);
    const ct = this.scene.textures.createCanvas(texKey, cw, ch);
    if (!ct) return null;
    const ctx = ct.getContext();

    const wallPat = this.getPattern(ctx, ZOMBOID_MAT_TEXTURES.wallPlaster.key, 0.38);
    const tilePat = this.getPattern(ctx, ZOMBOID_MAT_TEXTURES.roofTile.key, 0.26);
    const concPat = this.getPattern(ctx, ZOMBOID_MAT_TEXTURES.roofConcrete.key, 0.44);

    const pt = (wx: number, wy: number, wz: number): { x: number; y: number } => {
      const s = worldToScreen(wx, wy, wz);
      return { x: s.x - ox, y: s.y - oy };
    };

    const tracePts = (pts: { x: number; y: number }[]): void => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
        else ctx.lineTo(pts[i].x, pts[i].y);
      }
      ctx.closePath();
    };

    // 1) Soft grounded Ambient Occlusion base drop shadow (makes building sit firmly on textured ground)
    ctx.save();
    tracePts(b.poly.map(([wx, wy]) => pt(wx + 1.1, wy + 0.9, 0)));
    ctx.fillStyle = 'rgba(8,10,12,0.34)';
    ctx.fill();
    ctx.restore();

    // 2) Camera-facing textured walls with damp moss gradient, floor cornices & Hanoi 1993 windows
    interface FaceWall {
      x1: number; y1: number; x2: number; y2: number;
      len: number; nx: number; ny: number; dir: 'E' | 'S';
    }
    const walls: FaceWall[] = [];
    for (let i = 0; i < b.poly.length; i++) {
      const [x1, y1] = b.poly[i];
      const [x2, y2] = b.poly[(i + 1) % b.poly.length];
      if (x1 === x2 && y1 === y2) continue;
      const mx = (x1 + x2) * 0.5 - c.x;
      const my = (y1 + y2) * 0.5 - c.y;
      const nLen = Math.hypot(mx, my);
      if (nLen < 0.01) continue;
      const nx = mx / nLen;
      const ny = my / nLen;
      if (nx + ny <= 0.05) continue;
      walls.push({ x1, y1, x2, y2, len: Math.hypot(x2 - x1, y2 - y1), nx, ny, dir: Math.abs(nx) >= Math.abs(ny) ? 'E' : 'S' });
    }

    for (const w of walls) {
      const a = pt(w.x1, w.y1, 0);
      const b2 = pt(w.x2, w.y2, 0);
      const c2 = pt(w.x2, w.y2, h);
      const d2 = pt(w.x1, w.y1, h);

      // Soft outward AO band at wall foot
      const ao3 = pt(w.x2 + w.nx * 0.8, w.y2 + w.ny * 0.8, 0);
      const ao4 = pt(w.x1 + w.nx * 0.8, w.y1 + w.ny * 0.8, 0);
      tracePts([a, b2, ao3, ao4]);
      ctx.fillStyle = 'rgba(10,12,14,0.28)';
      ctx.fill();

      // Painted plaster wall texture + building colour tint + directional sun shading
      ctx.save();
      tracePts([a, b2, c2, d2]);
      ctx.clip();
      ctx.fillStyle = wallPat ?? hexToRgba(wallColorFor(b.cat, bIdx, w.dir), 1);
      ctx.fillRect(0, 0, cw, ch);
      // Glaze with building's unique muted Hanoi palette colour
      ctx.fillStyle = hexToRgba(wallColorFor(b.cat, bIdx, w.dir), w.dir === 'S' ? 0.52 : 0.36);
      ctx.fillRect(0, 0, cw, ch);
      if (w.dir === 'S') {
        ctx.fillStyle = 'rgba(14,18,24,0.24)';
        ctx.fillRect(0, 0, cw, ch);
      }
      // Vertical weathering gradient: dark damp moss plinth at bottom + eaves shadow under roof
      const topY = Math.min(c2.y, d2.y);
      const botY = Math.max(a.y, b2.y);
      const grad = ctx.createLinearGradient(0, botY, 0, topY);
      grad.addColorStop(0, 'rgba(20,26,18,0.52)');
      grad.addColorStop(0.22, 'rgba(20,26,18,0.0)');
      grad.addColorStop(0.84, 'rgba(12,14,18,0.0)');
      grad.addColorStop(1, 'rgba(12,14,18,0.42)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();

      // Subtle architectural ink outline along wall edges
      ctx.strokeStyle = 'rgba(22,24,22,0.55)';
      ctx.lineWidth = 1;
      tracePts([a, b2, c2, d2]);
      ctx.stroke();

      // Multi-story floor slab cornices + Hanoi 1993 green louvered windows
      for (const cz of zSpec.corniceHeightsM) {
        const l1 = pt(w.x1, w.y1, cz);
        const l2 = pt(w.x2, w.y2, cz);
        ctx.strokeStyle = 'rgba(30,28,24,0.52)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(l1.x, l1.y);
        ctx.lineTo(l2.x, l2.y);
        ctx.stroke();
      }
      if (w.len >= 3.2 && h >= 3) {
        const floors = Math.min(4, Math.max(1, Math.floor(h / 3.1)));
        const cols = Math.min(4, Math.max(1, Math.floor(w.len / 3.0)));
        for (let fl = 0; fl < floors; fl++) {
          const wz0 = 1.0 + fl * 3.0;
          const wz1 = wz0 + 1.25;
          if (wz1 > h - 0.5) break;
          for (let ci = 0; ci < cols; ci++) {
            const tMid = (ci + 0.5) / cols;
            const dt = 0.55 / w.len;
            const t0 = Math.max(0.08, tMid - dt);
            const t1 = Math.min(0.92, tMid + dt);
            const wx0 = w.x1 + (w.x2 - w.x1) * t0;
            const wy0 = w.y1 + (w.y2 - w.y1) * t0;
            const wx1 = w.x1 + (w.x2 - w.x1) * t1;
            const wy1 = w.y1 + (w.y2 - w.y1) * t1;
            const wp = [pt(wx0, wy0, wz0), pt(wx1, wy1, wz0), pt(wx1, wy1, wz1), pt(wx0, wy0, wz1)];
            // Recessed dark glass pane
            tracePts(wp);
            ctx.fillStyle = zSpec.greenShutters && (bIdx + ci + fl) % 3 === 0 ? 'rgba(54,96,68,0.88)' : 'rgba(32,44,54,0.86)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(20,24,22,0.75)';
            ctx.lineWidth = 1;
            ctx.stroke();
            // Window glass reflection highlight
            ctx.strokeStyle = 'rgba(182,206,220,0.32)';
            ctx.beginPath();
            ctx.moveTo(wp[3].x + 1, wp[3].y + 2);
            ctx.lineTo(wp[1].x - 1, wp[1].y - 2);
            ctx.stroke();
          }
        }
      }
    }

    // 3) Painted textured roof (clay tiles OR weathered Hanoi concrete parapet OR pitched gable!)
    const roofCol = roofColorFor(b.cat, bIdx);
    const useTile = zSpec.roofStyle === 'terracotta_tiles' || detail.roofStyle === 'gable';
    const rPat = useTile ? tilePat : concPat;
    const corners = detail.roofStyle === 'gable' ? rectCorners(b.poly) : null;

    if (corners) {
      const [c0, c1, c2, c3] = corners;
      const d01 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]);
      const d12 = Math.hypot(c2[0] - c1[0], c2[1] - c1[1]);
      const ridgeH = h + Math.min(2.6, Math.min(d01, d12) * 0.28);
      const rA = d01 >= d12 ? [(c0[0] + c3[0]) * 0.5, (c0[1] + c3[1]) * 0.5] : [(c0[0] + c1[0]) * 0.5, (c0[1] + c1[1]) * 0.5];
      const rB = d01 >= d12 ? [(c1[0] + c2[0]) * 0.5, (c1[1] + c2[1]) * 0.5] : [(c2[0] + c3[0]) * 0.5, (c2[1] + c3[1]) * 0.5];
      const slopes: [[number, number][], number][] =
        d01 >= d12
          ? [
              [[c0, c1, rB as [number, number], rA as [number, number]], 0.16],
              [[c3, c2, rB as [number, number], rA as [number, number]], 0.36],
            ]
          : [
              [[c1, c2, rB as [number, number], rA as [number, number]], 0.16],
              [[c0, c3, rB as [number, number], rA as [number, number]], 0.36],
            ];
      for (const [spoly, shadeA] of slopes) {
        const sPts = spoly.map(([wx, wy], idx) => pt(wx, wy, idx >= 2 ? ridgeH : h));
        ctx.save();
        tracePts(sPts);
        ctx.clip();
        ctx.fillStyle = rPat ?? hexToRgba(roofCol, 1);
        ctx.fillRect(0, 0, cw, ch);
        ctx.fillStyle = `rgba(18,16,14,${shadeA})`;
        ctx.fillRect(0, 0, cw, ch);
        ctx.restore();
        ctx.strokeStyle = 'rgba(20,18,16,0.65)';
        ctx.lineWidth = 1.2;
        tracePts(sPts);
        ctx.stroke();
      }
      // Ridge beam cap
      const pA = pt(rA[0], rA[1], ridgeH);
      const pB = pt(rB[0], rB[1], ridgeH);
      ctx.strokeStyle = 'rgba(168,112,84,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();
    } else {
      const rPts = b.poly.map(([wx, wy]) => pt(wx, wy, h));
      ctx.save();
      tracePts(rPts);
      ctx.clip();
      ctx.fillStyle = rPat ?? hexToRgba(roofCol, 1);
      ctx.fillRect(0, 0, cw, ch);
      ctx.fillStyle = hexToRgba(roofCol, useTile ? 0.22 : 0.32);
      ctx.fillRect(0, 0, cw, ch);
      // Inner parapet lip shadow
      ctx.strokeStyle = 'rgba(18,20,22,0.58)';
      ctx.lineWidth = 4;
      tracePts(rPts);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(20,22,22,0.75)';
      ctx.lineWidth = detail.roofStyle === 'parapet' ? 2 : 1.2;
      tracePts(rPts);
      ctx.stroke();
    }

    // 4) Rooftop stainless water tank (classic Hanoi roof silhouette)
    if (detail.waterTank) {
      const bb = polyBBox(b.poly);
      const tx = Math.min(Math.max(c.x - 1.2, bb.minX + 1.2), bb.maxX - 1.2);
      const ty = Math.min(Math.max(c.y - 1.2, bb.minY + 1.2), bb.maxY - 1.2);
      const tp = pt(tx, ty, h + 0.5);
      ctx.fillStyle = 'rgba(12,14,16,0.38)';
      ctx.beginPath();
      ctx.ellipse(tp.x + 2, tp.y + 4, 8, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8b969e';
      ctx.beginPath();
      ctx.ellipse(tp.x, tp.y, 7, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#363c42';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ct.refresh();
    const img = this.scene.add
      .image(ox, oy, texKey)
      .setOrigin(0, 0)
      .setVisible(true);

    return {
      bIdx,
      texKey,
      img,
      lastUsedFrame: this.frameSeq,
    };
  }

  destroy(): void {
    for (const entry of this.cache.values()) {
      entry.img.destroy();
      if (this.scene.textures.exists(entry.texKey)) this.scene.textures.remove(entry.texKey);
    }
    this.cache.clear();
  }
}
