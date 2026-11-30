import { MapId } from './types';

export interface DepthRenderItem {
  sortY: number;
  kind: number; // 0=wall, 1=barricade, 2=blastDoor, 3=carWreck, 4=barrel, 5=cryoVat, 6=pylon, 7=turret, 10=zombie, 11=player, 12=laserGate, 13=campfire, 14=tree
  ref: unknown;
}

export interface AmbientFlora {
  x: number;
  y: number;
  kind: 'GRASS' | 'WIRE' | 'SPORE_SHROOM' | 'PEBBLE';
  phase: number;
  color: string;
  tipColor: string;
}

export interface CampfireProp {
  id: number;
  x: number;
  y: number;
}

export interface TreeProp {
  id: number;
  x: number;
  y: number;
  /** Delta map vegetation drawn procedurally; undefined = sprite tree */
  kind?: 'PALM' | 'MANGROVE' | 'BANANA' | 'BUSH';
}

/**
 * Zero-GC Y-Sorted Render Queue + True Kingdom Two Crowns Multi-Plane Parallax Horizon.
 */
export class DepthQueue {
  private items: DepthRenderItem[] = [];
  private count: number = 0;
  /** Slot thua tach ra tam khi sort — tai dung, khong cap phat moi khung. */
  private spare: DepthRenderItem[] = [];
  /** So khung lien tiep count << suc chua (de thu mang). */
  private smallFrames: number = 0;
  /**
   * Audit 6.13: cache thu tu da sort cua khung truoc — chi sort lai khi co
   * vat doi vi tri (sortY doi), doi tap item (ref/kind doi) hay doi so luong.
   * Canh tinh (camera dung yen, vat dung yen) thi bo qua sort O(n log n),
   * chi tra O(n) so sanh. TimSort cua V8 von nhanh voi mang gan sap nhung
   * van phai so sanh + di chuyen; cache nay bo ca phan do. Cac mang phu deu
   * tai dung, khong cap phat moi khung.
   */
  private prevSortY: number[] = [];
  private prevRef: unknown[] = [];
  private prevKind: number[] = [];
  /** Thu tu da sort cua khung truoc (tham chieu toi cac slot pool). */
  private cachedOrder: DepthRenderItem[] = [];
  private hasCache = false;
  /** Dem de check/test: so lan sort that + so lan dung cache. */
  sortsRun = 0;
  sortsSkipped = 0;

  begin() {
    this.count = 0;
  }

  push(sortY: number, kind: number, ref: unknown) {
    if (this.count < this.items.length) {
      const slot = this.items[this.count];
      slot.sortY = sortY;
      slot.kind = kind;
      slot.ref = ref;
    } else {
      this.items.push({ sortY, kind, ref });
    }
    this.count++;
  }

  sortAndIterate(visitor: (item: DepthRenderItem) => void) {
    const n = this.count;
    if (n === 0) return;

    // Audit 6.13: khung giong het khung truoc (cung tap item, cung sortY theo
    // dung thu tu push) thi thu tu sort cu van dung — duyet thang cachedOrder.
    // push() ghi slot 0..n-1 theo thu tu push moi khung nen so sanh theo chi
    // so la du; camera di chuyen lam doi tap item (cull khac) nen tu vo hieu.
    if (this.hasCache && n === this.cachedOrder.length) {
      let same = true;
      for (let i = 0; i < n; i++) {
        const it = this.items[i];
        if (it.sortY !== this.prevSortY[i] || it.ref !== this.prevRef[i] || it.kind !== this.prevKind[i]) {
          same = false;
          break;
        }
      }
      if (same) {
        this.sortsSkipped++;
        for (let i = 0; i < n; i++) visitor(this.cachedOrder[i]);
        return;
      }
    }
    // Chup nhanh trang thai push hien tai truoc khi sort (de khung sau so).
    this.prevSortY.length = n;
    this.prevRef.length = n;
    this.prevKind.length = n;
    for (let i = 0; i < n; i++) {
      const it = this.items[i];
      this.prevSortY[i] = it.sortY;
      this.prevRef[i] = it.ref;
      this.prevKind[i] = it.kind;
    }

    // Native sort (TimSort, O(n log n)) thay insertion sort O(n^2): khi zoom xa
    // so item trong khung tang ~2.25x thi insertion sort ton gap ~5x.
    // Audit 6.8: chi sort n item song — truoc day danh dau Infinity cho slot
    // thua roi sort ca mang (do dai = high-water mark moi khung tu truoc, khong
    // phai count khung nay). Tach slot thua ra spare roi tra lai sau khi sort
    // nen pool van tai dung, khong cap phat moi khung.
    const arr = this.items;
    const spare = this.spare;
    spare.length = 0;
    for (let i = n; i < arr.length; i++) spare.push(arr[i]);
    arr.length = n;
    arr.sort((a, b) => a.sortY - b.sortY);
    this.sortsRun++;
    for (let i = 0; i < n; i++) {
      visitor(arr[i]);
    }
    // Luu thu tu vua sort cho khung sau (slot object, khong phai vi tri).
    this.cachedOrder.length = 0;
    for (let i = 0; i < n; i++) this.cachedOrder.push(arr[i]);
    this.hasCache = true;
    for (let i = 0; i < spare.length; i++) arr.push(spare[i]);
    // Thu mang khi count nho hon 1/4 suc chua trong 600 khung lien tiep (~10s):
    // dem dong thi pool phong to, dem vang thi mang khong giu mai high-water mark.
    if (n * 4 < arr.length) {
      if (++this.smallFrames > 600) {
        // Chi thu, khong bao gio phinh: dat length lon hon hien tai se tao hole undefined lam push() crash.
        this.items.length = Math.min(arr.length, Math.max(n * 2, 64));
        this.smallFrames = 0;
      }
    } else {
      this.smallFrames = 0;
    }
  }
}

