import { renderFlames } from './ult_fx';
import { MapId } from './types';

export const CHEM_NONE = 0;
export const CHEM_WATER = 1;
export const CHEM_OIL = 2;
export const CHEM_ACID = 3;
export const CHEM_ICE = 4;

export interface CellSample {
  surface: number;
  onFire: boolean;
  electrified: boolean;
  speedMult: number;
  slippery: boolean;
  trailColor: string | null;
}

export interface SteamShockEvent {
  x: number;
  y: number;
}

export interface ShockArcLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export class ChemistryGrid {
  readonly cols: number;
  readonly rows: number;
  readonly cellSize: number;
  readonly worldWidth: number;
  readonly worldHeight: number;

  readonly surface: Uint8Array;
  readonly surfaceTimer: Float32Array;
  readonly fireTimer: Float32Array;
  readonly shockTimer: Float32Array;
  readonly steamCooldown: Float32Array;
  /** Cells currently flooded by the tide (delta map); their water body is drawn by DeltaWorld */
  readonly tideOwned: Uint8Array;
  /** Rain puddles: real water cells for the simulation, but drawn by the game as soft blobs, not tiles */
  readonly puddle: Uint8Array;
  /** Dry grass that catches (set by the game on river maps); fire creeps through it, faster downwind */
  readonly grass: Uint8Array;
  /** Seconds a burnt cell stays black ash and cannot catch again */
  readonly scorch: Float32Array;
  /** Wind along x (-1..1), set by the game from the weather */
  windX = 0.3;
  readonly tideDepth: Float32Array;

  /** 0..1 rain strength (river storms); burning cells go out faster while it pours */
  rain: number = 0;
  private stepAccum: number = 0;
  private bfsQueue: Int16Array;
  private bfsVisited: Uint8Array;
  private readonly sampleScratch: CellSample = {
    surface: CHEM_NONE,
    onFire: false,
    electrified: false,
    speedMult: 1.0,
    slippery: false,
    trailColor: null,
  };

  constructor(worldWidth: number = 2400, worldHeight: number = 1800, cellSize: number = 60) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.cellSize = cellSize;
    this.cols = Math.ceil(worldWidth / cellSize);
    this.rows = Math.ceil(worldHeight / cellSize);
    const total = this.cols * this.rows;

