import { Camera } from './camera';

/**
 * Directional cast shadows. Shapes are drawn opaque into a low-res buffer, then composited once
 * with a single alpha, so overlapping shadows never stack darker.
 */
export class ShadowPass {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private ox: number = 0;
  private oy: number = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not create shadow context');
    this.ctx = ctx;
  }

  /** dirX/dirY: unit direction shadows fall; length: world units of shadow per unit of height. */
  begin(camera: Camera, virtW: number, virtH: number, dirX: number, dirY: number, length: number) {
    // Cap o muc viewHeight 324: 405 cho buffer 720x405 thi cap ve 576x324
    // (bot ~36% so pixel xoa + ve bong), 270/324 giu nguyen kich thuoc.
    const cw = Math.min(virtW, Math.round((virtW / Math.max(1, virtH)) * 324));
    const ch = Math.min(virtH, 324);
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, cw, ch);
    camera.applyTransform(this.ctx);
    // Ve vao buffer nho hon: thu nho toa do ao ve dung kich thuoc buffer.
    this.ctx.scale(cw / virtW, ch / virtH);
    this.ctx.fillStyle = '#1a120a';
    this.ox = dirX * length;
    this.oy = dirY * length;
  }

  /** Box footprint (x, y, w, h) standing `height` tall. */
  castBox(x: number, y: number, w: number, h: number, height: number) {
    const dx = this.ox * height;
    const dy = this.oy * height;
    const c = this.ctx;
    const pts = [x, y, x + w, y, x + w, y + h, x, y + h];
    c.fillRect(x + dx, y + dy, w, h);
    // Sweep each footprint edge along the shadow vector; together with both rects this fills the hull.
    for (let i = 0; i < 4; i++) {
      const ax = pts[i * 2];
      const ay = pts[i * 2 + 1];
      const bx = pts[((i + 1) % 4) * 2];
      const by = pts[((i + 1) % 4) * 2 + 1];
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.lineTo(bx + dx, by + dy);
      c.lineTo(ax + dx, ay + dy);
      c.closePath();
      c.fill();
    }
  }

  /** Round object of footprint `radius` standing `height` tall (characters, barrels, trees). */
  castBlob(x: number, y: number, radius: number, height: number) {
    const dx = this.ox * height;
    const dy = this.oy * height;
    const len = Math.hypot(dx, dy);
    this.ctx.beginPath();
    this.ctx.ellipse(x + dx * 0.5, y + dy * 0.5, radius * 0.75 + len * 0.5, radius * 0.5, Math.atan2(dy, dx), 0, Math.PI * 2);
    this.ctx.fill();
  }

  /** A palm: a thin trunk shadow along the sun, ending in the round shadow of its crown */
  castPalm(x: number, y: number, height: number, crownR: number) {
    const dx = this.ox * height;
    const dy = this.oy * height;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    this.ctx.beginPath();
    this.ctx.ellipse(x + dx * 0.5, y + dy * 0.5, Math.max(4, len * 0.5), 4, ang, 0, Math.PI * 2);
    this.ctx.fill();
    // the crown lets light through: a checker of shadow, so it reads as dappled leaf shade, not a hole
    if (!this.dapple) {
      const p = document.createElement('canvas');
      p.width = 4;
      p.height = 4;
      const pg = p.getContext('2d');
      if (pg) {
        pg.fillStyle = '#1a120a';
        pg.fillRect(0, 0, 2, 2);
        pg.fillRect(2, 2, 2, 2);
      }
      this.dapple = this.ctx.createPattern(p, 'repeat');
    }
    const prev = this.ctx.fillStyle;
    if (this.dapple) this.ctx.fillStyle = this.dapple;
    this.ctx.beginPath();
    this.ctx.ellipse(x + dx, y + dy, crownR, crownR * 0.6, 0, 0, Math.PI * 2);
    this.ctx.fill();
    this.ctx.fillStyle = prev;
  }
  private dapple: CanvasPattern | null = null;

  /** Composite onto the scene (which may currently hold a camera transform). */
  end(scene: CanvasRenderingContext2D, alpha: number) {
    this.ctx.restore();
    scene.save();
    scene.setTransform(1, 0, 0, 1, 0, 0);
    scene.globalAlpha = alpha;
    // Buffer bong co the nho hon scene (cap o 324): phong to ve dung khung.
    scene.drawImage(this.canvas, 0, 0, scene.canvas.width, scene.canvas.height);
    scene.restore();
  }
}
