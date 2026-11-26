// Crisp text layer drawn at full screen resolution on top of the post-processed scene, so labels are
// never blurred by the 270p upscale or the compositor's chromatic aberration, keep their Vietnamese
// diacritics (VT323) and scale with the window. Positions come from Camera.worldToScreen (CSS px).

const FONT = 'VT323, monospace';

export class TextOverlay {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private dpr = 1;
  /** CSS pixels per virtual pixel (viewport height / 270) */
  unit = 2;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  begin(cssW: number, cssH: number, virtualH: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(cssW * this.dpr);
    const h = Math.round(cssH * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.unit = cssH / virtualH;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }

  /** Free drawing in CSS pixels on the overlay (unit = CSS px per virtual px) */
  draw(fn: (ctx: CanvasRenderingContext2D, unit: number) => void) {
    if (!this.ctx) return;
    this.ctx.save();
    fn(this.ctx, this.unit);
    this.ctx.restore();
  }

  /** Text with a solid dark outline; size is in virtual pixels and scales with the screen */
  text(str: string, x: number, y: number, color: string, size: number, alpha = 1, align: CanvasTextAlign = 'center') {
    const ctx = this.ctx;
    if (!ctx || alpha <= 0) return;
    const px = Math.max(15, Math.round(size * this.unit));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `${px}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, Math.round(px * 0.22));
    ctx.strokeStyle = 'rgba(10, 6, 2, 0.92)';
    ctx.strokeText(str, Math.round(x), Math.round(y));
    ctx.fillStyle = color;
    ctx.fillText(str, Math.round(x), Math.round(y));
    ctx.restore();
  }

  /** Wooden plaque with a key cap, e.g. "[E] Thắp đèn $60", centred above (x, y) */
  prompt(label: string, key: string, x: number, y: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const px = Math.max(18, Math.round(9 * this.unit));
    const b = Math.max(2, Math.round(px / 9)); // border thickness, chunky like the pixel art
    ctx.save();
    ctx.font = `${px}px ${FONT}`;
    const tw = Math.ceil(ctx.measureText(label).width);
    const cap = Math.round(px * 1.05);
    const padX = Math.round(px * 0.45);
    const w = padX + cap + padX + tw + padX;
    const h = Math.round(px * 1.5);
    const left = Math.round(x - w / 2);
    const top = Math.round(y - h);
    ctx.fillStyle = 'rgba(8, 5, 2, 0.5)';
    ctx.fillRect(left + b * 2, top + b * 2, w, h);
    ctx.fillStyle = '#2a1c0e';
    ctx.fillRect(left, top, w, h);
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(left + b, top + b, w - b * 2, h - b * 2);
    ctx.fillStyle = '#6e4e30';
    ctx.fillRect(left + b, top + b, w - b * 2, b);
    // Key cap
    const cx = left + padX;
    const cy = top + Math.round((h - cap) / 2);
    ctx.fillStyle = '#f2e6c8';
    ctx.fillRect(cx, cy, cap, cap);
    ctx.fillStyle = '#b8a882';
    ctx.fillRect(cx, cy + cap - b, cap, b);
    ctx.fillStyle = '#2a1c0e';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(key, cx + cap / 2, cy + cap / 2);
    // Label
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff3d0';
    ctx.fillText(label, cx + cap + padX, top + h / 2 + 1);
    ctx.restore();
  }
}
