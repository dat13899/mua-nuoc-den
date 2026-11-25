import { WallProp, BarricadeProp, MudProp, BlastDoor, CarWreck, Vec2 } from './types';
import { MathUtils } from './math';

export class FlowField {
  readonly cellSize: number = 40;
  readonly cols: number;
  readonly rows: number;
  readonly width: number;
  readonly height: number;

  private costField: Uint8Array;
  private distField: Uint16Array;
  private dirX: Float32Array;
  private dirY: Float32Array;

  private lastTargetCol: number = -1;
  private lastTargetRow: number = -1;
  private dirtyObstacles: boolean = true;

  // Reusable BFS queue
  private queue: Int32Array;

  constructor(worldWidth: number, worldHeight: number) {
    this.width = worldWidth;
    this.height = worldHeight;
    this.cols = Math.ceil(worldWidth / this.cellSize);
    this.rows = Math.ceil(worldHeight / this.cellSize);

    const total = this.cols * this.rows;
    this.costField = new Uint8Array(total);
    this.distField = new Uint16Array(total);
    this.dirX = new Float32Array(total);
    this.dirY = new Float32Array(total);
    this.queue = new Int32Array(total * 2);
  }

  markDirty() {
    this.dirtyObstacles = true;
  }

  rebuildObstacles(
    walls: WallProp[],
    barricades: BarricadeProp[],
    mudPits: MudProp[],
    blastDoors: BlastDoor[] = [],
    carWrecks: CarWreck[] = []
  ) {
    this.costField.fill(1);

    // Mud slightly increases traversal cost
    for (const mud of mudPits) {
      this.paintRectCost(mud.x, mud.y, mud.width, mud.height, 2, 0);
    }

    // Intact barricades are costly (zombies detour around open doors unless blocked)
    for (const bar of barricades) {
      if (!bar.isDestroyed) {
        this.paintRectCost(bar.x, bar.y, bar.width, bar.height, 12, 4);
      }
    }

    // Closed blast doors block traversal completely
    for (const door of blastDoors) {
      if (door.closedTimer > 0) {
        this.paintRectCost(door.x, door.y, door.width, door.height, 255, 6);
      }
    }

    // Car wrecks block traversal
    for (const car of carWrecks) {
      this.paintRectCost(car.x, car.y, car.width, car.height, 255, 6);
    }

    // Solid walls are impassable (255), expanded slightly so big zombies don't clip corners
    for (const wall of walls) {
      this.paintRectCost(wall.x, wall.y, wall.width, wall.height, 255, 6);
    }

    this.dirtyObstacles = false;
    this.lastTargetCol = -1;
  }

  private paintRectCost(rx: number, ry: number, rw: number, rh: number, cost: number, pad: number) {
    const minC = Math.max(0, Math.floor((rx - pad) / this.cellSize));
    const maxC = Math.min(this.cols - 1, Math.floor((rx + rw + pad) / this.cellSize));
    const minR = Math.max(0, Math.floor((ry - pad) / this.cellSize));
    const maxR = Math.min(this.rows - 1, Math.floor((ry + rh + pad) / this.cellSize));

    for (let r = minR; r <= maxR; r++) {
      const rowOffset = r * this.cols;
      for (let c = minC; c <= maxC; c++) {
        // Never downgrade an impassable wall
        if (this.costField[rowOffset + c] !== 255) {
          this.costField[rowOffset + c] = cost;
        }
      }
    }
  }

