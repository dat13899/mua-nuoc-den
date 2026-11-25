export class VerletChain {
  readonly count: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly oldX: Float32Array;
  readonly oldY: Float32Array;
  readonly segmentLen: number;
  readonly damping: number;
  private initialized: boolean = false;

  constructor(count: number = 6, segmentLen: number = 7.5, damping: number = 0.86) {
    this.count = Math.max(3, count);
    this.segmentLen = segmentLen;
    this.damping = damping;
    this.x = new Float32Array(this.count);
    this.y = new Float32Array(this.count);
    this.oldX = new Float32Array(this.count);
    this.oldY = new Float32Array(this.count);
  }

  reset(anchorX: number, anchorY: number, trailingAngle: number = Math.PI) {
    const dx = Math.cos(trailingAngle) * this.segmentLen;
    const dy = Math.sin(trailingAngle) * this.segmentLen;
    for (let i = 0; i < this.count; i++) {
      const px = anchorX + dx * i;
      const py = anchorY + dy * i;
      this.x[i] = px;
      this.y[i] = py;
      this.oldX[i] = px;
      this.oldY[i] = py;
    }
    this.initialized = true;
  }

  applyImpulse(ix: number, iy: number) {
    if (!this.initialized) return;
    for (let i = 1; i < this.count; i++) {
      const w = i / this.count;
      this.oldX[i] -= ix * w;
      this.oldY[i] -= iy * w;
    }
  }

  update(anchorX: number, anchorY: number, flutterTime: number, windX: number = 0, windY: number = 0) {
    if (!this.initialized) {
      this.reset(anchorX, anchorY);
      return;
    }

    const drift = (Math.sin(flutterTime * 11.5) * 0.4 + Math.cos(flutterTime * 6.3) * 0.25) * 0.65;
    this.x[0] = anchorX;
    this.y[0] = anchorY;
    this.oldX[0] = anchorX;
    this.oldY[0] = anchorY;

    for (let i = 1; i < this.count; i++) {
      const cx = this.x[i];
      const cy = this.y[i];
      const vx = (cx - this.oldX[i]) * this.damping;
      const vy = (cy - this.oldY[i]) * this.damping;
      this.oldX[i] = cx;
      this.oldY[i] = cy;
      this.x[i] = cx + vx + windX + drift * (i * 0.16);
      this.y[i] = cy + vy + windY + drift * 0.55 * (i * 0.16);
    }

    for (let iter = 0; iter < 3; iter++) {
      this.x[0] = anchorX;
      this.y[0] = anchorY;
      for (let i = 0; i < this.count - 1; i++) {
        const dx = this.x[i + 1] - this.x[i];
        const dy = this.y[i + 1] - this.y[i];
        const dist = Math.hypot(dx, dy);
        if (dist > 0.0001) {
          const diff = (dist - this.segmentLen) / dist;
          if (i === 0) {
            this.x[i + 1] -= dx * diff;
            this.y[i + 1] -= dy * diff;
          } else {
            const corrX = dx * diff * 0.5;
            const corrY = dy * diff * 0.5;
            this.x[i] += corrX;
            this.y[i] += corrY;
            this.x[i + 1] -= corrX;
            this.y[i + 1] -= corrY;
          }
        }
      }
    }
  }

  renderRibbon(
    ctx: CanvasRenderingContext2D,
    baseWidth: number,
    tipWidth: number,
    color: string,
    glowColor?: string,
    alpha: number = 0.92
  ) {
    if (!this.initialized) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    for (let i = 0; i < this.count; i++) {
      const t = i / Math.max(1, this.count - 1);
      const sz = Math.max(2, Math.round(baseWidth + (tipWidth - baseWidth) * t));
      const px = Math.round(this.x[i] - sz * 0.5);
      const py = Math.round(this.y[i] - sz * 0.5);

      ctx.fillStyle = '#090b14';
      ctx.fillRect(px - 1, py - 1, sz + 2, sz + 2);
      ctx.fillStyle = i >= this.count - 2 && glowColor ? glowColor : color;
      ctx.fillRect(px, py, sz, sz);
    }
    ctx.restore();
  }
}

export class LowerBodyRig {
  /** Renders grounded pixel contact shadow & subtle foot indicator in 3/4 oblique view */
  static renderLegs(
    ctx: CanvasRenderingContext2D,
    moveAngle: number,
    isMoving: boolean,
    walkCycle: number,
    pantColor: string = '#090b14',
    bootAccent: string = '#334155',
    alpha: number = 1.0
  ) {
    ctx.save();
    ctx.globalAlpha = alpha * 0.52;
    ctx.fillStyle = pantColor;
    ctx.fillRect(-10, -2, 20, 6);
    if (isMoving) {
      ctx.globalAlpha = alpha * 0.65;
      const step = Math.round(Math.sin(walkCycle) * 4);
      const dustX = Math.round(-Math.cos(moveAngle) * 10 + step);
      ctx.fillStyle = bootAccent;
      ctx.fillRect(dustX - 1, 2, 3, 2);
    }
    ctx.restore();
  }
}
