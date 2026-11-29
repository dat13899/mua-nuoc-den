/**
 * Kingdom Two Crowns-style Scanline Wave Water Reflection System.
 * Renders upright world objects vertically flipped into an offscreen pixel buffer,
 * then blits 1px horizontal scanline strips displaced by a traveling sine ripple
 * clipped strictly to visible water surfaces.
 */
export class WaterReflectionRenderer {
  private buffer: HTMLCanvasElement;
  private bctx: CanvasRenderingContext2D;

  constructor(width: number = 480, height: number = 270) {
    this.buffer = document.createElement('canvas');
    this.buffer.width = width;
    this.buffer.height = height;
    const ctx = this.buffer.getContext('2d');
    if (!ctx) throw new Error('Could not create water reflection context');
    ctx.imageSmoothingEnabled = false;
    this.bctx = ctx;
  }

  resize(width: number, height: number) {
    const w = Math.max(120, Math.floor(width));
    const h = Math.max(90, Math.floor(height));
    if (this.buffer.width === w && this.buffer.height === h) return;
    this.buffer.width = w;
    this.buffer.height = h;
    this.bctx.imageSmoothingEnabled = false;
  }

  beginCapture(applyCameraTransform: (ctx: CanvasRenderingContext2D) => void): CanvasRenderingContext2D {
    const ctx = this.bctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.buffer.width, this.buffer.height);
    ctx.imageSmoothingEnabled = false;
    applyCameraTransform(ctx);
    return ctx;
  }

  /**
   * Restores reflection buffer transform and blits 1px horizontal sine-wave scanlines
   * onto the main pixel scene inside the currently clipped water region.
   */
  compositeRippledScanlines(
    targetCtx: CanvasRenderingContext2D,
    minScreenY: number,
    maxScreenY: number,
    time: number
  ) {
    this.bctx.restore();
    const w = this.buffer.width;
    const yStart = Math.max(0, Math.floor(minScreenY));
    const yEnd = Math.min(this.buffer.height, Math.ceil(maxScreenY));
    if (yEnd <= yStart) return;

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);
    targetCtx.globalAlpha = 0.52;
    // Zoom xa: gop 2 hang scanline vao 1 drawImage (405 hang -> 203 goi);
    // muc 270/324 giu nguyen 1 hang/goi nhu cu.
    const step = this.buffer.height > 324 ? 2 : 1;
    for (let sy = yStart; sy < yEnd; sy += step) {
      const wave = Math.round(Math.sin(sy * 0.48 + time * 4.8) * 1.6);
      targetCtx.drawImage(this.buffer, 0, sy, w, step, wave, sy, w, step);
    }
    targetCtx.restore();
  }
}