export class ParallaxAtmosphere {
  private flora: AmbientFlora[] = [];
  campfires: CampfireProp[] = [];
  trees: TreeProp[] = [];
  private skyCache: HTMLCanvasElement | null = null;
  private skyMapId: MapId | null = null;
  private skyW: number = 0;
  private skyH: number = 0;

  rebuildForMap(mapId: MapId, worldW: number, worldH: number, isBlocked: (x: number, y: number) => boolean) {
    this.flora = [];
    this.campfires = [];
    this.trees = [];

    let seed = mapId.length * 7919 + 4099;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Living 1px wind-swept grass, fungal spores, sparks & pebbles
    for (let i = 0; i < 420 && this.flora.length < 240; i++) {
      const x = Math.round((80 + rand() * (worldW - 160)) * 0.5) * 2;
      const y = Math.round((156 + rand() * (worldH - 220)) * 0.5) * 2;
      if (isBlocked(x, y)) continue;

      let kind: AmbientFlora['kind'] = 'GRASS';
      let color = '#163b38';
      let tipColor = '#388f79';
      if (mapId === 'BIO_LAB') {
        kind = rand() < 0.35 ? 'SPORE_SHROOM' : 'GRASS';
        color = kind === 'SPORE_SHROOM' ? '#235c54' : '#0d2424';
        tipColor = kind === 'SPORE_SHROOM' ? '#64c496' : '#388f79';
      } else if (mapId === 'HIGHWAY') {
        kind = rand() < 0.55 ? 'GRASS' : 'PEBBLE';
        color = kind === 'GRASS' ? '#38281c' : '#252c3b';
        tipColor = kind === 'GRASS' ? '#8c663e' : '#566480';
      } else if (mapId === 'SUBWAY_RUINS') {
        kind = rand() < 0.45 ? 'WIRE' : 'PEBBLE';
        color = '#1e2b4a';
        tipColor = kind === 'WIRE' ? '#2de2e6' : '#49628a';
      } else {
        kind = rand() < 0.5 ? 'GRASS' : rand() < 0.7 ? 'WIRE' : 'PEBBLE';
        color = '#252c3b';
        tipColor = kind === 'WIRE' ? '#ffb838' : '#388f79';
      }

      this.flora.push({ x, y, kind, phase: rand() * Math.PI * 2, color, tipColor });
    }

    // Place warm Kingdom-style campfires/braziers around strategic courtyards for dramatic warm-vs-cold contrast
    const cx = worldW * 0.5;
    const cy = worldH * 0.5;
    const fireSpots = [
      { x: cx - 320, y: cy - 220 },
      { x: cx + 320, y: cy - 220 },
      { x: cx - 320, y: cy + 220 },
      { x: cx + 320, y: cy + 220 },
      { x: 420, y: cy },
      { x: worldW - 420, y: cy },
    ];
    let fid = 1;
    for (const s of fireSpots) {
      if (!isBlocked(s.x, s.y)) {
        this.campfires.push({ id: fid++, x: Math.round(s.x * 0.5) * 2, y: Math.round(s.y * 0.5) * 2 });
      }
    }

    // Place atmospheric pixel pine/overgrown trees along outer perimeter & park clearings
    // Audit2 3.2: KHONG dat cay xanh o map arena cong nghiep (SECTOR_04, BIO_LAB,
    // HIGHWAY, SUBWAY_RUINS) — 1 cay xanh lac long tren san toi trong nhu dan len.
    const isIndustrialArena = mapId === 'SECTOR_04' || mapId === 'BIO_LAB' || mapId === 'HIGHWAY' || mapId === 'SUBWAY_RUINS';
    let tid = 1;
    for (let i = 0; i < 90 && this.trees.length < 26 && !isIndustrialArena; i++) {
      const tx = Math.round((110 + rand() * (worldW - 220)) * 0.5) * 2;
      const ty = Math.round((168 + rand() * (worldH - 240)) * 0.5) * 2;
      if (Math.hypot(tx - cx, ty - cy) < 280) continue;
      if (isBlocked(tx, ty) || isBlocked(tx, ty - 28)) continue;
      this.trees.push({ id: tid++, x: tx, y: ty });
    }
  }