    this.surface = new Uint8Array(total);
    this.surfaceTimer = new Float32Array(total);
    this.fireTimer = new Float32Array(total);
    this.shockTimer = new Float32Array(total);
    this.steamCooldown = new Float32Array(total);
    this.tideOwned = new Uint8Array(total);
    this.puddle = new Uint8Array(total);
    this.grass = new Uint8Array(total);
    this.scorch = new Float32Array(total);
    this.tideDepth = new Float32Array(total);
    this.bfsQueue = new Int16Array(total);
    this.bfsVisited = new Uint8Array(total);
  }

  clear() {
    this.surface.fill(CHEM_NONE);
    this.surfaceTimer.fill(0);
    this.fireTimer.fill(0);
    this.shockTimer.fill(0);
    this.steamCooldown.fill(0);
    this.tideOwned.fill(0);
    this.puddle.fill(0);
    this.grass.fill(0);
    this.scorch.fill(0);
    this.tideDepth.fill(0);
  }

  /** Floods/drains cells from a depth function (world x, y) -> depth; ice and other surfaces are left alone. */
  applyTide(depthAt: (x: number, y: number) => number) {
    const cs = this.cellSize;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        const d = depthAt((c + 0.5) * cs, (r + 0.5) * cs);
        const s = this.surface[idx];
        if (d > 0.01) {
          if (s === CHEM_NONE || (s === CHEM_WATER && this.tideOwned[idx])) {
            this.surface[idx] = CHEM_WATER;
            this.surfaceTimer[idx] = 9999;
            this.tideOwned[idx] = 1;
          }
          this.tideDepth[idx] = d;
        } else if (this.tideOwned[idx]) {
          if (s === CHEM_WATER) {
            this.surface[idx] = CHEM_NONE;
            this.surfaceTimer[idx] = 0;
          }
          this.tideOwned[idx] = 0;
          this.tideDepth[idx] = 0;
        }
      }
    }
  }

  initBiomeSurfaces(mapId: MapId) {
    this.clear();
    const cx = this.worldWidth * 0.5;
    const cy = this.worldHeight * 0.5;

    if (mapId === 'BEN_DAU_NGUON' || mapId === 'RUNG_DUOC' || mapId === 'DAU_NGUON') {
      // Water comes and goes with the tide (DeltaWorld drives applyTide); nothing pre-painted
    } else if (mapId === 'SUBWAY_RUINS') {
      // Flooded metro platforms & electrified track strips
      this.paintRect(500, cy - 120, 260, 240, CHEM_WATER, 9999);
      this.paintRect(this.worldWidth - 780, cy - 120, 260, 240, CHEM_WATER, 9999);
      this.paintRect(cx - 180, 180, 360, 140, CHEM_WATER, 9999);
      this.paintRect(cx - 180, this.worldHeight - 320, 360, 140, CHEM_WATER, 9999);
      this.paintDisc(880, cy - 260, 95, CHEM_OIL, 9999);
      this.paintDisc(1520, cy + 260, 95, CHEM_OIL, 9999);
    } else if (mapId === 'BIO_LAB') {
      // Bio-chemical leaks + containment cooling water
      this.paintRect(cx - 300, 210, 600, 180, CHEM_WATER, 9999);
      this.paintRect(cx - 300, this.worldHeight - 400, 600, 180, CHEM_WATER, 9999);
      this.paintDisc(cx - 520, cy, 110, CHEM_ACID, 9999);
      this.paintDisc(cx + 520, cy, 110, CHEM_ACID, 9999);
    } else if (mapId === 'HIGHWAY') {
      // Spilled motor oil slicks around highway dividers & wrecks
      this.paintDisc(480, cy - 90, 105, CHEM_OIL, 9999);
      this.paintDisc(this.worldWidth - 620, cy + 90, 105, CHEM_OIL, 9999);
      this.paintDisc(cx - 210, cy - 110, 90, CHEM_OIL, 9999);
      this.paintDisc(cx + 210, cy + 110, 90, CHEM_WATER, 9999);
    } else {
      // Sector 04 cooling runoff & diesel leaks
      this.paintDisc(780, 390, 95, CHEM_WATER, 9999);
      this.paintDisc(this.worldWidth - 780, this.worldHeight - 390, 95, CHEM_WATER, 9999);
      this.paintDisc(cx - 210, cy - 145, 85, CHEM_OIL, 9999);
      this.paintDisc(cx + 210, cy + 145, 85, CHEM_OIL, 9999);
    }
  }

  paintRect(x: number, y: number, w: number, h: number, surfaceType: number, duration: number = 14) {
    const c0 = Math.max(0, Math.floor(x / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((x + w) / this.cellSize));
    const r0 = Math.max(0, Math.floor(y / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((y + h) / this.cellSize));

    for (let r = r0; r <= r1; r++) {
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        const idx = rowOff + c;
        this.surface[idx] = surfaceType;
        this.surfaceTimer[idx] = Math.max(this.surfaceTimer[idx], duration);
        if (surfaceType === CHEM_WATER || surfaceType === CHEM_ICE) {
          this.fireTimer[idx] = 0;
        }
      }
    }
  }

  /** A rain puddle: water cells flagged so the tile renderer leaves them to the game's soft drawing */
  paintPuddle(wx: number, wy: number, radius: number, duration: number) {
    this.paintDisc(wx, wy, radius, CHEM_WATER, duration);
    const rSq = radius * radius;
    const c0 = Math.max(0, Math.floor((wx - radius) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((wx + radius) / this.cellSize));
    const r0 = Math.max(0, Math.floor((wy - radius) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((wy + radius) / this.cellSize));
    for (let r = r0; r <= r1; r++) {
      for (let col = c0; col <= c1; col++) {
        const dx = (col + 0.5) * this.cellSize - wx;
        const dy = (r + 0.5) * this.cellSize - wy;
        if (dx * dx + dy * dy <= rSq) this.puddle[r * this.cols + col] = 1;
      }
    }
  }

  paintDisc(wx: number, wy: number, radius: number, surfaceType: number, duration: number = 14) {
    const rSq = radius * radius;
    const c0 = Math.max(0, Math.floor((wx - radius) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((wx + radius) / this.cellSize));
    const r0 = Math.max(0, Math.floor((wy - radius) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((wy + radius) / this.cellSize));

    for (let r = r0; r <= r1; r++) {
      const cy = (r + 0.5) * this.cellSize;
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        const cx = (c + 0.5) * this.cellSize;
        const dx = cx - wx;
        const dy = cy - wy;
        if (dx * dx + dy * dy <= rSq) {
          const idx = rowOff + c;
          if (surfaceType === CHEM_OIL && this.fireTimer[idx] > 0) {
            this.fireTimer[idx] = Math.max(this.fireTimer[idx], 4.5);
          }
          this.surface[idx] = surfaceType;
          this.surfaceTimer[idx] = Math.max(this.surfaceTimer[idx], duration);
          this.puddle[idx] = 0;
          if (surfaceType === CHEM_WATER || surfaceType === CHEM_ICE) {
            this.fireTimer[idx] = 0;
          }
        }
      }
    }
  }

  igniteAt(wx: number, wy: number, radius: number, duration: number = 4.2): number {
    let ignited = 0;
    const rSq = radius * radius;
    const c0 = Math.max(0, Math.floor((wx - radius) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((wx + radius) / this.cellSize));
    const r0 = Math.max(0, Math.floor((wy - radius) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((wy + radius) / this.cellSize));

    for (let r = r0; r <= r1; r++) {
      const cy = (r + 0.5) * this.cellSize;
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        const cx = (c + 0.5) * this.cellSize;
        const dx = cx - wx;
        const dy = cy - wy;
        if (dx * dx + dy * dy <= rSq) {
          const idx = rowOff + c;
          if (this.surface[idx] === CHEM_WATER) continue;
          if (this.grass[idx]) this.scorch[idx] = Math.max(this.scorch[idx], 160);
          if (this.surface[idx] === CHEM_ICE) {
            this.surface[idx] = CHEM_WATER;
            this.surfaceTimer[idx] = 10;
            continue;
          }
          const boost = this.surface[idx] === CHEM_OIL ? 1.8 : 0.7;
          this.fireTimer[idx] = Math.max(this.fireTimer[idx], duration * boost);
          ignited++;
        }
      }
    }
    return ignited;
  }

  /**
   * Conducts an electrical surge instantaneously across connected WATER & ACID tiles (zero-GC BFS).
   */
  electrifyAt(wx: number, wy: number, radius: number, duration: number = 1.6, outArcs?: ShockArcLine[]): number {
    const startCol = Math.max(0, Math.min(this.cols - 1, Math.floor(wx / this.cellSize)));
    const startRow = Math.max(0, Math.min(this.rows - 1, Math.floor(wy / this.cellSize)));
    const rSq = radius * radius;

    this.bfsVisited.fill(0);
    let qHead = 0;
    let qTail = 0;

    const c0 = Math.max(0, Math.floor((wx - radius) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((wx + radius) / this.cellSize));
    const r0 = Math.max(0, Math.floor((wy - radius) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((wy + radius) / this.cellSize));

    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const cx = (c + 0.5) * this.cellSize;
        const cy = (r + 0.5) * this.cellSize;
        const dx = cx - wx;
        const dy = cy - wy;
        if (dx * dx + dy * dy <= rSq) {
          const idx = r * this.cols + c;
          const s = this.surface[idx];
          if ((s === CHEM_WATER || s === CHEM_ACID) && this.bfsVisited[idx] === 0) {
            this.bfsVisited[idx] = 1;
            this.bfsQueue[qTail++] = idx;
          }
        }
      }
    }

    if (qTail === 0) {
      const idx = startRow * this.cols + startCol;
      if (this.surface[idx] === CHEM_WATER || this.surface[idx] === CHEM_ACID) {
        this.bfsVisited[idx] = 1;
        this.bfsQueue[qTail++] = idx;
      }
    }

    let shockedCells = 0;
    const maxPropagate = 42;
    while (qHead < qTail && shockedCells < maxPropagate) {
      const idx = this.bfsQueue[qHead++];
      this.shockTimer[idx] = Math.max(this.shockTimer[idx], duration);
      shockedCells++;

      const r = Math.floor(idx / this.cols);
      const c = idx - r * this.cols;
      const cx = (c + 0.5) * this.cellSize;
      const cy = (r + 0.5) * this.cellSize;

      // Check 4 neighbors
      const nCols = [c - 1, c + 1, c, c];
      const nRows = [r, r, r - 1, r + 1];
      for (let k = 0; k < 4; k++) {
        const nc = nCols[k];
        const nr = nRows[k];
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
        const nIdx = nr * this.cols + nc;
        if (this.bfsVisited[nIdx]) continue;
        const ns = this.surface[nIdx];
        if (ns === CHEM_WATER || ns === CHEM_ACID) {
          this.bfsVisited[nIdx] = 1;
          if (qTail < this.bfsQueue.length) {
            this.bfsQueue[qTail++] = nIdx;
          }
          if (outArcs && outArcs.length < 24) {
            outArcs.push({
              x1: cx,
              y1: cy,
              x2: (nc + 0.5) * this.cellSize,
              y2: (nr + 0.5) * this.cellSize,
            });
          }
        }
      }
    }

    return shockedCells;
  }

  /**
   * Freezes wet cells to low-friction ICE. If a cell is on fire, extinguishes flame
   * and triggers Thermal Shock Steam events!
   */
  freezeAt(wx: number, wy: number, radius: number, outSteam?: SteamShockEvent[]): number {
    let frozenCells = 0;
    const rSq = radius * radius;
    const c0 = Math.max(0, Math.floor((wx - radius) / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((wx + radius) / this.cellSize));
    const r0 = Math.max(0, Math.floor((wy - radius) / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((wy + radius) / this.cellSize));

    for (let r = r0; r <= r1; r++) {
      const cy = (r + 0.5) * this.cellSize;
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        const cx = (c + 0.5) * this.cellSize;
        const dx = cx - wx;
        const dy = cy - wy;
        if (dx * dx + dy * dy <= rSq) {
          const idx = rowOff + c;
          if (this.fireTimer[idx] > 0 && this.steamCooldown[idx] <= 0) {
            this.fireTimer[idx] = 0;
            this.steamCooldown[idx] = 2.0;
            this.surface[idx] = CHEM_WATER;
            this.surfaceTimer[idx] = 8.0;
            if (outSteam) outSteam.push({ x: cx, y: cy });
          } else {
            this.fireTimer[idx] = 0;
            this.surface[idx] = CHEM_ICE;
            this.surfaceTimer[idx] = Math.max(this.surfaceTimer[idx], 7.5);
            frozenCells++;
          }
        }
      }
    }
    return frozenCells;
  }

  update(dt: number, outSteam?: SteamShockEvent[]) {
    for (let i = 0; i < this.surface.length; i++) {
      if (this.surface[i] !== CHEM_NONE && this.surfaceTimer[i] < 900) {
        this.surfaceTimer[i] -= dt;
        if (this.surfaceTimer[i] <= 0) {
          this.surfaceTimer[i] = 0;
          this.surface[i] = CHEM_NONE;
        }
      }
      if (this.fireTimer[i] > 0) {
        this.fireTimer[i] = Math.max(0, this.fireTimer[i] - dt * (1 + this.rain * 2));
      }
      if (this.scorch[i] > 0) this.scorch[i] = Math.max(0, this.scorch[i] - dt);
      if (this.shockTimer[i] > 0) {
        this.shockTimer[i] = Math.max(0, this.shockTimer[i] - dt);
      }
      if (this.steamCooldown[i] > 0) {
        this.steamCooldown[i] = Math.max(0, this.steamCooldown[i] - dt);
      }
    }

    // 8 Hz cellular wildfire spread across connected OIL tiles
    this.stepAccum += dt;
    if (this.stepAccum < 0.125) return;
    this.stepAccum = 0;

    for (let r = 0; r < this.rows; r++) {
      const rowOff = r * this.cols;
      for (let c = 0; c < this.cols; c++) {
        const idx = rowOff + c;
        if (this.fireTimer[idx] <= 0.35) continue;

        // Fire consumes oil tile over time
        if (this.surface[idx] === CHEM_OIL && this.surfaceTimer[idx] > 4.0 && this.surfaceTimer[idx] < 900) {
          this.surfaceTimer[idx] -= 0.4;
        }

        const nCols = [c - 1, c + 1, c, c];
        const nRows = [r, r, r - 1, r + 1];
        for (let k = 0; k < 4; k++) {
          const nc = nCols[k];
          const nr = nRows[k];
          if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;
          const nIdx = nr * this.cols + nc;
          const ns = this.surface[nIdx];
          if (ns === CHEM_OIL && this.fireTimer[nIdx] <= 0.1) {
            this.fireTimer[nIdx] = 4.2;
          } else if (ns === CHEM_NONE && this.grass[nIdx] && this.scorch[nIdx] <= 0 && this.fireTimer[nIdx] <= 0.1 && this.rain < 0.3) {
            // Grass fire: creeps slowly upwind and sideways, races downwind
            const down = nc - c === Math.sign(this.windX) && this.windX !== 0;
            const up = nc - c === -Math.sign(this.windX) && this.windX !== 0;
            const chance = down ? 0.035 + Math.abs(this.windX) * 0.05 : up ? 0.004 : 0.012;
            if (Math.random() < chance) {
              this.fireTimer[nIdx] = 2.8;
              this.scorch[nIdx] = 160;
            }
          } else if (ns === CHEM_ICE && this.steamCooldown[nIdx] <= 0) {
            this.surface[nIdx] = CHEM_WATER;
            this.surfaceTimer[nIdx] = 6.0;
            this.steamCooldown[nIdx] = 2.0;
            if (outSteam) {
              outSteam.push({
                x: (nc + 0.5) * this.cellSize,
                y: (nr + 0.5) * this.cellSize,
              });
            }
          }
        }
      }
    }
  }

  sampleAt(wx: number, wy: number): CellSample {
    const c = Math.max(0, Math.min(this.cols - 1, Math.floor(wx / this.cellSize)));
    const r = Math.max(0, Math.min(this.rows - 1, Math.floor(wy / this.cellSize)));
    const idx = r * this.cols + c;

    const s = this.surface[idx];
    const onFire = this.fireTimer[idx] > 0;
    const electrified = this.shockTimer[idx] > 0;

    const res = this.sampleScratch;
    res.surface = s;
    res.onFire = onFire;
    res.electrified = electrified;
    res.slippery = s === CHEM_ICE;

    if (s === CHEM_ICE) {
      res.speedMult = 1.24;
      res.trailColor = 'rgba(186, 230, 253, 0.35)';
    } else if (s === CHEM_OIL) {
      res.speedMult = 0.86;
      res.trailColor = 'rgba(15, 23, 42, 0.45)';
    } else if (s === CHEM_ACID) {
      res.speedMult = 0.82;
      res.trailColor = 'rgba(163, 230, 53, 0.42)';
    } else if (s === CHEM_WATER) {
      // Wading: deeper tide water drags harder
      res.speedMult = this.tideOwned[idx] ? Math.max(0.55, 0.9 - this.tideDepth[idx] * 1.6) : 0.9;
      res.trailColor = 'rgba(56, 189, 248, 0.25)';
    } else {
      res.speedMult = 1.0;
      res.trailColor = onFire ? 'rgba(249, 115, 22, 0.3)' : null;
    }
    return res;
  }

  /** Checks if any visible cell has reflective water & builds clip path; returns true if water visible */
  beginWaterReflectionClip(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewTop: number,
    viewW: number,
    viewH: number
  ): boolean {
    const c0 = Math.max(0, Math.floor(viewLeft / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((viewLeft + viewW) / this.cellSize));
    const r0 = Math.max(0, Math.floor(viewTop / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((viewTop + viewH) / this.cellSize));
    const cs = this.cellSize;

    let hasWater = false;
    for (let r = r0; r <= r1; r++) {
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        if (this.surface[rowOff + c] === CHEM_WATER) {
          hasWater = true;
          break;
        }
      }
      if (hasWater) break;
    }
    if (!hasWater) return false;

    ctx.save();
    ctx.beginPath();
    for (let r = r0; r <= r1; r++) {
      const y = r * cs;
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        if (this.surface[rowOff + c] === CHEM_WATER && !this.puddle[rowOff + c]) {
          ctx.rect(c * cs - 2, y - 2, cs + 4, cs + 4);
        }
      }
    }
    ctx.clip();
    ctx.globalAlpha = 0.42;
    return true;
  }

  /** Draws Kingdom Two Crowns animated horizontal scanline water shimmer ripples inside clip */
  endWaterReflectionClip(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewTop: number,
    viewW: number,
    viewH: number,
    time: number
  ) {
    const c0 = Math.max(0, Math.floor(viewLeft / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((viewLeft + viewW) / this.cellSize));
    const r0 = Math.max(0, Math.floor(viewTop / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((viewTop + viewH) / this.cellSize));
    const cs = this.cellSize;
    const tick = Math.floor(time * 7);

    ctx.globalAlpha = 0.34;
    ctx.fillStyle = '#1b7394';
    for (let r = r0; r <= r1; r++) {
      const y = r * cs;
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        if (this.surface[rowOff + c] === CHEM_WATER) {
          const x = c * cs;
          const rx = Math.round((x + ((c * 19 + tick * 4) % (cs - 16))) * 0.5) * 2;
          const ry = Math.round((y + ((r * 23 + tick * 2) % (cs - 8))) * 0.5) * 2;
          ctx.fillRect(rx, ry, 14, 2);
          ctx.fillStyle = '#5fa8c9';
          ctx.fillRect(Math.round((x + ((r * 13 + tick * 6) % (cs - 12))) * 0.5) * 2, Math.round((y + cs * 0.65) * 0.5) * 2, 10, 2);
          ctx.fillStyle = '#1b7394';
        }
      }
    }
    ctx.restore();
  }

  render(
    ctx: CanvasRenderingContext2D,
    viewLeft: number,
    viewTop: number,
    viewW: number,
    viewH: number,
    time: number
  ) {
    const c0 = Math.max(0, Math.floor(viewLeft / this.cellSize));
    const c1 = Math.min(this.cols - 1, Math.floor((viewLeft + viewW) / this.cellSize));
    const r0 = Math.max(0, Math.floor(viewTop / this.cellSize));
    const r1 = Math.min(this.rows - 1, Math.floor((viewTop + viewH) / this.cellSize));
    const cs = this.cellSize;
    const tick = Math.floor(time * 6);

    ctx.save();
    for (let r = r0; r <= r1; r++) {
      const y = r * cs;
      const rowOff = r * this.cols;
      for (let c = c0; c <= c1; c++) {
        const idx = rowOff + c;
        const s = this.surface[idx];
        const fire = this.fireTimer[idx];
        const shock = this.shockTimer[idx];
        if (this.scorch[idx] > 0 && s === CHEM_NONE) {
          // Black ash with a few grey flecks where the grass burned off
          const a = Math.min(1, this.scorch[idx] / 30) * 0.55;
          ctx.globalAlpha = a;
          for (let k = 0; k < 9; k++) {
            const h = (idx * 73 + k * 151) % 997;
            const bx = c * cs + (h % (cs - 14));
            const by = y + ((h * 7) % (cs - 10));
            ctx.fillStyle = k % 3 ? '#1a140e' : '#2a2218';
            ctx.fillRect(Math.round(bx / 2) * 2, Math.round(by / 2) * 2, 14 - (k % 3) * 4, 8 - (k % 2) * 2);
          }
          ctx.fillStyle = '#6a645a';
          ctx.fillRect(Math.round((c * cs + ((idx * 7) % (cs - 4))) / 2) * 2, Math.round((y + ((idx * 13) % (cs - 4))) / 2) * 2, 2, 2);
          ctx.globalAlpha = 1;
        }
        if (s === CHEM_NONE && fire <= 0 && shock <= 0) continue;

        const x = c * cs;

        if (s === CHEM_WATER && (this.tideOwned[idx] || this.puddle[idx])) {
          // Tide water is drawn by DeltaWorld at finer resolution; rain puddles by the game as soft blobs
        } else if (s === CHEM_WATER) {
          // Crisp Kingdom canal body + stone embankment lip on exposed edges
          ctx.fillStyle = '#0c2b3d';
          ctx.fillRect(x, y, cs, cs);
          ctx.fillStyle = '#124863';
          ctx.fillRect(x + 2, y + 6, cs - 4, cs - 10);

          const northDry = r === 0 || this.surface[(r - 1) * this.cols + c] !== CHEM_WATER;
          const southDry = r === this.rows - 1 || this.surface[(r + 1) * this.cols + c] !== CHEM_WATER;
          const westDry = c === 0 || this.surface[rowOff + c - 1] !== CHEM_WATER;
          const eastDry = c === this.cols - 1 || this.surface[rowOff + c + 1] !== CHEM_WATER;

          if (northDry) {
            // Stone bank wall + pixel foam highlight at waterline
            ctx.fillStyle = '#141c2e';
            ctx.fillRect(x, y, cs, 4);
            ctx.fillStyle = '#566480';
            ctx.fillRect(x, y + 4, cs, 2);
            ctx.fillStyle = '#1b7394';
            ctx.fillRect(x + 2, y + 6, cs - 4, 2);
          }
          if (southDry) {
            ctx.fillStyle = '#26354d';
            ctx.fillRect(x, y + cs - 4, cs, 4);
          }
          if (westDry) {
            ctx.fillStyle = '#26354d';
            ctx.fillRect(x, y, 4, cs);
          }
          if (eastDry) {
            ctx.fillStyle = '#141c2e';
            ctx.fillRect(x + cs - 4, y, 4, cs);
          }
          // Traveling 2px foam glint
          const gx = Math.round(((tick * 4 + c * 17) % (cs - 16)) * 0.5) * 2;
          ctx.fillStyle = '#5fa8c9';
          ctx.fillRect(x + 4 + gx, y + Math.round((cs * 0.45) * 0.5) * 2, 8, 2);
        } else if (s === CHEM_OIL) {
          // Spilled oil: an irregular dark slick whose edges fray where the neighbours are dry,
          // with a slow oily rainbow sheen sliding across it
          const isOil = (cc: number, rr: number) =>
            cc >= 0 && rr >= 0 && cc < this.cols && rr < this.rows && this.surface[rr * this.cols + cc] === CHEM_OIL;
          const n = isOil(c, r - 1);
          const so = isOil(c, r + 1);
          const w = isOil(c - 1, r);
          const e = isOil(c + 1, r);
          const sub = 6;
          for (let sy = 0; sy < cs; sy += sub) {
            for (let sx = 0; sx < cs; sx += sub) {
              const edge = Math.min(n ? 99 : sy, so ? 99 : cs - sy - sub, w ? 99 : sx, e ? 99 : cs - sx - sub);
              const hsh = ((((x + sx) * 73856093) ^ ((y + sy) * 19349663)) >>> 0) % 100;
              if (edge < 18 && hsh < 70 - edge * 3) continue;
              ctx.fillStyle = edge < 12 ? 'rgba(30, 22, 16, 0.6)' : 'rgba(18, 12, 10, 0.82)';
              ctx.fillRect(x + sx, y + sy, sub, sub);
              const band = Math.floor((sx + sy * 0.6 + time * 14) / 18) % 7;
              if (edge >= 12 && hsh % 9 === 0 && band < 3) {
                ctx.fillStyle = band === 0 ? 'rgba(140, 90, 170, 0.5)' : band === 1 ? 'rgba(80, 150, 160, 0.45)' : 'rgba(170, 150, 70, 0.45)';
                ctx.fillRect(x + sx, y + sy, sub, 2);
              }
            }
          }
        } else if (s === CHEM_ACID) {
          ctx.fillStyle = '#163b38';
          ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
          ctx.fillStyle = '#6ba644';
          ctx.fillRect(x + 6, y + 6, cs - 12, cs - 12);
          const bx = x + 10 + (((idx * 13 + tick * 2) % 3) * 12);
          const by = y + 12 + (((idx * 7) % 3) * 10);
          ctx.fillStyle = '#b8e36b';
          ctx.fillRect(bx, by, 4, 4);
        } else if (s === CHEM_ICE) {
          ctx.fillStyle = '#2a4a6e';
          ctx.fillRect(x, y, cs, cs);
          ctx.fillStyle = '#5fa8c9';
          ctx.fillRect(x + 4, y + 4, cs - 8, cs - 8);
          ctx.fillStyle = '#d0e4f7';
          ctx.fillRect(x + 10, y + 14, 16, 2);
          ctx.fillRect(x + 24, y + 16, 12, 2);
        }

        if (fire > 0) {
          renderFlames(ctx, x + cs / 2, y + cs / 2, cs * 0.55, Math.min(1, fire / 0.8), time, idx);
        }

        if (shock > 0) {
          const jx = ((tick * 7 + idx) % 5) * 4 - 8;
          ctx.fillStyle = '#2de2e6';
          ctx.fillRect(x + 4, y + Math.round(cs * 0.5), cs * 0.45, 2);
          ctx.fillRect(x + Math.round(cs * 0.45), y + Math.round(cs * 0.5) + jx, cs * 0.45, 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x + Math.round(cs * 0.4), y + Math.round(cs * 0.5), 6, 2);
        }
      }
    }
    ctx.restore();
  }
}