  update(
    targetX: number,
    targetY: number,
    walls: WallProp[],
    barricades: BarricadeProp[],
    mudPits: MudProp[],
    blastDoors: BlastDoor[] = [],
    carWrecks: CarWreck[] = []
  ) {
    if (this.dirtyObstacles) {
      this.rebuildObstacles(walls, barricades, mudPits, blastDoors, carWrecks);
    }

    const tCol = MathUtils.clamp(Math.floor(targetX / this.cellSize), 0, this.cols - 1);
    const tRow = MathUtils.clamp(Math.floor(targetY / this.cellSize), 0, this.rows - 1);

    if (tCol === this.lastTargetCol && tRow === this.lastTargetRow) {
      return;
    }

    this.lastTargetCol = tCol;
    this.lastTargetRow = tRow;

    // 1. Dijkstra integration field from player's cell
    const UNREACHABLE = 65535;
    this.distField.fill(UNREACHABLE);

    const startIdx = tRow * this.cols + tCol;
    this.distField[startIdx] = 0;

    // Simple bucketed / ring-like BFS (fast enough for 2700 cells with low integer weights)
    let head = 0;
    let tail = 0;
    this.queue[tail++] = startIdx;

    const dCols = [0, 1, 0, -1];
    const dRows = [-1, 0, 1, 0];

    while (head < tail) {
      const idx = this.queue[head++];
      const c = idx % this.cols;
      const r = (idx / this.cols) | 0;
      const baseDist = this.distField[idx];

      for (let i = 0; i < 4; i++) {
        const nc = c + dCols[i];
        const nr = r + dRows[i];
        if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;

        const nIdx = nr * this.cols + nc;
        const stepCost = this.costField[nIdx];
        if (stepCost === 255) continue;

        const newDist = baseDist + stepCost;
        if (newDist < this.distField[nIdx]) {
          this.distField[nIdx] = newDist;
          if (tail < this.queue.length) {
            this.queue[tail++] = nIdx;
          }
        }
      }
    }

    // 2. Compute smooth 8-way direction vector per cell (preventing corner clipping)
    const dirs8C = [0, 1, 1, 1, 0, -1, -1, -1];
    const dirs8R = [-1, -1, 0, 1, 1, 1, 0, -1];

    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const idx = r * this.cols + c;
        if (this.costField[idx] === 255) {
          this.dirX[idx] = 0;
          this.dirY[idx] = 0;
          continue;
        }

        let bestDist = this.distField[idx];
        let bestDx = 0;
        let bestDy = 0;

        for (let i = 0; i < 8; i++) {
          const nc = c + dirs8C[i];
          const nr = r + dirs8R[i];
          if (nc < 0 || nc >= this.cols || nr < 0 || nr >= this.rows) continue;

          const nIdx = nr * this.cols + nc;
          if (this.costField[nIdx] === 255) continue;

          // Prevent diagonal corner cutting across wall corners
          if (dirs8C[i] !== 0 && dirs8R[i] !== 0) {
            const adj1 = this.costField[r * this.cols + nc];
            const adj2 = this.costField[nr * this.cols + c];
            if (adj1 === 255 || adj2 === 255) continue;
          }

          const d = this.distField[nIdx];
          if (d < bestDist) {
            bestDist = d;
            bestDx = dirs8C[i];
            bestDy = dirs8R[i];
          }
        }

        const len = Math.hypot(bestDx, bestDy);
        if (len > 0) {
          this.dirX[idx] = bestDx / len;
          this.dirY[idx] = bestDy / len;
        } else {
          // Fallback pointing toward target
          const cx = (c + 0.5) * this.cellSize;
          const cy = (r + 0.5) * this.cellSize;
          const fl = Math.hypot(targetX - cx, targetY - cy) || 1;
          this.dirX[idx] = (targetX - cx) / fl;
          this.dirY[idx] = (targetY - cy) / fl;
        }
      }
    }
  }

  sampleDirection(x: number, y: number, targetX: number, targetY: number): Vec2 {
    const c = MathUtils.clamp(Math.floor(x / this.cellSize), 0, this.cols - 1);
    const r = MathUtils.clamp(Math.floor(y / this.cellSize), 0, this.rows - 1);
    const idx = r * this.cols + c;

    const vx = this.dirX[idx];
    const vy = this.dirY[idx];
    if (vx === 0 && vy === 0) {
      const dx = targetX - x;
      const dy = targetY - y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: dx / len, y: dy / len };
    }
    return { x: vx, y: vy };
  }
}