  private ensureSkyCache(viewW: number, viewH: number, mapId: MapId) {
    if (this.skyCache && this.skyW === viewW && this.skyH === viewH && this.skyMapId === mapId) return;
    const c = document.createElement('canvas');
    c.width = viewW;
    c.height = viewH;
    const g = c.getContext('2d');
    if (!g) return;
    g.imageSmoothingEnabled = false;

    // 6-band Kingdom Two Crowns Dithered Sky Gradient
    const bands =
      mapId === 'DAU_NGUON'
        ? ['#0e0a12', '#1a1220', '#2a1c30', '#3c2a3a', '#5a3a42', '#2a1c30']
        : mapId === 'BEN_DAU_NGUON' || mapId === 'RUNG_DUOC'
        ? ['#1d2a3a', '#2c4052', '#4a6170', '#7d8a84', '#b39c7a', '#8a7a5a']
        : mapId === 'HIGHWAY'
        ? ['#060812', '#131b33', '#261538', '#381c1c', '#632724', '#1e2b4a']
        : mapId === 'BIO_LAB'
          ? ['#060812', '#071414', '#0d2424', '#163b38', '#235c54', '#0d2424']
          : ['#060812', '#0c1021', '#131b33', '#1e2b4a', '#2e4166', '#131b33'];

    const bandH = Math.ceil(viewH / bands.length);
    for (let b = 0; b < bands.length; b++) {
      g.fillStyle = bands[b];
      g.fillRect(0, b * bandH, viewW, bandH);
      // 1px Bayer-checkerboard seam at top & bottom of band for authentic Kingdom sky banding!
      if (b > 0) {
        const seamY = b * bandH;
        g.fillStyle = bands[b - 1];
        for (let x = 0; x < viewW; x += 2) {
          g.fillRect(x, seamY, 1, 1);
          g.fillRect(x + 1, seamY + 1, 1, 1);
        }
        g.fillStyle = bands[b];
        for (let x = 1; x < viewW; x += 2) {
          g.fillRect(x, seamY - 1, 1, 1);
        }
      }
    }

    // Crisp 1px pixel stars in upper sky
    g.fillStyle = '#728cb5';
    for (let i = 0; i < 42; i++) {
      const sx = (i * 197 + 31) % viewW;
      const sy = (i * 73 + 11) % Math.max(20, Math.floor(viewH * 0.45));
      g.fillRect(sx, sy, 1, 1);
      if (i % 7 === 0) {
        g.fillStyle = '#b8cbe6';
        g.fillRect(sx + 2, sy + 1, 1, 1);
        g.fillStyle = '#728cb5';
      }
    }

    // Giant Pixel Crescent Moon (integer Bresenham/disc pixels!)
    const moonX = Math.round(viewW * 0.74);
    const moonY = Math.round(viewH * 0.16);
    const r = 13;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 <= r * r) {
          const cutX = dx - 5;
          const cutY = dy + 3;
          const isLit = cutX * cutX + cutY * cutY > (r - 2) * (r - 2);
          g.fillStyle = isLit ? (d2 > (r - 2) * (r - 2) ? '#728cb5' : '#b8cbe6') : '#1e2b4a';
          g.fillRect(moonX + dx, moonY + dy, 1, 1);
        }
      }
    }

    this.skyCache = c;
    this.skyW = viewW;
    this.skyH = viewH;
    this.skyMapId = mapId;
  }

  /** Audit 6.10: 3 silhouette cay thong bake san (cao 14/22/36) + 1 sprite cap
   *  foreground — nhu skyCache: ve 1 lan bang fillRect roi moi khung chi drawImage. */
  private pineSprites: HTMLCanvasElement[] | null = null;
  private pineMapId: MapId | null = null;
  private cableSprite: HTMLCanvasElement | null = null;

  private ensurePineSprites(mapId: MapId) {
    if (this.pineSprites && this.pineMapId === mapId) return;
    const color = mapId === 'BIO_LAB' ? '#0d2424' : '#131b33';
    const heights = [14, 22, 36];
    this.pineSprites = heights.map((h) => {
      const c = document.createElement('canvas');
      c.width = 14;
      c.height = h;
      const g = c.getContext('2d');
      if (!g) return c;
      g.fillStyle = color;
      // Cung cong thuc tam giac nhu vong ve cu (w tang theo row/h).
      for (let row = 0; row < h; row++) {
        const w = Math.max(1, Math.floor((row / h) * 14));
        g.fillRect(7 - Math.floor(w * 0.5), row, w, 1);
      }
      return c;
    });
    this.pineMapId = mapId;
  }

  private ensureCableSprite() {
    if (this.cableSprite) return;
    const c = document.createElement('canvas');
    c.width = 58;
    c.height = 12;
    const g = c.getContext('2d');
    if (!g) return;
    g.fillStyle = '#060812';
    for (let k = 0; k <= 18; k++) {
      const cx = k * 3;
      const cy = Math.round(3 + Math.sin((k / 18) * Math.PI) * 8);
      g.fillRect(cx, cy, 3, 1);
    }
    this.cableSprite = c;
  }

  /**
   * Renders true Kingdom Two Crowns multi-plane sky, moon, drifting clouds, distant ruins
   * & pine silhouettes across the abyss and above the open North parapet.
   */
  renderDeepBackdrop(
    ctx: CanvasRenderingContext2D,
    viewW: number,
    viewH: number,
    camX: number,
    camY: number,
    mapId: MapId,
    time: number = 0
  ) {
    this.ensureSkyCache(viewW, viewH, mapId);
    ctx.save();
    if (this.skyCache) {
      ctx.drawImage(this.skyCache, 0, 0);
    } else {
      ctx.fillStyle = '#0c1021';
      ctx.fillRect(0, 0, viewW, viewH);
    }

    // Slow drifting flat-bottomed pixel clouds (0.06x parallax + wind drift)
    const cloudScroll = -(camX * 0.04) + time * 3.5;
    ctx.fillStyle = mapId === 'HIGHWAY' ? '#49628a' : '#2e4166';
    for (let i = 0; i < 6; i++) {
      const cx = Math.round(((i * 96 + cloudScroll) % (viewW + 120) + (viewW + 120)) % (viewW + 120) - 60);
      const cy = Math.round(16 + (i % 3) * 14);
      ctx.fillRect(cx, cy, 34, 4);
      ctx.fillRect(cx + 6, cy - 3, 22, 3);
      ctx.fillRect(cx + 12, cy - 5, 10, 2);
    }

    // Far Layer 1: Hazy Mountain Ridges & Ruined City Skyline (0.14x parallax)
    const farX = -(camX * 0.12);
    const farY = Math.round(-(camY * 0.04));
    ctx.fillStyle = mapId === 'BIO_LAB' ? '#163b38' : '#1e2b4a';
    const farStep = 36;
    const farStart = Math.floor(-farX / farStep) - 1;
    const baseH1 = Math.round(viewH * 0.42) + farY;
    for (let i = farStart; i < farStart + Math.ceil(viewW / farStep) + 2; i++) {
      const sx = Math.round(i * farStep + (farX % farStep));
      const h = 18 + Math.abs((i * 37) % 28);
      ctx.fillRect(sx, baseH1 - h, 28, h + viewH);
      if ((i & 1) === 0) {
        ctx.fillRect(sx + 8, baseH1 - h - 10, 12, 10);
      }
    }

    // Mid Layer 2: Closer Pine Canopy & Industrial Towers (0.26x parallax)
    // Audit 6.10: cay ve bang sprite bake san (1 drawImage/cay) thay cho
    // ~14-36 fillRect 1px/cay; chon bien the gan chieu cao that nhat, day
    // cay van nam o baseH2 nhu cu.
    const midX = -(camX * 0.24);
    this.ensurePineSprites(mapId);
    ctx.fillStyle = mapId === 'BIO_LAB' ? '#0d2424' : '#131b33';
    const midStep = 22;
    const midStart = Math.floor(-midX / midStep) - 1;
    const baseH2 = Math.round(viewH * 0.48) + farY;
    for (let i = midStart; i < midStart + Math.ceil(viewW / midStep) + 2; i++) {
      const sx = Math.round(i * midStep + (midX % midStep));
      const h = 14 + Math.abs((i * 23) % 22);
      const sp = this.pineSprites![h <= 18 ? 0 : h <= 29 ? 1 : 2];
      ctx.drawImage(sp, sx, baseH2 - sp.height);
      ctx.fillRect(sx, baseH2, midStep, viewH - baseH2 + 20);
    }
    ctx.restore();
  }

  /**
   * 1px grass blades, fungal spores & sparking cables swaying to a traveling wind wave.
   */
  renderAmbientFlora(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewTop: number,
    viewW: number,
    viewH: number,
    time: number
  ) {
    const tick = Math.floor(time * 6) / 6;
    ctx.save();
    for (let i = 0; i < this.flora.length; i++) {
      const f = this.flora[i];
      if (f.x < viewLeft - 12 || f.x > viewLeft + viewW + 12 || f.y < viewTop - 12 || f.y > viewTop + viewH + 12) {
        continue;
      }
      const sway = Math.round(Math.sin(f.x * 0.03 - tick * 3.4 + f.phase)); // 1-step wind ripple across map
      const x = f.x;
      const y = f.y;

      if (f.kind === 'GRASS') {
        ctx.fillStyle = f.color;
        ctx.fillRect(x - 2, y - 4, 2, 4);
        ctx.fillRect(x + 2, y - 4, 2, 4);
        ctx.fillStyle = f.tipColor;
        ctx.fillRect(x - 2 + sway * 2, y - 6, 2, 2);
        ctx.fillRect(x + 2 + sway * 2, y - 8, 2, 4);
      } else if (f.kind === 'SPORE_SHROOM') {
        ctx.fillStyle = '#060812';
        ctx.fillRect(x, y - 4, 2, 4);
        ctx.fillStyle = f.color;
        ctx.fillRect(x - 2 + sway * 2, y - 6, 6, 2);
        ctx.fillStyle = f.tipColor;
        ctx.fillRect(x + sway * 2, y - 6, 2, 2);
      } else if (f.kind === 'WIRE') {
        ctx.fillStyle = f.color;
        ctx.fillRect(x - 2, y, 6, 2);
        if ((Math.floor(time * 9 + i) % 13) === 0) {
          ctx.fillStyle = f.tipColor;
          ctx.fillRect(x + sway * 2, y - 2, 2, 2);
        }
      } else {
        ctx.fillStyle = f.color;
        ctx.fillRect(x - 2, y - 2, 4, 2);
        ctx.fillStyle = f.tipColor;
        ctx.fillRect(x, y - 2, 2, 2);
      }
    }
    ctx.restore();
  }

  /**
   * Dark foreground silhouette girders, foliage tufts & hanging cables scrolling at 1.24x parallax.
   */
  renderForegroundParallax(ctx: CanvasRenderingContext2D, viewW: number, viewH: number, camX: number) {
    ctx.save();
    const scrollX = -(camX * 0.62);
    const beamStep = 140;
    const startIdx = Math.floor(-scrollX / beamStep) - 1;

    ctx.fillStyle = '#060812';
    ctx.fillRect(0, 0, viewW, 3);
    ctx.fillRect(0, viewH - 4, viewW, 4);

    this.ensureCableSprite();
    for (let i = startIdx; i < startIdx + Math.ceil(viewW / beamStep) + 2; i++) {
      const bx = Math.round(i * beamStep + (scrollX % beamStep));
      ctx.fillRect(bx, 0, 7, 11);
      ctx.fillRect(bx - 5, 0, 17, 4);
      // Audit 6.10: cap vo 1px bake san thanh sprite (1 drawImage/dam thay 19 fillRect).
      if (this.cableSprite) ctx.drawImage(this.cableSprite, bx + 7, 0);
      // Bottom grass/fence foreground silhouettes
      ctx.fillRect(bx + 24, viewH - 9, 3, 9);
      ctx.fillRect(bx + 28, viewH - 7, 2, 7);
      ctx.fillRect(bx + 62, viewH - 11, 5, 11);
    }
    ctx.restore();
  }
}
